import React, { useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import StaffGoalFields from '@/components/goals/StaffGoalFields';
import { actorScope, requireSameActor, confirmEmployeeGoalCreate, UNCONFIRMED_WRITE } from '@/lib/workflowUiReceipts';

const empty = { goal: '', category: '', progress: 0, status: 'In Progress', target_date: '', support_needed: '' };
export default function EmployeeGoalForm({ participantId, participantName, onSaved, onBusyChange = () => {} }) {
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const locked = useRef(false);
  const save = async (event) => {
    event.preventDefault();
    if (locked.current || uncertain) return;
    locked.current = true;
    setSaving(true); onBusyChange(true); setError('');
    let attempted = false;
    try {
      const scope = actorScope(await base44.auth.me());
      if (!scope || !participantId || !participantName) throw new Error('Re-select an approved participant in your signed-in workspace.');
      const draft = { ...form };
      attempted = true;
      await confirmEmployeeGoalCreate(base44, scope, participantId, participantName, draft);
      await requireSameActor(base44, scope);
      setForm(empty);
      try { await onSaved(); } catch { setError('Goal record confirmed; the list could not be refreshed. Refresh before recording another.'); }
    } catch {
      setUncertain(attempted);
      setError(attempted ? UNCONFIRMED_WRITE : 'The active workspace could not be verified. Your draft is retained.');
    } finally {
      locked.current = false; setSaving(false); onBusyChange(false);
    }
  };
  return <form onSubmit={save} className="space-y-3 rounded-xl border border-border bg-card p-4">
    <h3 className="text-sm font-semibold">Add participant goal</h3><fieldset disabled={saving}><StaffGoalFields form={form} setForm={setForm} /></fieldset>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <Button variant="outline" type="submit" disabled={saving || uncertain || !participantId || !participantName || !form.goal.trim()}>{saving ? 'Saving…' : 'Save goal'}</Button>
  </form>;
}