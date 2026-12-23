import { assertEquals } from 'jsr:@std/assert@1';
import { pickPublicBusiness, pickWalkthroughBusiness } from '../../base44/functions/publicSubmissions/entry.ts';

Deno.test('public form: one business is used when only one exists', () => {
  assertEquals(pickPublicBusiness(undefined, ['tenant_a']), { ok: true, tenantId: 'tenant_a' });
});
Deno.test('public form: a named business must be active', () => {
  assertEquals(pickPublicBusiness('tenant_b', ['tenant_a', 'tenant_b']), { ok: true, tenantId: 'tenant_b' });
  assertEquals(pickPublicBusiness('tenant_x', ['tenant_a', 'tenant_b']).ok, false);
});
Deno.test('public form: with several businesses and none named, nothing is guessed', () => {
  assertEquals(pickPublicBusiness('', ['tenant_a', 'tenant_b']).ok, false);
});

Deno.test('walkthrough routing uses only the active ComplianceHR sales organisation', () => {
  assertEquals(pickWalkthroughBusiness(['other', 'tenant_compliancehr_default']), 'tenant_compliancehr_default');
  assertEquals(pickWalkthroughBusiness(['other']), null);
  assertEquals(pickWalkthroughBusiness([]), null);
});
Deno.test('public complaint and volunteer forms cannot skip the human check', async () => {
  const { verifyPublicAbuseControls } = await import('../../base44/functions/publicSubmissions/entry.ts');
  const h = (ip: string) => new Headers({ 'x-forwarded-for': ip });
  if (verifyPublicAbuseControls({ kind: 'complaint' }, h('10.0.0.1')).allowed) throw new Error('missing challenge was accepted');
  if (!verifyPublicAbuseControls({ kind: 'complaint', challenge_a: 2, challenge_b: 3, captcha_answer: '5' }, h('10.0.0.2')).allowed) throw new Error('correct answer refused');
  if (!verifyPublicAbuseControls({ kind: 'walkthrough' }, h('10.0.0.3')).allowed) throw new Error('walkthrough form has no challenge field and must still work');
});
