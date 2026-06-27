import { useEffect, useState } from 'react';
import { Bot, Check, ExternalLink, FilePlus2, Inbox, Link2, Save, Trash2 } from 'lucide-react';
import { createNoteAction, type MarkPinAction } from '@protocol';

interface Settings {
  markPinUrl: string;
  chatgptEnabled: boolean;
}

const DEFAULT_SETTINGS: Settings = { markPinUrl: 'http://localhost:5173/', chatgptEnabled: false };

async function send<T>(message: unknown): Promise<T> {
  const response = await chrome.runtime.sendMessage(message);
  if (!response?.ok) throw new Error(response?.error || 'EXTENSION_ERROR');
  return response;
}

export function SidePanelApp() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [actions, setActions] = useState<MarkPinAction[]>([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [status, setStatus] = useState('Pronto');

  async function refresh() {
    const [{ settings: loaded }, { actions: pending }] = await Promise.all([
      send<{ settings: Settings }>({ type: 'MARKPIN_GET_SETTINGS' }),
      send<{ actions: MarkPinAction[] }>({ type: 'MARKPIN_GET_PENDING' })
    ]);
    setSettings(loaded);
    setActions(pending);
  }

  useEffect(() => { void refresh(); }, []);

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

  async function saveSettings() {
    let normalized = settings.markPinUrl.trim();
    if (!/^https?:\/\//i.test(normalized)) normalized = `https://${normalized}`;
    if (!normalized.endsWith('/')) normalized += '/';
    const next = { ...settings, markPinUrl: normalized };
    await send({ type: 'MARKPIN_SET_SETTINGS', settings: next });
    setSettings(next);
    setStatus('Endereço salvo');
  }

  async function createQuickNote() {
    if (!content.trim()) return;
    await send({
      type: 'MARKPIN_QUEUE_ACTION',
      action: createNoteAction({
        title: title.trim() || 'Nota rápida',
        content,
        tags: ['captura'],
        client: 'markpin-companion',
        reason: 'Nota rápida criada no painel lateral'
      })
    });
    setTitle('');
    setContent('');
    setStatus('Nota enviada à caixa da IA');
    await refresh();
  }

  async function ignoreAction(actionId: string) {
    await send({ type: 'MARKPIN_ACK_ACTION', actionId, status: 'ignored' });
    await refresh();
  }

  return (
    <main className="panel-shell">
      <header className="panel-header">
        <div className="panel-brand"><div className="mark">M</div><div><strong>MarkPin</strong><span>COMPANION — BETA</span></div></div>
        <button title="Abrir MarkPin" onClick={() => void send({ type: 'MARKPIN_OPEN_APP' })}><ExternalLink size={17} /></button>
      </header>

      <section className="connection-card">
        <div className="section-title"><Link2 size={15} />Aplicativo web</div>
        <label><span>Endereço do MarkPin</span><input value={settings.markPinUrl} onChange={(event) => setSettings({ ...settings, markPinUrl: event.target.value })} /></label>
        <div className="row"><button className="secondary" onClick={saveSettings}><Save size={15} />Salvar</button><button className="primary" onClick={() => void send({ type: 'MARKPIN_OPEN_APP' })}>Abrir MarkPin</button></div>
      </section>

      <section className="integration-card">
        <div className="section-title"><Bot size={15} />Integrações</div>
        <div className="integration-row"><div><strong>ChatGPT</strong><span>Adiciona “Salvar no MarkPin” às respostas.</span></div>{settings.chatgptEnabled ? <button className="enabled" onClick={disableChatGPT}><Check size={14} />Ativo</button> : <button className="primary" onClick={enableChatGPT}>Ativar</button>}</div>
      </section>

      <section className="quick-card">
        <div className="section-title"><FilePlus2 size={15} />Nota rápida</div>
        <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Título opcional" />
        <textarea value={content} onChange={(event) => setContent(event.target.value)} placeholder="Escreva uma captura rápida…" />
        <button className="primary full" onClick={createQuickNote}><Save size={15} />Enviar ao MarkPin</button>
      </section>

      <section className="inbox-card">
        <div className="section-title"><Inbox size={15} />Ações pendentes <b>{actions.length}</b></div>
        <div className="action-list">
          {actions.map((action) => <article key={action.id}><div><strong>{action.operation}</strong><span>{action.actor.client}</span></div><p>{action.operation === 'notes.create' ? action.input.title : action.reason || 'Alteração de nota'}</p><button onClick={() => ignoreAction(action.id)} title="Ignorar"><Trash2 size={14} /></button></article>)}
          {actions.length === 0 && <div className="empty"><Inbox size={25} /><span>Nenhuma ação pendente</span></div>}
        </div>
      </section>

      <footer><span className="status-dot" />{status}<button onClick={refresh}>Atualizar</button></footer>
    </main>
  );
}
