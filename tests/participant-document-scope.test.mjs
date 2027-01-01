import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {participantDocumentContext,readParticipantDocumentPage,readParticipantDocumentForOpen} from '../src/lib/participantDocumentScope.js';
import {buildControlledRecordFromDoc,escapeDocumentHtml,spreadsheetDocumentText} from '../src/lib/controlledDocumentEvidence.js';
const manager={id:'manager-1',tenant_id:'tenant-1',role:'Provider Administrator',email:'manager@example.test',account_status:'Active',access_approved:true};
const profile={id:'participant-1',tenant_id:'tenant-1',email:'person@example.test',full_name:'Synthetic Person'};
const page=(items,more=false,next=null)=>({items,has_more:more,next_cursor:next});
const families={ParticipantDocument:{participant_id:profile.id,document_type:'Plan'},FormsLibraryDocument:{library:'participant-'+profile.id,document_type:'Plan'},ParticipantFormEntry:{participant_id:profile.id,form_type:'Plan'},FormSubmission:{participant_id:profile.id,form_title:'Plan'},IntakeDocument:{profile_id:profile.id,document_type:'Plan'}};
function fixture(entity='ParticipantDocument',opts={}){
 const user=opts.user||manager,ctx=participantDocumentContext(user,profile,entity,'Plan');
 const row={id:'document-1',tenant_id:profile.tenant_id,...families[entity],...(entity==='IntakeDocument'?{intake_case_id:'case-1'}:{}),...opts.row};
 const calls=[];
 const client={auth:{me:async()=>opts.auth?opts.auth():user},entities:{
  ParticipantProfile:{filter:async(q,o)=>{calls.push(['profile',q,o]);return opts.profilePage||page([{...profile,...opts.profile}]);}},
  IntakeCase:{filter:async(q,o)=>{calls.push(['case',q,o]);return opts.casePage||page([{id:'case-1',tenant_id:profile.tenant_id,intake_type:'Participant',related_profile_id:profile.id}]);}},
  [entity]:{filter:async(q,o)=>{calls.push(['document',q,o]);return opts.documentPage||page([row]);}}
 }};
 const args={client,context:ctx,currentContext:opts.currentContext||(()=>ctx)};
 return {args,row,calls,ctx};
}
for(const entity of Object.keys(families))test('exact stable scope for '+entity,async()=>{
 const {args,row,calls}=fixture(entity);
 const result=await readParticipantDocumentPage(args);
 assert.deepEqual(result,{items:[row],next:null});
 assert.deepEqual(calls.find(c=>c[0]==='document')[1],{tenant_id:profile.tenant_id,...families[entity]});
 assert.equal(calls.filter(c=>c[0]==='profile').length,2);
 assert.deepEqual(await readParticipantDocumentForOpen({...args,id:row.id}),row);
 assert.deepEqual(calls.filter(c=>c[0]==='document').at(-1)[1],{tenant_id:profile.tenant_id,...families[entity],id:row.id});
});
test('invalid actor, tenant, entity and name-only legacy goals withheld',()=>{
 assert.equal(participantDocumentContext({...manager,access_approved:false},profile,'ParticipantDocument'),null);
 assert.equal(participantDocumentContext(manager,{...profile,tenant_id:'other'},'ParticipantDocument'),null);
 assert.equal(participantDocumentContext(manager,profile,'GoalProgressNote'),null);
 assert.equal(participantDocumentContext(manager,{full_name:profile.full_name},'ParticipantDocument'),null);
});
for(const row of [{tenant_id:'other'},{participant_id:'other'},{document_type:'Other'},{id:''}])test('reject returned row mismatch '+JSON.stringify(row),async()=>{
 await assert.rejects(readParticipantDocumentPage(fixture('ParticipantDocument',{row}).args));
});
test('reject wrong participant library even when tenant is correct',async()=>assert.rejects(readParticipantDocumentPage(fixture('FormsLibraryDocument',{row:{library:'participant-other'}}).args)));
test('reject malformed or duplicate page',async()=>{
 for(const documentPage of [{items:[]},page([{id:'doc'},{id:'doc'}]),page([],true,'next')])await assert.rejects(readParticipantDocumentPage(fixture('ParticipantDocument',{documentPage}).args));
});
test('reject repeated cursor and duplicate prior row',async()=>{
 const base=fixture();
 await assert.rejects(readParticipantDocumentPage({...base.args,cursor:'next',usedCursors:['next']}));
 await assert.rejects(readParticipantDocumentPage({...base.args,cursor:'next',previousIds:[base.row.id]}));
 await assert.rejects(readParticipantDocumentPage({...base.args,cursor:'next',usedCursors:Array.from({length:10},(_,i)=>String(i))}));
});
test('bounded cursor permits exact second page',async()=>{
 const base=fixture('ParticipantDocument',{documentPage:page([{id:'next-row',tenant_id:profile.tenant_id,...families.ParticipantDocument}],true,'third')});
 const result=await readParticipantDocumentPage({...base.args,cursor:'second',previousIds:['first-row']});
 assert.equal(result.next,'third');assert.equal(base.calls.find(c=>c[0]==='document')[2].cursor,'second');
});
test('reject missing, unrelated or wrong-tenant intake case',async()=>{
 for(const casePage of [page([]),page([{id:'case-1',tenant_id:'other',intake_type:'Participant',related_profile_id:profile.id}]),page([{id:'case-1',tenant_id:profile.tenant_id,intake_type:'Employee',related_profile_id:profile.id}]),page([{id:'case-1',tenant_id:profile.tenant_id,intake_type:'Participant',related_profile_id:'other'}])])await assert.rejects(readParticipantDocumentPage(fixture('IntakeDocument',{casePage}).args));
});
test('reject changed or missing profile and actor before display',async()=>{
 await assert.rejects(readParticipantDocumentPage(fixture('ParticipantDocument',{profilePage:page([])}).args));
 let n=0;
 await assert.rejects(readParticipantDocumentPage(fixture('ParticipantDocument',{auth:()=>++n<3?manager:{...manager,tenant_id:'other'}}).args));
 await assert.rejects(readParticipantDocumentPage(fixture('ParticipantDocument',{currentContext:()=>null}).args));
});
test('worker must have approved profile assignment and row grant',async()=>{
 const user={...manager,id:'worker-1',role:'Support Worker'};
 const good={user,profile:{admin_approved:true,support_team:[user.id]},row:{team_worker_ids:[user.id]}};
 assert.equal((await readParticipantDocumentPage(fixture('ParticipantDocument',good).args)).items.length,1);
 await assert.rejects(readParticipantDocumentPage(fixture('ParticipantDocument',{...good,row:{}}).args));
 await assert.rejects(readParticipantDocumentPage(fixture('ParticipantDocument',{...good,profile:{admin_approved:false,support_team:[user.id]}}).args));
});
test('participant self requires stable personal link and exact email',async()=>{
 const user={...manager,role:'Participant',email:profile.email,personal_participant_profile_id:profile.id};
 assert.equal((await readParticipantDocumentPage(fixture('ParticipantFormEntry',{user}).args)).items.length,1);
 await assert.rejects(readParticipantDocumentPage(fixture('ParticipantFormEntry',{user:{...user,personal_participant_profile_id:'other'}}).args));
 await assert.rejects(readParticipantDocumentPage(fixture('ParticipantFormEntry',{user:{...user,email:'other@example.test'}}).args));
});
test('open rejects mismatched record identifier or duplicate response',async()=>{
 const f=fixture();
 await assert.rejects(readParticipantDocumentForOpen({...f.args,id:'other'}));
 await assert.rejects(readParticipantDocumentForOpen({...f.args,id:'bad/slash'}));
});
test('empty evidence never invents approval, date, status, owner, record number, references or filing',()=>{
 const doc=buildControlledRecordFromDoc({id:'synthetic',title:'Record'});
 for(const k of ['documentNumber','versionNumber','status','owner','approvedBy','approvalDate','reviewOutcome','createdDate','modifiedDate','lastReviewDate','nextReviewDate','approvalNotes','reviewNotes','reviewFrequency','purpose','scope'])assert.equal(doc[k],'Not recorded',k);
 assert.equal(doc.recordId,'synthetic');
 assert.deepEqual(doc.evidenceItems,[]);assert.deepEqual(doc.relatedDocuments,[]);assert.deepEqual(doc.actionsItems,[]);
});
test('stored evidence and dates are distinct; missing approval cannot use owner, uploaded date or review outcome',()=>{
 const doc=buildControlledRecordFromDoc({id:'doc',owner:'Owner',uploaded_date:'2026-01-01',review_outcome:'Approved',expiry_date:'2027-01-01',evidenceItems:['Recorded item']});
 assert.equal(doc.owner,'Owner');assert.equal(doc.createdDate,'2026-01-01');assert.equal(doc.reviewOutcome,'Approved');assert.equal(doc.status,'Not recorded');assert.equal(doc.approvedBy,'Not recorded');assert.equal(doc.approvalDate,'Not recorded');assert.equal(doc.nextReviewDate,'Not recorded');assert.equal(doc.expiryDate,'2027-01-01');
 assert.deepEqual(doc.evidenceItems,['Recorded item']);
});
test('explicit metadata and false/zero values preserved across normalization',()=>{
 const doc=buildControlledRecordFromDoc({documentNumber:'DOC-1',versionNumber:'v2',status:'Submitted',approved_by:'Person',approval_date:'2026-02-01',mainFields:[{key:'f',label:'False',value:false},{key:'z',label:'Zero',value:0},{key:'n',label:'Missing'}]});
 assert.equal(doc.documentNumber,'DOC-1');assert.equal(doc.versionNumber,'v2');assert.equal(doc.status,'Submitted');assert.equal(doc.approvedBy,'Person');assert.equal(doc.approvalDate,'2026-02-01');assert.deepEqual(doc.mainFields.map(f=>f.value),['false','0','Not recorded']);
 assert.deepEqual(buildControlledRecordFromDoc(doc).mainFields,doc.mainFields);
});
test('HTML and spreadsheet text escaped without executing record markup',()=>{
 assert.equal(escapeDocumentHtml('<img src="x">&\''),'&lt;img src=&quot;x&quot;&gt;&amp;&#39;');
 assert.equal(spreadsheetDocumentText(' =1+1'),"' =1+1");
 assert.equal(spreadsheetDocumentText('\ttext'),"'\ttext");
 assert.equal(spreadsheetDocumentText('record'),'record');
});
test('active document register requests structured-only exact recheck; viewer labels unavailable evidence truthfully',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const reg=read('src/components/documents/ParticipantDocumentRegister.jsx'),source=read('src/components/documents/ParticipantRecordSource.jsx'),viewer=read('src/components/documents/UniversalDocumentViewerModal.jsx'),open=read('src/lib/openDocument.js');
 assert.doesNotMatch(reg,/entity="GoalProgressNote"|participant_name:/);
 assert.match(source,/structuredOnly:true/);assert.match(source,/readParticipantDocumentForOpen/);assert.match(source,/token===generation.current/);
 assert.doesNotMatch(open,/CreateFileSignedUrl|resolveDocumentUrl/);assert.match(open,/requiresScopeCheck: structuredOnly/);assert.match(open,/await verifyScope\(\)/);
 assert.doesNotMatch(viewer,/Verified on file|Filed in Document Vault/);assert.match(viewer,/sameActor/);assert.match(viewer,/Original uploaded file opening is withheld/);
});

