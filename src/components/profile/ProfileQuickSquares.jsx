import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44, getClientTenantContext } from '@/api/base44Client';
import { useRole } from '@/lib/useRole';
import { legacyRosterUiScope, invokeLegacyRoster, requireLegacyRosterPage } from '@/lib/legacyRosterUiSafety';
import { safeUrl } from '@/lib/safeUrl';
import { workforce } from '@/lib/workforceClient';
import { Clock, BellRing, CalendarClock, Target, Receipt, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import EmployeeProfileSection from '@/components/profile/EmployeeProfileSection';
import MyAvailability from '@/components/rostering/MyAvailability';

/* Coloured squares at the top of the records column. Staff: Timesheets, Alerts
   & Availability, then Emergency Information. Participants: Roster, Goals,
   Steps & Invoice Copies (no timesheets or availability), then Emergency
   Information with their Personal Emergency Plan. Intake Readiness now lives
   with the forms column in the profile layout. */
const validId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(value) && value !== '__unlinked__';
const exactField = (value, field) => {
  const top = value?.[field], nested = value?.data?.[field];
  return top && nested && top !== nested ? null : top || nested || '';
};

// UI cache and response guard; native RLS and the server remain the actual data boundary.
export function profileQuickScope(user, profile, kind, personal) {
  if (!validId(user?.id) || user.account_status !== 'Active' || user.access_approved !== true ||
      !user.role || user.role === 'Platform Owner' || !['staff','participant'].includes(kind) || !validId(profile?.id)) return null;
  const actorTenant = exactField(user, 'tenant_id'), profileTenant = exactField(profile, 'tenant_id');
  if (actorTenant === null || !validId(profileTenant)) return null;
  // Preserve the existing non-personal native admin register's own explicit profile
  // selection; a tenant-role account can only view matching tenant profiles.
  if (actorTenant !== profileTenant && !(user.role === 'admin' && !personal && !actorTenant)) return null;
  if (personal) {
    const linked = exactField(user, kind === 'staff' ? 'personal_staff_profile_id' : 'personal_participant_profile_id');
    if (linked === null) return null;
    const linkedId = linked === '__unlinked__' ? '' : linked;
    if (linkedId ? linkedId !== profile.id : !(user.email && profile.email === user.email)) return null;
  }
  return { actorId:user.id, role:user.role, tenantId:profileTenant, profileId:profile.id, kind, personal };
}

const sameScope = (a,b) => Boolean(a && b && ['actorId','role','tenantId','profileId','kind','personal'].every(key => a[key] === b[key]));
const unavailable = () => new Error('Profile records could not be confirmed.');
function selectedRows(data, scope, matches, { paged = true } = {}) {
  const ids = new Set();
  if (!data || data.error || !Array.isArray(data.items) ||
      (paged && (typeof data.has_more !== 'boolean' || (data.has_more && (typeof data.next_cursor !== 'string' || !data.next_cursor.trim())))) ||
      data.items.some(row => !validId(row?.id) || ids.has(row.id) || !ids.add(row.id) ||
        exactField(row,'tenant_id') !== scope.tenantId || !matches(row))) throw unavailable();
  return { items:data.items, more:paged && data.has_more };
}

export default function ProfileQuickSquares({ profile, kind, personal = false }) {
  const { user } = useRole();
  const scope = profileQuickScope(user, profile, kind, personal);
  if (!scope) return <p role="alert">Profile records are unavailable until the current account and profile are confirmed.</p>;
  return <ScopedProfileQuickSquares key={JSON.stringify(scope)} profile={profile} scope={scope} />;
}

function ScopedProfileQuickSquares({ profile, scope }) {
  const { kind, personal } = scope, isStaff = kind === 'staff';
  const [planError, setPlanError] = useState(false);
  const currentUser = () => getClientTenantContext().user;
  const currentScope = () => sameScope(scope, profileQuickScope(currentUser(), profile, kind, personal));
  const checkScope = () => { if (!currentScope()) throw unavailable(); };
  const queryKey = name => [name, scope.actorId, scope.tenantId, scope.role, scope.profileId, kind, personal];
  const read = async (entity, filter, options, match) => {
    checkScope();
    const result = await base44.entities[entity].filter({ ...filter, tenant_id:scope.tenantId }, options);
    checkScope();
    return selectedRows(result, scope, match);
  };
  const byProfile = row => exactField(row, 'participant_id') === scope.profileId;

  const shifts = useQuery({
    queryKey: queryKey('profile-quick-shifts'), retry:false,
    queryFn: async () => {
      checkScope();
      if (personal && isStaff && scope.role === 'Employee') {
        // Employees must use their existing authorised roster API. A failed
        // response never falls back to a name-based or direct register query.
        const employeeScope = legacyRosterUiScope(currentUser());
        if (!employeeScope || (employeeScope.profileId && employeeScope.profileId !== scope.profileId)) throw unavailable();
        const from = new Date(Date.now() - 28 * 86400000).toISOString().slice(0, 10);
        const to = new Date(Date.now() + 28 * 86400000).toISOString().slice(0, 10);
        const data = await invokeLegacyRoster(base44, employeeScope, currentUser, 'list', { from, to });
        checkScope();
        const page = requireLegacyRosterPage(data);
        return { items:page.items, more:page.has_more };
      }
      // Manager/participant views use only schema-backed stable links. Legacy
      // name-only rows are not assigned to a profile by inference.
      const key = isStaff ? 'staff_profile_id' : 'participant_id';
      const result = await read('Shift', { [key]:scope.profileId }, { sort:'-date', limit:10 }, row => exactField(row,key) === scope.profileId);
      return { ...result, items:requireLegacyRosterPage({ items:result.items, has_more:false }).items };
    },
  });

  const alerts = useQuery({
    enabled:personal, queryKey:queryKey('profile-quick-alerts'), retry:false,
    queryFn: () => read('Notification', { recipient_id:scope.actorId }, { sort:'-created_date', limit:8 }, row => exactField(row,'recipient_id') === scope.actorId),
  });

  const availability = useQuery({
    enabled:isStaff && !personal, queryKey:queryKey('profile-quick-availability'), retry:false,
    queryFn: async () => {
      checkScope();
      const result = await workforce('listAvailability', { staff_profile_id:scope.profileId, personal:false });
      checkScope();
      if (result?.staff?.id !== scope.profileId) throw unavailable();
      return selectedRows(result, scope, row => exactField(row,'staff_profile_id') === scope.profileId, { paged:false });
    },
  });

  const goals = useQuery({
    enabled:!isStaff, queryKey:queryKey('profile-quick-goals'), retry:false,
    queryFn: () => read('ParticipantGoalProgress', { participant_id:scope.profileId }, { sort:'-date', limit:6 }, byProfile),
  });

  const invoices = useQuery({
    enabled:!isStaff, queryKey:queryKey('profile-quick-invoices'), retry:false,
    queryFn: () => read('ProviderInvoice', { participant_id:scope.profileId }, { sort:'-created_date', limit:6 }, byProfile),
  });

  const emergencyTypes = ['Personal Emergency Form','Personal Emergency Record'];
  const emergencyPlan = useQuery({
    enabled:!isStaff, queryKey:queryKey('profile-quick-emergency-plan'), retry:false,
    queryFn: () => read('ParticipantDocument', { participant_id:scope.profileId, document_type:{ $in:emergencyTypes } },
      { sort:'-created_date', limit:1 }, row => byProfile(row) && emergencyTypes.includes(row.document_type)),
  });

  const shiftList = shifts.data?.items || [];
  const alertList = alerts.data?.items || [];
  const availabilityList = availability.data?.items || [];
  const goalList = goals.data?.items || [];
  const invoiceList = invoices.data?.items || [];
  const plan = emergencyPlan.data?.items?.[0] || null;

  const openEmergencyPlan = async () => {
    setPlanError(false);
    try {
      checkScope();
      if (emergencyPlan.isError || !plan || exactField(plan,'tenant_id') !== scope.tenantId || !byProfile(plan)) throw unavailable();
      let src = safeUrl(plan.file_url);
      if (!src && plan.file_uri) src = safeUrl((await base44.integrations.Core.CreateFileSignedUrl({ file_uri:plan.file_uri })).signed_url);
      checkScope();
      if (!src) throw unavailable();
      window.open(src, '_blank', 'noopener');
    } catch { if (currentScope()) setPlanError(true); }
  };

  const GRADIENT_BORDER_STYLE = {
    border: '2px solid transparent',
    background:
      'linear-gradient(#ffffff, #ffffff) padding-box, linear-gradient(120deg, #00C6FF 0%, #0072FF 28%, #5A00D6 62%, #FF2E9A 100%) border-box',
  };
  const Row = ({ children }) => (
    <li
      className="break-words rounded-lg px-2.5 py-1 text-[11px] font-bold leading-relaxed text-[#0A2B6D]"
      style={GRADIENT_BORDER_STYLE}
    >
      <span style={{ color: '#0072FF' }}>◉</span> {children}
    </li>
  );
  const MiniTitle = ({ icon: Icon, children }) => (
    <p
      className="mb-1 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold text-[#0A2B6D]"
      style={GRADIENT_BORDER_STYLE}
    >
      <Icon className="h-3 w-3 text-[#5A00D6]" />
      <span style={{ color: '#0A2B6D' }}>{children}</span>
    </p>
  );
  const dateOnly = (value) => (value ? String(value).slice(0, 10) : '');

  const NoteBox = ({ children, error = false }) => (
    <p
      className="rounded-lg px-2.5 py-1 text-[11px] font-bold text-[#0A2B6D]"
      role={error ? 'alert' : undefined} style={GRADIENT_BORDER_STYLE}
    >
      <span style={{ color: '#5A00D6' }}>◉</span> {children}
    </p>
  );

  const rosterBlock = (
    <div className="space-y-1">
      <MiniTitle icon={Clock}>Roster Connection</MiniTitle>
      {shifts.isError ? <NoteBox error>Roster unavailable. Refresh or contact your coordinator.</NoteBox> : shifts.isPending ? <NoteBox>Loading shifts…</NoteBox>
        : shiftList.length ? <ul className="space-y-1">{shiftList.slice(0, 6).map((s) => <Row key={s.id}>{dateOnly(s.date)} · {s.start_time || ''}{s.end_time ? `-${s.end_time}` : ''} · {s.status || 'Scheduled'}</Row>)}</ul>
         : <NoteBox>{shifts.data?.more ? 'No shifts on this page; more results may exist.' : 'No linked shifts returned for this view. Older unlinked shifts may not appear.'}</NoteBox>}
      {!shifts.isError && (shifts.data?.more || shiftList.length > 6) && <NoteBox>More shifts may be available in Rostering.</NoteBox>}
    </div>
  );

  const alertsBlock = (
    <div className="space-y-1">
      <MiniTitle icon={BellRing}>My Alerts</MiniTitle>
      {personal
        ? (alerts.isError ? <NoteBox error>Alerts unavailable. Refresh to retry.</NoteBox> : alerts.isPending ? <NoteBox>Loading alerts…</NoteBox>
          : alertList.length ? <ul className="space-y-1">{alertList.slice(0, 4).map((n) => <Row key={n.id}>{dateOnly(n.created_date)} · {n.type}: {n.message}</Row>)}</ul>
          : <NoteBox>{alerts.data?.more ? 'No alerts on this page; more results may exist.' : 'No alerts returned for your account.'}</NoteBox>)
        : <NoteBox>Alerts are visible to the person themself on their own profile.</NoteBox>}
    </div>
  );

  return <>
    {isStaff
      ? <EmployeeProfileSection title="Timesheets, Alerts & Availability" tone="violet" uniform defaultOpen>
        <div className="space-y-1.5">
          {rosterBlock}
          {alertsBlock}
          <div className="space-y-1">
            <MiniTitle icon={CalendarClock}>Availability</MiniTitle>
            {personal ? <MyAvailability />
              : availability.isError ? <NoteBox error>Availability unavailable.</NoteBox>
              : availability.isPending ? <NoteBox>Loading availability…</NoteBox>
              : availabilityList.length ? <ul className="space-y-1">{availabilityList.slice(0,8).map((a) => <Row key={a.id}>{dateOnly(a.date)} · {a.type}{a.all_day ? ' · All day' : a.start_time ? ` · ${a.start_time}${a.end_time ? `-${a.end_time}` : ''}` : ''}</Row>)}</ul>
              : <NoteBox>No linked availability returned.</NoteBox>}
          </div>
        </div>
      </EmployeeProfileSection>
      : <EmployeeProfileSection title="Roster, Goals, Steps & Invoices" tone="violet" uniform defaultOpen>
        <div className="space-y-1.5">
          {rosterBlock}
          <div className="space-y-1">
            <MiniTitle icon={Target}>Goals & Steps</MiniTitle>
            <p className="text-xs text-muted-foreground">Recorded values; source provenance and outcomes are not independently verified.</p>
            {goals.isError ? <NoteBox error>Goal progress unavailable.</NoteBox> : goals.isPending ? <NoteBox>Loading goals…</NoteBox>
              : goalList.length ? <ul className="space-y-1">{goalList.map((g) => <Row key={g.id}>{dateOnly(g.date)} · {g.goal}{g.progress_pct != null ? ` · ${g.progress_pct}% recorded progress` : ''}{g.achievement ? ` · ${g.achievement}` : g.progress_towards_goal ? ` · ${g.progress_towards_goal}` : ''}</Row>)}</ul>
              : <NoteBox>{goals.data?.more ? 'No goals on this page; more results may exist.' : 'No linked goal progress returned.'}</NoteBox>}
          </div>
          <div className="space-y-1">
            <MiniTitle icon={Receipt}>Invoice Copies</MiniTitle>
            {invoices.isError ? <NoteBox error>Invoice copies unavailable.</NoteBox> : invoices.isPending ? <NoteBox>Loading invoices…</NoteBox>
              : invoiceList.length ? <ul className="space-y-1">{invoiceList.map((inv) => <Row key={inv.id}>{inv.invoice_number || 'Invoice'} · {inv.status || 'Issued'}{inv.total != null ? ` · $${inv.total}` : ''}</Row>)}</ul>
              : <NoteBox>{invoices.data?.more ? 'No invoices on this page; more results may exist.' : 'No linked invoice copies returned.'}</NoteBox>}
          </div>
          {alertsBlock}
        </div>
      </EmployeeProfileSection>}
    <EmployeeProfileSection title="Emergency Information" tone="pink" uniform defaultOpen>
      <ul className="space-y-1">
        <Row>Emergency contact: {profile.emergency_contact || 'Not recorded yet'}</Row>
        <Row>Emergency phone: {profile.emergency_contact_phone || 'Not recorded yet'}</Row>
      </ul>
      {!isStaff && <div className="mt-1.5 space-y-1">
        <MiniTitle icon={ShieldCheck}>Personal Emergency Plan</MiniTitle>
        {emergencyPlan.isError ? <NoteBox error>Personal emergency plan unavailable.</NoteBox> : emergencyPlan.isPending ? <NoteBox>Loading plan…</NoteBox>
          : plan
            ? (plan.file_url || plan.file_uri ? <Button size="sm" variant="outline" className="mt-1 h-6 px-2 text-[11px] font-extrabold text-[#0A2B6D]" style={GRADIENT_BORDER_STYLE} onClick={openEmergencyPlan}>Open {plan.title || 'Personal Emergency Plan'}</Button> : <NoteBox error>Plan record found, but its file link is unavailable.</NoteBox>)
            : <NoteBox>{emergencyPlan.data?.more ? 'No plan on this page; more results may exist.' : 'No linked personal emergency plan returned. Check the Document Vault or contact your coordinator.'}</NoteBox>}
        {planError && <NoteBox error>Could not open the plan. Check the Document Vault or contact your coordinator.</NoteBox>}
      </div>}
      <div className="mt-1.5">
        <NoteBox>Update contact details in the Details form.</NoteBox>
      </div>
    </EmployeeProfileSection>
  </>;
}