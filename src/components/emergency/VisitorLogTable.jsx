import React, { useState, useEffect, useCallback } from 'react';
import { base44 } from '@/api/base44Client';
import { readSafetyRegister } from '@/lib/safetyRegisterRead';
import { brisbaneStamp, attendanceElapsed, unclosedAttendance } from '@/lib/attendanceIntegrity';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import { ClipboardList, Download, Loader2, LogOut, Plus } from 'lucide-react';
import { downloadChecklistPdf } from '@/lib/checklistsPdf';
import { EMERGENCY_TEMPLATES } from '@/lib/emergencyTemplates';
import { downloadCsv } from '@/lib/csvExport';
import { format } from 'date-fns';
import { useRole } from '@/lib/useRole';
import { ROLES } from '@/lib/roles';

export default function VisitorLogTable() {
  const { toast } = useToast();
  const { role } = useRole();
  const canEdit = [ROLES.ADMIN, ROLES.COMPLIANCE, ROLES.TEAM_LEADER, ROLES.SUPPORT, ROLES.VOLUNTEER].includes(role);
  const [loadError, setLoadError] = useState(false);
  const [visitors, setVisitors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ visitor_name: '', site: '', organisation: '', host: '', date: '', time_in: '', time_out: '', purpose: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setVisitors(await readSafetyRegister(base44.entities.VisitorLog, {attendance_type:'Visitor'}, '-date')); setLoadError(false);
    } catch { setVisitors([]); setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!canEdit || saving || !form.visitor_name.trim() || !form.site.trim() || !form.date || form.date > brisbaneStamp().date || attendanceElapsed({date:form.date,time_in:form.time_in},form.date,form.time_out || form.time_in) === undefined) return toast({title:'Enter name, actual site, date and valid arrival/departure times',variant:'destructive'});
    setSaving(true);
    try {
      const record=await base44.entities.VisitorLog.create({...form,attendance_type:'Visitor',sign_in_method:'Web Desk',ack_privacy:false,ack_confidentiality:false,ack_whs:false,ack_emergency:false,ack_conditions:false,id_verified:false,emergency_accountability_status:form.time_out ? 'Signed Out' : 'Present',...(form.time_out ? {signed_out_date:form.date} : {})});
      if(!record?.id) throw new Error('No receipt');
      setForm({visitor_name:'',site:'',organisation:'',host:'',date:'',time_in:'',time_out:'',purpose:''});setOpen(false);toast({title:'Visitor attendance recorded',description:'Acknowledgements are not verified in this manual log.'});await load();
    } catch {toast({title:'Visit save not confirmed',description:'Refresh before retrying.',variant:'destructive'});} finally {setSaving(false);}
  };
  const signOut = async v => {
    if (!canEdit || saving || loadError || !unclosedAttendance(v)) return;
    const stamp=brisbaneStamp();const hours=attendanceElapsed(v,stamp.date,stamp.time);
    if(hours===undefined) return toast({title:'Review older or invalid arrival before recording departure',variant:'destructive'});
    setSaving(true);
    try {
      const record=await base44.entities.VisitorLog.update(v.id,{time_out:stamp.time,signed_out_date:stamp.date,total_hours:hours,emergency_accountability_status:'Signed Out'});
      if(record?.id!==v.id) throw new Error('No receipt');
      toast({title:'Departure recorded'});await load();
    } catch {toast({title:'Departure not confirmed',variant:'destructive'});} finally {setSaving(false);}
  };
  const downloadSheet = () => {
    const t = EMERGENCY_TEMPLATES['Visitor Sign In / Out Sheet'];
    downloadChecklistPdf({
      title: 'Visitor Sign In / Out Sheet',
      code: t.code,
      subtitle: t.subtitle,
      columns: t.columns,
      rows: t.rows,
      signoffFields: ['Site', 'Date', 'Supervisor'],
    });
  };

  const exportCsv = () => {
    downloadCsv(
      'Visitor-Log.csv',
      [
        { key: 'date', label: 'Date' }, { key: 'visitor_name', label: 'Visitor' },
        { key: 'site', label: 'Site' }, { key: 'organisation', label: 'Organisation' }, { key: 'time_in', label: 'Sign In' },
        { key: 'time_out', label: 'Sign Out' }, { key: 'host', label: 'Host' },
        { key: 'purpose', label: 'Purpose' }, { key: 'notes', label: 'Notes' },
      ],
      visitors,
    );
    toast({ title: 'Visitor log exported' });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Print a blank sheet or record a visit. These accessible visitor records do not establish physical occupancy or verified acknowledgements.</p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={downloadSheet}><Download className="mr-2 h-4 w-4" />Blank sign in / out sheet</Button>
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={loading || loadError || visitors.length === 0}><ClipboardList className="mr-2 h-4 w-4" />Export CSV</Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button size="sm" disabled={!canEdit || loadError || loading}><Plus className="mr-2 h-4 w-4" />Record visit</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Record a visitor</DialogTitle></DialogHeader>
              <div className="grid gap-3">
                <div className="grid gap-1.5"><Label>Actual site *</Label><Input aria-label="Actual site" value={form.site} onChange={e=>setForm({...form,site:e.target.value})}/></div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="grid gap-1.5"><Label>Visitor name *</Label><Input aria-label="Visitor name" value={form.visitor_name} onChange={(e) => setForm({ ...form, visitor_name: e.target.value })} /></div>
                  <div className="grid gap-1.5"><Label>Organisation</Label><Input aria-label="Organisation" value={form.organisation} onChange={(e) => setForm({ ...form, organisation: e.target.value })} /></div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="grid gap-1.5"><Label>Date *</Label><Input aria-label="Date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
                  <div className="grid gap-1.5"><Label>Sign in time</Label><Input aria-label="Sign in time" type="time" value={form.time_in} onChange={(e) => setForm({ ...form, time_in: e.target.value })} /></div>
                  <div className="grid gap-1.5"><Label>Sign out time</Label><Input aria-label="Sign out time" type="time" value={form.time_out} onChange={(e) => setForm({ ...form, time_out: e.target.value })} /></div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="grid gap-1.5"><Label>Host / visiting</Label><Input aria-label="Host / visiting" value={form.host} onChange={(e) => setForm({ ...form, host: e.target.value })} /></div>
                  <div className="grid gap-1.5"><Label>Purpose</Label><Input aria-label="Purpose" value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} /></div>
                </div>
                <Button onClick={save} disabled={saving || !form.visitor_name.trim() || !form.date}>Record visit</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {loadError ? <div role="alert">Visitor register unavailable. <Button size="sm" variant="outline" onClick={load}>Retry</Button></div> : loading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : visitors.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No visits recorded yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border/60 bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-foreground/50">
              <tr>
                <th className="px-3 py-2">Date</th><th className="px-3 py-2">Visitor</th><th className="px-3 py-2">Organisation</th>
                <th className="px-3 py-2">In</th><th className="px-3 py-2">Out</th><th className="px-3 py-2">Host</th>
                <th className="px-3 py-2">Purpose</th><th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {visitors.map((v) => (
                <tr key={v.id} className="border-t border-border/60">
                  <td className="px-3 py-2 whitespace-nowrap">{v.date ? format(new Date(v.date), 'd MMM yyyy') : ''}</td>
                  <td className="px-3 py-2 font-medium">{v.visitor_name}</td>
                  <td className="px-3 py-2 text-muted-foreground">{v.organisation}</td>
                  <td className="px-3 py-2">{v.time_in}</td>
                  <td className="px-3 py-2">{v.time_out || <Badge className="bg-warning/10 text-warning">No departure recorded</Badge>}</td>
                  <td className="px-3 py-2 text-muted-foreground">{v.host}</td>
                  <td className="px-3 py-2 text-muted-foreground">{v.purpose}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center justify-end gap-1">
                      {!v.time_out && canEdit && <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => signOut(v)}><LogOut className="mr-1 h-3 w-3" />Sign out</Button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}