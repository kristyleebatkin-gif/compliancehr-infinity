import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';
import { actorScope, sameActor } from '@/lib/workflowUiReceipts';
import { buildControlledRecordFromDoc } from '@/lib/controlledDocumentEvidence';
import { hasStoredFileReference } from '@/lib/documentFileHold';
export { buildControlledRecordFromDoc } from '@/lib/controlledDocumentEvidence';
import {
  exportControlledRecordAsPdf,
  exportControlledRecordAsWord,
  exportControlledRecordAsExcel,
  exportControlledRecordAsCsv,
} from '@/lib/enterpriseGovernanceStandard';

export async function openDocumentInViewer(doc = {}, { structuredOnly = false, verifyScope, viewScope } = {}) {
  try {
  const user = await base44.auth.me();
  const actor = actorScope(user);
  const email = user?.email;
  if (!actor || !email || (structuredOnly && typeof verifyScope !== 'function')) throw new Error('Document access could not be confirmed.');
  if (verifyScope) await verifyScope();
  const controlled = buildControlledRecordFromDoc(doc);
  // Stored references are not proof of private-object authorization. No binary access.
  const freshUser = await base44.auth.me();
  if (!sameActor(actor, actorScope(freshUser)) || freshUser.email !== email) throw new Error('Document access could not be confirmed.');
  if (verifyScope) await verifyScope();
  const result = { controlled, originalFileWithheld: structuredOnly || hasStoredFileReference(doc), requiresScopeCheck: structuredOnly };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('chr:open-document', {detail: {...result, actor, email, verifyScope, viewScope}}));
  }
  return result;
  } catch(error) {
    if (structuredOnly || verifyScope) throw error;
    toast.error('Document access could not be confirmed.');
    return null;
  }
}

export function exportDocumentRecord(doc = {}, formatType = 'pdf') {
  const controlled = buildControlledRecordFromDoc(doc);
  if (formatType === 'word') return exportControlledRecordAsWord(controlled);
  if (formatType === 'excel') return exportControlledRecordAsExcel(controlled);
  if (formatType === 'csv') return exportControlledRecordAsCsv(controlled);
  return exportControlledRecordAsPdf(controlled);
}