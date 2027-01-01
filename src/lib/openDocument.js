import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';
import { safeUrl } from '@/lib/safeUrl';
import { actorScope, sameActor } from '@/lib/workflowUiReceipts';
import { buildControlledRecordFromDoc } from '@/lib/controlledDocumentEvidence';
export { buildControlledRecordFromDoc } from '@/lib/controlledDocumentEvidence';
import {
  exportControlledRecordAsPdf,
  exportControlledRecordAsWord,
  exportControlledRecordAsExcel,
  exportControlledRecordAsCsv,
} from '@/lib/enterpriseGovernanceStandard';

const SAMPLE_URL_PATTERN = /^(s3:\/\/|https?:\/\/([^/]*\.)?(example\.com|compliancehr-infinity\.com|hr-docs\.s3\.))/i;

export function isRealStoredUri(uri) {
  if (!uri || typeof uri !== 'string') return false;
  const trimmed = uri.trim();
  if (!trimmed || SAMPLE_URL_PATTERN.test(trimmed)) return false;
  return true;
}

export async function resolveDocumentUrl(doc = {}) {
  if (!doc) return '';
  const rawUri =
    doc.file_uri ||
    doc.signed_form_uri ||
    doc.supporting_evidence_uri ||
    doc.evidence_uri ||
    doc.submitted_document_url ||
    doc.checklist_file_uri ||
    doc.report_file_uri ||
    doc.fileUri ||
    '';

  if (isRealStoredUri(rawUri)) {
    if (/^https?:\/\//i.test(rawUri)) {
      return safeUrl(rawUri) || '';
    }
    try {
      const res = await base44.integrations.Core.CreateFileSignedUrl({
        file_uri: rawUri,
        expires_in: 3600,
      });
      if (res?.signed_url) return res.signed_url;
    } catch {
      // Fall back to public file_url or structured document viewer if private URI cannot be signed
    }
  }

  const rawUrl = doc.file_url || doc.signed_form_url || doc.official_url || doc.source_document_url || '';
  if (isRealStoredUri(rawUrl)) {
    return safeUrl(rawUrl) || '';
  }
  return '';
}

export async function openDocumentInViewer(doc = {}, { structuredOnly = false, verifyScope, viewScope } = {}) {
  try {
  const user = await base44.auth.me();
  const actor = actorScope(user);
  const email = user?.email;
  if (!actor || !email || (structuredOnly && typeof verifyScope !== 'function')) throw new Error('Document access could not be confirmed.');
  if (verifyScope) await verifyScope();
  const controlled = buildControlledRecordFromDoc(doc);
  const resolvedUrl = structuredOnly ? '' : await resolveDocumentUrl(doc);
  const freshUser = await base44.auth.me();
  if (!sameActor(actor, actorScope(freshUser)) || freshUser.email !== email) throw new Error('Document access could not be confirmed.');
  if (verifyScope) await verifyScope();
  const result = { controlled, resolvedUrl, originalFileWithheld: structuredOnly };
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