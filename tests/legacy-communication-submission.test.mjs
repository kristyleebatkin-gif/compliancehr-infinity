import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkedEmailRecipients, communicationSubmissionGate, submitLegacyCommunication, communicationSubmissionMessage, verifyCommunicationActor } from '../src/lib/legacyCommunicationSubmission.js';
import { actorScope } from '../src/lib/workflowUiReceipts.js';

const person = { id:'actor1',tenant_id:'tenant1',role:'Administration',account_status:'Active',access_approved:true,full_name:'Test Staff',email:'staff@example.invalid' };
const scope = actorScope(person);
const draft = { values:{ entry_kind:'Email',subject:'Synthetic',body:'Synthetic content',recipients_json:'[{"email":"a@example.invalid"}]', module:'Communications' },email:{recipients:['a@example.invalid'],subject:'Synthetic',body:'Synthetic content'} };
function fixture(options = {}) {
  const calls = [];
  let stored, reads = 0;
  let active = true;
  const client = {
    auth:{me:async()=> active ? person : {...person,access_approved:false}},
    entities:{CommunicationEntry:{
      create:async values=>{
        calls.push(['create', structuredClone(values)]);
        stored={...structuredClone(values),id:'row1'};
        if(options.createThrows)throw Error('lost response');
        return options.missingId ? {} : {id:'row1'};
      },
      get:async id=>{
        calls.push(['get',id]);reads++;
        if(options.readThrows && reads===1)throw Error('read failed');
        if(options.foreign) return {...stored,tenant_id:'tenant2'};
        if(options.firstReadChanged && reads===1) return {...stored,body:'unexpected'};
        if(options.secondReadChanged && reads>1) return {...stored,body:'changed'};
        return structuredClone(stored);
      },
    }},
    functions:{invoke:async(name,payload)=>{
      calls.push(['invoke',name,structuredClone(payload)]);
      if(options.revokeDuringEmail)active=false;
      if(options.invokeThrows)throw Error('lost provider reply');
      return 'response' in options ? options.response : {data:{ok:true,sent:1,failed:[]}};
    }},
  };
  const verifyScope=()=>verifyCommunicationActor(client,scope,()=>scope);
  const prepare=async()=>{calls.push(['prepare']);if(options.prepareThrows)throw Error('validation failed');return structuredClone(options.draft || draft);};
  const register=async(record,ctx)=>{
    calls.push(['register',record.id,ctx.scope.tenantId]);
    if(options.revokeAtRegister)active=false;
    if(options.registerThrows)throw Error('register unavailable');
    return options.registerResult ?? {confirmed:true,created:true};
  };
  const run=()=>submitLegacyCommunication({client,scope,verifyScope,prepare,register});
  return {calls,run,revoke:()=>{active=false;},stored:()=>stored};
}

