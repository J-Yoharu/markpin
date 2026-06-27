import type { AppSettings, NoteDocument, NoteMeta } from './types';
import { renderMarkdown } from './markdown';

export interface PipController {
  update(note: NoteDocument): void;
  updateNotes(notes: NoteMeta[]): void;
  close(): void;
}

interface FloatingNoteOptions {
  note: NoteDocument;
  notes: NoteMeta[];
  theme: AppSettings['theme'];
  language: AppSettings['language'];
  onSave: (noteId: string, content: string, title: string) => Promise<NoteDocument>;
  onSelect: (noteId: string) => Promise<NoteDocument | null>;
  onCreate: () => Promise<NoteDocument>;
}

function resolveTheme(theme: AppSettings['theme']) {
  if (theme !== 'system') return theme;
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export async function openFloatingNote({ note, notes, theme, language, onSave, onSelect, onCreate }: FloatingNoteOptions): Promise<PipController> {
  const pipApi = window.documentPictureInPicture;
  const floatingWindow = pipApi
    ? await pipApi.requestWindow({ width: 520, height: 680, preferInitialWindowPlacement: true })
    : window.open('', 'markpin-floating-note', 'popup,width=520,height=680');

  if (!floatingWindow) throw new Error('FLOATING_WINDOW_BLOCKED');
  const appliedTheme = resolveTheme(theme);
  const labels = language === 'en' ? {
    navigate: 'Browse notes', newNote: 'New note', back: 'Back to app', edit: 'Edit', preview: 'Preview',
    search: 'Search notes...', saved: 'Saved locally', saving: 'Saving…', saveError: 'Save failed',
    empty: 'No notes found.', emptyMarkdown: 'Empty Markdown', words: 'words'
  } : {
    navigate: 'Navegar nas notas', newNote: 'Nova nota', back: 'Voltar ao aplicativo', edit: 'Editar', preview: 'Preview',
    search: 'Buscar notas...', saved: 'Salvo localmente', saving: 'Salvando…', saveError: 'Falha ao salvar',
    empty: 'Nenhuma nota encontrada.', emptyMarkdown: 'Markdown vazio', words: 'palavras'
  };
  floatingWindow.document.title = `MarkPin — ${note.meta.title}`;
  floatingWindow.document.documentElement.dataset.theme = appliedTheme;
  floatingWindow.document.body.innerHTML = `
    <main class="pip-shell">
      <header class="pip-header">
        <button id="pip-library" class="icon-button" aria-label="${labels.navigate}" title="${labels.navigate}">☰</button>
        <div class="pip-title-wrap"><small>MARKPIN</small><input id="pip-title" aria-label="Título" /></div>
        <button id="pip-new" class="icon-button" aria-label="${labels.newNote}" title="${labels.newNote}">＋</button>
        <button id="pip-main" class="icon-button" aria-label="${labels.back}" title="${labels.back}">↗</button>
      </header>
      <section id="pip-browser" class="pip-browser" hidden>
        <div class="pip-search"><span>⌕</span><input id="pip-search" placeholder="${labels.search}" autocomplete="off" /></div>
        <div id="pip-notes" class="pip-notes"></div>
      </section>
      <section class="pip-workspace">
        <nav class="pip-tabs"><button id="pip-edit" class="active">${labels.edit}</button><button id="pip-preview">${labels.preview}</button></nav>
        <textarea id="pip-editor" spellcheck="true"></textarea>
        <article id="pip-rendered" hidden></article>
      </section>
      <footer><span id="pip-status">${labels.saved}</span><span id="pip-stats"></span></footer>
    </main>`;

  const style = floatingWindow.document.createElement('style');
  style.textContent = `
    :root { color-scheme: dark; font-family: Inter, ui-sans-serif, system-ui, sans-serif; --bg:#0b1020; --surface:#12182a; --surface2:#1a2238; --line:#ffffff18; --text:#eef1ff; --muted:#a7b0d1; --accent:#7567ff; }
    :root[data-theme="light"] { color-scheme: light; --bg:#f6f7fb; --surface:#fff; --surface2:#edf0f8; --line:#171b3218; --text:#171a2b; --muted:#626b88; --accent:#6554ed; }
    * { box-sizing:border-box; }
    body { margin:0; min-height:100vh; background:var(--bg); color:var(--text); }
    button,input,textarea { font:inherit; }
    button { color:inherit; }
    .pip-shell { display:grid; grid-template-rows:auto minmax(0,1fr) auto; height:100vh; overflow:hidden; }
    .pip-header { display:flex; align-items:center; gap:9px; min-height:60px; padding:9px 11px; border-bottom:1px solid var(--line); background:color-mix(in srgb,var(--surface) 95%,transparent); }
    .pip-title-wrap { min-width:0; flex:1; }
    small { display:block; color:var(--muted); font-size:9px; letter-spacing:.16em; font-weight:850; }
    #pip-title { width:100%; border:0; background:transparent; color:inherit; font-size:16px; font-weight:780; outline:0; padding:3px 0; }
    .icon-button { width:38px; height:38px; border:1px solid var(--line); background:var(--surface2); border-radius:10px; cursor:pointer; font-size:18px; }
    .icon-button:hover { border-color:color-mix(in srgb,var(--accent) 55%,var(--line)); }
    .pip-workspace { min-height:0; display:grid; grid-template-rows:auto minmax(0,1fr); overflow:hidden; }
    .pip-tabs { height:42px; display:flex; align-items:center; justify-content:center; gap:5px; border-bottom:1px solid var(--line); background:var(--surface); }
    .pip-tabs button { border:0; background:transparent; color:var(--muted); border-radius:8px; padding:7px 13px; cursor:pointer; font-size:12px; font-weight:750; }
    .pip-tabs button.active { background:var(--surface2); color:var(--text); }
    textarea { resize:none; border:0; outline:0; padding:20px; background:transparent; color:inherit; font:15px/1.7 ui-monospace,SFMono-Regular,Consolas,monospace; width:100%; height:100%; }
    article { padding:22px; overflow:auto; font-size:15px; line-height:1.75; }
    article h1 { font-size:27px; border-bottom:1px solid var(--line); padding-bottom:10px; }
    article h2 { font-size:21px; margin-top:28px; }
    article pre { overflow:auto; padding:13px; border-radius:10px; background:color-mix(in srgb,var(--bg) 75%,#000); }
    article a { color:var(--accent); }
    footer { display:flex; justify-content:space-between; align-items:center; min-height:34px; padding:7px 12px; border-top:1px solid var(--line); color:var(--muted); font-size:11px; background:var(--surface); }
    .pip-browser { position:absolute; z-index:20; inset:60px 0 34px; display:grid; grid-template-rows:auto minmax(0,1fr); background:color-mix(in srgb,var(--bg) 97%,transparent); backdrop-filter:blur(18px); }
    .pip-browser[hidden] { display:none; }
    .pip-search { display:flex; align-items:center; gap:8px; margin:12px; padding:0 12px; min-height:44px; border:1px solid var(--line); border-radius:12px; background:var(--surface); color:var(--muted); }
    .pip-search input { min-width:0; flex:1; border:0; outline:0; background:transparent; color:var(--text); font-size:14px; }
    .pip-notes { overflow:auto; padding:0 10px 14px; }
    .pip-note { width:100%; display:block; text-align:left; border:1px solid transparent; border-radius:12px; background:transparent; padding:12px; cursor:pointer; margin-bottom:5px; }
    .pip-note:hover,.pip-note.active { background:var(--surface); border-color:var(--line); }
    .pip-note strong { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:14px; }
    .pip-note span { display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; margin-top:5px; color:var(--muted); font-size:11px; line-height:1.45; }
    .pip-empty { padding:30px; text-align:center; color:var(--muted); font-size:13px; }
  `;
  floatingWindow.document.head.append(style);

  const editor = floatingWindow.document.querySelector<HTMLTextAreaElement>('#pip-editor')!;
  const title = floatingWindow.document.querySelector<HTMLInputElement>('#pip-title')!;
  const rendered = floatingWindow.document.querySelector<HTMLElement>('#pip-rendered')!;
  const editButton = floatingWindow.document.querySelector<HTMLButtonElement>('#pip-edit')!;
  const previewButton = floatingWindow.document.querySelector<HTMLButtonElement>('#pip-preview')!;
  const status = floatingWindow.document.querySelector<HTMLElement>('#pip-status')!;
  const stats = floatingWindow.document.querySelector<HTMLElement>('#pip-stats')!;
  const browser = floatingWindow.document.querySelector<HTMLElement>('#pip-browser')!;
  const search = floatingWindow.document.querySelector<HTMLInputElement>('#pip-search')!;
  const notesList = floatingWindow.document.querySelector<HTMLElement>('#pip-notes')!;

  let activeNote = note;
  let availableNotes = notes;
  let saveTimer: number | undefined;
  let saving: Promise<NoteDocument> | null = null;

  const updateStats = () => {
    const words = editor.value.trim() ? editor.value.trim().split(/\s+/u).length : 0;
    stats.textContent = `${words} ${labels.words}`;
  };

  const populate = (next: NoteDocument) => {
    activeNote = next;
    title.value = next.meta.title;
    editor.value = next.content;
    rendered.innerHTML = renderMarkdown(next.content);
    floatingWindow.document.title = `MarkPin — ${next.meta.title}`;
    updateStats();
    renderNoteList(search.value);
  };

  const persist = async () => {
    if (saveTimer) floatingWindow.clearTimeout(saveTimer);
    status.textContent = labels.saving;
    saving = onSave(activeNote.meta.id, editor.value, title.value.trim() || activeNote.meta.title);
    try {
      const saved = await saving;
      activeNote = saved;
      status.textContent = labels.saved;
      return saved;
    } catch {
      status.textContent = labels.saveError;
      throw new Error('PIP_SAVE_FAILED');
    } finally {
      saving = null;
    }
  };

  const scheduleSave = () => {
    status.textContent = labels.saving;
    if (saveTimer) floatingWindow.clearTimeout(saveTimer);
    saveTimer = floatingWindow.setTimeout(() => void persist(), 500);
  };

  const renderNoteList = (query = '') => {
    const needle = query.trim().toLocaleLowerCase();
    notesList.replaceChildren();
    const filtered = availableNotes.filter((item) => !needle || `${item.title} ${item.excerpt}`.toLocaleLowerCase().includes(needle));
    if (!filtered.length) {
      const empty = floatingWindow.document.createElement('div');
      empty.className = 'pip-empty';
      empty.textContent = labels.empty;
      notesList.append(empty);
      return;
    }
    for (const item of filtered) {
      const button = floatingWindow.document.createElement('button');
      button.className = `pip-note${item.id === activeNote.meta.id ? ' active' : ''}`;
      const strong = floatingWindow.document.createElement('strong');
      strong.textContent = item.title;
      const excerpt = floatingWindow.document.createElement('span');
      excerpt.textContent = item.excerpt || labels.emptyMarkdown;
      button.append(strong, excerpt);
      button.addEventListener('click', async () => {
        button.disabled = true;
        try {
          await persist();
          const selected = await onSelect(item.id);
          if (selected) {
            populate(selected);
            browser.hidden = true;
          }
        } finally {
          button.disabled = false;
        }
      });
      notesList.append(button);
    }
  };

  populate(note);

  editor.addEventListener('input', () => {
    rendered.innerHTML = renderMarkdown(editor.value);
    updateStats();
    scheduleSave();
  });
  title.addEventListener('input', scheduleSave);
  title.addEventListener('change', () => void persist());
  editButton.addEventListener('click', () => {
    editor.hidden = false;
    rendered.hidden = true;
    editButton.classList.add('active');
    previewButton.classList.remove('active');
  });
  previewButton.addEventListener('click', () => {
    rendered.innerHTML = renderMarkdown(editor.value);
    editor.hidden = true;
    rendered.hidden = false;
    previewButton.classList.add('active');
    editButton.classList.remove('active');
  });
  floatingWindow.document.querySelector('#pip-library')?.addEventListener('click', () => {
    browser.hidden = !browser.hidden;
    if (!browser.hidden) {
      search.focus();
      renderNoteList(search.value);
    }
  });
  search.addEventListener('input', () => renderNoteList(search.value));
  floatingWindow.document.querySelector('#pip-new')?.addEventListener('click', async () => {
    await persist();
    const created = await onCreate();
    availableNotes = [created.meta, ...availableNotes.filter((item) => item.id !== created.meta.id)];
    populate(created);
    browser.hidden = true;
    editor.focus();
  });
  floatingWindow.document.querySelector('#pip-main')?.addEventListener('click', () => window.focus());
  floatingWindow.addEventListener('pagehide', () => { if (saveTimer || saving) void persist(); });

  return {
    update: populate,
    updateNotes: (nextNotes) => { availableNotes = nextNotes; renderNoteList(search.value); },
    close: () => floatingWindow.close()
  };
}
