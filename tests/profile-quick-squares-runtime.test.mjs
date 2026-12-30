import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act as legacyAct } from 'react-dom/test-utils';
import { JSDOM } from 'jsdom';
import ts from 'typescript';
import * as rosterSafety from '../src/lib/legacyRosterUiSafety.js';
import { safeUrl } from '../src/lib/safeUrl.js';

const require=createRequire(import.meta.url), act=React.act||legacyAct;
const employee={id:'employee-a',tenant_id:'tenant-a',role:'Employee',account_status:'Active',access_approved:true,email:'employee@example.test'};
const admin={...employee,id:'admin-a',role:'Provider Administrator'};
const staff={id:'profile-a',tenant_id:'tenant-a',full_name:'Synthetic staff',email:employee.email,emergency_contact:'Synthetic emergency contact'};
const person={id:'participant-a',tenant_id:'tenant-a',full_name:'Synthetic participant',email:'participant@example.test'};
const participant={...employee,id:'participant-user',role:'Participant',email:person.email,personal_participant_profile_id:person.id};
const shift={id:'shift-a',tenant_id:'tenant-a',staff_profile_id:staff.id,participant_id:person.id,date:'2026-12-23',status:'Scheduled',start_time:'08:00',end_time:'10:00'};
const page=items=>({items,has_more:false,next_cursor:null});
const Section=({children,title})=>React.createElement('section',null,React.createElement('h2',null,title),children);
const Button=({children,size,variant,...props})=>React.createElement('button',props,children);
function harness(t,{actor=employee,profile=staff,kind='staff',personal=true}={}) {
  const dom=new JSDOM('<div id="root"></div>',{url:'https://synthetic.example.test'});
  const keys=['window','document','IS_REACT_ACT_ENVIRONMENT'];
  const previous=Object.fromEntries(keys.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  for(const [k,v] of Object.entries({window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true})) Object.defineProperty(globalThis,k,{configurable:true,writable:true,value:v});
  const container=document.getElementById('root'),root=createRoot(container);
  t.after(async()=>{await act(async()=>root.unmount());dom.window.close();for(const k of keys)previous[k]?Object.defineProperty(globalThis,k,previous[k]):delete globalThis[k];});
  let current=actor,subject=profile,own=personal,currentKind=kind,roster=async()=>({data:page([shift])}),availability=async()=>({items:[],staff:{id:profile.id}});
  const direct=new Map(),calls=[],queries=new Map(),states=new Map(),opened=[];
  dom.window.open=(...args)=>opened.push(args);
  const base44={
    functions:{invoke:async(name,body)=>{calls.push({name,body});return roster();}},
    entities:new Proxy({},{get:(_t,entity)=>({filter:async(filter,options)=>{calls.push({entity,filter,options});const read=direct.get(entity);return read ? read() : page([]);}})}),
    integrations:{Core:{CreateFileSignedUrl:async()=>({signed_url:'https://synthetic.example.test/signed'})}},
  };
  const mocks={
    '@/api/base44Client':{base44,getClientTenantContext:()=>({user:current})},
    '@/lib/useRole':{useRole:()=>({user:current})},
    '@/lib/legacyRosterUiSafety':rosterSafety,
    '@/lib/safeUrl':{safeUrl},
    '@/lib/workforceClient':{workforce:async(name,args)=>{calls.push({name,args});return availability();}},
    '@tanstack/react-query':{useQuery:options=>{queries.set(options.queryKey[0],options);return states.get(options.queryKey[0])||{isPending:true};}},
    'lucide-react':new Proxy({},{get:()=>()=>null}),
    '@/components/ui/button':{Button},
    '@/components/profile/EmployeeProfileSection':Section,
    '@/components/rostering/MyAvailability':()=>React.createElement('span',null,'My Availability component'),
  };
  const source=readFileSync(new URL('../src/components/profile/ProfileQuickSquares.jsx',import.meta.url),'utf8');
  const js=ts.transpileModule(source,{fileName:'ProfileQuickSquares.jsx',compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
  const mod={exports:{}};
  Function('require','module','exports',js)(name=>Object.hasOwn(mocks,name)?mocks[name]:name==='react'?React:require(name),mod,mod.exports);
  return {
    container,calls,opened,queries,scope:mod.exports.profileQuickScope,
    render:async()=>act(async()=>root.render(React.createElement(mod.exports.default,{profile:subject,kind:currentKind,personal:own}))),
    setUser:value=>{current=value;},setSubject:value=>{subject=value;},
    setRoster:fn=>{roster=fn;},setAvailability:fn=>{availability=fn;},setDirect:(entity,fn)=>direct.set(entity,fn),
    setState:(key,state)=>states.set('profile-quick-'+key,state),
    query:key=>queries.get('profile-quick-'+key),
  };
}
test('personal employee uses authorised roster API, never falls back to raw register on errors, and scopes every cache',async t=>{
  const h=harness(t);await h.render();
  for(const q of h.queries.values()) {
    assert.ok(q.queryKey.includes(employee.id));assert.ok(q.queryKey.includes(employee.tenant_id));assert.ok(q.queryKey.includes(staff.id));
  }
  assert.equal(h.query('availability').enabled,false);
  assert.match(h.container.textContent,/My Availability component/);
  h.setRoster(async()=>{throw new Error('synthetic backend unavailable');});
  await assert.rejects(h.query('shifts').queryFn(),/synthetic backend unavailable/);
  assert.equal(h.calls.some(c=>c.entity==='Shift'),false);
  assert.deepEqual(h.calls[0].body.tenant_id,employee.tenant_id);
  h.setRoster(async()=>({data:{error:'private backend details',items:[]}}));
  await assert.rejects(h.query('shifts').queryFn(),/could not be confirmed/);
  assert.equal(h.calls.some(c=>c.entity==='Shift'),false);
  h.setState('shifts',{isError:true});await h.render();
  assert.match(h.container.textContent,/Roster unavailable/);assert.doesNotMatch(h.container.textContent,/No linked shifts/);
  h.setRoster(async()=>({data:page([shift])}));
  const result=await h.query('shifts').queryFn();
  h.setState('shifts',{data:result,isError:false});await h.render();
  assert.match(h.container.textContent,/2026-12-23/);
  assert.equal(h.calls.some(c=>c.entity==='Shift'),false);
});
test('non-personal management uses exact schema-backed shift/availability IDs, no name inference, rejects foreign results',async t=>{
  const h=harness(t,{actor:admin,personal:false});await h.render();
  h.setDirect('Shift',async()=>page([shift]));
  const result=await h.query('shifts').queryFn();
  assert.equal(result.items.length,1);
  assert.deepEqual(h.calls[0].filter,{staff_profile_id:staff.id,tenant_id:staff.tenant_id});
  h.setDirect('Shift',async()=>page([{...shift,staff_profile_id:'wrong-person'}]));
  await assert.rejects(h.query('shifts').queryFn(),/could not be confirmed/);
  h.setDirect('Shift',async()=>page([{...shift,tenant_id:'foreign'}]));
  await assert.rejects(h.query('shifts').queryFn(),/could not be confirmed/);
  h.setAvailability(async()=>({items:[{id:'availability-a',tenant_id:staff.tenant_id,staff_profile_id:staff.id,date:'2026-12-24',type:'Available'}],staff:{id:staff.id}}));
  const availability=await h.query('availability').queryFn();assert.equal(availability.items.length,1);
  h.setAvailability(async()=>({items:[],staff:{id:'different'}}));await assert.rejects(h.query('availability').queryFn(),/could not be confirmed/);
  h.setState('shifts',{data:result});h.setState('availability',{data:availability});await h.render();
  assert.match(h.container.textContent,/2026-12-23/);assert.match(h.container.textContent,/2026-12-24/);
  // Preserve the existing legacy native-admin view with an explicit selected profile but no tenant.
  const legacyAdmin={...admin,role:'admin',tenant_id:undefined};
  assert.equal(h.scope(legacyAdmin,staff,'staff',false)?.tenantId,staff.tenant_id);
  assert.equal(h.scope({...legacyAdmin,role:'Platform Owner'},staff,'staff',false),null);
});
test('personal profile mismatch or tenant change cannot show stale contact data or load quick queries',async t=>{
  const h=harness(t,{actor:{...employee,personal_staff_profile_id:'some-other-profile'}});await h.render();
  assert.equal(h.queries.size,0);assert.match(h.container.textContent,/Profile records are unavailable/);
  assert.doesNotMatch(h.container.textContent,/Synthetic emergency contact/);
  h.setUser(employee);await h.render();assert.equal(h.queries.size,6);
  let complete;h.setRoster(()=>new Promise(resolve=>{complete=resolve;}));
  const pending=h.query('shifts').queryFn();
  h.setUser({...employee,id:'other-user',tenant_id:'tenant-b'});await h.render();
  assert.doesNotMatch(h.container.textContent,/Synthetic emergency contact/);
  complete({data:page([shift])});await assert.rejects(pending,/could not be confirmed/);
});
test('participant goal, invoice and emergency plan lookups use stable IDs; unavailable data is not reported empty',async t=>{
  const h=harness(t,{actor:participant,profile:person,kind:'participant'});await h.render();
  const goal={id:'goal-a',tenant_id:person.tenant_id,participant_id:person.id,date:'2026-12-23',goal:'Synthetic goal'};
  const invoice={id:'invoice-a',tenant_id:person.tenant_id,participant_id:person.id,invoice_number:'SYNTHETIC-1',status:'Issued',total:1};
  const plan={id:'plan-a',tenant_id:person.tenant_id,participant_id:person.id,document_type:'Personal Emergency Plan',title:'Synthetic plan',file_url:'https://synthetic.example.test/plan'};
  h.setDirect('ParticipantGoalProgress',async()=>page([goal]));
  h.setDirect('ProviderInvoice',async()=>page([invoice]));
  // The actual allowed document types are Form/Record; reject unapproved types.
  h.setDirect('ParticipantDocument',async()=>page([plan]));await assert.rejects(h.query('emergency-plan').queryFn(),/could not be confirmed/);
  h.setDirect('ParticipantDocument',async()=>page([{...plan,document_type:'Personal Emergency Record'}]));
  h.setDirect('Shift',async()=>page([{...shift,participant_id:person.id}]));
  for(const key of ['shifts','goals','invoices','emergency-plan']) {
    const data=await h.query(key).queryFn();h.setState(key,{data});
  }
  for(const c of h.calls.filter(c=>c.entity)) {
    assert.equal(c.filter.tenant_id,person.tenant_id);
    assert.equal(c.filter.participant_id,person.id);
  }
  await h.render();assert.match(h.container.textContent,/Synthetic goal/);assert.match(h.container.textContent,/SYNTHETIC-1/);assert.match(h.container.textContent,/Open Synthetic plan/);
  const open=()=>[...h.container.querySelectorAll('button')].find(b=>b.textContent.includes('Open Synthetic plan'));
  await act(async()=>open().click());assert.equal(h.opened[0][0],plan.file_url);
  h.setState('emergency-plan',{data:{items:[{...plan,document_type:'Personal Emergency Record',file_url:'javascript:alert(1)'}],more:false}});await h.render();
  await act(async()=>open().click());assert.equal(h.opened.length,1);assert.match(h.container.textContent,/Could not open the plan/);
  for(const key of ['shifts','goals','invoices','emergency-plan','alerts'])h.setState(key,{isError:true});
  await h.render();
  for(const phrase of ['Roster unavailable','Goal progress unavailable','Invoice copies unavailable','Personal emergency plan unavailable','Alerts unavailable'])assert.match(h.container.textContent,new RegExp(phrase));
  assert.doesNotMatch(h.container.textContent,/No linked|No alerts returned/);
});
test('notification results require the current recipient and tenant; partial empty page is not a confirmed absence',async t=>{
  const h=harness(t);await h.render();
  h.setDirect('Notification',async()=>page([{id:'notice-a',tenant_id:staff.tenant_id,recipient_id:'other-user',type:'Notice',message:'Other message'}]));
  await assert.rejects(h.query('alerts').queryFn(),/could not be confirmed/);
  h.setDirect('Notification',async()=>({items:[],has_more:true,next_cursor:'cursor-2'}));
  const data=await h.query('alerts').queryFn();h.setState('alerts',{data});await h.render();
  assert.match(h.container.textContent,/more results may exist/);assert.doesNotMatch(h.container.textContent,/Other message|No alerts returned/);
});
