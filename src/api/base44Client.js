import { createClient } from '@base44/sdk';
import { appParams } from '@/lib/app-params';
import { createClientScopedEntities } from '@/lib/clientScopedEntities';
import { createClientTenantEpoch } from '@/lib/clientTenantEpoch';
import { TENANT_ENFORCEMENT_ON } from '@/lib/tenantEnforcement';
import { observeEntities } from '@/lib/appFeedback';
import { BUSINESS_OWNED_ENTITIES } from '@/lib/tenantClassification';

const { appId, token, functionsVersion, appBaseUrl } = appParams;

const rawClient = createClient({
  appId,
  token,
  functionsVersion,
  serverUrl: '',
  appBaseUrl,
});

const tenantEpoch = createClientTenantEpoch();

// Audit CRIT-04: business-specific browser caches are removed on sign-out and whenever the
// signed-in business changes, so one business's branding never shows for another.
const BUSINESS_CACHE_PREFIXES = ['compliancehr_company_branding'];
function clearBusinessCaches() {
  try {
    Object.keys(localStorage)
      .filter((key) => BUSINESS_CACHE_PREFIXES.some((prefix) => key === prefix || key.startsWith(`${prefix}:`)))
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    // Storage unavailable; nothing cached.
  }
}

export function setClientTenantContext(user) {
  const previous=tenantEpoch.snapshot(),next=tenantEpoch.set(user);
  if (previous.epoch!==next.epoch) clearBusinessCaches();
  return next;
}

export function getClientTenantContext() {
  return tenantEpoch.snapshot();
}

const rawLogout = rawClient.auth.logout.bind(rawClient.auth);
rawClient.auth.logout = (...args) => {
  clearBusinessCaches();
  tenantEpoch.set(null,{force:true});
  return rawLogout(...args);
};

const rawAuthMe = rawClient.auth.me.bind(rawClient.auth);
rawClient.auth.me = async (...args) => {
  const previous=tenantEpoch.snapshot();
  const me = await rawAuthMe(...args);
  const next=tenantEpoch.acceptAuth(previous.epoch,me);
  if(previous.epoch!==next.epoch)clearBusinessCaches();
  return me;
};

// Browser-only immutable context adapter; no scalar read cache or automatic
// retry. Native entity authorization and the unchanged backend matrix still apply.
const scopedEntities = observeEntities(createClientScopedEntities(rawClient.entities, getClientTenantContext, {
  knownTenantEntities: TENANT_ENFORCEMENT_ON
    ? [...BUSINESS_OWNED_ENTITIES]
    : ['AuditLog', 'BusinessDetails', 'Notification', 'Shift', 'TenantMembership', 'User'],
  strictUntagged: TENANT_ENFORCEMENT_ON,
}));

export const base44 = new Proxy(rawClient, {
  get(target, prop) {
    if (prop === 'entities') return scopedEntities;
    if (prop === 'functions') return new Proxy(target.functions, { get(functions, key) {
      if (key === 'invoke') return (name, body = {}, ...args) => functions.invoke(name, name === 'sendAppEmail' ? { ...body, tenant_id: getClientTenantContext().tenantId } : body, ...args);
      return functions[key];
    } });
    return target[prop];
  },
});