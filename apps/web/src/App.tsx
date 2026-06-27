import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Archive,
  Bot,
  Check,
  ChevronDown,
  Clock3,
  Code2,
  Download,
  ExternalLink,
  Eye,
  FilePlus2,
  FileText,
  Folder,
  Heart,
  History,
  ImagePlus,
  Inbox,
  Languages,
  LayoutPanelLeft,
  Moon,
  Maximize2,
  Menu,
  MonitorUp,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  Tags,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import type { MarkPinAction } from '@protocol';
import { safeParseMarkPinAction } from '@protocol';
import { MarkdownEditor } from './components/MarkdownEditor';
import { FolderAutocomplete, TagsAutocomplete } from './components/AutocompleteFields';
import { renderMarkdown } from './markdown';
import { openFloatingNote, type PipController } from './pip';
import {
  createNote,
  estimateStorage,
  exportLibrary,
  findNoteBySource,
  getNote,
  getSettings,
  importLibrary,
  isStoragePersistent,
  listHistory,
  listShareableNoteIndex,
  listNotes,
  permanentlyDeleteNote,
  readHistory,
  requestPersistentStorage,
  restoreHistory,
  saveNote,
  saveSettings,
  seedIfEmpty,
  subscribeStorage,
  updateNoteMeta
} from './storage/repository';
import type { AppSettings, HistoryEntry, NoteDocument, NoteMeta, SearchDocument } from './types';
import { useExtensionBridge } from './hooks/useExtensionBridge';
import { usePwa } from './hooks/usePwa';

type Section = 'all' | 'pinned' | 'favorites' | 'archive' | 'trash';
type SaveStatus = 'saved' | 'saving' | 'error';

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const companionUrl = (import.meta.env.VITE_COMPANION_URL || import.meta.env.VITE_EXTENSION_STORE_URL) as string | undefined;

function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function escapeFileName(value: string) {
  return value.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'nota';
}

function actionLabel(action: MarkPinAction) {
  switch (action.operation) {
    case 'notes.create': return `Criar “${action.input.title}”`;
    case 'notes.append': return 'Acrescentar conteúdo';
    case 'notes.replace': return 'Substituir conteúdo';
    case 'notes.addTags': return `Adicionar tags: ${action.input.tags.join(', ')}`;
    case 'notes.upsertExternal': return `Sincronizar “${action.input.title}”`;
  }
}

