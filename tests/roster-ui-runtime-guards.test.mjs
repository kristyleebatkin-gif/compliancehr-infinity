import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act as legacyAct } from 'react-dom/test-utils';
import { JSDOM } from 'jsdom';
import ts from 'typescript';
import { format } from 'date-fns';
import * as safe from '../src/lib/legacyRosterUiSafety.js';

const require = createRequire(import.meta.url), act = React.act || legacyAct;
const actor = { id:'synthetic-a', tenant_id:'tenant-a', role:'Employee', account_status:'Active', access_approved:true };
const other = { ...actor, id:'synthetic-b', tenant_id:'tenant-b' };
const today = format(new Date(), 'yyyy-MM-dd');
const scheduled = { id:'synthetic-shift', date:today, status:'Scheduled', staff_confirmation:'Pending', start_time:'08:00', end_time:'10:00' };
const page = items => ({ items, has_more:false, next_cursor:null });
function component(path, mocks) {
  const source=readFileSync(new URL('../'+path,import.meta.url),'utf8');
  const js=ts.transpileModule(source,{fileName:path,compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
  const module={exports:{}};
  Function('require','module','exports',js)(name=>Object.hasOwn(mocks,name)?mocks[name]:name==='react'?React:require(name),module,module.exports);
  return module.exports.default;
}
function setup(t) {
  const dom=new JSDOM('<div id="root"></div>',{url:'https://synthetic.example.test'});
  const keys=['window','document','Event','IS_REACT_ACT_ENVIRONMENT'];
  const previous=Object.fromEntries(keys.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  for(const [k,v] of Object.entries({window:dom.window,document:dom.window.document,Event:dom.window.Event,IS_REACT_ACT_ENVIRONMENT:true})) Object.defineProperty(globalThis,k,{configurable:true,writable:true,value:v});
  const container=document.getElementById('root'), root=createRoot(container);
  t.after(async()=>{await act(async()=>root.unmount());dom.window.close();for(const key of keys)previous[key]?Object.defineProperty(globalThis,key,previous[key]):delete globalThis[key];});
  return {container,render:async(Component,props={})=>act(async()=>root.render(React.createElement(Component,props)))};
}
const buttonMock=({children,variant,...p})=>React.createElement('button',p,children);
const common={'@/lib/legacyRosterUiSafety':safe,'@/components/ui/button':{Button:buttonMock},'@/components/ui/badge':{Badge:({children})=>React.createElement('span',null,children)}};
const card=()=>component('src/components/employee/EmployeeShiftCard.jsx',common);
const selectButton=(container,label)=>[...container.querySelectorAll('button')].find(b=>b.textContent===label);
test('active roster UI suppresses declined start/confirm, while preserving ordinary attendance and finish',async t=>{
  const h=setup(t), Component=card(), calls=[];
  await h.render(Component,{shift:{...scheduled,staff_confirmation:'Declined'},busy:false,onAction:(...a)=>calls.push(a)});
  assert.equal(selectButton(h.container,'Confirm shift'),undefined);
  assert.equal(selectButton(h.container,'Clock in'),undefined);
  assert.match(h.container.textContent,/Declined/);
  await h.render(Component,{shift:scheduled,busy:false,onAction:(...a)=>calls.push(a)});
  await act(async()=>selectButton(h.container,'Confirm shift').click());
  assert.deepEqual(calls,[['confirm',scheduled.id]]);
  assert.ok(selectButton(h.container,'Clock in'));
  await h.render(Component,{shift:{...scheduled,status:'In Progress',staff_confirmation:'Declined'},busy:false,onAction:(...a)=>calls.push(a)});
  await act(async()=>selectButton(h.container,'Clock out').click());
  assert.deepEqual(calls.at(-1),['finish',scheduled.id]);
});
test('legacy roster scope permits approved unlinked legacy account, refuses conflicts and revoked users',()=>{
  assert.deepEqual(safe.legacyRosterUiScope(actor),{userId:actor.id,tenantId:actor.tenant_id,profileId:''});
  assert.equal(safe.legacyRosterUiScope({...actor,access_approved:false}),null);
  assert.equal(safe.legacyRosterUiScope({...actor,data:{tenant_id:'foreign'}}),null);
  assert.equal(safe.legacyRosterUiScope({...actor,role:'admin'}),null);
  assert.equal(safe.legacyRosterUiScope({...actor,personal_staff_profile_id:'a',data:{personal_staff_profile_id:'b'}}),null);
  assert.equal(safe.legacyRosterActionAllowed({...scheduled,action_permissions:[]},'start'),false);
});
test('legacy list/attendance boundary rejects malformed errors, duplicate pages, and stale caller responses',async()=>{
  const scope=safe.legacyRosterUiScope(actor);
  assert.deepEqual(safe.requireLegacyRosterPage(page([])),page([]));
  for(const value of [{error:'private content',items:[]}, {items:[]}, {items:[],has_more:true}, page([{...scheduled,date:'2026-02-30'}]), page([scheduled,scheduled])]) assert.throws(()=>safe.requireLegacyRosterPage(value),/could not be confirmed/);
  assert.throws(()=>safe.requireLegacyRosterPages([page([scheduled]),page([scheduled])]),/could not be confirmed/);
  let current=actor, resolve, calls=[];
  const fake={functions:{invoke:(name,body)=>{calls.push({name,body});return new Promise(r=>resolve=r);}}};
  const pending=safe.invokeLegacyRoster(fake,scope,()=>current,'list',{from:today,to:today});
  assert.equal(calls[0].body.tenant_id,actor.tenant_id);
  current=other;resolve({data:page([scheduled])});
  await assert.rejects(pending,/could not be confirmed/);
  const deny={functions:{invoke:async()=>({data:{error:'private backend details'}})}};
  await assert.rejects(safe.invokeLegacyRoster(deny,scope,()=>actor,'confirm',{shift_id:scheduled.id}),/attendance action could not be confirmed/);
  const okay={functions:{invoke:async()=>({data:{success:true}})}};
  assert.equal((await safe.invokeLegacyRoster(okay,scope,()=>actor,'confirm',{shift_id:scheduled.id})).success,true);
  assert.equal(safe.legacyAttendanceReadback([scheduled],scheduled.id,'confirm'),false);
  assert.equal(safe.legacyAttendanceReadback([{...scheduled,staff_confirmation:'Confirmed'}],scheduled.id,'confirm'),true);
});
function harness(t,kind) {
  const h=setup(t), paths=kind==='full'?'src/components/employee/EmployeeRoster.jsx':'src/components/operations/MyShiftsToday.jsx';
  let current=actor, options, state, response={data:{success:true}}, calls=[];
  const data=items=>kind==='full'?{pages:[page(items)]}:page(items);
  state={data:data([scheduled]),isPending:false,isError:false,hasNextPage:false,refetch:async()=>({data:state.data,isError:false})};
  const Component=component(paths,{
    ...common,
    '@/lib/useRole':{useRole:()=>({user:current})},
    '@/api/base44Client':{getClientTenantContext:()=>({user:current}),base44:{functions:{invoke:async(name,body)=>{calls.push({name,body});return response;}}}},
    '@tanstack/react-query':{useInfiniteQuery:o=>(options=o,state),useQuery:o=>(options=o,state)},
    '@/components/PageHeader':()=>null,
    '@/components/ui/input':{Input:p=>React.createElement('input',p)},
    '@/components/employee/EmployeeParticipantSelect':()=>null,
    '@/components/employee/EmployeeShiftCard':card(),
    'react-router-dom':{Link:({to,children,...p})=>React.createElement('a',{href:to,...p},children)},
    'lucide-react':new Proxy({},{get:()=>()=>null}),
  });
  return {...h,render:()=>h.render(Component),data,calls,setUser:v=>{current=v;},setResponse:v=>{response=v;},setState:v=>{state={...state,...v};},get options(){return options;}};
}
for(const kind of ['full','today']) {
  test(kind+' roster uses exact scoped query, rejects malformed load, and never reports empty when load failed',async t=>{
    const h=harness(t,kind);await h.render();
    assert.ok(h.options.queryKey.includes(actor.id));assert.ok(h.options.queryKey.includes(actor.tenant_id));
    h.setResponse({data:{error:'synthetic private backend detail',items:[]}});
    await assert.rejects(kind==='full'?h.options.queryFn({pageParam:null}):h.options.queryFn(),/roster could not be confirmed/);
    h.setState({data:undefined,isError:true});await h.render();
    assert.match(h.container.querySelector('[role=alert]').textContent,/roster could not be confirmed/);
    assert.doesNotMatch(h.container.textContent,/No shifts/);
    const prior=h.calls.length;h.setUser({...actor,account_status:'Suspended'});await h.render();
    assert.match(h.container.textContent,/Active, approved employee access/);
    assert.equal(h.calls.length,prior);
    h.setUser(other);await h.render();assert.ok(h.options.queryKey.includes(other.tenant_id));assert.ok(!h.options.queryKey.includes(actor.tenant_id));
  });
  test(kind+' roster action needs explicit success and refreshed matching state, retains usable ordinary action',async t=>{
    const h=harness(t,kind),label=kind==='full'?'Confirm shift':'I can do this shift';await h.render();
    h.setResponse({data:{error:'synthetic backend denial'}});await act(async()=>selectButton(h.container,label).click());
    assert.match(h.container.querySelector('[role=alert]').textContent,/attendance action could not be confirmed/);
    h.setResponse({data:{success:true}});await act(async()=>selectButton(h.container,label).click());
    assert.match(h.container.querySelector('[role=alert]').textContent,/attendance action could not be confirmed/);
    const confirmed={...scheduled,staff_confirmation:'Confirmed'};
    h.setState({refetch:async()=>({data:h.data([confirmed]),isError:false})});await h.render();await act(async()=>selectButton(h.container,label).click());
    assert.equal(Boolean(h.container.querySelector('[role=alert]')),false,h.container.querySelector('[role=alert]')?.textContent);
    assert.equal(h.calls.filter(x=>x.body.action==='confirm').length,3);
    h.setState({data:h.data([{...scheduled,staff_confirmation:'Declined',start_time:'88:99'}])});await h.render();
    assert.equal(selectButton(h.container,label),undefined);
    assert.equal(selectButton(h.container,kind==='full'?'Clock in':'Start shift'),undefined);
    assert.match(h.container.textContent,/Declined|declined/);
  });
}
