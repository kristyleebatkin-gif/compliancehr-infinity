import React,{useEffect,useRef,useState} from 'react';
import {base44} from '@/api/base44Client';
import {useRole} from '@/lib/useRole';
import {Button} from '@/components/ui/button';
import {downloadCsv} from '@/lib/csvExport';
import {staffGoalActor,selectedStaffId,readStaffGoalDirectory,readStaffGoalRows} from '@/lib/staffGoalSafety';
import StaffGoalForm from '@/components/goals/StaffGoalForm';

const errorMessage='Staff goal records could not be verified. Refresh the checked page or ask HR to review the employee link.';
const columns=['staff_name','goal','category','progress','status','target_date','support_needed'].map(key=>({key,label:key.replaceAll('_',' ')}));
function CheckedStaffGoals({scope,initialId}){
 const current=useRef(scope);current.current=scope;
 const generation=useRef(0);
 const [staffId,setStaffId]=useState(initialId||''),[directory,setDirectory]=useState(null),[dirCursor,setDirCursor]=useState(null);
 const [result,setResult]=useState(null),[cursor,setCursor]=useState(null),[reload,setReload]=useState(0),[error,setError]=useState(''),[dirError,setDirError]=useState(''),[editing,setEditing]=useState(null),[exporting,setExporting]=useState(false);
 const [notice,setNotice]=useState(''),[held,setHeld]=useState(false);
 const isCurrent=()=>generation.current>0?current.current:null;
 useEffect(()=>{generation.current=1;return()=>{generation.current=0;};},[]);
 useEffect(()=>{
  if(initialId||!scope.manager)return;
  let alive=true;setDirectory(null);setDirError('');
  readStaffGoalDirectory(base44,scope,()=>alive?isCurrent():null,dirCursor).then(data=>{if(alive)setDirectory(data);}).catch(()=>{if(alive)setDirError(errorMessage);});
  return()=>{alive=false;};
 },[dirCursor,reload]);
 useEffect(()=>{
  let alive=true;setResult(null);setError('');
  if(!staffId)return;
  readStaffGoalRows(base44,scope,()=>alive?isCurrent():null,staffId,cursor).then(data=>{if(alive)setResult(data);}).catch(()=>{if(alive)setError(errorMessage);});
  return()=>{alive=false;};
 },[staffId,cursor,reload]);
 const changeStaff=id=>{setResult(null);setEditing(null);if(!held)setNotice('');setCursor(null);setStaffId(id);};
 const refresh=()=>{setResult(null);setCursor(null);setReload(n=>n+1);};
 const exportPage=async()=>{
  setExporting(true);setError('');
  try{
   const checked=await readStaffGoalRows(base44,scope,isCurrent,staffId,cursor);
   if(!isCurrent())return;
   downloadCsv('Staff-Goal-Checked-Page.csv',columns,checked.items);
  }catch{if(isCurrent())setError(errorMessage);}
  finally{if(isCurrent())setExporting(false);}
 };
 return <section className="space-y-3" aria-label="Staff goals">
  <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-bold">Staff’s own goals</h2><Button size="sm" variant="outline" disabled={!!editing||exporting} onClick={refresh}>Refresh checked records</Button></div>
  {!initialId&&scope.manager&&<div className="space-y-2">
   <label className="block text-sm font-medium" htmlFor="checked-staff">Employee profile</label>
   <select id="checked-staff" value={staffId} disabled={!!editing||exporting||!directory} className="w-full rounded-md border bg-card p-2 text-sm" onChange={e=>changeStaff(e.target.value)}>
    <option value="">Select a verified employee</option>
    {directory?.items.map(p=><option key={p.id} value={p.id}>{p.full_name} — {p.email}</option>)}
   </select>
   {directory?.unavailable>0&&<p role="status" className="text-xs text-muted-foreground">{directory.unavailable} employee profile(s) on this page require HR to complete identity details.</p>}
   {dirError&&<p role="alert" className="text-sm text-destructive">{dirError}</p>}
   {directory?.has_more&&<Button variant="outline" size="sm" disabled={!!editing||exporting} onClick={()=>{changeStaff('');setDirCursor(directory.next_cursor);}}>Next employee page</Button>}
   {dirCursor&&<Button variant="outline" size="sm" disabled={!!editing||exporting} onClick={()=>{changeStaff('');setDirCursor(null);}}>First employee page</Button>}
  </div>}
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
  {notice&&<p role="status" className="text-sm">{notice}</p>}
  {held&&<p role="alert" className="text-sm text-destructive">A previous save could not be confirmed. New and edit actions are held in this workspace. Review the refreshed records and reconcile with HR before reopening the workspace; do not repeat an uncertain save.</p>}
  {staffId&&!result&&!error&&<p role="status" className="text-sm">Checking employee and goal records…</p>}
  {result&&<>
   <div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-sm mr-auto">{result.profile.full_name} · {result.profile.status}</p>
    <Button size="sm" variant="outline" disabled={exporting||!!editing||!result.items.length} onClick={exportPage}>Export checked page</Button>
    <Button size="sm" disabled={held||!!editing||exporting||result.profile.status==='Inactive'} onClick={()=>setEditing({})}>New staff goal</Button>
   </div>
   <p className="text-xs text-muted-foreground">Only the checked page is shown. Progress is recorded, not independently approved. Historical identity changes require HR review.</p>
   {!result.items.length&&<p className="text-sm">No matching goals in this checked page.</p>}
   {result.items.map(goal=><article key={goal.id} className="space-y-2 rounded-xl border bg-card p-3">
    <h3 className="font-semibold break-words text-sm">{goal.goal}</h3>
    <p className="text-xs text-muted-foreground">{goal.status} · {goal.progress}%{goal.target_date?' · Target '+goal.target_date:''}</p>
    {goal.category&&<p className="text-xs break-words">{goal.category}</p>}
    {goal.support_needed&&<p className="text-sm whitespace-pre-wrap break-words">{goal.support_needed}</p>}
    {goal.staff_name!==result.profile.full_name&&<p className="text-xs text-muted-foreground">Historical employee name: {goal.staff_name}. Editing withheld.</p>}
    <Button size="sm" variant="outline" disabled={held||!!editing||exporting||goal.staff_name!==result.profile.full_name||!goal.updated_date||result.profile.status==='Inactive'} onClick={()=>setEditing(goal)}>Edit goal</Button>
   </article>)}
   <div className="flex flex-wrap gap-2">
    {cursor&&<Button size="sm" variant="outline" disabled={!!editing||exporting} onClick={()=>{setResult(null);setCursor(null);}}>First goal page</Button>}
    {result.has_more&&<Button size="sm" variant="outline" disabled={!!editing||exporting||cursor===result.next_cursor} onClick={()=>{setResult(null);setCursor(result.next_cursor);}}>Next goal page</Button>}
   </div>
   {editing&&<StaffGoalForm scope={scope} current={isCurrent} profile={result.profile} record={editing.id?editing:null} onUncertain={()=>setHeld(true)} onClose={()=>{setEditing(null);if(held)refresh();}} onSaved={()=>{setEditing(null);setNotice('Goal record saved and read back.');refresh();}}/>}
  </>}
 </section>;
}
export default function StaffGoals({profile}){
 const {user}=useRole(),scope=staffGoalActor(user),initialId=selectedStaffId(scope,profile);
 if(!scope||(profile&&!initialId))return <p role="alert" className="text-sm">An active approved employee link and matching business are required to open staff goals.</p>;
 return <CheckedStaffGoals key={JSON.stringify([scope,initialId])} scope={scope} initialId={initialId}/>;
}
