import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { observeAppEmailRequest, requestAppEmail, appEmailWarning, batchAppEmailWarning, uniqueEmailRecipients, safetyDeliverySummary } from '../src/lib/appEmailReceipt.js';

for (const [name, response, kind] of [
  ['legacy ok', {data:{ok:true}}, 'request-returned-unverified'],
  ['HTTP status alone', {status:200}, 'outcome-unknown'],
  ['missing body', undefined, 'outcome-unknown'],
  ['null body', {data:null}, 'outcome-unknown'],
  ['malformed ok', {data:{ok:'true'}}, 'outcome-unknown'],
  ['provider error', {data:{error:'failed'}}, 'outcome-unknown'],
  ['contradictory ok and error', {data:{ok:true,error:'unavailable'}}, 'outcome-unknown'],
  ['unverified claimed delivery', {data:{ok:true,delivery_confirmed:true,provider_receipt_verified:true}}, 'request-returned-unverified'],
]) {
  test(name + ' cannot establish delivery', async () => {
    let calls = 0;
    const result = await observeAppEmailRequest(async ()=>{calls++;return response;});
    assert.deepEqual(result, {kind,deliveryConfirmed:false,autoRetry:false});
    assert.equal(calls, 1);
    assert.match(appEmailWarning(result).description, /Reconcile before sending again/);
  });
}

test('timeout or synchronous exception is unknown and never automatically retried', async () => {
  for(const invoke of [()=>{throw Error('request lost');}, async()=>{throw Error('timeout');}]) {
    let calls=0;
    const result=await observeAppEmailRequest(()=>{calls++;return invoke();});
    assert.deepEqual(result,{kind:'outcome-unknown',deliveryConfirmed:false,autoRetry:false});
    assert.equal(calls,1);
  }
});

test('request wrapper invokes exact endpoint once with original payload including attachment', async () => {
  const calls=[];
  const payload={to:'synthetic@example.invalid',subject:'Synthetic',body:'test',attachments:[{filename:'test.pdf',content:'synthetic'}]};
  const result=await requestAppEmail({functions:{invoke:async (...args)=>{calls.push(args);return {data:{ok:true}};}}},payload);
  assert.deepEqual(calls,[['sendAppEmail',payload]]);
  assert.equal(result.deliveryConfirmed,false);
});

test('batch distinguishes returned calls and unknown outcomes; no sent count', async () => {
  const receipts=await Promise.all([observeAppEmailRequest(async()=>({data:{ok:true}})),observeAppEmailRequest(async()=>({data:{}}))]);
  const result=batchAppEmailWarning(receipts);
  assert.match(result.description,/1 requests returned unverified; 1 outcomes unknown/);
  assert.match(result.description,/No delivery verified/);
});

test('duplicate same-operation recipients normalized without adding addresses', () => {
  assert.deepEqual(uniqueEmailRecipients([' A@example.invalid ', 'a@example.invalid','',null,'b@example.invalid']), ['A@example.invalid','b@example.invalid']);
});

