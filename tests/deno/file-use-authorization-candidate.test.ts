import {assert,assertEquals} from 'jsr:@std/assert';
import {canonicalFileUseIntent,fileUseFingerprint,planVerifiedPrivateFileUse} from '../../base44/shared/fileUseAuthorizationCandidate.ts';
const now=10000;
const actor={source:'authenticated-server',id:'actor',tenant_id:'tenant',active:true,approved:true,file_use_grant_verified:true};
const request={purpose:'email-attachment',record_id:'record',upload_id:'upload',command_key:'command',recipient_ids:['recipient']};
const upload={source:'verified-immutable-server-upload',id:'upload',owner_id:'actor',tenant_id:'tenant',purpose:request.purpose,
 revoked:false,storage_acl_verified:true,file_uri:'private://synthetic/file',filename:'Synthetic.pdf',sha256:'a'.repeat(64),created_at:1000};
const snapshot={file_uri:upload.file_uri,filename:upload.filename,content_sha256:upload.sha256,
 processor_id:'processor',processor_account_id:'account-1',processor_config_version:'version-1',
 destinations:[{id:'recipient',email:'recipient@example.invalid'}]};
const binding={source:'independent-persisted-intent-read',id:request.record_id,upload_id:upload.id,owner_id:actor.id,tenant_id:actor.tenant_id,
 purpose:request.purpose,command_key:request.command_key,file_uri:upload.file_uri,filename:upload.filename,content_sha256:upload.sha256,
 destination_snapshot:snapshot,fingerprint:await fileUseFingerprint(request,actor.id,actor.tenant_id,snapshot),recipient_ids:['recipient'],revoked:false,persisted_at:2000};
const grant={source:'verified-current-recipient-grant',id:'recipient',tenant_id:actor.tenant_id,record_id:binding.id,upload_id:upload.id,
 purpose:request.purpose,active:true,authorized:true,email:'recipient@example.invalid'};
const processor={source:'verified-tenant-processor-grant',tenant_id:actor.tenant_id,purpose:request.purpose,id:'processor',account_id:'account-1',config_version:'version-1',active:true,authorization_verified:true};
const evidence={actor,upload,binding,grants:[grant],processor};
Deno.test('exact synthetic email intent returns plan only, no signing or dispatch, short expiry',async()=>{
 const plan=await planVerifiedPrivateFileUse(request,evidence,now);assert(plan.allowed);
 assertEquals(plan.sign,false);assertEquals(plan.dispatch,false);assertEquals(plan.expires_in,300);assertEquals(plan.requires_atomic_consumption,true);
});
for(const [name,patch] of Object.entries({
 'caller URI':{file_uri:upload.file_uri},'caller URL':{file_url:'https://example.invalid/file'},'caller inline bytes':{content:'x'},
 'caller proof':{proof:evidence},'missing record':{record_id:''},'duplicate recipients':{recipient_ids:['recipient','recipient']},
 'empty email recipients':{recipient_ids:[]},'unknown purpose':{purpose:'other'},'too many recipients':{recipient_ids:Array.from({length:26},(_,i)=>'r'+i)}
}))Deno.test(name+' rejected before plan',()=>assertEquals(canonicalFileUseIntent({...request,...patch}),null));
for(const [name,patch] of Object.entries({
 'unapproved actor':{actor:{...actor,approved:false}},'suspended actor':{actor:{...actor,active:false}},
 'no file grant':{actor:{...actor,file_use_grant_verified:false}},'missing upload':{upload:null},'write echo upload':{upload:{...upload,source:'client-visible-row'}},
 'foreign upload':{upload:{...upload,tenant_id:'other'}},'foreign owner':{upload:{...upload,owner_id:'other'}},
 'wrong purpose':{upload:{...upload,purpose:'meeting-transcription'}},'revoked upload':{upload:{...upload,revoked:true}},
 'unverified ACL':{upload:{...upload,storage_acl_verified:false}},'direct URL upload':{upload:{...upload,file_uri:'https://example.invalid/file'}},
 'mismatched hash':{upload:{...upload,sha256:'b'.repeat(64)}},'unpersisted intent':{binding:{...binding,source:'write-echo'}},
 'wrong record':{binding:{...binding,id:'other'}},'wrong command':{binding:{...binding,command_key:'other'}},
 'wrong URI':{binding:{...binding,file_uri:'private://another'}},'wrong fingerprint':{binding:{...binding,fingerprint:'bad'}},
 'future persisted':{binding:{...binding,persisted_at:now+1}},'revoked binding':{binding:{...binding,revoked:true}},
 'unapproved processor':{processor:{...processor,authorization_verified:false}},'foreign processor':{processor:{...processor,tenant_id:'other'}},
 'missing recipient grant':{grants:[]},'foreign recipient':{grants:[{...grant,tenant_id:'other'}]},'wrong recipient file':{grants:[{...grant,upload_id:'other'}]},
 'revoked recipient':{grants:[{...grant,active:false}]},'unverified recipient':{grants:[{...grant,authorized:false}]}
}))Deno.test(name+' default deny',async()=>assertEquals(await planVerifiedPrivateFileUse(request,{...evidence,...patch},now),{allowed:false,state:'withheld',sign:false,dispatch:false}));
const meeting={...request,purpose:'meeting-transcription',recipient_ids:[]};
const meetingEvidence={actor,upload:{...upload,purpose:meeting.purpose},binding:{...binding,purpose:meeting.purpose,recipient_ids:[],
 destination_snapshot:{...snapshot,destinations:[]},fingerprint:await fileUseFingerprint(meeting,actor.id,actor.tenant_id,{...snapshot,destinations:[]}),recording_consent_verified:true,transcription_authorized:true},
 processor:{...processor,purpose:meeting.purpose},grants:[]};
