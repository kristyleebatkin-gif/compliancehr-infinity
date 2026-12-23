import React from 'react';
import { AlertTriangle } from 'lucide-react';

/** Shown on every executive screen whose scores are built in, not calculated from the business's own records. */
export default function ExampleFiguresNotice() {
  return (
    <div role="note" className="flex items-start gap-3 border-b-4 border-[#934500] bg-[#FFE08A] px-4 py-3" style={{ color: '#3B1D00' }}>
      <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
      <p className="text-sm font-bold" style={{ color: '#3B1D00' }}>Example figures only. These scores are not from your records and must not be used for an audit, a board pack or a decision.</p>
    </div>
  );
}
