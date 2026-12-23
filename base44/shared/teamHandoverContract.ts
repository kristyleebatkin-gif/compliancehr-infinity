import { exactTenantIdentity } from './personalReminders.ts';
import { HANDOVER_ROLES, teamHandoverCommand } from './teamHandover.ts';
export const TEAM_HANDOVER_CONTRACT = 'canonical-handover-v1';
const id = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(v);
// Staged adapter called with the existing perBusiness scoped client; not a deployed endpoint.
export async function canonicalTeamHandoverResponse(base: any, req: Request, now = Date.now()) {
  try {
    const text = await req.text();
    if (text.length > 16000) return Response.json({error:'Request too large.'},{status:400});
    const body = JSON.parse(text);
    if (!body || body.contract !== TEAM_HANDOVER_CONTRACT) return Response.json({error:'Unsupported handover contract.'},{status:400});
    if (!await base.auth.isAuthenticated()) return Response.json({error:'Sign in required.'},{status:401});
    const actor = await base.auth.me(), tenant = base.businessId;
    if (!id(tenant)|| !id(actor?.id)|| body.tenant_id !== tenant || !exactTenantIdentity(actor,tenant) ||
        !HANDOVER_ROLES.includes(actor.role)||actor.account_status!=='Active'||actor.access_approved!==true||
        !Number.isFinite(now)) return Response.json({error:'Approved handover identity required.'},{status:403});
    const result = await teamHandoverCommand(base,actor,body,now);
    if (result.status>=400 || result.body?.ok!==true) return Response.json(result.body,{status:result.status});
    return Response.json({...result.body,contract:TEAM_HANDOVER_CONTRACT,scope:{tenant_id:tenant,actor_id:actor.id,role:actor.role}},{status:result.status});
  } catch (error) {
    return Response.json({error:error instanceof SyntaxError?'Invalid handover request.':'Handover evidence could not be confirmed; refresh before retry.'},{status:error instanceof SyntaxError?400:503});
  }
}
