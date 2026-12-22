// Workspace controls are separate from the module launcher. These are existing, role-gated routes.
export const WORKSPACE_CONTROL_KEYS = ['my-profile','help','users','remote-access','user-guides','company-safe','data-control'];
export const WORKSPACE_SHORTCUT_KEYS = ['dashboard','today','team-leader','daily-briefing','tasks','notifications','frontline-hub','auditor-portal','approvals','approval-engine','communications','feedback','community-council','our-participants','executive-dashboards','my-payroll'];
export const WORKSPACE_ACTION_KEYS = [...WORKSPACE_CONTROL_KEYS,...WORKSPACE_SHORTCUT_KEYS];
export const QUICK_APP_EXCLUDED_KEYS = [...WORKSPACE_ACTION_KEYS, 'universal-storage','registers','record-intelligence'];
export const isQuickAppModule = key => !QUICK_APP_EXCLUDED_KEYS.includes(key);
