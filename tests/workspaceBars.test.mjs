import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isQuickAppModule,WORKSPACE_ACTION_KEYS} from '../src/lib/workspaceNavigation.js';
import {resolveRosterRecipient} from '../src/lib/rosterRecipientIdentity.js';
import {workflowHealthSnapshot} from '../src/lib/workflowHealthSnapshot.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('workspace actions never appear in Quick App module list',()=>{
 for(const key of WORKSPACE_ACTION_KEYS)assert.equal(isQuickAppModule(key),false);
 assert.equal(isQuickAppModule('rostering'),true);
 assert.equal(isQuickAppModule('training'),true);
 assert.match(read('src/components/QuickAppBar.jsx'),/isQuickAppModule\(m.key\)/);
 assert.match(read('src/components/QuickAppBar.jsx'),/createPortal/);
});
test('same two shared bars in the main and standalone workspaces; no pinned header',()=>{
 for(const p of ['src/components/AppLayout.jsx','src/pages/TeamLeaderDashboard.jsx','src/pages/TodayDashboard.jsx','src/pages/SecondScreen.jsx'])assert.match(read(p),/<WorkspaceNavigationBars/);
 const bars=read('src/components/WorkspaceNavigationBars.jsx');
 assert.ok(bars.indexOf('<WorkspaceNavigationTools')<bars.indexOf('<QuickAppBar'));
 assert.doesNotMatch(read('src/components/AppLayout.jsx'),/sticky top-0/);
 assert.doesNotMatch(read('src/components/QuickAppModuleList.jsx'),/max-h-/);
});
test('workflow status snapshot distinguishes the plan and repeated failures',()=>{
 const rows=workflowHealthSnapshot.rows;
 assert.equal(rows.length,68);
 assert.equal(rows.filter(r=>r.status==='active').length,53);
 assert.equal(rows.filter(r=>r.reason==='workflows_not_available').length,5);
 assert.equal(rows.filter(r=>r.reason==='consecutive_failures').length,10);
});
test('explicit roster recipient must be unique, active and in the same tenant',async()=>{
 const profile={id:'staff1',full_name:'Alex Worker',tenant_id:'tenant1',status:'Active'};
 assert.equal(await resolveRosterRecipient({filter:async()=>({items:[profile]})},'Alex Worker','tenant1'),'staff1');
 for(const records of [[profile,{...profile,id:'staff2'}],[{...profile,tenant_id:'tenant2'}],[{...profile,status:'Inactive'}],[]])await assert.rejects(()=>resolveRosterRecipient({filter:async()=>({items:records})},'Alex Worker','tenant1'));
 assert.equal(await resolveRosterRecipient({},'','tenant1'),'');
});