test('valid recipients are case-insensitively deduplicated without adding or silently filtering addresses',()=>{
  assert.deepEqual(checkedEmailRecipients([' A@example.invalid ','a@example.invalid','B@example.invalid']),['A@example.invalid','B@example.invalid']);
  for(const input of [[],['bad'],['a@example.invalid','bad'],[undefined],Array.from({length:26},(_,i)=>i+'@example.invalid')])assert.throws(()=>checkedEmailRecipients(input));
});
test('primary create/read/register/re-read precede the one email request; returned calls do not set email_sent',async()=>{
  const f=fixture();const result=await f.run();
  assert.equal(result.kind,'email-returned-unverified');
  assert.equal(result.hold,false);
  assert.equal(f.stored().email_sent,false);
  assert.equal(f.stored().tenant_id,scope.tenantId);
  assert.deepEqual(f.stored().send_copy_emails,draft.email.recipients);
  assert.deepEqual(f.calls.map(c=>c[0]),['prepare','create','get','register','get','invoke']);
  assert.deepEqual(f.calls.at(-1),['invoke','sendProfessionalEmail',{...draft.email,tenant_id:scope.tenantId}]);
  assert.match(communicationSubmissionMessage(result),/not provider delivery/);
});
for(const [label,options] of [
  ['lost create response',{createThrows:true}],['missing receipt ID',{missingId:true}],['failed independent read',{readThrows:true}],['foreign tenant row',{foreign:true}],['changed body',{firstReadChanged:true}],
]){
  test(label+' withholds register and provider; draft held',async()=>{
    const f=fixture(options);const result=await f.run();
    assert.equal(result.kind,'primary-unknown');assert.equal(result.hold,true);
    assert.equal(f.calls.filter(c=>c[0]==='invoke'||c[0]==='register').length,0);
  });
}
for(const [label,options] of [
  ['register error',{registerThrows:true}],['unconfirmed link',{registerResult:{confirmed:false}}],['existing link',{registerResult:{confirmed:true,created:false}}],['changed source after register',{secondReadChanged:true}],['revoked actor after register',{revokeAtRegister:true}],
]){
  test(label+' retains verified primary, withholds dispatch and requires reconciliation',async()=>{
    const f=fixture(options);const result=await f.run();
    assert.equal(result.kind,'email-withheld');assert.equal(result.recorded,true);assert.equal(result.hold,true);
    assert.equal(f.calls.filter(c=>c[0]==='create').length,1);assert.equal(f.calls.filter(c=>c[0]==='invoke').length,0);
  });
}
for(const [label,options] of [
  ['thrown mail call',{invokeThrows:true}],['unknown response',{response:undefined}],['partial count',{response:{data:{ok:true,sent:0,failed:['a@example.invalid']}}}],['contradictory response',{response:{data:{ok:true,sent:1,failed:['a@example.invalid']}}}],['provider-looking claim alone',{response:{data:{delivery_confirmed:true}}}],['revoked during request',{revokeDuringEmail:true}],
]){
  test(label+' remains unknown and never retries or sets delivery marker',async()=>{
    const f=fixture(options);const result=await f.run();
    assert.equal(result.kind,'email-unknown');assert.equal(result.hold,true);
    assert.equal(f.calls.filter(c=>c[0]==='invoke').length,1);
    assert.equal(f.stored().email_sent,false);
    assert.match(communicationSubmissionMessage(result),/Delivery is not verified/);
  });
}
test('no-email communication persists once and does not dispatch even if linked register is unconfirmed',async()=>{
  const f=fixture({draft:{values:draft.values},registerResult:{confirmed:false}});
  const result=await f.run();assert.equal(result.kind,'recorded');assert.equal(result.registerConfirmed,false);
  assert.equal(result.hold,false);assert.equal(f.calls.filter(c=>c[0]==='invoke').length,0);
  assert.deepEqual(f.stored().send_copy_emails,[]);assert.equal(f.stored().email_sent,false);
  assert.match(communicationSubmissionMessage(result),/Register link unconfirmed/);
});
test('invalid email payload is refused before primary and provider; draft remains editable',async()=>{
  for(const email of [{...draft.email,recipients:['bad']},{...draft.email,subject:'s'.repeat(201)},{...draft.email,body:'b'.repeat(10001)}]){
    const f=fixture({draft:{...draft,email}});const result=await f.run();
    assert.equal(result.kind,'not-recorded');assert.equal(result.hold,false);
    assert.deepEqual(f.calls.map(c=>c[0]),['prepare']);
  }
});
test('failed preparation or inactive scope never creates a record or dispatches',async()=>{
  let f=fixture({prepareThrows:true});assert.equal((await f.run()).kind,'not-recorded');assert.deepEqual(f.calls.map(c=>c[0]),['prepare']);
  f=fixture();f.revoke();assert.equal((await f.run()).kind,'not-recorded');assert.deepEqual(f.calls,[]);
});
test('synchronous mounted gate refuses duplicate clicks and uncertain retries',()=>{
  const gate=communicationSubmissionGate();
  assert.equal(gate.begin(),true);assert.equal(gate.begin(),false);gate.settle(false);
  assert.equal(gate.begin(),true);gate.settle(true);assert.equal(gate.begin(),false);gate.settle(false);assert.equal(gate.begin(),false);
});
test('legacy form routes reuse the tested submission path and block held drafts',()=>{
  for (const name of ['ProfessionalEmail','BulkMessage','TemplateQuickSend','ReplyDialog','EmployeeCommLog']) {
    const source=readFileSync(new URL('../src/components/communications/'+name+'.jsx',import.meta.url),'utf8');
    assert.match(source,/useLegacyCommunicationSubmission\(\)/,name);
    assert.match(source,/await run\(/,name);
    assert.match(source,/disabled=\{(?:sending|saving) \|\| held/,name);
    assert.doesNotMatch(source,/CommunicationEntry\.create\(|invoke\('sendProfessionalEmail'|email_sent:\s*true/,name);
    assert.match(source,/role="status"/,name);
  }
});
test('diary and automated logs label legacy markers without claiming delivery or substituting failed counts',()=>{
  const diary=readFileSync(new URL('../src/components/communications/CommunicationDiary.jsx',import.meta.url),'utf8');
  const automated=readFileSync(new URL('../src/components/communications/AutomatedLogs.jsx',import.meta.url),'utf8');
  assert.match(diary,/delivery not verified/);assert.doesNotMatch(diary,/Management emailed/);
  assert.match(automated,/Email marked/);assert.match(automated,/Alert records or counts unavailable/);
  assert.doesNotMatch(automated,/label: 'Sent'/);
});

for(const [name,patch] of [
 ['private file',{attachments:[{filename:'doc.pdf',file_uri:'private://synthetic'}]}],
 ['direct URL',{attachments:[{filename:'doc.pdf',file_url:'https://example.invalid'}]}],
 ['inline bytes',{attachments:[{filename:'doc.pdf',content:'synthetic'}]}],
 ['malformed attachments',{attachments:{}}],['null attachments',{attachments:null}],
 ['unexpected direct file URI',{file_uri:'private://synthetic'}],['unknown payload key',{extra:'value'}]
])test(name+' withheld before primary write and email invocation',async()=>{
 const f=fixture({draft:{...draft,email:{...draft.email,...patch}}});
 const r=await f.run();assert.equal(r.kind,'not-recorded');assert.equal(r.hold,false);
 assert.match(r.description,/Attachment|attachments/);assert.deepEqual(f.calls.map(c=>c[0]),['prepare']);
});
test('empty attachment list permits text email without sending attachment field',async()=>{
 const f=fixture({draft:{...draft,email:{...draft.email,attachments:[]}}});
 assert.equal((await f.run()).kind,'email-returned-unverified');
 assert.equal(Object.hasOwn(f.calls.at(-1)[2],'attachments'),false);
});
test('UI temporarily withholds file submission before upload and preserves text/manual workflows',()=>{
 const professional=readFileSync(new URL('../src/components/communications/ProfessionalEmail.jsx',import.meta.url),'utf8');
 assert.match(professional,/if \(files.length > 0\)/);assert.match(professional,/disabled=\{sending \|\| held \|\| files.length > 0\}/);
 assert.doesNotMatch(professional,/UploadPrivateFile|CreateFileSignedUrl/);
 const studio=readFileSync(new URL('../src/components/today/studio/MeetingStudio.jsx',import.meta.url),'utf8');
 assert.doesNotMatch(studio,/studioTranscribe|UploadPrivateFile|CreateFileSignedUrl|getUserMedia|MediaRecorder/);
 assert.match(studio,/temporarily unavailable/);assert.match(studio,/createStudioItem\('meeting'/);assert.match(studio,/Paste the authorised transcript/);
 const log=readFileSync(new URL('../src/components/communications/EmployeeCommLog.jsx',import.meta.url),'utf8');
 assert.match(log,/Files are not included in email requests/);
});
