import {assert,assertEquals,assertThrows} from 'jsr:@std/assert';
import {initializeReconciliationLab,fixtureRequest,reconciliationFixture,inspectReconciliation,seedReview,alterFixture,REVIEW_A,REVIEW_B,NOW} from './support/sqliteEmployeeReconciliationFixture.ts';
import {holdWriteLock} from './support/sqliteEmployeeOutboxFixture.ts';
const workerPath=new URL('./support/sqliteEmployeeReconciliationWorker.ts',import.meta.url).pathname;
const flags={delivered:false,auto_retry:false,may_dispatch:false};
const held={state:'withheld',...flags},unknown={state:'reconciliation-required',...flags};
async function lab(fn:(dir:string)=>Promise<void>,original:'absent'|'unknown'|'accepted'='absent'){
 const dir=await Deno.makeTempDir({prefix:'chr-recon-lab-'});
 try{await initializeReconciliationLab(dir,original);await fn(dir);const s=inspectReconciliation(dir);assertEquals(s.integrity,'ok');assertEquals(s.foreignKeyViolations,[]);assertEquals(s.attempts.length,1,'no replay or simulated provider call');assertEquals(s.primary.length,1);assertEquals(s.reservations.length,1);}
 finally{await Deno.remove(dir,{recursive:true});}
}
async function run(dir:string,reviewId=REVIEW_A,options:Parameters<typeof reconciliationFixture>[1]={}){
 const f=reconciliationFixture(dir,options);try{return await f.execute(fixtureRequest(dir),reviewId);}finally{f.close();}
}
const counts=(dir:string)=>{const s=inspectReconciliation(dir);return [s.evidence.length,s.head.revision,s.head.terminal,s.outcomes.length,s.attempts.length];};
type Spec={reviewer:string;reviewId:string;fault?:string};
async function workers(dir:string,specs:Spec[]){
 const handles=specs.map((s,i)=>new Deno.Command(Deno.execPath(),{args:['run','--no-config','--no-lock','--no-check','--allow-read='+dir,'--allow-write='+dir,workerPath,dir,'worker-'+i,s.reviewer,s.reviewId,s.fault||''],stdout:'piped',stderr:'piped'}).spawn());
 const outputs=handles.map(h=>h.output());let finished=false;
 try{
  const deadline=Date.now()+15000;
  for(;;){
   const ready=await Promise.all(specs.map(async(_,i)=>{try{await Deno.stat(dir+'/worker-'+i+'.ready');return true;}catch(e){if(e instanceof Deno.errors.NotFound)return false;throw e;}}));
   if(ready.every(Boolean))break;if(Date.now()>deadline)throw Error('worker readiness timeout');await new Promise(r=>setTimeout(r,10));
  }
  await Deno.writeTextFile(dir+'/go','go',{createNew:true});let timer:ReturnType<typeof setTimeout>|undefined;
  const result=await Promise.race([Promise.all(outputs),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('worker completion timeout')),20000);})]).finally(()=>{if(timer!==undefined)clearTimeout(timer);});
  finished=true;return result.map(r=>({code:r.code,stdout:new TextDecoder().decode(r.stdout).trim(),stderr:new TextDecoder().decode(r.stderr)}));
 }finally{if(!finished){for(const h of handles){try{h.kill('SIGKILL');}catch{/* already exited */}}await Promise.allSettled(outputs);}}
}
const states=(rows:Awaited<ReturnType<typeof workers>>)=>rows.map(r=>{assertEquals(r.code,0,r.stderr);return JSON.parse(r.stdout).state;});
Deno.test('SQLite reconciliation exact independently stored accepted review, original outcome untouched and no provider',()=>lab(async dir=>{
 assertEquals(await run(dir),{state:'provider-accepted-reconciled',...flags});assertEquals(counts(dir),[1,1,1,0,1]);
 const s=inspectReconciliation(dir);assertEquals(s.evidence[0].outcome,'accepted');assertEquals(s.evidence[0].reviewer_id,'reviewer-a');
 assertEquals(await run(dir),held);assertEquals(counts(dir),[1,1,1,0,1]);
}));
Deno.test('SQLite reconciliation definitive rejected review separate from unknown original outcome',()=>lab(async dir=>{
 assertEquals(await run(dir,REVIEW_B,{reviewer:'reviewer-b'}),{state:'provider-rejected-reconciled',...flags});assertEquals(counts(dir),[1,1,1,1,1]);
 assertEquals(inspectReconciliation(dir).outcomes[0].outcome,'unknown');assertEquals(inspectReconciliation(dir).evidence[0].outcome,'rejected');
},'unknown'));
Deno.test('SQLite reconciliation actual separate processes plan same revision conflicting accepted/rejected: exactly one final evidence',()=>lab(async dir=>{
 const result=states(await workers(dir,[{reviewer:'reviewer-a',reviewId:REVIEW_A},{reviewer:'reviewer-b',reviewId:REVIEW_B}]));
 assertEquals(result.filter(s=>s==='reconciliation-required').length,1);
 assertEquals(result.filter(s=>s==='provider-accepted-reconciled'||s==='provider-rejected-reconciled').length,1);
 assertEquals(counts(dir),[1,1,1,0,1]);
}));
Deno.test('SQLite reconciliation actual processes competing unknown/definitive at same revision cannot silently rebase',()=>lab(async dir=>{
 seedReview(dir,{id:'review-unknown',reviewer:'reviewer-c',revision:0,status:'timeout',definitive:false});
 const result=states(await workers(dir,[{reviewer:'reviewer-a',reviewId:REVIEW_A},{reviewer:'reviewer-c',reviewId:'review-unknown'}]));
 assertEquals(result.filter(s=>s==='reconciliation-required').length,1);
 assertEquals(result.filter(s=>s==='provider-accepted-reconciled'||s==='unknown-review-recorded').length,1);
 assertEquals(counts(dir).slice(0,2),[1,1]);
 const s=inspectReconciliation(dir);
 if(s.head.terminal===0){
  const before=s.evidence[0];
  seedReview(dir,{id:'review-new',reviewer:'reviewer-b',revision:1,status:'rejected'});
  assertEquals(await run(dir,'review-new',{reviewer:'reviewer-b'}),{state:'provider-rejected-reconciled',...flags});
  assertEquals(inspectReconciliation(dir).evidence[0],before);assertEquals(counts(dir),[2,2,1,0,1]);
 }else assertEquals(counts(dir),[1,1,1,0,1]);
}));
Deno.test('SQLite reconciliation unknown may append under new exact assignment/review/lookup, prior retained; no reused IDs or stale assignment',()=>lab(async dir=>{
 seedReview(dir,{id:'review-unknown',reviewer:'reviewer-c',revision:0,status:'not-found'});
 assertEquals(await run(dir,'review-unknown',{reviewer:'reviewer-c'}),{state:'unknown-review-recorded',...flags});
 const prior=inspectReconciliation(dir).evidence[0];assertEquals(prior.outcome,'unknown');
 assertEquals(await run(dir),held);assertEquals(await run(dir,'review-unknown',{reviewer:'reviewer-c'}),held);
 seedReview(dir,{id:'duplicate-lookup',reviewer:'reviewer-a',revision:1,lookupId:String(prior.lookup_id)});
 assertEquals(await run(dir,'duplicate-lookup'),held);
 seedReview(dir,{id:'review-final',reviewer:'reviewer-b',revision:1,status:'accepted'});
 assertEquals(await run(dir,'review-final',{reviewer:'reviewer-b'}),{state:'provider-accepted-reconciled',...flags});
 assertEquals(inspectReconciliation(dir).evidence[0],prior);assertEquals(counts(dir),[2,2,1,0,1]);
}));
Deno.test('SQLite reconciliation wrong tenant, reviewer, attempt or caller-supplied authority withheld before writes',()=>lab(async dir=>{
 assertEquals(await run(dir,REVIEW_A,{tenant:'foreign-tenant'}),held);assertEquals(await run(dir,REVIEW_A,{reviewer:'reviewer-b'}),held);
 const f=reconciliationFixture(dir);try{const request=fixtureRequest(dir);assertEquals(await f.execute({...request,attempt_id:'wrong'},REVIEW_A),held);assertEquals(await f.execute({...request,tenant_id:'wrong'},REVIEW_A),held);}finally{f.close();}
 assertEquals(counts(dir),[0,0,0,0,1]);
}));
for(const fault of ['revoke','unapprove','expire-grant','expire-assignment','disable-assignment','change-lookup','change-account','original-final']){
 Deno.test('SQLite reconciliation stored '+fault+' after planning before transaction prevents append',()=>lab(async dir=>{
  const f=reconciliationFixture(dir);try{const prepared=await f.prepare(fixtureRequest(dir),REVIEW_A);assert(prepared);alterFixture(dir,fault);assertEquals(await f.append(prepared),unknown);}finally{f.close();}
  assertEquals(counts(dir),[0,0,0,fault==='original-final'?1:0,1]);
 }));
}
Deno.test('SQLite reconciliation assignment/grant expires with transaction clock before append',()=>lab(async dir=>{
 let clock=NOW;const f=reconciliationFixture(dir,{clock:()=>clock});
 try{const p=await f.prepare(fixtureRequest(dir),REVIEW_A);assert(p);clock=NOW+100000;assertEquals(await f.append(p),unknown);}finally{f.close();}
 assertEquals(counts(dir),[0,0,0,0,1]);
}));
Deno.test('SQLite reconciliation original definitive outcome cannot be rewritten',()=>lab(async dir=>{
 assertEquals(await run(dir),held);assertEquals(counts(dir),[0,0,0,1,1]);assertEquals(inspectReconciliation(dir).outcomes[0].outcome,'accepted');
},'accepted'));
Deno.test('SQLite reconciliation history update/delete and append after terminal refused by actual fixture triggers',()=>lab(async dir=>{
 await run(dir);for(const kind of ['history-update','history-delete','after-final-append'])assertThrows(()=>alterFixture(dir,kind),Error);
 assertEquals(counts(dir),[1,1,1,0,1]);
}));
for(const fault of ['throw-after-append','commit-fails']){
 Deno.test('SQLite reconciliation '+fault+' rolls back both evidence and head revision',()=>lab(async dir=>{
  assertEquals(await run(dir,REVIEW_A,{fault}),unknown);assertEquals(counts(dir),[0,0,0,0,1]);
 }));
}
Deno.test('SQLite reconciliation actual process exit before commit rolls back appended evidence and head',()=>lab(async dir=>{
 const [r]=await workers(dir,[{reviewer:'reviewer-a',reviewId:REVIEW_A,fault:'crash-after-append'}]);assertEquals(r.code,79,r.stderr);assertEquals(counts(dir),[0,0,0,0,1]);
}));
Deno.test('SQLite reconciliation actual process exit after commit persists one scoped historical record; no replay',()=>lab(async dir=>{
 const [r]=await workers(dir,[{reviewer:'reviewer-a',reviewId:REVIEW_A,fault:'crash-after-commit'}]);assertEquals(r.code,79,r.stderr);assertEquals(counts(dir),[1,1,1,0,1]);
 assertEquals(await run(dir),held);const f=reconciliationFixture(dir),other=reconciliationFixture(dir,{reviewer:'reviewer-b'});
 try{const record=f.readOwnEvidence(fixtureRequest(dir),REVIEW_A);assert(record);assertEquals(record.outcome,'accepted');assertEquals(other.readOwnEvidence(fixtureRequest(dir),REVIEW_A),null);}finally{f.close();other.close();}
}));
Deno.test('SQLite reconciliation genuine lock timeout fails closed without any new evidence/attempt',()=>lab(async dir=>{
 const f=reconciliationFixture(dir,{shortBusyTimeout:true});const release=holdWriteLock(dir);
 try{const p=await f.prepare(fixtureRequest(dir),REVIEW_A);assert(p);assertEquals(await f.append(p),unknown);}finally{release();f.close();}
 assertEquals(counts(dir),[0,0,0,0,1]);
}));
for(const fault of ['throw-after-commit','missing-post-read','revoke-after-commit']){
 Deno.test('SQLite reconciliation '+fault+' retains committed evidence but no false confirmation or automatic append',()=>lab(async dir=>{
  assertEquals(await run(dir,REVIEW_A,{fault}),unknown);assertEquals(counts(dir),[1,1,1,0,1]);assertEquals(await run(dir),held);
  if(fault==='revoke-after-commit'){const f=reconciliationFixture(dir);try{assertEquals(f.readOwnEvidence(fixtureRequest(dir),REVIEW_A),null);}finally{f.close();}}
 }));
}

