import React from 'react';

// The legacy diary rows have only person_name, not a stable participant ID.
// Do not read or reply against an inferred profile, or resolve its attachments.
export default function ProfileCommDiary() {
  return <section className="rounded-xl border border-border bg-card p-4 space-y-2"><h2 className="text-sm font-semibold">Participant communication diary</h2><p role="status" className="text-sm text-muted-foreground">Participant-specific communication history is withheld until stable record identity can be confirmed. Existing communications are retained; no records have been moved or deleted.</p></section>;
}
