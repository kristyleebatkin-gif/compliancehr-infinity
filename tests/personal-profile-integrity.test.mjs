import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { personalScope, readPersonalProfileBundle, savePersonalProfileFields } from '../src/lib/personalProfileIntegrity.js';
const user={id:'actor-a',tenant_id:'tenant-a',email:'person@example.invalid',role:'Employee',account_status:'Active',access_approved:true};
const scope=personalScope(user);
const row={id:'staff-a',tenant_id:scope.tenantId,email:scope.email,phone:'old',address:'old-address',change_log:'existing'};
function fixture({auth=user,links={staffId:row.id,participantId:null},pages,updateResponse,onUpdate}={}){
 let saved={...row};const calls=[];
 const dao={filter:async(...args)=>{calls.push(['filter',...args]);return pages?pages.shift():{items:[saved],has_more:false};},
 update:async(id,values)=>{calls.push(['update',id,values]);saved={...saved,...values};onUpdate?.();if(updateResponse instanceof Error)throw updateResponse;return updateResponse??saved;}};
 const client={auth:{me:async()=>typeof auth==='function'?auth():auth},entities:{StaffProfile:dao,ParticipantProfile:dao}};
 return {calls,client,prepare:async()=>links};
}
const base=f=>({client:f.client,prepare:f.prepare,scope,currentScope:()=>scope});
const load=(f,over={})=>readPersonalProfileBundle({...base(f),...over});
const save=(f,over={})=>savePersonalProfileFields({...base(f),entity:'StaffProfile',record:row,draft:{phone:'new',address:'old-address',banking_details:''},makeLog:()=> 'new log',...over});
test('self load only exact stable link plus tenant/email; no fallback query',async()=>{
 const f=fixture();const r=await load(f);assert.equal(r.prof.id,row.id);assert.equal(r.pProf,null);
 assert.deepEqual(f.calls,[['filter',{id:row.id,tenant_id:scope.tenantId,email:scope.email},{limit:2}]]);
});
test('no linked profile is null, no email fallback',async()=>{
 const f=fixture({links:{staffId:null,participantId:null}});assert.equal((await load(f)).prof,null);assert.deepEqual(f.calls,[]);
});
for(const [name,opts] of [
 ['malformed link',{links:{staffId:row.id}}],['mismatched link',{links:{staffId:'other',participantId:null}}],
 ['foreign tenant',{pages:[{items:[{...row,tenant_id:'other'}],has_more:false}]}],
 ['foreign email',{pages:[{items:[{...row,email:'other@example.invalid'}],has_more:false}]}],
 ['duplicate',{pages:[{items:[row,{...row,id:'other'}],has_more:false}]}],
 ['empty',{pages:[{items:[],has_more:false}]}],['partial',{pages:[{items:[row],has_more:true,next_cursor:'cursor'}]}],
 ['suspended',{auth:{...user,account_status:'Suspended'}}],
])test(name+' load withheld',async()=>assert.rejects(load(fixture(opts))));
test('confirmed save updates changed readable fields only and appends exact previous log',async()=>{
 const f=fixture();const r=await save(f);assert.equal(r.kind,'confirmed');assert.deepEqual(r.keys,['phone']);
 assert.deepEqual(f.calls.find(x=>x[0]==='update'),['update',row.id,{phone:'new',change_log:'existing\nnew log'}]);
 assert.equal(f.calls.filter(x=>x[0]==='filter').length,2);
});
for(const [name,opts,over] of [
 ['hidden payroll write',{}, {draft:{banking_details:'new bank'}}],
 ['protected field',{}, {draft:{hourly_rate:'99'}}],['change log injection',{}, {draft:{change_log:'override'}}],
 ['stale changed field',{pages:[{items:[{...row,phone:'changed-by-other'}],has_more:false}]},{}],
 ['stale log',{pages:[{items:[{...row,change_log:'newer'}],has_more:false}]},{}],
 ['wrong link',{links:{staffId:'other',participantId:null}},{}],
 ['wrong tenant',{}, {record:{...row,tenant_id:'other'}}],
 ['cross-account context',{}, {currentScope:()=>({...scope,id:'other'})}],
 ['non-string draft',{}, {draft:{phone:12}}],
])test(name+' no update attempted',async()=>{
 const f=fixture(opts);assert.equal((await save(f,over)).kind,'withheld');
 assert.equal(f.calls.some(x=>x[0]==='update'),false);
});
test('unchanged draft does not write or manufacture evidence',async()=>{const f=fixture();assert.equal((await save(f,{draft:{phone:'old'}})).kind,'unchanged');assert.equal(f.calls.some(x=>x[0]==='update'),false);});
for(const [name,opts] of [
 ['lost response',{updateResponse:new Error('lost')}],['wrong write ID',{updateResponse:{id:'other'}}],
 ['unconfirmed readback',{pages:[{items:[row],has_more:false},{items:[row],has_more:false}]}],
])test(name+' uncertain, exactly one attempt',async()=>{const f=fixture(opts);assert.equal((await save(f)).kind,'uncertain');assert.equal(f.calls.filter(x=>x[0]==='update').length,1);});
test('scope switched after write returns uncertain',async()=>{
 let current=scope;const f=fixture({onUpdate:()=>{current={...scope,id:'other'};}});assert.equal((await save(f,{currentScope:()=>current})).kind,'uncertain');
});
test('MyProfile remounts by verified scope and locks uncertain draft, sync after confirmed primary only',()=>{
 const s=readFileSync(new URL('../src/pages/MyProfile.jsx',import.meta.url),'utf8');
 assert.match(s,/key=\{JSON.stringify\(scope\)\}/);assert.match(s,/heldRef.current=true/);assert.match(s,/savePersonalProfileFields/);
 assert.ok(s.indexOf("result.kind==='uncertain'")<s.indexOf('await syncEmployeeRecord'));
 assert.doesNotMatch(s,/entities\[entityName\]\.update/);
});

test('unreadable prior change log withheld, not overwritten with a fabricated empty log',async()=>{
 const noLog={...row};delete noLog.change_log;
 const f=fixture({pages:[{items:[noLog],has_more:false}]});
 assert.equal((await save(f,{record:noLog})).kind,'withheld');
 assert.equal(f.calls.some(x=>x[0]==='update'),false);
});
test('form freezes attempted draft when held',()=>{
 const s=readFileSync(new URL('../src/components/profile/PersonalProfileForm.jsx',import.meta.url),'utf8');
 assert.equal((s.match(/disabled=\{saving \|\| saveBlocked\}/g)||[]).length,3);
});
