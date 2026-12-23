import React from 'react';
import { Badge } from '@/components/ui/badge';
import { Clock, MapPin, UserRound, UserX } from 'lucide-react';
import { statusTone, statusDot } from '@/lib/statusStyles';
import { shiftHours } from '@/lib/rostering';

// Each kind of support has its own colour, so the week can be read at a glance. The words are always shown too.
const SERVICE_COLOURS = {
  'Personal Care': '#5A00D6', 'Community Access': '#0072FF', 'Domestic Assistance': '#00708A',
  Transport: '#A84F00', Respite: '#C4146B', 'Social Support': '#0A6B48',
};

export default function RosterShiftCard({ shift, onEdit }) {
  const hours = shiftHours(shift.start_time, shift.end_time);
  const colour = shift.employee_name ? SERVICE_COLOURS[shift.service_type] || '#0A2B6D' : '#C2410C';
  return <button type="button" onClick={() => onEdit(shift)} style={{ '--shift': colour }} className={`roster-shift-card w-full space-y-2 rounded-xl p-3 text-left focus-visible:ring-2 focus-visible:ring-ring ${shift.employee_name ? '' : 'roster-shift-unfilled'}`}>
    <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-foreground"><span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${statusDot(shift.status)}`} /><Clock className="h-3.5 w-3.5 shrink-0 text-primary" /><span>{shift.start_time || 'Time not set'}{shift.end_time ? ` – ${shift.end_time}` : ''}</span></div>
    <p className="flex items-start gap-1.5 break-words text-sm font-semibold">{shift.employee_name ? <><UserRound className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />{shift.employee_name}</> : <span className="inline-flex items-center gap-1 text-warning"><UserX className="h-3.5 w-3.5" />Unassigned</span>}</p>
    {shift.service_type && <p className="roster-shift-service inline-block break-words rounded-full px-2 py-0.5 text-xs font-bold">{shift.service_type}</p>}
    {shift.participant_name && <p className="break-words text-xs text-foreground">{shift.participant_name}</p>}
    {shift.location && <p className="flex items-start gap-1 break-words text-xs text-muted-foreground"><MapPin className="mt-0.5 h-3 w-3 shrink-0" />{shift.location}</p>}
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2"><Badge className={statusTone(shift.status)}>{shift.status || 'Status not recorded'}</Badge>{Boolean(hours) && <span className="text-xs font-semibold tabular-nums text-muted-foreground">{hours}h</span>}</div>
  </button>;
}