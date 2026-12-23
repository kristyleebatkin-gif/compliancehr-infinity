import React from 'react';
import { AlertTriangle, BadgeCheck, BookOpenCheck, CalendarDays, CalendarOff, Car, ClipboardCheck, FileSignature, FolderOpen, GraduationCap, HandHeart, Handshake, HeartHandshake, IdCard, ListTodo, MessageCircle, MessageSquareHeart, NotebookPen, Phone, Route, Scale, ShieldAlert, ShieldCheck, Star, Target, TrendingUp, UserRound, Users, Wallet } from 'lucide-react';
import JourneyChecklist from '@/components/operations/JourneyChecklist';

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
// For a manager: the staff member's own file, and only the steps that are about that file.
const staffStages = (id) => STAGES.map((stage) => ({ ...stage, steps: stage.steps
  .filter(([key]) => ['details', 'intake', 'contract', 'identity', 'licences', 'orientation', 'conduct', 'training', 'meet', 'participant-training', 'shifts', 'tasks', 'development', 'review'].includes(key))
  .map(([key, label, Icon, to]) => [key, label, Icon, to.startsWith(PROFILE) ? to.replace(PROFILE, `/our-employees/${id}`) : key === 'training' || key === 'participant-training' || key === 'development' ? `/our-employees/${id}?module=training` : to]) }))
  .filter((stage) => stage.steps.length);

/** From first day to yearly review. A manager can open the same checklist for one of their staff. */
export default function WorkerJourney({ staffId = '' }) {
  return <JourneyChecklist title={staffId ? 'Work journey' : 'My work journey'} stages={staffId ? staffStages(staffId) : STAGES} action="workerJourney" payload={staffId ? { staff_profile_id: staffId } : {}} />;
}
