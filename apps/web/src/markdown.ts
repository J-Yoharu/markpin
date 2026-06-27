import DOMPurify from 'dompurify';
import { marked } from 'marked';

marked.setOptions({ gfm: true, breaks: false });

function expandWikiLinks(markdown: string): string {
  return markdown.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_match, target: string, label?: string) => {
    const safeTarget = encodeURIComponent(target.trim());
    const text = (label || target).trim();
    return `[${text}](#note=${safeTarget})`;
  });
}

function expandCallouts(markdown: string): string {
  return markdown.replace(
    /^:::(note|tip|info|warning|danger)\s*\n([\s\S]*?)\n:::\s*$/gm,
    (_match, type: string, body: string) => `<section class="callout callout-${type}"><strong>${type.toUpperCase()}</strong>\n\n${body}</section>`
  );
}

export function renderMarkdown(markdown: string): string {
  const expanded = expandCallouts(expandWikiLinks(markdown));
  const html = marked.parse(expanded, { async: false }) as string;
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    ADD_ATTR: ['target', 'rel', 'class', 'data-note-link'],
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'srcdoc']
  });
}

export function markdownToPlainText(markdown: string): string {
  const container = document.createElement('div');
  container.innerHTML = renderMarkdown(markdown);
  return container.textContent?.trim() ?? '';
}
