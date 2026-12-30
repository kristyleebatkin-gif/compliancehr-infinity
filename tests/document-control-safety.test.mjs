import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canEditDocumentDraft,countVersionAcknowledgements,documentDraftPayload} from '../src/lib/documentControlSafety.js';
const doc={id:'record',document_id:'POL-1',version:'v2.0',status:'Draft',tenant_id:'a'};
test('document drafts only; form cannot inject approval, status, tenant or existing identity changes',()=>{
  const form={title:'Policy',status:'Approved',approved_by:'forged',tenant_id:'foreign',document_id:'different',version:'v9.0'};
  assert.deepEqual(documentDraftPayload(form,doc),{title:'Policy'});
  assert.deepEqual(documentDraftPayload(form,null),{title:'Policy',document_id:'different',version:'v9.0',status:'Draft'});
  for(const status of ['Review','Approved','Archived','Superseded',undefined]) {
    assert.equal(canEditDocumentDraft({...doc,status}),false);
    assert.throws(()=>documentDraftPayload(form,{...doc,status}));
  }
});
test('acknowledgements count unique exact-version user records, not titles/other versions or tenants',()=>{
  const ack={policy_id:'POL-1',policy_version:'v2.0',staff_user_id:'u1',acknowledged_date:'2026-12-31',tenant_id:'a'};
  assert.equal(countVersionAcknowledgements(doc,[ack,{...ack},{...ack,staff_user_id:'u2',policy_id:'record'},{...ack,policy_version:'v1.0',staff_user_id:'u3'},{...ack,tenant_id:'b',staff_user_id:'u4'}],'a'),2);
  assert.equal(countVersionAcknowledgements(doc,[],'a'),0);
  assert.equal(countVersionAcknowledgements(doc,null,'a'),null);
});
test('register has no fabricated percentage or historical mutation; unverified approval and revision held',()=>{
  const s=readFileSync(new URL('../src/components/governance/DocumentControlRegister.jsx',import.meta.url),'utf8');
  assert.doesNotMatch(s,/0\.85|staffTotal|status: 'Superseded'|status: 'Approved'/);
  assert.match(s,/countVersionAcknowledgements/);assert.match(s,/governed release pending/);
});
