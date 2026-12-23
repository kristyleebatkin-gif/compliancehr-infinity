import React from 'react';
import {
  AlertTriangle, CalendarDays, ClipboardCheck, FileCheck, FileSignature, FolderOpen, HandHeart, Handshake, HeartHandshake, HeartPulse,
  MessageCircle, MessageSquareHeart, NotebookPen, Phone, ShieldAlert, Siren, Star, Target, UserRound,
} from 'lucide-react';
import JourneyChecklist from '@/components/operations/JourneyChecklist';

const stages = (base, self) => [
  { title: self ? 'About me' : 'About the participant', colour: '#0072FF', steps: [
    ['details', 'Personal and support details', UserRound, base],
    ['intake', 'Intake documents', FolderOpen, `${base}?module=intake-docs`],
    ['agreement', 'Service agreement and NDIS plan', FileSignature, `${base}?module=intake-docs`],
    ['consents', 'Consents', FileCheck, `${base}?module=intake-docs`],
  ] },
  { title: 'Welcome', colour: '#5A00D6', steps: [
    ['welcome', 'Welcome orientation', ClipboardCheck, `${base}?module=intake-docs`],
    ['meet', 'Meet and greet workers', Handshake, `${base}?module=roster`],
    ['worker-training', 'Worker training for this support', HeartHandshake, `${base}?module=roster`],
  ] },
  { title: 'Care and safety', colour: '#A84F00', steps: [
    ['care', 'Care planning', HeartPulse, `${base}?module=intake-docs`],
    ['needs', 'Special support needs', HandHeart, base],
    ['risk', 'Risk management', ShieldAlert, `${base}?module=risks`],
    ['emergency', 'Emergency response', Siren, `${base}?module=emergency`],
    ['incident', self ? 'Report an incident' : 'Incidents', AlertTriangle, self ? '/incidents/submit' : `${base}?module=incidents`],
  ] },
  { title: 'Day to day', colour: '#C4146B', steps: [
    ['shifts', 'Shifts and roster', CalendarDays, `${base}?module=roster`],
    ['goals', 'Goals and progress', Target, `${base}?module=goals`],
    ['notes', 'Progress notes', NotebookPen, `${base}?module=progress-notes`],
    ['messages', self ? 'Messages and what I need' : 'Communication', MessageCircle, self ? '/communications' : `${base}?module=communications`],
  ] },
  { title: 'Staying on track', colour: '#0A6B48', steps: [
    ['review', '3-monthly file review', Star, `${base}?module=documentation`],
    ['feedback', 'Feedback and complaints', MessageSquareHeart, self ? '/feedback/submit' : `${base}?module=feedback`],
    ['contact', 'Contact management', Phone, `${base}?module=personnel`],
  ] },
];

/** With no participantId, the signed-in participant sees their own. The server decides whose record is used. */
export default function ParticipantJourneyChecklist({ participantId = '' }) {
  const self = !participantId;
  return <JourneyChecklist title={self ? 'My journey' : 'Participant journey'} stages={stages(self ? '/my-profile' : `/our-participants/${participantId}`, self)} action="participantJourney" payload={self ? {} : { participant_id: participantId }} />;
}
