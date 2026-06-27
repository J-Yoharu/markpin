import { createNoteAction, safeParseMarkPinAction, upsertExternalNoteAction, type MarkPinAction } from '@protocol';
import {
  DEFAULT_RECIPES,
  DEFAULT_SETTINGS,
  type CaptureRecipe,
  type CompanionSettings,
  type ConversationSyncConfig,
  type NoteIndexItem,
  type ResearchSession,
  type SavedWorkspace
} from '../shared/types';

const ACTIONS_KEY = 'pendingActions';
const SETTINGS_KEY = 'settings';
const CHAT_SCRIPT_ID = 'markpin-chatgpt-adapter';
const NOTE_INDEX_KEY = 'noteIndex';
const SYNC_CONFIGS_KEY = 'conversationSyncConfigs';
const RESEARCH_KEY = 'researchSession';
const WORKSPACES_KEY = 'savedWorkspaces';
const RECIPES_KEY = 'captureRecipes';
const DAILY_ITEMS_KEY = 'dailyInboxItems';
const PENDING_DRAFT_KEY = 'pendingChatDraft';

function normalizeUrl(value: string): string {
  let normalized = value.trim();
  if (!/^https?:\/\//i.test(normalized)) normalized = `https://${normalized}`;
  const parsed = new URL(normalized);
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('INVALID_URL');
  if (!parsed.pathname.endsWith('/')) parsed.pathname += '/';
  parsed.hash = '';
  parsed.search = '';
  return parsed.href;
}

async function getSettings(): Promise<CompanionSettings> {
  const result = await chrome.storage.local.get(SETTINGS_KEY);
  return { ...DEFAULT_SETTINGS, ...(result[SETTINGS_KEY] as Partial<CompanionSettings> | undefined) };
}

async function setSettings(settings: CompanionSettings): Promise<void> {
  await chrome.storage.local.set({ [SETTINGS_KEY]: { ...DEFAULT_SETTINGS, ...settings, markPinUrl: normalizeUrl(settings.markPinUrl) } });
}

async function getPendingActions(): Promise<MarkPinAction[]> {
  const result = await chrome.storage.local.get(ACTIONS_KEY);
  return Array.isArray(result[ACTIONS_KEY]) ? result[ACTIONS_KEY] : [];
}

async function getNoteIndex(): Promise<NoteIndexItem[]> {
  const result = await chrome.storage.local.get(NOTE_INDEX_KEY);
  return Array.isArray(result[NOTE_INDEX_KEY]) ? result[NOTE_INDEX_KEY] : [];
}

async function getRecipes(): Promise<CaptureRecipe[]> {
  const result = await chrome.storage.local.get(RECIPES_KEY);
  return Array.isArray(result[RECIPES_KEY]) && result[RECIPES_KEY].length ? result[RECIPES_KEY] : DEFAULT_RECIPES;
}

async function updateBadge(): Promise<void> {
  const count = (await getPendingActions()).length;
  await chrome.action.setBadgeText({ text: count ? String(Math.min(count, 99)) : '' });
  await chrome.action.setBadgeBackgroundColor({ color: '#7567ff' });
}

async function notify(title: string, message: string): Promise<void> {
  const settings = await getSettings();
  if (!settings.notificationsEnabled) return;
  const allowed = await chrome.permissions.contains({ permissions: ['notifications'] });
  if (!allowed) return;
  await chrome.notifications.create({
    type: 'basic',
    iconUrl: 'icons/icon-128.png',
    title,
    message
  });
}

function actionSourceKey(action: MarkPinAction): string | null {
  return action.operation === 'notes.upsertExternal'
    ? `${action.input.source.type}:${action.input.source.id}`
    : null;
}

async function queueAction(input: unknown): Promise<MarkPinAction> {
  const parsed = safeParseMarkPinAction(input);
  if (!parsed.success) throw new Error('INVALID_MARKPIN_ACTION');
  const actions = await getPendingActions();
  const sourceKey = actionSourceKey(parsed.data);
  const next = [
    ...actions.filter((action) => action.id !== parsed.data.id && (!sourceKey || actionSourceKey(action) !== sourceKey)),
    parsed.data
  ].slice(-300);
  await chrome.storage.local.set({ [ACTIONS_KEY]: next });
  await updateBadge();
  const settings = await getSettings();
  const appUrl = new URL(settings.markPinUrl);
  const tabs = await chrome.tabs.query({});
  let delivered = false;
  for (const tab of tabs) {
    if (!tab.id || !tab.url) continue;
    try {
      const tabUrl = new URL(tab.url);
      if (tabUrl.origin !== appUrl.origin || !tabUrl.pathname.startsWith(appUrl.pathname)) continue;
    } catch {
      continue;
    }
    const sent = await chrome.tabs.sendMessage(tab.id, { type: 'MARKPIN_NEW_ACTION', actions: [parsed.data] })
      .then(() => true)
      .catch(() => false);
    delivered ||= sent;
  }
  if (!delivered) await notify('Ação salva no MarkPin Companion', 'Abra o MarkPin para aplicar ou sincronizar a alteração pendente.');
  return parsed.data;
}

async function acknowledgeAction(actionId: string): Promise<void> {
  const actions = await getPendingActions();
  await chrome.storage.local.set({ [ACTIONS_KEY]: actions.filter((action) => action.id !== actionId) });
  await updateBadge();
}

async function registerChatScript(): Promise<void> {
  const hasPermission = await chrome.permissions.contains({ origins: ['https://chatgpt.com/*'] });
  const scripts = await chrome.scripting.getRegisteredContentScripts();
  const registered = scripts.some((script) => script.id === CHAT_SCRIPT_ID);
  if (!hasPermission && registered) await chrome.scripting.unregisterContentScripts({ ids: [CHAT_SCRIPT_ID] });
  if (hasPermission && !registered) {
    await chrome.scripting.registerContentScripts([{
      id: CHAT_SCRIPT_ID,
      matches: ['https://chatgpt.com/*'],
      js: ['chat-adapter.js'],
      runAt: 'document_idle',
      persistAcrossSessions: true
    }]);
  }
  const settings = await getSettings();
  await setSettings({ ...settings, chatgptEnabled: hasPermission });
}

async function installMenus(): Promise<void> {
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({ id: 'markpin-root', title: 'MarkPin', contexts: ['page', 'selection', 'link', 'image', 'video'] });
  chrome.contextMenus.create({ id: 'markpin-save-selection', parentId: 'markpin-root', title: 'Salvar seleção', contexts: ['selection'] });
  chrome.contextMenus.create({ id: 'markpin-save-page', parentId: 'markpin-root', title: 'Salvar página como Markdown', contexts: ['page'] });
  chrome.contextMenus.create({ id: 'markpin-save-link', parentId: 'markpin-root', title: 'Salvar link', contexts: ['link'] });
  chrome.contextMenus.create({ id: 'markpin-save-media', parentId: 'markpin-root', title: 'Salvar mídia', contexts: ['image', 'video'] });
  chrome.contextMenus.create({ id: 'markpin-daily', parentId: 'markpin-root', title: 'Adicionar à caixa diária', contexts: ['page', 'selection', 'link'] });
  chrome.contextMenus.create({ id: 'markpin-research', parentId: 'markpin-root', title: 'Adicionar à pesquisa ativa', contexts: ['page', 'selection', 'link'] });
  chrome.contextMenus.create({ id: 'markpin-dev', parentId: 'markpin-root', title: 'Captura para desenvolvimento', contexts: ['selection'] });
  chrome.contextMenus.create({ id: 'markpin-code', parentId: 'markpin-dev', title: 'Salvar como snippet', contexts: ['selection'] });
  chrome.contextMenus.create({ id: 'markpin-error', parentId: 'markpin-dev', title: 'Registrar erro/log', contexts: ['selection'] });
  chrome.contextMenus.create({ id: 'markpin-command', parentId: 'markpin-dev', title: 'Salvar comando', contexts: ['selection'] });
  chrome.contextMenus.create({ id: 'markpin-adr', parentId: 'markpin-dev', title: 'Criar ADR', contexts: ['selection'] });
}

function captureSource(tab: chrome.tabs.Tab | undefined) {
  return {
    type: 'web-page',
    id: tab?.url || crypto.randomUUID(),
    url: tab?.url,
    title: tab?.title
  };
}

function formatCapture(title: string, content: string, url = ''): string {
  return `# ${title}\n\n${content.trim()}\n\n---\n\nFonte: ${url || 'não informada'}\nCapturado em: ${new Date().toLocaleString('pt-BR')}\n`;
}

async function addDailyInboxItem(input: { title: string; content: string; url?: string }): Promise<MarkPinAction> {
  const day = new Date().toISOString().slice(0, 10);
  const result = await chrome.storage.local.get(DAILY_ITEMS_KEY);
  const all = (result[DAILY_ITEMS_KEY] || {}) as Record<string, Array<typeof input & { id: string; capturedAt: string }>>;
  all[day] = [...(all[day] || []), { ...input, id: crypto.randomUUID(), capturedAt: new Date().toISOString() }].slice(-300);
  await chrome.storage.local.set({ [DAILY_ITEMS_KEY]: all });
  const content = [`# Caixa de entrada — ${day}`, '', ...all[day].flatMap((item) => [
    `## ${item.title}`,
    '', item.content.trim(), '', item.url ? `Fonte: ${item.url}` : '', `Capturado em: ${new Date(item.capturedAt).toLocaleString('pt-BR')}`, ''
  ])].join('\n');
  return queueAction(upsertExternalNoteAction({
    source: { type: 'daily-inbox', id: day },
    title: `Caixa de entrada — ${day}`,
    content,
    tags: ['inbox', 'captura'],
    folder: 'Caixa de entrada',
    client: 'markpin-companion',
    execution: 'auto',
    reason: 'Atualização da caixa de entrada diária'
  }));
}

async function capture(input: { title: string; content: string; url?: string; tags?: string[]; folder?: string; sourceType?: string }): Promise<MarkPinAction> {
  const settings = await getSettings();
  if (settings.dailyInboxEnabled) return addDailyInboxItem(input);
  return queueAction(createNoteAction({
    title: input.title,
    content: formatCapture(input.title, input.content, input.url),
    tags: input.tags ?? ['captura'],
    folder: input.folder ?? settings.captureFolder,
    source: input.url ? { type: input.sourceType ?? 'web-page', id: input.url, url: input.url, title: input.title } : undefined,
    client: 'markpin-companion',
    reason: 'Conteúdo capturado pelo navegador'
  }));
}

async function extractPage(tabId: number): Promise<{ title: string; url: string; content: string }> {
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const root = document.querySelector('article, main, [role="main"]') || document.body;
      const clone = root.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('script,style,noscript,nav,footer,header,button,form').forEach((node) => node.remove());
      const lines: string[] = [];
      const walk = (node: Node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          const value = node.textContent?.replace(/\s+/g, ' ').trim();
          if (value) lines.push(value);
          return;
        }
        if (!(node instanceof HTMLElement)) return;
        const tag = node.tagName.toLowerCase();
        if (/^h[1-6]$/.test(tag)) lines.push(`\n${'#'.repeat(Number(tag[1]))} `);
        if (tag === 'li') lines.push('\n- ');
        if (tag === 'blockquote') lines.push('\n> ');
        if (tag === 'br') lines.push('\n');
        if (tag === 'a') {
          const label = node.textContent?.trim() || node.getAttribute('href') || '';
          const href = node.getAttribute('href') || '';
          lines.push(`[${label}](${new URL(href, location.href).href})`);
          return;
        }
        if (tag === 'pre') {
          lines.push(`\n\n\`\`\`\n${node.textContent || ''}\n\`\`\`\n\n`);
          return;
        }
        [...node.childNodes].forEach(walk);
        if (['p', 'div', 'section', 'article', 'ul', 'ol'].includes(tag)) lines.push('\n');
      };
      walk(clone);
      return {
        title: document.title || 'Página salva',
        url: location.href,
        content: lines.join('').replace(/\n{3,}/g, '\n\n').trim().slice(0, 2_000_000)
      };
    }
  });
  const value = results[0]?.result;
  if (!value) throw new Error('PAGE_EXTRACTION_FAILED');
  return value;
}

