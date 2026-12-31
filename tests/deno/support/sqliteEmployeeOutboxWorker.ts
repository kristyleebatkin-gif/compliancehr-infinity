// Isolated subprocess worker, invoked only by the SQLite fixture tests.
import {runStagedEmployeeEmailCommand} from '../../../base44/shared/employeeCommunicationOutboxCandidate.ts';
import {createSqliteFixture,NOW,REQUEST,type Binding} from './sqliteEmployeeOutboxFixture.ts';
const [dir,id,mode,fault,variant,bindingJson]=Deno.args;
if(!dir||!/^worker-[0-9]+$/.test(id)||!['run','consume'].includes(mode))throw Error('Invalid synthetic worker');
const f=createSqliteFixture(dir,{fault,crash:code=>Deno.exit(code)});
try {
 Deno.writeTextFileSync(dir+'/'+id+'.ready','ready',{createNew:true});
 const until=Date.now()+15000;
 for(;;){
  try {Deno.statSync(dir+'/go');break;}catch(error){if(!(error instanceof Deno.errors.NotFound))throw error;}
  if(Date.now()>until)throw Error('Synthetic start barrier timeout');
  await new Promise(resolve=>setTimeout(resolve,5));
 }
 const result=mode==='consume'?await f.adapter.atomicallyConsume(JSON.parse(bindingJson) as Binding):
  await runStagedEmployeeEmailCommand(variant==='changed'?{...REQUEST,body:'Different synthetic body'}:REQUEST,f.adapter,()=>NOW);
 console.log(JSON.stringify(result));
}finally{f.close();}
