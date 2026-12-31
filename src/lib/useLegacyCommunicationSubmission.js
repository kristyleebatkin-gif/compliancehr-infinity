import { useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useRole } from '@/lib/useRole';
import { actorScope, sameActor } from './workflowUiReceipts';
import { logCommunicationRegister } from './commRouting';
import { communicationSubmissionGate, communicationSubmissionMessage, submitLegacyCommunication, verifyCommunicationActor } from './legacyCommunicationSubmission';

// A mounted form guard only. A browser reload or another device still requires
// the separately tracked durable idempotency and reconciliation backend.
export function useLegacyCommunicationSubmission() {
  const { user } = useRole();
  const current = useRef(null);
  current.current = actorScope(user);
  const original = useRef(current.current);
  if (!original.current && current.current) original.current = current.current;
  const gate = useRef(null);
  if (!gate.current) gate.current = communicationSubmissionGate();
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const [busy, setBusy] = useState(false);
  const [held, setHeld] = useState(false);
  const [notice, setNotice] = useState('');
  const scopeChanged = Boolean(original.current && !sameActor(original.current, current.current));
  const run = async prepare => {
    if (!sameActor(original.current, current.current) || !gate.current.begin()) return null;
    setBusy(true); setNotice('');
    const scope = original.current;
    const verifyScope = () => verifyCommunicationActor(base44, scope, () => active.current ? current.current : null);
    let result;
    try {
      result = await submitLegacyCommunication({ client: base44, scope, verifyScope, prepare, register: logCommunicationRegister });
      if (!active.current || !sameActor(scope, current.current)) return null;
      setHeld(result.hold);
      setNotice(communicationSubmissionMessage(result));
      return result;
    } finally {
      gate.current.settle(!result || result.hold);
      if (active.current) setBusy(false);
    }
  };
  return { run, busy, held: held || scopeChanged || !current.current, notice: scopeChanged ? 'Workspace changed. Reopen this form before recording anything.' : !current.current ? 'An active, approved workspace is required.' : notice };
}
