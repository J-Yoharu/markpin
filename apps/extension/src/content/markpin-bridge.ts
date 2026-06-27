const NAMESPACE = 'markpin-companion/v1';

if (document.querySelector('meta[name="markpin-app"]')) {
  void chrome.runtime.sendMessage({ type: 'MARKPIN_REGISTER_URL', url: window.location.href.split('#')[0] }).catch(() => undefined);

  const emit = (payload: Record<string, unknown>) => {
    window.postMessage({ namespace: NAMESPACE, ...payload }, window.location.origin);
  };

  window.addEventListener('message', (event) => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    const data = event.data as { namespace?: string; type?: string; requestId?: string; actionId?: string; status?: string };
    if (data.namespace !== NAMESPACE) return;
    if (data.type === 'MARKPIN_BRIDGE_PING') {
      emit({ type: 'MARKPIN_BRIDGE_PONG', requestId: data.requestId });
    }
    if (data.type === 'MARKPIN_BRIDGE_REQUEST_PENDING') {
      void chrome.runtime.sendMessage({ type: 'MARKPIN_GET_PENDING' }).then((response) => {
        emit({ type: 'MARKPIN_BRIDGE_PENDING', requestId: data.requestId, actions: response?.actions ?? [] });
      });
    }
    if (data.type === 'MARKPIN_BRIDGE_ACK' && data.actionId) {
      void chrome.runtime.sendMessage({ type: 'MARKPIN_ACK_ACTION', actionId: data.actionId, status: data.status });
    }
    if (data.type === 'MARKPIN_BRIDGE_NOTE_INDEX') {
      void chrome.runtime.sendMessage({ type: 'MARKPIN_UPDATE_NOTE_INDEX', notes: (data as { notes?: unknown[] }).notes ?? [] });
    }
    if (data.type === 'MARKPIN_BRIDGE_SEND_TO_CHAT') {
      void chrome.runtime.sendMessage({ type: 'MARKPIN_SEND_TO_CHAT', prompt: String((data as { prompt?: string }).prompt || '') });
    }
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === 'MARKPIN_NEW_ACTION') emit({ type: 'MARKPIN_BRIDGE_NEW_ACTION', actions: message.actions ?? [] });
  });
}
