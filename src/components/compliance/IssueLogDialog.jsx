import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { base44 } from '@/api/base44Client';
import { useToast } from '@/components/ui/use-toast';
import { CATEGORIES, SOURCES } from '@/lib/complianceIssues.js';

export default function IssueLogDialog({ open, onOpenChange, nextId, onSaved }) {
  const [form, setForm] = useState({ title: '', description: '', category: 'Other', source: 'Management Observation', priority: 'Medium', assigned_to: '', target_date: '' });
  const [saving, setSaving] = useState(false);
  const [me, setMe] = useState(null);
  const {toast}=useToast();
  const [accounts,setAccounts]=useState([]);
  const [accountError,setAccountError]=useState(false);

  useEffect(() => {
    if (!open) return;
    let active=true;
    setAccountError(false);setAccounts([]);
    base44.auth.me().then(async user=>{
      if(!active)return;
      setMe(user);
      const result=await base44.entities.User.list();
      const all=Array.isArray(result)?result:result?.items;
      if(!Array.isArray(all))throw new Error('Accounts unavailable');
      if(active)setAccounts(all.filter(a=>a.account_status==='Active'&&a.access_approved===true&&a.email&&['admin','Provider Administrator','Compliance Manager','Administration','Team Leader','Quality & Improvement Manager'].includes(a.role)&&all.filter(b=>String(b.email||'').trim().toLowerCase()===a.email.trim().toLowerCase()).length===1));
    }).catch(()=>{if(active)setAccountError(true);});
    return ()=>{active=false;};
  }, [open]);

  const save = async () => {
    if (!form.title.trim()) return;
    setSaving(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const saved=await base44.entities.ComplianceIssue.create({
        ...form,
        issue_id: `CI-${String(nextId).padStart(4, '0')}`,
        status: 'Open',
        date_logged: today,
        logged_by: me?.full_name || me?.email || 'Compliance team',
        actions_log: `${today} | ${me?.full_name || 'Compliance team'} | Issue logged and documented.`,
      });
      if(!saved?.id)throw new Error('Issue save not confirmed.');
      setForm({ title: '', description: '', category: 'Other', source: 'Management Observation', priority: 'Medium', assigned_to: '', target_date: '' });
      onOpenChange(false);
      await onSaved();
    } catch(error) {
      toast({title:'Issue not confirmed',description:error.message,variant:'destructive'});
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Log compliance issue</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5"><Label>Issue title *</Label><Input aria-label="Issue title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="What is the compliance issue?" /></div>
          <div className="grid gap-1.5"><Label>Description</Label><Textarea aria-label="Description" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Details, evidence, standard or requirement affected" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5"><Label>Category</Label>
              <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                <SelectTrigger aria-label="Category"><SelectValue /></SelectTrigger>
                <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5"><Label>Source</Label>
              <Select value={form.source} onValueChange={(v) => setForm({ ...form, source: v })}>
                <SelectTrigger aria-label="Source"><SelectValue /></SelectTrigger>
                <SelectContent>{SOURCES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5"><Label>Priority</Label>
              <Select value={form.priority} onValueChange={(v) => setForm({ ...form, priority: v })}>
                <SelectTrigger aria-label="Priority"><SelectValue /></SelectTrigger>
                <SelectContent>{['Low', 'Medium', 'High', 'Urgent'].map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5"><Label>Responsible account</Label><select aria-label="Responsible account" className="min-h-10 w-full rounded-md border border-input bg-background px-2 text-sm" value={form.assigned_to} onChange={e=>setForm({...form,assigned_to:e.target.value})}><option value="">Unassigned — management review</option>{accounts.map(a=><option key={a.id} value={a.email}>{a.full_name||a.email} ({a.email})</option>)}</select>{accountError&&<p role="alert" className="text-xs text-muted-foreground">Accounts unavailable. Log unassigned and ask management to review.</p>}</div>
          </div>
          <div className="grid gap-1.5"><Label>Target resolution date</Label><Input aria-label="Target resolution date" type="date" value={form.target_date} onChange={(e) => setForm({ ...form, target_date: e.target.value })} /></div>
          <Button onClick={save} disabled={saving || !form.title.trim()}>Log issue</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}