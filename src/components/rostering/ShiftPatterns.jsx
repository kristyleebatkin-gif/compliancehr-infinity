import React, { useState, useEffect, useCallback, useRef } from 'react';
import { base44, getClientTenantContext } from '@/api/base44Client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Save, Loader2, Plus, CalendarPlus } from 'lucide-react';
import { format, addDays, startOfWeek, endOfWeek } from 'date-fns';
import { rosterPatternObservation } from '@/lib/rosterPatternObservation';
import { fetchAllRecords } from '@/lib/csvExport';
import { useRole } from '@/lib/useRole';
import { approvedClientScope, sameClientScope } from '@/lib/clientScopedEntities';
import { SHARED_MASTER_TENANT_ID } from '@/lib/tenantClassification';

const FULL_WEEK_ROLES = ['admin', 'Provider Administrator', 'Rostering Coordinator', 'Administration', 'Team Leader'];
const TEMPLATE_WRITE_ROLES = FULL_WEEK_ROLES.filter(role => role !== 'Team Leader');
export default function ShiftPatterns() {
  const { user, can } = useRole();
  const scope = approvedClientScope(getClientTenantContext(), user);
  if (!scope || scope.tenant === SHARED_MASTER_TENANT_ID || !can('rostering') || !FULL_WEEK_ROLES.includes(user?.role)) {
    return <p role="alert" className="text-sm">Authorised roster-register access is required to view shift patterns.</p>;
  }
  return <ScopedShiftPatterns key={scope.key} scope={scope} canWrite={TEMPLATE_WRITE_ROLES.includes(user.role)} />;
}