async function getResearchSession(): Promise<ResearchSession | null> {
  const result = await chrome.storage.local.get(RESEARCH_KEY);
  return (result[RESEARCH_KEY] as ResearchSession | undefined) ?? null;
}

async function syncResearchSession(session: ResearchSession): Promise<void> {
  await chrome.storage.local.set({ [RESEARCH_KEY]: session });
  const body = [
    `# Pesquisa — ${session.title}`, '',
    `Iniciada em: ${new Date(session.startedAt).toLocaleString('pt-BR')}`, '',
    ...session.items.flatMap((item, index) => [
      `## ${index + 1}. ${item.title}`, '', item.excerpt, '', `[Abrir fonte](${item.url})`, `Capturado em: ${new Date(item.capturedAt).toLocaleString('pt-BR')}`, ''
    ])
  ].join('\n');
  await queueAction(upsertExternalNoteAction({
    source: { type: 'research-session', id: session.id },
    title: `Pesquisa — ${session.title}`,
    content: body,
    tags: ['pesquisa', 'fontes'],
    folder: 'Pesquisas',
    client: 'markpin-companion',
    execution: 'auto',
    reason: 'Sincronização da sessão de pesquisa'
  }));
}

async function addToResearch(input: { title: string; url: string; excerpt: string }): Promise<void> {
  const session = await getResearchSession();
  if (!session?.active) throw new Error('NO_ACTIVE_RESEARCH');
  const next: ResearchSession = {
    ...session,
    items: [...session.items, { id: crypto.randomUUID(), ...input, capturedAt: new Date().toISOString() }].slice(-500)
  };
  await syncResearchSession(next);
}

