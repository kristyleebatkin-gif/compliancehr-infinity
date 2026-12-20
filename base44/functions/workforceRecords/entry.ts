import { perBusiness, createScopedClientFromRequest } from '../../shared/tenantScope.ts';
import { workforceAction } from '../../shared/workforceRecords.ts';
export default perBusiness(async function(req) {
  try {
    const base44 = createScopedClientFromRequest(req);
    if (!await base44.auth.isAuthenticated()) return Response.json({ error: 'Sign in required.' }, { status: 401 });
    const user = await base44.auth.me();
    const text = await req.text();
    if (text.length > 16000) return Response.json({ error: 'Request too large.' }, { status: 400 });
    const body = JSON.parse(text);
    if (!body.tenant_id || body.tenant_id !== base44.businessId) return Response.json({ error: 'Select the current business.' }, { status: 403 });
    return Response.json(await workforceAction(base44.asServiceRole.entities, user, body));
  } catch (error) { return Response.json({ error: error.message || 'Workforce operation failed.' }, { status: 403 }); }
});
