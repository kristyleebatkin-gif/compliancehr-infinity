// Staged, pure policy and evidence calculations. No scheduler, entity write or sender.
// Owner-requested operational intervals, not regulatory or payroll determinations.
import { BUSINESS_TIME_ZONE } from './businessTime.ts';

export const REVIEW_CYCLE_MONTHS = Object.freeze({
  employee_file: 12,
  participant_file: 3,
  whs_site: 6,
  business_quarterly: 3,
});
type Family = keyof typeof REVIEW_CYCLE_MONTHS;
const DAY_MS = 86_400_000;

export function calendarDate(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.slice(0, 4) < '1000') return null;
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
}

export function localReviewDate(instant: Date, timeZone = BUSINESS_TIME_ZONE): string | null {
  if (!(instant instanceof Date) || !Number.isFinite(instant.getTime())) return null;
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(instant);
    return calendarDate(['year', 'month', 'day'].map((key) => parts.find(p => p.type === key)?.value).join('-'));
  } catch { return null; }
}

export function addReviewMonths(anchor: unknown, months: number): string | null {
  const from = calendarDate(anchor);
  if (!from || !Number.isInteger(months) || months < 1 || months > 120) return null;
  const [year, month, day] = from.split('-').map(Number);
  const first = new Date(Date.UTC(year, month - 1 + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(day, last));
  return calendarDate(first.toISOString().slice(0, 10));
}

export type ReviewCycleResult =
  | { state: 'unknown'; reason: string }
  | { state: 'current' | 'due_soon' | 'due_today' | 'overdue'; anchor: string; due: string; daysUntil: number };

export function assessReviewCycle(input: {
  family: Family; completedDate: unknown; today: unknown;
  completionVerified: boolean; warningDays: number;
}): ReviewCycleResult {
  const months = Object.hasOwn(REVIEW_CYCLE_MONTHS, input.family) ? REVIEW_CYCLE_MONTHS[input.family] : null;
  const anchor = calendarDate(input.completedDate), today = calendarDate(input.today);
  if (!months || input.completionVerified !== true || !anchor || !today || anchor > today) {
    return { state: 'unknown', reason: 'Verified completion or applicable cycle unavailable.' };
  }
  if (!Number.isInteger(input.warningDays) || input.warningDays < 0 || input.warningDays > 366) {
    return { state: 'unknown', reason: 'Warning window not configured.' };
  }
  const due = addReviewMonths(anchor, months);
  if (!due) return { state: 'unknown', reason: 'Next date unavailable.' };
  const daysUntil = (Date.parse(due + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / DAY_MS;
  const state = daysUntil < 0 ? 'overdue' : daysUntil === 0 ? 'due_today' : daysUntil <= input.warningDays ? 'due_soon' : 'current';
  return { state, anchor, due, daysUntil };
}

type FollowUpTask = { id: string; tenant_id: string; linked_entity_type?: string; linked_entity_id?: string; task_type?: string; due_date?: string; assigned_email?: string; status?: string; archived?: boolean };
type ReviewRecord = { id: string; tenant_id: string; staff_id?: string; status?: string; review_date?: string; review_type?: string; next_review_date?: string | null };
type ReviewOwner = { id: string; tenant_id: string; email: string; approved: boolean; active: boolean; authorisedForReview: boolean };
const exactId = (id: unknown): id is string => typeof id === 'string' && !!id && id.trim() === id;

// Candidate follow-up uses an explicitly approved owner and review date. It does not
// infer completion from the review status alone, a name, today's date or a default reviewer.
// Callers must retrieve a complete exact-link task list and verify its origin and scope.
export function planEmployeeReviewFollowUp(input: {
  tenant: string; review: ReviewRecord; verifiedStaffId: string; verifiedCompletionDate: string;
  owner: ReviewOwner; authorisedCadenceMonths: number; linkedTasks: FollowUpTask[];
  linkedTasksComplete: boolean; today: string;
}) {
  const { tenant, review, owner, linkedTasks } = input;
  const block = (reason: string) => ({ action: 'blocked' as const, reason });
  if (!exactId(tenant) || !exactId(review?.id) || review.tenant_id !== tenant || review.status !== 'Completed' ||
      !exactId(input.verifiedStaffId) || review.staff_id !== input.verifiedStaffId ||
      !owner || owner.tenant_id !== tenant || !exactId(owner.id) || owner.approved !== true ||
      owner.active !== true || owner.authorisedForReview !== true ||
      typeof owner.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(owner.email)) return block('Verified review identity or authorised active owner unavailable.');
  const completed = calendarDate(input.verifiedCompletionDate);
  const today = calendarDate(input.today);
  // The schema has review_date, not a distinct completion timestamp. A reviewer must reconcile this date.
  if (!completed || !today || completed > today || completed !== review.review_date) return block('Completion date is not reconciled.');
  if (![3, 6, 12].includes(input.authorisedCadenceMonths)) return block('Cadence not explicitly authorised.');
  const next = addReviewMonths(completed, input.authorisedCadenceMonths);
  if (!next) return block('Next date unavailable.');
  if (review.next_review_date != null && review.next_review_date !== '' && review.next_review_date !== next) return block('Existing next date differs; reconcile without overwriting.');
  if (input.linkedTasksComplete !== true || !Array.isArray(linkedTasks)) return block('Linked-task read incomplete.');
  if (linkedTasks.some(t => !exactId(t?.id) || t.tenant_id !== tenant || t.linked_entity_type !== 'PerformanceReview' || t.linked_entity_id !== review.id || t.task_type !== 'Review Reminder')) return block('Unexpected or foreign link.');
  if (linkedTasks.length > 1) return block('Duplicate linked tasks; reconcile before retry.');
  if (linkedTasks.length === 1) {
    const t = linkedTasks[0];
    if (t.archived === true || !['Open', 'Pending', 'Pending Approval', 'In Progress', 'Overdue'].includes(t.status || '') ||
        t.due_date !== next || t.assigned_email !== owner.email) return block('Existing linked task differs; reconcile before retry.');
    return { action: 'reuse_linked_task' as const, taskId: t.id, nextReviewDate: next, dateAlreadyRecorded: review.next_review_date === next };
  }
  // A stored next review date without its linked task is a recoverable partial state, not success.
  return { action: 'prepare_task' as const, nextReviewDate: next, dateAlreadyRecorded: review.next_review_date === next,
    task: { tenant_id: tenant, linked_entity_type: 'PerformanceReview', linked_entity_id: review.id, task_type: 'Review Reminder',
      title: 'Performance review follow-up', assigned_email: owner.email, due_date: next, status: 'Open', priority: 'Medium' } };
}

// No sent/delivered flags are inferred from an attempted notification, queued or accepted send.
// The evidence adapter must independently validate provenance and receipt before calling this function.
export function reviewDeliveryState(input: {
  tenantId: string; channel: 'in_app' | 'email'; recipientIds: string[]; receiptReadComplete: boolean;
  receipts: { tenantId: string; channel: 'in_app' | 'email'; recipientId: string; correlationKey: string; receiptId: string; state: 'queued' | 'accepted' | 'delivered' | 'failed' | 'unknown'; independentlyVerified: boolean }[];
  correlationKey: string;
}) {
  const ids = input.recipientIds;
  if (!exactId(input.tenantId) || !['in_app', 'email'].includes(input.channel) || !exactId(input.correlationKey) || input.receiptReadComplete !== true || !Array.isArray(ids) || !Array.isArray(input.receipts) ||
      !ids.length || ids.some(id => !exactId(id)) || new Set(ids).size !== ids.length) return 'unverified';
  const seen = new Set<string>(), receiptIds = new Set<string>();
  for (const receipt of input.receipts) {
    if (!receipt || receipt.tenantId !== input.tenantId || receipt.channel !== input.channel || !ids.includes(receipt.recipientId) || receipt.correlationKey !== input.correlationKey ||
        !exactId(receipt.receiptId) || receiptIds.has(receipt.receiptId) || seen.has(receipt.recipientId) ||
        receipt.independentlyVerified !== true || receipt.state !== 'delivered') return 'unverified';
    seen.add(receipt.recipientId); receiptIds.add(receipt.receiptId);
  }
  return seen.size === ids.length ? 'confirmed_delivery' : 'unverified';
}
