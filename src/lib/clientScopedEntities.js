// Browser adapter only: keep the canonical role matrix identical to the staged
// backend matrix. Do not cache scalar responses or retry a mutable principal.
import {createTenantScopedEntitiesProxy,hasApprovedAccess,scopeQueryToTenant,SYSTEM_GLOBAL_ENTITIES} from './roleMatrix.js';
import {CLIENT_ENTITY_SCOPE,clientContextKey,tenantContextError} from './clientTenantEpoch.js';
import {SHARED_LIBRARY_ENTITIES,SHARED_WITH_COPIES_ENTITIES,SHARED_MASTER_TENANT_ID} from './tenantClassification.js';
const METHODS=new Set(['get','list','filter','count','aggregate','create','bulkCreate','update','bulkUpdate','delete','updateMany','deleteMany']);
const invalid=()=>new Error('Tenant-scoped record or result could not be confirmed.');
const rowTenant=r=>{
 const a=r?.tenant_id,b=r?.data?.tenant_id;
 return a&&b&&a!==b?null:a||b||null;
};
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
// Realtime/UI checks reject explicitly malformed metadata rather than treating
// a present-but-empty tenant or recipient as an absent field.
const supplied=v=>v!==undefined&&v!==null;
const strictRowTenant=row=>{
 const a=row?.tenant_id,b=row?.data?.tenant_id;
 if([a,b].some(v=>supplied(v)&&(typeof v!=='string'||!v.trim())))return null;
 return rowTenant(row);
};
// A UI scope must match the current SDK session, not merely the React actor ID.
export function approvedClientScope(ctx,user=ctx?.user){
 const tenant=ctx?.tenantId,key=clientContextKey(ctx);
 if(typeof tenant!=='string'||!tenant||typeof user?.id!=='string'||!user.id||
   user.account_status!=='Active'||user.access_approved!==true||!hasApprovedAccess(user)||
   strictRowTenant(user)!==tenant||clientContextKey({...ctx,user})!==key)return null;
 return {key,tenant,actor:user.id,email:user.email};
}
export const sameClientScope=(scope,ctx)=>!!scope&&approvedClientScope(ctx)?.key===scope.key;
export function checkedScopedRows(page,scope,limit,predicate=()=>true){
 const rows=Array.isArray(page)?page:page?.items;
 if(!scope||!Array.isArray(rows)||rows.length>limit||
   rows.some(r=>typeof r?.id!=='string'||!r.id||strictRowTenant(r)!==scope.tenant||!predicate(r))||
   new Set(rows.map(r=>r.id)).size!==rows.length||
   (page?.has_more&&(typeof page.next_cursor!=='string'||!page.next_cursor)))throw invalid();
 return rows;
}
export const exactNotification=(row,scope)=>!!scope&&strictRowTenant(row)===scope.tenant&&
 row?.recipient_id===scope.actor&&(!supplied(row?.data?.recipient_id)||row.data.recipient_id===scope.actor);

const queryFor=(query,tenant)=>{
 if(!object(query))throw invalid();
 if(Object.hasOwn(query,'tenant_id')&&query.tenant_id!==tenant)throw invalid();
 return scopeQueryToTenant(query,tenant);
};
const optionsFor=(options,limit)=> {
 if(typeof options==='string'){
  if(limit!==undefined&&(!Number.isSafeInteger(limit)||limit<1))throw invalid();
  return {sort:options,...(limit===undefined?{}:{limit})};
 }
 if(limit!==undefined)throw invalid();
 if(options==null)return options;
 if(!object(options))throw invalid();
 if(Object.hasOwn(options,'distinct')&&(typeof options.distinct!=='string'||!/^[A-Za-z_][A-Za-z0-9_]*$/.test(options.distinct)))throw invalid();
 if(Array.isArray(options.fields))return {...options,fields:[...new Set([...options.fields,'tenant_id'])]};
 return options;
};
const immutable=new Set(['id','_id','tenant_id','organisation_id','data','__proto__','constructor','prototype']);
const mutationFields=(fields,allowId=false)=>{
 if(!object(fields))throw invalid();
 for(const [key,value] of Object.entries(fields)){
  if(allowId&&key==='id')continue;
  if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)||immutable.has(key))throw invalid();
  const nested=(v)=>{
   if(Array.isArray(v)){v.forEach(nested);return;}
   if(!object(v))return;
   for(const [k,x] of Object.entries(v)){
    if(k.split('.').some(part=>immutable.has(part)))throw invalid();
    nested(x);
   }
  };
  nested(value);
 }
};
// Shared library schemas have no tenant field. Master-template schemas have
// exactly shared or tenant-owned copies. Never silently discard foreign rows.
const sharedKind=entity=>SHARED_LIBRARY_ENTITIES.includes(entity)?'library':
 SHARED_WITH_COPIES_ENTITIES.includes(entity)?'copy':null;
