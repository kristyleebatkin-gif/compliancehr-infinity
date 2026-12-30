import React from 'react';

export default function NdisComplaintReferral({ attributionNotice }) {
  return (
    <aside className="space-y-2 rounded-lg border border-border bg-card p-3 text-sm" aria-label="Independent complaint option">
      <p>{attributionNotice}</p>
      <p>You can raise concerns about NDIS supports directly with the NDIS Quality and Safeguards Commission. The Commission offers an anonymous reporting option. You do not need to submit this form to contact the Commission.</p>
      <a className="font-semibold text-brand underline" href="https://www.ndiscommission.gov.au/complaints/report" target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Visit the NDIS Commission complaints page</a>
      <p className="text-xs text-muted-foreground">This opens the Commission's website. No details from this form are sent to it automatically.</p>
    </aside>
  );
}