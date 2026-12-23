import React from 'react';
import { CheckCircle2, Download, Search, Clock, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Link } from 'react-router-dom';
import { downloadCsv } from '@/lib/csvExport';
import { BASE44_15_VERIFICATION_CHECKS } from '@/lib/masterControlAndAuditData';

const COMPLETION_13_ITEMS = [
  'Verify all 31 specification sections',
  'Verify every current module and palette',
  'Review every checkpoint with exact evidence',
  'Review each document template and approval history',
  'Verify skill instruction and competency sign-offs',
  'Test all role and tenant access boundaries',
  'Test workflow, escalation and notification delivery',
  'Verify live registers and persistence',
  'Verify approved brand colours and contrast',
  'Test export formats and content',
  'Verify AI tools and human approval gates',
  'Complete the 15 verification checks',
  'Record authorised acceptance with supporting evidence',
];

export function EndOfShiftWorkflowTab({
  eosForm,
  setEosForm,
  savingEos,
  handleSaveEndOfShiftChecklist,
}) {
  return (
    <div className="p-3 space-y-2.5 bg-card">
      <div className="rounded-xl border-2 border-[#0072FF] bg-indigo-50/60 p-2.5" style={{ borderTopWidth: '4px' }}>
        <h3 className="text-xs font-black uppercase tracking-wider text-indigo-950">
          End-of-shift observations
        </h3>
        <p className="text-xs font-semibold text-muted-foreground">
          Record reported support, safety checks and handover observations. This form does not clock out a shift, verify screening, post goal progress or cancel reminders.
        </p>
      </div>

      <form onSubmit={handleSaveEndOfShiftChecklist} className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        <div className="rounded-xl border-2 border-[#0A2B6D] bg-blue-50/30 p-2.5 space-y-2" style={{ borderTopWidth: '4px' }}>
          <div className="text-sm font-black uppercase text-blue-800">
            1. Shift, Clock-Out &amp; Transport Details
          </div>
          <div>
            <label className="text-xs font-bold text-foreground">Support worker (exact profile name) *</label>
            <Input aria-label="Support worker (exact profile name)"
              value={eosForm.workerName}
              onChange={(e) => setEosForm({ ...eosForm, workerName: e.target.value })}
              placeholder="e.g. Sarah Jenkins"
              className="h-9 text-xs bg-card"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-foreground">Participant (exact profile name) *</label>
            <Input aria-label="Participant (exact profile name)"
              value={eosForm.participantName}
              onChange={(e) => setEosForm({ ...eosForm, participantName: e.target.value })}
              placeholder="e.g. Liam O'Connor"
              className="h-9 text-xs bg-card"
            />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <label className="text-xs font-bold text-foreground">Shift Date</label>
              <Input aria-label="Shift Date"
                type="date"
                value={eosForm.shiftDate}
                onChange={(e) => setEosForm({ ...eosForm, shiftDate: e.target.value })}
                className="h-9 text-xs bg-card"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-foreground">Reported clock-out time *</label>
              <Input aria-label="Reported clock-out time"
                type="time"
                value={eosForm.clockOutTime}
                onChange={(e) => setEosForm({ ...eosForm, clockOutTime: e.target.value })}
                className="h-9 text-xs bg-card"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <label className="text-xs font-bold text-foreground">Vehicle Safety Check</label>
              <select aria-label="Vehicle Safety Check"
                value={eosForm.vehicleSafetyChecked}
                onChange={(e) => setEosForm({ ...eosForm, vehicleSafetyChecked: e.target.value })}
                className="h-9 w-full rounded border border-input bg-card px-2 text-xs"
              >
                <option value="">Select recorded outcome</option>
                <option>Yes — Passed</option>
                <option>Not Applicable (No Transport)</option>
                <option>Defect Reported</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-foreground">Travel (km)</label>
              <Input aria-label="Travel (km)"
                type="number"
                value={eosForm.travelKm}
                onChange={(e) => setEosForm({ ...eosForm, travelKm: e.target.value })}
                className="h-9 text-xs bg-card"
              />
            </div>
          </div>
        </div>

        <div className="rounded-xl border-2 border-[#5A00D6] bg-purple-50/30 p-2.5 space-y-2" style={{ borderTopWidth: '4px' }}>
          <div className="text-sm font-black uppercase text-muted-foreground">
            Support and goal observations
          </div>
          <div>
            <label className="text-xs font-bold text-foreground">Support Activities Completed *</label>
            <textarea aria-label="Support Activities Completed"
              rows={2}
              value={eosForm.activitiesCompleted}
              onChange={(e) => setEosForm({ ...eosForm, activitiesCompleted: e.target.value })}
              placeholder="Describe personal care, community access, or skill-building supports delivered..."
              className="w-full rounded border border-input bg-card p-1.5 text-xs"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-foreground">Goal observations (not linked) </label>
            <Input aria-label="Goal observations (not linked)"
              value={eosForm.goalProgress}
              onChange={(e) => setEosForm({ ...eosForm, goalProgress: e.target.value })}
              placeholder="e.g. Goal 2: Independent shopping & budgeting practiced"
              className="h-9 text-xs bg-card"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-foreground">Wellbeing &amp; Safety Observations</label>
            <Input
              value={eosForm.wellbeingObservations}
              onChange={(e) => setEosForm({ ...eosForm, wellbeingObservations: e.target.value })}
              placeholder="Mood, engagement, environment & safety observations..."
              className="h-9 text-xs bg-card"
            />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <label className="text-xs font-bold text-foreground">Medication Supervised</label>
              <select aria-label="Medication Supervised"
                value={eosForm.medicationSupervised}
                onChange={(e) => setEosForm({ ...eosForm, medicationSupervised: e.target.value })}
                className="h-9 w-full rounded border border-input bg-card px-2 text-xs"
              >
                <option value="">Select</option>
                <option value="No">No</option>
                <option value="Yes">Yes — reported supervision</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-foreground">Incident / Hazard</label>
              <select aria-label="Incident / Hazard"
                value={eosForm.incidentOrHazard}
                onChange={(e) => setEosForm({ ...eosForm, incidentOrHazard: e.target.value })}
                className="h-9 w-full rounded border border-input bg-card px-2 text-xs"
              >
                <option value="">Select</option>
                <option>None Observed</option>
                <option>Incident Logged in Clinic</option>
                <option>Hazard Logged in Register</option>
              </select>
            </div>
          </div>
        </div>

        <div className="rounded-xl border-2 border-[#00C6FF] bg-teal-50/40 p-2.5 flex flex-col justify-between space-y-2" style={{ borderTopWidth: '4px' }}>
          <div className="space-y-2">
            <div className="text-sm font-black uppercase text-teal-800">
              3. Worker Handover &amp; Final Declaration
            </div>
            <div>
              <label className="text-xs font-bold text-foreground">
                Handover notes (creates a pending review task)
              </label>
              <textarea aria-label="Handover notes (creates a pending review task)"
                rows={3}
                value={eosForm.handoverNotes}
                onChange={(e) => setEosForm({ ...eosForm, handoverNotes: e.target.value })}
                placeholder="Enter any follow-up actions or handover items for the incoming worker..."
                className="w-full rounded border border-input bg-card p-1.5 text-xs"
              />
            </div>
            <label className="flex items-start gap-1.5 text-xs font-bold text-foreground">
              <input
                type="checkbox"
                checked={eosForm.declarationAccepted}
                onChange={(e) => setEosForm({ ...eosForm, declarationAccepted: e.target.checked })}
                className="mt-0.5"
              />
              <span>
                I confirm these reported observations are accurate to the best of my knowledge and agree that the submitting account is recorded as the author. This is not a worker signature or verified shift approval.
              </span>
            </label>
          </div>

          <Button
            type="submit"
            disabled={savingEos || !eosForm.declarationAccepted}
            className="w-full bg-[#00C6FF] text-xs font-black text-white hover:bg-teal-700"
          >
            <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
            {savingEos ? 'Submitting Final Documentation...' : 'Save observations'}
          </Button>
        </div>
      </form>
      <div className="flex flex-wrap gap-2 text-sm"><Link className="underline text-brand" to="/rostering">Open rostering and service evidence</Link><Link className="underline text-brand" to="/communications">Open shift notes</Link><Link className="underline text-brand" to="/goals">Open participant goals</Link></div>
    </div>
  );
}

