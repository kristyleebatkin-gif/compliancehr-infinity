import { toast } from '@/components/ui/use-toast';

// One honest message for every save and every load, so no screen fails silently.
const READ_FAILED = 'compliancehr:read-failed';
let lastSaveToast = 0;

const statusOf = (error) => Number(error?.status || error?.response?.status) || 0;

export function notifySaveError(error) {
  console.error(error);
  const now = Date.now();
  if (now - lastSaveToast < 1500) return;
  lastSaveToast = now;
  const status = statusOf(error);
  toast({
    title: 'That did not save',
    description: status === 403 ? 'Your role does not allow this change. Ask your administrator.'
      : 'Check your connection and try again. Refresh first if you are not sure whether it went through.',
    variant: 'destructive',
  });
}

export const reportsAsMissingData = (error) => {
  const status = statusOf(error);
  return ![401, 403, 404].includes(status) && error?.name !== 'AbortError';
};
export function onReadFailure(listener) {
  window.addEventListener(READ_FAILED, listener);
  return () => window.removeEventListener(READ_FAILED, listener);
}

const WRITES = new Set(['create', 'bulkCreate', 'update', 'updateMany', 'bulkUpdate', 'delete', 'deleteMany', 'upsert', 'importEntities']);
const READS = new Set(['list', 'filter', 'count', 'get']);

// Watches record saves and loads without changing what callers receive.
export function observeEntities(entities) {
  return new Proxy(entities, {
    get(target, name) {
      const dao = target[name];
      if (!dao || typeof dao !== 'object') return dao;
      return new Proxy(dao, {
        get(daoTarget, prop) {
          const original = daoTarget[prop];
          const kind = WRITES.has(prop) ? 'write' : READS.has(prop) ? 'read' : null;
          if (typeof original !== 'function' || !kind) return original;
          return (...args) => {
            const result = original.apply(daoTarget, args);
            if (!result || typeof result.then !== 'function') return result;
            return result.catch((error) => {
              if (kind === 'write') { try { error.unsavedChange = true; } catch { /* read-only error */ } }
              else if (reportsAsMissingData(error) && typeof window !== 'undefined') window.dispatchEvent(new Event(READ_FAILED));
              throw error;
            });
          };
        },
      });
    },
  });
}

// A failed save that its own screen does not handle still tells the person.
export function installSaveFailureNotice() {
  const listener = (event) => {
    if (!event.reason?.unsavedChange) return;
    event.preventDefault();
    notifySaveError(event.reason);
  };
  window.addEventListener('unhandledrejection', listener);
  return () => window.removeEventListener('unhandledrejection', listener);
}
