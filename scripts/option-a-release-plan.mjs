import { readFile,readdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { BUSINESS_OWNED_ENTITIES, SHARED_WITH_COPIES_ENTITIES, SHARED_LIBRARY_ENTITIES, PLATFORM_ENTITIES } from '../src/lib/tenantClassification.js';
const read=async p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const files=async p=>(await readdir(new URL('../'+p,import.meta.url))).sort();
const any=(s,re)=>re.test(s);
const OPS=['read','create','update','delete'];
const RESERVED=[null,'','shared','__metadata_owner__'];
// Candidate only. Requires locked custom account scope and complete verified membership migration.
// Add an external AND; never replace existing role checks or accept a raw owner/admin exemption.
// This is a rule shape for isolated testing, not a vendor authorization emulator.
export function proposedBusinessBoundary(schema){
 if(!BUSINESS_OWNED_ENTITIES.includes(schema.name)||!schema.properties?.tenant_id)return null;
 const rls={};
 for(const op of OPS){
  const current=schema.rls?.[op];
  const guard={$and:[{user_condition:{'data.platform_access_scope':'tenant'}},{user_condition:{'data.account_status':'Active'}},{user_condition:{'data.access_approved':true}},{'data.tenant_id':{$nin:RESERVED}},{'data.tenant_id':'{{user.data.tenant_id}}'}]};
  // Preserve explicit false as-is in source plan; vendor write semantics require separate review.
  rls[op]=current===false?false:current===undefined||current===true||Object.keys(current).length===0?guard:{$and:[current,guard]};
 }
 return {entity:schema.name,rls,releaseStatus:'NOT APPLIED',requires:['locked positive tenant scope','immutable tenant field','trusted actor membership','native RLS positive/negative tests','separate privileged service/job identity']};
}
// In-memory fixture only; avoid evaluating arbitrary native expressions and never connect to Base44.
export function syntheticAccessBoundary(principal,row){
 if(!principal||!row||principal.scope!=='tenant'||principal.nativeRole==='admin'||principal.active!==true||principal.approved!==true||
    typeof principal.tenant!=='string'||RESERVED.includes(principal.tenant)||typeof row.tenant_id!=='string'||RESERVED.includes(row.tenant_id))return false;
 return principal.tenant===row.tenant_id;
}
export function candidateJobTarget(job,tenant){
 // No owner fan-out. Authenticated server scheduler binding must be independently established.
 return !!job&&job.origin==='verified-server-job'&&job.active===true&&job.tenant===tenant&&typeof tenant==='string'&&!RESERVED.includes(tenant)&&job.idempotencyVerified===true;
}
function calls(obj,out){
 if(!obj||typeof obj!=='object')return;
 if(obj.call==='invoke_backend_function'&&typeof obj.with?.function_name==='string')out.add(obj.with.function_name);
 for(const v of Object.values(obj))calls(v,out);
}
export async function buildBoundaryInventory(){
 const functions=[];
 for(const name of await files('base44/functions/')){
  let s;try{s=await read('base44/functions/'+name+'/entry.ts');}catch{continue;}
  functions.push({name,serviceRole:any(s,/asServiceRole/),perBusiness:any(s,/perBusiness\(/),scopedClient:any(s,/createScopedClientFromRequest\(/),globalAdminComparison:any(s,/(?:===|!==)\s*['"]admin['"]|['"]admin['"]\s*(?:===|!==)/),fileSigning:any(s,/CreateFileSignedUrl|createSignedUrl|signedUrl/),nativeTest:'NOT RUN',review:'OPEN'});
 }
 const workflows=[];
 for(const file of(await files('base44/workflows/')).filter(f=>f.endsWith('.jsonc'))){
  const w=JSON.parse(await read('base44/workflows/'+file));const targets=new Set();calls(w.definition,targets);
  workflows.push({name:w.name,trigger:w.trigger?.config?.trigger_type||'unknown',...(w.trigger?.config?.hook_type?{hookType:w.trigger.config.hook_type}:{}),functionTargets:[...targets].sort(),tenantJobBinding:'NOT VERIFIED',status:'OPEN'});
 }
 const mcp=JSON.parse(await read('base44/mcp/config.json'));
 const configured=mcp.tools?.entity_overrides||{};
 const entities=[...BUSINESS_OWNED_ENTITIES,...SHARED_WITH_COPIES_ENTITIES,...SHARED_LIBRARY_ENTITIES,...PLATFORM_ENTITIES].sort().map(entity=>{
  const operations=configured[entity]?.operations;
  const mcpRead=Array.isArray(operations)&&operations.includes('read')?'explicit read':
   Array.isArray(operations)&&operations.length===0?'explicit empty operations: runtime not verified':
   configured[entity]?'other configured':'not explicit: verify default';
  return {entity,ownerRawMode:BUSINESS_OWNED_ENTITIES.includes(entity)||PLATFORM_ENTITIES.includes(entity)?'deny raw':SHARED_WITH_COPIES_ENTITIES.includes(entity)?'verified master only':'verified shared publication only',mcpRead,nativeTest:'NOT RUN'};
 });
 return {policy:'POL-2026-12-23-OPT-A',scope:'static source inventory, no native authorization claim',functions,workflows,entities};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)process.stdout.write(JSON.stringify(await buildBoundaryInventory(),null,2)+'\n');
