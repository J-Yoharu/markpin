import { useCallback, useEffect, useRef, useState } from 'react';
import type { MarkPinAction } from '@protocol';

const BRIDGE_NAMESPACE = 'markpin-companion/v1';

export function useExtensionBridge() {
  const [connected, setConnected] = useState(false);
  const [actions, setActions] = useState<MarkPinAction[]>([]);
  const pingTimer = useRef<number | undefined>(undefined);

  const post = useCallback((payload: Record<string, unknown>) => {
    window.postMessage({ namespace: BRIDGE_NAMESPACE, ...payload }, window.location.origin);
  }, []);

  const requestPending = useCallback(() => {
    post({ type: 'MARKPIN_BRIDGE_REQUEST_PENDING', requestId: crypto.randomUUID() });
  }, [post]);

  const acknowledge = useCallback((actionId: string, status: 'applied' | 'ignored') => {
    post({ type: 'MARKPIN_BRIDGE_ACK', actionId, status });
    setActions((current) => current.filter((action) => action.id !== actionId));
  }, [post]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const data = event.data as { namespace?: string; type?: string; actions?: MarkPinAction[] };
      if (data.namespace !== BRIDGE_NAMESPACE) return;
      if (data.type === 'MARKPIN_BRIDGE_PONG') {
        setConnected(true);
        if (pingTimer.current) window.clearTimeout(pingTimer.current);
        requestPending();
      }
      if (data.type === 'MARKPIN_BRIDGE_PENDING' && Array.isArray(data.actions)) setActions(data.actions);
      if (data.type === 'MARKPIN_BRIDGE_NEW_ACTION' && Array.isArray(data.actions)) {
        setActions((current) => [...current, ...data.actions!.filter((next) => !current.some((item) => item.id === next.id))]);
      }
    };
    window.addEventListener('message', onMessage);
    post({ type: 'MARKPIN_BRIDGE_PING', requestId: crypto.randomUUID() });
    pingTimer.current = window.setTimeout(() => setConnected(false), 1200);
    return () => {
      window.removeEventListener('message', onMessage);
      if (pingTimer.current) window.clearTimeout(pingTimer.current);
    };
  }, [post, requestPending]);

  const publishNoteIndex = useCallback((notes: unknown[]) => {
    post({ type: 'MARKPIN_BRIDGE_NOTE_INDEX', notes });
  }, [post]);

  const sendToChat = useCallback((prompt: string) => {
    post({ type: 'MARKPIN_BRIDGE_SEND_TO_CHAT', prompt });
  }, [post]);

  return { connected, actions, requestPending, acknowledge, publishNoteIndex, sendToChat };
}
