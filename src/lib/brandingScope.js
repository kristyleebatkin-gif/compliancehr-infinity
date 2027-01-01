// Volatile cache bound to the exact approved browser account + epoch.
// No inherited persisted tenant-only entries; no cache population following a scope switch.
import {sameClientScope} from './clientScopedEntities.js';
import {tenantContextError} from './clientTenantEpoch.js';

export function requireBrandingScope(current,scope){
 if(!scope||scope.tenant==='shared'||!sameClientScope(scope,current()))throw tenantContextError();
 return scope;
}
export function createScopedBrandingCache(current){
 let entry=null;
 return {
  get(scope){return scope&&sameClientScope(scope,current())&&entry?.key===scope.key?structuredClone(entry.value):null;},
  set(scope,value){requireBrandingScope(current,scope);entry={key:scope.key,value:structuredClone(value)};return structuredClone(entry.value);},
  clear(){entry=null;},
 };
}
export function checkedBrandingPage(page,scope,predicate=()=>true){
 if(!scope||!page||!Array.isArray(page.items)||page.items.length>1||page.has_more!==false||page.next_cursor!=null||
    page.items.some(r=>typeof r?.id!=='string'||!r.id.trim()||r.tenant_id!==scope.tenant||!predicate(r)))throw new Error('Business identity records could not be confirmed.');
 return page.items[0]||null;
}

// App-local URL shape is not proof of immutable file ownership or provenance.
export function supportedBrandingLogo(url){
 try{
  if(typeof url!=='string'||!url)return false;
  const parsed=new URL(url);
  const app='6ac9f91f0d82b1f80ec6a25f';
  return !parsed.username&&!parsed.password&&parsed.protocol==='https:'&&
    ((parsed.origin==='https://media.base44.com'&&parsed.pathname.startsWith('/images/public/'+app+'/'))||
      (parsed.origin==='https://base44.app'&&parsed.pathname.startsWith('/api/apps/'+app+'/files/')));
 }catch{return false;}
}