Deno.test('verified meeting consent and processor yield plan only',async()=>assert((await planVerifiedPrivateFileUse(meeting,meetingEvidence,now)).allowed));
Deno.test('unconfirmed meeting consent withheld',async()=>assertEquals((await planVerifiedPrivateFileUse(meeting,{...meetingEvidence,binding:{...meetingEvidence.binding,recording_consent_verified:false}},now)).allowed,false));
Deno.test('unconfirmed processing authority withheld',async()=>assertEquals((await planVerifiedPrivateFileUse(meeting,{...meetingEvidence,binding:{...meetingEvidence.binding,transcription_authorized:false}},now)).allowed,false));

for(const [name,patch] of Object.entries({
 'recipient address changed':{grants:[{...grant,email:'new@example.invalid'}]},
 'processor substituted':{processor:{...processor,id:'different'}},
 'processor account changed':{processor:{...processor,account_id:'different'}},
 'processor config changed':{processor:{...processor,config_version:'different'}},
 'filename changed':{upload:{...upload,filename:'Different.pdf'}},
 'unsafe filename':{upload:{...upload,filename:'../outside.pdf'}},
 'unbound destination snapshot':{binding:{...binding,destination_snapshot:undefined}},
 'tampered snapshot':{binding:{...binding,destination_snapshot:{...snapshot,destinations:[{id:'recipient',email:'different@example.invalid'}]}}},
}))Deno.test(name+' withheld despite otherwise valid grants',async()=>assertEquals((await planVerifiedPrivateFileUse(request,{...evidence,...patch},now)).allowed,false));
Deno.test('two recipients canonical ordering is stable, address or processor change changes fingerprint',async()=>{
 const cmd={...request,recipient_ids:['z','recipient']};
 const destinations=[...snapshot.destinations,{id:'z',email:'z@example.invalid'}];
 const snap={...snapshot,destinations};
 const fingerprint=await fileUseFingerprint(cmd,actor.id,actor.tenant_id,snap);
 assert(fingerprint);assertEquals(fingerprint,await fileUseFingerprint({...cmd,recipient_ids:[...cmd.recipient_ids].reverse()},actor.id,actor.tenant_id,{...snap,destinations:[...destinations].reverse()}));
 assert(fingerprint!==await fileUseFingerprint(cmd,actor.id,actor.tenant_id,{...snap,processor_id:'other'}));
 assert(fingerprint!==await fileUseFingerprint(cmd,actor.id,actor.tenant_id,{...snap,destinations:[destinations[0],{...destinations[1],email:'changed@example.invalid'}]}));
 const plan=await planVerifiedPrivateFileUse(cmd,{...evidence,binding:{...binding,recipient_ids:['recipient','z'],destination_snapshot:snap,fingerprint},grants:[{...grant,id:'z',email:'z@example.invalid'},grant]},now);
 assert(plan.allowed);assertEquals(plan.snapshot.destinations,destinations);
});
