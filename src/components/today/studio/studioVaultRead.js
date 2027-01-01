import { actorScope, sameActor, validId, validatePage } from '../../../lib/workflowUiReceipts.js';
import { sanitizeStudioHtml } from './studioSecurity.js';

const fail=()=>{throw new Error('Saved studio item access could not be confirmed. Reopen the vault.');};
const kinds=['document','filed_design'];
export function studioVaultScope(user){
 const actor=actorScope(user);
 return actor&&typeof user?.email==='string'&&user.email.length<=320&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email)?{...actor,email:user.email}:null;
}
export const sameStudioVaultScope=(a,b)=>sameActor(a,b)&&a.email===b.email;
async function verify(client,scope,current){
 if(!sameStudioVaultScope(scope,current()))fail();
 if(!sameStudioVaultScope(scope,studioVaultScope(await client.auth.me()))||!sameStudioVaultScope(scope,current()))fail();
}
function decode(row,scope,kind){
 if(!validId(row?.id)||row.tenant_id!==scope.tenantId||row.created_by_id!==scope.id||row.kind!==kind||row.archived!==false)fail();
 const title=typeof row.title==='string'?row.title:'Untitled';
 const item={id:row.id,kind,title,updated:row.updated_date||row.created_date||'',retentionUntil:row.retention_until||''};
 if(kind==='document'){
   if(typeof row.payload!=='string'||row.payload.length>500000)fail();
   let payload;try{payload=JSON.parse(row.payload);}catch{fail();}
   if(!payload||typeof payload!=='object'||Array.isArray(payload)||typeof payload.html!=='string')fail();
   item.html=sanitizeStudioHtml(payload.html);
   item.savedAt=typeof payload.savedAt==='string'?payload.savedAt:'';
 }
 // No raw file URI or arbitrary filed-design payload reaches the renderer.
 return item;
}
export async function readStudioVaultItems({client,scope,currentScope,kind}){
 if(!kinds.includes(kind))fail();
 await verify(client,scope,currentScope);
 const page=validatePage(await client.entities.StudioItem.filter({tenant_id:scope.tenantId,created_by_id:scope.id,kind,archived:false},{sort:'-updated_date',limit:200}));
 if(page.has_more||page.items.length>200)fail();
 const items=page.items.map(row=>decode(row,scope,kind));
 await verify(client,scope,currentScope);
 return items;
}
export async function readStudioVaultDocument({client,scope,currentScope,id}){
 if(!validId(id))fail();
 await verify(client,scope,currentScope);
 const page=validatePage(await client.entities.StudioItem.filter({tenant_id:scope.tenantId,created_by_id:scope.id,kind:'document',archived:false,id},{limit:2}));
 if(page.has_more||page.items.length!==1||page.items[0].id!==id)fail();
 const item=decode(page.items[0],scope,'document');
 await verify(client,scope,currentScope);
 return item;
}
