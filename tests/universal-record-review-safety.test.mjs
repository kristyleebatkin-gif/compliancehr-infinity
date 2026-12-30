import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reviewRecordSignals } from '../src/lib/recordIntelligenceReview.js';
const source=readFileSync(new URL('../src/components/operations/UniversalRecordIntelligenceRoutingSuite.jsx',import.meta.url),'utf8');
const signals=[{id:'incident',keywords:['incident','fall'],label:'Incident',routeTo:'Review'},{id:'goal',keywords:['goal','progress'],label:'Goal',routeTo:'Review'}];
test('keyword detector matches supplied text only, does not declare a fact or execute a side effect',()=>{
  assert.deepEqual(reviewRecordSignals(signals,'','').map(s=>s.detected),[false,false]);
  assert.deepEqual(reviewRecordSignals(signals,'No incident reported','Goal discussed').map(s=>s.matches),[['incident'],['goal']]);
  assert.deepEqual(reviewRecordSignals(signals,'','No keywords').map(s=>s.detected),[false,false]);
  assert.deepEqual(signals[0].keywords,['incident','fall']);
});
test('legacy universal route has no direct entity reads, writes, uploads, external sends or exports',()=>{
  assert.doesNotMatch(source,/base44\.|\.entities\.|UploadPrivateFile|exportUniversalData|goal_note_created|\.create\(|\.update\(|\.delete\(|localStorage|sessionStorage|navigator\.clipboard/);
  assert.match(source,/Review only · no automatic writes or exports/);
  assert.match(source,/No record or follow-up has been saved, sent or linked/);
  assert.doesNotMatch(source,/Jordan Taylor|consent_verified: true|pItems\[0\]|Record Saved & Routed|Routing Complete/i);
});
test('existing record catalogue and incident/goal/communications destinations are retained, navigation is role filtered',()=>{
  assert.match(source,/UNIVERSAL_28_RECORD_TYPES/);
  assert.match(source,/EXTRACTION_18_SIGNALS/);
  assert.match(source,/RECORD_LINKS\.filter\(link => can\(link.key\)\)/);
  for (const path of ['/incidents/submit','/risks/submit','/communications','/goals','/rostering','/documents']) assert.ok(source.includes(path),path);
  assert.match(source,/No match does not establish safety/);
  assert.match(source,/Opening another workspace does not transfer or save this draft/);
  assert.match(source,/recordForm\.subject, recordForm\.content\)/);
});

import { createRequire } from 'node:module';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act as legacyAct, Simulate } from 'react-dom/test-utils';
import { JSDOM } from 'jsdom';
import ts from 'typescript';
import { actorScope } from '../src/lib/workflowUiReceipts.js';
const require=createRequire(import.meta.url), act=React.act||legacyAct;
test('rendered review preview starts blank, reviews only draft text, clears on actor change and respects role links',async t=>{
  const dom=new JSDOM('<div id="root"></div>',{url:'https://synthetic.example.test'});
  const keys=['window','document','IS_REACT_ACT_ENVIRONMENT'];
  const previous=Object.fromEntries(keys.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  for(const [k,v] of Object.entries({window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true})) Object.defineProperty(globalThis,k,{configurable:true,writable:true,value:v});
  const container=document.getElementById('root'),root=createRoot(container);
  t.after(async()=>{await act(async()=>root.unmount());dom.window.close();for(const k of keys)previous[k]?Object.defineProperty(globalThis,k,previous[k]):delete globalThis[k];});
  let user={id:'synthetic-a',tenant_id:'tenant-a',role:'Support Worker',access_approved:true,account_status:'Active'};
  let allowed=new Set(['communications','incidents']);
  const mocks={
    '@/lib/useRole':{useRole:()=>({user,can:key=>allowed.has(key)})},
    '@/lib/workflowUiReceipts':{actorScope},
    '@/lib/recordIntelligenceReview':{reviewRecordSignals},
    '@/components/ui/button':{Button:({asChild,children,variant,size,...props})=>asChild?children:React.createElement('button',props,children)},
    '@/components/ui/badge':{Badge:({children})=>React.createElement('span',null,children)},
    '@/components/ui/input':{Input:props=>React.createElement('input',props)},
    '@/components/ui/textarea':{Textarea:props=>React.createElement('textarea',props)},
    '@/components/ui/label':{Label:props=>React.createElement('label',props)},
    'react-router-dom':{Link:({to,children,...props})=>React.createElement('a',{href:to,...props},children)},
    'lucide-react':new Proxy({},{get:()=>()=>null}),
  };
  const js=ts.transpileModule(source,{fileName:'UniversalRecordIntelligenceRoutingSuite.jsx',compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
  const mod={exports:{}};
  Function('require','module','exports',js)(name=>Object.hasOwn(mocks,name)?mocks[name]:name==='react'?React:require(name),mod,mod.exports);
  const render=()=>act(async()=>root.render(React.createElement(mod.exports.default)));
  const button=text=>[...container.querySelectorAll('button')].find(b=>b.textContent===text);
  await render();
  assert.equal(container.querySelector('#uri-narrative').value,'');
  assert.equal(container.querySelector('#uri-record-participant_name').value,'');
  assert.equal(button('Review keyword matches').disabled,true);
  assert.ok(container.querySelector('a[href="/incidents/submit"]'));
  assert.equal(container.querySelector('a[href="/goals"]'),null);
  const narrative=container.querySelector('#uri-narrative');
  await act(async()=>{narrative.value='Synthetic note: no incident, goal discussed.';Simulate.change(narrative);});
  assert.equal(button('Review keyword matches').disabled,false);
  assert.match(container.textContent,/Review suggested/);
  await act(async()=>button('Review keyword matches').click());
  assert.match(container.querySelector('[role=status]').textContent,/No record or follow-up has been saved/);
  await act(async()=>button('Call draft').click());
  assert.equal(container.querySelector('#uri-call-summary').value,'');
  await act(async()=>button('Exports & privacy').click());
  assert.match(container.textContent,/not available from this preview/);
  assert.equal(container.querySelector('input[type=file]'),null);
  user={...user,id:'synthetic-b',tenant_id:'tenant-b'};allowed=new Set(['goals']);
  await render();
  assert.equal(container.querySelector('#uri-narrative').value,'');
  assert.equal(container.querySelector('a[href="/incidents/submit"]'),null);
  assert.ok(container.querySelector('a[href="/goals"]'));
  user={...user,access_approved:false};await render();
  assert.match(container.querySelector('[role=alert]').textContent,/active, approved workspace/);
});
