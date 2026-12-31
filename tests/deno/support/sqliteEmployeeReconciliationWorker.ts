// Test-only process worker: plan before barrier, append after concurrent start.
import {reconciliationFixture,fixtureRequest} from './sqliteEmployeeReconciliationFixture.ts';
const [dir,id,reviewer,reviewId,fault]=Deno.args;
if(!dir||!/^worker-[0-9]+$/.test(id))throw Error('invalid synthetic worker');
const f=reconciliationFixture(dir,{reviewer,fault,crash:code=>Deno.exit(code)});
try{
 const prepared=await f.prepare(fixtureRequest(dir),reviewId);
 if(!prepared)throw Error('worker did not obtain initial plan');
 Deno.writeTextFileSync(dir+'/'+id+'.ready','ready',{createNew:true});
 const until=Date.now()+15000;
 for(;;){try{Deno.statSync(dir+'/go');break;}catch(e){if(!(e instanceof Deno.errors.NotFound))throw e;}if(Date.now()>until)throw Error('barrier timeout');await new Promise(r=>setTimeout(r,5));}
 console.log(JSON.stringify(await f.append(prepared)));
}finally{f.close();}
