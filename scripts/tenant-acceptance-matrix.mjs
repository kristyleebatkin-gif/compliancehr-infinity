// Read-only source inventory. This does not evaluate Base44 runtime RLS or access data.
import { readFile, readdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { groupOf, withTenantRls } from './tenant-rls.mjs';

const root=new URL('../base44/entities/',import.meta.url);
const operations=['read','create','update','delete'];
const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj||{},key);
function observe(rule,defined){
  if (!defined) return 'absent/inherited: inspect';
  if (rule===false) return 'false: verify platform semantics';
  if (rule===true || (rule && typeof rule==='object' && !Object.keys(rule).length)) return 'open rule';
  const raw=JSON.stringify(rule)||'';
  return ['explicit rule',raw.includes('data.tenant_id')?'tenant reference':'no tenant reference',
    raw.includes('"role":"admin"')?'admin condition':'no explicit admin condition',
    raw.includes('__service_role_only__')?'service-only sentinel':''].filter(Boolean).join('; ');
}
const cases={
  business:['Approved permitted same-tenant role and exact owned/linked row; independent readback on writes.',
    'Foreign tenant with same role; same tenant wrong person/role; absent tenant; suspended/revoked; attempted re-tag.',
    'Search/filter/count/aggregate, bulk, export, file URL, subscription/cache, backend function and workflow paths.'],
  shared_with_copies:['Approved tenant reads shared master and permitted own copy; owner-only master mutation.',
    'Other business copy, non-owner master edit/delete, forged shared or foreign tenant tag.',
    'Template copy lineage, search/export/files, direct and bulk APIs and server copy workflow.'],
  shared_library:['Approved permitted shared read; platform owner authoring with audit.',
    'Anonymous where not intended, non-owner write/delete/overwrite, user-custom field privilege elevation.',
    'Search/export/cache/files, version history and backend authoring.'],
  platform:['Authorised self or platform owner with verified membership/explicit administrative context.',
    'Non-owner enumeration, unauthorized role/tenant/profile field edit and cross-tenant account switching.',
    'Platform-owned authentication, identity field locks, invitations, service-role access, revocation/cache.'],
  unclassified:['Define owner and legitimate use before any positive test.','Deny pending classification.','Review all direct and indirect paths.']
};
export async function buildTenantMatrix(){
  const files=(await readdir(root)).filter(f=>f.endsWith('.jsonc')).sort();
  return Promise.all(files.map(async filename=>{
    const schema=JSON.parse(await readFile(new URL(filename,root),'utf8'));
    const group=groupOf(schema.name)||'unclassified';
    const ruleScan=Object.fromEntries(operations.map(op=>[op+'_source',observe(schema.rls?.[op],own(schema.rls,op))]));
    const [allowed_case,denied_case,indirect_case]=cases[group]||cases.unclassified;
    return {entity:schema.name,group,source:'base44/entities/'+filename,tenant_field:schema.properties?.tenant_id?'present':'absent',
      tenant_required:schema.required?.includes('tenant_id')?'yes':'no',...ruleScan,
      field_rls_count:Object.values(schema.properties||{}).filter(p=>p.rls).length,
      canonical_rule_match:JSON.stringify(withTenantRls(schema).rls)===JSON.stringify(schema.rls)?'yes (source only)':'review',
      owner_option_a_source:group==='shared_with_copies'?'verified platform master only; deny tenant copy':group==='shared_library'?'verified platform-published shared items only':schema.name==='Tenant'?'derived tenant metadata only; deny raw row':'deny raw content and row; approved derived metadata only where applicable',
      owner_option_a_channels:'UI; REST; GraphQL; MCP; export/download/PDF/email; admin/database; cache/analytics/search/bulk',
      owner_option_a_runtime:'NOT RUN — native enforcement and role separation unverified',
      allowed_case,denied_case,indirect_case,live_status:'NOT RUN',live_evidence:'',reviewer:'',tested_version:'',release_decision:'OPEN'};
  }));
}
export function matrixCsv(rows){
  if (!rows.length) throw new Error('Missing entity inventory');
  const escape=value=>'"'+String(value??'').replaceAll('"','""')+'"';
  const keys=Object.keys(rows[0]);
  return [keys.map(escape).join(','),...rows.map(row=>keys.map(key=>escape(row[key])).join(','))].join('\n')+'\n';
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  process.stdout.write(matrixCsv(await buildTenantMatrix()));
}
