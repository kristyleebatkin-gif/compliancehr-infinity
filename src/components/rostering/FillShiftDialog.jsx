import React, { useState, useEffect } from 'react';
import { base44, getClientTenantContext } from '@/api/base44Client';
import { resolveRosterRecipient } from '@/lib/rosterRecipientIdentity';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { UserCheck } from 'lucide-react';
import { assignmentProblem } from '@/lib/rosterBulkSafety';

// Suggests active staff for an unassigned shift, excluding staff marked
// unavailable that day (or overlapping hours) and staff with a clashing shift.
export default function FillShiftDialog({ open, onOpenChange, shift, staff, assignmentContext, recheck, onFilled }) {
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(null);

  useEffect(() => { if (!open) setSaving(null); }, [open]);

  const assess = (name, context) => {
    const profiles = (context.staffProfiles || []).filter(person => person.full_name === name);
    const staff_profile_id = profiles.length === 1 ? profiles[0].id : '';
    const problem = assignmentProblem({ ...shift, employee_name: name, staff_profile_id }, context);
    return { name, staff_profile_id, problem };
  };
  const suggestions = (staff || []).map(name => assess(name, assignmentContext)).sort((a, b) => Number(Boolean(a.problem)) - Number(Boolean(b.problem)));

  const assign = async (name) => {
    setSaving(name); setError('');
    try {
      const current = await recheck();
      const status = assess(name, current);
      if (status.problem) throw new Error(`${status.problem}.`);
      const existing = current.shifts.find(s => s.id === shift.id);
      if (!existing || existing.employee_name || existing.staff_profile_id || existing.status !== 'Scheduled' || existing.date !== shift.date || existing.participant_id !== shift.participant_id || existing.start_time !== shift.start_time || existing.end_time !== shift.end_time) throw new Error('Shift has changed. Close and reopen to review.');
      const staff_profile_id=await resolveRosterRecipient(base44.entities.StaffProfile,name,getClientTenantContext().tenantId);
      if (staff_profile_id !== status.staff_profile_id || getClientTenantContext().tenantId !== current.tenantId || getClientTenantContext().user?.id !== current.actorId || getClientTenantContext().user?.role !== current.role) throw new Error('Worker identity or business scope changed. Reopen and review.');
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
        <p className="text-xs text-muted-foreground">Leave, availability, clashes and linked worker screening verification are checked. If verification is missing, review the assurance register. You still decide on skills, fatigue and fit.</p>
        <div className="max-h-72 space-y-2 overflow-y-auto">
          {suggestions.map(({ name, problem }) => (
            <div key={name} className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-muted-foreground" />
                <p className="font-medium">{name}</p>
                {problem && <Badge className="bg-danger/10 text-danger">{problem}</Badge>}
              </div>
              <Button size="sm" variant="outline" disabled={Boolean(saving) || Boolean(problem)} onClick={() => assign(name)}>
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