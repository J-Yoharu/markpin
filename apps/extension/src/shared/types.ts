import type { ExternalSource } from '@protocol';

declare const __MARKPIN_DEFAULT_URL__: string;
export const BUILD_DEFAULT_MARKPIN_URL = typeof __MARKPIN_DEFAULT_URL__ === 'string'
  ? __MARKPIN_DEFAULT_URL__
  : 'http://localhost:5173/';

export interface CompanionSettings {
  markPinUrl: string;
  chatgptEnabled: boolean;
  compactNavigation: boolean;
  fontScale: 'normal' | 'large' | 'extra-large';
  notificationsEnabled: boolean;
  dailyInboxEnabled: boolean;
  syncUserMessages: boolean;
  syncAssistantMessages: boolean;
  syncFolder: string;
  captureFolder: string;
  defaultTheme: 'system' | 'light' | 'dark';
}

export const DEFAULT_SETTINGS: CompanionSettings = {
  markPinUrl: BUILD_DEFAULT_MARKPIN_URL,
  chatgptEnabled: false,
  compactNavigation: false,
  fontScale: 'large',
  notificationsEnabled: false,
  dailyInboxEnabled: false,
  syncUserMessages: true,
  syncAssistantMessages: true,
  syncFolder: 'Conversas/ChatGPT',
  captureFolder: 'Caixa de entrada',
  defaultTheme: 'system'
};

export interface NoteIndexItem {
  id: string;
  title: string;
  folder: string;
  tags: string[];
  updatedAt: string;
  excerpt: string;
  source?: ExternalSource;
}

export interface ConversationSyncConfig {
  conversationId: string;
  url: string;
  title: string;
  enabled: boolean;
  includeUser: boolean;
  includeAssistant: boolean;
  lastHash?: string;
  updatedAt: string;
}

export interface ResearchItem {
  id: string;
  title: string;
  url: string;
  excerpt: string;
  capturedAt: string;
}

export interface ResearchSession {
  id: string;
  title: string;
  startedAt: string;
  active: boolean;
  items: ResearchItem[];
}

export interface SavedWorkspace {
  id: string;
  title: string;
  createdAt: string;
  tabs: Array<{ title: string; url: string }>;
}

export interface CaptureRecipe {
  id: string;
  name: string;
  folder: string;
  tags: string[];
  titlePrefix: string;
  template: string;
}

export const DEFAULT_RECIPES: CaptureRecipe[] = [
  { id: 'decision', name: 'Registrar decisão', folder: 'Desenvolvimento/Decisões', tags: ['decisão'], titlePrefix: 'Decisão — ', template: '# {{title}}\n\n## Contexto\n\n{{content}}\n\n## Fonte\n\n{{url}}\n' },
  { id: 'bug', name: 'Registrar bug', folder: 'Desenvolvimento/Bugs', tags: ['bug', 'investigar'], titlePrefix: 'Bug — ', template: '# {{title}}\n\n## Evidência\n\n```text\n{{content}}\n```\n\n## Origem\n\n{{url}}\n' },
  { id: 'adr', name: 'Criar ADR', folder: 'Desenvolvimento/ADR', tags: ['adr', 'arquitetura'], titlePrefix: 'ADR — ', template: '# {{title}}\n\n## Contexto\n\n{{content}}\n\n## Decisão\n\n\n## Consequências\n\n\nFonte: {{url}}\n' },
  { id: 'task', name: 'Criar tarefa', folder: 'Tarefas', tags: ['tarefa'], titlePrefix: 'Tarefa — ', template: '# {{title}}\n\n- [ ] {{content}}\n\nFonte: {{url}}\n' }
];
