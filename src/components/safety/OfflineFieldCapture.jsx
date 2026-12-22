import React, { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Wifi, WifiOff, ShieldAlert, ClipboardCheck } from 'lucide-react';
import { useOfflineCapture, onlineCaptureScope } from '@/lib/offlineCapture';
import { useRole } from '@/lib/useRole';
import TakeFiveRegister from '@/components/safety/TakeFiveRegister';
import SafetyChecksLog from '@/components/emergency/SafetyChecksLog';

// Reuse the validated, permission-gated online register forms rather than a
// second quick-capture write path with weaker safety controls.
export default function OfflineFieldCapture() {
  const { online } = useOfflineCapture();
  const { user, can } = useRole();
  const [section, setSection] = useState('');
  const scope = onlineCaptureScope(user);
  const canTakeFive = Boolean(scope && can('risks'));
  const canChecks = Boolean(scope && can('emergency-response'));
  const allowed = canTakeFive || canChecks;

  return (
    <div className="space-y-4">
      <Card className="border-warning/50"><CardContent className="p-4">
        <div className="flex gap-3 items-start">
          {online ? <Wifi className="h-5 w-5 shrink-0 text-brand" /> : <WifiOff className="h-5 w-5 shrink-0 text-warning" />}
          <div className="space-y-2">
            <p className="font-semibold">{online ? 'Online field capture' : 'Offline capture is currently unavailable'}</p>
            <p className="text-sm text-muted-foreground">Use the validated register forms when connected. No entry is saved until the register confirms it. If connectivity is lost, unsaved entries may need to be re-entered.</p>
            <p className="text-sm text-muted-foreground">Older offline entries, if any, are not displayed, deleted or automatically transferred. Contact your authorised administrator for secure recovery; do not clear the device's browser data before recovery is arranged.</p>
            <p className="text-sm font-medium text-foreground">If a safety concern needs immediate action, follow your organisation's emergency and escalation procedure. Do not wait for a connection or a saved form.</p>
          </div>
        </div>
      </CardContent></Card>
      {!allowed && <p role="alert" className="text-sm text-muted-foreground">An active approved account with access to the relevant business register is required.</p>}
      {allowed && <div className="flex flex-wrap gap-2">
        {canTakeFive && <Button variant={section === 'takefive' ? 'default' : 'outline'} onClick={() => setSection('takefive')} disabled={!online}><ShieldAlert className="mr-2 h-4 w-4" />Take Five assessment</Button>}
        {canChecks && <Button variant={section === 'checks' ? 'default' : 'outline'} onClick={() => setSection('checks')} disabled={!online}><ClipboardCheck className="mr-2 h-4 w-4" />Safety checks</Button>}
      </div>}
      {online && canTakeFive && section === 'takefive' && <TakeFiveRegister key={scope} embedded />}
      {online && canChecks && section === 'checks' && <SafetyChecksLog key={scope} />}
    </div>
  );
}
