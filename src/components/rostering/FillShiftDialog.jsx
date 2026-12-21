import React, { useState, useEffect } from 'react';
import { base44, getClientTenantContext } from '@/api/base44Client';
import { resolveRosterRecipient } from '@/lib/rosterRecipientIdentity';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { UserCheck } from 'lucide-react';
import { availabilityForDate, approvedLeaveForShift, findShiftConflicts } from '@/lib/rostering';

// Suggests active staff for an unassigned shift, excluding staff marked
// unavailable that day (or overlapping hours) and staff with a clashing shift.
export default function FillShiftDialog({ open, onOpenChange, shift, shifts, staff, availability, leaves, recheck, onFilled }) {
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(null);

  useEffect(() => { if (!open) setSaving(null); }, [open]);

  const assess = (name, context) => {
    const candidate = { ...shift, employee_name: name };
    const unavailable = availabilityForDate(context.availability || [], name, shift.start_time, shift.end_time, shift.date) === 'unavailable';
    const leave = approvedLeaveForShift(context.leaves || [], name, shift.date, shift.start_time, shift.end_time);
    const clashing = findShiftConflicts([...(context.shifts || []).filter(s => s.id !== shift.id), candidate]).has(candidate.id);
    return { name, unavailable, leave, clashing };
  };
  const suggestions = (staff || []).map(name => assess(name, { shifts, availability, leaves })).sort((a, b) => Number(a.unavailable || a.clashing || a.leave) - Number(b.unavailable || b.clashing || b.leave));

  const assign = async (name) => {
    setSaving(name); setError('');
    try {
      const current = await recheck();
      const status = assess(name, current);
      if (status.unavailable || status.clashing || status.leave) throw new Error('Assignment now conflicts with availability, approved leave or another shift.');
      const existing = current.shifts.find(s => s.id === shift.id);
      if (!existing || existing.employee_name || existing.status === 'Cancelled' || existing.start_time !== shift.start_time || existing.end_time !== shift.end_time) throw new Error('Shift has changed. Close and reopen to review.');
      const staff_profile_id=await resolveRosterRecipient(base44.entities.StaffProfile,name,getClientTenantContext().tenantId);
      const receipt = await base44.entities.Shift.update(shift.id, { employee_name: name, staff_profile_id, staff_confirmation: 'Pending Confirmation' });
      if (receipt?.id !== shift.id || receipt.employee_name !== name || receipt.staff_profile_id !== staff_profile_id) throw new Error('Assignment not confirmed; refresh the roster.');
      await onFilled(); onOpenChange(false);
    } catch (e) { setError(e.message || 'Unable to confirm assignment.'); }
    finally { setSaving(null); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Fill shift</DialogTitle>
          <p className="text-sm text-muted-foreground">
            {shift.date}{shift.start_time ? ` · ${shift.start_time}${shift.end_time ? `–${shift.end_time}` : ''}` : ''}
            {shift.participant_name ? ` · ${shift.participant_name}` : ''}
          </p>
        </DialogHeader>
        {error && <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
        <p className="text-xs text-muted-foreground">Suggested workers still require skill, screening, fatigue and service suitability checks.</p>
        <div className="max-h-72 space-y-2 overflow-y-auto">
          {suggestions.map(({ name, unavailable, clashing, leave }) => (
            <div key={name} className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-muted-foreground" />
                <p className="font-medium">{name}</p>
                {unavailable && <Badge className="bg-danger/10 text-danger">Unavailable</Badge>}
                {leave && <Badge className="bg-warning/10 text-warning">Approved leave</Badge>}
                {clashing && <Badge className="bg-warning/10 text-warning">Already rostered</Badge>}
              </div>
              <Button size="sm" variant="outline" disabled={Boolean(saving) || unavailable || clashing || leave} onClick={() => assign(name)}>
                {saving === name ? 'Assigning…' : 'Assign'}
              </Button>
            </div>
          ))}
        </div>
        <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}