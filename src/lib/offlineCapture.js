import { useEffect, useState } from 'react';

// The legacy device queue has no trustworthy user/tenant provenance. Do not read,
// expose, remove, replay or append to it. Recovery requires a separate, authorised
// process; reconnecting must never send those records under the current account.
export function onlineCaptureScope(user) {
  const id = user?.id;
  const top = user?.tenant_id;
  const nested = user?.data?.tenant_id;
  if (user?.account_status !== 'Active' || user?.access_approved !== true ||
      typeof id !== 'string' || !id.trim() || (top && nested && top !== nested)) return null;
  const tenant = top || nested;
  if (typeof tenant !== 'string' || !tenant.trim()) return null;
  return JSON.stringify([id, tenant]);
}

const isOnline = () => typeof navigator !== 'undefined' && navigator.onLine === true;

// A network signal is not proof that the register is reachable. The existing
// online forms perform the actual operation and report their own save outcome.
export function useOfflineCapture() {
  const [online, setOnline] = useState(isOnline);
  useEffect(() => {
    const refresh = () => setOnline(isOnline());
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    refresh();
    return () => {
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', refresh);
    };
  }, []);
  return { online };
}
