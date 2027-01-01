import React from 'react';
import ParticipantRecordSource from '@/components/documents/ParticipantRecordSource';
import { useRole } from '@/lib/useRole';
import { participantVaultIdentity } from '@/lib/documentFileHold';

// Reuse the checked participant register rather than accepting a list from
// an email/name lookup or opening a stale row with an unverified URI.
export default function ParticipantVault({ profile, documentType='' }) {
  const {user}=useRole();
  const participant=participantVaultIdentity(user,profile);
  if(!participant)return <p role="alert" className="rounded-xl border border-border bg-card p-3 text-sm">Participant document access unavailable: a stable linked profile and active workspace are required.</p>;
  return <div className="space-y-3">
    <p role="status" className="rounded-xl border border-border bg-card p-3 text-sm">Saved participant records can be opened and exported as record summaries after access checks. Original files, uploads, edits, deletion and acknowledgements from this vault view are temporarily unavailable until their identity, file and action authorization is verified. Existing files and records are retained.</p>
    <ParticipantRecordSource entity="ParticipantDocument" participant={participant} documentType={documentType} title="Filed participant documents" />
  </div>;
}
