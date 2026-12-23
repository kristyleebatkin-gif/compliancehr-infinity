import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, BadgeCheck, BookOpenCheck, CalendarDays, CalendarOff, Car, CheckCircle2, ChevronRight, ClipboardCheck, ClipboardList,
  FileSignature, FolderOpen, GraduationCap, HandHeart, Handshake, HeartHandshake, IdCard, ListTodo, MessageCircle, MessageSquareHeart, NotebookPen, Phone,
  RefreshCw, Route, Scale, ShieldAlert, ShieldCheck, Star, Target, TrendingUp, UserRound, Users, Wallet,
} from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useRole } from '@/lib/useRole';

const PROFILE = '/my-profile';
const STAGES = [
  { title: 'About me', colour: '#0072FF', steps: [
    ['details', 'Personal and work details', UserRound, PROFILE],
    ['intake', 'Intake documents', FolderOpen, `${PROFILE}?module=intake-docs`],
    ['contract', 'Contract and position description', FileSignature, `${PROFILE}?module=documents`],
    ['identity', 'Identity documents', IdCard, `${PROFILE}?module=documents`],
    ['licences', 'Licences and certificates', BadgeCheck, `${PROFILE}?module=documents`],
  ] },
  { title: 'Ready to work', colour: '#5A00D6', steps: [
    ['orientation', 'Workplace orientation', ClipboardCheck, `${PROFILE}?module=forms`],
    ['conduct', 'Code of conduct and standards', Scale, `${PROFILE}?module=forms`],
    ['training', 'Mandatory training', GraduationCap, '/training'],
    ['meet', 'Meet and greet', Handshake, `${PROFILE}?module=participants`],
    ['participant-training', 'Participant training and buddy shifts', HeartHandshake, '/training'],
  ] },
  { title: 'My shifts and pay', colour: '#00708A', steps: [
    ['shifts', 'My roster', CalendarDays, '/roster'],
    ['availability', 'My availability', Users, '/dashboard'],
    ['leave', 'Leave', CalendarOff, '/hr?tab=leave'],
    ['pay', 'My pay', Wallet, '/my-payroll'],
    ['tasks', 'My tasks', ListTodo, '/tasks'],
  ] },
  { title: 'Supporting participants', colour: '#C4146B', steps: [
    ['participants', 'Participant information', HandHeart, `${PROFILE}?module=participants`],
    ['notes', 'Shift notes', NotebookPen, '/communications'],
    ['goals', 'Goals and progress', Target, '/goals'],
    ['journeys', 'Participant journeys', Route, `${PROFILE}?module=goals`],
    ['messages', 'Messages', MessageCircle, '/communications'],
  ] },
  { title: 'Keeping everyone safe', colour: '#A84F00', steps: [
    ['car', 'Car safety check', Car, '#car-check'],
    ['safety', 'Safety and emergency plans', ShieldCheck, '/emergency-response'],
    ['incident', 'Report an incident', AlertTriangle, '/incidents/submit'],
    ['risk', 'Report a risk', ShieldAlert, '/risks/submit'],
  ] },
  { title: 'Growing with us', colour: '#0A6B48', steps: [
    ['development', 'Personal and professional development', TrendingUp, '/training'],
    ['review', '12-month file review', Star, `${PROFILE}?module=files`],
    ['learn', 'Policies and guides', BookOpenCheck, '/documents'],
    ['feedback', 'Feedback and complaints', MessageSquareHeart, '/feedback'],
    ['contact', 'Contact management', Phone, `${PROFILE}?module=personnel`],
  ] },
];
const PILLS = {
  done: ['On file', 'bg-[#0A6B48] text-white'],
  soon: ['Expiring soon', 'bg-[#934500] text-white'],
  todo: ['To do', 'bg-[#B4114F] text-white'],
};

/** One checklist from first day to yearly review. Status comes from records already on file. */
export default function WorkerJourney() {
  const { user } = useRole();
  const query = useQuery({
    queryKey: ['worker-journey', user?.id, user?.tenant_id],
    enabled: Boolean(user?.id),
    retry: false,
    queryFn: async () => {
      const { data } = await base44.functions.invoke('workerJourney', {});
      if (!Array.isArray(data?.steps)) throw new Error(data?.error || 'Your checklist could not be loaded.');
      return Object.fromEntries(data.steps.map((step) => [step.key, step]));
    },
  });
  const status = query.data || {};
  const tracked = Object.values(status).filter((s) => s.state !== 'info');
  const ready = tracked.filter((s) => s.state !== 'todo').length;
  const next = STAGES.flatMap((stage) => stage.steps).find(([key]) => status[key]?.state === 'todo');

  return (
    <section aria-labelledby="worker-journey-heading" className="space-y-4">
      <div className="rounded-3xl bg-gradient-to-br from-[#0072FF] via-[#5A00D6] to-[#C4146B] p-5 text-white shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <h2 id="worker-journey-heading" className="flex items-center gap-2 text-xl font-extrabold"><ClipboardList className="h-6 w-6" aria-hidden="true" />My work journey</h2>
          <button type="button" onClick={() => query.refetch()} disabled={query.isFetching} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-semibold"><RefreshCw className={`h-4 w-4 ${query.isFetching ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />Refresh</button>
        </div>
        {tracked.length > 0 && (
          <>
            <p className="mt-2 text-base font-semibold">{ready} of {tracked.length} ready</p>
            <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/25"><div className="h-full rounded-full bg-white" style={{ width: `${Math.round((ready / tracked.length) * 100)}%` }} /></div>
          </>
        )}
        {next && <Link to={next[3]} className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-2xl bg-white px-4 text-base font-bold text-[#0A2B6D]">Next: {next[1]}<ChevronRight className="h-5 w-5" aria-hidden="true" /></Link>}
        {query.isError && <p role="alert" className="mt-3 rounded-xl bg-white p-3 text-sm font-semibold text-[#B4114F]">{query.error?.response?.data?.error || query.error?.message} You can still open every step below.</p>}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {STAGES.map((stage, index) => (
          <div key={stage.title} style={{ '--stage': stage.colour }} className="worker-stage overflow-hidden rounded-3xl bg-white">
            <h3 className="flex items-center gap-3 px-4 py-3 text-base font-extrabold text-white" style={{ background: stage.colour }}><span className="grid h-7 w-7 place-items-center rounded-full bg-white text-sm" style={{ color: stage.colour }}>{index + 1}</span>{stage.title}</h3>
            <ul>
              {stage.steps.map(([key, label, Icon, to]) => {
                const pill = PILLS[status[key]?.state];
                const row = (
                  <>
                    <span className="worker-step-icon grid h-10 w-10 shrink-0 place-items-center rounded-xl">{status[key]?.state === 'done' ? <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> : <Icon className="h-5 w-5" aria-hidden="true" />}</span>
                    <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-[#0A2B6D]">{label}</span>{status[key]?.detail && <span className="block text-xs text-[#0A2B6D]">{status[key].detail}</span>}</span>
                    {pill && <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${pill[1]}`}>{pill[0]}</span>}
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#0A2B6D]" aria-hidden="true" />
                  </>
                );
                const className = 'worker-step flex min-h-14 items-center gap-3 px-4 py-2.5';
                return <li key={key}>{to.startsWith('#') ? <a href={to} className={className}>{row}</a> : <Link to={to} className={className}>{row}</Link>}</li>;
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
