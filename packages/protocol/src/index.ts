import { z } from 'zod';

export const AI_ACCESS_VALUES = ['inherit', 'read', 'write', 'blocked'] as const;
export type AiAccess = (typeof AI_ACCESS_VALUES)[number];

export const externalSourceSchema = z.object({
  type: z.string().trim().min(1).max(80),
  id: z.string().trim().min(1).max(300),
  url: z.string().url().max(2_000).optional(),
  title: z.string().trim().max(300).optional()
});
export type ExternalSource = z.infer<typeof externalSourceSchema>;

const actorSchema = z.object({
  type: z.enum(['human', 'ai', 'extension']),
  client: z.string().trim().min(1).max(80),
  claimedModel: z.string().trim().max(120).optional(),
  conversationId: z.string().trim().max(300).optional()
});

const baseActionSchema = z.object({
  protocol: z.literal('markpin-action/v1'),
  id: z.string().trim().min(6).max(200),
  createdAt: z.string().datetime().optional(),
  actor: actorSchema,
  reason: z.string().trim().max(800).optional(),
  execution: z.enum(['review', 'auto']).default('review')
});

const createActionSchema = baseActionSchema.extend({
  operation: z.literal('notes.create'),
  input: z.object({
    title: z.string().trim().min(1).max(240),
    content: z.string().max(10_000_000),
    tags: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
    folder: z.string().trim().max(240).default(''),
    source: externalSourceSchema.optional()
  })
});

const appendActionSchema = baseActionSchema.extend({
  operation: z.literal('notes.append'),
  target: z.object({
    id: z.string().trim().min(1).max(160),
    baseRevision: z.string().trim().max(160).optional()
  }),
  input: z.object({
    content: z.string().min(1).max(5_000_000),
    separator: z.enum(['newline', 'blank-line', 'none']).default('blank-line')
  })
});

const replaceActionSchema = baseActionSchema.extend({
  operation: z.literal('notes.replace'),
  target: z.object({
    id: z.string().trim().min(1).max(160),
    baseRevision: z.string().trim().min(1).max(160)
  }),
  input: z.object({ content: z.string().max(10_000_000) })
});

const addTagsActionSchema = baseActionSchema.extend({
  operation: z.literal('notes.addTags'),
  target: z.object({ id: z.string().trim().min(1).max(160) }),
  input: z.object({ tags: z.array(z.string().trim().min(1).max(60)).min(1).max(30) })
});

const upsertExternalActionSchema = baseActionSchema.extend({
  operation: z.literal('notes.upsertExternal'),
  input: z.object({
    source: externalSourceSchema,
    title: z.string().trim().min(1).max(240),
    content: z.string().max(10_000_000),
    tags: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
    folder: z.string().trim().max(240).default(''),
    mode: z.enum(['replace', 'append']).default('replace')
  })
});

export const markPinActionSchema = z.discriminatedUnion('operation', [
  createActionSchema,
  appendActionSchema,
  replaceActionSchema,
  addTagsActionSchema,
  upsertExternalActionSchema
]);

export type MarkPinAction = z.infer<typeof markPinActionSchema>;
export type MarkPinActor = z.infer<typeof actorSchema>;

export function parseMarkPinAction(input: unknown): MarkPinAction {
  return markPinActionSchema.parse(input);
}

export function safeParseMarkPinAction(input: unknown) {
  return markPinActionSchema.safeParse(input);
}

export function createActionId(prefix = 'action'): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function createNoteAction(params: {
  title: string;
  content: string;
  tags?: string[];
  folder?: string;
  client: string;
  claimedModel?: string;
  reason?: string;
  source?: ExternalSource;
  execution?: 'review' | 'auto';
}): MarkPinAction {
  return parseMarkPinAction({
    protocol: 'markpin-action/v1',
    id: createActionId(),
    createdAt: new Date().toISOString(),
    execution: params.execution ?? 'review',
    operation: 'notes.create',
    actor: {
      type: 'ai',
      client: params.client,
      claimedModel: params.claimedModel
    },
    reason: params.reason,
    input: {
      title: params.title,
      content: params.content,
      tags: params.tags ?? [],
      folder: params.folder ?? '',
      source: params.source
    }
  });
}

export function upsertExternalNoteAction(params: {
  source: ExternalSource;
  title: string;
  content: string;
  tags?: string[];
  folder?: string;
  client: string;
  reason?: string;
  execution?: 'review' | 'auto';
  mode?: 'replace' | 'append';
  conversationId?: string;
}): MarkPinAction {
  return parseMarkPinAction({
    protocol: 'markpin-action/v1',
    id: `upsert-${params.source.type}-${params.source.id}-${Date.now()}`.slice(0, 200),
    createdAt: new Date().toISOString(),
    execution: params.execution ?? 'auto',
    operation: 'notes.upsertExternal',
    actor: {
      type: 'extension',
      client: params.client,
      conversationId: params.conversationId
    },
    reason: params.reason,
    input: {
      source: params.source,
      title: params.title,
      content: params.content,
      tags: params.tags ?? [],
      folder: params.folder ?? '',
      mode: params.mode ?? 'replace'
    }
  });
}

export const bridgeMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('MARKPIN_BRIDGE_PING'), requestId: z.string() }),
  z.object({ type: z.literal('MARKPIN_BRIDGE_REQUEST_PENDING'), requestId: z.string() }),
  z.object({ type: z.literal('MARKPIN_BRIDGE_ACK'), actionId: z.string(), status: z.enum(['applied', 'ignored']) })
]);

export type BridgeMessage = z.infer<typeof bridgeMessageSchema>;
