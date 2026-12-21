import React, {useState,useEffect} from 'react';
import {Link} from 'react-router-dom';
import {Bell, RefreshCw, AlertTriangle} from 'lucide-react';
import {base44} from '@/api/base44Client';
import {useRole} from '@/lib/useRole';
import {usePersonalReminders} from '@/lib/usePersonalReminders';
import {workflowHealthSnapshot} from '@/lib/workflowHealthSnapshot';
import {MODULE_DIRECTORY} from '@/lib/moduleDirectory';

const tones={Critical:'border-red-200 bg-red-50 text-red-900',Warning:'border-amber-200 bg-amber-50 text-amber-900',Info:'border-blue-200 bg-blue-50 text-blue-900'};
export default function PersonalReminderPanel(){
 const {user,can}=useRole();
 const query=usePersonalReminders();
 const [selected,setSelected]=useState([]);
 const [saving,setSaving]=useState(false);
 const [message,setMessage]=useState('');
 const settings=query.data?.settings;
 const managerIds=JSON.stringify(settings?.manager_ids||[]);
 useEffect(()=>{setSelected(JSON.parse(managerIds));setMessage('');},[managerIds,user?.id]);
 if(!can('notifications'))return null;
 const save=async()=>{
   setSaving(true);setMessage('');
   try{
     const tenant=user?.tenant_id||user?.data?.tenant_id;
     const response=await base44.functions.invoke('personalReminderOverview',{action:'save_settings',tenant_id:tenant,manager_ids:selected});
     if((response?.data??response)?.ok!==true)throw new Error('Update not confirmed.');
     await query.refetch();setMessage('Escalation recipients saved.');
   }catch(e){setMessage('Could not confirm recipients. Retry or contact your administrator.');}
   finally{setSaving(false);}
 };
 const permitted=(href)=>{
   if(href==='/notifications')return can('notifications');
   const match=MODULE_DIRECTORY.find(m=>m.path===href.split('?')[0]);
   return match&&can(match.key);
 };
 const rows=workflowHealthSnapshot.rows;
 const manager=['admin','Provider Administrator','Management','Compliance Manager','Compliance Administrator'].includes(user?.role);
 return <section className="rounded-xl border border-border bg-card p-4 space-y-3">
   <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-lg font-bold"><Bell size={19}/>Personal reminders</h2><button type="button" className="inline-flex min-h-10 gap-2 items-center rounded-lg border px-3 text-sm font-semibold" onClick={()=>query.refetch()} disabled={query.isFetching}><RefreshCw size={15} className={query.isFetching?'animate-spin':''}/>Refresh</button></div>
   <p className="text-sm text-muted-foreground">Checks your assigned tasks, invitations, renewals and verified roster links while signed in. Refreshes about once a minute while this app is visible. This is not background delivery when the app is closed.</p>
   {query.isPending?<p role="status" className="text-sm">Checking personal reminders…</p>:query.isError?<p role="alert" className="rounded-lg border border-amber-300 p-3 text-sm">Personal reminder verification is unavailable. Retry; missing data is not treated as no reminders.</p>:<>
     <p className="text-xs text-muted-foreground">Last checked {new Date(query.data.checked_at).toLocaleString('en-AU',{timeZone:'Australia/Brisbane'})} AEST · roster review: past 30 days and next 2 days</p>
     {query.data.unavailable.length>0 && <p role="alert" className="rounded-lg border border-amber-300 p-3 text-sm">Could not verify: {query.data.unavailable.join(', ')}. Review those sources manually.</p>}
     {!query.data.reminders.length&&!query.data.unavailable.length&&<p className="text-sm">No matching reminders found in the checked sources.</p>}
     <div className="grid gap-2 sm:grid-cols-2">{query.data.reminders.map(item=><article key={item.id} className={'rounded-lg border p-3 '+(tones[item.priority]||tones.Info)}><h3 className="font-bold">{item.title}</h3><p className="mt-1 break-words text-sm">{item.message}</p>{permitted(item.href)&&<Link className="mt-2 inline-flex min-h-9 items-center text-sm font-bold underline" to={item.href}>Open related workspace</Link>}</article>)}</div>
   </>}
   {settings&&<details className="rounded-lg border p-3"><summary className="cursor-pointer font-bold">Shift-note escalation recipients</summary><p className="my-2 text-sm text-muted-foreground">Select the approved management accounts to show 24- and 48-hour shift-note escalations in their in-app personal reminders. No manager is inferred.</p>
     {!settings.can_edit?<p role="alert">Business settings could not be confirmed.</p>:<><div className="space-y-2">{settings.options.map(option=><label key={option.id} className="flex gap-2 items-center text-sm"><input type="checkbox" checked={selected.includes(option.id)} onChange={e=>setSelected(ids=>e.target.checked?[...ids,option.id]:ids.filter(id=>id!==option.id))}/>{option.name} · {option.role}</label>)}</div><button type="button" disabled={saving} onClick={save} className="mt-3 rounded-lg bg-blue-700 text-white px-3 py-2 text-sm font-bold">{saving?'Saving…':'Save escalation recipients'}</button>{message&&<p role="status" className="mt-2 text-sm">{message}</p>}</>}
   </details>}
   {manager&&<details className="rounded-lg border border-amber-300 p-3"><summary className="cursor-pointer flex items-center gap-2 font-bold"><AlertTriangle size={18}/>Workflow delivery health — {rows.filter(r=>r.status==='inactive').length} paused at last review</summary><p className="my-2 text-sm">Snapshot from {workflowHealthSnapshot.observedOn}; not a live health monitor. A Base44 plan restriction or failed background run is not fixed by the signed-in reminder fallback. Check Base44 before relying on scheduled delivery.</p><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="p-2">Workflow</th><th className="p-2">Observed state</th><th className="p-2">Last reported run</th></tr></thead><tbody>{rows.map(row=><tr key={row.id} className="border-t"><td className="p-2 font-medium">{row.name}</td><td className="p-2">{row.status==='active'?'Marked active':row.reason==='workflows_not_available'?'Paused — plan restriction':row.reason==='consecutive_failures'?'Paused — repeated failures':'Paused'}{row.lastStatus==='failed'?' · last run failed':''}</td><td className="p-2">{row.lastRun?new Date(row.lastRun).toLocaleString('en-AU',{timeZone:'Australia/Brisbane'}):'Not reported'}</td></tr>)}</tbody></table></div></details>}
 </section>;
}
