import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readMySupportTickets } from '../src/lib/supportTicketRead.js';
const scope={id:'actor-1',tenantId:'tenant-1',role:'Support Worker'};
const user={id:scope.id,tenant_id:scope.tenantId,role:scope.role,email:'worker@example.invalid',account_status:'Active',access_approved:true};
const row={id:'ticket-1',tenant_id:scope.tenantId,created_by_id:scope.id,requested_email:user.email};
const fixture=(items=[row],users=[user,user],pageExtra={})=>{
  const calls=[];
  return {calls,client:{auth:{me:async()=>{calls.push('auth');return users.shift();}},entities:{HelpDeskTicket:{filter:async(...args)=>{calls.push(args);return {items,has_more:false,...pageExtra};}}}}};
};
test('exact requester, tenant and stable actor with fresh auth before and after scoped list',async()=>{
  const f=fixture();
  assert.deepEqual(await readMySupportTickets(f.client,scope,()=>scope),{items:[row],hasMore:false});
  assert.deepEqual(f.calls,['auth',[{tenant_id:'tenant-1',requested_email:user.email},{sort:'-created_date',limit:30}],'auth']);
});
for(const [name,items,users,extra] of [
 ['wrong tenant',[{...row,tenant_id:'other'}]],['wrong creator',[{...row,created_by_id:'other'}]],
 ['missing legacy creator',[{...row,created_by_id:undefined}]],['wrong email',[{...row,requested_email:'other@example.invalid'}]],
 ['duplicate',[row,row]],['invalid ID',[{...row,id:''}]],['blocked actor',[row],[{...user,access_approved:false}]],
 ['suspended after read',[row],[user,{...user,account_status:'Suspended'}]],
 ['switched tenant after read',[row],[user,{...user,tenant_id:'other'}]],
 ['changed email after read',[row],[user,{...user,email:'different@example.invalid'}]],
 ['incomplete page',[row],undefined,{has_more:true}],['error page',[row],undefined,{error:'denied'}],
 ['too many rows',Array.from({length:31},(_,i)=>({...row,id:'row-'+i}))],
]) test(name+' withheld rather than displaying data',async()=>{
 const f=fixture(items,users??[user,user],extra);
 await assert.rejects(readMySupportTickets(f.client,scope,()=>scope));
});
test('scope switched during read does not return old data',async()=>{
 const f=fixture();let count=0;
 await assert.rejects(readMySupportTickets(f.client,scope,()=>++count<=2?scope:{...scope,id:'other'}));
});
test('valid partial page shows bounded count, not total',async()=>{
 const f=fixture([row],[user,user],{has_more:true,next_cursor:'opaque'});
 assert.equal((await readMySupportTickets(f.client,scope,()=>scope)).hasMore,true);
});
test('support view guards stale render and late response, does not directly query by email',()=>{
 const s=readFileSync(new URL('../src/components/help/SupportTickets.jsx',import.meta.url),'utf8');
 assert.match(s,/sameActor\(scope, listing\?\.scope\)/);
 assert.match(s,/token === generation\.current/);
 assert.match(s,/generation\.current\+\+/);
 assert.doesNotMatch(s,/HelpDeskTicket\.filter/);
});

test('context email mismatch before listing prevents request',async()=>{
 const f=fixture();
 await assert.rejects(readMySupportTickets(f.client,scope,()=>scope,'other@example.invalid'));
 assert.deepEqual(f.calls,['auth']);
});
