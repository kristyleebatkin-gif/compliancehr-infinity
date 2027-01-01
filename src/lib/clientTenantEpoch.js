// Frontend session-generation guard. Native authentication remains authoritative.
// Internal adapter capability: multi-page helpers can bind every read to one SDK epoch.
export const CLIENT_ENTITY_SCOPE = Symbol("client-entity-scope");
const present=v=>typeof v==='string'&&v.length>0;
const linked=(u,k)=>{
 const a=u?.[k],b=u?.data?.[k];
 return a&&b&&a!==b?null:a||b||null;
};
export const clientContextKey=(ctx)=>JSON.stringify([
 ctx?.tenantId??null,ctx?.epoch??null,ctx?.user?.id??null,ctx?.user?.role??null,
 ctx?.user?.account_status??null,ctx?.user?.access_approved??null,ctx?.user?.email??null,
 ctx?.user?.tenant_id??null,ctx?.user?.data?.tenant_id??null,
 ctx?.user?.personal_staff_profile_id??null,ctx?.user?.data?.personal_staff_profile_id??null,
 ctx?.user?.personal_participant_profile_id??null,ctx?.user?.data?.personal_participant_profile_id??null,
]);
export const tenantContextError=()=>Object.assign(new Error('Account or business scope changed. Refresh before continuing.'),{name:'TenantContextChanged',status:403});
export function createClientTenantEpoch(){
 let ctx={user:null,tenantId:null,epoch:0};
 let fingerprint=clientContextKey({...ctx,epoch:null});
 const snapshot=()=>ctx;
 const set=(user,{force=false}={})=>{
  const tenantId=linked(user,'tenant_id');
  const candidate={user:user||null,tenantId:present(tenantId)?tenantId:null,epoch:null};
  const key=clientContextKey(candidate);
  ctx={...candidate,epoch:ctx.epoch+(force||key!==fingerprint?1:0)};
  fingerprint=key;return ctx;
 };
 const acceptAuth=(startedEpoch,user)=>{
  if(startedEpoch!==ctx.epoch)throw tenantContextError();
  return set(user);
 };
 return {snapshot,set,acceptAuth};
}
