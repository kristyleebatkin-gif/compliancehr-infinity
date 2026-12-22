import React,{useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Link} from 'react-router-dom';
import {AlertTriangle,FileCheck} from 'lucide-react';
import {base44} from '@/api/base44Client';
import {useRole} from '@/lib/useRole';
import {readSafetyRegister} from '@/lib/safetyRegisterRead';
import {chemicalEvidenceGaps,filteredChemicalQuery,safetyDashboardToday} from './riskChemicalQueries';

export default function ChemicalEvidenceReview({hazardClass}){
  const {user}=useRole(),tenant=user?.tenant_id||user?.data?.tenant_id,today=safetyDashboardToday();
  const [limit,setLimit]=useState(8);
  const {data,isPending,isError,refetch}=useQuery({
    queryKey:['risk-chemical-dashboard','chemical-evidence',tenant,user?.id,hazardClass,today],
    enabled:Boolean(tenant&&user?.id),
    queryFn:async()=>{
      const records=await readSafetyRegister(base44.entities.Chemical,filteredChemicalQuery(hazardClass),'name');
      const incomplete=records.map(record=>({id:record.id,name:record.name||'Unnamed record',gaps:chemicalEvidenceGaps(record,today)})).filter(r=>r.gaps.length);
      return {total:records.length,incomplete};
    },
  });
  return <section className="executive-glass-surface min-w-0 rounded-xl border border-header-foreground/20 p-5 text-header-foreground shadow-panel">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="flex items-center gap-2 text-base font-extrabold"><FileCheck className="h-5 w-5"/>Chemical source evidence</h2><p className="mt-1 text-xs">Recorded details and uploaded SDS only — not a determination of chemical safety or SDS validity.</p></div><Link to="/equipment-manuals?tab=msds" className="rounded-lg border border-header-foreground/30 px-3 py-2 text-sm font-bold hover:bg-workspace-navy">Review SDS library</Link></div>
    {isPending?<p className="mt-4 text-sm">Loading source information…</p>:isError?<p role="alert" className="mt-4 text-sm">Source information unavailable. <button className="underline" onClick={()=>refetch()}>Retry</button></p>:!data?<p className="mt-4 text-sm">No verified business scope.</p>:<>
      <div className="mt-4 grid gap-3 sm:grid-cols-2"><div className="rounded-lg border border-header-foreground/20 p-3"><p className="text-xs">Records needing source details</p><p className="mt-1 text-2xl font-extrabold tabular-nums">{data.incomplete.length}</p></div><div className="rounded-lg border border-header-foreground/20 p-3"><p className="text-xs">Required fields and upload reference present</p><p className="mt-1 text-2xl font-extrabold tabular-nums">{data.total-data.incomplete.length}</p></div></div>
      {!data.total?<p className="mt-4 text-sm">No accessible chemical records match this filter.</p>:!data.incomplete.length?<p className="mt-4 text-sm">No missing source fields found in these records. Review actual SDS documents before use.</p>:<ul className="mt-3 divide-y divide-header-foreground/20">{data.incomplete.slice(0,limit).map(r=><li key={r.id} className="flex items-start gap-3 py-3"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0"/><div className="min-w-0"><p className="break-words text-sm font-bold">{r.name}</p><p className="text-xs">Needs review: {r.gaps.join(' · ')}</p></div></li>)}</ul>}
      {data.incomplete.length>limit&&<button type="button" onClick={()=>setLimit(n=>n+8)} className="mt-3 rounded-lg border border-header-foreground/30 px-3 py-2 text-xs font-bold">Show more records</button>}
    </>}
  </section>;
}
