import { assert, assertEquals, assertRejects } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { approvedSafetyActor, safetyRecord, safetyPages, prepareIncidentFollowUp, brisbaneCalendarDate } from '../../base44/shared/safetyReview.ts';
const mgr = { id:'reviewer', full_name:'Reviewer', account_status:'Active', access_approved:true, role:'Compliance Manager' };
const worker = { ...mgr, id:'reporter', role:'Support Worker' };
Deno.test('safety access explicitly requires selected tenant and active approved actor, not the open-access shortcut', () => {
  assert(approvedSafetyActor(mgr,'a','a',true));
  assert(!approvedSafetyActor(mgr,'a','b',true));
  assert(!approvedSafetyActor(mgr,'a',undefined,true));
  assert(!approvedSafetyActor({...mgr,account_status:'Suspended'},'a','a',true));
  assert(!approvedSafetyActor({...mgr,access_approved:false},'a','a'));
  assert(!approvedSafetyActor(worker,'a','a',true));
  assert(approvedSafetyActor(worker,'a','a'));
});
Deno.test('nonreviewer can sync own report only; missing record refused', async () => {
  const e = { Incident:{get:async(id:string)=>id==='missing'?null:{id,created_by_id:'reporter'}} };
  assertEquals((await safetyRecord(e,'Incident','own',worker)).id,'own');
  await assertRejects(()=>safetyRecord(e,'Incident','own',{...worker,id:'other'}));
  await assertRejects(()=>safetyRecord(e,'Incident','missing',mgr));
});
Deno.test('complete safety reads reject duplicate or truncated pages and follow valid cursors', async () => {
  assertEquals(await safetyPages({filter:async(_:any,o:any)=>o.cursor?{items:[{id:'b'}]}:{items:[{id:'a'}],next_cursor:'two'}}),[{id:'a'},{id:'b'}]);
  await assertRejects(()=>safetyPages({filter:async()=>({items:[],has_more:true})}));
  await assertRejects(()=>safetyPages({filter:async()=>({items:[{id:'a'}],next_cursor:'same'})}));
});
function dao(rows:any[]) { return { filter:async(q:any)=>({items:rows.filter(row=>Object.entries(q).every(([k,v])=>row[k]===v))}), create:async(p:any)=>{const row={...p,id:String(rows.length+1)};rows.push(row);return row;} }; }
Deno.test('incident follow-up reuses confirmed linked rows and never writes guessed risk or regulatory dates', async () => {
  const q:any[]=[], i:any[]=[];
  const incident = {id:'incident',status:'Reported',severity:'High',five_day_follow_up_due:'2026-12-28'};
  const entities={Incident:{get:async()=>incident},QualityItem:dao(q),ImprovementAction:dao(i)};
  const first=await prepareIncidentFollowUp(entities,mgr,incident.id);
  const second=await prepareIncidentFollowUp(entities,mgr,incident.id);
  assertEquals(first.created,2); assertEquals(second.created,0);
  assertEquals(q[0].status,'New'); assertEquals(i[0].status,'Identified');
  assertEquals(incident.five_day_follow_up_due,'2026-12-28');
  assertEquals(q[0].raised_by,'Reviewer');
  await assertRejects(()=>prepareIncidentFollowUp(entities,worker,incident.id));
});
Deno.test('partial follow-up resumes without duplicating successful row; duplicate links and closed incident refused', async () => {
  const q:any[]=[], i:any[]=[];
  const incident={id:'incident',status:'Reported'};
  const ents={Incident:{get:async()=>incident},QualityItem:dao(q),ImprovementAction:{...dao(i),create:async()=>{throw new Error('failure')}}};
  await assertRejects(()=>prepareIncidentFollowUp(ents,mgr,incident.id));
  assertEquals(q.length,1);
  await prepareIncidentFollowUp({...ents,ImprovementAction:dao(i)},mgr,incident.id);
  assertEquals(q.length,1); assertEquals(i.length,1);
  q.push({...q[0],id:'duplicate'});
  await assertRejects(()=>prepareIncidentFollowUp({...ents,ImprovementAction:dao(i)},mgr,incident.id));
  await assertRejects(()=>prepareIncidentFollowUp({...ents,Incident:{get:async()=>({...incident,status:'Closed'})}},mgr,incident.id));
  assertEquals(brisbaneCalendarDate(new Date('2026-12-20T15:00:00Z')),'2026-12-21');
});
