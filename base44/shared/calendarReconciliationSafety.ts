// Staged, read-only reconciliation candidate; not imported by the existing live endpoint.
// A shared app connector is NOT tenant authorisation. A destination binding must be
// independently approved and obtained from trusted configuration before any provider read.
import { calendarDate } from './reviewCycleSafety.ts';
type Task = { id: string; tenant_id: string; due_date?: string | null; status?: string; archived?: boolean };
type Event = { id: string; etag?: string; summary?: string; description?: string; start?: { date?: string }; end?: { date?: string }; extendedProperties?: { private?: Record<string, string> }; attendees?: unknown[]; status?: string };
type Binding = { tenantId: string; calendarId: string; independentlyVerified: boolean; dedicatedToTenant: boolean };
const APP_TAG = 'compliancehr-tasks';
const VERSION = '2';
const idOk = (id: unknown): id is string => typeof id === 'string' && !!id && id.trim() === id;

export function assertCalendarBinding(tenant: string, binding: Binding) {
  if (!idOk(tenant) || binding?.tenantId !== tenant || !idOk(binding.calendarId) ||
      binding.calendarId.toLowerCase() === 'primary' || binding.independentlyVerified !== true || binding.dedicatedToTenant !== true) {
    throw new Error('No independently verified tenant calendar binding.');
  }
}

// Require the complete provider and database result sets. No ambiguous legacy array
// response, partial list, repeated cursor/ID or foreign task can become an empty success.
export async function readCalendarTaskPages(tenant: string, filter: (q: Record<string, string>, options: Record<string, unknown>) => Promise<unknown>) {
  if (!idOk(tenant)) throw new Error('Tenant required.');
  const tasks: Task[] = [], ids = new Set<string>(), cursors = new Set<string>();
  let cursor: string | undefined;
  for (let i = 0; i < 40; i++) {
    const page = await filter({ tenant_id: tenant }, { sort: 'id', limit: 100, ...(cursor ? { cursor } : {}) }) as { items?: Task[]; next_cursor?: unknown; has_more?: unknown };
    if (!Array.isArray(page?.items) || typeof page.has_more !== 'boolean') throw new Error('Task page unavailable.');
    for (const row of page.items) {
      if (!idOk(row?.id) || row.tenant_id !== tenant || ids.has(row.id)) throw new Error('Duplicate, malformed or foreign task.');
      ids.add(row.id); tasks.push(row);
    }
    const next = page.next_cursor;
    if (next === undefined || next === null || next === '') {
      if (page.has_more === true) throw new Error('Incomplete task page.');
      return tasks;
    }
    if (!idOk(next) || page.has_more === false || cursors.has(next) || !page.items.length) throw new Error('Invalid task continuation.');
    cursors.add(next); cursor = next;
  }
  throw new Error('Task read limit exceeded.');
}

export async function readCalendarEventPages(tenant: string, binding: Binding, fetchPage: (calendarId: string, pageToken?: string) => Promise<unknown>) {
  assertCalendarBinding(tenant, binding);
  const events: Event[] = [], ids = new Set<string>(), tokens = new Set<string>();
  let token: string | undefined;
  for (let i = 0; i < 40; i++) {
    const page = await fetchPage(binding.calendarId, token) as { items?: Event[]; nextPageToken?: unknown };
    if (!Array.isArray(page?.items)) throw new Error('Calendar page unavailable.');
    for (const event of page.items) {
      if (!idOk(event?.id) || ids.has(event.id)) throw new Error('Duplicate or malformed calendar event.');
      ids.add(event.id); events.push(event);
    }
    const next = page.nextPageToken;
    if (next === undefined || next === null || next === '') return events;
    if (!idOk(next) || tokens.has(next)) throw new Error('Invalid calendar continuation.');
    tokens.add(next); token = next;
  }
  throw new Error('Calendar read limit exceeded.');
}

function nextDay(date: string) {
  const result = new Date(Date.parse(date + 'T00:00:00Z') + 86_400_000).toISOString().slice(0, 10);
  return calendarDate(result);
}
const terminal = new Set(['Finalised', 'Completed', 'Cancelled']);
const active = new Set(['Pending', 'Pending Approval', 'In Progress', 'Open', 'Overdue']);
type EventBody = { summary: string; description: string; start: { date: string }; end: { date: string }; extendedProperties: { private: Record<string, string> } };
type Operation = { action: 'create' | 'update' | 'unchanged' | 'manual_review'; taskId?: string; eventId?: string; etag?: string; reason?: string; body?: EventBody };