function ScopedShiftPatterns({scope, canWrite}) {
  const [weekStart, setWeekStart] = useState(startOfWeek(new Date(), { weekStartsOn: 1 }));
  const [observation, setObservation] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);

  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [saveDesc, setSaveDesc] = useState('');
  const [saving, setSaving] = useState(false);
  const [writeHeld, setWriteHeld] = useState(false);
  const writeLock = useRef(false);

  const [loadError, setLoadError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [loadedWeek, setLoadedWeek] = useState('');
  const request = useRef(0);
  const alive = useRef(true);
  const current = useCallback(() => alive.current && sameClientScope(scope, getClientTenantContext()), [scope.key]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; request.current++; }; }, []);
  const checkActor = useCallback(async (roles) => {
    if (!current()) throw new Error('Account scope changed.');
    const actor = await base44.auth.me();
    if (!current() || approvedClientScope(getClientTenantContext(), actor)?.key !== scope.key || !roles.includes(actor.role)) throw new Error('Account scope changed.');
  }, [current, scope.key]);

  const weekEnd = endOfWeek(weekStart, { weekStartsOn: 1 });
  const fromStr = format(weekStart, 'yyyy-MM-dd');

  const load = useCallback(async (start) => {
    const generation = ++request.current;
    const from = format(start, 'yyyy-MM-dd');
    const to = format(endOfWeek(start, { weekStartsOn: 1 }), 'yyyy-MM-dd');
    const valid = () => current() && generation === request.current;
    if (!valid()) return;
    setLoading(true);
    setLoadedWeek('');
    setObservation(null);
    setTemplates([]);
    setLoadError('');
    try {
      await checkActor(FULL_WEEK_ROLES);
      const [shifts, patterns] = await Promise.all([
        fetchAllRecords(base44.entities.Shift, { date: { $gte: from, $lte: to } }, 'date', 200, ['id', 'tenant_id', 'date', 'status', 'start_time', 'end_time', 'break_minutes']),
        fetchAllRecords(base44.entities.ShiftPatternTemplate, {}, '-created_date', 100, ['id','tenant_id','name','description','shift_count']),
      ]);
      if (!valid()) return;
      await checkActor(FULL_WEEK_ROLES);
      if (!valid()) return;
      if (patterns.some(t => ![scope.tenant, SHARED_MASTER_TENANT_ID].includes(t.tenant_id) || typeof t.name !== 'string' ||
        (t.description != null && typeof t.description !== 'string') || !Number.isSafeInteger(t.shift_count) || t.shift_count < 0)) throw new Error('Roster scope could not be confirmed.');
      setObservation(rosterPatternObservation(shifts, from, scope.tenant));
      setTemplates(patterns);
      setLoadedWeek(from);
    } catch {
      if (valid()) setLoadError('The complete roster week and pattern list could not be confirmed. No totals or save actions are available. Retry.');
    } finally {
      if (valid()) setLoading(false);
    }
  }, [current, checkActor, scope.tenant]);
  useEffect(() => { load(weekStart); return () => { request.current++; }; }, [weekStart, load]);
  const ready = !loading && !loadError && loadedWeek === fromStr && current() && observation !== null;

  const saveWeek = async () => {
    if (!canWrite || !ready || !saveName.trim() || writeHeld || writeLock.current) return;
    writeLock.current = true;
    setSaving(true);
    setActionNotice('');
    const generation = request.current;
    try {
      await checkActor(TEMPLATE_WRITE_ROLES);
      if (generation !== request.current || !current()) return;
      const entries = observation.entries;
      if (!entries.length) return;
      const payload = {
        tenant_id: scope.tenant,
        name: saveName.trim(),
        description: saveDesc || undefined,
        shift_count: entries.length,
        pattern_json: JSON.stringify(entries),
      };
      const receipt = await base44.entities.ShiftPatternTemplate.create(payload);
      if (!current()) return;
      if (generation !== request.current) throw new Error('Roster view refreshed during template creation.');
      const actual = await base44.entities.ShiftPatternTemplate.get(receipt.id);
      if (!current()) return;
      if (generation !== request.current) throw new Error('Roster view refreshed during template verification.');
      if (actual.id !== receipt.id || actual.tenant_id !== scope.tenant || actual.name !== payload.name ||
        (actual.description ?? '') !== (payload.description ?? '') || actual.shift_count !== payload.shift_count ||
        actual.pattern_json !== payload.pattern_json) throw new Error('Template readback differs.');
      setSaveOpen(false);
      setSaveName('');
      setSaveDesc('');
      setActionNotice('Local timing template saved and matched in a separate readback. No shifts were created.');
      await load(weekStart);
    } catch {
      if (current()) {
        setWriteHeld(true);
        setSaveOpen(false);
        setActionNotice('Template creation could not be confirmed. Further saves are withheld in this view. Refresh the list and reconcile the record before reopening the workspace and retrying.');
      }
    } finally {
      writeLock.current = false;
      if (current()) setSaving(false);
    }
  };

  if (!current()) return <p role="alert" className="text-sm">Account scope changed. Reopen this view.</p>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" disabled={saving} onClick={() => { setSaveOpen(false); if (!writeHeld) setActionNotice(''); setWeekStart(addDays(weekStart, -7)); }}>‹</Button>
        <span className="text-sm font-semibold">{format(weekStart, 'd MMM')} – {format(weekEnd, 'd MMM yyyy')}</span>
        <Button variant="outline" size="icon" disabled={saving} onClick={() => { setSaveOpen(false); if (!writeHeld) setActionNotice(''); setWeekStart(addDays(weekStart, 7)); }}>›</Button>
        <div className="flex-1" />
        <Button size="sm" variant="outline" disabled>
          <CalendarPlus className="h-4 w-4" /> Import patterns from intake
        </Button>
        <Button size="sm" variant="outline" onClick={() => load(weekStart)} disabled={loading || saving}>Refresh patterns</Button>
        {canWrite && <Button size="sm" onClick={() => setSaveOpen(true)} disabled={!ready || saving || writeHeld || !observation?.entries.length}>
          <Save className="h-4 w-4" /> Save week timing template
        </Button>}
      </div>

      <p className="text-xs text-muted-foreground">Bulk intake import and applying patterns to a roster are withheld until stable participant and shift identities, duplicate prevention and write receipts are verified. Shared masters are read-only. Pattern deletion is also withheld until deletion receipts are verified.</p>
      <Card>
        <CardContent className="p-4">
          <p className="mb-3 text-sm text-muted-foreground">
            {ready ? `${observation.entries.length} non-cancelled recorded shifts this week (${observation.hours.toFixed(1)} planned hours before breaks) — shown week is the source for saving.` : loading || !loadError ? 'Loading…' : 'Roster week unavailable.'}
          </p>
          {loadError ? <div role="alert" className="text-sm text-destructive">{loadError} <Button size="sm" variant="outline" onClick={() => load(weekStart)}>Retry</Button></div> : !ready ? null : templates.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No saved patterns in the observed register. Save a timing-only template from a recorded week.</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {templates.map((tpl) => (
                <div key={tpl.id} className="flex items-start justify-between gap-2 rounded-lg border border-border/60 p-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{tpl.name}</p>
                    {tpl.description && <p className="text-xs text-muted-foreground">{tpl.description}</p>}
                    <Badge className="mt-1 bg-brand/10 text-brand border-transparent">{tpl.shift_count} shifts</Badge>
                  </div>
                  <Badge variant="outline">{tpl.tenant_id === SHARED_MASTER_TENANT_ID ? 'Shared master · read-only' : 'Local template'}</Badge>
                </div>
              ))}
            </div>
          )}
          {actionNotice && <p role="status" className="mt-3 rounded-lg bg-muted p-2 text-xs font-medium">{actionNotice}</p>}
        </CardContent>
      </Card>

      <Dialog open={saveOpen && ready} onOpenChange={setSaveOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Save week as pattern template</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Input aria-label="Template name (e.g. Standard Mon–Fri roster)" placeholder="Template name (e.g. Standard Mon–Fri roster)" value={saveName} onChange={(e) => setSaveName(e.target.value)} />
            <Input aria-label="Description (optional)" placeholder="Description (optional)" value={saveDesc} onChange={(e) => setSaveDesc(e.target.value)} />
            <p className="text-xs text-muted-foreground">
              {observation?.entries.length ?? 0} non-cancelled shift time slots will be saved as a reusable local template. Only relative day, start/end time and recorded break are copied. Use a general template name and description; do not include people’s names, notes or identifying details. No shifts or staff assignments will be created.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSaveOpen(false)}>Cancel</Button>
            <Button onClick={saveWeek} disabled={!canWrite || !ready || saving || writeHeld || !saveName.trim()}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Save template
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}