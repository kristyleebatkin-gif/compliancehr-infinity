import React, { useEffect, useState, useCallback, useRef } from 'react';
import { base44, getClientTenantContext } from '@/api/base44Client';
import { useRole } from '@/lib/useRole';
import { approvedClientScope, sameClientScope } from '@/lib/clientScopedEntities';
import { calculateTrainingCoverage, coverageBusinessDate, TRAINING_COVERAGE_ROLES } from '@/lib/trainingCoverageEvidence';
import { fetchAllRecords } from '@/lib/csvExport';
import SectionCard from '@/components/SectionCard';
import ScoreRing from '@/components/ScoreRing';
import { Users, BadgeCheck, Clock, AlertTriangle } from 'lucide-react';


const Tile = ({ icon: Icon, label, value, tone }) => (
  <div className="flex items-center gap-3 rounded-xl border border-border/60 bg-card p-4">
    <div className={`rounded-lg p-2 ${tone}`}><Icon className="h-4 w-4" /></div>
    <div>
      <p className="text-xl font-bold leading-tight">{value}</p>
      <p className="text-xs font-semibold text-foreground/60">{label}</p>
    </div>
  </div>
);

export default function ComplianceReadiness(){
  const {user,can}=useRole();
  const scope=approvedClientScope(getClientTenantContext(),user);
  if(!scope||!can('compliance')||!TRAINING_COVERAGE_ROLES.includes(user?.role))return <div role="alert" className="rounded-xl border border-border p-4 text-sm">Workforce training observations require authorised access to all four source registers. Personal or restricted register access is not a complete workforce view.</div>;
  return <ScopedComplianceReadiness key={scope.key} scope={scope}/>;
}

