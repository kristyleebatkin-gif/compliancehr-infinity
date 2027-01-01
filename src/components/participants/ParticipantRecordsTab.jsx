import React from 'react';
import GoalProgress from '@/pages/GoalProgress';
import { AlertTriangle } from 'lucide-react';

// Historical safety records formerly associated by name cannot safely be
// displayed under this profile until their stable subject IDs are confirmed.
export default function ParticipantRecordsTab({ participant }) {
  return <div className="space-y-4">
    <section className="rounded-2xl border border-border bg-card p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold"><AlertTriangle className="h-4 w-4 text-warning"/>Incidents</h2>
      <p role="status" className="mt-2 text-sm text-muted-foreground">Profile-specific incident history needs stable subject and access verification. Existing incident records remain in the incident register for authorised review.</p>
    </section>
    <GoalProgress embedded profile={participant} profileKind="participant"/>
  </div>;
}
