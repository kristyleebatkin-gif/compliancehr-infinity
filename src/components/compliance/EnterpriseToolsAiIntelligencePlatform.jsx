import React,{useState,useEffect,useCallback,useRef} from 'react';
import {Link} from 'react-router-dom';
import {base44} from '@/api/base44Client';
import {useAuth} from '@/lib/AuthContext';
import {Button} from '@/components/ui/button';
import {Cpu,RefreshCw,ArrowUpRight} from 'lucide-react';
import EnterpriseAiCopilotSuite from '@/components/compliance/EnterpriseAiCopilotSuite';
import {emptyEnterpriseTelemetry,intelligenceScope,readEnterpriseTelemetry,observedCount} from '@/lib/enterpriseIntelligenceTruth';

const tabs=[
 ['ai-platform','Assistant workspaces'],['compliance-engine','Compliance & organisational health'],
 ['ndis-explorer','Evidence & knowledge'],['search-forms','Search & forms'],['workflow-quality','Workflow & data quality'],
];
const registers=[
 ['intakes','Intake cases','/intake'],['skills','Checklist records','/checklists'],['reviews','Participant review records','/review-due'],
 ['audits','Internal audit records','/compliance'],['risks','Risk records','/risks'],['incidents','Incident records','/incidents'],
 ['communications','Communication records','/communications'],['consents','Consent evidence','/compliance'],
 ['serviceDelivery','Shift records','/roster'],['goals','Goal evidence','/goals'],
];
const health=[
 ['NDIS compliance','/ndis-portal'],['Aged care compliance','/compliance'],['Workforce compliance','/hr'],
 ['Governance','/operations-centre'],['Audit assurance','/auditor-portal'],['Documentation','/documents'],
 ['Risk assurance','/risks'],['Financial reconciliation','/invoicing'],
];
const knowledge=[
 ['NDIS workspace','/ndis-portal'],['Aged care & compliance','/compliance'],['Governance','/operations-centre'],
 ['Quality & improvement','/quality'],['Risk register','/risks'],['Policies & procedures','/documents'],['Skills development','/training'],
];
const workflow=[
 ['Workflow failures','/operations-centre'],['Stalled workflows','/operations-centre'],['Active escalations','/incidents'],
 ['Missed reviews','/review-due'],['Missed audits','/compliance'],['Missing approvals','/operations-centre'],
 ['Duplicate & orphaned records','/documents'],['Evidence & signatures','/documents'],['Consent review','/compliance'],
 ['Certificate expiry','/certificates'],['Policy review dates','/documents'],['Emergency reviews','/emergency-response'],
];
function Links({items,measurement=false}){
 return <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{items.map(([label,path])=><Link key={label} to={path} className="flex items-start justify-between gap-2 rounded-xl border border-border bg-card p-3 hover:border-brand"><div>{measurement&&<div className="mb-1 text-sm font-semibold text-muted-foreground">Not measured</div>}<div className="text-xs font-semibold">{label}</div></div><ArrowUpRight className="h-4 w-4 shrink-0 text-brand"/></Link>)}</div>;
}
export default function EnterpriseToolsAiIntelligencePlatform(){
 const {user}=useAuth();
 const [activeTab,setActiveTab]=useState('ai-platform');
 const scope=intelligenceScope(user),scopeKey=JSON.stringify(scope);
 const current=useRef(scope);current.current=scope;
 const generation=useRef(0);
 const [snapshot,setSnapshot]=useState(null),[busy,setBusy]=useState(false);
 const telemetry=snapshot?.key===scopeKey?snapshot.data:emptyEnterpriseTelemetry();
 const load=useCallback(async()=>{
   const token=++generation.current,captured=current.current,key=JSON.stringify(captured);
   const visible=()=>token===generation.current&&JSON.stringify(current.current)===key?current.current:null;
   setBusy(true);setSnapshot(null);
   try {
     const data=await readEnterpriseTelemetry(base44,captured,visible);
     if(token===generation.current&&JSON.stringify(current.current)===key)setSnapshot({key,data});
   }catch{
     if(token===generation.current&&JSON.stringify(current.current)===key)setSnapshot({key,data:emptyEnterpriseTelemetry()});
   }finally{if(token===generation.current)setBusy(false);}
 },[]);
 useEffect(()=>{load();return()=>{generation.current++;};},[load,scopeKey]);
 return <section aria-label="Enterprise Tools and Intelligence Platform" className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-sm">
   <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-[#0A2B6D] to-[#5A00D6] p-4 text-white">
    <div><div className="flex items-center gap-2 text-lg font-semibold"><Cpu className="h-5 w-5"/>Enterprise intelligence</div><p className="mt-1 text-sm text-white/90">Register observations, workspace navigation and verification status</p></div>
    <Button size="sm" variant="outline" className="bg-white text-[#0A2B6D]" disabled={busy||!scope} onClick={load}><RefreshCw className="mr-1 h-4 w-4"/>Check register observations</Button>
   </div>
   <div className="flex flex-wrap gap-2">{tabs.map(([id,label])=><button key={id} type="button" aria-pressed={activeTab===id} onClick={()=>setActiveTab(id)} className={'rounded-lg border px-3 py-2 text-xs font-semibold '+(activeTab===id?'bg-[#0A2B6D] text-white':'bg-card text-foreground')}>{label}</button>)}</div>
   {activeTab==='ai-platform'&&<EnterpriseAiCopilotSuite/>}
   {activeTab==='compliance-engine'&&<div className="space-y-2"><h3 className="text-sm font-semibold">Assessment status</h3><p role="status" className="text-xs text-muted-foreground">No compliance percentage or readiness status is measured here. Independent evidence, applicable obligations and reviewer approval are required.</p><Links items={health} measurement/></div>}
   {activeTab==='ndis-explorer'&&<div className="space-y-4">
    <div className="space-y-2"><h3 className="text-sm font-semibold">Observed register rows (up to 50 per source)</h3><p role="status" className="text-xs text-muted-foreground">{!scope?'An authorised management workspace is required for these observations.':busy?'Checking register observations…':'Only returned rows with matching stored tenant IDs are counted, up to 50 per source. Results may be cached; empty or unavailable pages are not measured. These are not register totals, verified access, evidence completeness or achieved outcomes.'}</p>
    <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">{registers.map(([key,label,path])=><Link key={key} to={path} className="rounded-lg border border-border bg-card p-3"><span className="block text-base font-semibold tabular-nums">{observedCount(telemetry[key])}</span><span className="text-xs text-muted-foreground">{label}</span></Link>)}</div></div>
    <div className="space-y-2"><h3 className="text-sm font-semibold">Knowledge and evidence review</h3><p className="text-xs text-muted-foreground">Open a source workspace to inspect records. Evidence pack generation and standards mapping are paused until independently verified.</p><Links items={knowledge}/></div>
   </div>}
   {activeTab==='search-forms'&&<div className="space-y-2"><h3 className="text-sm font-semibold">Search and forms</h3><p role="status" className="text-xs text-muted-foreground">Cross-register search is paused in this panel until returned record scope is independently checked. Open the relevant authorised workspace. Form autofill and conditional rules must be checked in their individual workflows.</p><Links items={registers.map(([,label,path])=>[label,path])}/></div>}
   {activeTab==='workflow-quality'&&<div className="space-y-3"><h3 className="text-sm font-semibold">Workflow and data-quality measurements</h3><p role="status" className="text-xs text-muted-foreground">These controls are not measured here. Bulk execution is paused pending verified rule-specific authorization, record receipts, and recovery evidence.</p><Links items={workflow} measurement/></div>}
 </section>;
}
