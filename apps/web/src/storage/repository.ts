import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { ExternalSource, MarkPinActor } from '@protocol';
import type { AppSettings, HistoryEntry, NoteDocument, NoteMeta, StorageBackend } from '../types';

interface ContentRecord {
  id: string;
  content: string;
}

interface MarkPinDb extends DBSchema {
  notes: {
    key: string;
    value: NoteMeta;
    indexes: { 'by-updated': string; 'by-title': string };
  };
  fallbackContent: {
    key: string;
    value: ContentRecord;
  };
  history: {
    key: string;
    value: HistoryEntry;
    indexes: { 'by-note': string; 'by-created': string };
  };
  settings: {
    key: string;
    value: { key: string; value: unknown };
  };
}

const DEFAULT_SETTINGS: AppSettings = {
  language: 'pt-BR',
  theme: 'system',
  editorFontSize: 17,
  layout: 'split',
  sidebarCollapsed: false,
  previewDebounceMs: 250,
  openBehavior: 'last',
  aiDefaultAccess: 'write'
};

const humanActor: MarkPinActor = { type: 'human', client: 'markpin-web' };
let databasePromise: Promise<IDBPDatabase<MarkPinDb>> | undefined;
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('markpin-storage') : null;

function database(): Promise<IDBPDatabase<MarkPinDb>> {
  databasePromise ??= openDB<MarkPinDb>('markpin', 1, {
    upgrade(db) {
      const notes = db.createObjectStore('notes', { keyPath: 'id' });
      notes.createIndex('by-updated', 'updatedAt');
      notes.createIndex('by-title', 'title');
      db.createObjectStore('fallbackContent', { keyPath: 'id' });
      const history = db.createObjectStore('history', { keyPath: 'id' });
      history.createIndex('by-note', 'noteId');
      history.createIndex('by-created', 'createdAt');
      db.createObjectStore('settings', { keyPath: 'key' });
    }
  });
  return databasePromise;
}

async function sha256(content: string): Promise<string> {
  const bytes = new TextEncoder().encode(content);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return `sha256:${Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, '0')).join('')}`;
}

