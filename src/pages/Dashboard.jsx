import React from 'react';
import { Link } from 'react-router-dom';
import { Sun, Sparkles, LayoutDashboard, Activity, Trophy, ShieldCheck } from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import SharedHandover from '@/components/teamleader/SharedHandover';
import ExecutiveDashboards from '@/pages/ExecutiveDashboards';
import LiveDashboards from '@/components/dashboard/LiveDashboards';
import AdminDashboard from '@/components/dashboard/AdminDashboard';
import StaffDashboard from '@/components/dashboard/StaffDashboard';
import ParticipantDashboard from '@/components/dashboard/ParticipantDashboard';
import TaskLeaderboard from '@/components/communications/TaskLeaderboard';
import { useRole } from '@/lib/useRole';
import ReportGenerator from '@/components/reports/ReportGenerator';

function DashboardSection({ title, description, icon: Icon, children, glass = false }) {
  const headingId = React.useId();
  return (
    <section aria-labelledby={headingId} className={glass ? 'executive-glass-surface min-w-0 space-y-4 rounded-2xl border border-header-foreground/20 p-3 shadow-panel sm:p-4' : 'min-w-0 space-y-4 rounded-2xl border border-[#8CCBFF]/70 bg-white/90 p-3 shadow-[0_8px_28px_rgba(10,43,109,0.08)] backdrop-blur-md sm:p-4'}>
      <div className={glass ? 'flex items-start gap-3 border-b border-header-foreground/20 pb-3' : 'flex items-start gap-3 border-b border-[#D9ECFF] pb-3'}>
        <span className={glass ? 'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-header-foreground/20 bg-workspace-navy/70 text-header-foreground backdrop-blur-md' : 'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#8CCBFF] bg-[#EAF5FF] text-[#0A2B6D]'}>
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 id={headingId} className={glass ? 'text-base font-extrabold text-header-foreground sm:text-lg' : 'text-base font-extrabold text-[#0A2B6D] sm:text-lg'}>{title}</h2>
          <p className={glass ? 'mt-1 max-w-3xl text-sm font-normal leading-relaxed text-header-foreground' : 'mt-1 max-w-3xl text-sm font-normal leading-relaxed text-workspace-navy'}>{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function SupportWorkspace() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Link to="/help" className="rounded-2xl border border-[#8CCBFF] bg-white/90 p-4 text-sm font-bold text-[#0A2B6D] shadow-sm transition-colors hover:bg-[#EAF5FF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0072FF]">
        Help Centre
        <span className="mt-1 block text-xs font-medium text-[#42608F]">Find help and support for your account.</span>
      </Link>
      <Link to="/user-guides" className="rounded-2xl border border-[#C7B6FF] bg-white/90 p-4 text-sm font-bold text-[#5A00D6] shadow-sm transition-colors hover:bg-[#F5F0FF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5A00D6]">
        User Guides
        <span className="mt-1 block text-xs font-medium text-[#42608F]">Learn how to use your available workspace.</span>
      </Link>
    </div>
  );
}

export default function Dashboard() {
  const { role, can, user } = useRole();
  const canViewBusinessCommand = can('operations-centre');

  if (!canViewBusinessCommand && role === 'Participant') {
    return (
      <div className="mx-auto w-full max-w-[1600px] space-y-4 px-3 pb-8 sm:px-5">
        <PageHeader title="My Participant Portal" description="Your documents, messages, routines and support information." icon={LayoutDashboard} />
        <ParticipantDashboard />
      </div>
    );
  }

  if (!canViewBusinessCommand && role === 'Employee') {
    return (
      <div className="mx-auto w-full max-w-[1600px] space-y-4 px-3 pb-8 sm:px-5">
        <PageHeader title="My Staff Workspace" description="Your shifts, training, records and support tools." icon={LayoutDashboard} />
        <StaffDashboard />
      </div>
    );
  }

  if (!canViewBusinessCommand) {
    return (
      <div className="mx-auto w-full max-w-[1600px] space-y-4 px-3 pb-8 sm:px-5">
        <PageHeader title="Your Choices NQ Workspace" description="Open the support resources available to your approved account." icon={LayoutDashboard} />
        <SupportWorkspace />
      </div>
    );
  }

  return (
    <div className="business-dashboard app-dashboard-canvas mx-auto w-full max-w-[1600px] space-y-4 px-3 pb-8 sm:px-5">
      <PageHeader
        title="Business Command Centre"
        description="Your live operational overview, priorities, module performance and team recognition."
        icon={LayoutDashboard}
      />

      {['Management', 'Provider Administrator', 'admin'].includes(user?.role) && <SharedHandover user={user} />}

      <div role="group" aria-label="Team workspaces" className="grid gap-3 sm:grid-cols-2 xl:max-w-3xl">
        {can('today') && (
          <Link
            to="/today"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#8CCBFF] bg-white px-3 py-2 text-sm font-bold text-[#0A2B6D] shadow-sm transition-colors hover:bg-[#EAF5FF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0072FF]"
          >
            <Sun className="h-4 w-4 shrink-0" /> Administration · Sherelle
          </Link>
        )}
        {can('team-leader') && (
          <Link
            to="/team-leader"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#C7B6FF] bg-white px-3 py-2 text-sm font-bold text-[#5A00D6] shadow-sm transition-colors hover:bg-[#F5F0FF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5A00D6]"
          >
            <Sparkles className="h-4 w-4 shrink-0" /> Team Leader · Jamie
          </Link>
        )}
      </div>

      <DashboardSection
        title="Executive Performance"
        glass
        description="Live counts from the source registers. Select a measure to open the register and take action."
        icon={Activity}
      >
        <ExecutiveDashboards embedded />
      </DashboardSection>

      {can('compliance') && (
        <DashboardSection
          title="Compliance & Quality Oversight"
          description="Operational compliance, risk, incident, expiry and provider-quality views. Values remain linked to their source modules."
          icon={ShieldCheck}
        >
          <ReportGenerator area="administration" />
          <AdminDashboard />
        </DashboardSection>
      )}

      {can('analytics') && (
        <DashboardSection
          title="Live Module Performance"
          description="Current module record volumes and status breakdowns, with direct links to each module."
          icon={LayoutDashboard}
        >
          <LiveDashboards embedded />
        </DashboardSection>
      )}

      <DashboardSection
        title="Staff Recognition & Leaderboard"
        description="Staff task-completion points for the active competition season. Points are based on completed shared tasks."
        icon={Trophy}
      >
        <TaskLeaderboard compact={false} />
      </DashboardSection>
    </div>
  );
}