import { createNoteAction, safeParseMarkPinAction } from '@protocol';

const MARKER = 'data-markpin-enhanced';

function text(node: Element): string {
  return (node.textContent || '').trim();
}

function escapeMarkdown(value: string): string {
  return value.replace(/([\\`*_{}\[\]()#+\-.!>])/g, '\\$1');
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
  if (tag === 'ul' || tag === 'ol') {
    return [...element.children].map((child, index) => `${tag === 'ol' ? `${index + 1}.` : '-'} ${text(child)}`).join('\n') + '\n\n';
  }
  if (tag === 'a') return `[${text(element)}](${element.getAttribute('href') || ''})`;
  if (tag === 'strong' || tag === 'b') return `**${text(element)}**`;
  if (tag === 'em' || tag === 'i') return `*${text(element)}*`;
  if (tag === 'code') return `\`${element.textContent || ''}\``;
  if (tag === 'br') return '\n';
  if (tag === 'table') return `\n\n${text(element)}\n\n`;
  return [...element.childNodes].map(nodeToMarkdown).join('');
}

function nodeToMarkdown(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent || '';
  if (node instanceof Element) return elementToMarkdown(node);
  return '';
}

function extractMarkdown(container: Element): string {
  const content = container.querySelector('.markdown, [class*="markdown"], [data-message-content]') || container;
  const markdown = [...content.childNodes].map(nodeToMarkdown).join('').replace(/\n{3,}/g, '\n\n').trim();
  return markdown || escapeMarkdown(text(content));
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

function assistantMessages(): Element[] {
  const direct = [...document.querySelectorAll('[data-message-author-role="assistant"]')];
  if (direct.length) return direct;
  return [...document.querySelectorAll('article, [data-testid*="conversation-turn"]')].filter((element) => {
    const label = element.getAttribute('data-message-author-role') || element.getAttribute('aria-label') || '';
    return /assistant|chatgpt/i.test(label) || Boolean(element.querySelector('.markdown'));
  });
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
    button.textContent = 'Enviando…';
    try {
      const payload = action ?? createNoteAction({
        title: extractMarkdown(container).split('\n').find(Boolean)?.replace(/^#+\s*/, '').slice(0, 90) || 'Resposta do ChatGPT',
        content: extractMarkdown(container),
        tags: ['chatgpt'],
        client: 'chatgpt-web',
        reason: 'Resposta salva pelo MarkPin Companion'
      });
      const response = await chrome.runtime.sendMessage({ type: 'MARKPIN_QUEUE_ACTION', action: payload });
      if (!response?.ok) throw new Error(response?.error || 'QUEUE_FAILED');
      button.textContent = 'Salvo no MarkPin ✓';
      window.setTimeout(() => { button.textContent = action ? 'Enviar ação ao MarkPin' : 'Salvar no MarkPin'; button.disabled = false; }, 1800);
    } catch {
      button.textContent = 'Falha ao salvar';
      window.setTimeout(() => { button.textContent = action ? 'Enviar ação ao MarkPin' : 'Salvar no MarkPin'; button.disabled = false; }, 1800);
    }
  });
  toolbar.append(button);
  container.append(toolbar);
}

const style = document.createElement('style');
style.textContent = `
  .markpin-chat-toolbar { display:flex; justify-content:flex-end; margin:6px 0 2px; }
  .markpin-save-button { border:1px solid rgba(117,103,255,.45); background:rgba(117,103,255,.1); color:inherit; border-radius:8px; padding:5px 9px; font:600 11px/1.2 system-ui,sans-serif; cursor:pointer; }
  .markpin-save-button:hover { background:rgba(117,103,255,.2); }
  .markpin-save-button:disabled { opacity:.65; cursor:wait; }
`;
document.documentElement.append(style);

let scanTimer: number | undefined;
function scan() {
  if (scanTimer) window.clearTimeout(scanTimer);
  scanTimer = window.setTimeout(() => assistantMessages().forEach(enhance), 120);
}
scan();
new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