async function saveTabsWorkspace(title?: string): Promise<SavedWorkspace> {
  const granted = await chrome.permissions.contains({ permissions: ['tabs'] });
  if (!granted) throw new Error('TABS_PERMISSION_REQUIRED');
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const workspace: SavedWorkspace = {
    id: crypto.randomUUID(),
    title: title?.trim() || `Workspace — ${new Date().toLocaleString('pt-BR')}`,
    createdAt: new Date().toISOString(),
    tabs: tabs.filter((tab) => tab.url && /^https?:/.test(tab.url)).map((tab) => ({ title: tab.title || tab.url!, url: tab.url! }))
  };
  const result = await chrome.storage.local.get(WORKSPACES_KEY);
  const workspaces = [...((result[WORKSPACES_KEY] as SavedWorkspace[] | undefined) ?? []), workspace].slice(-50);
  await chrome.storage.local.set({ [WORKSPACES_KEY]: workspaces });
  const content = [`# ${workspace.title}`, '', ...workspace.tabs.map((tab) => `- [${tab.title}](${tab.url})`)].join('\n');
  await queueAction(createNoteAction({
    title: workspace.title,
    content,
    tags: ['workspace', 'abas'],
    folder: 'Workspaces',
    source: { type: 'browser-workspace', id: workspace.id },
    client: 'markpin-companion',
    reason: 'Workspace de abas salvo'
  }));
  return workspace;
}

