import { describe, expect, it } from 'vitest';
import { createNoteAction, safeParseMarkPinAction, upsertExternalNoteAction } from './index';

describe('MarkPin Action Protocol', () => {
  it('creates a valid notes.create action', () => {
    const action = createNoteAction({ title: 'Roadmap', content: '# Roadmap', client: 'test' });
    expect(action.operation).toBe('notes.create');
    expect(action.protocol).toBe('markpin-action/v1');
  });

  it('creates a valid external upsert action', () => {
    const action = upsertExternalNoteAction({
      source: { type: 'chatgpt-conversation', id: 'conversation-1', url: 'https://chatgpt.com/c/1' },
      title: 'Conversation',
      content: '# Conversation',
      client: 'test'
    });
    expect(action.operation).toBe('notes.upsertExternal');
    expect(action.execution).toBe('auto');
  });

  it('rejects unknown and destructive operations', () => {
    const result = safeParseMarkPinAction({
      protocol: 'markpin-action/v1',
      id: 'action-test',
      operation: 'notes.delete',
      actor: { type: 'ai', client: 'test' },
      target: { id: 'note-1' }
    });
    expect(result.success).toBe(false);
  });
});
