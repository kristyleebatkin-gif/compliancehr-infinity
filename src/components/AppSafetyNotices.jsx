import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { registerDeletePrompt } from '@/lib/confirmDelete';
import { installSaveFailureNotice, onReadFailure } from '@/lib/appFeedback';

export default function AppSafetyNotices() {
  const { pathname } = useLocation();
  const [request, setRequest] = useState(null);
  const [incomplete, setIncomplete] = useState(false);

  useEffect(() => registerDeletePrompt((next) => setRequest((current) => { current?.resolve(false); return next; })), []);
  useEffect(() => installSaveFailureNotice(), []);
  useEffect(() => { setIncomplete(false); return onReadFailure(() => setIncomplete(true)); }, [pathname]);

  const answer = (value) => { request?.resolve(value); setRequest(null); };

  return <>
    {incomplete && (
      <div role="alert" className="fixed inset-x-3 bottom-20 z-[60] mx-auto flex max-w-xl flex-wrap items-center gap-3 rounded-2xl border-2 border-[#FF2E9A] bg-white px-4 py-3 text-sm text-[#0A2B6D] shadow-2xl md:bottom-6">
        <AlertTriangle className="h-5 w-5 shrink-0 text-[#FF2E9A]" aria-hidden="true" />
        <p className="min-w-0 flex-1"><strong>Some information did not load.</strong> Numbers on this screen may be incomplete.</p>
        <button type="button" className="min-h-11 rounded-xl bg-[#5A00D6] px-4 font-semibold text-white" onClick={() => window.location.reload()}>Reload</button>
        <button type="button" className="min-h-11 rounded-xl px-3 font-semibold underline" onClick={() => setIncomplete(false)}>Dismiss</button>
      </div>
    )}
    <AlertDialog open={Boolean(request)} onOpenChange={(open) => { if (!open) answer(false); }}>
      <AlertDialogContent className="max-w-md rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2"><Trash2 className="h-5 w-5 text-destructive" aria-hidden="true" />Delete {request?.what}?</AlertDialogTitle>
          <AlertDialogDescription>This cannot be undone. If it may be needed for an audit, keep it.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="min-h-11">Keep it</AlertDialogCancel>
          <AlertDialogAction className="min-h-11 bg-red-700 text-white hover:bg-red-800" onClick={() => answer(true)}>Delete</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>;
}
