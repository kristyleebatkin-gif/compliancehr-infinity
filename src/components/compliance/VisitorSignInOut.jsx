import React, { useCallback, useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { readSafetyRegister } from '@/lib/safetyRegisterRead';
import { brisbaneStamp, attendanceElapsed, unclosedAttendance } from '@/lib/attendanceIntegrity';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import { downloadCsv } from '@/lib/csvExport';
import { downloadBlankFormPdf } from '@/lib/formsLibraryPdf';
import { format } from 'date-fns';
import { Plus, LogOut, Download, Loader2, UserCheck } from 'lucide-react';
import { useRole } from '@/lib/useRole';
import { ROLES } from '@/lib/roles';

const BLANK = { visitor_name: '', site: '', organisation: '', host: '', purpose: '', date: '', time_in: '', time_out: '' };

const nowTime = () => brisbaneStamp().time;

export default function VisitorSignInOut() {
  const { toast } = useToast();
  const { role } = useRole();
  const canEdit = [ROLES.ADMIN, ROLES.COMPLIANCE, ROLES.TEAM_LEADER, ROLES.SUPPORT, ROLES.VOLUNTEER].includes(role);
  const [loadError, setLoadError] = useState(false);
  const [visitors, setVisitors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(BLANK);
  const [saving, setSaving] = useState(false);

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
  useEffect(() => {
    const unsubscribe = base44.entities.VisitorLog.subscribe(() => { load(); });
    return unsubscribe;
  }, [load]);

  const today = brisbaneStamp().date;
  const onSite = visitors.filter((v) => unclosedAttendance(v));

  const openNew = () => {
    setForm({ ...BLANK, date: today, time_in: nowTime() });
    setOpen(true);
  };

  const save = async () => {
    if (!canEdit || saving || !form.visitor_name.trim() || !form.site.trim() || !form.date || form.date > brisbaneStamp().date || attendanceElapsed({date:form.date,time_in:form.time_in},form.date,form.time_out || form.time_in) === undefined) return toast({title:'Enter name, actual site, date and valid arrival/departure times',variant:'destructive'});
    setSaving(true);
    try {
      const record = await base44.entities.VisitorLog.create({...form, attendance_type:'Visitor', sign_in_method:'Web Desk', ack_privacy:false, ack_confidentiality:false, ack_whs:false, ack_emergency:false, ack_conditions:false, id_verified:false, emergency_accountability_status:form.time_out ? 'Signed Out' : 'Present', ...(form.time_out ? {signed_out_date:form.date} : {})});
      if (!record?.id) throw new Error('No record receipt');
      setOpen(false); toast({title:'Visitor attendance recorded',description:'Acknowledgements are not verified in this manual log.'}); await load();
    } catch { toast({title:'Visit save not confirmed',description:'Refresh before retrying.',variant:'destructive'}); } finally {setSaving(false);}
  };
  const signOut = async visitor => {
    if (!canEdit || saving || loadError || !unclosedAttendance(visitor)) return;
    const stamp=brisbaneStamp();
    const hours=attendanceElapsed(visitor,stamp.date,stamp.time);
    if(hours===undefined) return toast({title:'Review older or invalid arrival before recording departure',variant:'destructive'});
    setSaving(true);
    try {
      const record=await base44.entities.VisitorLog.update(visitor.id,{time_out:stamp.time,signed_out_date:stamp.date,total_hours:hours,emergency_accountability_status:'Signed Out'});
      if(record?.id!==visitor.id) throw new Error('No receipt');
      toast({title:'Departure recorded'}); await load();
    } catch {toast({title:'Departure not confirmed',variant:'destructive'});} finally {setSaving(false);}
  };
  const exportCsv = () => {
    downloadCsv('visitor-sign-in-out.csv', [
      { key: 'visitor_name', label: 'Visitor Name' }, { key: 'site', label: 'Site' }, { key: 'organisation', label: 'Organisation' },
      { key: 'host', label: 'Host' }, { key: 'purpose', label: 'Purpose' }, { key: 'date', label: 'Date' },
      { key: 'time_in', label: 'Time In' }, { key: 'time_out', label: 'Time Out' }, { key: 'notes', label: 'Notes' },
    ], visitors);
    toast({ title: 'Visitor sheet exported' });
  };

  const downloadSheet = () => {
    downloadBlankFormPdf({
      title: 'Visitor Sign In and Out Sheet',
      code: 'CM-VIS-001',
      subtitle: 'Live visitor tracker | all visitors must sign in and out',
      fields: [{ label: 'Site / location' }, { label: 'Date' }, { label: 'Supervisor on duty' }],
      columns: ['Date', 'Name', 'Organisation', 'Host', 'Purpose', 'Time In', 'Time Out', 'Signature'],
      rows: 20,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge className="bg-safe/10 text-safe">{loading || loadError ? '—' : onSite.length} unclosed visitor records</Badge>
          <span className="text-sm text-muted-foreground">Accessible records only; unclosed records do not confirm physical presence.</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={downloadSheet}><Download className="h-3.5 w-3.5" /> Blank sheet</Button>
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={loading || loadError}><Download className="h-3.5 w-3.5" /> Export CSV</Button>
          <Button size="sm" onClick={openNew} disabled={!canEdit || loading || loadError}><Plus className="h-3.5 w-3.5" /> Sign in visitor</Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-4">
          {loadError ? <div role="alert">Visitor register unavailable. <Button size="sm" variant="outline" onClick={load}>Retry</Button></div> : loading ? (
            <div className="flex justify-center py-10"><div className="h-7 w-7 animate-spin rounded-full border-4 border-border border-t-primary" /></div>
          ) : visitors.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No visitors recorded yet. Add one to start the live sheet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="py-2 pr-3">Visitor</th><th className="py-2 pr-3">Organisation</th><th className="py-2 pr-3">Host</th>
                    <th className="py-2 pr-3">Purpose</th><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">In</th>
                    <th className="py-2 pr-3">Out</th><th className="py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visitors.map((visitor) => {
                    const isOnSite = unclosedAttendance(visitor);
                    return (
                      <tr key={visitor.id} className="border-b last:border-0">
                        <td className="py-2 pr-3 font-medium">
                          <span className="inline-flex items-center gap-1.5">
                            {isOnSite && <UserCheck className="h-3.5 w-3.5 text-safe" />}
                            {visitor.visitor_name}
                          </span>
                        </td>
                        <td className="py-2 pr-3 text-muted-foreground">{visitor.organisation || '-'}</td>
                        <td className="py-2 pr-3 text-muted-foreground">{visitor.host || '-'}</td>
                        <td className="py-2 pr-3 text-muted-foreground">{visitor.purpose || '-'}</td>
                        <td className="py-2 pr-3 text-muted-foreground">{visitor.date ? format(new Date(`${visitor.date}T00:00:00`), 'd MMM yyyy') : '-'}</td>
                        <td className="py-2 pr-3 text-muted-foreground">{visitor.time_in || '-'}</td>
                        <td className="py-2 pr-3 text-muted-foreground">{visitor.time_out || (isOnSite ? <Badge className="bg-safe/10 text-safe">No departure recorded</Badge> : '-')}</td>
                        <td className="py-2">
                          <div className="flex gap-1">
                            {isOnSite && canEdit && (
                              <Button variant="outline" size="sm" onClick={() => signOut(visitor)}><LogOut className="h-3.5 w-3.5" /> Sign out</Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Record visitor</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1.5"><Label>Visitor name *</Label><Input aria-label="Visitor name" value={form.visitor_name} onChange={(e) => setForm({ ...form, visitor_name: e.target.value })} /></div>
            <div className="grid gap-1.5"><Label>Actual site *</Label><Input aria-label="Actual site" value={form.site} onChange={e=>setForm({...form,site:e.target.value})} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5"><Label>Organisation</Label><Input aria-label="Organisation" value={form.organisation} onChange={(e) => setForm({ ...form, organisation: e.target.value })} /></div>
              <div className="grid gap-1.5"><Label>Host / visiting</Label><Input aria-label="Host / visiting" value={form.host} onChange={(e) => setForm({ ...form, host: e.target.value })} /></div>
            </div>
            <div className="grid gap-1.5"><Label>Purpose of visit</Label><Input aria-label="Purpose of visit" value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} /></div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="grid gap-1.5"><Label>Date</Label><Input aria-label="Date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
              <div className="grid gap-1.5"><Label>Time in</Label><Input aria-label="Time in" type="time" value={form.time_in} onChange={(e) => setForm({ ...form, time_in: e.target.value })} /></div>
              <div className="grid gap-1.5"><Label>Time out</Label><Input aria-label="Time out" type="time" value={form.time_out} onChange={(e) => setForm({ ...form, time_out: e.target.value })} /></div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={save} disabled={saving}>{saving && <Loader2 className="h-4 w-4 animate-spin" />} Save</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}