Deno.test('SQLite reconciliation grant/assignment expires immediately before insert after trusted plan evaluation',()=>lab(async dir=>{
 let calls=0;const f=reconciliationFixture(dir,{clock:()=>++calls>=3?NOW+100000:NOW});
 try{const p=await f.prepare(fixtureRequest(dir),REVIEW_A);assert(p);assertEquals(await f.append(p),unknown);}finally{f.close();}
 assertEquals(counts(dir),[0,0,0,0,1]);
}));
Deno.test('SQLite reconciliation changed proposed receipt cannot be appended even with copied valid prepared proof',()=>lab(async dir=>{
 const f=reconciliationFixture(dir);try{const p=await f.prepare(fixtureRequest(dir),REVIEW_A);assert(p);p.planned.evidence.receipt_id='forged';assertEquals(await f.append(p),unknown);}finally{f.close();}
 assertEquals(counts(dir),[0,0,0,0,1]);
}));
Deno.test('SQLite reconciliation subsequent actual append before independent read leaves first confirmation uncertain, historical evidence retained',()=>lab(async dir=>{
 seedReview(dir,{id:'unknown-a',reviewer:'reviewer-c',revision:0,status:'timeout',definitive:false});
 const f=reconciliationFixture(dir,{reviewer:'reviewer-c',afterCommit:async()=>{
  seedReview(dir,{id:'final-b',reviewer:'reviewer-b',revision:1,status:'accepted'});
  assertEquals(await run(dir,'final-b',{reviewer:'reviewer-b'}),{state:'provider-accepted-reconciled',...flags});
 }});
 try{assertEquals(await f.execute(fixtureRequest(dir),'unknown-a'),unknown);const own=f.readOwnEvidence(fixtureRequest(dir),'unknown-a');assert(own);assertEquals(own.outcome,'unknown');}finally{f.close();}
 assertEquals(counts(dir),[2,2,1,0,1]);assertEquals(inspectReconciliation(dir).evidence.map(e=>e.outcome),['unknown','accepted']);
}));
