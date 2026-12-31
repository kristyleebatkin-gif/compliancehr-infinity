import { useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useRole } from '@/lib/useRole';
import { actorScope, sameActor } from './workflowUiReceipts';
import { verifyCommunicationActor } from './legacyCommunicationSubmission';
import { observeAppEmailRequest, appEmailWarning } from './appEmailReceipt';

// The legacy support and badge functions do not return a durable command
// receipt. Prevent same-target repetition in this mounted form; never infer
// provider delivery, ticket creation, or non-delivery from a response.
export function useLegacyEmailOperation() {
  const { user } = useRole();
  const current = useRef(null);
  current.current = actorScope(user);
  const original = useRef(current.current);
  if (!original.current && current.current) original.current = current.current;
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const inFlight = useRef(false);
  const attempted = useRef(new Set());
  const [busy, setBusy] = useState(false);
  const [notices, setNotices] = useState({});
  const ready = sameActor(original.current, current.current);
  const blocked = key => !ready || busy || attempted.current.has(key);
  const notice = key => !ready ? 'An active, approved workspace is required; reopen the form if the workspace changed.' : notices[key] || '';
  const request = async (key, invoke, successField = 'ok', extra = '') => {
    if (!key || !ready || inFlight.current || attempted.current.has(key)) return null;
    const scope = original.current;
    const verify = () => verifyCommunicationActor(base44, scope, () => active.current ? current.current : null);
    inFlight.current = true;
    setBusy(true);
    try {
      try { await verify(); }
      catch { if (active.current) setNotices(prev => ({ ...prev, [key]: 'Workspace could not be verified. No request attempted.' })); return null; }
      attempted.current.add(key);
      const receipt = await observeAppEmailRequest(async () => {
        const response = await invoke(scope);
        await verify();
        return response;
      }, successField);
      if (!active.current || !sameActor(scope, current.current)) return null;
      const warning = appEmailWarning(receipt, extra);
      setNotices(prev => ({ ...prev, [key]: warning.description }));
      return warning;
    } finally {
      inFlight.current = false;
      if (active.current) setBusy(false);
    }
  };
  return { request, blocked, busy, notice };
}
