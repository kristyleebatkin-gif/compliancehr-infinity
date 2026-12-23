import React, { useState, useEffect } from 'react';
import { workforce } from '@/lib/workforceClient';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Plus, Trash2 } from 'lucide-react';
import { format } from 'date-fns';
import { statusTone } from '@/lib/statusStyles';

const BLANK = { staff_name: '', type: 'Unavailable', date: '', start_time: '', end_time: '', all_day: false, notes: '' };

export default function AvailabilityPanel({ staff, staffName, canCreate = true, canDelete = true }) {
  const [error, setError] = useState('');
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ ...BLANK, staff_name: staffName || '' });

  const load = async () => {
    setLoading(true);
    try {
      const page = await workforce('listAvailability', staffName ? { staff_name: staffName } : {});
      if (!Array.isArray(page.items)) throw new Error('Availability register could not be loaded.');
      setEntries(page.items); setError('');
    } catch (e) { setEntries([]); setError(e.response?.data?.error || e.message); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [staffName]);

  const save = async () => {
    if (saving || !form.staff_name || !form.date) return;
    setSaving(true);
    try {
      const result = await workforce('createAvailability', { staff_name: form.staff_name, data: form });
      if (!result.record?.id) throw new Error('Availability entry not confirmed.');
      setForm({ ...BLANK, staff_name: staffName || '' });
      setOpen(false); await load();
    } catch (e) { setError(e.response?.data?.error || e.message); }
    finally { setSaving(false); }
  };

  const remove = async (entry) => {
    if (saving || !confirm('Remove this availability entry?')) return;
    setSaving(true);
    try {
      const result = await workforce('archiveAvailability', { id: entry.id });
      if (result.record?.archived !== true) throw new Error('Removal not confirmed.');
      await load();
    } catch (e) { setError(e.response?.data?.error || e.message); }
    finally { setSaving(false); }
  };

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-semibold">Availability & unavailability</h3>
            <p className="mt-1 text-sm text-muted-foreground">Record when staff can or cannot work — used to suggest who can fill a shift.</p>
          </div>
          {canCreate && <Button onClick={() => setOpen(true)}><Plus className="mr-2 h-4 w-4" /> Add entry</Button>}
        </div>

        {error && <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{error}<Button variant="outline" size="sm" onClick={load}>Retry</Button></div>}
        {loading ? (
          <div className="flex justify-center py-10"><div className="h-8 w-8 animate-spin rounded-full border-4 border-border border-t-primary" /></div>
        ) : error && entries.length === 0 ? <p className="py-4 text-sm text-muted-foreground">Availability register unavailable.</p> : entries.length === 0 ? (
          <p className="py-8 text-center text-muted-foreground">No availability entries yet.</p>
        ) : (
          <div className="mt-4 space-y-2">
            {entries.map((e) => (
              <div key={e.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{e.staff_name}{!e.staff_profile_id && <span className="ml-2 text-xs text-amber-800">Legacy / unlinked</span>}</p>
                    <Badge className={statusTone(e.type)}>{e.type}</Badge>
                    {e.all_day && <Badge className="bg-muted text-foreground/60">All day</Badge>}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {[
                      format(new Date(e.date), 'EEE d MMM yyyy'),
                      !e.all_day && e.start_time ? `${e.start_time}${e.end_time ? `–${e.end_time}` : ''}` : '',
                      e.notes,
                    ].filter(Boolean).join(' · ')}
                  </p>
                </div>
                {canDelete && e.staff_profile_id && <Button variant="ghost" size="icon" disabled={saving} onClick={() => remove(e)} title="Remove"><Trash2 className="h-4 w-4 text-destructive" /></Button>}
              </div>
            ))}
          </div>
        )}
      </CardContent>
      <AvailabilityFormDialog open={open} onOpenChange={setOpen} form={form} setForm={setForm} onSave={save} saving={saving} staff={staff} />
    </Card>
  );
}

export function AvailabilityFormDialog({ open, onOpenChange, form, setForm, onSave, saving, staff }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Add availability entry</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5"><Label>Staff *</Label>
              <Select value={form.staff_name} onValueChange={(v) => setForm({ ...form, staff_name: v })}>
                <SelectTrigger aria-label="Staff"><SelectValue placeholder="Select staff" /></SelectTrigger>
                <SelectContent>{staff.map((n) => <SelectItem key={n} value={n}>{n}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5"><Label>Type</Label>
              <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v })}>
                <SelectTrigger aria-label="Type"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="Unavailable">Unavailable</SelectItem><SelectItem value="Available">Available</SelectItem></SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="grid gap-1.5"><Label>Date *</Label><Input aria-label="Date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
            {!form.all_day && (
              <>
                <div className="grid gap-1.5"><Label>From</Label><Input aria-label="From" type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} /></div>
                <div className="grid gap-1.5"><Label>To</Label><Input aria-label="To" type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} /></div>
              </>
            )}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={form.all_day} onCheckedChange={(c) => setForm({ ...form, all_day: Boolean(c) })} /> All day
          </label>
          <p className="text-xs text-muted-foreground">For overnight availability, create separate entries for each date.</p>
          <div className="grid gap-1.5"><Label>Notes</Label><Input aria-label="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={onSave} disabled={saving || !form.staff_name || !form.date || (!form.all_day && (!form.start_time || !form.end_time || form.start_time >= form.end_time))}>Save entry</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}