function ScopedComplianceReadiness({scope}){
  const [coverage,setCoverage]=useState(null);
  const [loading,setLoading]=useState(true);
  const [loadError,setLoadError]=useState('');
  const request=useRef(0),alive=useRef(true);
  const current=useCallback(()=>alive.current&&sameClientScope(scope,getClientTenantContext()),[scope.key]);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;request.current++;};},[]);

  const load=useCallback(async()=>{
    if(!current())return;
    const generation=++request.current;
    setLoading(true);setLoadError('');setCoverage(null);
    try{
      const fresh=await base44.auth.me();
      if(!current()||approvedClientScope(getClientTenantContext(),fresh)?.key!==scope.key||!TRAINING_COVERAGE_ROLES.includes(fresh.role))throw new Error('Account scope changed.');
      const own={tenant_id:scope.tenant};
      const [staff,modules,completions,certificates]=await Promise.all([
        fetchAllRecords(base44.entities.StaffProfile,{...own,status:'Active'},'id',500,['id','tenant_id','full_name','status']),
        fetchAllRecords(base44.entities.TrainingModule,{status:'Active'},'id',500,['id','tenant_id','title','status']),
        fetchAllRecords(base44.entities.TrainingCompletion,{...own,learner_type:'Employee'},'id',500,['id','tenant_id','employee_id','learner_type','learner_id','training_module_id','completed_date','expiry_date','status']),
        fetchAllRecords(base44.entities.Certificate,own,'id',500,['id','tenant_id','staff_id','training_module_id','issue_date','expiry_date','status','certificate_number','issued_by']),
      ]);
      if(!current()||generation!==request.current)return;
      const confirmed=await base44.auth.me();
      if(!current()||generation!==request.current)return;
      if(approvedClientScope(getClientTenantContext(),confirmed)?.key!==scope.key||!TRAINING_COVERAGE_ROLES.includes(confirmed.role))throw new Error('Account scope changed.');
      setCoverage(calculateTrainingCoverage({tenant:scope.tenant,staff,modules,completions,certificates,today:coverageBusinessDate()}));
    }catch{
      if(current()&&generation===request.current)setLoadError('Training and certification records could not be loaded completely. Observations are withheld until all source data loads.');
    }finally{if(current()&&generation===request.current)setLoading(false);}
  },[current,scope.key]);
  useEffect(()=>{load();return()=>{request.current++;};},[load]);
  const {staffCount,moduleCount,readiness,currentPairs,expiredPairs,unverifiedPairs,revokedPairs,unlinkedRecords,expiring,moduleProgress}=coverage||{staffCount:0,moduleCount:0,readiness:null,currentPairs:[],expiredPairs:[],unverifiedPairs:[],revokedPairs:[],unlinkedRecords:0,expiring:[],moduleProgress:[]};
  if(!sameClientScope(scope,getClientTenantContext()))return <div role="alert" className="p-4 text-sm">Account scope changed. Reopen this view.</div>;
  return (
    <div className="space-y-4">
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-border border-t-foreground" />
        </div>
      ) : loadError || !coverage ? (
        <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <p>{loadError || 'Training observations are unavailable.'}</p>
          <button type="button" onClick={load} className="mt-3 rounded-lg border border-border px-3 py-2 font-semibold">Retry loading</button>
        </div>
      ) : (
        <div className="space-y-4">
          <SectionCard
            title="Recorded Training & Certification Coverage"
            description="Observed exact-ID current records divided by active staff × visible active local/shared modules. This is a record observation only, not a competency, issuer, assignment-specific or workforce compliance determination."
          >
            <div className="flex flex-col items-center gap-4 lg:flex-row">
              {readiness === null ? (
                <div role="status" className="rounded-xl border border-border/60 p-4 text-sm text-muted-foreground">
                  Coverage cannot be calculated until there are active staff and active training modules.
                </div>
              ) : <ScoreRing value={readiness} label="Recorded coverage" neutral />}
              <div className="grid w-full flex-1 gap-3 sm:grid-cols-2">
                <Tile icon={Users} label="Active staff" value={staffCount} tone="bg-brand/10 text-brand" />
                <Tile icon={BadgeCheck} label="Current recorded pairs" value={currentPairs.length} tone="bg-safe/15 text-safe" />
                <Tile icon={Clock} label="Unconfirmed pairs" value={unverifiedPairs.length} tone="bg-warning/15 text-warning" />
                <Tile icon={Clock} label="Expiring in 60 days" value={expiring.length} tone="bg-warning/15 text-warning" />
                <Tile icon={AlertTriangle} label="Expired pairs" value={expiredPairs.length} tone="bg-red-600/15 text-red-600 dark:text-red-300" />
                <Tile icon={AlertTriangle} label="Revoked evidence pairs" value={revokedPairs.length} tone="bg-red-600/15 text-red-600 dark:text-red-300" />
              </div>
            </div>
            {unlinkedRecords > 0 && (
              <p role="status" className="mt-3 text-xs text-warning">
                {unlinkedRecords} training or certificate record(s) lack an exact active staff and module link. They are excluded from this observation; no names, titles or dates have been inferred.
              </p>
            )}
          </SectionCard>

          <SectionCard title="Training Module Progress" description="Share of observed active staff with an exact current recorded pair for each visible module">
            {moduleCount === 0 ? (
              <p className="text-sm text-muted-foreground">No active training modules yet.</p>
            ) : (
              <div className="space-y-3">
                {moduleProgress.map((m) => (
                  <div key={m.id}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-semibold">{m.title}{m.shared?" (shared master)":""}</span>
                      <span className="text-foreground/60">{staffCount > 0 ? `${m.done}/${staffCount} staff (${Math.round(m.pct)}%)` : 'Not calculable — no active staff'}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-brand transition-all duration-500"
                        style={{ width: `${m.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          <SectionCard title="Upcoming Certification Expiries" description="Current recorded pairs expiring within the next 60 Brisbane calendar days; unconfirmed evidence is not included.">
            {expiring.length === 0 ? (
              <p className="text-sm text-muted-foreground">No expiring pairs in the observed, confirmed-date records. Review excluded or unconfirmed evidence separately.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {expiring.map((p) => {
                  const days = p.days;
                  const urgent = days <= 14;
                  return (
                    <div key={p.key} className="flex items-center justify-between gap-2 rounded-xl border border-border/60 p-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{p.staffName}</div>
                        <div className="truncate text-[11px] text-foreground/50">{p.moduleTitle}</div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className={`rounded-full px-2 py-0.5 text-xs font-semibold ${urgent ? 'bg-red-600/15 text-red-600 dark:text-red-300' : 'bg-warning/15 text-warning'}`}>
                          {days <= 0 ? 'Today' : `${days} day${days === 1 ? '' : 's'}`}
                        </div>
                        <div className="mt-0.5 text-[11px] text-foreground/40">{p.expiry_date}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SectionCard>
        </div>
      )}
    </div>
  );
}