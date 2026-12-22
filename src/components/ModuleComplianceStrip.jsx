import React from 'react';
import { AlertTriangle, Clock3, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { MODULE_TRACKERS } from '@/lib/moduleTrackers';
import { useModuleTrackerCounts } from '@/lib/useModuleTrackerCounts';
import { useRole } from '@/lib/useRole';
import { useAuth } from '@/lib/AuthContext';
import { trackerActor } from '@/lib/moduleTrackerEvidence';

const APP_COLOURS = ['#0072FF', '#5A00D6', '#FF2E9A', '#A100FF', '#00C6FF'];

const GRADIENT_BORDER_STYLE = {
  border: '2px solid transparent',
  background:
    'linear-gradient(#ffffff, #ffffff) padding-box, linear-gradient(120deg, #00C6FF 0%, #0072FF 28%, #5A00D6 62%, #FF2E9A 100%) border-box',
  color: '#0A2B6D',
};

export default function ModuleComplianceStrip({ path: requested }) {
  const path = requested;
  const {user} = useRole();
  const {isAuthenticated} = useAuth();
  const query = useModuleTrackerCounts(path,user);
  const items = MODULE_TRACKERS[path];
  const counts = isAuthenticated && trackerActor(user) && query.allowed ? query.data : null;
  const loadError = !isAuthenticated || !trackerActor(user) || !query.allowed || query.isError;
  if (!items) return <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0A2B6D]" role="status"><AlertTriangle className="h-3.5 w-3.5"/>Module tracker not configured</span>;
  if (loadError) {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[11px] font-extrabold text-[#0A2B6D] shadow-2xs"
        style={GRADIENT_BORDER_STYLE}
      >
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" style={{ color: '#FF2E9A' }} />
        <span style={{ color: '#0A2B6D' }}>Compliance counts unavailable</span>
      </span>
    );
  }
  if (!counts) {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[11px] font-extrabold text-[#0A2B6D] shadow-2xs"
        style={GRADIENT_BORDER_STYLE}
      >
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 animate-pulse" style={{ color: '#0072FF' }} />
        <span style={{ color: '#0A2B6D' }}>Checking tracker…</span>
      </span>
    );
  }

  const alerts = counts.filter((c) => c.value > 0);
  const totalOpen = alerts.reduce((sum, a) => sum + a.value, 0);
  const incomplete = counts.some(c => c.value === null);
  const refreshing = query.isFetching || query.isStale || query.fetchStatus === 'paused';

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[11px] font-extrabold text-[#0A2B6D] shadow-2xs"
        style={GRADIENT_BORDER_STYLE}
      >
        <ShieldCheck className="h-3.5 w-3.5 shrink-0" style={{ color: '#0072FF' }} />
        <span style={{ color: '#0A2B6D' }}>
          {counts.every(c => c.value === null) ? 'Tracker counts unavailable' : `${refreshing ? 'Previous check: ' : ''}${incomplete ? 'At least ' : ''}${totalOpen} tracked attention finding${totalOpen === 1 ? '' : 's'}`}
        </span>
      </span>

      <span
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[11px] font-extrabold text-[#0A2B6D] shadow-2xs"
        style={GRADIENT_BORDER_STYLE}
      >
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" style={{ color: '#5A00D6' }} />
        <span style={{ color: '#0A2B6D' }}>
          Evidence and audit readiness: not assessed here
        </span>
      </span>

      {refreshing && <span role="status" className="text-[11px] font-semibold text-[#0A2B6D]">{query.fetchStatus === 'paused' ? 'Source check paused' : query.isFetching ? 'Rechecking sources…' : 'Source check may be stale'}{query.dataUpdatedAt ? ' · Last checked ' + new Date(query.dataUpdatedAt).toLocaleString('en-AU',{timeZone:'Australia/Brisbane'}) : ''}</span>}
      {incomplete && <span role="status" className="inline-flex items-center gap-1.5 rounded-full border border-amber-400 px-3 py-0.5 text-[11px] font-bold text-[#0A2B6D]"><AlertTriangle className="h-3.5 w-3.5"/>Some source counts unavailable</span>}
      {alerts.map((a, idx) => {
        const symCol = APP_COLOURS[(idx + 2) % APP_COLOURS.length];
        return (
          <span
            key={a.label}
            title={a.label}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[11px] font-extrabold text-[#0A2B6D] shadow-2xs"
            style={GRADIENT_BORDER_STYLE}
          >
            {a.mode === 'soon' ? (
              <Clock3 className="h-3.5 w-3.5 shrink-0" style={{ color: symCol }} />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" style={{ color: symCol }} />
            )}
            <span style={{ color: '#0A2B6D' }}>
              {a.value} {a.label}
            </span>
          </span>
        );
      })}
    </div>
  );
}