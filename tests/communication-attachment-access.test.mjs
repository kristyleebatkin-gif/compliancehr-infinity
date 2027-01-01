import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCommunicationAttachments, confirmCommunicationAttachment } from '../src/lib/communicationAttachmentAccess.js';
const scope={id:'worker-a',tenantId:'tenant-a',role:'Support Worker'};
const actor={id:scope.id,tenant_id:scope.tenantId,role:scope.role,account_status:'Active',access_approved:true};
const attachment={name:'Synthetic.pdf',uri:'private://fixture/file.pdf'};
const record={id:'record-a',tenant_id:scope.tenantId,attachments_json:JSON.stringify([attachment])};
const link='https://storage.example.invalid/signed/fixture';
const page=(row=record)=>({items:[row],has_more:false});
function fixture({pages=[page(),page()],auth=actor,result={signed_url:link},onSign,onRead}={}){
 const calls=[];
 const client={auth:{me:async()=>typeof auth==='function'?auth():auth},entities:{CommunicationEntry:{filter:async(...args)=>{
   calls.push(['filter',...args]);onRead?.(calls.length);return pages.shift();
 }}},integrations:{Core:{CreateFileSignedUrl:async(...args)=>{calls.push(['sign',...args]);onSign?.();return result;}}}};
 return {calls,client};
}
function invoke(f,changes={}){return confirmCommunicationAttachment({client:f.client,scope,currentScope:()=>scope,record,attachment,...changes});}
test('fresh exact record before and after user-context signing',async()=>{
 const f=fixture();
 assert.equal(await invoke(f),link);
 assert.deepEqual(f.calls,[
 ['filter',{id:record.id,tenant_id:scope.tenantId},{limit:2,fields:['id','tenant_id','attachments_json']}],
 ['sign',{file_uri:attachment.uri,expires_in:300}],
 ['filter',{id:record.id,tenant_id:scope.tenantId},{limit:2,fields:['id','tenant_id','attachments_json']}]
 ]);
});
for(const [name,value] of [
 ['nonarray','{}'],['malformed','['],['legacy direct URL',JSON.stringify([{name:'a',url:'https://example.invalid'}])],
 ['direct URI URL',JSON.stringify([{name:'a',uri:'https://example.invalid'}])],
 ['unsafe scheme',JSON.stringify([{name:'a',uri:'javascript:alert(1)'}])],
 ['path traversal',JSON.stringify([{name:'a',uri:'private://a/../b'}])],
 ['encoded traversal',JSON.stringify([{name:'a',uri:'private://a/%2e%2e/b'}])],
 ['duplicate URI',JSON.stringify([attachment,{...attachment,name:'b'}])],
 ['conflicting URL field',JSON.stringify([{...attachment,url:'https://example.invalid'}])],
 ['invalid filename',JSON.stringify([{...attachment,name:'a\nBcc:'}])],
 ['too many',JSON.stringify(Array.from({length:21},(_,i)=>({name:'a'+i,uri:'private://a'+i})))],
])test(name+' explicitly unavailable',()=>assert.deepEqual(parseCommunicationAttachments(value),{items:[],unavailable:true}));
for(const [name,changes,opts] of [
 ['foreign displayed tenant',{record:{...record,tenant_id:'other'}},{}],
 ['wrong displayed attachment',{attachment:{...attachment,name:'wrong'}},{}],
 ['foreign fresh record',{}, {pages:[page({...record,tenant_id:'other'})]}],
 ['wrong record ID',{}, {pages:[page({...record,id:'other'})]}],
 ['missing exact tuple',{}, {pages:[page({...record,attachments_json:'[]'})]}],
 ['ambiguous returned rows',{}, {pages:[{items:[record,{...record,id:'other'}],has_more:false}]}],
 ['incomplete list',{}, {pages:[{items:[record],has_more:true,next_cursor:'cursor'}]}],
 ['suspended actor',{}, {auth:{...actor,account_status:'Suspended'}}],
 ['swapped actor',{}, {auth:{...actor,id:'other'}}],
])test(name+' does not sign',async()=>{
 const f=fixture(opts);await assert.rejects(invoke(f,changes));assert.equal(f.calls.some(c=>c[0]==='sign'),false);
});
for(const [name,result] of [
 ['missing signed link',{}],['signed HTTP',{signed_url:'http://example.invalid'}],
 ['signed URL credentials',{signed_url:'https://user:pw@example.invalid'}],
 ['error with signed URL',{signed_url:link,error:'denied'}],
])test(name+' not returned for opening',async()=>{
 const f=fixture({result});await assert.rejects(invoke(f));assert.equal(f.calls.filter(c=>c[0]==='sign').length,1);
});
test('changed attachment after signing discards link',async()=>{
 const f=fixture({pages:[page(),page({...record,attachments_json:'[]'})]});
 await assert.rejects(invoke(f));assert.equal(f.calls.filter(c=>c[0]==='sign').length,1);
});
test('late scope change discards link without second lookup',async()=>{
 let now=scope;const f=fixture({onSign:()=>{now={...scope,id:'other'};}});
 await assert.rejects(invoke(f,{currentScope:()=>now}));assert.equal(f.calls.filter(c=>c[0]==='filter').length,1);
});
test('all six active callers delegate; held participant diary cannot resolve or expose attachments',()=>{
 const paths=['communications/CommunicationDiary','communications/EmployeeCommLog','communications/Inbox','communications/ShiftNotes','communications/StaffCommPanel','employee/EmployeeCommunicationRecord'];
 for(const p of paths){const s=readFileSync(new URL('../src/components/'+p+'.jsx',import.meta.url),'utf8');assert.match(s,/<CommunicationAttachments record=\{/);assert.doesNotMatch(s,/openAttachment\(/);}
 const diary=readFileSync(new URL('../src/components/communications/ProfileCommDiary.jsx',import.meta.url),'utf8');
 assert.match(diary,/withheld until stable record identity/);assert.doesNotMatch(diary,/base44\.|CommunicationAttachments|ReplyDialog|openAttachment/);
 const component=readFileSync(new URL('../src/components/communications/CommunicationAttachments.jsx',import.meta.url),'utf8');
 assert.match(component,/keyMatches\(captured\)/);assert.match(component,/window\.open\(url,'_blank','noopener,noreferrer'\)/);
});
