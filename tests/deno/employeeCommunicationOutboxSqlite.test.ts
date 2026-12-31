import {assert,assertEquals,assertRejects} from 'jsr:@std/assert';
import {runStagedEmployeeEmailCommand} from '../../base44/shared/employeeCommunicationOutboxCandidate.ts';
import {dispatchFingerprint} from '../../base44/shared/employeeCommunicationDispatchContract.ts';
import {initializeLab,createSqliteFixture,snapshot,holdWriteLock,NOW,REQUEST,ACTOR,TENANT,EMAIL,type Binding} from './support/sqliteEmployeeOutboxFixture.ts';
const workerPath=new URL('./support/sqliteEmployeeOutboxWorker.ts',import.meta.url).pathname;
async function lab(fn:(dir:string)=>Promise<void>){
 const dir=await Deno.makeTempDir({prefix:'chr-outbox-lab-'});
 try{initializeLab(dir);await fn(dir);const s=snapshot(dir);assertEquals(s.integrity,'ok');assertEquals(s.foreignKeyViolations,[]);}
 finally{await Deno.remove(dir,{recursive:true});}
}
async function run(dir:string,fault='',request:unknown=REQUEST,tenant=TENANT){
 const f=createSqliteFixture(dir,{fault,tenant});
 try{return await runStagedEmployeeEmailCommand(request,f.adapter,()=>NOW);}
 finally{f.close();}
}
const counts=(dir:string)=>{const s=snapshot(dir);return [s.primary.length,s.reservations.length,s.attempts.length,s.outcomes.length];};
async function prepared(){
 const intent={...REQUEST,action:'email-copy' as const};
 const fingerprint=await dispatchFingerprint(intent,ACTOR,TENANT,[EMAIL]);assert(fingerprint);
 return {intent,actorId:ACTOR,tenantId:TENANT,emails:[EMAIL],fingerprint};
}
async function reserve(dir:string):Promise<Binding>{
 const f=createSqliteFixture(dir);
 try{const row=await f.adapter.persistIntentAndReserve(await prepared());assert(row&&typeof row==='object'&&'state' in row&&row.state==='created');const b=row as Record<string,unknown>;
  assert(typeof b.tenant_id==='string'&&typeof b.actor_id==='string'&&typeof b.command_key==='string'&&typeof b.fingerprint==='string'&&typeof b.primary_id==='string'&&typeof b.reservation_id==='string');
  return {tenant_id:b.tenant_id,actor_id:b.actor_id,command_key:b.command_key,fingerprint:b.fingerprint,primary_id:b.primary_id,reservation_id:b.reservation_id};}
 finally{f.close();}
}
type WorkerSpec={mode?:'run'|'consume';fault?:string;variant?:string;binding?:Binding};
async function children(dir:string,specs:WorkerSpec[]){
 const handles=specs.map((spec,i)=>new Deno.Command(Deno.execPath(),{
  args:['run','--no-config','--no-lock','--no-check','--allow-read='+dir,'--allow-write='+dir,workerPath,dir,'worker-'+i,spec.mode||'run',spec.fault||'',spec.variant||'',JSON.stringify(spec.binding||{})],
  stdout:'piped',stderr:'piped',
 }).spawn());
 const outputs=handles.map(h=>h.output());
 let finished=false;
 try {
  const deadline=Date.now()+15000;
  for(;;){
   const ready=await Promise.all(specs.map(async(_,i)=>{try{await Deno.stat(dir+'/worker-'+i+'.ready');return true;}catch(error){if(error instanceof Deno.errors.NotFound)return false;throw error;}}));
   if(ready.every(Boolean))break;
   if(Date.now()>deadline)throw Error('Worker readiness timeout');
   await new Promise(resolve=>setTimeout(resolve,10));
  }
  await Deno.writeTextFile(dir+'/go','go',{createNew:true});
  // Bounded worker lifetime, no daemon or background task left running.
  let timer:ReturnType<typeof setTimeout>|undefined;
  const result=await Promise.race([Promise.all(outputs),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('Worker completion timeout')),20000);})]).finally(()=>{if(timer!==undefined)clearTimeout(timer);});
  finished=true;
  return result.map(r=>({code:r.code,stdout:new TextDecoder().decode(r.stdout).trim(),stderr:new TextDecoder().decode(r.stderr)}));
 }finally{
  if(!finished){for(const h of handles){try{h.kill('SIGKILL');}catch{/* already exited */}}await Promise.allSettled(outputs);}
 }
}
const success=(results:Awaited<ReturnType<typeof children>>)=>results.map(r=>{assertEquals(r.code,0,r.stderr);return JSON.parse(r.stdout);});
Deno.test('SQLite outbox commits primary, reservation, independent receipt and synthetic attempt; reopen does not resend',()=>lab(async dir=>{
 assertEquals(await run(dir),{state:'provider-accepted-recorded',delivered:false,auto_retry:false});
 assertEquals(counts(dir),[1,1,1,1]);const s=snapshot(dir);
 assertEquals(s.reservations[0].state,'consumed');assertEquals(s.attempts[0].attempt_id,s.reservations[0].attempt_id);assertEquals(s.outcomes[0].attempt_id,s.reservations[0].attempt_id);
 assertEquals((await run(dir)).state,'reconciliation-required');assertEquals(counts(dir),[1,1,1,1]);
}));
Deno.test('SQLite separate processes contend for identical command: one persisted intent and one simulated attempt',()=>lab(async dir=>{
 const results=success(await children(dir,[{},{},{}]));
 assertEquals(results.map(r=>r.state).sort(),['provider-accepted-recorded','reconciliation-required','reconciliation-required']);
 assertEquals(counts(dir),[1,1,1,1]);
}));
Deno.test('SQLite separate processes race changed payload on same command: one wins, other requires reconciliation',()=>lab(async dir=>{
 const results=success(await children(dir,[{},{variant:'changed'}]));
 assertEquals(results.map(r=>r.state).sort(),['provider-accepted-recorded','reconciliation-required']);
 assertEquals(counts(dir),[1,1,1,1]);assert([REQUEST.body,'Different synthetic body'].includes(String(snapshot(dir).primary[0].body)));
}));
Deno.test('SQLite exact scope separates same command keys in different synthetic tenants',()=>lab(async dir=>{
 assertEquals((await run(dir)).state,'provider-accepted-recorded');
 assertEquals((await run(dir,'',REQUEST,'synthetic-tenant-b')).state,'provider-accepted-recorded');
 assertEquals(counts(dir),[2,2,2,2]);assertEquals((await run(dir)).state,'reconciliation-required');assertEquals(counts(dir),[2,2,2,2]);
}));
Deno.test('SQLite transaction rolls back both rows when failure occurs after first insert',()=>lab(async dir=>{
 assertEquals((await run(dir,'throw-after-primary')).state,'reconciliation-required');assertEquals(counts(dir),[0,0,0,0]);
 assertEquals((await run(dir)).state,'provider-accepted-recorded');assertEquals(counts(dir),[1,1,1,1]);
}));
for(const [stage,expected] of [['after-primary',[0,0,0,0]],['after-persist',[1,1,0,0]],['after-consume',[1,1,0,0]],['after-provider',[1,1,1,0]],['after-outcome',[1,1,1,1]]] as const){
 Deno.test('SQLite process exits at '+stage+'; reopened database proves durable boundary',()=>lab(async dir=>{
  const [r]=await children(dir,[{fault:'crash-'+stage}]);assertEquals(r.code,71,r.stderr);
  assertEquals(counts(dir),[...expected]);
  if(stage==='after-primary'){assertEquals((await run(dir)).state,'provider-accepted-recorded');assertEquals(counts(dir),[1,1,1,1]);}
  else{assertEquals((await run(dir)).state,'reconciliation-required');assertEquals(counts(dir),[...expected]);}
  if(stage==='after-consume'||stage==='after-provider'||stage==='after-outcome')assertEquals(snapshot(dir).reservations[0].state,'consumed');
 }));
}
Deno.test('SQLite atomic compare/consume across separate workers grants exactly one matching attempt',()=>lab(async dir=>{
 const binding=await reserve(dir);
 const results=success(await children(dir,[{mode:'consume',binding},{mode:'consume',binding},{mode:'consume',binding}]));
 assertEquals(results.map(r=>r.state).sort(),['consumed','refused','refused']);
 const accepted=results.find(r=>r.state==='consumed');assertEquals(accepted.attempt_id,snapshot(dir).reservations[0].attempt_id);
 assertEquals(counts(dir),[1,1,0,0]);assertEquals((await run(dir)).state,'reconciliation-required');
}));
Deno.test('SQLite compare/consume rejects every wrong binding field and expired lease before write',()=>lab(async dir=>{
 const binding=await reserve(dir);
 const f=createSqliteFixture(dir);
 try{
  for(const k of Object.keys(binding) as (keyof Binding)[]){
   if(!['tenant_id','actor_id','command_key','fingerprint','primary_id','reservation_id'].includes(k))continue;
   const bad={...binding,[k]:'different'};
   assertEquals(await f.adapter.independentRead(bad),null);assertEquals(await f.adapter.atomicallyConsume(bad),{state:'refused'});
  }
 }finally{f.close();}
 const expired=createSqliteFixture(dir,{clock:()=>NOW+2000});
 try{assertEquals(await expired.adapter.atomicallyConsume(binding),{state:'refused'});}
 finally{expired.close();}
 assertEquals(snapshot(dir).reservations[0].state,'reserved');assertEquals(counts(dir),[1,1,0,0]);
}));
Deno.test('SQLite exact outcome binding and append-only constraint prevent forged or overwritten receipts',()=>lab(async dir=>{
 const binding=await reserve(dir);const f=createSqliteFixture(dir);
 try{
  const c=await f.adapter.atomicallyConsume(binding);assert(c&&typeof c==='object'&&'attempt_id' in c&&typeof c.attempt_id==='string');
  const record={...binding,attempt_id:c.attempt_id,outcome:'unknown' as const,receipt_id:''};
  await assertRejects(()=>f.adapter.recordOutcome({...record,tenant_id:'synthetic-wrong'}));
  await assertRejects(()=>f.adapter.recordOutcome({...record,attempt_id:'synthetic-wrong'}));
  await assertRejects(()=>f.adapter.recordOutcome(record));
  const input=await prepared();
  await f.adapter.send(input.intent,input.emails,input.fingerprint,c.attempt_id);
  await f.adapter.recordOutcome(record);
  await assertRejects(()=>f.adapter.recordOutcome({...record,outcome:'accepted',receipt_id:'forged'}));
  assertEquals((await f.adapter.independentOutcome(binding,'synthetic-wrong')),null);
 }finally{f.close();}
 assertEquals(snapshot(dir).outcomes[0].outcome,'unknown');assertEquals(counts(dir),[1,1,1,1]);
}));
for(const [fault,expected] of [['throw-after-persist',[1,1,0,0]],['throw-after-consume',[1,1,0,0]],['throw-after-provider',[1,1,1,1]],['throw-after-outcome',[1,1,1,1]],['revoke-before-consume',[1,1,0,0]],['revoke-after-consume',[1,1,0,0]]] as const){
 Deno.test('SQLite outbox withstands '+fault+' without automatic replay',()=>lab(async dir=>{
  assertEquals((await run(dir,fault)).state,'reconciliation-required');assertEquals(counts(dir),[...expected]);
  assertEquals((await run(dir)).state,'reconciliation-required');assertEquals(counts(dir),[...expected]);
  if(fault==='throw-after-provider')assertEquals(snapshot(dir).outcomes[0].outcome,'unknown');
 }));
}
Deno.test('SQLite definitive rejection recorded without claiming delivery or retry',()=>lab(async dir=>{
 assertEquals(await run(dir,'provider-rejected'),{state:'provider-rejected-recorded',delivered:false,auto_retry:false});
 assertEquals(snapshot(dir).outcomes[0].outcome,'rejected');assertEquals((await run(dir)).state,'reconciliation-required');assertEquals(counts(dir),[1,1,1,1]);
}));
Deno.test('SQLite foreign resolved recipient refused before any persistence',()=>lab(async dir=>{
 assertEquals((await run(dir,'foreign-recipient')).state,'withheld');assertEquals(counts(dir),[0,0,0,0]);
}));

