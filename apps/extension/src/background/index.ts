import { createNoteAction, safeParseMarkPinAction, type MarkPinAction } from '@protocol';

interface CompanionSettings {
  markPinUrl: string;
  chatgptEnabled: boolean;
}

const DEFAULT_SETTINGS: CompanionSettings = {
  markPinUrl: 'http://localhost:5173/',
  chatgptEnabled: false
};
const ACTIONS_KEY = 'pendingActions';
const SETTINGS_KEY = 'settings';
const CHAT_SCRIPT_ID = 'markpin-chatgpt-adapter';

async function getSettings(): Promise<CompanionSettings> {
  const result = await chrome.storage.local.get(SETTINGS_KEY);
  return { ...DEFAULT_SETTINGS, ...(result[SETTINGS_KEY] as Partial<CompanionSettings> | undefined) };
}

async function setSettings(settings: CompanionSettings): Promise<void> {
  await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
}

async function getPendingActions(): Promise<MarkPinAction[]> {
  const result = await chrome.storage.local.get(ACTIONS_KEY);
  return Array.isArray(result[ACTIONS_KEY]) ? result[ACTIONS_KEY] : [];
}

async function updateBadge(): Promise<void> {
  const count = (await getPendingActions()).length;
  await chrome.action.setBadgeText({ text: count ? String(Math.min(count, 99)) : '' });
  await chrome.action.setBadgeBackgroundColor({ color: '#7567ff' });
}

async function queueAction(input: unknown): Promise<MarkPinAction> {
  const parsed = safeParseMarkPinAction(input);
  if (!parsed.success) throw new Error('INVALID_MARKPIN_ACTION');
  const actions = await getPendingActions();
  const next = [...actions.filter((action) => action.id !== parsed.data.id), parsed.data].slice(-200);
  await chrome.storage.local.set({ [ACTIONS_KEY]: next });
  await updateBadge();
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (!tab.id) continue;
    void chrome.tabs.sendMessage(tab.id, { type: 'MARKPIN_NEW_ACTION', actions: [parsed.data] }).catch(() => undefined);
  }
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

async function installMenus() {
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({
    id: 'markpin-save-selection',
    title: 'Salvar seleção no MarkPin',
    contexts: ['selection']
  });
  chrome.contextMenus.create({
    id: 'markpin-save-page',
    title: 'Salvar página no MarkPin',
    contexts: ['page']
  });
}

chrome.runtime.onInstalled.addListener(() => {
  void installMenus();
  void registerChatScript();
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  void updateBadge();
});
chrome.runtime.onStartup.addListener(() => {
  void registerChatScript();
  void updateBadge();
});
chrome.permissions.onAdded.addListener(() => void registerChatScript());
chrome.permissions.onRemoved.addListener(() => void registerChatScript());

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'markpin-save-selection' && info.selectionText) {
    void queueAction(createNoteAction({
      title: `Captura — ${tab?.title || 'Navegador'}`,
      content: info.selectionText,
      tags: ['captura'],
      client: 'markpin-companion',
      reason: `Seleção capturada de ${tab?.url || 'uma página'}`
    }));
  }
  if (info.menuItemId === 'markpin-save-page') {
    void queueAction(createNoteAction({
      title: tab?.title || 'Página salva',
      content: `# ${tab?.title || 'Página salva'}\n\nFonte: ${tab?.url || ''}\n`,
      tags: ['web'],
      client: 'markpin-companion',
      reason: 'Página salva pelo menu de contexto'
    }));
  }
});

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  const request = message as { type?: string; action?: unknown; actionId?: string; settings?: CompanionSettings; url?: string };
  void (async () => {
    switch (request.type) {
      case 'MARKPIN_QUEUE_ACTION':
        sendResponse({ ok: true, action: await queueAction(request.action) });
        break;
      case 'MARKPIN_GET_PENDING':
        sendResponse({ ok: true, actions: await getPendingActions() });
        break;
      case 'MARKPIN_ACK_ACTION':
        if (request.actionId) await acknowledgeAction(request.actionId);
        sendResponse({ ok: true });
        break;
      case 'MARKPIN_GET_SETTINGS':
        sendResponse({ ok: true, settings: await getSettings() });
        break;
      case 'MARKPIN_SET_SETTINGS':
        if (request.settings) await setSettings(request.settings);
        sendResponse({ ok: true });
        break;
      case 'MARKPIN_REGISTER_URL': {
        if (!request.url) throw new Error('URL_REQUIRED');
        const url = new URL(request.url);
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error('INVALID_URL');
        const settings = await getSettings();
        await setSettings({ ...settings, markPinUrl: url.href });
        sendResponse({ ok: true });
        break;
      }
      case 'MARKPIN_OPEN_APP': {
        const settings = await getSettings();
        await chrome.tabs.create({ url: settings.markPinUrl });
        sendResponse({ ok: true });
        break;
      }
      case 'MARKPIN_REFRESH_PERMISSIONS':
        await registerChatScript();
        sendResponse({ ok: true, settings: await getSettings() });
        break;
      default:
        sendResponse({ ok: false, error: 'UNKNOWN_MESSAGE' });
    }
  })().catch((error: unknown) => sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) }));
  return true;
});
