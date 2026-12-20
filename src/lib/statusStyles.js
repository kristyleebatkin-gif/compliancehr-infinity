// Centralised status → tone mapping for consistent badge/dot styling across registers.
// Tones use the app's semantic palette tokens (safe / warning / danger / teal / brand / muted).
// Usage: import { statusTone } from '@/lib/statusStyles'; className={statusTone('Resolved')}

// Use the same semantic family for labels and dots. The filled badge has
// an independent readable surface in both themes, including legacy white cards.
const SAFE = 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-200 dark:border-emerald-700';
const WARNING = 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950 dark:text-amber-200 dark:border-amber-700';
const DANGER = 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-200 dark:border-red-700';
const TEAL = 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950 dark:text-sky-200 dark:border-sky-700';
const BRAND = 'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950 dark:text-violet-200 dark:border-violet-700';
const ORANGE = 'bg-orange-50 text-orange-900 border-orange-200 dark:bg-orange-950 dark:text-orange-200 dark:border-orange-700';
const MUTED = 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600';

// Module-specific statuses (ComplianceHR Portal registers)
const EXTENDED_TONES = {
  'On Hold': WARNING, 'In Maintenance': BRAND, 'Retired': MUTED, 'Complete': SAFE,
  'Follow-up Required': WARNING, 'Review Required': WARNING, 'Partial': WARNING,
  'Issues Found': DANGER, 'Achieved': SAFE, 'Approved': SAFE, 'Declined': DANGER,
  'In Assessment': TEAL, 'Paid': SAFE, 'Planned': BRAND, 'Ongoing': TEAL,
  'Onboarding': TEAL, 'Emergency': DANGER, 'Medical': TEAL, 'New': BRAND,
  'Mitigated': SAFE, 'Monitored': TEAL, 'Excellent': SAFE, 'Good': SAFE,
  'Fair': WARNING, 'Poor': DANGER, 'Reconciled': SAFE, 'Unreconciled': WARNING,
  'In Use': SAFE, 'On Leave': WARNING,
};

// Explicit status map (most common compliance statuses across registers)
const STATUS_TONES = {
  // Positive / complete
  Completed: SAFE, Current: SAFE, Active: SAFE, Verified: SAFE, Received: SAFE,
  Closed: SAFE, Resolved: SAFE, OnTrack: SAFE, 'On Track': SAFE, Exceeded: SAFE,
  Implemented: SAFE, UpToDate: SAFE, 'Up to Date': SAFE, Signed: SAFE, Confirmed: SAFE, Acknowledged: TEAL,
  // In progress
  InProgress: BRAND, 'In Progress': BRAND, Draft: BRAND, Scheduled: BRAND, Sent: BRAND,
  Identified: BRAND, Investigating: BRAND, Implementing: BRAND, Reviewing: TEAL,
  Submitted: TEAL, 'Under Review': WARNING,
  // Attention / waiting
  Open: WARNING, Reported: WARNING, Pending: WARNING, ActionRequired: WARNING,
  'Action Required': WARNING, AtRisk: WARNING, 'At Risk': WARNING, NotStarted: WARNING,
  'Not Started': WARNING, ExpiringSoon: ORANGE, 'Expiring Soon': ORANGE,
  UnderInvestigation: WARNING, 'Under Investigation': WARNING, 'Pending Confirmation': WARNING, 'Pending Approval': WARNING, 'Pending Verification': WARNING, Unassigned: WARNING,
  Due: ORANGE, Upcoming: ORANGE,
  // Negative / overdue
  Expired: DANGER, Overdue: DANGER, OffTrack: DANGER, 'Off Track': DANGER,
  Suspended: DANGER, Inactive: DANGER, Cancelled: DANGER, Missing: DANGER, Missed: DANGER, Revoked: DANGER, Rejected: DANGER,
  Damaged: DANGER, Disposed: MUTED, Archived: MUTED,
};

const TONES = { ...EXTENDED_TONES, ...STATUS_TONES };

// Severity / rating tones (risk, incident, priority)
export const ratingTone = {
  Low: SAFE,
  Medium: WARNING,
  High: ORANGE,
  Critical: DANGER,
  Urgent: DANGER,
};

export function statusTone(status) {
  if (!status) return MUTED;
  return Object.hasOwn(TONES, status) ? TONES[status] : MUTED;
}

// Derive dots from the exact same family instead of maintaining a second map.
const DOTS = new Map([
  [SAFE, 'bg-emerald-600 dark:bg-emerald-400'],
  [WARNING, 'bg-amber-600 dark:bg-amber-400'],
  [DANGER, 'bg-red-600 dark:bg-red-400'],
  [TEAL, 'bg-sky-600 dark:bg-sky-400'],
  [BRAND, 'bg-violet-600 dark:bg-violet-400'],
  [ORANGE, 'bg-orange-600 dark:bg-orange-400'],
  [MUTED, 'bg-slate-500 dark:bg-slate-400'],
]);

export function statusDot(status) {
  return DOTS.get(statusTone(status)) || DOTS.get(MUTED);
}

export default TONES;
