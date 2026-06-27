import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Bot,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleStop,
  ExternalLink,
  FilePlus2,
  FlaskConical,
  Globe2,
  Home,
  Inbox,
  Link2,
  ListTodo,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  PanelsTopLeft,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  Sparkles,
  Tags,
  Trash2,
  WandSparkles
} from 'lucide-react';
import { createNoteAction, type MarkPinAction } from '@protocol';
import {
  DEFAULT_SETTINGS,
  type CaptureRecipe,
  type CompanionSettings,
  type ConversationSyncConfig,
  type NoteIndexItem,
  type ResearchSession,
  type SavedWorkspace
} from '../shared/types';

type View = 'home' | 'sync' | 'capture' | 'notes' | 'research' | 'workspaces' | 'recipes' | 'pending' | 'settings';

interface StateResponse {
  settings: CompanionSettings;
  actions: MarkPinAction[];
  notes: NoteIndexItem[];
  syncConfigs: Record<string, ConversationSyncConfig>;
  research: ResearchSession | null;
  workspaces: SavedWorkspace[];
  recipes: CaptureRecipe[];
}

interface ActiveTabInfo { id?: number; title?: string; url?: string }

async function send<T>(message: unknown): Promise<T> {
  const response = await chrome.runtime.sendMessage(message);
  if (!response?.ok) throw new Error(response?.error || 'EXTENSION_ERROR');
  return response;
}

const NAV: Array<{ id: View; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Início', icon: Home },
  { id: 'sync', label: 'Conversas', icon: MessageSquareText },
  { id: 'capture', label: 'Capturar', icon: Globe2 },
  { id: 'notes', label: 'Notas', icon: Search },
  { id: 'research', label: 'Pesquisa', icon: FlaskConical },
  { id: 'workspaces', label: 'Workspaces', icon: PanelsTopLeft },
  { id: 'recipes', label: 'Receitas', icon: WandSparkles },
  { id: 'pending', label: 'Pendências', icon: Inbox },
  { id: 'settings', label: 'Configurações', icon: Settings }
];