export function App() {
  const { t, i18n } = useTranslation();
  const [notes, setNotes] = useState<NoteMeta[]>([]);
  const [current, setCurrent] = useState<NoteDocument | null>(null);
  const [content, setContent] = useState('');
  const [title, setTitle] = useState('');
  const [folder, setFolder] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [settings, setAppSettings] = useState<AppSettings | null>(null);
  const [section, setSection] = useState<Section>('all');
  const [query, setQuery] = useState('');
  const [searchIds, setSearchIds] = useState<string[] | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [dirty, setDirty] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mobileLibraryOpen, setMobileLibraryOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>([]);
  const [historyPreview, setHistoryPreview] = useState<{ entry: HistoryEntry; content: string } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aiInboxOpen, setAiInboxOpen] = useState(false);
  const [storageInfo, setStorageInfo] = useState<{ persistent: boolean; usage: number; quota: number } | null>(null);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(() => window.matchMedia('(display-mode: standalone)').matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const saveTimer = useRef<number | undefined>(undefined);
  const lastSnapshotAt = useRef(0);
  const pipController = useRef<PipController | null>(null);
  const currentIdRef = useRef<string | null>(null);
  const searchWorker = useRef<Worker | null>(null);
  const { connected: extensionConnected, actions, acknowledge, publishNoteIndex, sendToChat } = useExtensionBridge();
  const autoApplyingRef = useRef(new Set<string>());
  const pwa = usePwa();

  useEffect(() => {
    if (!extensionConnected) return;
    void listShareableNoteIndex().then((index) => publishNoteIndex(index));
  }, [extensionConnected, notes, publishNoteIndex]);

  const refreshNotes = useCallback(async () => setNotes(await listNotes()), []);

  useEffect(() => { currentIdRef.current = current?.meta.id ?? null; }, [current]);

  const loadNote = useCallback(async (id: string) => {
    const document = await getNote(id);
    if (!document) return;
    setCurrent(document);
    currentIdRef.current = document.meta.id;
    setContent(document.content);
    setTitle(document.meta.title);
    setFolder(document.meta.folder);
    setTagsInput(document.meta.tags.join(', '));
    setDirty(false);
    localStorage.setItem('markpin.lastNoteId', id);
    pipController.current?.update(document);
  }, []);

  useEffect(() => {
    void (async () => {
      const loadedSettings = await getSettings();
      setAppSettings(loadedSettings);
      if (i18n.language !== loadedSettings.language) await i18n.changeLanguage(loadedSettings.language);
      const seeded = await seedIfEmpty();
      await refreshNotes();
      const lastId = localStorage.getItem('markpin.lastNoteId');
      await loadNote(lastId || seeded.meta.id);
      const [persistent, estimate] = await Promise.all([isStoragePersistent(), estimateStorage()]);
      setStorageInfo({ persistent, usage: estimate.usage ?? 0, quota: estimate.quota ?? 0 });
    })();
    const unsubscribe = subscribeStorage(() => void refreshNotes());
    const displayMode = window.matchMedia('(display-mode: standalone)');
    const updateStandalone = () => setIsStandalone(displayMode.matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    displayMode.addEventListener('change', updateStandalone);
    return () => { unsubscribe(); displayMode.removeEventListener('change', updateStandalone); };
  }, [i18n, loadNote, refreshNotes]);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  useEffect(() => {
    const handleHash = () => {
      const hash = window.location.hash;
      if (hash === '#new') void handleCreateNote();
      if (hash === '#ai-inbox') setAiInboxOpen(true);
      const noteId = new URLSearchParams(hash.replace(/^#/, '')).get('note');
      const search = new URLSearchParams(hash.replace(/^#/, '')).get('search');
      if (noteId) void loadNote(noteId);
      if (search) setQuery(search);
    };
    handleHash();
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, [loadNote]);

  const saveCurrent = useCallback(async (forceSnapshot = false) => {
    if (!current || !dirty) return;
    setSaveStatus('saving');
    try {
      const now = Date.now();
      const snapshot = forceSnapshot || now - lastSnapshotAt.current > 30_000;
      const updated = await saveNote(
        current.meta.id,
        {
          content,
          title,
          folder,
          tags: tagsInput.split(',').map((tag) => tag.trim()).filter(Boolean)
        },
        { snapshot, operation: 'update' }
      );
      if (snapshot) lastSnapshotAt.current = now;
      setCurrent(updated);
      setDirty(false);
      setSaveStatus('saved');
      await refreshNotes();
    } catch (error) {
      console.error(error);
      setSaveStatus('error');
    }
  }, [content, current, dirty, folder, refreshNotes, tagsInput, title]);

  useEffect(() => {
    if (!dirty) return;
    setSaveStatus('saving');
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => void saveCurrent(), 650);
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
  }, [content, title, folder, tagsInput, dirty, saveCurrent]);

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [dirty]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.key.toLowerCase() === 'n') {
        event.preventDefault();
        void handleCreateNote();
      }
      if (mod && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void saveCurrent(true);
      }
      if (mod && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        document.querySelector<HTMLInputElement>('#global-search')?.focus();
      }
      if (event.key === 'Escape') setFocusMode(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  useEffect(() => {
    if (!query.trim()) {
      setSearchIds(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      searchWorker.current ??= new Worker(new URL('./workers/search.worker.ts', import.meta.url), { type: 'module' });
      const documents = (await Promise.all(notes.filter((note) => !note.trashed).map(async (meta) => {
        const document = await getNote(meta.id);
        if (!document) return null;
        const searchable: SearchDocument = {
          id: meta.id,
          title: meta.title,
          content: document.content,
          tags: meta.tags,
          folder: meta.folder,
          sensitive: meta.sensitive,
          aiAccess: meta.aiAccess
        };
        return searchable;
      }))).filter((item): item is SearchDocument => Boolean(item));
      const requestId = crypto.randomUUID();
      searchWorker.current!.onmessage = (event: MessageEvent<{ requestId: string; results: string[] }>) => {
        if (event.data.requestId === requestId) setSearchIds(event.data.results);
      };
      searchWorker.current.postMessage({ requestId, query, documents });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [notes, query]);

  useEffect(() => () => searchWorker.current?.terminate(), []);

  useEffect(() => {
    pipController.current?.updateNotes(notes.filter((note) => !note.trashed && !note.archived));
  }, [notes]);

  async function handleCreateNote() {
    await saveCurrent();
    const created = await createNote();
    await refreshNotes();
    await loadNote(created.meta.id);
  }

  async function handleSelectNote(id: string) {
    setMobileLibraryOpen(false);
    setSidebarOpen(false);
    if (id === current?.meta.id) return;
    await saveCurrent();
    await loadNote(id);
  }

  async function updateMeta(changes: Partial<NoteMeta>) {
    if (!current) return;
    const meta = await updateNoteMeta(current.meta.id, changes);
    setCurrent({ ...current, meta });
    await refreshNotes();
  }

  async function openHistory() {
    if (!current) return;
    await saveCurrent(true);
    setHistoryEntries(await listHistory(current.meta.id));
    setHistoryOpen(true);
  }

  async function previewHistory(entry: HistoryEntry) {
    setHistoryPreview({ entry, content: await readHistory(entry) });
  }

  async function restoreVersion(entry: HistoryEntry) {
    if (!current) return;
    const restored = await restoreHistory(current.meta.id, entry.id);
    setCurrent(restored);
    setContent(restored.content);
    setDirty(false);
    setHistoryOpen(false);
    setHistoryPreview(null);
    await refreshNotes();
  }

  async function openPip() {
    if (!current || !settings) return;
    pipController.current?.close();
    const opening = openFloatingNote({
      note: { ...current, content, meta: { ...current.meta, title } },
      notes: notes.filter((note) => !note.trashed && !note.archived),
      theme: settings.theme,
      language: settings.language,
      onSave: async (noteId, nextContent, nextTitle) => {
        const now = Date.now();
        const snapshot = now - lastSnapshotAt.current > 30_000;
        const saved = await saveNote(noteId, { content: nextContent, title: nextTitle }, { snapshot, operation: 'update' });
        if (snapshot) lastSnapshotAt.current = now;
        if (currentIdRef.current === noteId) {
          setCurrent(saved);
          setContent(saved.content);
          setTitle(saved.meta.title);
          setDirty(false);
          setSaveStatus('saved');
        }
        await refreshNotes();
        return saved;
      },
      onSelect: async (noteId) => {
        const selected = await getNote(noteId);
        if (!selected) return null;
        setCurrent(selected);
        currentIdRef.current = selected.meta.id;
        setContent(selected.content);
        setTitle(selected.meta.title);
        setFolder(selected.meta.folder);
        setTagsInput(selected.meta.tags.join(', '));
        setDirty(false);
        localStorage.setItem('markpin.lastNoteId', noteId);
        return selected;
      },
      onCreate: async () => {
        const created = await createNote();
        await refreshNotes();
        setCurrent(created);
        currentIdRef.current = created.meta.id;
        setContent(created.content);
        setTitle(created.meta.title);
        setFolder(created.meta.folder);
        setTagsInput(created.meta.tags.join(', '));
        setDirty(false);
        localStorage.setItem('markpin.lastNoteId', created.meta.id);
        return created;
      }
    });
    void saveCurrent();
    pipController.current = await opening;
  }

  async function applyAction(action: MarkPinAction) {
    const parsed = safeParseMarkPinAction(action);
    if (!parsed.success) throw new Error('INVALID_ACTION');
    const value = parsed.data;
    if (value.operation === 'notes.create') {
      const created = await createNote({ ...value.input, actor: value.actor, source: value.input.source });
      await refreshNotes();
      await loadNote(created.meta.id);
    } else if (value.operation === 'notes.upsertExternal') {
      const existing = await findNoteBySource(value.input.source.type, value.input.source.id);
      if (existing?.meta.sensitive || existing?.meta.aiAccess === 'blocked' || existing?.meta.aiAccess === 'read') throw new Error('AI_ACCESS_DENIED');
      const updated = existing
        ? await saveNote(existing.meta.id, {
            content: value.input.mode === 'append' ? `${existing.content}

${value.input.content}` : value.input.content,
            title: value.input.title,
            folder: value.input.folder || existing.meta.folder,
            tags: [...new Set([...existing.meta.tags, ...value.input.tags])],
            source: value.input.source
          }, { actor: value.actor, snapshot: true, operation: 'ai-replace' })
        : await createNote({
            title: value.input.title,
            content: value.input.content,
            folder: value.input.folder,
            tags: value.input.tags,
            actor: value.actor,
            source: value.input.source
          });
      await refreshNotes();
      if (!current || current.meta.id === updated.meta.id || (current.meta.source?.type === value.input.source.type && current.meta.source.id === value.input.source.id)) await loadNote(updated.meta.id);
    } else {
      const target = await getNote(value.target.id);
      if (!target) throw new Error('NOTE_NOT_FOUND');
      if (target.meta.sensitive || target.meta.aiAccess === 'blocked' || target.meta.aiAccess === 'read') throw new Error('AI_ACCESS_DENIED');
      if (value.operation === 'notes.append') {
        const separator = value.input.separator === 'none' ? '' : value.input.separator === 'newline' ? '\n' : '\n\n';
        await saveNote(target.meta.id, { content: `${target.content}${separator}${value.input.content}` }, {
          actor: value.actor,
          snapshot: true,
          operation: 'append',
          baseRevision: value.target.baseRevision
        });
      }
      if (value.operation === 'notes.replace') {
        await saveNote(target.meta.id, { content: value.input.content }, {
          actor: value.actor,
          snapshot: true,
          operation: 'ai-replace',
          baseRevision: value.target.baseRevision
        });
      }
      if (value.operation === 'notes.addTags') {
        await updateNoteMeta(target.meta.id, { tags: [...new Set([...target.meta.tags, ...value.input.tags])] });
      }
      await refreshNotes();
      if (current?.meta.id === target.meta.id) await loadNote(target.meta.id);
    }
    acknowledge(value.id, 'applied');
  }

  useEffect(() => {
    for (const action of actions) {
      if (action.execution !== 'auto' || autoApplyingRef.current.has(action.id)) continue;
      autoApplyingRef.current.add(action.id);
      void applyAction(action).catch((error) => {
        console.error('Falha ao aplicar ação automática', error);
        autoApplyingRef.current.delete(action.id);
      });
    }
  }, [actions]);

  function workWithAi() {
    if (!current || current.meta.sensitive || current.meta.aiAccess === 'blocked') return;
    sendToChat(`Trabalhe com esta nota do MarkPin. Preserve o significado e proponha uma versão revisada em Markdown. Ao final, inclua também um bloco de código JSON válido no protocolo markpin-action/v1 usando a operação notes.replace, target.id = "${current.meta.id}", target.baseRevision = "${current.meta.revision}" e input.content contendo a versão completa revisada. Não use notes.delete nem altere sensibilidade.\n\nNota: ${title}\nID: ${current.meta.id}\nRevisão: ${current.meta.revision}\n\n<markpin-note>\n${content}\n</markpin-note>`);
  }

  async function exportCurrent() {
    if (!current) return;
    await saveCurrent();
    downloadBlob(`${escapeFileName(title)}.md`, new Blob([content], { type: 'text/markdown;charset=utf-8' }));
  }

  async function exportBackup() {
    await saveCurrent();
    const backup = await exportLibrary();
    downloadBlob(`markpin-backup-${new Date().toISOString().slice(0, 10)}.json`, new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
  }

  async function handleImport(file: File) {
    if (file.name.toLowerCase().endsWith('.md')) {
      const document = await createNote({ title: file.name.replace(/\.md$/i, ''), content: await file.text() });
      await refreshNotes();
      await loadNote(document.meta.id);
      return;
    }
    const imported = await importLibrary(JSON.parse(await file.text()));
    if (imported > 0) {
      await refreshNotes();
      const first = (await listNotes())[0];
      if (first) await loadNote(first.id);
    }
  }

  async function insertImage(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const markdown = `\n![${file.name}](${String(reader.result)})\n`;
      setContent((currentContent) => `${currentContent}${markdown}`);
      setDirty(true);
    };
    reader.readAsDataURL(file);
  }

  async function changeSettings(next: AppSettings) {
    setAppSettings(next);
    localStorage.setItem('markpin.language', next.language);
    await i18n.changeLanguage(next.language);
    await saveSettings(next);
  }

  async function makePersistent() {
    const persistent = await requestPersistentStorage();
    const estimate = await estimateStorage();
    setStorageInfo({ persistent, usage: estimate.usage ?? 0, quota: estimate.quota ?? 0 });
  }

  async function installPwa() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') setIsStandalone(true);
    setInstallPrompt(null);
  }

  async function toggleTheme() {
    if (!settings) return;
    const nextTheme: AppSettings['theme'] = settings.theme === 'dark' ? 'light' : 'dark';
    await changeSettings({ ...settings, theme: nextTheme });
  }

  const visibleNotes = useMemo(() => {
    const matchingSection = notes.filter((note) => {
      if (section === 'trash') return note.trashed;
      if (note.trashed) return false;
      if (section === 'pinned') return note.pinned;
      if (section === 'favorites') return note.favorite;
      if (section === 'archive') return note.archived;
      return !note.archived;
    });
    return searchIds ? matchingSection.filter((note) => searchIds.includes(note.id)) : matchingSection;
  }, [notes, searchIds, section]);

  const folders = useMemo(() => [...new Set(notes.map((note) => note.folder).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [notes]);
  const availableTags = useMemo(() => [...new Set(notes.flatMap((note) => note.tags))].sort((a, b) => a.localeCompare(b)), [notes]);
  const selectedTags = useMemo(() => tagsInput.split(',').map((tag) => tag.trim()).filter(Boolean), [tagsInput]);
  const previewHtml = useMemo(() => renderMarkdown(content), [content]);
  const layout = settings?.layout ?? 'split';

  if (!settings) return <div className="boot-screen"><div className="brand-mark">M</div><p>MarkPin</p></div>;

  return (
    <div className={`app-shell ${focusMode ? 'focus-mode' : ''}`} data-theme={settings.theme}>
      <header className="topbar">
        <div className="topbar-left">
          <button className="icon-button mobile-only" onClick={() => setSidebarOpen((value) => !value)} aria-label="Menu"><Menu size={21} /></button>
          <button className="icon-button mobile-library-button" onClick={() => setMobileLibraryOpen((value) => !value)} aria-label="Biblioteca"><FileText size={20} /></button>
          <div className="brand"><div className="brand-mark small">M</div><span>MarkPin</span><em>LOCAL</em></div>
          <div className="search-box">
            <Search size={19} />
            <input id="global-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('search')} />
            {query && <button onClick={() => setQuery('')} aria-label={t('clearSearch')}><X size={17} /></button>}
          </div>
        </div>
        <div className="topbar-actions">
          {!extensionConnected && companionUrl && <a className="button companion-button" href={companionUrl} target="_blank" rel="noreferrer"><ExternalLink size={18} /><span className="desktop-label">{t('installExtension')}</span></a>}
          <button className="button ghost" onClick={() => setAiInboxOpen(true)}><Bot size={18} /><span className="desktop-label">{t('aiInbox')}</span>{actions.length > 0 && <b className="badge">{actions.length}</b>}</button>
          <button className="button ghost" onClick={openPip}><MonitorUp size={18} /><span className="desktop-label">{t('floating')}</span></button>
          {installPrompt && !isStandalone && <button className="button primary" onClick={() => void installPwa()}><Download size={18} /><span className="desktop-label">{t('install')}</span></button>}
          <button className="icon-button" onClick={() => void toggleTheme()} aria-label={t('toggleTheme')} title={t('toggleTheme')}>{settings.theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}</button>
          <button className="icon-button" onClick={() => setSettingsOpen(true)} aria-label={t('settings')}><Settings size={19} /></button>
        </div>
      </header>

      <div className="workspace">
        {!focusMode && (
          <aside className={`sidebar ${settings.sidebarCollapsed ? 'collapsed' : ''} ${sidebarOpen ? 'mobile-open' : ''}`}>
            <button className="new-note" onClick={handleCreateNote} title={t('newNote')}><Plus size={20} /><span className="sidebar-label">{t('newNote')}</span><kbd>⌘N</kbd></button>
            <nav className="sidebar-nav">
              <SidebarItem active={section === 'all'} icon={<FileText size={20} />} label={t('allNotes')} count={notes.filter((n) => !n.trashed && !n.archived).length} onClick={() => { setSection('all'); setSidebarOpen(false); }} />
              <SidebarItem active={section === 'pinned'} icon={<Pin size={20} />} label={t('pinned')} count={notes.filter((n) => n.pinned && !n.trashed).length} onClick={() => { setSection('pinned'); setSidebarOpen(false); }} />
              <SidebarItem active={section === 'favorites'} icon={<Heart size={20} />} label={t('favorites')} count={notes.filter((n) => n.favorite && !n.trashed).length} onClick={() => { setSection('favorites'); setSidebarOpen(false); }} />
              <SidebarItem active={section === 'archive'} icon={<Archive size={20} />} label={t('archive')} count={notes.filter((n) => n.archived && !n.trashed).length} onClick={() => { setSection('archive'); setSidebarOpen(false); }} />
              <SidebarItem active={section === 'trash'} icon={<Trash2 size={20} />} label={t('trash')} count={notes.filter((n) => n.trashed).length} onClick={() => { setSection('trash'); setSidebarOpen(false); }} />
            </nav>
            <div className="sidebar-details">
              <div className="sidebar-section"><div className="section-heading"><Folder size={16} />{t('folders')}</div>{folders.slice(0, 8).map((item) => <button key={item} onClick={() => setQuery(item)}>{item}</button>)}</div>
              <div className="sidebar-section"><div className="section-heading"><Tags size={16} />{t('tags')}</div><div className="tag-cloud">{availableTags.slice(0, 12).map((tag) => <button key={tag} onClick={() => setQuery(tag)}>#{tag}</button>)}</div></div>
            </div>
            <div className="sidebar-footer">
              <button className={`connection-pill ${extensionConnected ? 'connected' : ''}`} onClick={() => setAiInboxOpen(true)} title={extensionConnected ? t('extensionConnected') : t('extensionDisconnected')}><span className="connection-dot" /><span className="sidebar-label">{extensionConnected ? t('extensionConnected') : t('extensionDisconnected')}</span></button>
              <button className="collapse-button" onClick={() => void changeSettings({ ...settings, sidebarCollapsed: !settings.sidebarCollapsed })} title={settings.sidebarCollapsed ? t('expandMenu') : t('collapseMenu')}>{settings.sidebarCollapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}<span className="sidebar-label">{settings.sidebarCollapsed ? t('expandMenu') : t('collapseMenu')}</span></button>
            </div>
          </aside>
        )}

        {!focusMode && (
          <section className={`note-list ${mobileLibraryOpen ? 'mobile-open' : ''}`}>
            <div className="note-list-header"><div><span>{section === 'all' ? t('allNotes') : t(section)}</span><small>{visibleNotes.length}</small></div><button onClick={handleCreateNote}><FilePlus2 size={17} /></button></div>
            <div className="note-list-scroll">
              {visibleNotes.map((note) => (
                <button key={note.id} className={`note-card ${current?.meta.id === note.id ? 'active' : ''}`} onClick={() => handleSelectNote(note.id)}>
                  <div className="note-card-top"><strong>{note.title}</strong>{note.sensitive && <ShieldCheck size={14} />}</div>
                  <p>{note.excerpt || 'Markdown vazio'}</p>
                  <footer><span>{new Date(note.updatedAt).toLocaleDateString()}</span><span>{note.wordCount} {t('words')}</span>{note.pinned && <Pin size={12} />}</footer>
                </button>
              ))}
              {visibleNotes.length === 0 && <div className="empty-list"><FileText size={30} /><p>{t('noNotes')}</p></div>}
            </div>
          </section>
        )}

        <main className="document-area">
          {current ? (
            <>
              <div className="document-toolbar">
                <div className="document-identity">
                  <input className="title-input" value={title} onChange={(event) => { setTitle(event.target.value); setDirty(true); }} aria-label={t('noteTitle')} />
                  <div className="meta-row">
                    <FolderAutocomplete
                      value={folder}
                      options={folders}
                      placeholder={t('folder')}
                      createLabel={(value) => t('createFolder', { value })}
                      onChange={(value) => { setFolder(value); setDirty(true); }}
                    />
                    <TagsAutocomplete
                      values={selectedTags}
                      options={availableTags}
                      placeholder={t('tagPlaceholder')}
                      createLabel={(value) => t('createTag', { value })}
                      onChange={(values) => { setTagsInput(values.join(', ')); setDirty(true); }}
                    />
                  </div>
                </div>
                <div className="document-actions">
                  {extensionConnected && !current.meta.sensitive && current.meta.aiAccess !== 'blocked' && <button onClick={workWithAi} title="Trabalhar com IA"><Bot size={17} /></button>}
                  <button className={current.meta.pinned ? 'active' : ''} onClick={() => updateMeta({ pinned: !current.meta.pinned })} title={t('pinned')}><Pin size={17} /></button>
                  <button className={current.meta.favorite ? 'active' : ''} onClick={() => updateMeta({ favorite: !current.meta.favorite })} title={t('favorites')}><Star size={17} /></button>
                  <button className={current.meta.sensitive ? 'danger-active' : ''} onClick={() => updateMeta({ sensitive: !current.meta.sensitive, aiAccess: current.meta.sensitive ? 'inherit' : 'blocked' })} title={t('sensitive')}><ShieldCheck size={17} /></button>
                  <button onClick={openHistory} title={t('history')}><History size={17} /></button>
                  <button onClick={() => setFocusMode((value) => !value)} title={t('focusMode')}><Maximize2 size={17} /></button>
                  <div className="dropdown"><button><MoreHorizontal size={18} /></button><div className="dropdown-menu">
                    <button onClick={exportCurrent}><Download size={15} />{t('export')} .md</button>
                    <button onClick={() => imageInputRef.current?.click()}><ImagePlus size={15} />Inserir imagem</button>
                    <button onClick={() => updateMeta({ archived: !current.meta.archived })}><Archive size={15} />{t('archive')}</button>
                    <button onClick={() => updateMeta({ trashed: true })}><Trash2 size={15} />{t('moveTrash')}</button>
                    {section === 'trash' && <button className="danger" onClick={async () => { await permanentlyDeleteNote(current.meta.id); setCurrent(null); await refreshNotes(); }}><Trash2 size={15} />Excluir permanentemente</button>}
                  </div></div>
                </div>
              </div>

              <div className="layout-switcher">
                <button className={layout === 'editor' ? 'active' : ''} onClick={() => changeSettings({ ...settings, layout: 'editor' })}><Code2 size={15} />{t('editor')}</button>
                <button className={layout === 'split' ? 'active' : ''} onClick={() => changeSettings({ ...settings, layout: 'split' })}><LayoutPanelLeft size={15} />{t('split')}</button>
                <button className={layout === 'preview' ? 'active' : ''} onClick={() => changeSettings({ ...settings, layout: 'preview' })}><Eye size={15} />{t('preview')}</button>
              </div>

              <div className={`document-content layout-${layout}`}>
                {layout !== 'preview' && <section className="editor-pane"><MarkdownEditor value={content} onChange={(value) => { setContent(value); setDirty(true); }} fontSize={settings.editorFontSize} /></section>}
                {layout !== 'editor' && <section className="preview-pane markdown-body" onClick={(event) => {
                  const anchor = (event.target as Element).closest<HTMLAnchorElement>('a[href^="#note="]');
                  if (!anchor) return;
                  event.preventDefault();
                  const target = decodeURIComponent(anchor.getAttribute('href')!.replace('#note=', ''));
                  const match = notes.find((note) => note.title.toLocaleLowerCase() === target.toLocaleLowerCase());
                  if (match) void handleSelectNote(match.id);
                }} dangerouslySetInnerHTML={{ __html: previewHtml }} />}
              </div>

              <footer className="statusbar">
                <div><span className={`save-dot ${saveStatus}`} />{t(saveStatus === 'saved' ? 'saved' : saveStatus === 'saving' ? 'saving' : 'saveError')}<span className="separator">•</span>{current.meta.wordCount} {t('words')}<span className="separator">•</span>{content.length} {t('characters')}</div>
                <div>{current.meta.storageBackend.toUpperCase()}<span className="separator">•</span>{current.meta.lastActor?.type === 'ai' ? <><Sparkles size={13} /> IA</> : 'Local'}<span className="separator">•</span>{i18n.language}</div>
              </footer>
            </>
          ) : <div className="empty-document"><FileText size={44} /><h2>{t('noNotes')}</h2><button className="button primary" onClick={handleCreateNote}>{t('newNote')}</button></div>}
        </main>
      </div>

      <input ref={fileInputRef} type="file" hidden accept=".md,.json,text/markdown,application/json" onChange={(event) => { const file = event.target.files?.[0]; if (file) void handleImport(file); event.target.value = ''; }} />
      <input ref={imageInputRef} type="file" hidden accept="image/*" onChange={(event) => { const file = event.target.files?.[0]; if (file) void insertImage(file); event.target.value = ''; }} />

      {historyOpen && <Modal title={t('history')} onClose={() => { setHistoryOpen(false); setHistoryPreview(null); }} wide>
        <div className="history-layout"><div className="history-list">{historyEntries.map((entry) => <button key={entry.id} className={historyPreview?.entry.id === entry.id ? 'active' : ''} onClick={() => previewHistory(entry)}><Clock3 size={15} /><div><strong>{new Date(entry.createdAt).toLocaleString()}</strong><span>{entry.operation} · {entry.actor.client}</span></div></button>)}</div><div className="history-preview">{historyPreview ? <><div className="history-preview-head"><span>{historyPreview.entry.revision.slice(0, 22)}…</span><button className="button primary" onClick={() => restoreVersion(historyPreview.entry)}><RotateCcw size={15} />{t('restore')}</button></div><pre>{historyPreview.content}</pre></> : <p>Selecione uma versão para visualizar.</p>}</div></div>
      </Modal>}

      {aiInboxOpen && <Modal title={`${t('aiInbox')} (${actions.length})`} onClose={() => setAiInboxOpen(false)}>
        <div className="integration-banner"><div className={`integration-icon ${extensionConnected ? 'connected' : ''}`}><Bot size={23} /></div><div><strong>{extensionConnected ? t('extensionConnected') : t('extensionDisconnected')}</strong><p>Capture respostas do ChatGPT e aplique ações revisáveis no seu armazenamento local.</p></div>{!extensionConnected && companionUrl && <a className="button primary" href={companionUrl} target="_blank" rel="noreferrer">{t('installExtension')}</a>}</div>
        <div className="ai-actions">{actions.map((action) => <article key={action.id}><div><span>{action.actor.client}</span><small>{action.createdAt ? new Date(action.createdAt).toLocaleString() : 'Agora'}</small></div><h3>{actionLabel(action)}</h3><p>{action.reason || 'Ação solicitada por uma integração de IA.'}</p><footer><button className="button ghost" onClick={() => acknowledge(action.id, 'ignored')}>{t('ignore')}</button><button className="button primary" onClick={() => void applyAction(action)}><Check size={15} />{t('apply')}</button></footer></article>)}{actions.length === 0 && <div className="empty-state"><Inbox size={34} /><h3>Nenhuma ação pendente</h3><p>Use o MarkPin Companion em um chat compatível para enviar conteúdo.</p></div>}</div>
      </Modal>}

      {settingsOpen && <Modal title={t('settings')} onClose={() => setSettingsOpen(false)}>
        <div className="settings-grid">
          <label><span><Languages size={18} />{t('language')}</span><select value={settings.language} onChange={(event) => void changeSettings({ ...settings, language: event.target.value as AppSettings['language'] })}><option value="pt-BR">Português (Brasil)</option><option value="en">English</option></select></label>
          <label><span>{settings.theme === 'dark' ? <Moon size={18} /> : <Sun size={18} />}{t('theme')}</span><select value={settings.theme} onChange={(event) => void changeSettings({ ...settings, theme: event.target.value as AppSettings['theme'] })}><option value="system">{t('systemTheme')}</option><option value="light">{t('lightTheme')}</option><option value="dark">{t('darkTheme')}</option></select></label>
          <label><span>{t('editorSize')}</span><input type="range" min="14" max="24" value={settings.editorFontSize} onChange={(event) => void changeSettings({ ...settings, editorFontSize: Number(event.target.value) })} /><b>{settings.editorFontSize}px</b></label>
          <label><span>{t('sidebarPreference')}</span><button className="button ghost" onClick={() => void changeSettings({ ...settings, sidebarCollapsed: !settings.sidebarCollapsed })}>{settings.sidebarCollapsed ? t('expandMenu') : t('collapseMenu')}</button></label>
          <label><span>{t('aiDefaultAccess')}</span><select value={settings.aiDefaultAccess} onChange={(event) => void changeSettings({ ...settings, aiDefaultAccess: event.target.value as AppSettings['aiDefaultAccess'] })}><option value="write">{t('readWrite')}</option><option value="read">{t('readOnly')}</option><option value="blocked">{t('blocked')}</option></select></label>
        </div>
        <div className="install-cards">
          <section className="install-card"><div className="install-card-icon"><Download size={23} /></div><div><strong>{t('installPwaTitle')}</strong><p>{isStandalone ? t('pwaInstalled') : installPrompt ? t('pwaReady') : t('pwaBrowserHint')}</p></div>{isStandalone ? <span className="installed-badge"><Check size={15} />{t('installed')}</span> : installPrompt ? <button className="button primary" onClick={() => void installPwa()}>{t('install')}</button> : null}</section>
          <section className="install-card"><div className="install-card-icon"><Bot size={23} /></div><div><strong>MarkPin Companion</strong><p>{companionUrl ? t('companionInstallDescription') : t('companionUrlMissing')}</p></div>{companionUrl && <a className="button primary" href={companionUrl} target="_blank" rel="noreferrer"><ExternalLink size={16} />{t('installExtension')}</a>}</section>
        </div>
        <section className="storage-card"><ShieldCheck size={24} /><div><strong>{storageInfo?.persistent ? t('storagePersistent') : t('storagePressureWarning')}</strong><p>{storageInfo ? `${(storageInfo.usage / 1024 / 1024).toFixed(1)} MB ${t('usedOf')} ${(storageInfo.quota / 1024 / 1024).toFixed(0)} MB.` : ''}</p></div>{!storageInfo?.persistent && <button className="button primary" onClick={makePersistent}>{t('requestPersistent')}</button>}</section>
        <section className="settings-actions"><button className="button ghost" onClick={() => fileInputRef.current?.click()}><Upload size={18} />{t('import')}</button><button className="button ghost" onClick={exportBackup}><Download size={18} />{t('fullBackup')}</button></section>
      </Modal>}

      {(pwa.offlineReady || pwa.needRefresh) && <div className="toast"><div><strong>{pwa.needRefresh ? t('updateAvailable') : t('offlineReady')}</strong></div>{pwa.needRefresh && <button onClick={() => void pwa.updateServiceWorker(true)}>{t('updateNow')}</button>}<button onClick={() => { pwa.setNeedRefresh(false); pwa.setOfflineReady(false); }}><X size={15} /></button></div>}
    </div>
  );
}

function SidebarItem({ active, icon, label, count, onClick }: { active: boolean; icon: React.ReactNode; label: string; count: number; onClick: () => void }) {
  return <button className={active ? 'active' : ''} onClick={onClick} title={label}>{icon}<span>{label}</span><small>{count}</small></button>;
}

function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true"><header><h2>{title}</h2><button className="icon-button" onClick={onClose}><X size={18} /></button></header><div className="modal-content">{children}</div></section></div>;
}