async function restoreWorkspace(id: string): Promise<void> {
  const result = await chrome.storage.local.get(WORKSPACES_KEY);
  const workspace = ((result[WORKSPACES_KEY] as SavedWorkspace[] | undefined) ?? []).find((item) => item.id === id);
  if (!workspace) throw new Error('WORKSPACE_NOT_FOUND');
  for (const tab of workspace.tabs) await chrome.tabs.create({ url: tab.url, active: false });
}

async function applyRecipe(recipeId: string, input: { title: string; content: string; url?: string }): Promise<MarkPinAction> {
  const recipe = (await getRecipes()).find((item) => item.id === recipeId);
  if (!recipe) throw new Error('RECIPE_NOT_FOUND');
  const title = `${recipe.titlePrefix}${input.title}`.slice(0, 240);
  const content = recipe.template
    .replaceAll('{{title}}', title)
    .replaceAll('{{content}}', input.content)
    .replaceAll('{{url}}', input.url || '');
  return queueAction(createNoteAction({
    title,
    content,
    tags: recipe.tags,
    folder: recipe.folder,
    source: input.url ? { type: 'recipe-capture', id: `${recipe.id}:${input.url}:${Date.now()}`, url: input.url, title: input.title } : undefined,
    client: 'markpin-companion',
    reason: `Receita aplicada: ${recipe.name}`
  }));
}

