import { base44 } from '@/api/base44Client';
export async function workforce(action, args = {}) {
  const user = await base44.auth.me();
  const tenant_id = user?.tenant_id || user?.data?.tenant_id;
  if (!tenant_id) throw new Error('Select your business first.');
  const result = await base44.functions.invoke('workforceRecords', { action, ...args, tenant_id });
  if (result.data?.error) throw new Error(result.data.error);
  return result.data;
}
