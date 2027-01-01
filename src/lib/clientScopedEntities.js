// Browser adapter only: keep the canonical role matrix identical to the staged
// backend matrix. Do not cache scalar responses or retry a mutable principal.
import {createTenantScopedEntitiesProxy,hasApprovedAccess,scopeQueryToTenant,SYSTEM_GLOBAL_ENTITIES} from './roleMatrix.js';
import {clientContextKey,tenantContextError} from './clientTenantEpoch.js';
const METHODS=new Set(['get','list','filter','count','aggregate','create','bulkCreate','update','bulkUpdate','delete','updateMany','deleteMany']);
const invalid=()=>new Error('Tenant-scoped record or result could not be confirmed.');
const rowTenant=r=>{
 const a=r?.tenant_id,b=r?.data?.tenant_id;
 return a&&b&&a!==b?null:a||b||null;
};
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const queryFor=(query,tenant)=>{
 if(!object(query))throw invalid();
 if(Object.hasOwn(query,'tenant_id')&&query.tenant_id!==tenant)throw invalid();
 return scopeQueryToTenant(query,tenant);
};
const optionsFor=options=>{
 if(options==null)return options;
 if(!object(options))return options;
 if(Array.isArray(options.fields))return {...options,fields:[...new Set([...options.fields,'tenant_id'])]};
 return options;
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
     const orig=dao[method];
     if(typeof orig!=='function')return orig;
     if(!METHODS.has(method))return orig.bind(dao);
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
      if(own&&method==='get'){
       const result=await call('get',...args);
       if(!result||result.id!==args[0]||rowTenant(result)!==tenant)throw invalid();
       return result;
      }
      if(own&&(method==='list'||method==='filter')){
       const query=queryFor(method==='list'?{}:args[0]??{},tenant);
       const opts=optionsFor(method==='list'?args[0]:args[1]);
       // The documented SDK supports filter with list and distinct options.
       const result=await call('filter',query,...(opts===undefined?[]:[opts]));
       if(opts?.distinct){
        if(!Array.isArray(result?.items))throw invalid();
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
       for(const row of rows){
        const before=await call('get',row.id);
        if(!before||before.id!==row.id||rowTenant(before)!==tenant)throw invalid();
       }
       return call(method,...args);
      }
      if(own&&(method==='updateMany'||method==='deleteMany')){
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
