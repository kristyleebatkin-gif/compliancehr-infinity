import React, { useEffect, useState } from 'react';
import SharedHandover from '@/components/teamleader/SharedHandover';
import { NotebookPen } from 'lucide-react';
import { readHandover, writeHandover } from '@/components/teamleader/handoverNotes';
import { todayIso } from '@/components/today/useTodayData';

export default function HandoverNotes({ day, draftScope, user }) {
  const key = day || todayIso();
  const [text, setText] = useState(() => readHandover(draftScope, key));
  const [saved, setSaved] = useState(false);
  const [storageError, setStorageError] = useState(false);

  useEffect(() => {
    const sync = () => setText(readHandover(draftScope, key));
    sync();
    setSaved(false);
    setStorageError(false);
    window.addEventListener('cs-handover-change', sync);
    return () => window.removeEventListener('cs-handover-change', sync);
  }, [draftScope, key]);

  const save = (value) => {
    setText(value);
    const stored = writeHandover(draftScope, key, value);
    setSaved(stored);
    setStorageError(!stored);
  };

  return (
    <section className="tl-card p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <NotebookPen className="h-3.5 w-3.5 text-[#5A00D6]" />
          <p className="tl-text text-[12px] font-extrabold">Handover notes</p>
        </div>
        <span className="tl-muted text-[9.5px] font-bold">{storageError ? 'Unable to save' : saved ? 'Saved on this device' : 'Device-only draft'}</span>
      </div>
      <textarea
        value={text}
        onChange={(event) => save(event.target.value)}
        aria-label="Handover draft on this device"
        placeholder="Draft what the next team leader needs to know…"
        rows={5}
        className="tl-text mt-2 w-full resize-none rounded-xl border border-[#0A2B6D]/10 bg-white/70 p-2.5 text-[12px] leading-5 outline-none placeholder:text-[#4B6392]/70"
      />
      <p className="tl-muted mt-1 text-xs" role={storageError ? 'alert' : undefined}>
        {storageError ? 'The draft is still here but could not be saved on this device.' : 'This draft is available on this device only until you share it below.'}
      </p>
      <SharedHandover user={user} fixedDay={key} draft={text} onSent={sent => { if (readHandover(draftScope, key) === sent) save(''); }} />
    </section>
  );
}