test('viewer action fresh auth and record recheck fail after same-session grant revocation',async()=>{
 const {verifyViewerAction}=await import('../src/lib/participantDocumentScope.js');
 const actor={id:manager.id,tenantId:manager.tenant_id,role:manager.role};
 const client={auth:{me:async()=>manager}};
 let checked=0;let revoked=false;
 const expected={actor,email:manager.email,originalFileWithheld:true,requiresScopeCheck:true,verifyScope:async()=>{checked++;if(revoked)throw Error('revoked');}};
 await verifyViewerAction(client,expected,()=>true);assert.equal(checked,1);
 revoked=true;await assert.rejects(verifyViewerAction(client,expected,()=>true));
 await assert.rejects(verifyViewerAction(client,{...expected,verifyScope:undefined},()=>true));
});
test('viewer action refuses stale generation and changed actor during record recheck',async()=>{
 const {verifyViewerAction}=await import('../src/lib/participantDocumentScope.js');
 const actor={id:manager.id,tenantId:manager.tenant_id,role:manager.role};
 let current=true;let user=manager;
 const client={auth:{me:async()=>user}};
 const expected={actor,email:manager.email,originalFileWithheld:true,requiresScopeCheck:true,verifyScope:async()=>{current=false;}};
 await assert.rejects(verifyViewerAction(client,expected,()=>current));
 current=true;expected.verifyScope=async()=>{user={...manager,email:'changed@example.test'};};
 await assert.rejects(verifyViewerAction(client,expected,()=>current));
});
test('custom main fields keep independent body, expiry, notes and actual record ID',()=>{
 const doc=buildControlledRecordFromDoc({id:'actual-id',expiry_date:'2027-01-01',fullBodyText:'Saved body',review_notes:'Review notes',approval_notes:'Approval notes',relatedDocuments:['Related'],mainFields:[{key:'custom',label:'Custom',value:false}]});
 assert.equal(doc.fullBodyText,'Saved body');assert.equal(doc.expiryDate,'2027-01-01');assert.equal(doc.recordId,'actual-id');assert.equal(doc.documentNumber,'Not recorded');
 const source=readFileSync(new URL('../src/lib/enterpriseGovernanceStandard.js',import.meta.url),'utf8');
 for(const format of ['Pdf','Word','Excel','Csv']){
  const start=source.indexOf('export function exportControlledRecordAs'+format);
  const end=source.indexOf('export function ',start+16);
  const section=source.slice(start,end<0?undefined:end);
  assert.match(section,/record\.fullBodyText/,format);assert.match(section,/record\.expiryDate/,format);
  assert.match(section,/record\.reviewNotes/,format);assert.match(section,/record\.approvalNotes/,format);
 }
 assert.match(source,/if \(log && validId\(record.recordId\)\)/);assert.match(source,/record_id: record.recordId/);
});
test('viewer action guards every download and print and closes on source unmount',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const viewer=read('src/components/documents/UniversalDocumentViewerModal.jsx'),source=read('src/components/documents/ParticipantRecordSource.jsx'),open=read('src/lib/openDocument.js');
 assert.match(viewer,/await verifyViewerAction/);assert.match(viewer,/checkedAction\(\(\)=>window.print\(\)\)/);
 assert.equal((viewer.match(/checkedAction\(record=>exportDocumentRecord/g)||[]).length,4);
 assert.match(viewer,/chr:close-scoped-document/);assert.match(source,/chr:close-scoped-document/);
 assert.match(open,/actor, email, verifyScope, viewScope/);
});