const safetyBase={audit_confirmed:true,notification_failures:0,notified:0,emailed:0,email_failures:[]};
test('safety zero notifications requested requires explicit follow-up',()=> {
  const result=safetyDeliverySummary({...safetyBase,notificationRequested:true});
  assert.equal(result.warning,true);assert.match(result.description,/No email delivery verified/);
});
test('safety zero calls on no-notify edit can confirm audit without a delivery claim',()=> {
  const result=safetyDeliverySummary({...safetyBase,notificationRequested:false});
  assert.equal(result.warning,false);assert.doesNotMatch(result.description,/email delivery/);
});
test('safety returned calls are not confirmation even with audit and in-app records',()=> {
  const result=safetyDeliverySummary({...safetyBase,notified:2,emailed:2});
  assert.equal(result.warning,true);assert.match(result.description,/2 in-app notification records confirmed/);assert.match(result.description,/2 email calls returned unverified/);
});
test('safety thrown provider calls and missing counters remain uncertain',()=> {
  for(const payload of [{...safetyBase,email_failures:['unknown']},{audit_confirmed:true}, {...safetyBase,notified:-1,notification_failures:1}]) {
    assert.equal(safetyDeliverySummary(payload).warning,true);
  }
});
test('safety audit failure remains visible',()=> {assert.match(safetyDeliverySummary({...safetyBase,audit_confirmed:false}).description,/Audit receipt unconfirmed/);});
test('all fourteen existing app email consumers route through observation or the invoice guarded adapter',()=>{
  const paths=[
    'components/communications/AiCompose.jsx','components/communications/SendMessage.jsx','components/datacontrol/BreachRegister.jsx','components/events/EventInviteDialog.jsx',
    'components/invoicing/AgedReceivables.jsx','components/invoicing/SendApprovedDialog.jsx','components/meetings/MeetingDetail.jsx','components/meetings/MeetingMinutes.jsx',
    'components/referral/ReferralSendDialog.jsx','components/tasks/TaskSendDialog.jsx','components/visual/VisualRoutine.jsx','pages/CrmHub.jsx','pages/QualityImprovement.jsx','pages/QuoteCentre.jsx'
  ];
  for(const p of paths) {
    const text=readFileSync(new URL('../src/'+p,import.meta.url),'utf8');
    if(p.endsWith('SendApprovedDialog.jsx')) {
      assert.match(text,/sendApprovedInvoices\(approved/);
      assert.match(text,/send_attempt_at/);
      assert.doesNotMatch(text,/markSent:/);
    } else {
      assert.match(text,/requestAppEmail\(base44,/);
      assert.doesNotMatch(text,/functions\.invoke\('sendAppEmail'/);
    }
  }
});
test('affected lifecycle writes withheld and historical data not overwritten',()=>{
  for(const [path,forbidden] of [
    ['src/components/datacontrol/BreachRegister.jsx',/management_notified_at:\s*new Date/],
    ['src/components/events/EventInviteDialog.jsx',/invited_at:\s*new Date/],
    ['src/components/meetings/MeetingDetail.jsx',/invited_at:\s*new Date/],
    ['src/components/referral/ReferralSendDialog.jsx',/toStatus:\s*'Sent'|sent_to:/],
    ['src/pages/QuoteCentre.jsx',/status:\s*'Sent',\s*sent_at:/],
  ]) assert.doesNotMatch(readFileSync(new URL('../'+path,import.meta.url),'utf8'),forbidden,path);
});

for (const [label, response, field, expected] of [
  ['name tag legacy success', {data:{success:true,sent_to:'staff@example.invalid'}}, 'success', 'request-returned-unverified'],
  ['support legacy ok', {data:{ok:true}}, 'ok', 'request-returned-unverified'],
  ['name tag rejection', {data:{success:false,error:'failure'}}, 'success', 'outcome-unknown'],
  ['name tag malformed success', {data:{success:'true'}}, 'success', 'outcome-unknown'],
  ['HTTP error with a positive flag', {status:500,data:{ok:true}}, 'ok', 'outcome-unknown'],
  ['outer response error', {error:'network',data:{ok:true}}, 'ok', 'outcome-unknown'],
  ['unsupported receipt field', {data:{delivery_confirmed:true}}, 'delivery_confirmed', 'outcome-unknown'],
]) {
  test(label + ' is never verified delivery or ticket persistence',async()=>{
    let count=0;
    const receipt=await observeAppEmailRequest(async()=>{count++;return response;},field);
    assert.deepEqual(receipt,{kind:expected,deliveryConfirmed:false,autoRetry:false});
    assert.equal(count,1);
  });
}
test('support and staff badge email callers use guarded legacy observation rather than false receipt claims',()=>{
  for(const path of ['src/pages/NameTags.jsx','src/components/safe/StaffBadgeCreator.jsx','src/components/help/SupportTickets.jsx','src/components/help/TechSupportForm.jsx']){
    const source=readFileSync(new URL('../'+path,import.meta.url),'utf8');
    assert.match(source,/useLegacyEmailOperation\(\)/,path);
    assert.match(source,/\.blocked\(/,path);
    assert.match(source,/role="status"/,path);
    assert.doesNotMatch(source,/Name tag emailed to|Technical support request sent|Your ticket is in the queue/,path);
  }
  const hook=readFileSync(new URL('../src/lib/useLegacyEmailOperation.js',import.meta.url),'utf8');
  assert.match(hook,/inFlight\.current \|\| attempted\.current\.has\(key\)/);
  assert.ok(hook.indexOf('attempted.current.add(key)')<hook.indexOf('await observeAppEmailRequest'));
});
