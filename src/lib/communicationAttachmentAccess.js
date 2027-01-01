import { sameActor, requireSameActor, validId, validatePage } from './workflowUiReceipts.js';
import { secureDocumentUrl } from './safetyDocumentIntegrity.js';

const fail = () => { throw new Error('Attachment access could not be confirmed. Review the source record and your workspace.'); };
// Accept only bounded internal private-reference syntax used in existing app
// fixtures. Public/direct URLs and other legacy forms need explicit provenance.
const privateRef = value => typeof value === 'string' && value.length <= 2048 &&
  /^(?:private:\/\/|private\/)[A-Za-z0-9_./-]+$/.test(value) &&
  !value.split('/').some(part => part === '..' || part === '.');
const filename = value => typeof value === 'string' && value === value.trim() &&
  value.length > 0 && value.length <= 240 && !/[\x00-\x1f\x7f]/.test(value);
const tuple = value => value && typeof value === 'object' && !Array.isArray(value) &&
  filename(value.name) && privateRef(value.uri) && value.url == null && value.file_url == null ?
  { name: value.name, uri: value.uri } : null;
const equal = (a,b) => !!a && !!b && a.name === b.name && a.uri === b.uri;
export function parseCommunicationAttachments(value) {
  if (value == null || value === '') return { items: [], unavailable: false };
  try {
    if (typeof value !== 'string' || value.length > 50000) return { items: [], unavailable: true };
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed) || parsed.length > 20) return { items: [], unavailable: true };
    const items = parsed.map(tuple);
    if (items.some(a => !a) || new Set(items.map(a => a?.uri)).size !== items.length) return { items: [], unavailable: true };
    return { items, unavailable: false };
  } catch { return { items: [], unavailable: true }; }
}
// Defense in depth: caller-scoped record check and user-context signing only.
// Neither a visible record nor this helper establishes storage ownership or
// native RLS; independently tested server/storage provenance remains required.
export async function confirmCommunicationAttachment({client,scope,currentScope,record,attachment}) {
  const wanted = tuple(attachment);
  const displayed = parseCommunicationAttachments(record?.attachments_json);
  if (!validId(record?.id) || record.tenant_id !== scope?.tenantId || !wanted ||
      displayed.unavailable || displayed.items.filter(x => equal(x,wanted)).length !== 1) fail();
  const verify = async () => {
    if (!sameActor(scope,currentScope())) fail();
    await requireSameActor(client,scope);
    if (!sameActor(scope,currentScope())) fail();
  };
  const verifyRecord = async () => {
    await verify();
    const page = validatePage(await client.entities.CommunicationEntry.filter(
      {id:record.id,tenant_id:scope.tenantId},{limit:2,fields:['id','tenant_id','attachments_json']}));
    if (page.has_more || page.items.length !== 1) fail();
    const row = page.items[0];
    if (row.id !== record.id || row.tenant_id !== scope.tenantId) fail();
    const fresh = parseCommunicationAttachments(row.attachments_json);
    if (fresh.unavailable || fresh.items.filter(x => equal(x,wanted)).length !== 1) fail();
    await verify();
  };
  await verifyRecord();
  const result = await client.integrations.Core.CreateFileSignedUrl({file_uri:wanted.uri,expires_in:300});
  const url = !result?.error && secureDocumentUrl(result?.signed_url);
  if (!url) fail();
  // Re-read after the delayed signing operation; discard if source/access changed.
  await verifyRecord();
  return url;
}
