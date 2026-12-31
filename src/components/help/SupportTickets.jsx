import React, { useCallback, useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useRole } from '@/lib/useRole';
import { actorScope, sameActor } from '@/lib/workflowUiReceipts';
import { readMySupportTickets } from '@/lib/supportTicketRead';
import { useLegacyEmailOperation } from '@/lib/useLegacyEmailOperation';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { statusTone } from '@/lib/statusStyles';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, Send, LifeBuoy } from 'lucide-react';
import { format } from 'date-fns';

const MODULES = [
  'Dashboard', 'Intake Centre', 'Document Vault', 'Company Safe', 'Staff Profiles', 'Participant Profiles',
  'Visual Boards', 'Communication Centre', 'Incident Clinic', 'Risk Reporting', 'Compliance & Report Centre',
  'Training Centre', 'Certificates', 'Asset Management', 'Rostering', 'Invoicing Centre', 'Goal Progress',
  'Emergency Response', 'Meeting Centre', 'Data Control Panel', 'Users & Permissions Hub', 'Receipt Hub',
  'Equipment & MSDS', 'Referral & Support', 'NDIS Provider Portal', 'NDIS Updates & News', 'Quote Centre',
  'Program Design Centre', 'Key Personnel Contacts', 'Volunteering & Student Placement', 'Task Dashboard',
  'Feedback & Surveys', 'Quality & Improvement', 'Help Centre',
];
const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];

export default function SupportTickets() {
  const { toast } = useToast();
  const { user } = useRole();
  const scope = actorScope(user);
  const current = useRef(null);
  current.current = scope;
  const generation = useRef(0);
  const [listing, setListing] = useState(null);
  const listingMatches = sameActor(scope, listing?.scope) && user?.email === listing?.email;
  const tickets = listingMatches ? listing.items : [];
  const ticketsUnavailable = !listingMatches || listing.unavailable;
  const hasMore = listingMatches && listing.hasMore;
  const supportRequest = useLegacyEmailOperation();
  const [form, setForm] = useState({ subject: '', module: 'General', description: '', priority: 'Medium' });
  const actorId = scope?.id;
  const tenantId = scope?.tenantId;
  const role = scope?.role;
  const email = user?.email;
  const load = useCallback(async () => {
    const captured = current.current;
    const token = ++generation.current;
    setListing(null);
    if (!captured) return;
    try {
      const result = await readMySupportTickets(base44, captured, () => current.current, email);
      if (token === generation.current && sameActor(captured, current.current)) {
        setListing({ ...result, scope: captured, email, unavailable: false });
      }
    } catch {
      if (token === generation.current && sameActor(captured, current.current)) {
        setListing({ items: [], scope: captured, email, unavailable: true });
      }
    }
  }, [email]);

  useEffect(() => {
    load();
    return () => { generation.current++; };
  }, [load, actorId, tenantId, role]);

  const submit = async () => {
    if (!form.subject.trim() || !form.description.trim() || form.subject.trim().length > 200 || form.description.trim().length > 4000) return;
    const warning = await supportRequest.request('request', scope => base44.functions.invoke('techSupportRequest', {
        kind: 'support_ticket',
        subject: form.subject,
        module: form.module === 'General' ? '' : form.module,
        description: form.description,
        priority: form.priority,
        tenant_id: scope.tenantId,
      }), 'ok', 'A saved support ticket is not independently confirmed. Check your support requests before reopening this form.');
    if (warning) toast(warning);
    if (warning) await load();

  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardContent className="p-5">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-brand/10 p-2"><LifeBuoy className="h-4 w-4 text-brand" /></div>
            <p className="font-semibold">Raise a support request</p>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Describe the issue without passwords, participant records, employee records or other sensitive information. Delivery and ticket creation require confirmation. Urgent issues affecting participants should use the escalation paths (000 / 13HEALTH) first.</p>
          <fieldset disabled={supportRequest.blocked('request')} className="mt-4 grid gap-3">
            <div className="grid gap-1.5"><Label>Subject *</Label><Input aria-label="Subject" maxLength={200} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="e.g. Cannot export the risk register" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5"><Label>Module</Label>
                <Select value={form.module} onValueChange={(v) => setForm({ ...form, module: v })}>
                  <SelectTrigger aria-label="Module"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="General">General / not module specific</SelectItem>
                    {MODULES.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5"><Label>Priority</Label>
                <Select value={form.priority} onValueChange={(v) => setForm({ ...form, priority: v })}>
                  <SelectTrigger aria-label="Priority"><SelectValue /></SelectTrigger>
                  <SelectContent>{PRIORITIES.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-1.5"><Label>Description</Label><Textarea aria-label="Description" rows={4} maxLength={4000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What were you doing, and what happened?" /></div>
            <Button onClick={submit} disabled={supportRequest.blocked('request') || !form.subject.trim() || !form.description.trim() || form.subject.trim().length > 200 || form.description.trim().length > 4000}>{supportRequest.busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}Submit request</Button>
            {supportRequest.notice('request') && <p role="status" className="text-sm text-muted-foreground">{supportRequest.notice('request')}</p>}
          </fieldset>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-5">
          <p className="font-semibold">My support requests ({ticketsUnavailable ? '—' : hasMore ? tickets.length + '+' : tickets.length})</p>
          {ticketsUnavailable ? <p role="alert" className="mt-3 text-sm text-muted-foreground">Support requests unavailable or ownership unconfirmed. Review with your administrator before submitting again.</p> : tickets.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">No matching requests in the current workspace.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {tickets.map((t) => (
                <div key={t.id} className="rounded-lg border border-border/60 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold">{t.subject}</p>
                    <div className="flex items-center gap-1.5">
                      {t.priority && t.priority !== 'Medium' && <Badge variant="outline" className="text-[11px]">{t.priority}</Badge>}
                      <Badge className={statusTone(t.status)}>{t.status}</Badge>
                    </div>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{t.module ? `${t.module} · ` : ''}Raised {Number.isFinite(Date.parse(t.created_date)) ? format(new Date(t.created_date), 'd MMM yyyy') : 'date unavailable'}</p>
                  {t.description && <p className="mt-1.5 text-xs text-foreground/70">{t.description}</p>}
                  {t.response && (
                    <div className="mt-2 rounded-md bg-brand/5 p-2 text-xs"><span className="font-semibold text-brand">Support response: </span>{t.response}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}