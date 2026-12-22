import React, { useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useRole } from "@/lib/useRole";
import { useQuery } from "@tanstack/react-query";
import { readDashboardCollection } from "@/lib/dashboardRecords";
import { downloadCsv } from "@/lib/csvExport";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import ModuleShell from "@/components/module/ModuleShell";
import EmptyState from "@/components/EmptyState";
import { ShieldCheck, Download, RefreshCw } from "lucide-react";

const SCANS = [
  { entity: "Risk", label: "Risk" },
  { entity: "Incident", label: "Incident" },
  { entity: "Feedback", label: "Feedback" },
  { entity: "Complaint", label: "Complaint" },
  { entity: "IssueConcernBarrier", label: "Issue / Concern" },
  { entity: "TakeFive", label: "Take 5" },
  { entity: "SafetyCheck", label: "Safety check" },
];

const titleOf = (r) =>
  r.title || r.name || r.risk_name || r.summary || r.subject || r.feedback_type ||
  r.complaint_type || r.check_type || r.issue_type || r.item || "Untitled record";

const DAY = 24 * 60 * 60 * 1000;

function ageOf(r) {
  const base = r.review_completed_date || r.created_date;
  if (!base || !Number.isFinite(Date.parse(base)) || Date.parse(base)>Date.now()) return { days: null, status: "unknown", base: null };
  const days = Math.floor((Date.now() - new Date(base).getTime()) / DAY);
  const status = days >= 89 ? "audit_due" : days >= 70 ? "overdue" : days >= 60 ? "due_soon" : "current";
  return { days, status, base: base.slice(0, 10) };
}

const TONES = {
  unknown: { chip:"bg-warning/15 text-warning border border-warning/40",text:"Review date unknown",row:"bg-warning/5" },
  current: { chip: "bg-safe/10 text-safe border border-safe/30", text: "Current", row: "" },
  due_soon: { chip: "bg-warning/15 text-warning border border-warning/40", text: "Review due soon (yellow)", row: "bg-warning/10" },
  overdue: { chip: "bg-danger/15 text-danger border border-danger/40", text: "Overdue review (red)", row: "bg-danger/10" },
  audit_due: { chip: "bg-danger/20 text-danger border border-danger font-semibold", text: "Audit review flag (89 days)", row: "bg-danger/15" },
};


export default function ReviewDueBoard() {
  const [filter,setFilter]=useState("exceptions");
  const {user}=useRole();
  const tenant=user?.tenant_id || user?.data?.tenant_id;
  const ready=Boolean(user?.id && tenant);
  const query=useQuery({
    queryKey:['review-aging-board',user?.id,tenant],
    enabled:ready,
    queryFn:async()=>{
      const results=await Promise.all(SCANS.map(async ({entity,label})=>{
        const result=await readDashboardCollection(options=>base44.entities[entity].filter({tenant_id:tenant},{...options,sort:'-created_date'}));
        if(result.error || result.items.some(r=>r.tenant_id!==tenant)) throw new Error('Incomplete review register: '+label);
        return result.items.map(r=>({...r,_entity:entity,_label:label,...ageOf(r)}));
      }));
      return results.flat().sort((a,b)=>(b.days ?? Infinity)-(a.days ?? Infinity));
    },placeholderData:undefined,
  });
  const complete=ready && query.isSuccess && !query.isFetching;
  const items=complete?query.data:[];
  const loading=ready && (query.isPending || query.isFetching);

  const counts = useMemo(() => {
    const c = { all: items.length, current: 0, due_soon: 0, overdue: 0, audit_due: 0, unknown: 0 };
    items.forEach((i) => { c[i.status] += 1; });
    return c;
  }, [items]);

  const shown=filter==='all'?items:filter==='exceptions'?items.filter(i=>i.status!=='current'):items.filter(i=>i.status===filter);
  const exportCsv=()=>{
    if(!complete)return;
    downloadCsv('review-aging-evidence.csv',[
      {label:'Type',key:'type'},{label:'Record ID',key:'id'},{label:'Entered / last reviewed',key:'base'},
      {label:'Age in elapsed days',key:'days'},{label:'Review flag',key:'flag'},{label:'Last review completed',key:'completed'}
    ],shown.map(i=>({type:i._label,id:i.id,base:i.base,days:i.days,flag:TONES[i.status].text,completed:i.review_completed_date})));
  };

  return (
    <div className="space-y-4">
      <ModuleShell
        title="Review & Audit Board"
        subtitle="Age-based review flags for seven safety and quality registers: 60, 70 and 89 elapsed days. Separate employee, participant, site and quarterly business schedules require verified review dates and calendar rules."
        icon={ShieldCheck}
        moduleKey="compliance"
      />

      <div className="module-filter-bar flex flex-wrap items-center">
        {[
          { key: "exceptions", label: `Needs review (${complete?counts.all-counts.current:"—"})` },
          { key: "all", label: `All (${complete?counts.all:"—"})` },
          { key: "unknown", label: `Unknown (${complete?counts.unknown:"—"})` },
          { key: "due_soon", label: `Yellow - review due (${complete?counts.due_soon:"—"})` },
          { key: "overdue", label: `Red - overdue (${complete?counts.overdue:"—"})` },
          { key: "audit_due", label: `Audit due (${complete?counts.audit_due:"—"})` },
          { key: "current", label: `Current (${complete?counts.current:"—"})` },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setFilter(t.key)}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${filter === t.key ? "border-brand bg-brand text-brand-foreground" : "border-border bg-background hover:bg-muted"}`}
          >
            {t.label}
          </button>
        ))}
        <div className="flex-1" />
        <Button variant="outline" size="sm" onClick={exportCsv} disabled={!complete || shown.length === 0}>
          <Download className="h-4 w-4" /> Export CSV
        </Button>
        <Button variant="outline" size="sm" onClick={()=>query.refetch()} disabled={loading || !ready}>
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>

      {!ready ? <p role="alert" className="text-sm">A verified business workspace is required.</p> : query.isError ? <p role="alert" className="text-sm text-danger">The complete set of review registers could not be verified. Refresh before relying on this board.</p> : loading ? (
        <Card><CardContent className="p-10 text-center text-sm text-muted-foreground">Loading review board...</CardContent></Card>
      ) : shown.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          moduleKey="compliance"
          title="No records match this filter"
          message="The selected seven registers returned no matching age flags. Other statutory and operational review schedules are not verified here."
        />
      ) : (
        <div className="space-y-2">
          {shown.map((i) => {
            const tone = TONES[i.status];
            return (
              <div key={`${i._entity}-${i.id}`} className={`flex flex-wrap items-center gap-3 rounded-xl border border-border px-4 py-3 ${tone.row}`}>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${tone.chip}`}>{tone.text}</span>
                <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-semibold text-foreground">{i._label}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">{titleOf(i)}</span>
                <span className="text-xs text-muted-foreground">Entered / last reviewed: <b className="text-foreground">{i.base || "-"}</b></span>
                <span className="text-xs text-muted-foreground">{i.days===null?"Unknown age":i.days+" days"}</span>
                <span className="text-xs text-muted-foreground">By: <b className="text-foreground">{i.review_completed_by || i.created_by || "-"}</b></span>
                <span className="text-xs text-muted-foreground">Complete the documented review in its owning register</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}