import React, { useState } from 'react';
import { officialRegulatorUrl } from '@/lib/officialRegulatorUrl';
import { useToast } from '@/components/ui/use-toast';
import { Panel, Pill, Empty } from '@/components/today/todayUi';

const draft = (update) => [
  `Stored sector update: ${update.title}`,
  `${update.source || 'NDIS'} · ${update.published_date || ''}`.trim(),
  '1. Verify the update against its official source before acting.',
  '2. Check whether policies, service agreements or participant documents are affected.',
  '3. Update the compliance register and record the evidence.'
];

export default function NdisUpdatesPanel({ updates }) {
  const { toast } = useToast();
  const [openId, setOpenId] = useState(null);

  const makeTodo = async (update) => {
    try {
      await navigator.clipboard.writeText(draft(update).join('\n'));
      toast({ title: 'To-do list copied', description: 'Paste it into Tasks to assign owners.' });
    } catch {
      toast({ title: 'Copy failed', description: 'Your browser blocked clipboard access.', variant: 'destructive' });
    }
  };

  return (
    <Panel title="NDIS & Aged Care" subtitle="Stored sector updates" action={<Pill tone="pink">Saved</Pill>}>
      {updates.length === 0 ? (
        <Empty>No sector updates have been pulled in yet.</Empty>
      ) : (
        <div className="space-y-1.5">
          {updates.map((update) => (
            <div key={update.id} className="t-row px-1.5 py-2">
              <p className="t-title text-[12.5px] font-bold leading-snug">{update.title}</p>
              <p className="t-muted mt-0.5 text-[11px] font-semibold">
                {update.source || 'NDIS'} · {update.published_date || 'Undated'}
              </p>
              {openId === update.id ? (
                <p className="t-muted mt-1.5 text-[11.5px] leading-relaxed">
                  {update.summary ? 'Stored summary (not independently verified): '+update.summary : 'No summary supplied. Check the official source.'} Review applicability before changing any records or policies.
                </p>
              ) : null}
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setOpenId(openId === update.id ? null : update.id)}
                  className="t-btn t-btn-ghost !px-2 !py-1 !text-[11px]"
                >
                  {openId === update.id ? 'Hide summary' : 'Read summary'}
                </button>
                <button type="button" onClick={() => makeTodo(update)} className="t-btn t-btn-ghost !px-2 !py-1 !text-[11px]">
                  Make to-do list
                </button>
                {officialRegulatorUrl(update.url) ? (
                  <a href={officialRegulatorUrl(update.url)} target="_blank" rel="noreferrer" className="t-btn t-btn-ghost !px-2 !py-1 !text-[11px]">
                    Source
                  </a>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}