import { actorScope, sameActor, validatePage } from './workflowUiReceipts.js';

const unavailable = () => { throw new Error('Support request ownership could not be confirmed.'); };
const validEmail = value => typeof value === 'string' && value.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
// This is a presentation guard, not a substitute for native row authorization.
// Legacy service-created rows without verifiable requester lineage are withheld.
export async function readMySupportTickets(client, scope, currentScope, expectedRequesterEmail) {
  const verify = async expectedEmail => {
    if (!sameActor(scope, currentScope())) unavailable();
    const me = await client.auth.me();
    if (!sameActor(scope, actorScope(me)) || !sameActor(scope, currentScope()) ||
        !validEmail(me.email) || (expectedEmail !== undefined && me.email !== expectedEmail)) unavailable();
    return me.email;
  };
  const email = await verify(expectedRequesterEmail);
  const page = validatePage(await client.entities.HelpDeskTicket.filter(
    { tenant_id: scope.tenantId, requested_email: email },
    { sort: '-created_date', limit: 30 },
  ));
  if (page.items.length > 30 || page.items.some(row =>
    row.tenant_id !== scope.tenantId || row.created_by_id !== scope.id || row.requested_email !== email)) unavailable();
  await verify(email);
  return { items: page.items, hasMore: page.has_more };
}
