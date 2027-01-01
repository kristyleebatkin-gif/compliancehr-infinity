import { actorScope, sameActor, validId, validatePage } from './workflowUiReceipts.js';

const fail = () => { throw new Error('Profile identity or workspace access could not be confirmed.'); };
const entities = ['ParticipantProfile','StaffProfile'];
const existingManagerModes = ['admin','Provider Administrator','Management','Compliance Manager','Administration','Team Leader','Human Resources Manager'];
const nativeManagers = {
  StaffProfile: ['admin','Provider Administrator','Compliance Manager','Administration','Team Leader','Human Resources Manager'],
  ParticipantProfile: ['admin','Provider Administrator','Management','Compliance Manager','Administration','Team Leader'],
};
const validEmail = v => typeof v === 'string' && v.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
export function profileRecordContext(user, normalizedRole, entity, id) {
  const scope=actorScope(user);
  if (!scope || !entities.includes(entity) || !validId(id) || !validEmail(user?.email)) return null;
  // Intersect the previous UI manager grant with the exact entity RLS roles.
  // Do not broaden worker, auditor or specialist access from a role name alone.
  const mode=existingManagerModes.includes(normalizedRole) && nativeManagers[entity].includes(scope.role) ? 'manager' : 'self';
  return {scope,entity,id,email:user.email,normalizedRole,mode};
}
export function sameProfileContext(a,b) {
  return !!a && !!b && sameActor(a.scope,b.scope) && a.entity===b.entity && a.id===b.id &&
    a.email===b.email && a.normalizedRole===b.normalizedRole && a.mode===b.mode;
}
export const profileRecordKey = ctx => ctx ? ['profile-record',ctx.entity,ctx.id,ctx.scope.id,ctx.scope.tenantId,ctx.scope.role,ctx.normalizedRole,ctx.email,ctx.mode] : ['profile-record','unavailable'];
export async function readScopedProfileRecord({client,context,currentContext,preparePersonal}) {
  if (!context || !sameProfileContext(context,currentContext())) fail();
  const {scope,entity,id,email,mode}=context;
  const verify = async () => {
    if (!sameProfileContext(context,currentContext())) fail();
    const user=await client.auth.me();
    if (!sameActor(scope,actorScope(user)) || user.email!==email ||
        !sameProfileContext(context,currentContext())) fail();
  };
  await verify();
  if (mode==='self') {
    // This is the existing authenticated self-link resolution, not caller-selected IDs.
    const links = await preparePersonal();
    const linkedId = entity==='ParticipantProfile' ? links?.participantId : links?.staffId;
    if (!validId(linkedId) || linkedId!==id || links?.error) fail();
    await verify();
  }
  const query = {tenant_id:scope.tenantId,id,...(mode==='self'?{email}:{})};
  const page=validatePage(await client.entities[entity].filter(query,{limit:2}));
  await verify();
  if (page.has_more || page.items.length!==1) fail();
  const row=page.items[0];
  if (row.id!==id || row.tenant_id!==scope.tenantId || (mode==='self' && row.email!==email)) fail();
  return row;
}
