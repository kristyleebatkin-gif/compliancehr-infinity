import React from 'react';
import { GOVERNMENT_INTEGRATION_EVIDENCE, integrationEvidenceTotals, evaluateIntegrationEvidence } from '@/lib/governmentIntegrationEvidence';
export default function GovernmentIntegrationEvidence(){
 const rows=GOVERNMENT_INTEGRATION_EVIDENCE;
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const totals=integrationEvidenceTotals(rows,today);
 return <section className="rounded-xl border border-sky-200 bg-white p-3 text-[#0A2B6D] sm:p-4" aria-label="Government integration evidence tracker">
   <h3 className="text-sm font-extrabold">Government integration evidence</h3>
   <p className="mt-1 text-xs">Source and connector catalogue review, 23 Dec 2026. Missing evidence is not proof no external agreement exists. This is not a live connection test.</p>
   <dl className="my-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
    {[[totals.contracts,'Contracts verified'],[totals.testAccess,'Test access verified'],[totals.operational,'Production verified'],[totals.currentAttestation,'Current attestation'],[totals.marketing,'Marketing permitted']].map(([count,label])=><div key={label} className="rounded-lg border border-sky-200 bg-sky-50 p-2"><dt className="text-xs">{label}</dt><dd className="text-lg font-bold">{count}/{totals.total}</dd></div>)}
   </dl>
   <div className="grid gap-2 md:grid-cols-2">
    {rows.map(row=><article key={row.id} className="rounded-lg border border-sky-200 p-3"><h4 className="text-sm font-bold">{row.name}</h4><p className="mt-1 text-xs">{row.purpose}</p><p className="mt-1 text-xs font-semibold text-amber-900">Blocked — approval and access evidence required</p><p className="mt-1 text-xs">{row.evidence}</p><p className="mt-1 text-xs"><b>Next evidence:</b> {row.dependency}</p><p className="mt-1 text-xs">Marketing: {evaluateIntegrationEvidence(row,today).marketing} · {row.reviewer}</p><a className="mt-2 inline-block text-xs font-semibold underline" href={row.source} target="_blank" rel="noreferrer">Official access pathway</a></article>)}
   </div>
 </section>;
}
