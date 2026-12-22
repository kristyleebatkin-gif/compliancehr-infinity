import { assertEquals } from 'jsr:@std/assert';
import { newModuleBucket, recordModuleRead, completeModuleRead } from '../../base44/shared/moduleOverviewEvidence.ts';

const ok = (value: unknown): PromiseFulfilledResult<unknown> => ({ status: 'fulfilled', value });
const failed = (): PromiseRejectedResult => ({ status: 'rejected', reason: new Error('fixture unavailable') });
const count = {index: 0, kind: 'count'};
const group = {index: 0, kind: 'agg', field: 'status'};
const extra = {index: 0, kind: 'count2', entity: 'Other'};

Deno.test('true empty and zero count remain verified, including required secondary counts', () => {
  const b=newModuleBucket(true);
  recordModuleRead(b,count,ok(0)); recordModuleRead(b,group,ok({rows:[]})); recordModuleRead(b,extra,ok(0));
  assertEquals(completeModuleRead(b,['Other']),{scan_state:'verified',total:0,breakdown:[],counts:{Other:0}});
});
Deno.test('count or aggregation outage never becomes zero or verified history', () => {
  for (const kind of ['count','agg','extra']) {
    const b=newModuleBucket(true);
    recordModuleRead(b,count,kind==='count'?failed():ok(2));
    recordModuleRead(b,group,kind==='agg'?failed():ok({rows:[{status:'Open',count:2}]}));
    recordModuleRead(b,extra,kind==='extra'?failed():ok(0));
    assertEquals(completeModuleRead(b,['Other']),{scan_state:'unavailable',total:null,breakdown:[],counts:{}});
  }
});
Deno.test('missing, malformed, partial, negative, duplicate or inconsistent aggregate is refused', () => {
  for (const response of [undefined, {}, {rows:null}, {rows:[],next_cursor:'next'}, {rows:[],truncated:true}, {rows:[],has_more:true},
    {rows:[{status:'Open',count:'2'}]}, {rows:[{status:'Open',count:-1}]},
    {rows:[{status:'Open',count:1},{status:'Open',count:1}]}, {rows:[{status:'Open',count:1}]}]) {
    const b=newModuleBucket(true);
    recordModuleRead(b,count,ok(2)); recordModuleRead(b,group,ok(response));
    assertEquals(completeModuleRead(b).scan_state,'unavailable');
  }
  const b=newModuleBucket(true); recordModuleRead(b,count,ok(0));
  assertEquals(completeModuleRead(b).scan_state,'unavailable');
});
Deno.test('invalid primary/secondary counts fail closed; ordinary ungrouped count works', () => {
  for (const value of [null,undefined,'0',-1,0.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1]) {
    const b=newModuleBucket(false); recordModuleRead(b,count,ok(value));
    assertEquals(completeModuleRead(b).total,null);
  }
  const b=newModuleBucket(false); recordModuleRead(b,count,ok(9));
  assertEquals(completeModuleRead(b).total,9);
  assertEquals(completeModuleRead(b,['Other']).scan_state,'unavailable');
});
Deno.test('verified nonzero grouped count preserves source breakdown and missing labels', () => {
  const b=newModuleBucket(true);
  recordModuleRead(b,group,ok({rows:[{status:'Pending',count:2},{status:null,count:1}]})); recordModuleRead(b,count,ok(3));
  assertEquals(completeModuleRead(b),{scan_state:'verified',total:3,breakdown:[{label:'Pending',count:2},{label:'Unspecified',count:1}],counts:{}});
});
