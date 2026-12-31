import {assert,assertEquals,assertThrows} from 'jsr:@std/assert';
import {CREATE,initDocumentLab,documentFixture,inspectLab,attemptTamper,type Snapshot} from './support/sqliteDocumentControlFixture.ts';
const workerPath=new URL('./support/sqliteDocumentControlWorker.ts',import.meta.url).pathname;
async function lab(fn:(dir:string)=>Promise<void>){
 const dir=await Deno.makeTempDir({prefix:'chr-document-lab-'});
 try{initDocumentLab(dir);await fn(dir);const s=inspectLab(dir);assertEquals(s.integrity,'ok');assertEquals(s.foreignKeys,[]);}
 finally{await Deno.remove(dir,{recursive:true});}
}
async function run(dir:string,request:unknown=CREATE,options:Parameters<typeof documentFixture>[1]={}){
 const f=documentFixture(dir,options);try{return await f.execute(request);}finally{f.close();}
}
async function current(dir:string){const f=documentFixture(dir);try{
 const s=inspectLab(dir);assert(s.docs.length===1);
 const row=f.read(String(s.docs[0].id));assert(row);return row;
 }finally{f.close();}}
const edit=(expected:Snapshot,key='edit-a',title='Changed title')=>({operation:'edit',command_key:key,expected,fields:{title}});
const review=(expected:Snapshot,key='review-a')=>({operation:'review',command_key:key,expected,fields:{}});
const counts=(dir:string)=>{const s=inspectLab(dir);return [s.docs.length,s.events.length];};
type Spec={request:unknown;fault?:string};
async function workers(dir:string,specs:Spec[]){
 const handles=specs.map((s,i)=>new Deno.Command(Deno.execPath(),{args:['run','--no-config','--no-lock','--no-check','--allow-read='+dir,'--allow-write='+dir,workerPath,dir,'worker-'+i,JSON.stringify(s.request),s.fault||''],stdout:'piped',stderr:'piped'}).spawn());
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
const statuses=(rows:Awaited<ReturnType<typeof workers>>)=>rows.map(r=>{assertEquals(r.code,0,r.stderr);return JSON.parse(r.stdout).state;}).sort();
Deno.test('document SQLite unique exact tenant document ID across versions and independent historical receipt',()=>lab(async dir=>{
 assertEquals((await run(dir)).state,'recorded-historical-receipt');
 assertEquals((await run(dir,{...CREATE,command_key:'other',version:'v2.0'})).state,'reconciliation-required');
 assertEquals(counts(dir),[1,1]);
 const d=await current(dir);assertEquals(d.revision,1);assertEquals(d.status,'Draft');
 const f=documentFixture(dir);try{const receipt=await f.reconcile(CREATE);assert(receipt);assertEquals(receipt.after,d);assertEquals(await f.reconcile({...CREATE,fields:{title:'Different'}}),null);}finally{f.close();}
}));
Deno.test('document SQLite actual concurrent processes creating same ID with different commands yield only one row/history',()=>lab(async dir=>{
 assertEquals(statuses(await workers(dir,[{request:CREATE},{request:{...CREATE,command_key:'different-key',version:'v2.0'}}])),['reconciliation-required','recorded-historical-receipt']);
 assertEquals(counts(dir),[1,1]);
}));
Deno.test('document SQLite same command replay or changed payload does not disclose or append a second event',()=>lab(async dir=>{
 await run(dir);for(const request of [CREATE,{...CREATE,fields:{title:'Different'}}])assertEquals(await run(dir,request),{state:'reconciliation-required'});
 assertEquals(counts(dir),[1,1]);
}));
Deno.test('document SQLite hidden duplicate still rejected by actual unique constraint without row metadata',()=>lab(async dir=>{
 await run(dir);const d=await current(dir),hidden=documentFixture(dir,{hide:true});
 try{assertEquals(hidden.read(d.id),null);assertEquals(await hidden.execute({...CREATE,command_key:'hidden-duplicate'}),{state:'reconciliation-required'});}finally{hidden.close();}
 assertEquals(counts(dir),[1,1]);
}));
Deno.test('document SQLite independent tenant may use same document ID and command key, cannot read foreign row/receipt',()=>lab(async dir=>{
 await run(dir);const first=await current(dir);
 const other=documentFixture(dir,{tenant:'synthetic-tenant-b'});
 try{assertEquals(other.read(first.id),null);assertEquals(await other.reconcile(CREATE),null);assertEquals((await other.execute(CREATE)).state,'recorded-historical-receipt');assertEquals((await other.execute(edit(first))).state,'withheld');}finally{other.close();}
 assertEquals(counts(dir),[2,2]);
}));
Deno.test('document SQLite actual edit/edit CAS race with identical timestamp: one revision and no lost update',()=>lab(async dir=>{
 await run(dir);const d=await current(dir);
 assertEquals(statuses(await workers(dir,[{request:edit(d,'edit-a','Title A')},{request:edit(d,'edit-b','Title B')}])) ,['reconciliation-required','recorded-historical-receipt']);
 const after=await current(dir);assertEquals(after.revision,2);assertEquals(after.updated_date,d.updated_date);assert(['Title A','Title B'].includes(JSON.parse(after.content_json).title));assertEquals(counts(dir),[1,2]);
}));
Deno.test('document SQLite actual edit/review CAS race permits only one operation; no edit after Review',()=>lab(async dir=>{
 await run(dir);const d=await current(dir);
 assertEquals(statuses(await workers(dir,[{request:edit(d)},{request:review(d)}])),['reconciliation-required','recorded-historical-receipt']);
 const after=await current(dir);assertEquals(after.revision,2);assertEquals(counts(dir),[1,2]);
 if(after.status==='Review')assertEquals(after.content_json,d.content_json);
 else assertEquals((await run(dir,review(after,'review-current'))).state,'recorded-historical-receipt');
 const locked=await current(dir);assertEquals(locked.status,'Review');assertEquals((await run(dir,edit(locked,'edit-locked'))).state,'withheld');
}));
Deno.test('document SQLite stale same timestamp, wrong id/tenant/version/content/protected fields cannot edit',()=>lab(async dir=>{
 await run(dir);const d=await current(dir);await run(dir,edit(d));
 for(const [key,value] of [['id','different'],['tenant_id','foreign'],['document_id','different'],['version','v9.0'],['content_json','{}'],['protected_json','{}'],['revision',2]] as const){
  const bad={...d,[key]:value};assert(['withheld','reconciliation-required'].includes((await run(dir,edit(bad,'bad-'+key))).state));
 }
 assertEquals((await run(dir,edit(d,'stale'))).state,'reconciliation-required');assertEquals(counts(dir),[1,2]);
}));
Deno.test('document SQLite protected-field injection and disallowed lifecycle or unauthorized scope are withheld',()=>lab(async dir=>{
 for(const request of [{...CREATE,fields:{...CREATE.fields,approved_by:'forged'}},{...CREATE,tenant_id:'foreign'},{...CREATE,fields:{...CREATE.fields,version:'v9'}},{...CREATE,operation:'approve'}]){
  assertEquals((await run(dir,request)).state,'withheld');
 }
 assertEquals((await run(dir,CREATE,{denied:true})).state,'withheld');assertEquals(counts(dir),[0,0]);
}));
Deno.test('document SQLite review only status and revision, protected metadata and history readbacks preserved',()=>lab(async dir=>{
 await run(dir);const d=await current(dir);await run(dir,edit(d));const before=await current(dir);
 assertEquals((await run(dir,review(before))).state,'recorded-historical-receipt');const after=await current(dir);
 assertEquals(after.status,'Review');assertEquals(after.revision,3);assertEquals((await run(dir,{...CREATE,command_key:'new-version-after-review',version:'v2.0'})).state,'reconciliation-required');assertEquals(after.content_json,before.content_json);assertEquals(after.protected_json,d.protected_json);
 const f=documentFixture(dir);try{const first=await f.reconcile(CREATE);assert(first);assertEquals(first.after.revision,1);assertEquals(f.read(d.id)?.revision,3);const last=await f.reconcile(review(before));assertEquals(last?.before,before);assertEquals(last?.after,after);}finally{f.close();}
 assertEquals(counts(dir),[1,3]);
}));
Deno.test('document SQLite fixture triggers refuse historic update/delete, identity/protected mutation, deletion and locked row change',()=>lab(async dir=>{
 await run(dir);const d=await current(dir);
 for(const action of ['history-update','history-delete','identity-update','protected-update','delete'])assertThrows(()=>attemptTamper(dir,action,d.id),Error);
 await run(dir,review(d));assertThrows(()=>attemptTamper(dir,'locked-update',d.id),Error);assertEquals(counts(dir),[1,2]);
}));
for(const fault of ['throw-after-document','throw-after-history','commit-fails']){
 Deno.test('document SQLite rollback on '+fault+' leaves no half-record or historical receipt',()=>lab(async dir=>{
  assertEquals((await run(dir,CREATE,{fault})).state,'reconciliation-required');assertEquals(counts(dir),[0,0]);
 }));
}
Deno.test('document SQLite actual process exit before commit rolls back document and history',()=>lab(async dir=>{
 const [r]=await workers(dir,[{request:CREATE,fault:'crash-after-history'}]);assertEquals(r.code,73,r.stderr);assertEquals(counts(dir),[0,0]);
}));
Deno.test('document SQLite process exit after commit persists exact historical receipt and no repeat mutation',()=>lab(async dir=>{
 const [r]=await workers(dir,[{request:CREATE,fault:'crash-after-commit'}]);assertEquals(r.code,73,r.stderr);assertEquals(counts(dir),[1,1]);
 assertEquals(await run(dir),{state:'reconciliation-required'});
 const f=documentFixture(dir);try{const receipt=await f.reconcile(CREATE);assert(receipt);assertEquals(receipt.after.revision,1);}finally{f.close();}
}));
Deno.test('document SQLite update interrupted before history or commit leaves previous revision exactly intact',()=>lab(async dir=>{
 await run(dir);const d=await current(dir);
 for(const fault of ['throw-after-document','throw-after-history','commit-fails']){
  assertEquals((await run(dir,edit(d),{fault})).state,'reconciliation-required');assertEquals(await current(dir),d);assertEquals(counts(dir),[1,1]);
 }
}));
Deno.test('document SQLite lost update response survives reopen; changed payload and foreign actor cannot reconcile',()=>lab(async dir=>{
 await run(dir);const d=await current(dir),req=edit(d);
 assertEquals((await run(dir,req,{fault:'throw-after-commit'})).state,'reconciliation-required');assertEquals(counts(dir),[1,2]);
 assertEquals(await run(dir,req),{state:'reconciliation-required'});
 const f=documentFixture(dir),other=documentFixture(dir,{actor:'other-actor'});
 try{const receipt=await f.reconcile(req);assertEquals(receipt?.after.revision,2);assertEquals(await f.reconcile({...req,fields:{title:'Different'}}),null);assertEquals(await other.reconcile(req),null);}finally{f.close();other.close();}
}));
Deno.test('document SQLite missing read or synthetic authority loss after write stays uncertain, no repeat',()=>lab(async dir=>{
 assertEquals((await run(dir,CREATE,{fault:'revoked-after-commit'})).state,'reconciliation-required');assertEquals(counts(dir),[1,1]);assertEquals(await run(dir),{state:'reconciliation-required'});
 const d=await current(dir);const req=edit(d);
 assertEquals((await run(dir,req,{fault:'missing-read'})).state,'reconciliation-required');assertEquals(counts(dir),[1,2]);assertEquals(await run(dir,req),{state:'reconciliation-required'});
}));