function summarize(content: string) {
  const plain = content
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`~\[\]()!-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = plain ? plain.split(/\s+/u).length : 0;
  return {
    excerpt: plain.slice(0, 180),
    wordCount: words,
    characterCount: content.length
  };
}

function deriveTitle(content: string, fallback = 'Sem título'): string {
  const heading = content.match(/^#\s+(.+)$/m)?.[1]?.trim();
  if (heading) return heading.slice(0, 240);
  const first = content.split(/\r?\n/).map((line) => line.trim()).find(Boolean);
  return (first || fallback).replace(/^[-*#>\s]+/, '').slice(0, 240) || fallback;
}

async function opfsRoot(): Promise<FileSystemDirectoryHandle | null> {
  try {
    if (!navigator.storage?.getDirectory) return null;
    return await navigator.storage.getDirectory();
  } catch {
    return null;
  }
}

async function resolveDirectory(path: string[], create: boolean): Promise<FileSystemDirectoryHandle | null> {
  let current = await opfsRoot();
  if (!current) return null;
  for (const segment of path) current = await current.getDirectoryHandle(segment, { create });
  return current;
}

async function writeOpfs(relativePath: string, content: string): Promise<boolean> {
  try {
    const segments = relativePath.split('/').filter(Boolean);
    const fileName = segments.pop();
    if (!fileName) return false;
    const directory = await resolveDirectory(segments, true);
    if (!directory) return false;
    const handle = await directory.getFileHandle(fileName, { create: true });
    const writable = await handle.createWritable();
    await writable.write(content);
    await writable.close();
    return true;
  } catch {
    return false;
  }
}

async function readOpfs(relativePath: string): Promise<string | null> {
  try {
    const segments = relativePath.split('/').filter(Boolean);
    const fileName = segments.pop();
    if (!fileName) return null;
    const directory = await resolveDirectory(segments, false);
    if (!directory) return null;
    const handle = await directory.getFileHandle(fileName);
    return await (await handle.getFile()).text();
  } catch {
    return null;
  }
}

async function removeOpfs(relativePath: string): Promise<void> {
  try {
    const segments = relativePath.split('/').filter(Boolean);
    const fileName = segments.pop();
    if (!fileName) return;
    const directory = await resolveDirectory(segments, false);
    await directory?.removeEntry(fileName);
  } catch {
    // Missing files are harmless during cleanup.
  }
}

async function writeContent(id: string, content: string): Promise<StorageBackend> {
  if (await writeOpfs(`notes/${id}.md`, content)) return 'opfs';
  const db = await database();
  await db.put('fallbackContent', { id, content });
  return 'idb';
}

async function readContent(meta: NoteMeta): Promise<string> {
  if (meta.storageBackend === 'opfs') {
    const content = await readOpfs(`notes/${meta.id}.md`);
    if (content !== null) return content;
  }
  return (await (await database()).get('fallbackContent', meta.id))?.content ?? '';
}

async function withWriteLock<T>(name: string, operation: () => Promise<T>): Promise<T> {
  const locks = navigator.locks;
  if (!locks) return operation();
  return locks.request(`markpin:${name}`, operation);
}

function announce(type: 'created' | 'updated' | 'deleted' | 'restored', noteId: string) {
  channel?.postMessage({ type, noteId, at: Date.now() });
}

export function subscribeStorage(listener: (event: { type: string; noteId: string }) => void): () => void {
  if (!channel) return () => undefined;
  const handler = (event: MessageEvent<{ type: string; noteId: string }>) => listener(event.data);
  channel.addEventListener('message', handler);
  return () => channel.removeEventListener('message', handler);
}

export async function listNotes(): Promise<NoteMeta[]> {
  const notes = await (await database()).getAll('notes');
  return notes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}


export async function findNoteBySource(type: string, id: string): Promise<NoteDocument | null> {
  const notes = await listNotes();
  const match = notes.find((note) => note.source?.type === type && note.source.id === id);
  return match ? getNote(match.id) : null;
}

export async function listShareableNoteIndex(): Promise<Array<Pick<NoteMeta, 'id' | 'title' | 'folder' | 'tags' | 'updatedAt' | 'excerpt' | 'source'>>> {
  const notes = await listNotes();
  return notes
    .filter((note) => !note.trashed && !note.sensitive && note.aiAccess !== 'blocked')
    .map(({ id, title, folder, tags, updatedAt, excerpt, source }) => ({ id, title, folder, tags, updatedAt, excerpt, source }));
}

export async function getNote(id: string): Promise<NoteDocument | null> {
  const meta = await (await database()).get('notes', id);
  if (!meta) return null;
  return { meta, content: await readContent(meta) };
}

export async function createNote(input?: {
  title?: string;
  content?: string;
  folder?: string;
  tags?: string[];
  actor?: MarkPinActor;
  source?: ExternalSource;
}): Promise<NoteDocument> {
  const id = crypto.randomUUID();
  const content = input?.content ?? '# Nova nota\n\n';
  const now = new Date().toISOString();
  const revision = await sha256(content);
  const stats = summarize(content);
  const storageBackend = await writeContent(id, content);
  const meta: NoteMeta = {
    id,
    title: input?.title?.trim() || deriveTitle(content, 'Nova nota'),
    folder: input?.folder ?? '',
    tags: input?.tags ?? [],
    favorite: false,
    pinned: false,
    archived: false,
    trashed: false,
    sensitive: false,
    aiAccess: 'inherit',
    createdAt: now,
    updatedAt: now,
    revision,
    storageBackend,
    lastActor: input?.actor ?? humanActor,
    source: input?.source,
    ...stats
  };
  await (await database()).put('notes', meta);
  await createHistory(meta, content, input?.actor ?? humanActor, 'create');
  announce('created', id);
  return { meta, content };
}

async function createHistory(
  meta: NoteMeta,
  content: string,
  actor: MarkPinActor,
  operation: HistoryEntry['operation']
): Promise<HistoryEntry> {
  const id = crypto.randomUUID();
  const backend: StorageBackend = await writeOpfs(`history/${meta.id}/${id}.md`, content) ? 'opfs' : 'idb';
  const entry: HistoryEntry = {
    id,
    noteId: meta.id,
    createdAt: new Date().toISOString(),
    revision: meta.revision,
    actor,
    operation,
    storageBackend: backend,
    content: backend === 'idb' ? content : undefined
  };
  await (await database()).put('history', entry);
  return entry;
}

export async function saveNote(
  id: string,
  changes: {
    content: string;
    title?: string;
    folder?: string;
    tags?: string[];
    sensitive?: boolean;
    aiAccess?: NoteMeta['aiAccess'];
    favorite?: boolean;
    pinned?: boolean;
    archived?: boolean;
    trashed?: boolean;
    source?: ExternalSource;
  },
  options?: { actor?: MarkPinActor; snapshot?: boolean; operation?: HistoryEntry['operation']; baseRevision?: string }
): Promise<NoteDocument> {
  return withWriteLock(id, async () => {
    const current = await getNote(id);
    if (!current) throw new Error('NOTE_NOT_FOUND');
    if (options?.baseRevision && options.baseRevision !== current.meta.revision) throw new Error('REVISION_CONFLICT');
    const actor = options?.actor ?? humanActor;
    if (options?.snapshot && current.content !== changes.content) {
      await createHistory(current.meta, current.content, actor, options.operation ?? 'update');
    }
    const revision = await sha256(changes.content);
    const storageBackend = await writeContent(id, changes.content);
    const stats = summarize(changes.content);
    const { content: _content, ...rawMetadataChanges } = changes;
    const metadataChanges = Object.fromEntries(
      Object.entries(rawMetadataChanges).filter(([, value]) => value !== undefined)
    ) as Partial<NoteMeta>;
    const meta: NoteMeta = {
      ...current.meta,
      ...metadataChanges,
      title: changes.title?.trim() || current.meta.title || deriveTitle(changes.content),
      updatedAt: new Date().toISOString(),
      revision,
      storageBackend,
      lastActor: actor,
      ...stats
    };
    await (await database()).put('notes', meta);
    announce(meta.trashed ? 'deleted' : 'updated', id);
    return { meta, content: changes.content };
  });
}

export async function updateNoteMeta(id: string, changes: Partial<NoteMeta>): Promise<NoteMeta> {
  const document = await getNote(id);
  if (!document) throw new Error('NOTE_NOT_FOUND');
  const updated = await saveNote(id, {
    content: document.content,
    title: changes.title,
    folder: changes.folder,
    tags: changes.tags,
    sensitive: changes.sensitive,
    aiAccess: changes.aiAccess,
    favorite: changes.favorite,
    pinned: changes.pinned,
    archived: changes.archived,
    trashed: changes.trashed,
    source: changes.source
  });
  return updated.meta;
}

export async function listHistory(noteId: string): Promise<HistoryEntry[]> {
  const db = await database();
  const entries = await db.getAllFromIndex('history', 'by-note', noteId);
  return entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function readHistory(entry: HistoryEntry): Promise<string> {
  if (entry.storageBackend === 'opfs') return (await readOpfs(`history/${entry.noteId}/${entry.id}.md`)) ?? '';
  return entry.content ?? '';
}

export async function restoreHistory(noteId: string, entryId: string): Promise<NoteDocument> {
  const db = await database();
  const entry = await db.get('history', entryId);
  if (!entry || entry.noteId !== noteId) throw new Error('HISTORY_NOT_FOUND');
  const content = await readHistory(entry);
  return saveNote(noteId, { content }, { snapshot: true, operation: 'restore', actor: humanActor });
}

export async function permanentlyDeleteNote(id: string): Promise<void> {
  const db = await database();
  const meta = await db.get('notes', id);
  if (!meta) return;
  await db.delete('notes', id);
  await db.delete('fallbackContent', id);
  await removeOpfs(`notes/${id}.md`);
  const history = await db.getAllFromIndex('history', 'by-note', id);
  const tx = db.transaction('history', 'readwrite');
  for (const entry of history) {
    await tx.store.delete(entry.id);
    if (entry.storageBackend === 'opfs') await removeOpfs(`history/${id}/${entry.id}.md`);
  }
  await tx.done;
  announce('deleted', id);
}

export async function getSettings(): Promise<AppSettings> {
  const stored = await (await database()).get('settings', 'app');
  return { ...DEFAULT_SETTINGS, ...(stored?.value as Partial<AppSettings> | undefined) };
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await (await database()).put('settings', { key: 'app', value: settings });
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  return navigator.storage.persist();
}

export async function isStoragePersistent(): Promise<boolean> {
  if (!navigator.storage?.persisted) return false;
  return navigator.storage.persisted();
}

export async function estimateStorage(): Promise<StorageEstimate> {
  return navigator.storage?.estimate ? navigator.storage.estimate() : {};
}

export async function exportLibrary(): Promise<{ version: 1; exportedAt: string; notes: NoteDocument[] }> {
  const metas = await listNotes();
  const notes = (await Promise.all(metas.map((meta) => getNote(meta.id)))).filter((note): note is NoteDocument => Boolean(note));
  return { version: 1, exportedAt: new Date().toISOString(), notes };
}

export async function importLibrary(payload: unknown): Promise<number> {
  const candidate = payload as { version?: number; notes?: NoteDocument[] };
  if (candidate.version !== 1 || !Array.isArray(candidate.notes)) throw new Error('INVALID_BACKUP');
  let imported = 0;
  for (const note of candidate.notes) {
    if (!note?.meta?.id || typeof note.content !== 'string') continue;
    const storageBackend = await writeContent(note.meta.id, note.content);
    await (await database()).put('notes', { ...note.meta, storageBackend, updatedAt: new Date().toISOString() });
    imported += 1;
  }
  channel?.postMessage({ type: 'updated', noteId: '*', at: Date.now() });
  return imported;
}

export async function seedIfEmpty(): Promise<NoteDocument> {
  const notes = await listNotes();
  if (notes.length > 0) return (await getNote(notes[0].id))!;
  return createNote({
    title: 'Bem-vindo ao MarkPin',
    tags: ['markpin', 'início'],
    content: `# Bem-vindo ao MarkPin\n\nSeu editor Markdown local-first está pronto.\n\n## Atalhos úteis\n\n- **Ctrl/Cmd + N** cria uma nota\n- **Ctrl/Cmd + K** abre a busca\n- Use o botão **Flutuar** para abrir o modo Picture-in-Picture\n- Instale o **MarkPin Companion** para salvar respostas de chats de IA\n\n:::note\nNada é enviado para um servidor pelo editor. Notas marcadas como sensíveis nunca são disponibilizadas para a extensão.\n:::\n`
  });
}
