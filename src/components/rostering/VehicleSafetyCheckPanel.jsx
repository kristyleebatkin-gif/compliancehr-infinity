import React,{useState,useEffect} from 'react';
import {useLocation} from 'react-router-dom';
import {Car, AlertTriangle} from 'lucide-react';
import {base44} from '@/api/base44Client';
import {useRole} from '@/lib/useRole';
const checks=[['tyres_pressure','Tyres and pressure'],['lights_indicators','Lights and indicators'],['brakes_steering','Brakes and steering'],['windscreen_mirrors','Windscreen and mirrors'],['seatbelts_restraints','Seatbelts and restraints'],['fuel_warning_lights','Fuel and warning lights'],['first_aid_fire_equipment','First aid and fire equipment']];
const initial=()=>({shift_id:'',vehicle_registration:'',current_kms:'',answers:{},safe_to_operate:null,hazards_defects:'',control_action:'',worker_signature:'',acknowledged:false,submission_id:crypto.randomUUID()});
export default function VehicleSafetyCheckPanel(){
 const {user,can}=useRole();const location=useLocation();
 const [open,setOpen]=useState(()=>new URLSearchParams(location.search).has('vehicle-check'));
 const [data,setData]=useState(null),[form,setForm]=useState(initial),[error,setError]=useState(''),[receipt,setReceipt]=useState(null),[busy,setBusy]=useState(false);
 const tenant=user?.tenant_id||user?.data?.tenant_id;
 const update=(key,value)=>setForm(f=>({...f,[key]:value}));
 const call=async(body)=>{const r=await base44.functions.invoke('vehicleSafetySelfService',{...body,tenant_id:tenant});const d=r?.data??r;if(d?.ok!==true)throw new Error(d?.error||'Inspection could not be verified.');return d;};
 const load=async()=>{setBusy(true);setError('');try{setData(await call({action:'list'}));}catch(e){setData(null);setError(e?.response?.data?.error||e.message||'Could not load your rostered shifts.');}finally{setBusy(false);}};
 useEffect(()=>{if(open)load();},[open,tenant,user?.id]);
 useEffect(()=>{if(new URLSearchParams(location.search).has('vehicle-check'))setOpen(true);},[location.search]);
 if(!can('frontline-hub')||!tenant)return null;
 const submit=async(e)=>{
   e.preventDefault();setBusy(true);setError('');setReceipt(null);
   try{const result=await call({...form,current_kms:form.current_kms===''?null:Number(form.current_kms),action:'submit'});setReceipt(result);setForm(initial());setData(await call({action:'list'}));}
   catch(e){setError(e?.response?.data?.error||e.message||'Save could not be confirmed. Refresh before retrying.');}
   finally{setBusy(false);}
 };
 const eligible=data?.shifts||[];
 const field='mt-1 w-full min-h-11 rounded-lg border border-border bg-background px-3 py-2 text-foreground';
 return <details open={open} onToggle={e=>setOpen(e.currentTarget.open)} className="rounded-xl border border-blue-200 bg-card p-4 shadow-sm">
   <summary className="cursor-pointer flex items-center gap-2 font-bold text-foreground"><Car className="text-blue-600" size={20}/>Vehicle safety check · my rostered shift</summary>
   <p className="mt-2 text-sm text-muted-foreground">Complete this check before using a vehicle for supports. This records your own inspection, not independent certification or permission to drive. Checks open within two hours of the shift and during the shift.</p>
   {error&&<p role="alert" className="my-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">{error}</p>}
   {receipt&&<p role="status" className={'my-2 rounded-lg p-3 text-sm font-semibold '+(receipt.result==='Successful'?'bg-green-50 text-green-900':'bg-red-50 text-red-900')}>{receipt.result==='Successful'?'Inspection recorded. Continue to follow your vehicle safety policy.':'Unsuccessful inspection recorded. Do not use the vehicle; follow isolation and supervisor reporting procedures.'} Receipt: {receipt.id}</p>}
   {busy&&!data?<p className="mt-2 text-sm" role="status">Checking your roster…</p>:!data?<button className="mt-2 rounded-lg border px-3 py-2" onClick={load}>Retry</button>:!eligible.length?<p className="mt-3 text-sm">No verified linked shift is currently within the inspection window. Ask rostering to review unlinked shifts.</p>:<form className="mt-3 space-y-4" onSubmit={submit}>
      <label className="block text-sm font-semibold">Your shift<select className={field} required value={form.shift_id} onChange={e=>update('shift_id',e.target.value)}><option value="">Select a shift</option>{eligible.map(s=><option key={s.id} value={s.id}>{s.date} · {s.start_time}–{s.end_time} · {s.result}</option>)}</select></label>
      <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-semibold">Vehicle registration<input className={field} required maxLength={15} value={form.vehicle_registration} onChange={e=>update('vehicle_registration',e.target.value)}/></label><label className="text-sm font-semibold">Current odometer (km)<input className={field} required min="0" max="2000000" step="any" type="number" value={form.current_kms} onChange={e=>update('current_kms',e.target.value)}/></label></div>
      <fieldset className="space-y-2"><legend className="font-bold text-sm">Inspection items</legend>{checks.map(([key,label])=><div key={key} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2 text-sm"><span>{label}</span><div className="flex gap-4"><label className="flex items-center gap-1"><input required type="radio" name={key} checked={form.answers[key]===true} onChange={()=>update('answers',{...form.answers,[key]:true})}/>Yes</label><label className="flex items-center gap-1"><input required type="radio" name={key} checked={form.answers[key]===false} onChange={()=>{update('answers',{...form.answers,[key]:false});update('safe_to_operate',false);}}/>No</label></div></div>)}</fieldset>
      <fieldset className="space-y-2"><legend className="font-bold text-sm">Safe to operate?</legend><div className="flex flex-wrap gap-4"><label className="flex items-center gap-1"><input type="radio" name="safe" required checked={form.safe_to_operate===true} disabled={checks.some(([k])=>form.answers[k]!==true)} onChange={()=>update('safe_to_operate',true)}/>Yes</label><label className="flex items-center gap-1"><input type="radio" name="safe" required checked={form.safe_to_operate===false} onChange={()=>update('safe_to_operate',false)}/>No</label></div></fieldset>
      {form.safe_to_operate===false&&<p className="flex gap-2 items-center rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-900"><AlertTriangle size={18}/>Do not drive an unsafe vehicle. Isolate it and report to your supervisor.</p>}
      <label className="block text-sm font-semibold">Hazards or defects<textarea className={field} required={form.safe_to_operate===false} maxLength={2000} value={form.hazards_defects} onChange={e=>update('hazards_defects',e.target.value)}/></label>
      <label className="block text-sm font-semibold">Control or isolation action<textarea className={field} required={form.safe_to_operate===false} maxLength={2000} value={form.control_action} onChange={e=>update('control_action',e.target.value)}/></label>
      <label className="block text-sm font-semibold">Type your recorded name ({data.staff_name})<input required className={field} value={form.worker_signature} onChange={e=>update('worker_signature',e.target.value)}/></label>
      <label className="flex gap-2 text-sm"><input type="checkbox" required checked={form.acknowledged} onChange={e=>update('acknowledged',e.target.checked)}/>I personally completed this inspection and confirm the answers reflect the actual condition.</label>
      <button type="submit" disabled={busy} className="min-h-11 rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy?'Saving…':'Record inspection'}</button>
   </form>}
 </details>;
}
