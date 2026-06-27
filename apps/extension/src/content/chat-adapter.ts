import { createNoteAction, safeParseMarkPinAction } from '@protocol';

const MARKER = 'data-markpin-enhanced';
const SYNC_ID = 'markpin-conversation-sync';

function text(node: Element): string {
  return (node.textContent || '').trim();
}

function escapeMarkdown(value: string): string {
  return value.replace(/([\\`*_{}\[\]()#+\-.!>])/g, '\\$1');
}

function nodeToMarkdown(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent || '';
  if (!(node instanceof Element)) return '';
  return elementToMarkdown(node);
}

function elementToMarkdown(element: Element): string {
  const tag = element.tagName.toLowerCase();
  if (tag === 'pre') {
    const code = element.querySelector('code');
    const language = [...(code?.classList ?? [])].find((item) => item.startsWith('language-'))?.replace('language-', '') ?? '';
    return `\n\n\`\`\`${language}\n${code?.textContent ?? element.textContent ?? ''}\n\`\`\`\n\n`;
  }
  if (/^h[1-6]$/.test(tag)) return `${'#'.repeat(Number(tag[1]))} ${text(element)}\n\n`;
  if (tag === 'p') return `${[...element.childNodes].map(nodeToMarkdown).join('')}\n\n`;
  if (tag === 'blockquote') return text(element).split('\n').map((line) => `> ${line}`).join('\n') + '\n\n';
  if (tag === 'ul' || tag === 'ol') return [...element.children].map((child, index) => `${tag === 'ol' ? `${index + 1}.` : '-'} ${text(child)}`).join('\n') + '\n\n';
  if (tag === 'a') return `[${text(element)}](${element.getAttribute('href') || ''})`;
  if (tag === 'strong' || tag === 'b') return `**${text(element)}**`;
  if (tag === 'em' || tag === 'i') return `*${text(element)}*`;
  if (tag === 'code') return `\`${element.textContent || ''}\``;
  if (tag === 'br') return '\n';
  if (tag === 'table') return `\n\n${text(element)}\n\n`;
  return [...element.childNodes].map(nodeToMarkdown).join('');
}

function extractMarkdown(container: Element): string {
  const content = container.querySelector('.markdown, [class*="markdown"], [data-message-content]') || container;
  return [...content.childNodes].map(nodeToMarkdown).join('').replace(/\n{3,}/g, '\n\n').trim() || escapeMarkdown(text(content));
}

function findStructuredAction(container: Element) {
  for (const code of container.querySelectorAll('pre code, code')) {
    try {
      const parsed = JSON.parse(code.textContent || '');
      const result = safeParseMarkPinAction(parsed);
      if (result.success) return result.data;
    } catch {
      // Normal code blocks are ignored.
    }
  }
  return null;
}

function roleMessages(): Array<{ role: 'user' | 'assistant'; element: Element }> {
  const direct = [...document.querySelectorAll('[data-message-author-role]')]
    .map((element) => ({ role: element.getAttribute('data-message-author-role'), element }))
    .filter((item): item is { role: 'user' | 'assistant'; element: Element } => item.role === 'user' || item.role === 'assistant');
  if (direct.length) return direct;
  return [...document.querySelectorAll('article, [data-testid*="conversation-turn"]')].map((element) => {
    const label = `${element.getAttribute('aria-label') || ''} ${element.textContent?.slice(0, 50) || ''}`;
    return { role: /you said|usuário|user/i.test(label) ? 'user' as const : 'assistant' as const, element };
  });
}

function assistantMessages(): Element[] {
  return roleMessages().filter((item) => item.role === 'assistant').map((item) => item.element);
}

function conversationId(): string {
  return location.pathname.match(/\/c\/([^/?#]+)/)?.[1] || location.pathname.match(/\/g\/[^/]+\/c\/([^/?#]+)/)?.[1] || `page-${location.pathname.replace(/\W+/g, '-').slice(0, 120)}`;
}

function conversationTitle(): string {
  const raw = document.title.replace(/\s*[|—-]\s*ChatGPT.*$/i, '').replace(/^ChatGPT\s*[|—-]\s*/i, '').trim();
  const firstUser = roleMessages().find((item) => item.role === 'user');
  return (raw && raw !== 'ChatGPT' ? raw : firstUser ? text(firstUser.element).slice(0, 100) : 'Conversa do ChatGPT') || 'Conversa do ChatGPT';
}

function simpleHash(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

interface SyncState {
  enabled: boolean;
  includeUser: boolean;
  includeAssistant: boolean;
}

let syncState: SyncState = { enabled: false, includeUser: true, includeAssistant: true };
let syncTimer: number | undefined;
let currentConversationId = conversationId();

function renderConversationMarkdown(): { markdown: string; count: number; hash: string } {
  const messages = roleMessages().filter((item) => item.role === 'user' ? syncState.includeUser : syncState.includeAssistant);
  const title = conversationTitle();
  const body = messages.flatMap((item) => [
    `## ${item.role === 'user' ? 'Usuário' : 'ChatGPT'}`,
    '', extractMarkdown(item.element), ''
  ]).join('\n');
  const markdown = [
    '---',
    'source: chatgpt',
    `conversationId: "${conversationId()}"`,
    `sourceUrl: "${location.href.replace(/"/g, '%22')}"`,
    'sync: active',
    '---', '',
    `# ${title}`, '', body
  ].join('\n').replace(/\n{4,}/g, '\n\n\n');
  return { markdown, count: messages.length, hash: simpleHash(markdown) };
}

function updateSyncButton() {
  const button = document.querySelector<HTMLButtonElement>('#markpin-sync-button');
  const status = document.querySelector<HTMLElement>('#markpin-sync-status');
  if (!button || !status) return;
  button.dataset.active = String(syncState.enabled);
  button.textContent = syncState.enabled ? 'Pausar sincronização' : 'Sincronizar com MarkPin';
  status.textContent = syncState.enabled ? 'Conversa sendo mantida em uma única nota' : 'Sincronização desativada';
}

async function loadSyncState() {
  currentConversationId = conversationId();
  const response = await chrome.runtime.sendMessage({ type: 'MARKPIN_CHAT_GET_SYNC', conversationId: currentConversationId });
  const config = response?.config;
  syncState = {
    enabled: Boolean(config?.enabled),
    includeUser: config?.includeUser ?? response?.settings?.syncUserMessages ?? true,
    includeAssistant: config?.includeAssistant ?? response?.settings?.syncAssistantMessages ?? true
  };
  updateSyncButton();
  if (syncState.enabled) scheduleSync(100);
}

async function toggleSync() {
  syncState.enabled = !syncState.enabled;
  await chrome.runtime.sendMessage({
    type: 'MARKPIN_CHAT_SET_SYNC',
    payload: {
      conversationId: conversationId(),
      title: conversationTitle(),
      url: location.href,
      enabled: syncState.enabled,
      includeUser: syncState.includeUser,
      includeAssistant: syncState.includeAssistant
    }
  });
  updateSyncButton();
  if (syncState.enabled) scheduleSync(50);
}

function scheduleSync(delay = 1200) {
  if (!syncState.enabled) return;
  if (syncTimer) window.clearTimeout(syncTimer);
  syncTimer = window.setTimeout(() => {
    const payload = renderConversationMarkdown();
    void chrome.runtime.sendMessage({
      type: 'MARKPIN_CHAT_SYNC_UPDATE',
      payload: {
        conversationId: conversationId(),
        title: conversationTitle(),
        url: location.href,
        markdown: payload.markdown,
        messageCount: payload.count,
        hash: payload.hash
      }
    }).then((response) => {
      const status = document.querySelector<HTMLElement>('#markpin-sync-status');
      if (status && !response?.skipped) status.textContent = `Sincronizado às ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    });
  }, delay);
}

function installSyncWidget() {
  if (document.getElementById(SYNC_ID)) return;
  const wrapper = document.createElement('div');
  wrapper.id = SYNC_ID;
  wrapper.innerHTML = `
    <button id="markpin-sync-button" type="button">Sincronizar com MarkPin</button>
    <span id="markpin-sync-status">Sincronização desativada</span>
  `;
  wrapper.querySelector('button')?.addEventListener('click', () => void toggleSync());
  document.body.append(wrapper);
  updateSyncButton();
}

function enhance(container: Element) {
  if (container.getAttribute(MARKER) === 'true') return;
  container.setAttribute(MARKER, 'true');
  const toolbar = document.createElement('div');
  toolbar.className = 'markpin-chat-toolbar';
  const action = findStructuredAction(container);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'markpin-save-button';
  button.textContent = action ? 'Enviar ação ao MarkPin' : 'Salvar no MarkPin';
  button.addEventListener('click', async () => {
    button.disabled = true;
    const original = button.textContent || 'Salvar no MarkPin';
    button.textContent = 'Enviando…';
    try {
      const content = extractMarkdown(container);
      const payload = action ?? createNoteAction({
        title: content.split('\n').find(Boolean)?.replace(/^#+\s*/, '').slice(0, 90) || 'Resposta do ChatGPT',
        content,
        tags: ['chatgpt'],
        folder: 'Capturas/ChatGPT',
        source: { type: 'chatgpt-response', id: `${conversationId()}:${simpleHash(content)}`, url: location.href, title: conversationTitle() },
        client: 'chatgpt-web',
        reason: 'Resposta salva pelo MarkPin Companion'
      });
      const response = await chrome.runtime.sendMessage({ type: 'MARKPIN_QUEUE_ACTION', action: payload });
      if (!response?.ok) throw new Error(response?.error || 'QUEUE_FAILED');
      button.textContent = 'Salvo no MarkPin ✓';
    } catch {
      button.textContent = 'Falha ao salvar';
    } finally {
      window.setTimeout(() => { button.textContent = original; button.disabled = false; }, 1800);
    }
  });
  toolbar.append(button);
  container.append(toolbar);
}

function insertDraft(prompt: string): boolean {
  const textarea = document.querySelector<HTMLTextAreaElement>('#prompt-textarea, textarea[data-id="root"], textarea');
  if (textarea) {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
    setter?.call(textarea, prompt);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    textarea.focus();
    return true;
  }
  const editable = document.querySelector<HTMLElement>('#prompt-textarea[contenteditable="true"], [contenteditable="true"][data-lexical-editor="true"], div[contenteditable="true"]');
  if (editable) {
    editable.focus();
    editable.replaceChildren(document.createTextNode(prompt));
    editable.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: prompt }));
    return true;
  }
  return false;
}

const style = document.createElement('style');
style.textContent = `
  .markpin-chat-toolbar { display:flex; justify-content:flex-end; margin:10px 0 4px; }
  .markpin-save-button { border:1px solid rgba(117,103,255,.5); background:rgba(117,103,255,.12); color:inherit; border-radius:10px; padding:8px 12px; font:700 13px/1.2 system-ui,sans-serif; cursor:pointer; }
  .markpin-save-button:hover { background:rgba(117,103,255,.22); }
  .markpin-save-button:disabled { opacity:.65; cursor:wait; }
  #${SYNC_ID} { position:fixed; right:18px; bottom:82px; z-index:2147483645; display:flex; flex-direction:column; align-items:flex-end; gap:5px; font-family:system-ui,sans-serif; pointer-events:none; }
  #${SYNC_ID} button { pointer-events:auto; border:1px solid rgba(117,103,255,.6); background:#17152b; color:#f3f1ff; border-radius:999px; padding:10px 15px; box-shadow:0 10px 35px rgba(0,0,0,.28); font-size:13px; font-weight:750; cursor:pointer; }
  #${SYNC_ID} button[data-active="true"] { background:#166448; border-color:#35bf8b; }
  #${SYNC_ID} span { padding:3px 8px; border-radius:999px; background:rgba(0,0,0,.68); color:#ddd; font-size:10px; }
`;
document.documentElement.append(style);

let scanTimer: number | undefined;
function scan() {
  if (scanTimer) window.clearTimeout(scanTimer);
  scanTimer = window.setTimeout(() => {
    installSyncWidget();
    assistantMessages().forEach(enhance);
    if (currentConversationId !== conversationId()) void loadSyncState();
    scheduleSync();
  }, 180);
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'MARKPIN_CHAT_INSERT_DRAFT') {
    const inserted = insertDraft(String(message.prompt || ''));
    sendResponse({ ok: inserted });
  }
  if (message?.type === 'MARKPIN_CHAT_TOGGLE_SYNC') {
    void toggleSync().then(() => sendResponse({ ok: true, enabled: syncState.enabled }));
    return true;
  }
});

void chrome.runtime.sendMessage({ type: 'MARKPIN_CHAT_READY' }).then((response) => {
  if (response?.prompt) window.setTimeout(() => insertDraft(response.prompt), 600);
});

installSyncWidget();
void loadSyncState();
scan();
new MutationObserver(scan).observe(document.body, { childList: true, subtree: true, characterData: true });
