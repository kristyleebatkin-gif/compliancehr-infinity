// The current sendAppEmail endpoint returns operation completion only.
// There is no authoritative provider receipt/status contract, including for legacy ok:true.
// Treat every response or exception as unverified; never infer non-delivery from a timeout.
export async function observeAppEmailRequest(invoke, successField = 'ok') {
  try {
    const response = await invoke();
    const data = response?.data;
    const returned = ['ok', 'success'].includes(successField) && data?.[successField] === true && !data.error && !response?.error && !(response?.status >= 400);
    return { kind: returned ? 'request-returned-unverified' : 'outcome-unknown', deliveryConfirmed: false, autoRetry: false };
  } catch {
    return { kind: 'outcome-unknown', deliveryConfirmed: false, autoRetry: false };
  }
}

export function requestAppEmail(client, payload) {
  return observeAppEmailRequest(() => client.functions.invoke('sendAppEmail', payload));
}

export function appEmailWarning(receipt, extra = '') {
  const explanation = receipt?.kind === 'request-returned-unverified'
    ? 'The email request returned, but provider delivery is not verified.'
    : 'The email request outcome is unknown; delivery may or may not have occurred.';
  return { title: 'Email delivery unconfirmed', description: [explanation, 'Reconcile before sending again.', extra].filter(Boolean).join(' '), variant: 'destructive' };
}

export function batchAppEmailWarning(receipts, extra = '') {
  const returned = receipts.filter(receipt => receipt.kind === 'request-returned-unverified').length;
  return {
    title: 'Email delivery unconfirmed',
    description: [returned + ' requests returned unverified; ' + (receipts.length - returned) + ' outcomes unknown. No delivery verified.', 'Reconcile before sending again.', extra].filter(Boolean).join(' '),
    variant: 'destructive',
  };
}

// Only the existing, user-selected addresses, deduplicated within this operation.
export function uniqueEmailRecipients(recipients) {
  const seen = new Set();
  return recipients.map(email => String(email || '').trim()).filter(email => {
    const key = email.toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Safety-event legacy counts are operation/record counts, not email receipts.
export function safetyDeliverySummary(result) {
  const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
  const notifications = count(result?.notified);
  const notificationFailures = count(result?.notification_failures);
  const returned = count(result?.emailed);
  const emailUnknown = Array.isArray(result?.email_failures) ? result.email_failures.length : null;
  const emailReview = returned === null || emailUnknown === null || returned > 0 || emailUnknown > 0 || result?.notificationRequested === true;
  const notificationReview = notifications === null || notificationFailures === null || notificationFailures > 0;
  const auditReview = result?.audit_confirmed !== true;
  const parts = [
    notifications === null ? 'In-app notification record count unknown.' : notifications + ' in-app notification records confirmed.',
    notificationReview ? 'Review unconfirmed in-app notifications.' : '',
    emailReview ? (returned === null || emailUnknown === null ? 'Email request evidence incomplete.' : returned + ' email calls returned unverified; ' + emailUnknown + ' outcomes unknown.') + ' No email delivery verified. Confirm through an approved channel before retrying.' : '',
    auditReview ? 'Audit receipt unconfirmed.' : 'Audit receipt confirmed.',
  ];
  return { warning: emailReview || notificationReview || auditReview, description: parts.filter(Boolean).join(' ') };
}
