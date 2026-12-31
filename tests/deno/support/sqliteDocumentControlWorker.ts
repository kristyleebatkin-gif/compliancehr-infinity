// Child process for synthetic document concurrency and controlled interruptions.
import {documentFixture} from './sqliteDocumentControlFixture.ts';
const [dir,id,request,fault]=Deno.args;
if(!dir||!/^worker-[0-9]+$/.test(id))throw Error('invalid fixture worker');
const f=documentFixture(dir,{fault,crash:code=>Deno.exit(code)});
try{
 Deno.writeTextFileSync(dir+'/'+id+'.ready','ready',{createNew:true});
 const until=Date.now()+15000;
 for(;;){try{Deno.statSync(dir+'/go');break;}catch(e){if(!(e instanceof Deno.errors.NotFound))throw e;}
  if(Date.now()>until)throw Error('barrier timeout');await new Promise(r=>setTimeout(r,5));}
 console.log(JSON.stringify(await f.execute(JSON.parse(request))));
}finally{f.close();}
