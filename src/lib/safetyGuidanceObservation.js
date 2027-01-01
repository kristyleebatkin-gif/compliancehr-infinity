// Saved shared guidance is reference material, not a verified clinical policy.
export function checkedSafetyGuidance(rows,module){
 if(!['risks','incidents'].includes(module)||!Array.isArray(rows))throw new Error('Safety guidance source unavailable.');
 const ids=new Set(),keys=new Set();
 for(const r of rows){
  if(typeof r?.id!=='string'||!r.id.trim()||ids.has(r.id)||r.module!==module||r.tenant_id!=null||r.data?.tenant_id!=null||
    typeof r.guidance_key!=='string'||!r.guidance_key.trim()||r.guidance_key.trim()!==r.guidance_key||r.guidance_key.length>240||keys.has(r.guidance_key)||
    typeof r.text!=='string'||!r.text.trim()||r.text.length>8000)throw new Error('Conflicting or invalid saved safety guidance.');
  ids.add(r.id);keys.add(r.guidance_key);
 }
 return rows.map(({id,guidance_key,text})=>({id,guidance_key,text}));
}
