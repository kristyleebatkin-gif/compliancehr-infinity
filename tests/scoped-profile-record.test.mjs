import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {profileRecordContext,sameProfileContext,profileRecordKey,readScopedProfileRecord} from '../src/lib/scopedProfileRecord.js';
const user={id:'actor-a',tenant_id:'tenant-a',role:'Provider Administrator',email:'admin@example.invalid',account_status:'Active',access_approved:true};
const id='profile-a';
const context=profileRecordContext(user,'Provider Administrator','ParticipantProfile',id);
const row={id,tenant_id:user.tenant_id,email:'participant@example.invalid'};
function fixture({actor=user,items=[row],pageExtra={},links={participantId:id,staffId:id},onFilter}={}){
 const calls=[];
 const dao={filter:async(...args)=>{calls.push(['filter',...args]);onFilter?.();return {items,has_more:false,...pageExtra};}};
 return {calls,client:{auth:{me:async()=>typeof actor==='function'?actor():actor},entities:{ParticipantProfile:dao,StaffProfile:dao}},preparePersonal:async()=>{calls.push(['prepare']);return links;}};
}
function read(f,ctx=context,currentContext=()=>ctx){return readScopedProfileRecord({client:f.client,context:ctx,currentContext,preparePersonal:f.preparePersonal});}
test('manager fresh exact tenant/id profile without mutative self-link call',async()=>{
 const f=fixture();assert.deepEqual(await read(f),row);
 assert.deepEqual(f.calls,[['filter',{tenant_id:'tenant-a',id},{limit:2}]]);
});
const selfUser={...user,role:'Participant',email:row.email};
const selfContext=profileRecordContext(selfUser,'Participant','ParticipantProfile',id);
test('self profile requires exact authenticated link and current email',async()=>{
 const f=fixture({actor:selfUser});
 assert.deepEqual(await read(f,selfContext),row);
 assert.deepEqual(f.calls,[['prepare'],['filter',{tenant_id:'tenant-a',id,email:row.email},{limit:2}]]);
});
for(const [name,opts] of [
 ['wrong tenant',{items:[{...row,tenant_id:'other'}]}],
 ['wrong ID',{items:[{...row,id:'other'}]}],
 ['multiple matches',{items:[row,{...row,id:'other'}]}],
 ['not found',{items:[]}],['partial',{pageExtra:{has_more:true,next_cursor:'cursor'}}],
 ['missing page contract',{pageExtra:{has_more:undefined}}],
 ['suspended account',{actor:{...user,account_status:'Suspended'}}],
 ['changed tenant',{actor:{...user,tenant_id:'other'}}],
 ['changed role',{actor:{...user,role:'Participant'}}],
 ['changed email',{actor:{...user,email:'changed@example.invalid'}}],
])test(name+' withheld',async()=>assert.rejects(read(fixture(opts))));
for(const [name,opts] of [
 ['wrong link',{links:{participantId:'other'}}],['missing link',{links:{participantId:null}}],
 ['conflicting error link',{links:{participantId:id,error:'failed'}}],
 ['foreign email',{items:[{...row,email:'other@example.invalid'}]}],
])test(name+' self read withheld',async()=>assert.rejects(read(fixture({actor:selfUser,...opts}),selfContext)));
test('context changes during read withheld',async()=>{
 let current=context;const f=fixture({onFilter:()=>{current={...context,id:'other'};}});
 await assert.rejects(read(f,context,()=>current));
});
test('cache identity separates tenant, raw role, email and row',()=>{
 for(const other of [{...context,scope:{...context.scope,tenantId:'other'}},{...context,scope:{...context.scope,role:'admin'}},{...context,email:'other@example.invalid'},{...context,id:'other'}]){
  assert.equal(sameProfileContext(context,other),false);assert.notDeepEqual(profileRecordKey(context),profileRecordKey(other));
 }
});
test('unapproved and conflicting tenant contexts invalid; no role expansion',()=>{
 assert.equal(profileRecordContext({...user,access_approved:false},'Provider Administrator','ParticipantProfile',id),null);
 assert.equal(profileRecordContext({...user,data:{tenant_id:'other'}},'Provider Administrator','ParticipantProfile',id),null);
 assert.equal(profileRecordContext(user,'Provider Administrator','User',id),null);
 assert.equal(profileRecordContext({...user,role:'Management'},'Management','StaffProfile',id).mode,'self');
 assert.equal(profileRecordContext({...user,role:'Support Worker'},'Employee','ParticipantProfile',id).mode,'self');
 assert.equal(profileRecordContext({...user,role:'Human Resources Manager'},'Employee','StaffProfile',id).mode,'self');
});
test('active profiles loader uses scoped key and rejects stale cache during fetching',()=>{
 const s=readFileSync(new URL('../src/hooks/useProfileRecord.js',import.meta.url),'utf8');
 assert.match(s,/queryKey: profileRecordKey\(context\)/);
 assert.match(s,/!query.isFetching.*sameProfileContext/);
 assert.match(s,/readScopedProfileRecord/);
 assert.doesNotMatch(s,/page.items\[0\]/);
});
