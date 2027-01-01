import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createClientTenantEpoch} from '../src/lib/clientTenantEpoch.js';
import {approvedClientScope} from '../src/lib/clientScopedEntities.js';
import {createScopedBrandingCache,checkedBrandingPage,supportedBrandingLogo} from '../src/lib/brandingScope.js';
import {checkedSafetyGuidance} from '../src/lib/safetyGuidanceObservation.js';
import {checkedTrainingTemplates,localDraftPayload,canEditLocalTrainingDraft,matchesTrainingTemplate,TEMPLATE_AUTHOR_ROLES,TEMPLATE_READ_ROLES} from '../src/lib/trainingTemplateContract.js';
import {TRAINING_PACKAGE_PREFIX,readTrainingPackage,trainingTemplateSummary,trainingPackageText} from '../src/lib/trainingPackage.js';

const actor=(id,tenant,role='admin')=>({id,tenant_id:tenant,role,email:id+'@example.test',access_approved:true,account_status:'Active'});
const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('same-scope branding cache isolates account and A-B-A epoch; missing/stale scope cannot populate cache',()=>{
 const epoch=createClientTenantEpoch();epoch.set(actor('a','business-a'));
 const a=approvedClientScope(epoch.snapshot()),cache=createScopedBrandingCache(epoch.snapshot);
 cache.set(a,{companyName:'Synthetic A'});assert.equal(cache.get(a).companyName,'Synthetic A');
 epoch.set(actor('b','business-b'));const b=approvedClientScope(epoch.snapshot());
 assert.equal(cache.get(a),null);assert.equal(cache.get(b),null);assert.throws(()=>cache.set(a,{companyName:'A'}));assert.throws(()=>cache.set(undefined,{}));
 cache.set(b,{companyName:'Synthetic B'});epoch.set(actor('a','business-a'));
 const a2=approvedClientScope(epoch.snapshot());assert.equal(cache.get(a2),null);assert.throws(()=>cache.set(a,{}));assert.equal(cache.get(b),null);
});
test('same business actor/role change blocks cached branding; snapshots detached from caller mutation',()=>{
 const epoch=createClientTenantEpoch();epoch.set(actor('a','business-a'));
 const scope=approvedClientScope(epoch.snapshot()),cache=createScopedBrandingCache(epoch.snapshot),input={companyName:'Synthetic A'};
 cache.set(scope,input);input.companyName='Changed';assert.equal(cache.get(scope).companyName,'Synthetic A');
 epoch.set(actor('a','business-a','Support Worker'));assert.equal(cache.get(approvedClientScope(epoch.snapshot())),null);
});
test('brand singleton reads reject partial/malformed/ambiguous/foreign pages',()=>{
 const scope={tenant:'a'},row={id:'provider',tenant_id:'a',document_branding_active:true},ok={items:[row],has_more:false};
 assert.equal(checkedBrandingPage(ok,scope,r=>r.document_branding_active),row);
 assert.equal(checkedBrandingPage({items:[],has_more:false},scope),null);
 for(const bad of [[],{items:[row]}, {...ok,has_more:true},{...ok,next_cursor:'later'},{...ok,items:[row,row]},{...ok,items:[{...row,tenant_id:'b'}]}])assert.throws(()=>checkedBrandingPage(bad,scope));
 assert.throws(()=>checkedBrandingPage(ok,scope,()=>false));
});
test('logo URL shape restricts external and other-app URLs without claiming ownership',()=>{
 const good='https://media.base44.com/images/public/6ac9f91f0d82b1f80ec6a25f/logo.png';
 assert.equal(supportedBrandingLogo(good),true);
 assert.equal(supportedBrandingLogo('https://base44.app/api/apps/6ac9f91f0d82b1f80ec6a25f/files/logo.png'),true);
 for(const x of ['https://example.test/logo.png',good.replace('https:','http:'),good.replace('6ac9f91f0d82b1f80ec6a25f','other-app'),good.replace('media.base44.com','media.base44.com.evil.test'),good.replace('//','//user@'),'data:image/png;base64,x'])assert.equal(supportedBrandingLogo(x),false);
});
test('safety guidance exact keys, own module and untagged records only; conflicting or incomplete rows not accepted',()=>{
 const r={id:'x',module:'risks',guidance_key:'key',text:'Synthetic reference'};
 assert.deepEqual(checkedSafetyGuidance([r],'risks'),[{id:'x',guidance_key:'key',text:'Synthetic reference'}]);
 assert.deepEqual(checkedSafetyGuidance([],'incidents'),[]);
 for(const bad of [[r,{...r,id:'y'}],[r,r],[{...r,tenant_id:'a'}],[{...r,data:{tenant_id:'a'}}],[{...r,module:'incidents'}],[{...r,text:''}],[{...r,guidance_key:' bad'}]])assert.throws(()=>checkedSafetyGuidance(bad,'risks'));
});
test('shared template records only exact own/shared identity, valid display fields and unique IDs',()=>{
 const row={id:'x',tenant_id:'a',name:'Synthetic',role:'Support Worker',description:'Description',module_titles:'Title'};
 assert.equal(checkedTrainingTemplates([row,{...row,id:'s',tenant_id:'shared'}],'a').length,2);
 for(const bad of [[row,row],[{...row,tenant_id:'b'}],[{...row,tenant_id:undefined}],[{...row,role:'Unknown'}],[{...row,description:{}}]])assert.throws(()=>checkedTrainingTemplates(bad,'a'));
 assert.deepEqual(TEMPLATE_AUTHOR_ROLES,['admin','Provider Administrator','Compliance Manager','Administration']);
 assert.ok(TEMPLATE_READ_ROLES.includes('Support Worker'));assert.ok(!TEMPLATE_AUTHOR_ROLES.includes('Support Worker'));
});
test('draft payload resets copied review and authorship; only own existing draft editable',()=>{
 const payload=localDraftPayload({name:' Local ',role:'Support Worker',summary:'Synthetic',revision:'1',sections:{purpose:'Example',unknown:'not copied'},status:'Reviewed for use',reviewer:'old',reviewDate:'date',authorId:'old'},'current-actor');
 const data=readTrainingPackage(payload.description);
 assert.equal(data.status,'Draft');assert.equal(data.authorId,'current-actor');assert.equal(data.reviewer,'');assert.equal(data.reviewDate,'');assert.equal(data.reviewedDate,'');assert.equal(data.sections.unknown,undefined);
 const row={...payload,id:'x',tenant_id:'a'};
 assert.equal(canEditLocalTrainingDraft(row,'a'),true);assert.equal(canEditLocalTrainingDraft({...row,tenant_id:'shared'},'a'),false);
 const reviewed={...row,description:TRAINING_PACKAGE_PREFIX+JSON.stringify({...data,status:'Reviewed for use'})};
 assert.equal(canEditLocalTrainingDraft(reviewed,'a'),false);assert.match(trainingPackageText(reviewed),/review not independently verified/);
 assert.equal(matchesTrainingTemplate(row,payload,'a','x'),true);assert.equal(matchesTrainingTemplate({...row,description:'different'},payload,'a','x'),false);
});
test('malformed training package content never becomes an editable approved package',()=>{
 const bad=TRAINING_PACKAGE_PREFIX+JSON.stringify({version:1,sections:null});
 assert.equal(readTrainingPackage(bad),null);
 assert.match(trainingTemplateSummary({description:bad}),/could not be confirmed/);
 assert.equal(readTrainingPackage(TRAINING_PACKAGE_PREFIX+JSON.stringify({version:1,sections:{purpose:{bad:true}}})),null);
});
test('source contracts: checked template paging, local-only readback and no task/approval/AI invocation',()=>{
 const view=source('src/components/training/TrainingTemplates.jsx'),editor=source('src/components/training/TrainingPackageEditor.jsx');
 assert.match(view,/fetchAllRecords\(base44.entities.TrainingTemplate/);assert.match(view,/key=\{scope.key\}/);
 assert.match(view,/TEMPLATE_AUTHOR_ROLES/);assert.match(view,/matchesTrainingTemplate\(actual,fields,scope.tenant,id\)/);assert.match(view,/setHeld\(true\)/);
 assert.doesNotMatch(view,/TodoTask\.create|StaffProfile\.filter|TrainingCompletion\.filter|aiCourseAuthor/);
 assert.match(editor,/Copy to local draft/);assert.match(editor,/canEditLocalTrainingDraft/);assert.doesNotMatch(editor,/<option>Reviewed for use/);
});
test('source contracts: global safety guidance read-only, scope-bound pages and no automatic risk override or fixed rating',()=>{
 const hook=source('src/components/safety/useSafetyGuidance.js'),edit=source('src/components/safety/EditableSafetyText.jsx'),entry=source('src/components/risks/CommonRiskEntry.jsx'),library=source('src/components/risks/CommonRiskLibrary.jsx');
 assert.match(hook,/scope\?\.key/);assert.match(hook,/fetchAllRecords/);assert.match(hook,/checkedSafetyGuidance/);assert.doesNotMatch(edit,/SafetyGuidance\.(create|update|delete)/);
 assert.match(edit,/review not verified/);assert.match(entry,/query.ready && query.current\(\)/);assert.match(entry,/Choose initial rating/);
 assert.match(library,/rating: risk.rating/);assert.match(library,/Risk.get\(rec.id\)/);assert.match(library,/setWriteHeld\(true\)/);assert.doesNotMatch(library,/rating: 'Medium'/);
});
test('source contracts: no persistent logo cache, own projections and explicit saved scope',()=>{
 const b=source('src/lib/companyBranding.js'),d=source('src/components/safe/BusinessDetailsCard.jsx'),i=source('src/components/safe/BusinessIdentityCard.jsx'),s=source('src/components/safe/SoftwareAndSafeBanner.jsx');
 assert.doesNotMatch(b,/localStorage\.(getItem|setItem)/);assert.match(b,/logoUrlToDataUrl\(logoUrl,scope\)/);assert.match(b,/await observedActor\(scope\)/);
 assert.match(b,/response.data.tenant_id!==scope.tenant/);assert.match(b,/saved.providerId!==response.data.provider_id/);
 assert.doesNotMatch(d,/11769681650|0402 165 668|kristyleebatkin|_password|_username|tax_file_number|contact_signature/);
 assert.match(d,/fields:\['id','tenant_id','updated_date',...EDIT_FIELDS\]/);assert.match(d,/Object.entries\(changes\).some/);
 assert.match(i,/saveCompanyBranding\(\{ providerId, companyName, slogan, logoUrl \},scope\)/);assert.match(s,/\},scope\)/);
 assert.match(i,/scopeKey===scope.key/);assert.match(s,/scopeKey===scope.key/);
});
test('display-only default logo stays separate from saved business logo and no implicit provider selection',()=>{
 const b=source('src/lib/companyBranding.js'),i=source('src/components/safe/BusinessIdentityCard.jsx'),s=source('src/components/safe/SoftwareAndSafeBanner.jsx');
 assert.match(b,/const logoUrl=recordedLogoUrl\|\|DEFAULTS.logoUrl/);
 assert.match(b,/An exact active provider branding record is required/);
 assert.match(b,/existing.providerId!==providerId/);
 assert.match(b,/saved.recordedLogoUrl!==payload.logo_url/);
 assert.match(i,/setLogoUrl\(branding.recordedLogoUrl/);assert.match(s,/b\?\.recordedLogoUrl/);
});
