// Workspace controls are separate from the module launcher. These are existing, role-gated routes.
export const WORKSPACE_ACTION_KEYS = ['dashboard','my-profile','help','notifications','frontline-hub','auditor-portal','approvals','approval-engine','communications','feedback','community-council','users','remote-access'];
export const QUICK_APP_EXCLUDED_KEYS = [...WORKSPACE_ACTION_KEYS, 'company-safe','universal-storage','registers','record-intelligence','our-participants'];
export const isQuickAppModule = key => !QUICK_APP_EXCLUDED_KEYS.includes(key);
