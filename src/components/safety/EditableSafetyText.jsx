import React from 'react';
import useSafetyGuidance from '@/components/safety/useSafetyGuidance';

// Shared guidance is a single cross-business library, not a tenant policy.
// Keep the existing general reference visible; global edits are held.
export default function EditableSafetyText({ module, guidanceKey, defaultText }) {
  const query=useSafetyGuidance(module);
  const record=query.data?.find(item=>item.guidance_key===guidanceKey);
  return <div className="min-w-0 space-y-1">
    <div className="whitespace-pre-wrap break-words">{defaultText}</div>
    <p className="text-xs text-muted-foreground">Built-in general reference, not a verified provider procedure.</p>
    {record && <details className="text-xs">
      <summary className="cursor-pointer font-semibold">Saved shared guidance · review not verified</summary>
      <p className="whitespace-pre-wrap break-words">{record.text}</p>
    </details>}
    {!query.ready && <p role={query.isError?'alert':'status'} className="text-xs text-muted-foreground">{query.isError?'Saved guidance could not be confirmed.':query.isFetching?'Checking saved guidance…':'Saved guidance unavailable.'} Only the built-in reference is shown.</p>}
  </div>;
}