async function sendDraftToChat(prompt: string): Promise<void> {
  const tabs = await chrome.tabs.query({ url: ['https://chatgpt.com/*'] });
  const tab = tabs.find((item) => item.active) ?? tabs[0];
  if (tab?.id) {
    await chrome.tabs.update(tab.id, { active: true });
    await chrome.tabs.sendMessage(tab.id, { type: 'MARKPIN_CHAT_INSERT_DRAFT', prompt }).catch(async () => {
      await chrome.storage.local.set({ [PENDING_DRAFT_KEY]: prompt });
      await chrome.tabs.reload(tab.id!);
    });
    return;
  }
  await chrome.storage.local.set({ [PENDING_DRAFT_KEY]: prompt });
  await chrome.tabs.create({ url: 'https://chatgpt.com/', active: true });
}

async function activeTab(): Promise<chrome.tabs.Tab | undefined> {
  return (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
}

chrome.runtime.onInstalled.addListener(() => {
  void installMenus();
  void registerChatScript();
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  void chrome.storage.local.get(RECIPES_KEY).then((value) => {
    if (!value[RECIPES_KEY]) return chrome.storage.local.set({ [RECIPES_KEY]: DEFAULT_RECIPES });
  });
  void updateBadge();
});
chrome.runtime.onStartup.addListener(() => {
  void registerChatScript();
  void updateBadge();
});
chrome.permissions.onAdded.addListener(() => void registerChatScript());
chrome.permissions.onRemoved.addListener(() => void registerChatScript());

chrome.contextMenus.onClicked.addListener((info, tab) => {
  void (async () => {
    const title = tab?.title || 'Captura do navegador';
    const url = info.pageUrl || tab?.url || '';
    if (info.menuItemId === 'markpin-save-selection' && info.selectionText) {
      await capture({ title: `Captura — ${title}`, content: `> ${info.selectionText.split('\n').join('\n> ')}`, url, tags: ['captura', 'citação'] });
    } else if (info.menuItemId === 'markpin-save-page' && tab?.id) {
      const page = await extractPage(tab.id);
      await capture({ ...page, tags: ['web', 'artigo'] });
    } else if (info.menuItemId === 'markpin-save-link' && info.linkUrl) {
      await capture({ title, content: `[${title}](${info.linkUrl})`, url: info.linkUrl, tags: ['link'] });
    } else if (info.menuItemId === 'markpin-save-media' && info.srcUrl) {
      await capture({ title: `Mídia — ${title}`, content: `![Mídia capturada](${info.srcUrl})`, url, tags: ['mídia'] });
    } else if (info.menuItemId === 'markpin-daily') {
      await addDailyInboxItem({ title, content: info.selectionText || info.linkUrl || `Página: ${url}`, url });
    } else if (info.menuItemId === 'markpin-research') {
      await addToResearch({ title, url, excerpt: info.selectionText || info.linkUrl || title });
    } else if (info.menuItemId === 'markpin-code' && info.selectionText) {
      await capture({ title: `Snippet — ${title}`, content: `\`\`\`\n${info.selectionText}\n\`\`\``, url, tags: ['snippet', 'código'], folder: 'Desenvolvimento/Snippets' });
    } else if (info.menuItemId === 'markpin-error' && info.selectionText) {
      await applyRecipe('bug', { title, content: info.selectionText, url });
    } else if (info.menuItemId === 'markpin-command' && info.selectionText) {
      await capture({ title: `Comando — ${title}`, content: `\`\`\`bash\n${info.selectionText}\n\`\`\``, url, tags: ['comando'], folder: 'Desenvolvimento/Comandos' });
    } else if (info.menuItemId === 'markpin-adr' && info.selectionText) {
      await applyRecipe('adr', { title, content: info.selectionText, url });
    }
  })().catch((error) => void notify('Falha na captura', error instanceof Error ? error.message : String(error)));
});

chrome.commands.onCommand.addListener((command) => {
  void (async () => {
    const tab = await activeTab();
    if (command === 'markpin-open-panel' || command === 'markpin-quick-note') {
      if (tab?.windowId !== undefined) await chrome.sidePanel.open({ windowId: tab.windowId });
      return;
    }
    if (command === 'markpin-add-current-page' && tab?.id) {
      const page = await extractPage(tab.id);
      await capture({ ...page, tags: ['web'] });
      return;
    }
    if (command === 'markpin-save-selection' && tab?.id) {
      const result = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => window.getSelection()?.toString() || '' });
      const selection = result[0]?.result?.trim();
      if (selection) await capture({ title: `Captura — ${tab.title || 'Navegador'}`, content: selection, url: tab.url, tags: ['captura'] });
    }
  })();
});