export function DevelopmentRegister31Tab({
  devSearch,
  setDevSearch,
  devRegisterRows,
}) {
  return (
    <div className="p-3 space-y-3 bg-card">
      <div className="rounded-xl border-2 border-[#FF2E9A] bg-pink-50/50 p-2.5" style={{ borderTopWidth: '4px' }}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          <div>
            <h3 className="text-xs font-black uppercase tracking-wider text-pink-950">
              Section 29 — Required 15-Point Base44 Verification Protocol
            </h3>
            <p className="text-xs font-semibold text-muted-foreground">
              Required verification checks — actual acceptance evidence is not recorded in this catalogue.
            </p>
          </div>
          <Button
            size="sm"
            onClick={() =>
              downloadCsv(
                'compliancehr-infinity-development-register-31.csv',
                [
                  { key: 'requirement_id', label: 'Requirement ID' },
                  { key: 'module', label: 'Module' },
                  { key: 'subject', label: 'Subject' },
                  { key: 'required_function', label: 'Required Function' },
                  { key: 'existing_status', label: 'Existing Status' },
                  { key: 'required_change', label: 'Required Change' },
                  { key: 'priority', label: 'Priority' },
                  { key: 'assigned_developer', label: 'Assigned Developer' },
                  { key: 'data_requirements', label: 'Data Requirements' },
                  { key: 'related_modules', label: 'Related Modules' },
                  { key: 'dependencies', label: 'Dependencies' },
                  { key: 'documents', label: 'Documents' },
                  { key: 'workflow', label: 'Workflow' },
                  { key: 'permissions', label: 'Permissions' },
                  { key: 'acceptance_criteria', label: 'Acceptance Criteria' },
                  { key: 'test_evidence', label: 'Test Evidence' },
                  { key: 'completion_status', label: 'Completion Status' },
                ],
                devRegisterRows
              )
            }
            className="h-9 bg-[#FF2E9A] px-2.5 text-xs font-black text-white hover:bg-pink-700"
          >
            <Download className="mr-1 h-3 w-3" />
            Export 17-Column Development Register (CSV/Excel)
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-1">
          {BASE44_15_VERIFICATION_CHECKS.map((chk) => (
            <div
              key={chk.id}
              className="rounded-lg border border-border bg-card p-1.5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-foreground">{chk.label}</span>
                <Clock className="h-4 w-4 shrink-0 text-muted-foreground" />
              </div>
              <p className="mt-0.5 text-xs font-semibold text-muted-foreground leading-tight">
                {chk.detail}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-black uppercase tracking-wider text-foreground">
            Section 30 — Master Development Register (All 31 Specification Sections · All 17 Mandatory Columns)
          </span>
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-2 top-1.5 h-3.5 w-3.5 text-purple-700" />
            <Input aria-label="Search REQ-001 to REQ-031"
              value={devSearch}
              onChange={(e) => setDevSearch(e.target.value)}
              placeholder="Search REQ-001 to REQ-031..."
              className="h-8 pl-7 text-[10px]"
            />
          </div>
        </div>

        <div className="max-h-[360px] overflow-auto rounded-xl border-2 border-[#5A00D6]">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="static lg:static top-0 z-10 text-white" style={{ background: 'var(--header-gradient)' }}>
              <tr>
                <th className="p-1.5 font-black text-white">Req ID</th>
                <th className="p-1.5 font-black text-white">Module &amp; Subject</th>
                <th className="p-1.5 font-black text-white">Required Function &amp; Change</th>
                <th className="p-1.5 font-black text-white">Priority &amp; Developer</th>
                <th className="p-1.5 font-black text-white">Data, Related Modules &amp; Docs</th>
                <th className="p-1.5 font-black text-white">Workflow &amp; Permissions</th>
                <th className="p-1.5 font-black text-white">Acceptance &amp; Test Evidence</th>
                <th className="p-1.5 font-black text-white">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-purple-200 bg-card">
              {devRegisterRows.map((row) => (
                <tr key={row.requirement_id} className="hover:bg-purple-50/50 align-top">
                  <td className="p-1.5 font-mono font-black text-foreground whitespace-nowrap">
                    {row.requirement_id}
                  </td>
                  <td className="p-1.5">
                    <div className="font-black text-foreground">{row.module}</div>
                    <div className="text-xs font-bold text-purple-700">{row.subject}</div>
                  </td>
                  <td className="p-1.5">
                    <div className="font-semibold text-foreground">{row.required_function}</div>
                    <div className="mt-0.5 text-xs text-blue-700">
                      <strong>Change:</strong> {row.required_change}
                    </div>
                  </td>
                  <td className="p-1.5 whitespace-nowrap">
                    <div className="font-black text-muted-foreground">{row.priority}</div>
                    <div className="text-xs text-foreground">{row.assigned_developer}</div>
                  </td>
                  <td className="p-1.5">
                    <div><strong>Entities:</strong> {row.data_requirements}</div>
                    <div><strong>Modules:</strong> {row.related_modules}</div>
                    <div><strong>Deps:</strong> {row.dependencies}</div>
                    <div><strong>Docs:</strong> {row.documents}</div>
                  </td>
                  <td className="p-1.5">
                    <div><strong>Workflow:</strong> {row.workflow}</div>
                    <div><strong>Permissions:</strong> {row.permissions}</div>
                  </td>
                  <td className="p-1.5">
                    <div><strong>Criteria:</strong> {row.acceptance_criteria}</div>
                    <div className="mt-0.5 text-muted-foreground font-semibold">
                      <strong>Evidence:</strong> {row.test_evidence}
                    </div>
                  </td>
                  <td className="p-1.5 whitespace-nowrap">
                    <span className="inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                      {row.completion_status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl border-2 border-[#5A00D6] bg-purple-50/40 p-2.5 space-y-2" style={{ borderTopWidth: '4px' }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-black uppercase tracking-wider text-foreground">
              Section 31 — Completion Requirements &amp; Formal Management Acceptance
            </h4>
            <p className="text-xs font-semibold text-muted-foreground">
              All 13 gates require documented acceptance. The catalogue alone cannot authorise management sign-off.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1">
          {COMPLETION_13_ITEMS.map((item) => (
            <div
              key={item}
              className="flex items-center gap-1.5 rounded border border-purple-200 bg-card px-2 py-1 text-xs font-bold text-foreground"
            >
              <Clock className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span>{item}</span>
            </div>
          ))}
        </div>

        <div role="status" className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm">
          <AlertCircle className="h-4 w-4 text-amber-600" />
          <span>Formal acceptance is not verified here. Review the evidence and authorised governance workflow before sign-off.</span>
          <Link to="/governance" className="font-medium underline text-brand">Open governance</Link>
        </div>
      </div>
    </div>
  );
}