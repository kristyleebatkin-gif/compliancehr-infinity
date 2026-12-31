import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {confirmDocumentDraft, documentControlScope, DocumentWriteUncertain} from '../src/lib/documentControlSafety.js';
const manager={id:'manager-a',tenant_id:'tenant-a',role:'Management',account_status:'Active',access_approved:true};
const scope=documentControlScope(manager);
const record={id:'record-a',tenant_id:'tenant-a',title:'Synthetic draft',document_id:'POL-1',version:'v1.0',status:'Draft',document_category:'Policy',owner:'Manager',audit_consent:'Audit declined',updated_date:'2026-12-30T00:00:00Z',created_by:'manager-a',created_date:'2026-12-29T00:00:00Z'};
const stamp='2026-12-31T00:00:00Z';
const form={...record,title:'Updated synthetic draft',approved_by:'forged',status:'Approved',tenant_id:'wrong',version:'v9.0',document_id:'other'};
function mock({initial=record, count=0, listing={items:[],has_more:false}, postCount=1, postListing, readback, createdId='new-a', actors=[], denyWrite=false, mismatchEcho=false}={}) {
  const calls=[];let persisted=initial,written=false;
  return {calls, client:{auth:{me:async()=>actors.length?actors.shift():manager},entities:{DocumentControl:{
    get:async(id)=>{calls.push(['get',id]);return written&&readback!==undefined?readback:persisted;},
    count:async(q)=>{calls.push(['count',q]);return written?postCount:count;},
    filter:async(q,opts)=>{calls.push(['filter',q,opts]);return written?(postListing??{items:[persisted],has_more:false}):listing;},
    update:async(id,payload)=>{calls.push(['update',id,payload]);if(denyWrite)throw Error('uncertain');written=true;persisted={...persisted,...payload,updated_date:stamp};return {id:mismatchEcho?'wrong':id};},
    create:async(payload)=>{calls.push(['create',payload]);if(denyWrite)throw Error('uncertain');written=true;persisted={...payload,id:createdId,updated_date:stamp};return {id:createdId};},
  }}}};
}
const writes=calls=>calls.filter(c=>['update','create'].includes(c[0]));
test('draft update independently confirms exact stable row, allowed content and protected metadata',async()=>{
  const {client,calls}=mock();
  const saved=await confirmDocumentDraft(client,scope,record,form);
  assert.equal(saved.title,form.title);assert.equal(saved.version,record.version);assert.equal(saved.document_id,record.document_id);assert.equal(saved.status,'Draft');assert.equal(saved.audit_consent,'Audit declined');
  assert.deepEqual(calls.map(c=>c[0]),['get','update','get']);assert.equal(writes(calls).length,1);
  assert.equal(writes(calls)[0][2].approved_by,undefined);assert.equal(writes(calls)[0][2].tenant_id,undefined);
});
test('new draft requires exact tenant and document-ID zero-count and empty filter then stable readback',async()=>{
  const {client,calls}=mock();
  const saved=await confirmDocumentDraft(client,scope,null,{title:'Synthetic new',document_id:' DOC-2 ',version:' v1.0 '});
  assert.equal(saved.id,'new-a');assert.equal(saved.document_id,'DOC-2');assert.equal(saved.version,'v1.0');assert.equal(saved.status,'Draft');
  assert.deepEqual(calls.map(c=>c[0]),['count','filter','create','get','count','filter']);
  assert.deepEqual(calls[0][1],{tenant_id:'tenant-a',document_id:'DOC-2'});
  assert.deepEqual(calls[4][1],calls[0][1]);
});
test('existing, denied, incomplete or inconsistent document-ID preflight never creates a new record',async()=>{
  for(const options of [{count:1},{count:null},{count:'0'},{listing:null},{listing:{items:[record]}},{listing:{items:[],has_more:true}},{listing:{items:[],next_cursor:'more'}},{listing:{items:[],error:'denied'}}]){
    const {client,calls}=mock(options);
    await assert.rejects(()=>confirmDocumentDraft(client,scope,null,{title:'New',document_id:'POL-1',version:'v1.0'}),e=>!(e instanceof DocumentWriteUncertain));
    assert.equal(writes(calls).length,0);
  }
});
test('stale display, wrong ID/scope, status or changed preserved content is rejected prior to update or review',async()=>{
  for(const initial of [{...record,id:'wrong'},{...record,tenant_id:'other'},{...record,version:'v2'},{...record,status:'Review'},{...record,updated_date:stamp},{...record,title:'Changed'},{...record,audit_consent:'Audit consent received'},{...record,document_id:'Different'},null]){
    for(const review of [false,true]){
      const {client,calls}=mock({initial});
      await assert.rejects(()=>confirmDocumentDraft(client,scope,record,form,{review}),e=>!(e instanceof DocumentWriteUncertain));
      assert.equal(writes(calls).length,0);
    }
  }
});
test('after attempted draft update, missing, mismatched or malformed persisted readback cannot confirm',async()=>{
  for(const readback of [null,{...record,title:form.title,id:'wrong'},{...record,title:form.title,tenant_id:'other'},{...record,title:'Old'},{...record,title:form.title,status:'Approved'},{...record,title:form.title,audit_consent:'Audit consent received'},{...record,title:form.title,updated_date:'bad'}]){
    const {client,calls}=mock({readback});
    await assert.rejects(()=>confirmDocumentDraft(client,scope,record,form),DocumentWriteUncertain);
    assert.equal(writes(calls).length,1);
  }
});
test('post-attempt denial, wrong write echo or account scope switch is uncertain and never replayed',async()=>{
  for(const options of [{denyWrite:true},{mismatchEcho:true},{actors:[manager,manager,{...manager,id:'other'}]},{actors:[manager,manager,manager,{...manager,access_approved:false}]}]){
    const {client,calls}=mock(options);
    await assert.rejects(()=>confirmDocumentDraft(client,scope,record,form),DocumentWriteUncertain);
    assert.equal(writes(calls).length,1);
  }
  const before=mock({actors:[manager,{...manager,id:'other'}]});
  await assert.rejects(()=>confirmDocumentDraft(before.client,scope,record,form),e=>!(e instanceof DocumentWriteUncertain));
  assert.equal(writes(before.calls).length,0);
});
test('new write missing stable ID or divergent readback is uncertain and never replayed',async()=>{
  for(const options of [{createdId:''},{readback:null},{readback:{...record,id:'new-a',document_id:'DOC-2',status:'Approved'}}]){
    const {client,calls}=mock(options);
    await assert.rejects(()=>confirmDocumentDraft(client,scope,null,{title:'New',document_id:'DOC-2',version:'v1.0'}),DocumentWriteUncertain);
    assert.equal(writes(calls).length,1);
  }
});
test('post-create conflicting, hidden, partial or wrong visible matches do not confirm uniqueness or retry',async()=>{
  const expected={id:'new-a',tenant_id:'tenant-a',status:'Draft',title:'New',document_id:'DOC-2',version:'v1.0',updated_date:stamp};
  for(const options of [{postCount:2,postListing:{items:[expected,{...expected,id:'another'}],has_more:false}},
    {postCount:0,postListing:{items:[],has_more:false}},
    {postListing:{items:[{...expected,id:'another'}],has_more:false}},
    {postListing:{items:[{...expected,tenant_id:'other'}],has_more:false}},
    {postListing:{items:[expected],has_more:true}},
    {postListing:{items:[expected],error:'denied'}}]){
    const {client,calls}=mock(options);
    await assert.rejects(()=>confirmDocumentDraft(client,scope,null,{title:'New',document_id:'DOC-2',version:'v1.0'}),DocumentWriteUncertain);
    assert.equal(writes(calls).length,1);
  }
});
test('review updates only status, verifies exact version and unchanged content; changed readback fails',async()=>{
  const {client,calls}=mock();
  const saved=await confirmDocumentDraft(client,scope,record,null,{review:true});
  assert.equal(saved.status,'Review');assert.equal(saved.title,record.title);assert.deepEqual(writes(calls),[['update',record.id,{status:'Review'}]]);
  for(const field of ['id','title','document_id','version','tenant_id','audit_consent','owner']){
    const bad=mock({readback:{...record,status:'Review',updated_date:stamp,[field]:'different'}});
    await assert.rejects(()=>confirmDocumentDraft(bad.client,scope,record,null,{review:true}),DocumentWriteUncertain);
    assert.equal(writes(bad.calls).length,1);
  }
});
test('UI keeps an uncertain write locked across list refresh and separates receipt from refresh failure',()=>{
  const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
  const form=read('src/components/governance/DocumentControlForm.jsx'),register=read('src/components/governance/DocumentControlRegister.jsx');
  assert.match(form,/if \(pending.current \|\| locked.current\) return/);
  assert.ok(form.indexOf('await confirmDocumentDraft')<form.indexOf('await onSaved()'));
  assert.match(form,/locked.current=true;setUncertain\(true\);onUncertain\(\)/);
  assert.match(register,/blocked.current=true;setWriteBlocked\(true\)/);
  assert.doesNotMatch(register,/blocked.current=false/);
  assert.match(register,/await confirmDocumentDraft\(base44,scope,item,null,\{review:true\}\)/);
});
