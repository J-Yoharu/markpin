import type { AiAccess, ExternalSource, MarkPinActor } from '@protocol';

export type StorageBackend = 'opfs' | 'idb';

export interface NoteMeta {
  id: string;
  title: string;
  folder: string;
  tags: string[];
  favorite: boolean;
  pinned: boolean;
  archived: boolean;
  trashed: boolean;
  sensitive: boolean;
  aiAccess: AiAccess;
  createdAt: string;
  updatedAt: string;
  revision: string;
  excerpt: string;
  wordCount: number;
  characterCount: number;
  storageBackend: StorageBackend;
  lastActor?: MarkPinActor;
  source?: ExternalSource;
}

export interface NoteDocument {
  meta: NoteMeta;
  content: string;
}

export interface HistoryEntry {
  id: string;
  noteId: string;
  createdAt: string;
  revision: string;
  actor: MarkPinActor;
  operation: 'create' | 'update' | 'append' | 'ai-replace' | 'restore';
  storageBackend: StorageBackend;
  content?: string;
}

export interface AppSettings {
  language: 'pt-BR' | 'en';
  theme: 'system' | 'light' | 'dark';
  editorFontSize: number;
  layout: 'split' | 'editor' | 'preview';
  sidebarCollapsed: boolean;
  previewDebounceMs: number;
  openBehavior: 'last' | 'library' | 'new';
  aiDefaultAccess: AiAccess;
}

export interface SearchDocument {
  id: string;
  title: string;
  content: string;
  tags: string[];
  folder: string;
  sensitive: boolean;
  aiAccess: AiAccess;
}
