import React, { useState, useEffect, useCallback, useMemo } from 'react';
import withEmployeeView from '@/components/withEmployeeView';
import EmployeeFeedback from '@/components/employee/EmployeeFeedback';
export default withEmployeeView(Feedback, EmployeeFeedback);
import { base44 } from '@/api/base44Client';
import ModuleShell from '@/components/module/ModuleShell';
import FeedbackToolbar from '@/components/feedback/FeedbackToolbar';
import { Button } from '@/components/ui/button';

import { Badge } from '@/components/ui/badge';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { Card, CardContent } from '@/components/ui/card';
import FeedbackEntryDialog from '@/components/feedback/FeedbackEntryDialog';
import SurveyRegister from '@/components/feedback/SurveyRegister';
import FeedbackDetailDialog from '@/components/feedback/FeedbackDetailDialog';
import { recordStatusLog } from '@/lib/statusLog';
import { readSafetyRegister } from '@/lib/safetyRegisterRead';
import { useRole } from '@/lib/useRole';
import { downloadCsv } from '@/lib/csvExport';
import { useToast } from '@/components/ui/use-toast';
import { Eye, FileDown, Loader2, Megaphone, UploadCloud } from 'lucide-react';
import { Bar, BarChart, Legend, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { format } from 'date-fns';

const STATUSES = ['Received', 'Viewed', 'Pending Further Action', 'Finalised'];
const STATUS_DATE = { Viewed: 'viewed_date', 'Pending Further Action': 'pending_date', Finalised: 'finalised_date' };
const blank = { type: 'Feedback', subject: '', message: '', submitted_by: '', contact_details: '', received_via: '', rating: '', assigned_to: '', assigned_email: '', outcome: '', status: 'Received' };

function Feedback({ profile, profileKind, embedded = false } = {}) {
  const { user } = useRole();
  const canReview = user?.account_status === 'Active' && user?.access_approved === true && ['admin','Provider Administrator','Compliance Manager','Administration','Quality & Improvement Manager'].includes(user?.role);
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [detail, setDetail] = useState(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [uploading, setUploading] = useState('');
  const [form, setForm] = useState(blank);
  const [users, setUsers] = useState([]);
  const [tab, setTab] = useState('Feedback');

  useEffect(() => {
    const tenant = user?.tenant_id || user?.data?.tenant_id;
    if (!canReview || !tenant) { setUsers([]); return; }
    readSafetyRegister(base44.entities.User, { tenant_id: tenant, account_status: 'Active', access_approved: true, role: { $in: ['admin','Provider Administrator','Compliance Manager','Administration','Quality & Improvement Manager'] } }, 'full_name')
      .then(setUsers).catch(() => setUsers([]));
  }, [user?.id, canReview]);

  const load = useCallback(async () => {
    setLoading(true); setLoadError(false); setItems([]);
    try {
      if (profile && !profile.id) throw new Error('Profile identity required.');
      setItems(await readSafetyRegister(base44.entities.Feedback, profile ? (profileKind === 'participant' ? { participant_id: profile.id } : { staff_profile_id: profile.id }) : {}));
    } catch { setLoadError(true); } finally {
      setLoading(false);
    }
  }, [profile?.id, profileKind]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (profile) setForm((current) => ({ ...current, submitted_by: profile.full_name, contact_details: profile.email || profile.phone || '' })); }, [profile?.id]);

  const save = async () => {
    if (!form.subject.trim()) return;
    setSaveError('');
    setSaving(true);
    try {
      if (!canReview) throw new Error('Approved feedback reviewer required.');
      const subject = form.subject.trim();
      if (!subject || !form.message.trim()) throw new Error('Enter a subject and message.');
      if (form.rating && (!Number.isInteger(Number(form.rating)) || Number(form.rating) < 1 || Number(form.rating) > 5)) throw new Error('Rating must be 1 to 5.');
      const assignee = users.find(u => u.id === form.assigned_to);
      if (form.assigned_to && !assignee?.email) throw new Error('Select an approved reviewer.');
      const payload = {
        type: form.type, subject, message: form.message, submitted_by: profile?.full_name || form.submitted_by,
        contact_details: form.contact_details, received_via: form.received_via,
        ...(profile ? (profileKind === 'participant' ? { participant_id: profile.id } : { staff_profile_id: profile.id }) : {}),
        ...(form.rating ? { rating: Number(form.rating) } : {}),
        ...(assignee ? { assigned_to: assignee.full_name, assigned_email: assignee.email } : {}),
        status: 'Received', received_date: new Date().toISOString(),
        status_log: 'Recorded as Received by ' + (user.full_name || user.email || user.id),
      };
      const saved = await base44.entities.Feedback.create(payload);
      if (!saved?.id) throw new Error('Record receipt not confirmed. Reload before submitting again.');
      // Confidential complaint text must remain in the restricted register. A
      // task contains only the record reference, not complaint details.
      let taskConfirmed = false;
      if (assignee) {
        try {
          const task = await base44.entities.TodoTask.create({
            title: 'Review assigned ' + form.type.toLowerCase(), task_type: form.type === 'Complaint' ? 'Complaint Follow-up' : 'Feedback Follow-up',
            module: 'Feedback & Surveys', assigned_to: assignee.full_name, assigned_email: assignee.email,
            linked_entity_type: 'Feedback', linked_entity_id: saved.id, status: 'Open', priority: form.type === 'Complaint' ? 'High' : 'Medium',
          });
          taskConfirmed = !!task?.id;
        } catch { /* primary record is saved */ }
      }
      setForm({ ...blank, ...(profile ? { submitted_by: profile.full_name, contact_details: profile.email || profile.phone || '' } : {}) });
      setOpen(false);
      await load();
      toast({ title: 'Entry recorded in restricted register', description: assignee ? (taskConfirmed ? 'Assigned follow-up task recorded. Notification delivery is not confirmed.' : 'Follow-up task could not be confirmed; review this entry before retrying.') : 'Assign a reviewer from the register. No management notification has been confirmed.', ...(assignee && !taskConfirmed ? { variant: 'destructive' } : {}) });
    } catch (error) {
      setSaveError(error.message || 'Unable to record this entry. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (item, status) => {
    if (!canReview || !STATUSES.includes(status) || item.status === status) return;
    try {
      const current = await base44.entities.Feedback.get(item.id);
      if (!current?.id || current.status !== item.status) throw new Error('Record changed. Reload before reviewing.');
      let outcome = current.outcome;
      if (status === 'Finalised') {
        outcome = window.prompt('Record the reviewed outcome and resolution before finalising.', current.outcome || '');
        if (!outcome?.trim()) return;
      }
      const now = new Date().toISOString();
      const stamp = STATUS_DATE[status];
      const patch = { status, ...(status === 'Finalised' ? { outcome: outcome.trim() } : {}), ...(stamp ? { [stamp]: now } : {}), ...(status !== 'Finalised' ? { finalised_date: null } : {}),
        status_log: [current.status_log, now + ' — ' + current.status + ' to ' + status + ' by ' + (user.full_name || user.email || user.id)].filter(Boolean).join('\n') };
      const saved = await base44.entities.Feedback.update(item.id, patch);
      if (!saved?.id || saved.status !== status) throw new Error('Status receipt not confirmed.');
      try { await recordStatusLog('Feedback', current, status, user.full_name || user.email || user.id); }
      catch { toast({ title: 'Status saved; separate status log not confirmed', variant: 'destructive' }); }
      await load();
    } catch (error) { toast({ title: 'Status update not confirmed', description: error.message, variant: 'destructive' }); }
  };

  const uploadForm = async (item, file) => {
    if (!file || !canReview) return;
    if (file.size > 20*1024*1024 || !['application/pdf','image/jpeg','image/png','application/vnd.openxmlformats-officedocument.wordprocessingml.document'].includes(file.type)) { toast({ title: 'Choose a PDF, DOCX or image up to 20 MB', variant: 'destructive' }); return; }
    setUploading(item.id);
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      if (!file_uri) throw new Error('Private upload receipt missing.');
      const saved = await base44.entities.Feedback.update(item.id, { form_uri: file_uri, form_name: file.name });
      if (!saved?.id || saved.form_uri !== file_uri) throw new Error('Attachment link not confirmed.');
      toast({ title: 'Feedback form stored' });
      await load();
    } catch (error) {
      toast({ title: 'Upload failed', description: error.message, variant: 'destructive' });
    } finally {
      setUploading('');
    }
  };

  const downloadForm = async (item) => {
    try {
      const { signed_url } = await base44.integrations.Core.CreateFileSignedUrl({ file_uri: item.form_uri });
      if (!signed_url) throw new Error('Secure download was not confirmed.');
      window.open(signed_url, '_blank', 'noopener,noreferrer');
    } catch (error) {
      toast({ title: 'Download failed', description: error.message, variant: 'destructive' });
    }
  };

  const view = async (item) => {
    setDetail(item);
  };

  const exportRegister = () => {
    if (loading || loadError || !canReview) { toast({ title: 'Complete authorised register read required', variant: 'destructive' }); return; }
    downloadCsv('feedback-register.csv', [
      { key: 'subject', label: 'Subject' }, { key: 'type', label: 'Type' }, { key: 'status', label: 'Status' },
      { key: 'submitted_by', label: 'Submitted By' }, { key: 'contact_details', label: 'Contact Details' },
      { key: 'received_via', label: 'Received Via' }, { key: 'rating', label: 'Rating' },
      { key: 'message', label: 'Message' }, { key: 'assigned_to', label: 'Assigned To' },
      { key: 'outcome', label: 'Outcome' },
      { key: 'received_date', label: 'Received At' }, { key: 'viewed_date', label: 'Viewed At' },
      { key: 'pending_date', label: 'Pending Further Action At' }, { key: 'finalised_date', label: 'Finalised At' },
      { key: 'form_name', label: 'Attached Form' }, { key: 'status_log', label: 'Status History' },
    ], items.map((i) => ({ ...i, form_name: i.form_name || '', rating: i.rating ?? '' })));
    toast({ title: 'Feedback register exported' });
  };

  const chartData = useMemo(() => {
    const out = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const key = format(d, 'yyyy-MM');
      out.push({
        m: format(d, 'MMM'),
        Feedback: items.filter((x) => (x.received_date || '').slice(0, 7) === key && x.type === 'Feedback').length,
        Complaint: items.filter((x) => (x.received_date || '').slice(0, 7) === key && x.type === 'Complaint').length,
      });
    }
    return out;
  }, [items]);

  const List = ({ type }) => {
    const filtered = items.filter((i) => i.type === type);
    if (filtered.length === 0) {
      return <Card><CardContent className="p-3 text-center text-xs text-muted-foreground">Nothing recorded yet.</CardContent></Card>;
    }
    return (
      <div className="space-y-2">
        {filtered.map((i) => (
          <Card key={i.id}>
            <CardContent className="p-2.5 [&_button]:h-6 [&_button]:px-2 [&_button]:text-[10px]">
              <div className="flex items-start justify-between gap-2">
                <button className="min-w-0 flex-1 text-left !h-auto !px-0" onClick={() => view(i)}>
                  <p className="text-xs font-medium hover:underline">
                    <span className={`mr-2 rounded-full px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide ${i.type === 'Complaint' ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300' : 'bg-teal-100 text-teal-800 dark:bg-teal-950/40 dark:text-teal-300'}`}>{i.type}</span>
                    {i.subject}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {i.submitted_by ? `From ${i.submitted_by}` : 'Anonymous'}
                    {i.received_date ? ` · received ${format(new Date(i.received_date), 'd MMM yyyy')}` : ''}
                  </p>
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  {i.rating ? <Badge variant="outline"><Eye className="mr-1 h-3 w-3" />{i.rating}/5</Badge> : null}
                  <Select disabled={!canReview || loadError} value={i.status} onValueChange={(v) => setStatus(i, v)}>
                    <SelectTrigger className="h-7 w-[170px] text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              {i.message && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{i.message}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-1 text-[10px] text-muted-foreground">
                <span className="rounded-full bg-muted px-2 py-0.5">Received {i.received_date ? format(new Date(i.received_date), 'd MMM yyyy') : '-'}</span>
                {i.viewed_date && <span className="rounded-full bg-muted px-2 py-0.5">Viewed {format(new Date(i.viewed_date), 'd MMM yyyy')}</span>}
                {i.pending_date && <span className="rounded-full bg-muted px-2 py-0.5">Pending from {format(new Date(i.pending_date), 'd MMM yyyy')}</span>}
                {i.finalised_date && <span className="rounded-full bg-safe/15 px-2 py-0.5 text-safe">{i.status === 'Finalised' ? 'Finalised' : 'Previously finalised'} {format(new Date(i.finalised_date), 'd MMM yyyy')}</span>}
                <span className="flex-1" />
                <input type="file" id={`fb-file-${i.id}`} className="hidden" onChange={(e) => uploadForm(i, e.target.files?.[0])} />
                <Button variant="outline" size="sm" disabled={!canReview || uploading === i.id} onClick={() => document.getElementById(`fb-file-${i.id}`).click()}>
                  {uploading === i.id ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <UploadCloud className="mr-1.5 h-3.5 w-3.5" />}Upload form
                </Button>
                {i.form_uri && <Button variant="outline" size="sm" onClick={() => downloadForm(i)}><FileDown className="mr-1.5 h-3.5 w-3.5" />Download form</Button>}
                <Button variant="ghost" size="sm" onClick={() => view(i)}>View all</Button>

              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  };

  return (
    <Tabs value={tab} onValueChange={setTab} className="feedback-workspace min-w-0 space-y-3">
      <ModuleShell
        embedded={embedded}
        title="Feedback & Surveys"
        subtitle="Feedback, complaints and satisfaction surveys, with lifecycle tracking, stored forms and exportable registers."
        icon={Megaphone}
        moduleKey="feedback"
        workspaceKey="feedback"
        workspaceLabel="Feedback & Surveys"
        insightModule="feedback"
        actions={<FeedbackToolbar tab={tab} onRecord={() => canReview ? setOpen(true) : toast({ title: 'Approved reviewer required', variant: 'destructive' })} onExport={exportRegister} />}
        small={[
          ['Received', items.filter((i) => i.status === 'Received').length],
          ['Viewed', items.filter((i) => i.status === 'Viewed').length],
          ['Pending further action', items.filter((i) => i.status === 'Pending Further Action').length],
          ['Finalised', items.filter((i) => i.status === 'Finalised').length],
        ].map(([label, value]) => (
          <div key={label}><p className="text-[10px] font-semibold uppercase tracking-wide">{label}</p><p className="mt-1 text-2xl font-bold tabular-nums">{loading ? '…' : loadError ? 'Unavailable' : value}</p></div>
        ))}
      >
        {profile && <p className="text-sm text-muted-foreground">Showing entries linked to this profile ID. Legacy name-only entries remain in the main register for reconciliation.</p>}
        {embedded && <FeedbackToolbar tab={tab} onRecord={() => canReview ? setOpen(true) : toast({ title: 'Approved reviewer required', variant: 'destructive' })} onExport={exportRegister} embedded />}
        <TabsContent value="Feedback" className="mt-2">
          {loadError ? <div role="alert" className="rounded-lg border border-warning/40 p-4 text-sm">Feedback register unavailable. <Button variant="outline" size="sm" onClick={load}>Retry</Button></div> : loading ? (
            <div className="flex justify-center py-16"><div className="h-8 w-8 animate-spin rounded-full border-4 border-border border-t-primary" /></div>
          ) : (
            <div className="space-y-2">
              <Card><CardContent className="p-1.5">
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-foreground/60">Live view - feedback &amp; complaints received, last 6 months</p>
                <ResponsiveContainer width="100%" height={180}>
                  <BarChart data={chartData} barCategoryGap="20%">
                    <XAxis dataKey="m" height={16} tick={{ fontSize: 9 }} tickLine={false} axisLine={false} stroke="hsl(var(--muted-foreground))" />
                    <Tooltip cursor={{ fill: 'hsl(var(--muted) / 0.5)' }} />
                    <Legend height={12} iconSize={6} wrapperStyle={{ fontSize: 9, lineHeight: '12px' }} />
                    <Bar dataKey="Feedback" stackId="a" fill="#0d9488" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Complaint" stackId="a" fill="#e11d48" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent></Card>

              <div className="space-y-2">
                <List type="Feedback" />
                <List type="Complaint" />
              </div>
            </div>
          )}
        </TabsContent>
        <TabsContent value="Surveys" className="mt-2">
          <SurveyRegister />
        </TabsContent>
      </ModuleShell>
      <FeedbackEntryDialog open={open} onOpenChange={setOpen} form={form} setForm={setForm} users={users} saving={saving} error={saveError} onSave={save} />
      <FeedbackDetailDialog item={detail} onClose={() => setDetail(null)} />
    </Tabs>
  );
}