import React, { useMemo } from 'react';
import { AlertTriangle, Sparkles, ListChecks } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { analyzeNoteForHighValueTriggers } from '@/lib/automaticTaskCompletionEngine';
import { createShiftNoteReviewActions } from '@/lib/shiftNoteReviewActions';
import { actorScope, requireSameActor } from '@/lib/workflowUiReceipts';

export async function processShiftNoteAutoTriggersOnSave(values) {
  const analysis = analyzeNoteForHighValueTriggers([values.noteText, values.issuesText].filter(Boolean).join('\n'));
  if (!values.autoCreateActions && !values.autoCreateRisks) return { risksCreated: 0, actionsCreated: 0, shiftTasksClosed: 0, failures: [] };
  try {
    const scope = values.scope || actorScope(await base44.auth.me());
    const verifyScope = values.verifyScope || (() => requireSameActor(base44, scope));
    return await createShiftNoteReviewActions({ ...values, entities: base44.entities, analysis, scope, verifyScope });
  } catch {
    return { risksCreated: 0, actionsCreated: 0, shiftTasksClosed: 0, failures: ['Follow-ups withheld because the source or workspace could not be verified.'] };
  }
}

export default function ShiftNoteAutoDetectionPanel({
  noteText = '', issuesText = '', participantName = '',
  autoCreateActions = false, onAutoCreateActionsChange,
  autoCreateRisks = false, onAutoCreateRisksChange,
}) {
  const analysis = useMemo(() => analyzeNoteForHighValueTriggers([noteText, issuesText].filter(Boolean).join('\n')), [noteText, issuesText]);
  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="h-4 w-4 text-brand" /> Suggested follow-ups</h4>
        <div className="flex flex-wrap gap-1.5">
          <Badge variant="outline">{analysis.detectedRisks.length} risk signals</Badge>
          <Badge variant="secondary">{analysis.detectedActions.length} follow-ups</Badge>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">Suggestions are based on keywords, not a clinical assessment. Review the context before selecting follow-ups. Saving a note does not sign off a shift.</p>
      {!participantName && <p className="text-xs text-muted-foreground">Select the participant before requesting follow-ups.</p>}
      {analysis.hasRiskPrompt && (
        <div className="space-y-2 rounded-lg border border-amber-500/35 bg-amber-500/5 p-3">
          <h5 className="flex items-center gap-2 text-sm font-semibold"><AlertTriangle className="h-4 w-4 text-amber-600" /> Risks to review</h5>
          <ul className="space-y-1.5 text-sm">{analysis.detectedRisks.map(r => <li key={r.keyword} className="flex flex-wrap items-center justify-between gap-2">
            <span>{r.label} <span className="text-xs text-muted-foreground">· {r.keyword}</span></span><Badge variant="outline">Suggested {r.rating}</Badge>
          </li>)}</ul>
          {onAutoCreateRisksChange && <label className="flex items-center gap-2 text-sm"><Checkbox checked={autoCreateRisks} disabled={!participantName} onCheckedChange={v => onAutoCreateRisksChange(Boolean(v))} /> Create identified risks for review after saving</label>}
        </div>
      )}
      {analysis.hasActionAutoGen && (
        <div className="space-y-2 rounded-lg border border-brand/25 bg-accent/30 p-3">
          <h5 className="flex items-center gap-2 text-sm font-semibold"><ListChecks className="h-4 w-4 text-brand" /> Follow-up actions to review</h5>
          <ul className="space-y-1.5 text-sm">{analysis.detectedActions.map(a => <li key={a.phrase} className="flex flex-wrap items-center justify-between gap-2"><span>{a.title}</span><Badge variant="outline">Due in {a.daysDue || 2} days</Badge></li>)}</ul>
          {onAutoCreateActionsChange && <label className="flex items-center gap-2 text-sm"><Checkbox checked={autoCreateActions} disabled={!participantName} onCheckedChange={v => onAutoCreateActionsChange(Boolean(v))} /> Create pending follow-ups after saving</label>}
        </div>
      )}
    </section>
  );
}
