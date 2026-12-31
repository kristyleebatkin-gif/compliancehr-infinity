// Test-only SQLite model of the existing Draft/create/review evidence boundary.
// Not a Base44 entity, production adapter, authorization or approved revision path.
import {DatabaseSync} from 'node:sqlite';
export type Snapshot={id:string;tenant_id:string;document_id:string;version:string;status:string;revision:number;content_json:string;protected_json:string;updated_date:string};
type Fields=Record<string,string>;
type Intent={operation:'create';command_key:string;document_id:string;version:string;fields:Fields}|{operation:'edit'|'review';command_key:string;expected:Snapshot;fields:Fields};
const FIELD_NAMES=['title','document_category','business_unit','owner','review_date','change_summary','file_url','notes'];
const SNAP_KEYS=['id','tenant_id','document_id','version','status','revision','content_json','protected_json','updated_date'];
const fixedStamp='2027-01-01T00:00:00Z'; // same timestamp deliberately: revision is the concurrency token
export const CREATE={operation:'create',command_key:'create-a',document_id:'POL-1',version:'v1.0',fields:{title:'Synthetic policy',owner:'Synthetic manager',document_category:'Policy'}};
const TENANT='synthetic-tenant',ACTOR='synthetic-manager',MARKER='synthetic controlled document proof only';
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const exact=(x:Record<string,unknown>,keys:string[])=>Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const text=(x:unknown):x is string=>typeof x==='string'&&Boolean(x.trim())&&x.length<=10000;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,120}$/.test(x);
const stable=(x:Fields)=>JSON.stringify(Object.fromEntries(Object.entries(x).sort(([a],[b])=>a.localeCompare(b))));
const fields=(x:unknown):Fields|null=>{
 if(!obj(x)||Object.entries(x).some(([k,v])=>!FIELD_NAMES.includes(k)||typeof v!=='string'||v.length>10000))return null;
 const out:Fields={};for(const k of FIELD_NAMES)if(typeof x[k]==='string'&&(k!=='review_date'||x[k]))out[k]=String(x[k]);
 if(Object.hasOwn(out,'title')&&!text(out.title))return null;return out;
};
function snapshotFrom(v:unknown):Snapshot|null{
 if(!obj(v)||!exact(v,SNAP_KEYS)||!id(v.id)||!id(v.tenant_id)||!text(v.document_id)||!text(v.version)||
  !['Draft','Review','Approved','Archived','Superseded'].includes(String(v.status))||typeof v.revision!=='number'||!Number.isSafeInteger(v.revision)||v.revision<1||
  typeof v.content_json!=='string'||typeof v.protected_json!=='string'||!text(v.updated_date))return null;
 try{if(!obj(JSON.parse(v.content_json))||!obj(JSON.parse(v.protected_json)))return null;}catch{return null;}
 return {id:v.id,tenant_id:v.tenant_id,document_id:v.document_id,version:v.version,status:String(v.status),revision:v.revision,content_json:v.content_json,protected_json:v.protected_json,updated_date:v.updated_date};
}
function canonical(v:unknown):Intent|null{
 if(!obj(v)||!id(v.command_key))return null;
 if(v.operation==='create'){
  if(!exact(v,['operation','command_key','document_id','version','fields'])||!text(v.document_id)||!text(v.version))return null;
  const content=fields(v.fields);if(!content||!text(content.title))return null;
  return {operation:'create',command_key:v.command_key,document_id:v.document_id.trim(),version:v.version.trim(),fields:JSON.parse(stable(content))};
 }
 if((v.operation!=='edit'&&v.operation!=='review')||!exact(v,['operation','command_key','expected','fields']))return null;
 const expected=snapshotFrom(v.expected),patch=fields(v.fields);
 if(!expected||expected.status!=='Draft'||!patch||(v.operation==='review'&&Object.keys(patch).length!==0)||(v.operation==='edit'&&Object.keys(patch).length===0))return null;
 return {operation:v.operation,command_key:v.command_key,expected,fields:JSON.parse(stable(patch))};
}
async function fingerprint(intent:Intent,tenant:string,actor:string){
 const data=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([tenant,actor,intent])));
 return Array.from(new Uint8Array(data),b=>b.toString(16).padStart(2,'0')).join('');
}
const schema=`
CREATE TABLE doc(id TEXT PRIMARY KEY NOT NULL,tenant_id TEXT NOT NULL,document_id TEXT NOT NULL,version TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('Draft','Review','Approved','Archived','Superseded')),
 revision INTEGER NOT NULL CHECK(revision>=1),content_json TEXT NOT NULL CHECK(json_valid(content_json)),protected_json TEXT NOT NULL CHECK(json_valid(protected_json)),updated_date TEXT NOT NULL,
 UNIQUE(tenant_id,document_id),UNIQUE(id,tenant_id,document_id,version));
CREATE TABLE doc_event(tenant_id TEXT NOT NULL,actor_id TEXT NOT NULL,command_key TEXT NOT NULL,fingerprint TEXT NOT NULL,
 operation TEXT NOT NULL CHECK(operation IN ('create','edit','review')),document_row_id TEXT NOT NULL,document_id TEXT NOT NULL,version TEXT NOT NULL,
 after_revision INTEGER NOT NULL,before_json TEXT NOT NULL,after_json TEXT NOT NULL CHECK(json_valid(after_json)),
 CHECK((operation='create' AND after_revision=1 AND before_json='') OR (operation IN ('edit','review') AND after_revision>1 AND json_valid(before_json))),
 PRIMARY KEY(tenant_id,actor_id,command_key),UNIQUE(document_row_id,after_revision),
 FOREIGN KEY(document_row_id,tenant_id,document_id,version) REFERENCES doc(id,tenant_id,document_id,version));
CREATE TRIGGER locked_doc_update BEFORE UPDATE ON doc WHEN OLD.status!='Draft' OR NEW.status NOT IN ('Draft','Review') OR
 NEW.id!=OLD.id OR NEW.tenant_id!=OLD.tenant_id OR NEW.document_id!=OLD.document_id OR NEW.version!=OLD.version OR
 NEW.protected_json!=OLD.protected_json OR NEW.revision!=OLD.revision+1 OR (NEW.status='Review' AND NEW.content_json!=OLD.content_json)
 BEGIN SELECT RAISE(ABORT,'locked or protected document'); END;
CREATE TRIGGER no_doc_delete BEFORE DELETE ON doc BEGIN SELECT RAISE(ABORT,'document deletion held');END;
CREATE TRIGGER no_event_update BEFORE UPDATE ON doc_event BEGIN SELECT RAISE(ABORT,'historical receipt is append-only');END;
CREATE TRIGGER no_event_delete BEFORE DELETE ON doc_event BEGIN SELECT RAISE(ABORT,'historical receipt is append-only');END;
`;
function open(dir:string,initial=false){
 if(Deno.readTextFileSync(dir+'/lab-marker')!==MARKER)throw Error('Not an isolated document fixture');
 const db=new DatabaseSync(dir+'/document.sqlite');db.exec('PRAGMA busy_timeout=10000;PRAGMA foreign_keys=ON;PRAGMA synchronous=FULL;');
 if(initial)db.exec('PRAGMA journal_mode=WAL;'+schema);return db;
}
export function initDocumentLab(dir:string){Deno.writeTextFileSync(dir+'/lab-marker',MARKER,{createNew:true});const db=open(dir,true);db.close();}
function tx<T>(db:DatabaseSync,f:()=>T):T{db.exec('BEGIN IMMEDIATE');try{const result=f();db.exec('COMMIT');return result;}catch(e){try{db.exec('ROLLBACK');}catch{/* keep original error */}throw e;}}
function getDoc(db:DatabaseSync,id:string,tenant:string){return snapshotFrom(db.prepare('SELECT * FROM doc WHERE id=? AND tenant_id=?').get(id,tenant));}
function readReceipt(db:DatabaseSync,tenant:string,actor:string,key:string,hash:string){
 const row=db.prepare('SELECT * FROM doc_event WHERE tenant_id=? AND actor_id=? AND command_key=? AND fingerprint=?').get(tenant,actor,key,hash);
 if(!row)return null;
 try{
  const before=row.before_json===''?null:snapshotFrom(JSON.parse(String(row.before_json)));
  const after=snapshotFrom(JSON.parse(String(row.after_json)));
  if(!after||after.id!==row.document_row_id||after.tenant_id!==row.tenant_id||after.document_id!==row.document_id||after.version!==row.version||after.revision!==row.after_revision)return null;
  if(row.operation==='create'?(row.before_json!==''||before!==null||after.revision!==1||after.status!=='Draft'):
    (!before||before.id!==after.id||before.tenant_id!==after.tenant_id||before.document_id!==after.document_id||before.version!==after.version||before.protected_json!==after.protected_json||after.revision!==before.revision+1||before.status!=='Draft'||
      (row.operation==='review'?(after.status!=='Review'||before.content_json!==after.content_json):after.status!=='Draft')))return null;
  return {tenant_id:row.tenant_id,actor_id:row.actor_id,command_key:row.command_key,fingerprint:row.fingerprint,operation:row.operation,before,after};
 }catch{return null;}
}
type Options={tenant?:string;actor?:string;denied?:boolean;hide?:boolean;fault?:string;crash?:(code:number)=>never};
export function documentFixture(dir:string,options:Options={}){
 const w=open(dir),r=open(dir);const tenant=options.tenant||TENANT,actor=options.actor||ACTOR,fault=options.fault||'';
 const allowed=()=>!options.denied&&id(tenant)&&id(actor);
 function faultAt(stage:string){if(fault==='throw-'+stage)throw Error('synthetic interruption');if(fault==='crash-'+stage){if(!options.crash)throw Error('requires subprocess');options.crash(73);}}
 function commitFault(){w.exec('PRAGMA defer_foreign_keys=ON');w.prepare("INSERT INTO doc_event VALUES(?,?,?,?,'create',?,?,?,1,'','{}')").run(tenant,actor,'fault-key','fault-hash','missing-row','missing-doc','missing-ver');}
 async function reconcile(request:unknown){
  const intent=canonical(request);if(!intent||!allowed()||(intent.operation!=='create'&&intent.expected.tenant_id!==tenant))return null;
  const hash=await fingerprint(intent,tenant,actor);return readReceipt(r,tenant,actor,intent.command_key,hash);
 }
 async function execute(request:unknown){
  const intent=canonical(request);
  if(!intent||!allowed()||(intent.operation!=='create'&&intent.expected.tenant_id!==tenant))return {state:'withheld' as const};
  const hash=await fingerprint(intent,tenant,actor);
  try{
   const written=tx(w,()=>{
    // Duplicate command is withheld, regardless of whether the payload matches.
    if(w.prepare('SELECT 1 FROM doc_event WHERE tenant_id=? AND actor_id=? AND command_key=?').get(tenant,actor,intent.command_key))return null;
    let before:Snapshot|null=null,after:Snapshot|null=null;
    if(intent.operation==='create'){
     // No visibility preflight; database unique constraint is decisive (all statuses, exact trimmed ID).
     const rowId='doc-'+crypto.randomUUID();
     const lock=stable({approved_by:'',approval_date:'',superseded_version:'',audit_consent:'Audit declined',created_by:actor,created_date:fixedStamp});
     w.prepare("INSERT INTO doc VALUES(?,?,?,?,'Draft',1,?,?,?)").run(rowId,tenant,intent.document_id,intent.version,stable(intent.fields),lock,fixedStamp);
     after=getDoc(w,rowId,tenant);
    }else{
     const e=intent.expected;before=getDoc(w,e.id,tenant);
     if(!before||JSON.stringify(before)!==JSON.stringify(e))return null;
     const content=intent.operation==='review'?e.content_json:stable({...JSON.parse(e.content_json),...intent.fields});
     // The check and the update are inseparable; revision and exact row binding not timestamp-only.
     const changed=w.prepare("UPDATE doc SET status=?,revision=revision+1,content_json=?,updated_date=? WHERE id=? AND tenant_id=? AND document_id=? AND version=? AND status='Draft' AND revision=? AND content_json=? AND protected_json=? AND updated_date=?").run(intent.operation==='review'?'Review':'Draft',content,fixedStamp,e.id,tenant,e.document_id,e.version,e.revision,e.content_json,e.protected_json,e.updated_date);
     if(Number(changed.changes)!==1)return null;
     after=getDoc(w,e.id,tenant);
    }
    if(!after)throw Error('missing persisted row');
    faultAt('after-document');
    w.prepare('INSERT INTO doc_event VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(tenant,actor,intent.command_key,hash,intent.operation,after.id,after.document_id,after.version,after.revision,before?JSON.stringify(before):'',JSON.stringify(after));
    faultAt('after-history');
    if(fault==='commit-fails')commitFault();
    return {before,after};
   });
   if(!written)return {state:'reconciliation-required' as const};
   faultAt('after-commit');
   if(fault==='revoked-after-commit'||fault==='missing-read')return {state:'reconciliation-required' as const};
   const confirmed=readReceipt(r,tenant,actor,intent.command_key,hash);
   if(!confirmed||JSON.stringify(confirmed.before)!==JSON.stringify(written.before)||JSON.stringify(confirmed.after)!==JSON.stringify(written.after))return {state:'reconciliation-required' as const};
   // Historical command proof, not an assertion that no later update exists.
   return {state:'recorded-historical-receipt' as const,receipt:confirmed};
  }catch{return {state:'reconciliation-required' as const};}
 }
 return {execute,reconcile,read(id:string){return allowed()&&!options.hide?getDoc(r,id,tenant):null;},close(){r.close();w.close();}};
}
export function inspectLab(dir:string){const db=open(dir);try{return {docs:db.prepare('SELECT * FROM doc ORDER BY id').all(),events:db.prepare('SELECT * FROM doc_event ORDER BY document_row_id,after_revision').all(),integrity:db.prepare('PRAGMA integrity_check').get()?.integrity_check,foreignKeys:db.prepare('PRAGMA foreign_key_check').all()};}finally{db.close();}}
export function attemptTamper(dir:string,kind:string,id:string){
 const db=open(dir);try{
  if(kind==='history-update')db.prepare("UPDATE doc_event SET after_json='{}' WHERE document_row_id=?").run(id);
  else if(kind==='history-delete')db.prepare('DELETE FROM doc_event WHERE document_row_id=?').run(id);
  else if(kind==='identity-update')db.prepare("UPDATE doc SET document_id='changed',revision=revision+1 WHERE id=?").run(id);
  else if(kind==='protected-update')db.prepare("UPDATE doc SET protected_json='{}',revision=revision+1 WHERE id=?").run(id);
  else if(kind==='locked-update')db.prepare("UPDATE doc SET content_json='{}',revision=revision+1 WHERE id=?").run(id);
  else if(kind==='delete')db.prepare('DELETE FROM doc WHERE id=?').run(id);
  else throw Error('unrecognized fixture mutation');
 }finally{db.close();}
}