chrome.omnibox.onInputChanged.addListener((text, suggest) => {
  void getNoteIndex().then((notes) => {
    const query = text.toLocaleLowerCase();
    suggest(notes.filter((note) => `${note.title} ${note.folder} ${note.tags.join(' ')}`.toLocaleLowerCase().includes(query)).slice(0, 6).map((note) => ({
      content: `note:${note.id}`,
      description: `<match>${note.title.replace(/[<>&]/g, '')}</match> <dim>${note.folder || note.excerpt}</dim>`
    })));
  });
});
chrome.omnibox.onInputEntered.addListener((text) => {
  void (async () => {
    const settings = await getSettings();
    const id = text.startsWith('note:') ? text.slice(5) : '';
    const url = id ? `${settings.markPinUrl}#note=${encodeURIComponent(id)}` : `${settings.markPinUrl}#search=${encodeURIComponent(text)}`;
    await chrome.tabs.create({ url });
  })();
});

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  const request = message as Record<string, unknown> & { type?: string };
  void (async () => {
    switch (request.type) {
      case 'MARKPIN_QUEUE_ACTION':
        sendResponse({ ok: true, action: await queueAction(request.action) });
        break;
      case 'MARKPIN_GET_PENDING':
        sendResponse({ ok: true, actions: await getPendingActions() });
        break;
      case 'MARKPIN_ACK_ACTION':
        if (typeof request.actionId === 'string') await acknowledgeAction(request.actionId);
        sendResponse({ ok: true });
        break;
      case 'MARKPIN_GET_SETTINGS':
        sendResponse({ ok: true, settings: await getSettings() });
        break;
      case 'MARKPIN_SET_SETTINGS':
        if (request.settings) await setSettings(request.settings as CompanionSettings);
        sendResponse({ ok: true, settings: await getSettings() });
        break;
      case 'MARKPIN_REGISTER_URL': {
        if (typeof request.url !== 'string') throw new Error('URL_REQUIRED');
        const settings = await getSettings();
        await setSettings({ ...settings, markPinUrl: request.url });
        sendResponse({ ok: true });
        break;
      }
      case 'MARKPIN_OPEN_APP': {
        const settings = await getSettings();
        const suffix = typeof request.hash === 'string' ? request.hash : '';
        await chrome.tabs.create({ url: `${settings.markPinUrl}${suffix}` });
        sendResponse({ ok: true });
        break;
      }
      case 'MARKPIN_REFRESH_PERMISSIONS':
        await registerChatScript();
        sendResponse({ ok: true, settings: await getSettings() });
        break;
      case 'MARKPIN_UPDATE_NOTE_INDEX':
        await chrome.storage.local.set({ [NOTE_INDEX_KEY]: Array.isArray(request.notes) ? request.notes : [] });
        sendResponse({ ok: true });
        break;
      case 'MARKPIN_GET_STATE': {
        const stored = await chrome.storage.local.get([SYNC_CONFIGS_KEY, RESEARCH_KEY, WORKSPACES_KEY]);
        sendResponse({
          ok: true,
          settings: await getSettings(),
          actions: await getPendingActions(),
          notes: await getNoteIndex(),
          syncConfigs: stored[SYNC_CONFIGS_KEY] ?? {},
          research: stored[RESEARCH_KEY] ?? null,
          workspaces: stored[WORKSPACES_KEY] ?? [],
          recipes: await getRecipes()
        });
        break;
      }
      case 'MARKPIN_CHAT_SYNC_UPDATE': {
        const payload = request.payload as { conversationId: string; title: string; url: string; markdown: string; messageCount: number; hash: string };
        const configsResult = await chrome.storage.local.get(SYNC_CONFIGS_KEY);
        const configs = (configsResult[SYNC_CONFIGS_KEY] ?? {}) as Record<string, ConversationSyncConfig>;
        const config = configs[payload.conversationId];
        if (!config?.enabled || config.lastHash === payload.hash) {
          sendResponse({ ok: true, skipped: true });
          break;
        }
        configs[payload.conversationId] = { ...config, title: payload.title, url: payload.url, lastHash: payload.hash, updatedAt: new Date().toISOString() };
        await chrome.storage.local.set({ [SYNC_CONFIGS_KEY]: configs });
        const settings = await getSettings();
        const action = upsertExternalNoteAction({
          source: { type: 'chatgpt-conversation', id: payload.conversationId, url: payload.url, title: payload.title },
          title: payload.title,
          content: payload.markdown,
          tags: ['chatgpt', 'conversa'],
          folder: settings.syncFolder,
          client: 'chatgpt-web',
          execution: 'auto',
          conversationId: payload.conversationId,
          reason: `Sincronização automática de ${payload.messageCount} mensagens`
        });
        await queueAction(action);
        sendResponse({ ok: true, action });
        break;
      }
      case 'MARKPIN_CHAT_SET_SYNC': {
        const payload = request.payload as { conversationId: string; title: string; url: string; enabled: boolean; includeUser?: boolean; includeAssistant?: boolean };
        const configsResult = await chrome.storage.local.get(SYNC_CONFIGS_KEY);
        const configs = (configsResult[SYNC_CONFIGS_KEY] ?? {}) as Record<string, ConversationSyncConfig>;
        const settings = await getSettings();
        configs[payload.conversationId] = {
          conversationId: payload.conversationId,
          title: payload.title,
          url: payload.url,
          enabled: payload.enabled,
          includeUser: payload.includeUser ?? settings.syncUserMessages,
          includeAssistant: payload.includeAssistant ?? settings.syncAssistantMessages,
          updatedAt: new Date().toISOString()
        };
        await chrome.storage.local.set({ [SYNC_CONFIGS_KEY]: configs });
        sendResponse({ ok: true, config: configs[payload.conversationId] });
        break;
      }
      case 'MARKPIN_CHAT_GET_SYNC': {
        const conversationId = String(request.conversationId || '');
        const stored = await chrome.storage.local.get(SYNC_CONFIGS_KEY);
        sendResponse({ ok: true, config: ((stored[SYNC_CONFIGS_KEY] ?? {}) as Record<string, ConversationSyncConfig>)[conversationId] ?? null, settings: await getSettings() });
        break;
      }
      case 'MARKPIN_CHAT_READY': {
        const stored = await chrome.storage.local.get(PENDING_DRAFT_KEY);
        const prompt = stored[PENDING_DRAFT_KEY] as string | undefined;
        if (prompt) await chrome.storage.local.remove(PENDING_DRAFT_KEY);
        sendResponse({ ok: true, prompt });
        break;
      }
      case 'MARKPIN_SEND_TO_CHAT':
        await sendDraftToChat(String(request.prompt || ''));
        sendResponse({ ok: true });
        break;
      case 'MARKPIN_START_RESEARCH': {
        const session: ResearchSession = { id: crypto.randomUUID(), title: String(request.title || 'Pesquisa'), startedAt: new Date().toISOString(), active: true, items: [] };
        await chrome.storage.local.set({ [RESEARCH_KEY]: session });
        await syncResearchSession(session);
        sendResponse({ ok: true, research: session });
        break;
      }
      case 'MARKPIN_STOP_RESEARCH': {
        const session = await getResearchSession();
        if (session) await chrome.storage.local.set({ [RESEARCH_KEY]: { ...session, active: false } });
        sendResponse({ ok: true });
        break;
      }
      case 'MARKPIN_ADD_CURRENT_TO_RESEARCH': {
        const tab = await activeTab();
        if (!tab?.url) throw new Error('ACTIVE_TAB_UNAVAILABLE');
        let excerpt = tab.title || tab.url;
        if (tab.id) {
          const result = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => window.getSelection()?.toString() || document.querySelector('meta[name="description"]')?.getAttribute('content') || '' });
          excerpt = result[0]?.result || excerpt;
        }
        await addToResearch({ title: tab.title || tab.url, url: tab.url, excerpt });
        sendResponse({ ok: true, research: await getResearchSession() });
        break;
      }
      case 'MARKPIN_CAPTURE_CURRENT_PAGE': {
        const tab = await activeTab();
        if (!tab?.id) throw new Error('ACTIVE_TAB_UNAVAILABLE');
        const page = await extractPage(tab.id);
        sendResponse({ ok: true, action: await capture({ ...page, tags: ['web', 'artigo'] }) });
        break;
      }
      case 'MARKPIN_SAVE_WORKSPACE':
        sendResponse({ ok: true, workspace: await saveTabsWorkspace(typeof request.title === 'string' ? request.title : undefined) });
        break;
      case 'MARKPIN_RESTORE_WORKSPACE':
        await restoreWorkspace(String(request.workspaceId || ''));
        sendResponse({ ok: true });
        break;
      case 'MARKPIN_APPLY_RECIPE':
        sendResponse({ ok: true, action: await applyRecipe(String(request.recipeId || ''), request.input as { title: string; content: string; url?: string }) });
        break;
      case 'MARKPIN_SET_RECIPES': {
        const recipes = Array.isArray(request.recipes) ? request.recipes as CaptureRecipe[] : [];
        await chrome.storage.local.set({ [RECIPES_KEY]: recipes });
        sendResponse({ ok: true, recipes });
        break;
      }
      case 'MARKPIN_REQUEST_NOTIFICATIONS': {
        const granted = await chrome.permissions.request({ permissions: ['notifications'] });
        const settings = await getSettings();
        await setSettings({ ...settings, notificationsEnabled: granted });
        sendResponse({ ok: true, granted });
        break;
      }
      case 'MARKPIN_GET_ACTIVE_TAB': {
        const tab = await activeTab();
        sendResponse({ ok: true, tab: tab ? { id: tab.id, title: tab.title, url: tab.url } : null });
        break;
      }
      case 'MARKPIN_TOGGLE_ACTIVE_CHAT_SYNC': {
        const tab = await activeTab();
        if (!tab?.id || !tab.url?.startsWith('https://chatgpt.com/')) throw new Error('OPEN_CHATGPT_CONVERSATION');
        const response = await chrome.tabs.sendMessage(tab.id, { type: 'MARKPIN_CHAT_TOGGLE_SYNC' });
        sendResponse({ ok: true, ...response });
        break;
      }
      case 'MARKPIN_APPLY_RECIPE_CURRENT': {
        const tab = await activeTab();
        if (!tab?.id) throw new Error('ACTIVE_TAB_UNAVAILABLE');
        const result = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => window.getSelection()?.toString() || document.querySelector('meta[name="description"]')?.getAttribute('content') || document.title });
        const content = result[0]?.result || tab.title || '';
        sendResponse({ ok: true, action: await applyRecipe(String(request.recipeId || ''), { title: tab.title || 'Captura', content, url: tab.url }) });
        break;
      }
      case 'MARKPIN_OPEN_NOTE': {
        const settings = await getSettings();
        await chrome.tabs.create({ url: `${settings.markPinUrl}#note=${encodeURIComponent(String(request.noteId || ''))}` });
        sendResponse({ ok: true });
        break;
      }
      case 'MARKPIN_CHAT_INSERT_DRAFT':
        sendResponse({ ok: false, error: 'CONTENT_SCRIPT_ONLY' });
        break;
      default:
        if (sender.tab && request.type === 'MARKPIN_CHAT_ACTIVE_STATUS') sendResponse({ ok: true });
        else sendResponse({ ok: false, error: 'UNKNOWN_MESSAGE' });
    }
  })().catch((error: unknown) => sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) }));
  return true;
});