Deno.test('SQLite genuine busy timeout while independent connection holds writer lock fails closed before persistence/provider',()=>lab(async dir=>{
 const f=createSqliteFixture(dir,{shortBusyTimeout:true});const release=holdWriteLock(dir);
 try{
  const input=await prepared();
  await assertRejects(()=>f.adapter.persistIntentAndReserve(input),Error,'locked');
  assertEquals((await runStagedEmployeeEmailCommand(REQUEST,f.adapter,()=>NOW)).state,'reconciliation-required');
 }finally{release();f.close();}
 assertEquals(counts(dir),[0,0,0,0]);
 // Only an independently confirmed clean database permits a fresh fixture command.
 assertEquals((await run(dir)).state,'provider-accepted-recorded');assertEquals(counts(dir),[1,1,1,1]);
}));
Deno.test('SQLite genuine deferred foreign-key COMMIT rejection rolls back primary and reservation without invoking provider',()=>lab(async dir=>{
 const f=createSqliteFixture(dir,{fault:'commit-persist-fails'});
 try{
  const input=await prepared();
  await assertRejects(()=>f.adapter.persistIntentAndReserve(input),Error,'FOREIGN KEY');
  assertEquals((await runStagedEmployeeEmailCommand(REQUEST,f.adapter,()=>NOW)).state,'reconciliation-required');
 }finally{f.close();}
 assertEquals(counts(dir),[0,0,0,0]);
}));
Deno.test('SQLite genuine consume COMMIT rejection rolls back consumption; orchestrator withholds and never invokes provider',()=>lab(async dir=>{
 assertEquals((await run(dir,'commit-consume-fails')).state,'reconciliation-required');
 assertEquals(counts(dir),[1,1,0,0]);assertEquals(snapshot(dir).reservations[0].state,'reserved');
 assertEquals((await run(dir)).state,'reconciliation-required');assertEquals(counts(dir),[1,1,0,0]);
}));
Deno.test('SQLite genuine outcome COMMIT rejection keeps consumed attempt journal but no outcome; reopen never repeats provider',()=>lab(async dir=>{
 assertEquals((await run(dir,'commit-outcome-fails')).state,'reconciliation-required');
 assertEquals(counts(dir),[1,1,1,0]);assertEquals(snapshot(dir).reservations[0].state,'consumed');
 assertEquals((await run(dir)).state,'reconciliation-required');assertEquals(counts(dir),[1,1,1,0]);
}));
