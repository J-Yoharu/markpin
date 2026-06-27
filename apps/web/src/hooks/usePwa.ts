import { useRegisterSW } from 'virtual:pwa-register/react';

export function usePwa() {
  const { needRefresh, offlineReady, updateServiceWorker } = useRegisterSW({ immediate: true });
  return {
    needRefresh: needRefresh[0],
    setNeedRefresh: needRefresh[1],
    offlineReady: offlineReady[0],
    setOfflineReady: offlineReady[1],
    updateServiceWorker
  };
}
