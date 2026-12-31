import { base44 } from '@/api/base44Client';
import { safetyDeliverySummary } from './appEmailReceipt.js';

async function safetyCall(payload) {
  const user = await base44.auth.me();
  const tenant_id = user?.tenant_id || user?.data?.tenant_id;
  if (!tenant_id) throw new Error('Select your business first.');
  const response = await base44.functions.invoke('safetyEvent', { ...payload, tenant_id });
  if (!response.data?.success) throw new Error(response.data?.error || 'Safety register receipt not confirmed.');
  return response.data;
}
export async function recordSafetyEvent(entityType, recordId, { notify = true } = {}) {
  const result = await safetyCall({ entity_type: entityType, record_id: recordId, notify });
  return { ...result, notificationRequested: notify };
}
export async function prepareIncidentFollowUp(recordId) {
  const result = await safetyCall({ action: 'prepareFollowUp', record_id: recordId });
  if (!result.quality_id || !result.improvement_id) throw new Error('Follow-up receipts incomplete; review original registers before retrying.');
  return result;
}
export function safetyReceiptWarning(result) {
  return safetyDeliverySummary(result).warning;
}
