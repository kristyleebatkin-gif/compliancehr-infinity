import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Link } from 'react-router-dom';
import { prepareIncidentFollowUp } from '@/lib/safetyEvent';
import { readSafetyRegister } from '@/lib/safetyRegisterRead';
import { useToast } from '@/components/ui/use-toast';
import SectionCard from '@/components/SectionCard';
import EmptyState from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Lightbulb, Plus, X } from 'lucide-react';

// Links an incident to the continuous improvement register: lists and raises ImprovementActions sourced from this incident.
export default function IncidentImprovementLink({ incident, canEdit }) {
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [escalating, setEscalating] = useState(false);
  const [linkedRisks, setLinkedRisks] = useState([]);
  const [myName, setMyName] = useState('');

  useEffect(() => {
    base44.auth.me().then((m) => setMyName(m?.full_name || '')).catch(() => {});
  }, []);

  const load = async () => {
    setLoading(true); setLoadError(false); setItems([]); setLinkedRisks([]);
    try {
      const [actions, risks] = await Promise.all([
        readSafetyRegister(base44.entities.ImprovementAction, { linked_entity_type: 'Incident', linked_entity_id: incident.id }),
        readSafetyRegister(base44.entities.Risk, { source_entity_type: 'Incident', source_entity_id: incident.id }),
      ]);
      setItems(actions);
      setLinkedRisks(risks);
    } catch (e) { setLoadError(true); }
    finally { setLoading(false); }
  };

  const handleOneClickEscalate = async () => {
    if (!canEdit || loadError || escalating || !confirm('Prepare linked corrective-action and improvement records? Complete a separate risk assessment.')) return;
    setEscalating(true);
    try {
      await prepareIncidentFollowUp(incident.id);
      toast({ title: 'Linked follow-up records confirmed' });
      await load();
    } catch (err) { toast({ title: 'Follow-up incomplete', description: 'Review the original registers before retrying. ' + err.message, variant: 'destructive' }); }
    finally { setEscalating(false); }
  };

  useEffect(() => { load(); }, [incident.id]);

  const raise = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await base44.entities.ImprovementAction.create({
        title: form.title,
        improvement_id: `IMP-${Date.now().toString().slice(-6)}`,
        description: form.description || '',
        owner: form.owner || '',
        priority: form.priority || 'Medium',
        target_date: form.target_date || '',
        source: 'Incident Reviews',
        date_identified: new Date().toISOString().slice(0, 10),
        identified_by: myName,
        status: 'Identified',
        linked_entity_type: 'Incident',
        linked_entity_id: incident.id,
      });
      toast({ title: 'Improvement action raised' });
      setForm(null);
      load();
    } catch (err) {
      toast({ title: 'Failed', description: err.message, variant: 'destructive' });
    } finally { setSaving(false); }
  };

  return (
    <SectionCard
      title="Improvement actions"
      description="Corrective and preventive actions raised from this incident, visible in the quality improvement register"
      action={canEdit && !form && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={escalating || loadError || ['Resolved','Closed'].includes(incident.status)}
            className="h-8 text-xs font-extrabold"
            onClick={handleOneClickEscalate}
          >
            <Lightbulb className="mr-1.5 h-3.5 w-3.5 text-[#5A00D6]" />
            {escalating ? 'Escalating…' : 'Prepare follow-up'}
          </Button>
          <Button asChild variant="outline" size="sm"><Link to={`/risks?incidentId=${encodeURIComponent(incident.id)}`}>Assess linked risk</Link></Button>
          <Button size="sm" className="h-8 text-xs" onClick={() => setForm({ title: '', owner: '', priority: 'Medium', target_date: '', description: '' })}>
            <Plus className="mr-1.5 h-3.5 w-3.5" />Raise action
          </Button>
        </div>
      )}
    >
      {loadError ? <div role="alert" className="text-sm">Linked records unavailable. <Button variant="outline" size="sm" onClick={load}>Retry</Button></div> : loading ? (
        <div className="flex justify-center py-6"><div className="h-6 w-6 animate-spin rounded-full border-4 border-brand/20 border-t-brand" /></div>
      ) : items.length === 0 && linkedRisks.length === 0 && !form ? (
        <EmptyState icon={Lightbulb} title="No linked CAPA or risk entries yet" subtitle="Prepare corrective actions or assess the linked risk separately." />
      ) : (
        <div className="space-y-2">
          {items.map((it) => (
            <div key={it.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border/60 p-3">
              <Lightbulb className="h-4 w-4 shrink-0 text-brand" />
              <span className="text-sm font-medium">{it.title}</span>
              <Badge className="border-transparent bg-brand/10 text-brand">CAPA · {it.status}</Badge>
              {it.owner && <span className="text-xs text-foreground/60">Owner: {it.owner}</span>}
              {it.target_date && <span className="text-xs text-foreground/60">Target {it.target_date}</span>}
            </div>
          ))}
          {linkedRisks.map((rk) => (
            <div key={rk.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-rose-200 bg-rose-50/40 p-3">
              <Lightbulb className="h-4 w-4 shrink-0 text-rose-600" />
              <span className="text-sm font-semibold text-[#0A2B6D]">{rk.title}</span>
              <Badge variant="destructive">Risk · {rk.rating} ({rk.status})</Badge>
              {rk.owner && <span className="text-xs text-foreground/60">Owner: {rk.owner}</span>}
            </div>
          ))}
        </div>
      )}
      {form && (
        <form onSubmit={raise} className="mt-3 space-y-3 rounded-lg border border-brand/30 bg-brand/5 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5"><Label>Title *</Label><Input aria-label="Title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Retrain staff on medication policy" /></div>
            <div className="grid gap-1.5"><Label>Owner</Label><Input aria-label="Owner" value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} placeholder="Person responsible" /></div>
            <div className="grid gap-1.5"><Label>Priority</Label>
              <Select value={form.priority} onValueChange={(v) => setForm({ ...form, priority: v })}>
                <SelectTrigger aria-label="Priority"><SelectValue /></SelectTrigger>
                <SelectContent>{['Low', 'Medium', 'High', 'Urgent'].map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5"><Label>Target date</Label><Input aria-label="Target date" type="date" value={form.target_date} onChange={(e) => setForm({ ...form, target_date: e.target.value })} /></div>
          </div>
          <div className="grid gap-1.5"><Label>Description</Label><Input aria-label="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What needs to change" /></div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setForm(null)}><X className="mr-1.5 h-3.5 w-3.5" />Cancel</Button>
            <Button type="submit" size="sm" disabled={saving}>{saving ? 'Saving…' : 'Raise improvement action'}</Button>
          </div>
        </form>
      )}
    </SectionCard>
  );
}