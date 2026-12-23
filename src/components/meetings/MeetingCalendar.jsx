import React, { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { statusTone } from '@/lib/statusStyles';
import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react';
import { addMonths, subMonths, startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval, isSameMonth, isSameDay, format } from 'date-fns';

const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function MeetingCalendar({ meetings }) {
  const [month, setMonth] = useState(startOfMonth(new Date()));
  const [selected, setSelected] = useState(null);

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [month]);

  const meetingsOn = (day) => meetings.filter((m) => m.date && isSameDay(new Date(m.date), day));
  const selectedMeetings = selected ? meetingsOn(selected) : [];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Button aria-label="Previous month" variant="outline" size="icon" onClick={() => setMonth((m) => subMonths(m, 1))}><ChevronLeft className="h-4 w-4" /></Button>
        <p className="text-lg font-semibold">{format(month, 'MMMM yyyy')}</p>
        <Button aria-label="Next month" variant="outline" size="icon" onClick={() => setMonth((m) => addMonths(m, 1))}><ChevronRight className="h-4 w-4" /></Button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold uppercase tracking-wide text-foreground/40">
        {WEEK_DAYS.map((d) => <div key={d} className="py-1">{d}</div>)}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {days.map((day) => {
          const dayMeetings = meetingsOn(day);
          const inMonth = isSameMonth(day, month);
          const isSelected = selected && isSameDay(day, selected);
          return (
            <button
              key={day.toISOString()}
              onClick={() => setSelected(day)}
              className={`min-h-16 rounded-lg border p-1 text-left align-top transition-colors ${
                isSelected ? 'border-brand bg-brand/10' : 'border-border/60 hover:bg-muted/60'
              } ${inMonth ? 'bg-card' : 'bg-muted/30 opacity-50'}`}
            >
              <span className="text-xs font-semibold">{format(day, 'd')}</span>
              <div className="mt-0.5 space-y-0.5">
                {dayMeetings.slice(0, 2).map((m) => (
                  <div key={m.id} className="truncate rounded bg-brand/10 px-1 text-[11px] font-medium text-brand">{m.time ? `${m.time} ` : ''}{m.title}</div>
                ))}
                {dayMeetings.length > 2 && <div className="text-[11px] text-muted-foreground">+{dayMeetings.length - 2} more</div>}
              </div>
            </button>
          );
        })}
      </div>

      {selected && (
        <div className="rounded-xl border border-border/60 bg-card p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold"><CalendarDays className="h-4 w-4 text-brand" />Meetings on {format(selected, 'EEEE d MMMM yyyy')}</div>
          {selectedMeetings.length === 0 ? (
            <p className="text-sm text-muted-foreground">No meetings on this day.</p>
          ) : (
            <div className="space-y-2">
              {selectedMeetings.map((m) => (
                <div key={m.id} className="flex items-center justify-between gap-2 rounded-lg border border-border/60 p-2.5 text-sm">
                  <div>
                    <p className="font-medium">{m.title}</p>
                    <p className="text-xs text-muted-foreground">{[m.time, m.location, m.attendees].filter(Boolean).join(' · ')}</p>
                  </div>
                  <Badge className={statusTone(m.status)}>{m.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}