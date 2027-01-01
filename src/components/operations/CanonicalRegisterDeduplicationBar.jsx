import React from 'react';
import { Layers } from 'lucide-react';

const pairs=[
 ['Intake','IntakeCase'],
 ['Meeting','MeetingRecord'],
 ['Goal','ParticipantGoalProgress'],
 ['HrTemplate','HRDocumentTemplate'],
];

// No source ID, transaction or verified read-back is available for automatic
// consolidation. Never count attempted creates as verified migrations.
export default function CanonicalRegisterDeduplicationBar(){
 return <section className="rounded-2xl border border-border bg-card p-4 space-y-3">
  <div className="flex items-center gap-2"><Layers className="h-5 w-5 text-brand"/><h2 className="text-sm font-semibold">Canonical register consolidation</h2></div>
  <p role="status" className="text-sm text-muted-foreground">Review required. Automatic consolidation is paused until stable source identity, complete tenant scope, migration receipts and recovery are verified. Existing records are retained. No completeness or migration success is claimed.</p>
  <ul className="grid gap-2 sm:grid-cols-2">{pairs.map(([legacy,canonical])=><li key={legacy} className="rounded-lg border border-border p-2 text-xs"><span className="font-medium">{legacy} → {canonical}</span><span className="block text-muted-foreground">Not verified</span></li>)}</ul>
 </section>;
}
