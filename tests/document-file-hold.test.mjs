import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {hasStoredFileReference,participantVaultIdentity} from '../src/lib/documentFileHold.js';
import {studioVaultScope,readStudioVaultItems,readStudioVaultDocument} from '../src/components/today/studio/studioVaultRead.js';
import {verifyViewerAction} from '../src/lib/participantDocumentScope.js';
globalThis.DOMParser=new JSDOM('').window.DOMParser;
const user={id:'actor-1',tenant_id:'tenant-a',role:'Participant',email:'person@example.test',account_status:'Active',access_approved:true,personal_participant_profile_id:'profile-a'};
const profile={id:'profile-a',tenant_id:'tenant-a'};
const page=(items,has_more=false)=>({items,has_more,next_cursor:has_more?'next':null});
test('file-bearing record labelled without treating URL syntax as authority',()=>{
 for(const field of ['file_uri','signed_form_uri','supporting_evidence_uri','evidence_uri','submitted_document_url','checklist_file_uri','report_file_uri','fileUri','file_url','signed_form_url','official_url','source_document_url']){
  assert.equal(hasStoredFileReference({[field]:'https://example.test/file'}),true);
  assert.equal(hasStoredFileReference({[field]:'private://synthetic'}),true);
 }
 assert.equal(hasStoredFileReference({title:'Record',file_uri:''}),false);
 assert.equal(hasStoredFileReference(null),false);
});
test('self vault stable link only, no email/name fallback',()=>{
 assert.deepEqual(participantVaultIdentity(user),profile);
 assert.deepEqual(participantVaultIdentity(user,profile),profile);
 assert.equal(participantVaultIdentity({...user,personal_participant_profile_id:null}),null);
 assert.equal(participantVaultIdentity({...user,data:{personal_participant_profile_id:'other'}}),null);
 assert.equal(participantVaultIdentity(user,{id:'other',tenant_id:profile.tenant_id}),null);
 assert.equal(participantVaultIdentity(user,{id:profile.id,tenant_id:'other'}),null);
 assert.equal(participantVaultIdentity({...user,access_approved:false},profile),null);
});
test('management path passes only exact tenant/id for downstream checked register',()=>{
 const manager={...user,role:'Provider Administrator'};
 assert.deepEqual(participantVaultIdentity(manager,profile),profile);
 assert.equal(participantVaultIdentity(manager,{...profile,tenant_id:'other'}),null);
 assert.equal(participantVaultIdentity(manager,{full_name:'Same name'}),null);
 assert.equal(participantVaultIdentity(manager),null);
});
test('generic binary hold does not require fake scoped callback; scoped record still requires callback',async()=>{
 const actor={id:user.id,tenantId:user.tenant_id,role:user.role};
 const client={auth:{me:async()=>user}};
 const generic={actor,email:user.email,originalFileWithheld:true,requiresScopeCheck:false};
 await verifyViewerAction(client,generic,()=>true);
 await assert.rejects(verifyViewerAction(client,{...generic,requiresScopeCheck:true},()=>true));
 let n=0;
 await verifyViewerAction(client,{...generic,requiresScopeCheck:true,verifyScope:async()=>{n++;}},()=>true);
 assert.equal(n,1);
});
function fixture({kind='document',patch={},customPage,auth,currentScope}={}){
 const scope=studioVaultScope(user),calls=[];
 const row={id:'record-1',tenant_id:user.tenant_id,created_by_id:user.id,kind,archived:false,title:'Recorded title',updated_date:'2026-12-31',retention_until:'2027-01-01',file_uri:'private://synthetic',payload:JSON.stringify({html:'<p onclick="x()">Stored <strong>body</strong></p><img src="https://example.test/pixel"><script>bad()</script>',savedAt:'2026-12-31'}),...patch};
 const client={auth:{me:async()=>auth?auth():user},entities:{StudioItem:{filter:async(q,o)=>{calls.push([q,o]);return customPage||page([row]);}}}};
 return {args:{client,scope,currentScope:currentScope||(()=>scope),kind},row,calls};
}
test('studio written metadata checked by tenant, creator, kind, archived; HTML sanitised',async()=>{
 const f=fixture(),[doc]=await readStudioVaultItems(f.args);
 assert.deepEqual(f.calls[0][0],{tenant_id:user.tenant_id,created_by_id:user.id,kind:'document',archived:false});
 assert.equal(doc.html,'<p>Stored <strong>body</strong></p>');
 assert.equal(doc.title,'Recorded title');assert.equal(doc.retentionUntil,'2027-01-01');
 assert.equal(doc.fileUri,undefined);assert.equal(doc.file_uri,undefined);
});
test('filed design retains only metadata even if file/payload malformed',async()=>{
 const f=fixture({kind:'filed_design',patch:{payload:'not JSON'}});
 const [row]=await readStudioVaultItems(f.args);
 assert.equal(row.kind,'filed_design');assert.equal(row.title,'Recorded title');assert.equal(row.html,undefined);assert.equal(row.file_uri,undefined);assert.equal(row.payload,undefined);
});
for(const patch of [{tenant_id:'other'},{created_by_id:'other'},{kind:'meeting'},{archived:true},{id:''},{payload:'bad JSON'}])test('studio rejects mismatched or malformed row '+JSON.stringify(patch),async()=>{
 await assert.rejects(readStudioVaultItems(fixture({patch}).args));
});
test('studio rejects incomplete or duplicate page and stale identity',async()=>{
 const f=fixture();await assert.rejects(readStudioVaultItems(fixture({customPage:page([f.row],true)}).args));
 await assert.rejects(readStudioVaultItems(fixture({customPage:page([f.row,f.row])}).args));
 await assert.rejects(readStudioVaultItems(fixture({currentScope:()=>null}).args));
 let calls=0;await assert.rejects(readStudioVaultItems(fixture({auth:()=>++calls===1?user:{...user,account_status:'Suspended'}}).args));
});
test('studio open requires exact document id and fresh actor',async()=>{
 const f=fixture(),result=await readStudioVaultDocument({...f.args,id:f.row.id});
 assert.equal(result.id,f.row.id);assert.equal(f.calls[0][0].id,result.id);
 await assert.rejects(readStudioVaultDocument({...f.args,id:'other'}));
 await assert.rejects(readStudioVaultDocument({...f.args,id:'bad/slash'}));
});
test('active shared viewer cannot sign, fetch or embed original references; checkpoint legacy read scope distinguished',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const helper=read('src/lib/openDocument.js'),viewer=read('src/components/documents/UniversalDocumentViewerModal.jsx');
 assert.doesNotMatch(helper,/CreateFileSignedUrl|resolveDocumentUrl|safeUrl/);
 assert.doesNotMatch(viewer,/iframe|resolvedUrl|ExternalLink|<img/);
 assert.match(viewer,/detail.requiresScopeCheck/);assert.match(viewer,/Original uploaded file opening is withheld/);
});
test('participant vault/tree does not query by email or stored props nor invoke binary effects or raw writes',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const vault=read('src/components/documents/ParticipantVault.jsx'),pageCode=read('src/pages/Documents.jsx');
 assert.match(vault,/ParticipantRecordSource/);assert.match(vault,/participantVaultIdentity/);
 assert.doesNotMatch(vault,/resolveDocumentUrl|ParticipantDocumentDialog|\.delete\(|\.update\(|\.create\(|DocumentAcknowledgements/);
 assert.doesNotMatch(pageCode,/ParticipantProfile.filter\(\{ email: meUser.email|ParticipantDocument.filter\(\{ participant_user_id: meUser.id/);
});
test('profile photo and filed design holds contain no signer, upload or live original preview',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const photo=read('src/components/profile/ProfilePhotoControl.jsx'),studio=read('src/components/documents/StudioSavesPanel.jsx');
 assert.doesNotMatch(photo,/UploadPrivateFile|CreateFileSignedUrl|\.update\(|<input|<Image/);assert.match(photo,/pending verified file authorization/);
 assert.doesNotMatch(studio,/resolveDocumentUrl|previewUrl|href=|<img|CreateFileSignedUrl/);
 assert.match(studio,/readStudioVaultDocument/);assert.match(studio,/JSON.stringify\(fresh\)!==JSON.stringify\(doc\)/);
 assert.match(studio,/Original design images are temporarily unavailable/);
});

test('participant route cannot mount staff/business branch or request another linked profile',async()=>{
 const {participantVaultRoute}=await import('../src/lib/documentFileHold.js');
 assert.deepEqual(participantVaultRoute(user),{allowed:true,profile:undefined});
 assert.deepEqual(participantVaultRoute(user,{participantId:profile.id}),{allowed:true,profile});
 assert.deepEqual(participantVaultRoute(user,{profile,profileKind:'participant'}),{allowed:true,profile});
 for(const args of [{profileKind:'staff'},{employeeId:'staff-1'},{participantId:'other'},{participantId:profile.id,employeeId:'staff-1'},{profile:{...profile,id:'other'}},{profile:{...profile,tenant_id:'other'}}])assert.deepEqual(participantVaultRoute(user,args),{allowed:false});
 assert.deepEqual(participantVaultRoute({...user,personal_participant_profile_id:null}),{allowed:false});
 assert.deepEqual(participantVaultRoute({...user,account_status:'Suspended'}),{allowed:false});
 assert.equal(participantVaultRoute({...user,role:'Provider Administrator'},{profile,profileKind:'participant'}),null);
});
test('participant document route isolates legacy mounts, report generator and subscriptions',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const entry=read('src/components/documents/DocumentVaultEntry.jsx'),source=read('src/pages/Documents.jsx');
 assert.match(entry,/route \|\| props.profile \|\| !actorScope\(user\) \? null : id/);
 assert.match(entry,/if\(route\)return route.allowed/);
 const wrapper=source.slice(source.indexOf('function Documents(props='),source.indexOf('function LegacyDocuments('));
 assert.match(wrapper,/participantVaultRoute/);assert.match(wrapper,/if\(route\|\|props.profileKind==='participant'\)return/);
 assert.match(wrapper,/<ParticipantVault/);assert.doesNotMatch(wrapper,/<ReportGenerator|<SmallSafeVaultBar|\.subscribe\(|\.filter\(/);
 assert.ok(wrapper.indexOf('<ParticipantVault')<wrapper.indexOf('<LegacyDocuments'));
 assert.match(wrapper,/key=\{JSON.stringify\(\[scope,user.email\]\)\}/);
 const legacy=source.slice(source.indexOf('function LegacyDocuments('));
 assert.match(legacy,/meUser.role==='Participant'\|\|profileKind==='participant'\)return/);
 assert.match(legacy,/<ReportGenerator/);assert.match(legacy,/\.subscribe\(/);
});