export function SidePanelApp() {
  const [settings, setSettings] = useState<CompanionSettings>(DEFAULT_SETTINGS);
  const [actions, setActions] = useState<MarkPinAction[]>([]);
  const [notes, setNotes] = useState<NoteIndexItem[]>([]);
  const [syncConfigs, setSyncConfigs] = useState<Record<string, ConversationSyncConfig>>({});
  const [research, setResearch] = useState<ResearchSession | null>(null);
  const [workspaces, setWorkspaces] = useState<SavedWorkspace[]>([]);
  const [recipes, setRecipes] = useState<CaptureRecipe[]>([]);
  const [activeTab, setActiveTab] = useState<ActiveTabInfo | null>(null);
  const [view, setView] = useState<View>('home');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [researchTitle, setResearchTitle] = useState('');
  const [workspaceTitle, setWorkspaceTitle] = useState('');
  const [noteQuery, setNoteQuery] = useState('');
  const [recipeName, setRecipeName] = useState('');
  const [recipeFolder, setRecipeFolder] = useState('');
  const [recipeTags, setRecipeTags] = useState('');
  const [status, setStatus] = useState('Pronto');

  async function refresh() {
    const [{ settings: loaded, actions: pending, notes: noteIndex, syncConfigs: sync, research: activeResearch, workspaces: saved, recipes: loadedRecipes }, { tab }] = await Promise.all([
      send<StateResponse>({ type: 'MARKPIN_GET_STATE' }),
      send<{ tab: ActiveTabInfo | null }>({ type: 'MARKPIN_GET_ACTIVE_TAB' })
    ]);
    setSettings(loaded);
    setActions(pending);
    setNotes(noteIndex);
    setSyncConfigs(sync);
    setResearch(activeResearch);
    setWorkspaces(saved);
    setRecipes(loadedRecipes);
    setActiveTab(tab);
  }

  useEffect(() => { void refresh(); }, []);

  async function saveSettings(next = settings) {
    const response = await send<{ settings: CompanionSettings }>({ type: 'MARKPIN_SET_SETTINGS', settings: next });
    setSettings(response.settings);
    setStatus('Preferências salvas');
  }

  async function enableChatGPT() {
    const granted = await chrome.permissions.request({ origins: ['https://chatgpt.com/*'] });
    setStatus(granted ? 'ChatGPT habilitado' : 'Permissão não concedida');
    await send({ type: 'MARKPIN_REFRESH_PERMISSIONS' });
    await refresh();
  }

  async function disableChatGPT() {
    await chrome.permissions.remove({ origins: ['https://chatgpt.com/*'] });
    await send({ type: 'MARKPIN_REFRESH_PERMISSIONS' });
    await refresh();
  }

  async function createQuickNote() {
    if (!content.trim()) return;
    await send({
      type: 'MARKPIN_QUEUE_ACTION',
      action: createNoteAction({
        title: title.trim() || 'Nota rápida',
        content,
        tags: ['captura'],
        folder: settings.captureFolder,
        client: 'markpin-companion',
        reason: 'Nota rápida criada no painel lateral'
      })
    });
    setTitle('');
    setContent('');
    setStatus('Nota enviada ao MarkPin');
    await refresh();
  }

  async function ignoreAction(actionId: string) {
    await send({ type: 'MARKPIN_ACK_ACTION', actionId });
    await refresh();
  }

  async function toggleActiveConversation() {
    const result = await send<{ enabled: boolean }>({ type: 'MARKPIN_TOGGLE_ACTIVE_CHAT_SYNC' });
    setStatus(result.enabled ? 'Sincronização da conversa ativada' : 'Sincronização pausada');
    await refresh();
  }

  async function captureCurrentPage() {
    await send({ type: 'MARKPIN_CAPTURE_CURRENT_PAGE' });
    setStatus('Página capturada');
    await refresh();
  }

  async function startResearch() {
    const response = await send<{ research: ResearchSession }>({ type: 'MARKPIN_START_RESEARCH', title: researchTitle || activeTab?.title || 'Nova pesquisa' });
    setResearch(response.research);
    setResearchTitle('');
    setStatus('Sessão de pesquisa iniciada');
  }

  async function stopResearch() {
    await send({ type: 'MARKPIN_STOP_RESEARCH' });
    setResearch((current) => current ? { ...current, active: false } : current);
    setStatus('Pesquisa encerrada');
  }

  async function addCurrentToResearch() {
    const response = await send<{ research: ResearchSession }>({ type: 'MARKPIN_ADD_CURRENT_TO_RESEARCH' });
    setResearch(response.research);
    setStatus('Página adicionada à pesquisa');
  }

  async function saveWorkspace() {
    const granted = await chrome.permissions.request({ permissions: ['tabs'] });
    if (!granted) { setStatus('Permissão de abas não concedida'); return; }
    const response = await send<{ workspace: SavedWorkspace }>({ type: 'MARKPIN_SAVE_WORKSPACE', title: workspaceTitle });
    setWorkspaces((current) => [...current, response.workspace]);
    setWorkspaceTitle('');
    setStatus('Workspace de abas salvo');
  }

  async function restoreWorkspace(workspaceId: string) {
    await send({ type: 'MARKPIN_RESTORE_WORKSPACE', workspaceId });
    setStatus('Abas restauradas');
  }

  async function applyRecipe(recipeId: string) {
    await send({ type: 'MARKPIN_APPLY_RECIPE_CURRENT', recipeId });
    setStatus('Receita aplicada à página/seleção atual');
    await refresh();
  }

  async function addRecipe() {
    if (!recipeName.trim()) return;
    const next: CaptureRecipe[] = [...recipes, {
      id: `custom-${crypto.randomUUID()}`,
      name: recipeName.trim(),
      folder: recipeFolder.trim() || 'Capturas',
      tags: recipeTags.split(',').map((tag) => tag.trim()).filter(Boolean),
      titlePrefix: `${recipeName.trim()} — `,
      template: '# {{title}}\n\n{{content}}\n\nFonte: {{url}}\n'
    }];
    const response = await send<{ recipes: CaptureRecipe[] }>({ type: 'MARKPIN_SET_RECIPES', recipes: next });
    setRecipes(response.recipes);
    setRecipeName(''); setRecipeFolder(''); setRecipeTags('');
    setStatus('Receita criada');
  }

  async function removeRecipe(recipeId: string) {
    const response = await send<{ recipes: CaptureRecipe[] }>({ type: 'MARKPIN_SET_RECIPES', recipes: recipes.filter((recipe) => recipe.id !== recipeId) });
    setRecipes(response.recipes);
    setStatus('Receita removida');
  }

  async function requestNotifications() {
    const granted = await chrome.permissions.request({ permissions: ['notifications'] });
    const next = { ...settings, notificationsEnabled: granted };
    setSettings(next);
    if (granted) await saveSettings(next);
    setStatus(granted ? 'Notificações ativadas' : 'Notificações não permitidas');
  }

  const filteredNotes = useMemo(() => {
    const query = noteQuery.trim().toLocaleLowerCase();
    return notes.filter((note) => !query || `${note.title} ${note.folder} ${note.tags.join(' ')} ${note.excerpt}`.toLocaleLowerCase().includes(query));
  }, [noteQuery, notes]);

  const relatedNotes = useMemo(() => notes.filter((note) => note.source?.url && note.source.url === activeTab?.url), [activeTab?.url, notes]);
  const activeSyncs = Object.values(syncConfigs).filter((item) => item.enabled);

  return (
    <main className={`panel-shell ${settings.compactNavigation ? 'compact-nav' : ''}`} data-font={settings.fontScale} data-theme={settings.defaultTheme}>
      <aside className="panel-nav">
        <div className="panel-brand"><div className="mark">M</div><div className="brand-copy"><strong>MarkPin</strong><span>COMPANION</span></div></div>
        <nav>
          {NAV.map((item) => {
            const Icon = item.icon;
            return <button key={item.id} className={view === item.id ? 'active' : ''} title={item.label} onClick={() => setView(item.id)}><Icon size={20} /><span>{item.label}</span>{item.id === 'pending' && actions.length > 0 && <b>{actions.length}</b>}</button>;
          })}
        </nav>
        <button className="nav-collapse" title={settings.compactNavigation ? 'Expandir menu' : 'Reduzir para ícones'} onClick={() => {
          const next = { ...settings, compactNavigation: !settings.compactNavigation };
          setSettings(next);
          void saveSettings(next);
        }}>{settings.compactNavigation ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}<span>{settings.compactNavigation ? 'Expandir' : 'Compactar'}</span></button>
      </aside>

      <section className="panel-content">
        <header className="panel-header">
          <div><strong>{NAV.find((item) => item.id === view)?.label}</strong><span>{activeTab?.title || 'Nenhuma aba ativa identificada'}</span></div>
          <div><button title="Atualizar" onClick={() => void refresh()}><RefreshCw size={18} /></button><button title="Abrir MarkPin" onClick={() => void send({ type: 'MARKPIN_OPEN_APP' })}><ExternalLink size={18} /></button></div>
        </header>

        <div className="panel-scroll">
          {view === 'home' && <>
            <section className="hero-card"><Sparkles size={24} /><div><strong>Capture sem interromper seu fluxo</strong><p>Notas rápidas, conversas sincronizadas, páginas, pesquisas e workspaces em um só painel.</p></div></section>
            <section className="card quick-card">
              <div className="section-title"><FilePlus2 size={19} />Nota rápida</div>
              <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Título opcional" />
              <textarea value={content} onChange={(event) => setContent(event.target.value)} placeholder="Escreva uma captura rápida…" />
              <button className="primary full" onClick={() => void createQuickNote()}><Save size={18} />Enviar ao MarkPin</button>
            </section>
            <section className="card summary-grid">
              <button onClick={() => setView('sync')}><MessageSquareText /><strong>{activeSyncs.length}</strong><span>conversas ativas</span></button>
              <button onClick={() => setView('notes')}><Search /><strong>{notes.length}</strong><span>notas indexadas</span></button>
              <button onClick={() => setView('pending')}><Inbox /><strong>{actions.length}</strong><span>ações pendentes</span></button>
              <button onClick={() => setView('research')}><FlaskConical /><strong>{research?.items.length ?? 0}</strong><span>fontes na pesquisa</span></button>
            </section>
            {relatedNotes.length > 0 && <section className="card"><div className="section-title"><Link2 size={19} />Notas relacionadas à página</div><NoteList notes={relatedNotes} /></section>}
          </>}

          {view === 'sync' && <>
            <section className="card">
              <div className="section-title"><Bot size={19} />Integração com ChatGPT</div>
              <div className="integration-row"><div><strong>{settings.chatgptEnabled ? 'Integração ativa' : 'Integração desativada'}</strong><span>Insere botões de captura e sincroniza cada conversa em uma única nota.</span></div>{settings.chatgptEnabled ? <button className="enabled" onClick={() => void disableChatGPT()}><Check size={16} />Ativo</button> : <button className="primary" onClick={() => void enableChatGPT()}>Ativar</button>}</div>
              <button className="primary full" disabled={!activeTab?.url?.startsWith('https://chatgpt.com/')} onClick={() => void toggleActiveConversation()}><MessageSquareText size={18} />Ativar/pausar conversa atual</button>
            </section>
            <section className="card"><div className="section-title"><MessageSquareText size={19} />Conversas conhecidas <b>{Object.keys(syncConfigs).length}</b></div><div className="stack-list">{Object.values(syncConfigs).sort((a,b) => b.updatedAt.localeCompare(a.updatedAt)).map((item) => <article key={item.conversationId}><div><strong>{item.title}</strong><span>{item.enabled ? 'Sincronizando' : 'Pausada'}</span></div><p>{item.includeUser && item.includeAssistant ? 'Usuário + ChatGPT' : item.includeAssistant ? 'Somente ChatGPT' : 'Somente usuário'}</p><a href={item.url} target="_blank" rel="noreferrer"><ExternalLink size={16} />Abrir</a></article>)}{Object.keys(syncConfigs).length === 0 && <Empty text="Ative a sincronização em uma conversa do ChatGPT." />}</div></section>
          </>}

          {view === 'capture' && <>
            <section className="card"><div className="section-title"><Globe2 size={19} />Web Clipper</div><p className="card-copy">Salve o conteúdo principal da página atual como Markdown, com título, URL e horário.</p><button className="primary full" onClick={() => void captureCurrentPage()}><Globe2 size={18} />Capturar página atual</button></section>
            <section className="card"><div className="section-title"><ListTodo size={19} />Caixa diária</div><label className="switch-row"><span><strong>Agrupar capturas do dia</strong><small>Capturas rápidas ficam em uma única nota diária.</small></span><input type="checkbox" checked={settings.dailyInboxEnabled} onChange={(event) => { const next = { ...settings, dailyInboxEnabled: event.target.checked }; setSettings(next); void saveSettings(next); }} /></label></section>
            <section className="card"><div className="section-title"><Tags size={19} />Menu de contexto</div><p className="card-copy">Selecione texto, link ou imagem em qualquer página e use o botão direito → MarkPin. Há atalhos específicos para snippets, erros, comandos e ADRs.</p></section>
          </>}

          {view === 'notes' && <section className="card grow-card"><div className="search-field"><Search size={18} /><input value={noteQuery} onChange={(event) => setNoteQuery(event.target.value)} placeholder="Buscar notas, pastas ou tags" /></div><NoteList notes={filteredNotes} /></section>}

          {view === 'research' && <>
            <section className="card"><div className="section-title"><FlaskConical size={19} />Sessão de pesquisa</div>{research?.active ? <><div className="research-state"><span className="live-dot" /><div><strong>{research.title}</strong><small>{research.items.length} fontes capturadas</small></div></div><div className="button-row"><button className="primary" onClick={() => void addCurrentToResearch()}><Plus size={18} />Adicionar página/seleção</button><button className="secondary" onClick={() => void stopResearch()}><CircleStop size={18} />Encerrar</button></div></> : <><input value={researchTitle} onChange={(event) => setResearchTitle(event.target.value)} placeholder="Nome da pesquisa" /><button className="primary full" onClick={() => void startResearch()}><Play size={18} />Iniciar pesquisa</button></>}</section>
            {research && <section className="card"><div className="section-title"><Link2 size={19} />Fontes</div><div className="stack-list">{research.items.map((item) => <article key={item.id}><div><strong>{item.title}</strong></div><p>{item.excerpt}</p><a href={item.url} target="_blank" rel="noreferrer"><ExternalLink size={16} />Abrir fonte</a></article>)}{research.items.length === 0 && <Empty text="Capture páginas pelo painel ou menu de contexto." />}</div></section>}
          </>}

          {view === 'workspaces' && <>
            <section className="card"><div className="section-title"><PanelsTopLeft size={19} />Salvar sessão de abas</div><input value={workspaceTitle} onChange={(event) => setWorkspaceTitle(event.target.value)} placeholder="Nome opcional do workspace" /><button className="primary full" onClick={() => void saveWorkspace()}><Save size={18} />Salvar abas atuais</button></section>
            <section className="card"><div className="section-title"><PanelsTopLeft size={19} />Workspaces salvos <b>{workspaces.length}</b></div><div className="stack-list">{workspaces.map((workspace) => <article key={workspace.id}><div><strong>{workspace.title}</strong><span>{workspace.tabs.length} abas</span></div><p>{new Date(workspace.createdAt).toLocaleString()}</p><button className="secondary" onClick={() => void restoreWorkspace(workspace.id)}><ChevronRight size={16} />Restaurar</button></article>)}{workspaces.length === 0 && <Empty text="Nenhum workspace salvo." />}</div></section>
          </>}

          {view === 'recipes' && <>
            <section className="card"><div className="section-title"><WandSparkles size={19} />Receitas de captura</div><p className="card-copy">Aplicam um template à seleção atual ou, se nada estiver selecionado, ao resumo da página.</p><div className="recipe-grid">{recipes.map((recipe) => <div className="recipe-item" key={recipe.id}><button onClick={() => void applyRecipe(recipe.id)}><WandSparkles size={20} /><strong>{recipe.name}</strong><span>{recipe.folder}</span><small>{recipe.tags.map((tag) => `#${tag}`).join(' ')}</small></button><button className="recipe-remove" title="Remover receita" onClick={() => void removeRecipe(recipe.id)}><Trash2 size={16} /></button></div>)}</div></section>
            <section className="card"><div className="section-title"><Plus size={19} />Nova receita</div><input value={recipeName} onChange={(event) => setRecipeName(event.target.value)} placeholder="Nome da receita" /><input value={recipeFolder} onChange={(event) => setRecipeFolder(event.target.value)} placeholder="Pasta de destino" /><input value={recipeTags} onChange={(event) => setRecipeTags(event.target.value)} placeholder="Tags separadas por vírgula" /><button className="primary full" onClick={() => void addRecipe()}><Plus size={18} />Criar receita</button></section>
          </>}

          {view === 'pending' && <section className="card grow-card"><div className="section-title"><Inbox size={19} />Ações pendentes <b>{actions.length}</b></div><div className="action-list">{actions.map((action) => <article key={action.id}><div><strong>{action.operation}</strong><span>{action.execution === 'auto' ? 'automática' : action.actor.client}</span></div><p>{action.operation === 'notes.create' ? action.input.title : action.operation === 'notes.upsertExternal' ? action.input.title : action.reason || 'Alteração de nota'}</p><button onClick={() => void ignoreAction(action.id)} title="Ignorar"><Trash2 size={17} /></button></article>)}{actions.length === 0 && <Empty text="Nenhuma ação pendente." />}</div></section>}

          {view === 'settings' && <>
            <section className="card"><div className="section-title"><Link2 size={19} />Aplicativo web</div><label><span>Endereço do MarkPin</span><input value={settings.markPinUrl} onChange={(event) => setSettings({ ...settings, markPinUrl: event.target.value })} /></label><div className="button-row"><button className="secondary" onClick={() => setSettings({ ...settings, markPinUrl: DEFAULT_SETTINGS.markPinUrl })}><ChevronLeft size={17} />Restaurar padrão</button><button className="primary" onClick={() => void saveSettings()}><Save size={17} />Salvar e testar</button></div></section>
            <section className="card"><div className="section-title"><Settings size={19} />Aparência</div><label><span>Tamanho da interface</span><select value={settings.fontScale} onChange={(event) => { const next = { ...settings, fontScale: event.target.value as CompanionSettings['fontScale'] }; setSettings(next); void saveSettings(next); }}><option value="normal">Normal</option><option value="large">Grande</option><option value="extra-large">Extra grande</option></select></label><label><span>Tema</span><select value={settings.defaultTheme} onChange={(event) => { const next = { ...settings, defaultTheme: event.target.value as CompanionSettings['defaultTheme'] }; setSettings(next); void saveSettings(next); }}><option value="system">Sistema</option><option value="light">Claro</option><option value="dark">Escuro</option></select></label></section>
            <section className="card"><div className="section-title"><MessageSquareText size={19} />Sincronização</div><label><span>Pasta das conversas</span><input value={settings.syncFolder} onChange={(event) => setSettings({ ...settings, syncFolder: event.target.value })} /></label><label className="switch-row"><span><strong>Mensagens do usuário</strong><small>Inclui suas perguntas na nota.</small></span><input type="checkbox" checked={settings.syncUserMessages} onChange={(event) => setSettings({ ...settings, syncUserMessages: event.target.checked })} /></label><label className="switch-row"><span><strong>Mensagens do ChatGPT</strong><small>Inclui as respostas na nota.</small></span><input type="checkbox" checked={settings.syncAssistantMessages} onChange={(event) => setSettings({ ...settings, syncAssistantMessages: event.target.checked })} /></label><button className="primary full" onClick={() => void saveSettings()}><Save size={18} />Salvar sincronização</button></section>
            <section className="card"><div className="section-title"><Bell size={19} />Notificações</div><button className="secondary full" onClick={() => void requestNotifications()}><Bell size={18} />{settings.notificationsEnabled ? 'Notificações ativas' : 'Ativar notificações úteis'}</button></section>
          </>}
        </div>

        <footer><span className="status-dot" />{status}<button onClick={() => void refresh()}>Atualizar</button></footer>
      </section>
    </main>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="empty"><Inbox size={28} /><span>{text}</span></div>;
}

function NoteList({ notes }: { notes: NoteIndexItem[] }) {
  return <div className="note-index">{notes.slice(0, 100).map((note) => <button key={note.id} onClick={() => void send({ type: 'MARKPIN_OPEN_NOTE', noteId: note.id })}><div><strong>{note.title}</strong><span>{note.folder || note.tags.map((tag) => `#${tag}`).join(' ')}</span></div><p>{note.excerpt || 'Sem prévia'}</p><ExternalLink size={17} /></button>)}{notes.length === 0 && <Empty text="Nenhuma nota disponível para a extensão." />}</div>;
}
