import React, { useCallback, useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { RefreshCw, Database, AlertCircle } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { readDashboardCollection } from '@/lib/dashboardRecords';
import { summarizeLegacyIntake } from '@/lib/intakeReconciliation';

export default function CanonicalIntakeConsolidationBar() {
  const { user } = useAuth();
  const tenantId = user?.tenant_id || user?.data?.tenant_id;
  return <Reconciliation key={`${user?.id || ""}:${tenantId || ""}`} tenantId={tenantId} />;
}

function Reconciliation({ tenantId }) {
  const [state, setState] = useState({ loading: true });

  const checkLegacyRecords = useCallback(async () => {
    setState({ loading: true });
    if (!tenantId) { setState({ error: 'Select a business before checking legacy records.' }); return; }
    const [legacy, canonical] = await Promise.all([
      readDashboardCollection((options) => base44.entities.Intake.filter({ tenant_id: tenantId }, options)),
      readDashboardCollection((options) => base44.entities.IntakeCase.filter({ tenant_id: tenantId }, options)),
    ]);
    if (legacy.error || canonical.error) {
      setState({ error: 'Both registers must load completely before reconciliation. Retry or check access.' });
      return;
    }
    setState(summarizeLegacyIntake(legacy.items, canonical.items));
  }, [tenantId]);

  useEffect(() => { checkLegacyRecords(); }, [checkLegacyRecords]);

  return (
    <section aria-label="Legacy intake reconciliation" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2 font-semibold text-[#0A2B6D]">
          <Database className="h-5 w-5 shrink-0" aria-hidden="true" /> Legacy intake reconciliation
        </div>
        <button type="button" onClick={checkLegacyRecords} disabled={state.loading}
          className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-medium text-[#0A2B6D] hover:bg-slate-50 disabled:opacity-50">
          <RefreshCw aria-hidden="true" className={`h-4 w-4 ${state.loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>
      {state.loading ? <p role="status" className="mt-2 text-muted-foreground">Checking accessible register records…</p> :
        state.error ? <p role="alert" className="mt-2 flex items-start gap-2 text-amber-800"><AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />{state.error}</p> :
          <div className="mt-3 space-y-2">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[[state.legacyCount, 'Legacy referrals'], [state.canonicalCount, 'Canonical cases'], [state.possibleMatches, 'Possible NDIS ID matches'], [state.needsReview, 'Unmatched / ambiguous']].map(([count, label]) => (
                <div key={label} className="rounded-lg bg-slate-50 p-2.5"><p className="text-lg font-semibold tabular-nums text-[#0A2B6D]">{count}</p><p className="text-xs text-slate-600">{label}</p></div>
              ))}
            </div>
            <p className="text-xs leading-relaxed text-slate-600">Counts reflect accessible records in this business. Possible matches are not proof of migration. Review original referral, identity, consent, evidence and status in the participant intake register before creating or linking cases. No automatic merge or inherited approval.</p>
          </div>}
    </section>
  );
}
