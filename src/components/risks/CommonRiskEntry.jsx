import React, {useState} from 'react';
import { Plus } from 'lucide-react';
import EditableSafetyText from '@/components/safety/EditableSafetyText';
import useSafetyGuidance from '@/components/safety/useSafetyGuidance';

export default function CommonRiskEntry({ group, risk, adding, onAdd, canAdd }) {
  const query = useSafetyGuidance('risks');
  const [rating,setRating]=useState('');
  const key = `${group}-${risk.title}`;
  // Do not auto-copy an unverified global guidance override into a provider risk.
  const add = () => { if (canAdd && rating && query.ready && query.current() && !adding) onAdd(group, { ...risk, description: risk.description, rating }, query.scope); };
  return <div className="space-y-2 rounded-xl border border-border bg-card p-3">
    <div className="flex items-start justify-between gap-2"><h4 className="min-w-0 break-words text-xs font-semibold">{risk.title}</h4><button type="button" onClick={add} disabled={!canAdd || !rating || !!adding || !query.ready} className="flex shrink-0 items-center gap-1 rounded-lg bg-primary/10 px-2 py-1 text-xs font-semibold text-primary hover:bg-primary/20 disabled:opacity-50"><Plus className="h-3 w-3" />{adding === key ? 'Adding…' : 'Add identified risk'}</button></div>
    {canAdd && <label className="grid gap-1 text-xs">Initial rating (review locally)<select className="rounded border bg-background p-1" value={rating} onChange={e=>setRating(e.target.value)} disabled={!!adding}>
      <option value="">Choose initial rating</option>{['Low','Medium','High','Critical'].map(r=><option key={r}>{r}</option>)}
    </select></label>}
    <div className="text-xs leading-5 text-muted-foreground"><EditableSafetyText module="risks" guidanceKey={key} defaultText={risk.description} label={`Response for ${risk.title}`} /></div>
  </div>;
}