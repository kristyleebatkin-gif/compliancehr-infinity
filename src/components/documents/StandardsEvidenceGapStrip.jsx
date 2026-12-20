import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { readDashboardCollection } from '@/lib/dashboardRecords';
import {
  ShieldCheck, AlertTriangle, Filter, FileCheck2, Users,
} from 'lucide-react';

const CORE_STANDARDS_MAP = [
  {
    id: 'ndis-1',
    code: 'Rights & consent',
    title: 'Rights, Informed Choice & Privacy Consent',
    categories: ['Rights & Responsibilities', 'Privacy', 'Participant', 'Consent'],
    docTypes: ['Participant Handbook', 'Service Agreement', 'Consent to Share Information'],
  },
  {
    id: 'ndis-2',
    code: 'Governance',
    title: 'Provider Governance & Operational Management',
    categories: ['Governance', 'Policy', 'Quality', 'Operations', 'Compliance'],
    docTypes: ['Contract', 'Policy'],
  },
  {
    id: 'ndis-3',
    code: 'Service delivery',
    title: 'Provision of Supports & Care Delivery',
    categories: ['Clinical', 'Procedure', 'Human Resources', 'Training'],
    docTypes: ['Participant Support Plan', 'Qualifications', 'NDIS Plan'],
  },
  {
    id: 'ndis-4',
    code: 'Safety',
    title: 'Safe Environment, Worker Screening & Medication',
    categories: ['WHS', 'Risk', 'Risk Management', 'Incident Management', 'Medication', 'Mandatory'],
    docTypes: ['NDIS Worker Screening', 'Police Check', 'First Aid Certificate', 'CPR Certificate', 'Home Risk Assessment'],
  },
];

export default function StandardsEvidenceGapStrip({
  onlyGaps = false,
  onToggleOnlyGaps,
}) {
  const { user } = useAuth();
  const tenantId = user?.tenant_id || user?.data?.tenant_id;
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [coverage, setCoverage] = useState([]);
  const [ackSummary, setAckSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function loadCoverage() {
      try {
        setLoading(true); setError(''); setCoverage([]); setAckSummary(null);
        if (!tenantId) throw new Error('Select a business first.');
        const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Brisbane', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
        const part = (type) => parts.find(p => p.type === type)?.value;
        const todayStr = `${part('year')}-${part('month')}-${part('day')}`;
        const collections = await Promise.all(['DocumentControl', 'Policy', 'EmployeeDocument', 'ParticipantDocument', 'DocumentAcknowledgement', 'PolicyAcknowledgement'].map(name =>
          readDashboardCollection(options => base44.entities[name].filter({ tenant_id: tenantId }, options))));
        if (cancelled) return;
        if (collections.some(c => c.error)) throw new Error('One or more accessible document registers could not be loaded completely.');
        const [docControls, policies, empDocs, partDocs, acks, polAcks] = collections.map(c => c.items);
        const totalAcks = acks.length + polAcks.length;

        const rows = CORE_STANDARDS_MAP.map((std) => {
          const matchedControls = docControls.filter((d) =>
            std.categories.includes(d.document_category)
          );
          const matchedPolicies = policies.filter((p) =>
            std.categories.includes(p.category)
          );
          const matchedEmp = empDocs.filter((e) =>
            std.docTypes.includes(e.document_type)
          );
          const matchedPart = partDocs.filter((p) =>
            std.docTypes.includes(p.document_type)
          );

          const totalItems =
            matchedControls.length +
            matchedPolicies.length +
            matchedEmp.length +
            matchedPart.length;

          const expiredOrReviewCount =
            matchedControls.filter((d) => d.status === 'Review' || (d.review_date && d.review_date < todayStr)).length +
            matchedPolicies.filter((p) => p.status === 'Expired' || (p.review_date && p.review_date < todayStr)).length +
            matchedEmp.filter((e) => e.status === 'Expired' || (e.expiry_date && e.expiry_date < todayStr)).length +
            matchedPart.filter((p) => p.status === 'Expired' || p.status === 'Missing').length;

          return {
            ...std,
            totalItems,
            expiredOrReviewCount,
            hasGap: totalItems === 0 || expiredOrReviewCount > 0,
          };
        });

        setCoverage(rows);
        setAckSummary(totalAcks);
      } catch (e) {
        if (!cancelled) setError(e.message || 'Evidence register unavailable.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadCoverage();
    return () => {
      cancelled = true;
    };
  }, [tenantId, user?.id, retry]);

  const visibleStandards = onlyGaps ? coverage.filter((c) => c.hasGap) : coverage;

  return (
    <section className="overflow-hidden rounded-2xl border-2 border-[#0A2B6D] bg-white shadow-sm">
      <div className="flex flex-col gap-3 bg-[#F0F7FF] px-4 py-3 sm:flex-row sm:items-center sm:justify-between border-b border-sky-200">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0A2B6D] text-white">
            <FileCheck2 className="h-4 w-4 text-[#00C6FF]" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#0072FF]">
                Vault evidence discovery
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-white px-2.5 py-0.5 text-[11px] font-extrabold text-[#0A2B6D]">
                <Users className="h-3 w-3 text-[#0072FF]" />
                {ackSummary == null ? "—" : ackSummary} acknowledgement records
              </span>
            </div>
            <p className="text-xs font-semibold text-[#0A2B6D]/80">
              Candidate documents grouped by topic. Counts do not establish regulatory coverage, current evidence or staff acknowledgement rates.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onToggleOnlyGaps && (
            <button
              type="button"
              onClick={onToggleOnlyGaps}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                onlyGaps
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'border border-[#0072FF] bg-white text-[#0A2B6D] hover:bg-sky-50'
              }`}
            >
              <Filter className="h-3.5 w-3.5" />
              <span>{onlyGaps ? 'Showing detected gaps' : 'Show detected gaps'}</span>
            </button>
          )}
          <Link
            to="/governance"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A2B6D] px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-[#0072FF]"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#00C6FF]" />
            <span>Controlled Governance Register</span>
          </Link>
        </div>
      </div>

      {loading && <p role="status" className="p-4 text-sm text-slate-600">Reading accessible evidence registers…</p>}
      {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm text-amber-900">{error}<button onClick={() => setRetry(n => n + 1)} className="rounded-lg border px-3 py-2">Retry</button></div>}
      {!loading && !error && (
        <div className="grid grid-cols-1 gap-2.5 p-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {visibleStandards.length === 0 ? (
            <div className="col-span-full flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-800">
              No missing-category or overdue flags detected by this limited check. Independent evidence review is still required.
            </div>
          ) : (
            visibleStandards.map((std) => (
              <div
                key={std.id}
                className={`rounded-xl border p-3 ${
                  std.hasGap
                    ? 'border-amber-200 bg-amber-50/50'
                    : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#0072FF]">
                    {std.code}
                  </span>
                  {std.hasGap ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                      <AlertTriangle className="h-3 w-3 text-amber-600" />
                      {std.expiredOrReviewCount > 0 ? `${std.expiredOrReviewCount} Review/Expired` : 'Evidence Needed'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-800">
                      Review required
                    </span>
                  )}
                </div>
                <div className="mt-1 text-xs font-extrabold text-[#0A2B6D]">
                  {std.title}
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] font-bold text-slate-600">
                  <span>{std.totalItems} candidate records</span>
                  <span className="text-slate-600">{std.expiredOrReviewCount} flagged</span>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}