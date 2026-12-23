// Candidate client contract; do not wire into the live handover until server/client
// cutover and independent hosted receipt/identity tests are complete.
export const TEAM_HANDOVER_CONTRACT = 'canonical-handover-v1';
const roles = ['Team Leader','Administration','Management','Provider Administrator','admin'];
const id = v => typeof v === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(v);
const date = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v+'T00:00:00Z')) && new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const stamp = v => typeof v==='string' && /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(v) && date(v.slice(0,10)) && Number.isFinite(Date.parse(v));
const same = (a,b) => !!(a && b && a.tenant_id===b.tenant_id && a.actor_id===b.actor_id && a.role===b.role);
export function teamHandoverScope(user) {
  const top=user?.tenant_id,nested=user?.data?.tenant_id;
  if (top && nested && top!==nested) return null;
  const tenant_id=top||nested;
  return id(user?.id) && id(tenant_id) && roles.includes(user.role) && user.account_status==='Active' && user.access_approved===true
    ? {tenant_id,actor_id:user.id,role:user.role} : null;
}
const bad=()=>{throw new Error('Handover evidence could not be confirmed. Keep your draft, refresh and check the handover before retrying.');};
function validItem(item,scope) {
  return id(item?.id) && date(item.handover_date) && id(item.sender_id) && id(item.recipient_id) && item.sender_id!==item.recipient_id &&
    (item.sender_id===scope.actor_id||item.recipient_id===scope.actor_id) && typeof item.body==='string' && item.body.trim().length>0 && item.body.length<=3000 &&
    (item.acknowledgement_state==='recorded' ? stamp(item.acknowledged_at) : ['awaiting','review'].includes(item.acknowledgement_state) && item.acknowledged_at===null);
}
export function requireCanonicalHandoverResponse(data,scope,action,args={}) {
  if (!scope || data?.ok!==true || data.error || data.contract!==TEAM_HANDOVER_CONTRACT || !same(data.scope,scope)) return bad();
  if(action==='list') {
    const seen=new Set(), recipients=new Set();
    if(data.actorId!==scope.actor_id||!date(args.day)||!Array.isArray(data.items)||!Array.isArray(data.outstanding)||!Array.isArray(data.recipients))return bad();
    for(const item of [...data.items,...data.outstanding]) {
      if(!validItem(item,scope)||seen.has(item.id))return bad(); seen.add(item.id);
    }
    if(data.items.some(i=>i.handover_date!==args.day)||data.outstanding.some(i=>i.handover_date===args.day||i.recipient_id!==scope.actor_id||i.acknowledgement_state==='recorded'))return bad();
    for(const r of data.recipients){
      if(!id(r?.id)||r.id===scope.actor_id||recipients.has(r.id)||!roles.includes(r.role)||typeof r.name!=='string'||!r.name.trim())return bad();
      recipients.add(r.id);
    }
  }else if(action==='send'){
    const i=data.item;
    if(data.outcome!=='recorded_for_recipient'||!validItem(i,scope)||i.sender_id!==scope.actor_id||i.recipient_id!==args.recipientId||
      i.handover_date!==args.day||typeof args.note!=='string'||i.body!==args.note.trim()||i.acknowledgement_state!=='awaiting')return bad();
  }else if(action==='acknowledge'){
    const i=data.item;
    if(data.outcome!=='acknowledgement_recorded'||!validItem(i,scope)||i.id!==args.id||i.recipient_id!==scope.actor_id||i.acknowledgement_state!=='recorded')return bad();
  }else return bad();
  return data;
}
export async function invokeCanonicalTeamHandover(base44,user,action,args,getCurrentUser) {
  const scope=teamHandoverScope(user);
  if(!scope||!same(scope,teamHandoverScope(getCurrentUser())))return bad();
  const {day,recipientId,note,id:recordId}=args||{};
  if(!['list','send','acknowledge'].includes(action)||
    (action!=='acknowledge'&&!date(day))||
    (action==='send'&&(!id(recipientId)||recipientId===scope.actor_id||typeof note!=='string'||!note.trim()||note.trim().length>3000))||
    (action==='acknowledge'&&!id(recordId)))return bad();
  const fields=action==='list'?{day}:action==='send'?{day,recipientId,note}:{id:recordId};
  const result=await base44.functions.invoke('teamLeaderHandover',{...fields,tenant_id:scope.tenant_id,action,contract:TEAM_HANDOVER_CONTRACT});
  if(!same(scope,teamHandoverScope(getCurrentUser())))return bad();
  return requireCanonicalHandoverResponse(result?.data,scope,action,args);
}
