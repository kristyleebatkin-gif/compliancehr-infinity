import React, { useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import employeeTrainingClient from '@/lib/employeeTrainingClient';
import { useToast } from '@/components/ui/use-toast';
import {
  X, BookOpen, ClipboardCheck, Award, ShieldCheck, Info,
  CheckCircle2, Lock,
} from 'lucide-react';
import { getModuleFull, getModuleByNumber } from '@/lib/lmsCurriculum';
import { getCompetencyChecklist, COMPETENCY_CHECKLIST_TITLE } from '@/lib/lmsCompetencyChecklists';
import KnowledgeQuiz from '@/components/training/KnowledgeQuiz';
import LearnerOverview from '@/components/training/LearnerOverview';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import TrainingSubjectHeading from '@/components/training/TrainingSubjectHeading';
import trainingTones from '@/components/training/trainingTones';

const STAGES = [
  { k: 'overview', label: 'Overview', icon: Info },
  { k: 'guide', label: 'Learner Guide', icon: BookOpen },
  { k: 'quiz', label: 'Knowledge Quiz', icon: ClipboardCheck },
  { k: 'supervisor', label: 'Practical criteria', icon: ShieldCheck },
  { k: 'certificate', label: 'Review request', icon: Award },
];

export default function LmsLearner({ moduleNumber, user, onCompleted, onClose }) {
  const { toast } = useToast();
  const module = getModuleFull(getModuleByNumber(moduleNumber));
  const tone = trainingTones(module.group);
  const competency = getCompetencyChecklist(module.number);
  const supervisorItems = competency ? competency.items : (module.supervisorChecklist || module.supervisor);
  const [stage, setStage] = useState('overview');
  const contentRef = useRef(null);
  useEffect(() => { if (contentRef.current) contentRef.current.scrollTop = 0; }, [stage]);
  const [answers, setAnswers] = useState({});
  const [score, setScore] = useState(null);
  const [busy, setBusy] = useState(false);
  const [request, setRequest] = useState(null);
  const [requestError, setRequestError] = useState('');
  const passMark = module.pass_mark || 80;
  const passed = score !== null && score >= passMark;
  const eligible = !!user?.id && user?.role !== 'Participant';
  const writing = useRef(false);

  const submitQuiz = () => {
    if (!module.quiz.length || module.quiz.some((_, i) => answers[i] === undefined)) return;
    const correct = module.quiz.filter((q, i) => answers[i] === q.answer).length;
    setScore(Math.round((correct / module.quiz.length) * 100));
  };

  const requestReview = async () => {
    if (!eligible || !passed || writing.current || request) return;
    writing.current = true;
    setBusy(true); setRequestError('');
    try {
      const values = { training_module_id: `LMS-${module.number}`, module_title: module.title, practice_score: score };
      let record;
      if (user.role === 'Employee') {
        record = await employeeTrainingClient.requestReview(values);
      } else {
        const tenant = user.tenant_id || user.data?.tenant_id;
        if (!tenant) throw new Error('Select a business first.');
        const profiles = await base44.entities.StaffProfile.filter({ tenant_id: tenant, linked_user_id: user.id }, { limit: 2 });
        if (!Array.isArray(profiles.items) || profiles.items.length !== 1 || profiles.has_more || profiles.next_cursor || !profiles.items[0].id) throw new Error('One unique linked employee profile is required.');
        const staff = profiles.items[0];
        const pending = await base44.entities.Certificate.filter({ tenant_id: tenant, staff_id: staff.id, training_module_id: values.training_module_id, status: 'Pending Verification' }, { limit: 2 });
        if (!Array.isArray(pending.items) || pending.items.length > 1 || pending.has_more || pending.next_cursor) throw new Error('Review pending requests in the certificate register.');
        record = pending.items[0] || await base44.entities.Certificate.create({
          tenant_id: tenant, staff_id: staff.id, staff_name: staff.full_name,
          training_module_id: values.training_module_id, module_title: module.title,
          status: 'Pending Verification',
          notes: `Learner requested practical review. Local practice quiz result reported: ${score}%. Not independently verified. No practical competency or certificate issued.`,
        });
      }
      if (!record?.id || record.status !== 'Pending Verification') throw new Error('A pending review record was not confirmed. Check the certificate register before retrying.');
      setRequest(record);
      toast({ title: 'Review request recorded', description: 'Pending verification in the certificate register. No certificate issued.' });
    } catch (err) {
      setRequestError(err.response?.data?.error || err.message || 'Unable to confirm the review request.');
    } finally { writing.current = false; setBusy(false); }
  };

  const resetQuiz = () => { setAnswers({}); setScore(null); };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) { if (busy) return; if (request) onCompleted?.(); onClose(); } }}>
      <DialogContent aria-describedby={undefined} className="flex max-h-[92dvh] w-[calc(100%_-_2rem)] max-w-4xl flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-4xl sm:rounded-2xl sm:p-0 [&>button]:hidden">
        <div className={`shrink-0 border-b-4 px-4 py-3 text-foreground sm:px-5 ${tone.border} ${tone.surface}`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className={`text-[10px] font-bold uppercase tracking-wider ${tone.text}`}>Module {module.number} · {module.group}</div>
              <DialogTitle className="mt-1 break-words font-heading text-lg font-extrabold leading-snug tracking-tight sm:text-xl">{module.title}</DialogTitle>
            </div>
            <button aria-label="Close skill development module" onClick={() => { if (busy) return; if (request) onCompleted?.(); onClose(); }} className="shrink-0 rounded-lg p-1.5 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
          </div>
          <div className="mt-3 flex gap-1 overflow-x-auto rounded-lg border border-border bg-card p-1">
            {STAGES.map((s) => {
              const Icon = s.icon;
              const locked = (s.k === 'supervisor' || s.k === 'certificate') && !passed;
              return (
                <button key={s.k} disabled={locked} onClick={() => setStage(s.k)}
                  className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium ${stage === s.k ? 'bg-primary/10 text-primary shadow-sm' : 'text-muted-foreground hover:bg-muted hover:text-foreground'} ${locked ? 'opacity-40' : ''}`}>
                  {locked ? <Lock className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}{s.label}
                </button>
              );
            })}
          </div>
        </div>

        <div ref={contentRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {stage === 'overview' && <LearnerOverview module={module} onStart={() => setStage('guide')} />}

          {stage === 'guide' && (
            <div className="space-y-4">
              <div className="rounded-lg bg-muted/40 p-4 text-sm leading-relaxed text-foreground/70">{module.guide}</div>
              <div>
                <TrainingSubjectHeading title="Workplace scenarios" group={module.group} />
                <div className="space-y-2">
                  {module.scenarios.map((s, i) => (
                    <div key={i} className="rounded-lg border border-border/60 p-3 text-sm text-foreground/70">
                      <div className="mb-1 text-xs font-semibold text-brand">Scenario {i + 1}</div>{s}
                    </div>
                  ))}
                </div>
              </div>
              <button onClick={() => setStage('quiz')} className="w-full rounded-lg bg-gradient-to-r from-blue-600 via-violet-600 to-pink-500 px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90">Continue to Quiz</button>
            </div>
          )}

          {stage === 'quiz' && <KnowledgeQuiz questions={module.quiz} answers={answers} setAnswers={setAnswers} score={score} passMark={passMark} onSubmit={submitQuiz} onRetry={resetQuiz} onContinue={() => setStage('supervisor')} />}

          {stage === 'supervisor' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900">
                A knowledge quiz is practice only. The practical criteria below must be assessed against actual evidence by an authorised supervisor. This learner screen cannot sign off competency.
              </div>
              <TrainingSubjectHeading title={competency ? COMPETENCY_CHECKLIST_TITLE : 'Practical assessment criteria'} group={module.group} />
              <ul className="divide-y rounded-lg border border-border">
                {supervisorItems.map((item, i) => <li key={i} className="flex gap-3 p-3 text-sm leading-relaxed"><span className="font-medium text-muted-foreground">{i + 1}.</span><span>{item}</span></li>)}
              </ul>
              <button onClick={() => setStage('certificate')} disabled={!passed} className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50">Continue to review request</button>
            </div>
          )}

          {stage === 'certificate' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center gap-3"><Award className="h-6 w-6 text-primary" /><h3 className="text-lg font-semibold">Request competency review</h3></div>
                <p className="mt-2 text-sm text-muted-foreground">Practice quiz: {score === null ? 'Not submitted' : `${score}%`} · {module.title}</p>
                <p className="mt-3 text-sm leading-relaxed">A pending request is not a certificate, qualification or verified completion. Your supervisor must review the actual practical evidence separately.</p>
              </div>
              {request ? <div role="status" className="flex gap-2 rounded-lg bg-primary/10 p-4 text-sm text-primary"><CheckCircle2 className="h-5 w-5 shrink-0" />Request recorded — pending verification. No certificate issued.</div> : (
                <>
                  {!eligible && <p className="text-sm text-amber-800">Please contact your organisation to request an appropriate assessment. Participant practice does not issue staff credentials.</p>}
                  {requestError && <p role="alert" className="rounded-lg bg-danger/10 p-3 text-sm text-danger">{requestError}</p>}
                  <button onClick={requestReview} disabled={!eligible || !passed || busy} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">{busy ? 'Recording request…' : 'Request supervisor review'}</button>
                </>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}