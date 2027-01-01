import { actorScope, requireSameActor, sameActor, UNCONFIRMED_WRITE } from './workflowUiReceipts.js';
import { confirmScopedCreate, readScopedRecord, emailSubmissionOutcome } from './shiftNoteReviewActions.js';

// Existing email endpoint reports fulfilled calls, not authoritative provider receipts.
// Reject invalid/over-limit lists rather than silently filtering/truncating at dispatch.
export function checkedEmailRecipients(input) {
  if (!Array.isArray(input) || !input.length) throw new Error('Select at least one email recipient.');
  const emails = new Map();
  for (const value of input) {
    if (typeof value !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) throw new Error('Review all recipient addresses.');
    const email = value.trim();
    if (!emails.has(email.toLowerCase())) emails.set(email.toLowerCase(), email);
  }
  if (emails.size > 25) throw new Error('Choose no more than 25 unique email recipients per request.');
  return [...emails.values()];
}

export const ATTACHMENT_TRANSMISSION_PAUSED = 'Email attachments are paused pending verified file authorization. Remove attachments to send text only; selected files have not been uploaded.';
const textEmailKeys = new Set(['recipients','subject','body','attention','greeting','date','attachments']);
export function requireTextOnlyEmail(email) {
  if (!email || typeof email !== 'object' || Array.isArray(email) ||
      Object.keys(email).some(key => !textEmailKeys.has(key)) ||
      (Object.hasOwn(email,'attachments') && (!Array.isArray(email.attachments) || email.attachments.length !== 0))) {
    throw new Error(ATTACHMENT_TRANSMISSION_PAUSED);
  }
  if (['attention','greeting','date'].some(key=>email[key]!==undefined&&typeof email[key]!=='string')) throw new Error('Review email fields.');
  const { attachments: _attachments, ...textOnly } = email;
  return textOnly;
}
export function communicationSubmissionGate() {
  let pending = false, held = false;
  return {
    begin() { if (pending || held) return false; pending = true; return true; },
    settle(hold) { held ||= hold; pending = false; },
  };
}

export async function submitLegacyCommunication({ client, scope, verifyScope, prepare, register }) {
  let attempted = false, record;
  const preflight = { kind: 'not-recorded', hold: false, recorded: false };
  try {
    await verifyScope();
    const me = await client.auth.me();
    if (!sameActor(scope, actorScope(me))) return preflight;
    const prepared = await prepare({ scope, verifyScope });
    const { values, email } = prepared;
    if (!values || typeof values.subject !== 'string' || !values.subject.trim() || typeof values.body !== 'string' || !values.body.trim()) {
      return { ...preflight, description: 'Subject and message are required.' };
    }
    let payload;
    if (email) {
      try {
        const textOnly = requireTextOnlyEmail(email);
        const recipients = checkedEmailRecipients(textOnly.recipients);
        if (typeof email.subject !== 'string' || !email.subject.trim() || email.subject.trim().length > 200 ||
          typeof email.body !== 'string' || !email.body.trim() || email.body.trim().length > 10000 ||
          String(email.attention || '').trim().length > 200 || String(email.greeting || '').trim().length > 150) throw new Error('Email subject or message exceeds the validated limits.');
        // The primary record binds the exact intended recipients. No inference
        // from the legacy email_sent flag, which is not a provider receipt.
        payload = { ...textOnly, recipients };
      } catch (error) { return { ...preflight, description: error.message }; }
    }
    const intended = { ...values, sender_name: me.full_name || '', sender_email: me.email || '',
      send_copy_emails: payload?.recipients || [], email_sent: false };
    await verifyScope();
    attempted = true;
    record = await confirmScopedCreate({ dao: client.entities.CommunicationEntry, values: intended, scope, verifyScope });
    // Verify separate source-link evidence; it is not recipient delivery.
    let linked;
    try { linked = await register(record, { scope, verifyScope }); } catch { linked = null; }
    const recorded = { recorded: true, recordId: record.id, registerConfirmed: linked?.confirmed === true };
    if (!payload) return { ...recorded, kind: 'recorded', hold: false };
    if (linked?.confirmed !== true || linked?.created !== true) return { ...recorded, kind: 'email-withheld', hold: true };
    // Re-read the exact persisted content and current scope before the only
    // dispatch attempt. This is a client mitigation, NOT a transactional outbox.
    try {
      await readScopedRecord(client.entities.CommunicationEntry, record.id, scope, verifyScope, intended);
      await verifyScope();
    } catch { return { ...recorded, kind: 'email-withheld', hold: true }; }
    try {
      const response = await client.functions.invoke('sendProfessionalEmail', { ...payload, tenant_id: scope.tenantId });
      await verifyScope();
      if (emailSubmissionOutcome(response, payload.recipients) === 'all_reported') {
        return { ...recorded, kind: 'email-returned-unverified', hold: false };
      }
    } catch { /* May have had an external effect. Do not retry. */ }
    return { ...recorded, kind: 'email-unknown', hold: true };
  } catch {
    if (record) return { kind: 'email-withheld', hold: true, recorded: true, recordId: record.id, registerConfirmed: false };
    return attempted ? { kind: 'primary-unknown', hold: true, recorded: false, description: UNCONFIRMED_WRITE } : preflight;
  }
}

export function communicationSubmissionMessage(result) {
  if (result.kind === 'not-recorded') return result.description || 'The active workspace or input could not be verified. No communication record or email request was attempted. Review the draft.';
  if (result.kind === 'primary-unknown') return UNCONFIRMED_WRITE;
  const source = 'Communication record independently read back.' + (result.registerConfirmed ? ' Register link confirmed.' : ' Register link unconfirmed.');
  if (result.kind === 'email-withheld') return source + ' Email request withheld; review the saved record before any new attempt.';
  if (result.kind === 'email-unknown') return source + ' Email request outcome unknown or partial. Delivery is not verified; reconcile before sending again.';
  if (result.kind === 'email-returned-unverified') return source + ' Email function reported all requests returned, not provider delivery. Reconcile before sending again.';
  return source + ' Recipient delivery is not verified.';
}

export function verifyCommunicationActor(client, scope, currentScope) {
  if (!sameActor(scope, currentScope())) throw new Error(UNCONFIRMED_WRITE);
  return requireSameActor(client, scope).then(() => {
    if (!sameActor(scope, currentScope())) throw new Error(UNCONFIRMED_WRITE);
  });
}