// Read-only plan: no DELETE operation, no external API call, no task title or staff/
// participant content in the proposed provider payload. Even stale records need review.
export function planCalendarReconciliation(tenant: string, binding: Binding, tasks: Task[], events: Event[], readsComplete: boolean) {
  assertCalendarBinding(tenant, binding);
  if (readsComplete !== true || !Array.isArray(tasks) || !Array.isArray(events)) throw new Error('Source reads not complete.');
  const taskIds = new Set<string>(), eventIds = new Set<string>();
  let unlinkedLegacy = false;
  const owned = new Map<string, Event[]>(), legacy = new Set<string>();
  const operations: Operation[] = [];
  for (const task of tasks) {
    if (!idOk(task?.id) || task.tenant_id !== tenant || taskIds.has(task.id)) throw new Error('Duplicate, malformed or foreign task.');
    taskIds.add(task.id);
  }
  for (const event of events) {
    if (!idOk(event?.id) || eventIds.has(event.id)) throw new Error('Duplicate or malformed calendar event.');
    eventIds.add(event.id);
    const tags = event.extendedProperties?.private;
    if (tags?.app !== APP_TAG) continue;
    if (idOk(tags.tenant_id) && tags.tenant_id !== tenant) throw new Error('Foreign ownership in dedicated calendar; reconcile binding.');
    if (tags.tenant_id !== tenant || tags.version !== VERSION || !idOk(tags.task_id)) {
      // Legacy/foreign ownership is never adopted. An overlapping ID blocks re-creation.
      if (idOk(tags.task_id)) legacy.add(tags.task_id);
      else unlinkedLegacy = true;
      operations.push({ action: 'manual_review', reason: 'Legacy or foreign ownership metadata.' });
      continue;
    }
    const group = owned.get(tags.task_id) || [];
    group.push(event); owned.set(tags.task_id, group);
  }
  for (const task of tasks) {
    const matches = owned.get(task.id) || [];
    const date = calendarDate(task.due_date);
    if (unlinkedLegacy || matches.length > 1 || legacy.has(task.id)) {
      operations.push({ action: 'manual_review', taskId: task.id, reason: 'Ambiguous event ownership.' }); continue;
    }
    const match = matches[0];
    const isActive = active.has(task.status || '') && task.archived !== true;
    if ((task.archived !== undefined && typeof task.archived !== 'boolean') || !isActive || !date || !nextDay(date)) {
      if (match || (!terminal.has(task.status || '') && task.archived !== true)) operations.push({ action: 'manual_review', taskId: task.id, reason: 'Not an active dated task; no automatic deletion.' });
      continue;
    }
    const desired: EventBody = { summary: 'ComplianceHR task deadline', description: 'Sign in to ComplianceHR to review your authorised tasks.',
      start: { date }, end: { date: nextDay(date)! },
      extendedProperties: { private: { app: APP_TAG, version: VERSION, tenant_id: tenant, task_id: task.id } } };
    if (!match) { operations.push({ action: 'create', taskId: task.id, body: desired }); continue; }
    // Existing attendees, missing revision, cancelled event or non-all-day event require human reconciliation.
    if (!idOk(match.etag) || match.status === 'cancelled' || (match.attendees !== undefined &&
        (!Array.isArray(match.attendees) || match.attendees.length > 0)) || !calendarDate(match.start?.date) || !calendarDate(match.end?.date)) {
      operations.push({ action: 'manual_review', taskId: task.id, reason: 'Provider event not safe to modify.' }); continue;
    }
    const unchanged = match.summary === desired.summary && match.description === desired.description &&
      match.start?.date === desired.start.date && match.end?.date === desired.end.date;
    operations.push(unchanged ? { action: 'unchanged', taskId: task.id } :
      { action: 'update', taskId: task.id, eventId: match.id, etag: match.etag, body: desired });
  }
  for (const taskId of owned.keys()) if (!taskIds.has(taskId)) operations.push({ action: 'manual_review', reason: 'Owned event absent from complete task read; retain for review.' });
  return { mode: 'dry_run' as const, operations, writesPerformed: 0 };
}

// The candidate orchestration has no mutation dependency at all. It obtains completeness
// from both bounded readers, not an unchecked flag in a browser request. The caller still
// must authorize the user and retrieve the destination binding from trusted configuration.
export async function previewCalendarReconciliation(input: {
  tenant: string; binding: Binding;
  filterTasks: Parameters<typeof readCalendarTaskPages>[1];
  fetchCalendarPage: Parameters<typeof readCalendarEventPages>[2];
}) {
  assertCalendarBinding(input.tenant, input.binding);
  const tasks = await readCalendarTaskPages(input.tenant, input.filterTasks);
  const events = await readCalendarEventPages(input.tenant, input.binding, input.fetchCalendarPage);
  return planCalendarReconciliation(input.tenant, input.binding, tasks, events, true);
}