const validId=v=>typeof v==='string'&&v.trim()===v&&v.length>0;
const validSharedRow=(r,kind,tenant)=>object(r)&&validId(r.id)&&
 (kind==='library'?(!supplied(r.tenant_id)&&!supplied(r.data?.tenant_id)):
   [tenant,SHARED_MASTER_TENANT_ID].includes(strictRowTenant(r)));
const sharedQuery=(query,kind,tenant)=>{
 if(!object(query))throw invalid();
 if(kind==='library'){
  if(Object.hasOwn(query,'tenant_id'))throw invalid();
  return query;
 }
 const bounds={tenant_id:{$in:[tenant,SHARED_MASTER_TENANT_ID]}};
 return Object.keys(query).length?{$and:[query,bounds]}:bounds;
};
const projectCopyFields=fields=>{
 if(fields===undefined||fields===null)return fields;
 const values=Array.isArray(fields)?fields:typeof fields==='string'?fields.split(','):null;
 if(!values||values.some(v=>typeof v!=='string'||!v.trim()))throw invalid();
 return [...new Set([...values,'id','tenant_id'])];
};
const sharedReadArgs=(args,kind)=>{
 const [first,limit,skip,fields]=args;
 if(object(first)){
  if(args.length>1)throw invalid();
  if(Object.hasOwn(first,'distinct')&&(typeof first.distinct!=='string'||!/^[A-Za-z_][A-Za-z0-9_]*$/.test(first.distinct)))throw invalid();
  return [kind==='copy'&&first.fields!==undefined?{...first,fields:projectCopyFields(first.fields)}:first];
 }
 if(args.length>4)throw invalid();
 if(first!==undefined&&first!==null&&typeof first!=='string')throw invalid();
 if(limit!==undefined&&(!Number.isSafeInteger(limit)||limit<1))throw invalid();
 if(skip!==undefined&&(!Number.isSafeInteger(skip)||skip<0))throw invalid();
 return kind==='copy'&&fields!==undefined?[first,limit,skip,projectCopyFields(fields)]:args;
};
// Template content may contain nested field IDs. Protect record identity and
// tenant metadata without prohibiting legitimate nested content IDs.
const copyWritePayload=(payload,tenant)=>{
 if(!object(payload))throw invalid();
 const {tenant_id,...rest}=payload;
 if(supplied(tenant_id)&&tenant_id!==tenant)throw invalid();
 for(const key of Object.keys(rest))if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)||immutable.has(key))throw invalid();
 const nested=v=>{
  if(Array.isArray(v)){v.forEach(nested);return;}
  if(!object(v))return;
  for(const [k,x] of Object.entries(v)){
   if(k.split('.').some(part=>['tenant_id','organisation_id','__proto__','constructor','prototype'].includes(part)))throw invalid();
   nested(x);
  }
 };
 nested(rest);
 return {...rest,tenant_id:tenant};
};
const confirmSharedRows=(result,kind,tenant,query,args)=>{
 const distinct=args[0]?.distinct;
 if(distinct){
  if(!Array.isArray(result?.items)||result.items.some(x=>typeof x!=='string')||typeof result.has_more!=='boolean'||
    (result.has_more&&(typeof result.next_cursor!=='string'||!result.next_cursor)))throw invalid();
  return result;
 }
 const rows=Array.isArray(result)?result:result?.items;
 if(!Array.isArray(rows)||rows.some(r=>!validSharedRow(r,kind,tenant)||
   (kind==='copy'&&typeof query.tenant_id==='string'&&strictRowTenant(r)!==query.tenant_id))||
   new Set(rows.map(r=>r.id)).size!==rows.length)throw invalid();
 return result;
};
const confirmRows=(result,tenant)=>{
 const rows=Array.isArray(result)?result:result?.items;
 if(!Array.isArray(rows)||rows.some(r=>rowTenant(r)!==tenant))throw invalid();
 return result;
};
export function createClientScopedEntities(rawEntities,current,options={}){
 const business=new Set(options.knownTenantEntities||[]);
 return new Proxy(rawEntities,{
  get(target,name){
   const raw=target[name],entity=String(name);
   if(!raw||typeof raw!=='object')return raw;
   return new Proxy(raw,{
    get(dao,method){
     if(method===CLIENT_ENTITY_SCOPE)return ()=>clientContextKey(current());
     const orig=dao[method];
     if(typeof orig!=='function')return orig;
     // Realtime wire access is native and still requires vendor authorization
     // proof. Application callbacks receive only a validated refresh signal.
     if(method==='subscribe')return callback=>{
      const scope=approvedClientScope(current());
      if(!scope||typeof callback!=='function'||!business.has(entity)||SYSTEM_GLOBAL_ENTITIES.includes(entity))return ()=>{};
      let active=true;
      const stop=orig.call(dao,event=>{
       if(!active||!sameClientScope(scope,current())||
        !['create','update','delete'].includes(event?.type)||
        typeof event.id!=='string'||!event.id||
        !object(event.data)||event.data._oversize||event.data.id!==event.id||
        strictRowTenant(event.data)!==scope.tenant||
        (entity==='Notification'&&!exactNotification(event.data,scope)))return;
       callback(Object.freeze({type:event.type}));
      });
      return ()=>{if(!active)return;active=false;if(typeof stop==='function')stop();};
     };
     // Native natural-key upserts, imports and any future unknown methods lack
     // an approved scoped contract. Do not expose them through the browser DAO.
     if(!METHODS.has(method))return async()=>{throw new Error('This data operation is unavailable until its scoped authorization is verified.');};
     return async (...input)=>{
      const ctx=current(),key=clientContextKey(ctx),tenant=ctx?.tenantId;
      const fixed={...ctx,user:ctx?.user?{...ctx.user,data:{...ctx.user.data}}:null};
      const check=()=>{if(clientContextKey(current())!==key)throw tenantContextError();};
      const own=business.has(entity)&&!SYSTEM_GLOBAL_ENTITIES.includes(entity);
      if(own&&(!tenant||!fixed.user?.id||!hasApprovedAccess(fixed.user)||rowTenant(fixed.user)!==tenant))throw invalid();
      // Do not retain query references across awaits or cache unverified SDK output.
      const args=structuredClone(input);
      const call=async(op,...values)=>{
       check();
       const fn=dao[op];
       if(typeof fn!=='function')throw invalid();
       const result=await fn.apply(dao,values);
       check();return result;
      };
      check();
      const shared=sharedKind(entity);
      if(shared){
       // This is a user-context SDK read, not a native permission grant.
       const scope=approvedClientScope(ctx);
       if(!scope||tenant===SHARED_MASTER_TENANT_ID)throw invalid();
       if(method==='get'){
        const row=await call('get',...args);
        if(!validSharedRow(row,shared,tenant)||row.id!==args[0])throw invalid();
        return row;
       }
       if(method==='list'||method==='filter'){
        const query=method==='list'?{}:args[0]??{};
        const rest=sharedReadArgs(method==='list'?args:args.slice(1),shared);
        const result=await call('filter',sharedQuery(query,shared,tenant),...rest);
        return confirmSharedRows(result,shared,tenant,query,rest);
       }
       if(method==='count'){
        const n=await call('count',sharedQuery(args[0]??{},shared,tenant));
        if(!Number.isSafeInteger(n)||n<0)throw invalid();
        return n;
       }
       if(method==='aggregate'){
        const params=args[0]??{};
        if(!object(params))throw invalid();
        const result=await call('aggregate',{...params,query:sharedQuery(params.query??{},shared,tenant)});
        if(!Array.isArray(result?.rows))throw invalid();
        return result;
       }
       // Shared master rows can now be read by tenant users; never turn this
       // into a browser-side master write or unscoped bulk mutation.
       if(['bulkCreate','bulkUpdate','updateMany','deleteMany'].includes(method))throw invalid();
       if(shared==='library'){
        // Exactly the existing native owner-only role. No tenant field added
        // to schemas that do not have one; do not expand service-role access.
        if(fixed.user?.role!=='admin')throw invalid();
        if(method==='create'){
         mutationFields(args[0]??{});
         const row=await call('create',args[0]??{});
         if(!validSharedRow(row,shared,tenant))throw invalid();
         return row;
        }
        if(method==='update'||method==='delete'){
         if(!validId(args[0]))throw invalid();
         const before=await call('get',args[0]);
         if(!validSharedRow(before,shared,tenant)||before.id!==args[0])throw invalid();
         if(method==='delete')return call('delete',args[0]);
         mutationFields(args[1]??{});
         const row=await call('update',args[0],args[1]??{});
         if(!validSharedRow(row,shared,tenant)||row.id!==args[0])throw invalid();
         return row;
        }
        throw invalid();
       }
       // Copy creation and edits remain exact own-tenant, with no master
       // write through the tenant browser. Content IDs may be nested.
       if(method==='create'){
        const row=await call('create',copyWritePayload(args[0]??{},tenant));
        if(!row||!validId(row.id)||strictRowTenant(row)!==tenant)throw invalid();
        return row;
       }
       if(method==='update'||method==='delete'){
        if(!validId(args[0]))throw invalid();
        const before=await call('get',args[0]);
        if(!before||before.id!==args[0]||strictRowTenant(before)!==tenant)throw invalid();
        if(method==='delete')return call('delete',args[0]);
        const row=await call('update',args[0],copyWritePayload(args[1]??{},tenant));
        if(!row||row.id!==args[0]||strictRowTenant(row)!==tenant)throw invalid();
        return row;
       }
       throw invalid();
      }
      if(own&&method==='get'){
       const result=await call('get',...args);
       if(!result||result.id!==args[0]||rowTenant(result)!==tenant)throw invalid();
       return result;
      }
      if(own&&(method==='list'||method==='filter')){
       const query=queryFor(method==='list'?{}:args[0]??{},tenant);
       const opts=optionsFor(method==='list'?args[0]:args[1],method==='list'?args[1]:args[2]);
       // The documented SDK supports filter with list and distinct options.
       const result=await call('filter',query,...(opts===undefined?[]:[opts]));
       if(opts?.distinct){
        if(!Array.isArray(result?.items)||result.items.some(value=>typeof value!=='string')||typeof result.has_more!=='boolean'||(result.has_more&&(typeof result.next_cursor!=='string'||!result.next_cursor)))throw invalid();
        // Scalar distinct values depend on native filtering; no client row proof.
        return result;
       }
       return confirmRows(result,tenant);
      }
      if(own&&method==='count'){
       const n=await call('count',queryFor(args[0]??{},tenant));
       if(!Number.isSafeInteger(n)||n<0)throw invalid();
       return n;
      }
      if(own&&method==='aggregate'){
       const params=args[0]??{};
       if(!object(params))throw invalid();
       const result=await call('aggregate',{...params,query:queryFor(params.query??{},tenant)});
       if(!Array.isArray(result?.rows))throw invalid();
       return result;
      }
      if(own&&method==='bulkUpdate'){
       const rows=args[0];
       if(!Array.isArray(rows)||!rows.length||new Set(rows.map(r=>r?.id)).size!==rows.length||
        rows.some(r=>typeof r?.id!=='string'||!r.id||(r.tenant_id!==undefined&&r.tenant_id!==tenant)||(r.organisation_id!==undefined&&r.organisation_id!==tenant)))throw invalid();
       for(const row of rows)mutationFields(row,true);
       for(const row of rows){
        const before=await call('get',row.id);
        if(!before||before.id!==row.id||rowTenant(before)!==tenant)throw invalid();
       }
       return call(method,...args);
      }
      if(own&&(method==='updateMany'||method==='deleteMany')){
       if(method==='updateMany'){
        if(!object(args[1])||Object.keys(args[1]).length!==1||!Object.hasOwn(args[1],'$set'))throw invalid();
        mutationFields(args[1].$set);
       }
       // Do not fall back to an unscoped mutation on an unknown-field response.
       return call(method,queryFor(args[0]??{},tenant),...args.slice(1));
      }
      // Preserve existing canonical behavior for other operations and shared
      // entities, with a fixed scope and before/after every actual SDK request.
      const guardedDao=new Proxy(dao,{get(t,op){
       const v=t[op];
       if(typeof v!=='function')return v;
       return async (...values)=>{
        const result=await call(op,...values);
        if(own&&op==='get'&&(!result||result.id!==values[0]||rowTenant(result)!==tenant))throw invalid();
        return result;
       };
      }});
      const canonical=createTenantScopedEntitiesProxy({[entity]:guardedDao},fixed,{...options,enableReadCache:false});
      const result=await canonical[entity][method](...args);
      check();return result;
     };
    },
   });
  },
 });
}
