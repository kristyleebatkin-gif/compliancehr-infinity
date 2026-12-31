// Test-only SQLite adapter for the inactive reconciliation policy. Reuses the
// existing outbox lab's real persisted primary, consumption and simulated attempt.
// No external provider query, live auth, endpoint, integration or dispatch.
import {DatabaseSync} from 'node:sqlite';
import {initializeLab,createSqliteFixture,snapshot,NOW,REQUEST,ACTOR,TENANT,EMAIL} from './sqliteEmployeeOutboxFixture.ts';
import {dispatchFingerprint} from '../../../base44/shared/employeeCommunicationDispatchContract.ts';
import {planEmployeeCommunicationReconciliation as plan,confirmEmployeeCommunicationReconciliation as confirm} from '../../../base44/shared/employeeCommunicationReconciliationCandidate.ts';
type Row=NonNullable<ReturnType<ReturnType<DatabaseSync['prepare']>['get']>>;
type Plan=Extract<Awaited<ReturnType<typeof plan>>,{state:'eligible-append-only-review'}>;
type Evidence=Plan['evidence'];
type Prepared={request:unknown;reviewId:string;planned:Plan;history:Row[]};
const flags={delivered:false as const,auto_retry:false as const,may_dispatch:false as const};
const held=()=>({state:'withheld' as const,...flags});
const uncertain=()=>({state:'reconciliation-required' as const,...flags});
const ACCOUNT='synthetic-provider-account',MARKER='synthetic outbox proof only';
export {NOW,TENANT};
export const REVIEW_A='review-a', REVIEW_B='review-b';
const schema=`
CREATE TABLE recon_head(
 reservation_id TEXT PRIMARY KEY NOT NULL,attempt_id TEXT NOT NULL UNIQUE,tenant_id TEXT NOT NULL,actor_id TEXT NOT NULL,
 command_key TEXT NOT NULL,fingerprint TEXT NOT NULL,primary_id TEXT NOT NULL,account_id TEXT NOT NULL,provider_key TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=0 AND revision<=250),terminal INTEGER NOT NULL CHECK(terminal IN(0,1)),
 CHECK(provider_key=fingerprint),
 UNIQUE(reservation_id,attempt_id,tenant_id,actor_id,command_key,fingerprint,primary_id,account_id,provider_key),
 FOREIGN KEY(reservation_id,primary_id,tenant_id,actor_id,command_key,fingerprint,attempt_id)
 REFERENCES reservation(id,primary_id,tenant_id,actor_id,command_key,fingerprint,attempt_id));
CREATE TABLE recon_grant(
 tenant_id TEXT NOT NULL,reviewer_id TEXT NOT NULL,active INTEGER NOT NULL CHECK(active IN(0,1)),approved INTEGER NOT NULL CHECK(approved IN(0,1)),verified INTEGER NOT NULL CHECK(verified IN(0,1)),expires_at INTEGER NOT NULL,
 PRIMARY KEY(tenant_id,reviewer_id));
CREATE TABLE recon_assignment(
 review_id TEXT PRIMARY KEY NOT NULL,tenant_id TEXT NOT NULL,reviewer_id TEXT NOT NULL,reservation_id TEXT NOT NULL,attempt_id TEXT NOT NULL,
 expected_revision INTEGER NOT NULL CHECK(expected_revision>=0),expires_at INTEGER NOT NULL,active INTEGER NOT NULL CHECK(active IN(0,1)),
 FOREIGN KEY(tenant_id,reviewer_id) REFERENCES recon_grant(tenant_id,reviewer_id),
 FOREIGN KEY(reservation_id) REFERENCES recon_head(reservation_id));
CREATE TABLE recon_lookup(
 review_id TEXT PRIMARY KEY NOT NULL,account_id TEXT NOT NULL,provider_key TEXT NOT NULL,attempt_id TEXT NOT NULL,
 lookup_id TEXT NOT NULL,evidence_ref TEXT NOT NULL,observed_at INTEGER NOT NULL,status TEXT NOT NULL,
 definitive INTEGER NOT NULL CHECK(definitive IN(0,1)),receipt_id TEXT NOT NULL,
 FOREIGN KEY(review_id) REFERENCES recon_assignment(review_id));
CREATE TABLE recon_evidence(
 tenant_id TEXT NOT NULL,actor_id TEXT NOT NULL,command_key TEXT NOT NULL,fingerprint TEXT NOT NULL,primary_id TEXT NOT NULL,
 reservation_id TEXT NOT NULL,attempt_id TEXT NOT NULL,review_id TEXT NOT NULL,reviewer_id TEXT NOT NULL,
 sequence INTEGER NOT NULL CHECK(sequence BETWEEN 1 AND 250),original_outcome TEXT NOT NULL CHECK(original_outcome IN('absent','unknown')),
 provider_account_id TEXT NOT NULL,provider_key TEXT NOT NULL,lookup_id TEXT NOT NULL,evidence_ref TEXT NOT NULL,
 lookup_observed_at INTEGER NOT NULL,reviewed_at INTEGER NOT NULL,outcome TEXT NOT NULL CHECK(outcome IN('accepted','rejected','unknown')),receipt_id TEXT NOT NULL,
 CHECK(reviewer_id!=actor_id AND provider_key=fingerprint AND lookup_observed_at<=reviewed_at AND reviewed_at-lookup_observed_at<=300000),
 CHECK((outcome='accepted' AND length(receipt_id)>0) OR (outcome!='accepted' AND receipt_id='')),
 PRIMARY KEY(reservation_id,attempt_id,sequence),UNIQUE(reservation_id,attempt_id,review_id),UNIQUE(reservation_id,attempt_id,lookup_id),
 FOREIGN KEY(reservation_id,attempt_id,tenant_id,actor_id,command_key,fingerprint,primary_id,provider_account_id,provider_key)
 REFERENCES recon_head(reservation_id,attempt_id,tenant_id,actor_id,command_key,fingerprint,primary_id,account_id,provider_key),
 FOREIGN KEY(review_id) REFERENCES recon_assignment(review_id));
CREATE UNIQUE INDEX one_final_reconciliation ON recon_evidence(reservation_id,attempt_id) WHERE outcome!='unknown';
CREATE TRIGGER no_recon_after_final BEFORE INSERT ON recon_evidence
 WHEN EXISTS(SELECT 1 FROM recon_evidence e WHERE e.reservation_id=NEW.reservation_id AND e.attempt_id=NEW.attempt_id AND e.outcome!='unknown')
 OR NOT EXISTS(SELECT 1 FROM recon_head h WHERE h.reservation_id=NEW.reservation_id AND h.attempt_id=NEW.attempt_id AND h.terminal=0 AND h.revision=NEW.sequence-1)
 BEGIN SELECT RAISE(ABORT,'terminal or stale reconciliation revision');END;
CREATE TRIGGER recon_grant_at_append BEFORE INSERT ON recon_evidence WHEN NOT EXISTS(
 SELECT 1 FROM recon_assignment a JOIN recon_grant g ON g.tenant_id=a.tenant_id AND g.reviewer_id=a.reviewer_id
 JOIN recon_lookup l ON l.review_id=a.review_id
 WHERE a.review_id=NEW.review_id AND a.tenant_id=NEW.tenant_id AND a.reviewer_id=NEW.reviewer_id AND
 a.reservation_id=NEW.reservation_id AND a.attempt_id=NEW.attempt_id AND a.expected_revision=NEW.sequence-1 AND a.active=1 AND a.expires_at>NEW.reviewed_at AND
 g.active=1 AND g.approved=1 AND g.verified=1 AND g.expires_at>NEW.reviewed_at AND l.account_id=NEW.provider_account_id AND l.provider_key=NEW.provider_key AND
 l.attempt_id=NEW.attempt_id AND l.lookup_id=NEW.lookup_id AND l.evidence_ref=NEW.evidence_ref AND l.observed_at=NEW.lookup_observed_at)
 BEGIN SELECT RAISE(ABORT,'review grant, assignment or lookup mismatch');END;
CREATE TRIGGER no_recon_update BEFORE UPDATE ON recon_evidence BEGIN SELECT RAISE(ABORT,'append-only evidence');END;
CREATE TRIGGER no_recon_delete BEFORE DELETE ON recon_evidence BEGIN SELECT RAISE(ABORT,'append-only evidence');END;
`;
function dbAt(dir:string){
 if(Deno.readTextFileSync(dir+'/lab-marker')!==MARKER)throw Error('not an isolated outbox fixture');
 const db=new DatabaseSync(dir+'/fixture.sqlite');db.exec('PRAGMA busy_timeout=10000; PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL;');return db;
}
async function tx<T>(db:DatabaseSync,f:()=>Promise<T>):Promise<T>{
 db.exec('BEGIN IMMEDIATE');try{const result=await f();db.exec('COMMIT');return result;}catch(e){try{db.exec('ROLLBACK');}catch{/* original error */}throw e;}
}
const common=(r:Row)=>({tenant_id:r.tenant_id,actor_id:r.actor_id,command_key:r.command_key,fingerprint:r.fingerprint,primary_id:r.primary_id,reservation_id:r.reservation_id,attempt_id:r.attempt_id});
function head(db:DatabaseSync){const row=db.prepare('SELECT * FROM recon_head').get();if(!row)throw Error('missing synthetic head');return row;}
const text=(r:Row,k:string)=>{const v=r[k];if(typeof v!=='string')throw Error('invalid stored fixture column');return v;};
type ReviewSeed={id:string;reviewer:string;revision:number;status?:string;definitive?:boolean;receipt?:string;lookupId?:string};
export function seedReview(dir:string,seed:ReviewSeed){
 const db=dbAt(dir);try{
  const h=head(db),tenant=text(h,'tenant_id');
  db.exec('BEGIN IMMEDIATE');
  try{
   db.prepare('INSERT OR IGNORE INTO recon_grant VALUES(?,?,1,1,1,?)').run(tenant,seed.reviewer,NOW+100000);
   db.prepare('INSERT INTO recon_assignment VALUES(?,?,?,?,?,?,?,1)').run(seed.id,tenant,seed.reviewer,h.reservation_id,h.attempt_id,seed.revision,NOW+100000);
   const status=seed.status||'accepted';
   db.prepare('INSERT INTO recon_lookup VALUES(?,?,?,?,?,?,?,?,?,?)').run(seed.id,h.account_id,h.provider_key,h.attempt_id,seed.lookupId||'lookup-'+seed.id,'provider-evidence-'+seed.id,NOW-20,status,seed.definitive===false?0:1,seed.receipt??(status==='accepted'?'receipt-'+seed.id:''));
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
 }finally{db.close();}
}
export async function initializeReconciliationLab(dir:string,original:'absent'|'unknown'|'accepted'='absent'){
 initializeLab(dir);
 const f=createSqliteFixture(dir);
 try{
  const intent={...REQUEST,action:'email-copy' as const};
  const fingerprint=await dispatchFingerprint(intent,ACTOR,TENANT,[EMAIL]);if(!fingerprint)throw Error('synthetic fingerprint');
  const persisted=await f.adapter.persistIntentAndReserve({intent,actorId:ACTOR,tenantId:TENANT,emails:[EMAIL],fingerprint});
  if(!persisted||typeof persisted!=='object')throw Error('missing persisted reservation');
  const r=persisted as Record<string,unknown>;
  if(typeof r.primary_id!=='string'||typeof r.reservation_id!=='string')throw Error('invalid binding');
  const binding={actor_id:ACTOR,tenant_id:TENANT,command_key:intent.command_key,fingerprint,primary_id:r.primary_id,reservation_id:r.reservation_id};
  const consumed=await f.adapter.atomicallyConsume(binding);
  if(!consumed||typeof consumed!=='object'||!('attempt_id' in consumed)||typeof consumed.attempt_id!=='string')throw Error('invalid consumed binding');
  // One pre-existing synthetic attempt, result deliberately lost or unknown.
  await f.adapter.send(intent,[EMAIL],fingerprint,consumed.attempt_id);
  if(original!=='absent')await f.adapter.recordOutcome({...binding,attempt_id:consumed.attempt_id,outcome:original,receipt_id:original==='accepted'?'original-receipt':''});
 }finally{f.close();}
 const db=dbAt(dir);try{
  db.exec(schema);
  const r=db.prepare("SELECT * FROM reservation WHERE state='consumed'").get();if(!r)throw Error('missing consumed attempt');
  db.prepare('INSERT INTO recon_head VALUES(?,?,?,?,?,?,?,?,?,0,0)').run(r.id,r.attempt_id,r.tenant_id,r.actor_id,r.command_key,r.fingerprint,r.primary_id,ACCOUNT,r.fingerprint);
 }finally{db.close();}
 seedReview(dir,{id:REVIEW_A,reviewer:'reviewer-a',revision:0,status:'accepted'});
 seedReview(dir,{id:REVIEW_B,reviewer:'reviewer-b',revision:0,status:'rejected'});
}
export function fixtureRequest(dir:string){const db=dbAt(dir);try{const h=head(db);return {reservation_id:text(h,'reservation_id'),attempt_id:text(h,'attempt_id')};}finally{db.close();}}
function readProof(db:DatabaseSync,request:unknown,tenant:string,reviewerId:string,reviewId:string,now:number){
 if(!request||typeof request!=='object'||Array.isArray(request)||Object.keys(request).length!==2||
 !('reservation_id' in request)||!('attempt_id' in request)||typeof request.reservation_id!=='string'||typeof request.attempt_id!=='string')return null;
 const h=db.prepare('SELECT * FROM recon_head WHERE reservation_id=? AND attempt_id=? AND tenant_id=?').get(request.reservation_id,request.attempt_id,tenant);
 if(!h)return null;
 const r=db.prepare('SELECT r.*,p.action,p.subject,p.body,p.recipient_ids,p.recipient_emails,p.persisted_at FROM reservation r JOIN primary_intent p ON p.id=r.primary_id WHERE r.id=? AND r.attempt_id=? AND r.tenant_id=?').get(h.reservation_id,h.attempt_id,tenant);
 if(!r||r.primary_id!==h.primary_id||r.actor_id!==h.actor_id||r.command_key!==h.command_key||r.fingerprint!==h.fingerprint)return null;
 const grant=db.prepare('SELECT * FROM recon_grant WHERE tenant_id=? AND reviewer_id=?').get(tenant,reviewerId);
 if(!grant)return null;
 const original=db.prepare('SELECT * FROM outcome WHERE reservation_id=? AND attempt_id=? AND tenant_id=?').get(h.reservation_id,h.attempt_id,tenant);
 const entries=db.prepare('SELECT * FROM recon_evidence WHERE reservation_id=? AND attempt_id=? AND tenant_id=? ORDER BY sequence').all(h.reservation_id,h.attempt_id,tenant);
 const assignment=db.prepare('SELECT * FROM recon_assignment WHERE review_id=? AND tenant_id=? AND reviewer_id=? AND reservation_id=? AND attempt_id=? AND active=1').get(reviewId,tenant,reviewerId,h.reservation_id,h.attempt_id);
 const lookup=assignment?db.prepare('SELECT * FROM recon_lookup WHERE review_id=?').get(reviewId):null;
 const binding=common(h);
 return {
  primary:{source:'independent-storage-read',id:r.primary_id,tenant_id:r.tenant_id,author_id:r.actor_id,command_key:r.command_key,
   action:r.action,subject:r.subject,body:r.body,recipient_ids:JSON.parse(String(r.recipient_ids)),recipient_emails:JSON.parse(String(r.recipient_emails)),persisted_at:r.persisted_at},
  reservation:{source:'independent-consumption-read',state:r.state,...binding},
  reviewer:{source:'authenticated-reconciliation-reviewer',id:grant.reviewer_id,tenant_id:grant.tenant_id,active:grant.active===1,approved:grant.approved===1,review_grant_verified:grant.verified===1,verified_at:now,expires_at:grant.expires_at},
  originalOutcome:{source:'independent-original-outcome-read',complete:true,...binding,state:original?original.outcome:'absent',record:original||null},
  providerAccount:{source:'independent-provider-account-binding',...binding,account_id:h.account_id,idempotency_key:h.provider_key},
  history:{source:'independent-reconciliation-history-read',complete:true,...binding,revision:h.revision,entries},
  assignment:assignment?{source:'server-review-assignment',...binding,reviewer_id:assignment.reviewer_id,review_id:assignment.review_id,expected_history_revision:assignment.expected_revision,expires_at:assignment.expires_at}:null,
  lookup:lookup?{source:'verified-provider-status-lookup',account_id:lookup.account_id,idempotency_key:lookup.provider_key,attempt_id:lookup.attempt_id,lookup_id:lookup.lookup_id,evidence_ref:lookup.evidence_ref,observed_at:lookup.observed_at,status:lookup.status,definitive:lookup.definitive===1,receipt_id:lookup.receipt_id}:null,
 };
}
const keys=['tenant_id','actor_id','command_key','fingerprint','primary_id','reservation_id','attempt_id','review_id','reviewer_id','sequence','original_outcome','provider_account_id','provider_key','lookup_id','evidence_ref','lookup_observed_at','reviewed_at','outcome','receipt_id'] as const;
function samePlan(a:Plan,b:Plan){
 return a.expected_history_revision===b.expected_history_revision&&keys.every(k=>k==='reviewed_at'||a.evidence[k]===b.evidence[k]);
}
function insertEvidence(db:DatabaseSync,e:Evidence){
 const result=db.prepare('INSERT INTO recon_evidence VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(...keys.map(k=>e[k]));
 if(Number(result.changes)!==1)throw Error('append failed');
 const updated=db.prepare('UPDATE recon_head SET revision=revision+1,terminal=? WHERE reservation_id=? AND attempt_id=? AND tenant_id=? AND actor_id=? AND command_key=? AND fingerprint=? AND primary_id=? AND account_id=? AND provider_key=? AND revision=? AND terminal=0').run(e.outcome==='unknown'?0:1,e.reservation_id,e.attempt_id,e.tenant_id,e.actor_id,e.command_key,e.fingerprint,e.primary_id,e.provider_account_id,e.provider_key,e.sequence-1);
 if(Number(updated.changes)!==1)throw Error('stale reconciliation head');
}
type Options={tenant?:string;reviewer?:string;fault?:string;clock?:()=>number;shortBusyTimeout?:boolean;afterCommit?:()=>Promise<void>;crash?:(code:number)=>never};
export function reconciliationFixture(dir:string,options:Options={}){
 const w=dbAt(dir),r=dbAt(dir);
 if(options.shortBusyTimeout)w.exec('PRAGMA busy_timeout=25');
 const tenant=options.tenant||TENANT,reviewer=options.reviewer||'reviewer-a',fault=options.fault||'',clock=options.clock||(()=>NOW);
 function faultAt(stage:string){if(fault==='throw-'+stage)throw Error('synthetic interruption');if(fault==='crash-'+stage){if(!options.crash)throw Error('requires subprocess');options.crash(79);}}
 async function prepare(request:unknown,reviewId:string):Promise<Prepared|null>{
  const now=clock(),pre=readProof(r,request,tenant,reviewer,reviewId,now);
  if(!pre)return null;const p=await plan(request,pre,now);
  return p.state==='eligible-append-only-review'?{request,reviewId,planned:p,history:pre.history.entries}:null;
 }
 async function append(prepared:Prepared|null){
  if(!prepared)return held();
  try{
   const saved=await tx(w,async()=>{
    const reviewedAt=clock(),pre=readProof(w,prepared.request,tenant,reviewer,prepared.reviewId,reviewedAt);
    if(!pre)return null;
    const p=await plan(prepared.request,pre,reviewedAt);
    // Reevaluate authoritative stored rows under transaction lock; no automatic
    // rebase or change of reviewed lookup, authority, attempt or revision.
    if(p.state!=='eligible-append-only-review'||!samePlan(p,prepared.planned)||JSON.stringify(pre.history.entries)!==JSON.stringify(prepared.history))return null;
    const insertAt=clock();
    if(!Number.isSafeInteger(insertAt)||insertAt<reviewedAt||!pre.assignment||Number(pre.assignment.expires_at)<=insertAt||Number(pre.reviewer.expires_at)<=insertAt||
      insertAt-Number(pre.lookup?.observed_at)>300000)return null;
    insertEvidence(w,p.evidence);
    faultAt('after-append');
    if(fault==='commit-fails'){
     w.exec('PRAGMA defer_foreign_keys=ON');
     w.prepare("INSERT INTO outcome VALUES(?,?,?,?,?,?,?,'unknown','')").run('missing-reservation','missing-primary',tenant,'missing-actor','missing-key','missing-fingerprint','missing-attempt');
    }
    return {pre,reviewedAt,p};
   });
   if(!saved)return uncertain();
   faultAt('after-commit');
   if(options.afterCommit)await options.afterCommit();
   if(fault==='revoke-after-commit')w.prepare('UPDATE recon_grant SET active=0 WHERE tenant_id=? AND reviewer_id=?').run(tenant,reviewer);
   if(fault==='missing-post-read')return uncertain();
   const now=clock(),post=readProof(r,prepared.request,tenant,reviewer,prepared.reviewId,now);
   return await confirm(prepared.request,saved.pre,post,saved.reviewedAt,now);
  }catch{return uncertain();}
 }
 async function execute(request:unknown,reviewId:string){return await append(await prepare(request,reviewId));}
 // Historical row only: independently read under current same reviewer scope,
 // exact attempt and assignment. This is not an assertion of current delivery.
 function readOwnEvidence(request:unknown,reviewId:string){
  const now=clock(),p=readProof(r,request,tenant,reviewer,reviewId,now);
  if(!p||!p.reviewer.active||!p.reviewer.approved||!p.reviewer.review_grant_verified||Number(p.reviewer.expires_at)<=now||p.reviewer.id===p.reservation.actor_id||!p.assignment||Number(p.assignment.expires_at)<=now)return null;
  const row=p.history.entries.find(e=>e.review_id===reviewId&&e.reviewer_id===reviewer);
  return row||null;
 }
 return {prepare,append,execute,readOwnEvidence,close(){r.close();w.close();}};
}
export function inspectReconciliation(dir:string){
 const original=snapshot(dir),db=dbAt(dir);try{return {...original,head:head(db),evidence:db.prepare('SELECT * FROM recon_evidence ORDER BY sequence').all()};}finally{db.close();}
}
// Fixed fault-injection operations only for synthetic tests; no arbitrary SQL.
export function alterFixture(dir:string,kind:string,reviewId=REVIEW_A){
 const db=dbAt(dir);try{
  if(kind==='revoke')db.prepare('UPDATE recon_grant SET active=0 WHERE reviewer_id=(SELECT reviewer_id FROM recon_assignment WHERE review_id=?)').run(reviewId);
  else if(kind==='unapprove')db.prepare('UPDATE recon_grant SET approved=0 WHERE reviewer_id=(SELECT reviewer_id FROM recon_assignment WHERE review_id=?)').run(reviewId);
  else if(kind==='expire-grant')db.prepare('UPDATE recon_grant SET expires_at=? WHERE reviewer_id=(SELECT reviewer_id FROM recon_assignment WHERE review_id=?)').run(NOW,reviewId);
  else if(kind==='expire-assignment')db.prepare('UPDATE recon_assignment SET expires_at=? WHERE review_id=?').run(NOW,reviewId);
  else if(kind==='disable-assignment')db.prepare('UPDATE recon_assignment SET active=0 WHERE review_id=?').run(reviewId);
  else if(kind==='change-lookup')db.prepare("UPDATE recon_lookup SET evidence_ref='changed-evidence' WHERE review_id=?").run(reviewId);
  else if(kind==='change-account')db.exec("UPDATE recon_head SET account_id='changed-provider'");
  else if(kind==='original-final')db.exec("INSERT INTO outcome SELECT reservation_id,primary_id,tenant_id,actor_id,command_key,fingerprint,attempt_id,'accepted','original-final' FROM recon_head");
  else if(kind==='history-update')db.exec("UPDATE recon_evidence SET evidence_ref='forged'");
  else if(kind==='history-delete')db.exec('DELETE FROM recon_evidence');
  else if(kind==='after-final-append')db.exec("INSERT INTO recon_evidence SELECT tenant_id,actor_id,command_key,fingerprint,primary_id,reservation_id,attempt_id,review_id,reviewer_id,sequence+1,original_outcome,provider_account_id,provider_key,lookup_id,evidence_ref,lookup_observed_at,reviewed_at,'unknown','' FROM recon_evidence WHERE sequence=(SELECT MAX(sequence) FROM recon_evidence)");
  else throw Error('unknown fixture mutation');
 }finally{db.close();}
}
