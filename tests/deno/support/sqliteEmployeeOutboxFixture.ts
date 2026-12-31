// TEST-ONLY isolated SQLite proof. Never import into a frontend, hosted endpoint,
// or live data/provider adapter. All authority and provider results are synthetic.
import { DatabaseSync } from 'node:sqlite';
import type {StagedDispatchAdapter} from '../../../base44/shared/employeeCommunicationOutboxCandidate.ts';
type Prepared=Parameters<StagedDispatchAdapter['persistIntentAndReserve']>[0];
export type Binding=Parameters<StagedDispatchAdapter['independentRead']>[0];
type Outcome=Parameters<StagedDispatchAdapter['recordOutcome']>[0];
type Row=NonNullable<ReturnType<ReturnType<DatabaseSync['prepare']>['get']>>;
export const NOW=1_000_000;
export const REQUEST={action:'email-copy',command_key:'synthetic-key',subject:'Synthetic subject',body:'Synthetic body',recipient_ids:['synthetic-recipient']};
export const ACTOR='synthetic-actor', TENANT='synthetic-tenant', EMAIL='synthetic@example.invalid';
const LAB_MARKER='synthetic outbox proof only';
const sql=`
CREATE TABLE primary_intent(
 id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, actor_id TEXT NOT NULL, command_key TEXT NOT NULL,
 fingerprint TEXT NOT NULL, action TEXT NOT NULL CHECK(action='email-copy'), subject TEXT NOT NULL, body TEXT NOT NULL,
 recipient_ids TEXT NOT NULL, recipient_emails TEXT NOT NULL, persisted_at INTEGER NOT NULL,
 UNIQUE(tenant_id,actor_id,command_key), UNIQUE(id,tenant_id,actor_id,command_key,fingerprint));
CREATE TABLE reservation(
 id TEXT PRIMARY KEY, primary_id TEXT NOT NULL UNIQUE, tenant_id TEXT NOT NULL, actor_id TEXT NOT NULL,
 command_key TEXT NOT NULL, fingerprint TEXT NOT NULL, reserved_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('reserved','consumed')), attempt_id TEXT UNIQUE,
 CHECK(expires_at>reserved_at AND expires_at-reserved_at<=300000),
 CHECK((state='reserved' AND attempt_id IS NULL) OR (state='consumed' AND attempt_id IS NOT NULL)),
 UNIQUE(tenant_id,actor_id,command_key),
 UNIQUE(id,primary_id,tenant_id,actor_id,command_key,fingerprint,attempt_id),
 FOREIGN KEY(primary_id,tenant_id,actor_id,command_key,fingerprint)
 REFERENCES primary_intent(id,tenant_id,actor_id,command_key,fingerprint));
CREATE TABLE provider_attempt(
 id INTEGER PRIMARY KEY, reservation_id TEXT NOT NULL, primary_id TEXT NOT NULL, tenant_id TEXT NOT NULL,
 actor_id TEXT NOT NULL, command_key TEXT NOT NULL, fingerprint TEXT NOT NULL, attempt_id TEXT NOT NULL,
 FOREIGN KEY(reservation_id,primary_id,tenant_id,actor_id,command_key,fingerprint,attempt_id)
 REFERENCES reservation(id,primary_id,tenant_id,actor_id,command_key,fingerprint,attempt_id));
CREATE TABLE outcome(
 reservation_id TEXT PRIMARY KEY, primary_id TEXT NOT NULL, tenant_id TEXT NOT NULL, actor_id TEXT NOT NULL,
 command_key TEXT NOT NULL, fingerprint TEXT NOT NULL, attempt_id TEXT NOT NULL UNIQUE,
 outcome TEXT NOT NULL CHECK(outcome IN ('accepted','rejected','unknown')), receipt_id TEXT NOT NULL,
 CHECK((outcome='accepted' AND length(receipt_id)>0) OR (outcome!='accepted' AND receipt_id='')),
 FOREIGN KEY(reservation_id,primary_id,tenant_id,actor_id,command_key,fingerprint,attempt_id)
 REFERENCES reservation(id,primary_id,tenant_id,actor_id,command_key,fingerprint,attempt_id));
`;
function dbAt(dir:string,initialize=false) {
 if(Deno.readTextFileSync(dir+'/lab-marker')!==LAB_MARKER)throw Error('Not an isolated synthetic lab');
 const db=new DatabaseSync(dir+'/fixture.sqlite');
 db.exec('PRAGMA busy_timeout=10000; PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL;');
 if(initialize)db.exec('PRAGMA journal_mode=WAL;'+sql);
 return db;
}
export function initializeLab(dir:string) {
 Deno.writeTextFileSync(dir+'/lab-marker',LAB_MARKER,{createNew:true});
 const db=dbAt(dir,true);db.close();
}
function txn<T>(db:DatabaseSync,body:()=>T):T {
 db.exec('BEGIN IMMEDIATE');
 try {const result=body();db.exec('COMMIT');return result;}
 catch(error){try{db.exec('ROLLBACK');}catch{/* original error */}throw error;}
}
const where='r.tenant_id=? AND r.actor_id=? AND r.command_key=? AND r.fingerprint=? AND r.primary_id=? AND r.id=?';
const params=(b:Binding)=>[b.tenant_id,b.actor_id,b.command_key,b.fingerprint,b.primary_id,b.reservation_id] as const;
const fields=(r:Row)=>({tenant_id:r.tenant_id,actor_id:r.actor_id,command_key:r.command_key,fingerprint:r.fingerprint,primary_id:r.primary_id,reservation_id:r.id});
const exact=(db:DatabaseSync,b:Binding)=>db.prepare('SELECT r.* FROM reservation r WHERE '+where).get(...params(b));
const newId=(prefix:string)=>prefix+'-'+crypto.randomUUID();
// Test-only independent connection that keeps a genuine SQLite write lock.
export function holdWriteLock(dir:string) {
 const db=dbAt(dir);
 db.exec('BEGIN IMMEDIATE');
 return ()=>{try{db.exec('ROLLBACK');}finally{db.close();}};
}
// Defer one deliberately invalid synthetic FK until COMMIT. SQLite itself,
// not a stubbed write result, rejects the commit; txn rolls everything back.
function rejectCommit(db:DatabaseSync) {
 db.exec('PRAGMA defer_foreign_keys=ON');
 db.prepare("INSERT INTO outcome VALUES(?,?,?,?,?,?,?,'unknown','')").run('missing-reservation','missing-primary','synthetic-tenant','synthetic-actor','missing-key','missing-fingerprint','missing-attempt');
}
export function snapshot(dir:string){
 const db=dbAt(dir);try{
  return {
   primary:db.prepare('SELECT * FROM primary_intent ORDER BY id').all(),
   reservations:db.prepare('SELECT * FROM reservation ORDER BY id').all(),
   attempts:db.prepare('SELECT * FROM provider_attempt ORDER BY id').all(),
   outcomes:db.prepare('SELECT * FROM outcome ORDER BY reservation_id').all(),
   integrity:db.prepare('PRAGMA integrity_check').get()?.integrity_check,
   foreignKeyViolations:db.prepare('PRAGMA foreign_key_check').all(),
  };
 }finally{db.close();}
}
type Options={fault?:string;tenant?:string;actor?:string;clock?:()=>number;shortBusyTimeout?:boolean;crash?:(code:number)=>never};
export function createSqliteFixture(dir:string,options:Options={}){
 const writer=dbAt(dir),reader=dbAt(dir);
 if(options.shortBusyTimeout)writer.exec('PRAGMA busy_timeout=25');
 const fault=options.fault||'',clock=options.clock||(()=>NOW);
 const actor=options.actor||ACTOR,tenant=options.tenant||TENANT;
 let resolves=0;
 function failAt(stage:string){
  if(fault==='throw-'+stage)throw Error('synthetic lost/error '+stage);
  if(fault==='crash-'+stage){if(!options.crash)throw Error('crash mode requires subprocess');options.crash(71);}
 }
 const adapter:StagedDispatchAdapter={
  async resolveAuthority(){
   resolves++;
   return {actor:{source:'authenticated-server',id:actor,tenant_id:tenant,active:true,approved:true,
    dispatch_grant_verified:!(fault==='revoke-before-consume'&&resolves>1)&&!(fault==='revoke-after-consume'&&resolves>2)},
    recipients:[{source:'server-recipient-resolution',id:'synthetic-recipient',tenant_id:fault==='foreign-recipient'?'synthetic-foreign':tenant,active:true,grant_verified:true,email:EMAIL}]};
  },
  async persistIntentAndReserve(input:Prepared){
   // SQLite UNIQUE constraint + one actual db transaction, not count-then-create.
   const result=txn(writer,()=>{
    const prior=writer.prepare('SELECT id FROM primary_intent WHERE tenant_id=? AND actor_id=? AND command_key=?').get(input.tenantId,input.actorId,input.intent.command_key);
    if(prior)return {source:'transactional-intent-reservation',state:'existing'};
    const primaryId=newId('primary'),reservationId=newId('reservation'),now=clock();
    writer.prepare('INSERT INTO primary_intent VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(primaryId,input.tenantId,input.actorId,input.intent.command_key,input.fingerprint,input.intent.action,input.intent.subject,input.intent.body,JSON.stringify(input.intent.recipient_ids),JSON.stringify(input.emails),now);
    failAt('after-primary');
    writer.prepare("INSERT INTO reservation VALUES(?,?,?,?,?,?,?,?,'reserved',NULL)").run(reservationId,primaryId,input.tenantId,input.actorId,input.intent.command_key,input.fingerprint,now,now+2000);
    if(fault==='commit-persist-fails')rejectCommit(writer);
    return {source:'transactional-intent-reservation',state:'created',tenant_id:input.tenantId,actor_id:input.actorId,command_key:input.intent.command_key,fingerprint:input.fingerprint,primary_id:primaryId,reservation_id:reservationId};
   });
   failAt('after-persist');
   return result;
  },
  async independentRead(binding){
   // Independent connection; exact joined persisted binding, not request echo.
   const r=reader.prepare('SELECT r.*,p.action,p.subject,p.body,p.recipient_ids,p.recipient_emails,p.persisted_at FROM reservation r JOIN primary_intent p ON p.id=r.primary_id WHERE '+where).get(...params(binding));
   if(!r)return null;
   return {primary:{source:'independent-storage-read',id:r.primary_id,tenant_id:r.tenant_id,author_id:r.actor_id,
    command_key:r.command_key,action:r.action,subject:r.subject,body:r.body,recipient_ids:JSON.parse(String(r.recipient_ids)),recipient_emails:JSON.parse(String(r.recipient_emails)),persisted_at:r.persisted_at},
    reservation:{source:'verified-durable-atomic-reservation',...fields(r),id:r.id,state:r.state,consumed:r.state==='consumed',reserved_at:r.reserved_at,expires_at:r.expires_at}};
  },
  async atomicallyConsume(binding){
   const attempt=newId('attempt'),now=clock();
   const result=txn(writer,()=>{
    const changed=writer.prepare("UPDATE reservation AS r SET state='consumed',attempt_id=? WHERE "+where+" AND state='reserved' AND attempt_id IS NULL AND reserved_at<=? AND expires_at>?").run(attempt,...params(binding),now,now);
    if(Number(changed.changes)!==1)return {state:'refused'};
    const r=exact(writer,binding);if(!r)throw Error('consumption row missing');
    if(fault==='commit-consume-fails')rejectCommit(writer);
    return {source:'verified-atomic-consumption',...fields(r),state:r.state,attempt_id:r.attempt_id};
   });
   failAt('after-consume');
   return result;
  },
  async independentConsumed(binding,attemptId){
   const r=exact(reader,binding);
   if(!r||r.state!=='consumed'||r.attempt_id!==attemptId)return null;
   return {source:'independent-consumption-read',...fields(r),state:r.state,attempt_id:r.attempt_id};
  },
  async send(intent,emails,key,attemptId){
   // Synthetic provider only: separately committed append-only attempt journal.
   // Deliberately no uniqueness guard here, so tests detect duplicate invocations.
   const r=reader.prepare("SELECT r.*,p.action,p.subject,p.body,p.recipient_ids,p.recipient_emails FROM reservation r JOIN primary_intent p ON p.id=r.primary_id WHERE r.fingerprint=? AND r.attempt_id=? AND r.state='consumed'").get(key,attemptId);
   if(!r||r.tenant_id!==tenant||r.actor_id!==actor||r.command_key!==intent.command_key||r.action!==intent.action||r.subject!==intent.subject||r.body!==intent.body||r.recipient_ids!==JSON.stringify(intent.recipient_ids)||r.recipient_emails!==JSON.stringify(emails))throw Error('unbound synthetic attempt');
   const logged=txn(writer,()=>writer.prepare('INSERT INTO provider_attempt(reservation_id,primary_id,tenant_id,actor_id,command_key,fingerprint,attempt_id) SELECT id,primary_id,tenant_id,actor_id,command_key,fingerprint,attempt_id FROM reservation WHERE id=? AND attempt_id=? AND state=\'consumed\'').run(r.id,attemptId));
   if(Number(logged.changes)!==1)throw Error('synthetic provider attempt not persisted');
   failAt('after-provider');
   if(fault==='provider-rejected')return {source:'verified-provider-response',status:'rejected',definitive:true};
   return {source:'verified-provider-response',status:'accepted',receipt_id:'receipt-'+attemptId};
  },
  async recordOutcome(record:Outcome){
   txn(writer,()=>{
    const r=writer.prepare("INSERT INTO outcome SELECT id,primary_id,tenant_id,actor_id,command_key,fingerprint,attempt_id,?,? FROM reservation r WHERE "+where+" AND r.state='consumed' AND r.attempt_id=? AND (SELECT COUNT(*) FROM provider_attempt a WHERE a.reservation_id=r.id AND a.attempt_id=r.attempt_id)=1").run(record.outcome,record.receipt_id,...params(record),record.attempt_id);
    if(Number(r.changes)!==1)throw Error('unbound outcome');
    if(fault==='commit-outcome-fails')rejectCommit(writer);
   });
   failAt('after-outcome');
  },
  async independentOutcome(binding,attemptId){
   const r=reader.prepare("SELECT o.* FROM outcome o JOIN reservation r ON r.id=o.reservation_id WHERE "+where+" AND r.state='consumed' AND o.attempt_id=?").get(...params(binding),attemptId);
   return r?{source:'independent-outcome-read',...r}:null;
  }
 };
 return {adapter,close(){reader.close();writer.close();}};
}
