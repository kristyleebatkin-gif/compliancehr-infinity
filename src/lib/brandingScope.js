// Volatile cache bound to the exact approved browser account + epoch.
// No inherited persisted tenant-only entries; no cache population following a scope switch.
import {approvedClientScope,sameClientScope} from './clientScopedEntities.js';
import {tenantContextError} from './clientTenantEpoch.js';

export function requireBrandingScope(current,scope=approvedClientScope(current())){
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
