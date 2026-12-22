import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isQuickAppModule,WORKSPACE_ACTION_KEYS,WORKSPACE_CONTROL_KEYS,WORKSPACE_SHORTCUT_KEYS} from '../src/lib/workspaceNavigation.js';
import {REMOTE_ENTRIES,permittedRemoteEntries} from '../src/lib/remoteNavigationDirectory.js';
import {MODULE_DIRECTORY} from '../src/lib/moduleDirectory.js';
import {modulePage} from '../src/lib/remoteModulePaging.js';
import {REMOTE_TILE_TONES,moduleTileTone} from '../src/lib/remoteTilePalette.js';
import {canAccessNav} from '../src/lib/roleMatrix.js';
import {resolveRosterRecipient} from '../src/lib/rosterRecipientIdentity.js';
import {workflowHealthSnapshot} from '../src/lib/workflowHealthSnapshot.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('workspace actions never appear in Quick App module list',()=>{
 for(const key of WORKSPACE_ACTION_KEYS)assert.equal(isQuickAppModule(key),false);
 assert.equal(isQuickAppModule('rostering'),true);
 assert.equal(isQuickAppModule('training'),true);
 assert.match(read('src/components/QuickAppBar.jsx'),/isQuickAppModule\(m.key\)/);
 assert.doesNotMatch(read('src/components/QuickAppBar.jsx'),/createPortal|Workspace view/);
});
test('same unified remote and three sections in the main and standalone workspaces; no pinned header',()=>{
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

test('three remote categories, module filters, and real view placement stay distinct',()=>{
 const nav=read('src/components/WorkspaceNavigationTools.jsx');
 const launcher=read('src/components/QuickAppBar.jsx');
 const css=read('src/components/workspaceRemote.css');
 const controls=nav.split('kind="controls"')[1].split('kind="shortcuts"')[0];
 const actions=nav.split('kind="shortcuts"')[1];
 assert.ok(WORKSPACE_CONTROL_KEYS.every(key=>!WORKSPACE_SHORTCUT_KEYS.includes(key)));
 assert.ok(WORKSPACE_SHORTCUT_KEYS.includes('our-participants'));
 assert.match(controls,/Open my workspace/);
 assert.match(controls,/Help Centre/);
 assert.match(controls,/Users & Permissions/);
 assert.doesNotMatch(controls,/controlsRef|EnterpriseFloatingWorkspaceDock|Favourites/);
 assert.match(actions,/trailing=\{viewControls\}/);
 assert.match(actions,/Notifications &amp; Alerts/);
 assert.match(actions,/EnterpriseFloatingWorkspaceDock inline/);
 assert.match(actions,/CopilotDock/);
 const view=read('src/components/WorkspaceNavigationBars.jsx');
 const apps=launcher.split('kind="apps"')[1];
 assert.match(view,/aria-label="Workspace view"/);
 assert.match(apps,/aria-label="Module view"/);
 assert.match(apps,/aria-label="Module group"/);
 assert.match(apps,/Search all permitted modules/);
 assert.doesNotMatch(apps,/aria-label="Workspace view"/);
 assert.match(css,/min-height:2.75rem/);
 assert.match(css,/repeat\(auto-fit,minmax/);
 assert.doesNotMatch(css,/position:\s*(sticky|fixed)/);
});

test('remote extras map to real registered routes and maintain the same role boundaries',()=>{
 const routes=read('src/App.jsx');
 for(const entry of REMOTE_ENTRIES)assert.ok(routes.includes('path="'+entry.path.split('?')[0]+'"'),entry.path);
 for(const role of ['admin','Provider Administrator','Employee','Participant','Auditor','Team Leader','Finance & Accounts Officer','Quality & Improvement Manager']){
   const items=permittedRemoteEntries(key=>canAccessNav(role,key),role);
   assert.equal(new Set(items.map(m=>m.key)).size,items.length);
   assert.ok(items.every(m=>canAccessNav(role,m.permissionKey)));
   if(!['admin','Provider Administrator'].includes(role))assert.ok(!items.some(m=>m.key==='data-control')||['Compliance Administrator','Compliance Manager'].includes(role));
 }
 assert.equal(permittedRemoteEntries(()=>false,'admin').length,0);
 const worker=permittedRemoteEntries(k=>canAccessNav('Employee',k),'Employee');
 assert.ok(!worker.some(m=>m.key==='company-safe'||m.key==='vault-uploads'));
 const quality=permittedRemoteEntries(k=>canAccessNav('Quality & Improvement Manager',k),'Quality & Improvement Manager');
 assert.ok(quality.some(m=>m.key==='workflow-studio'));
 const nav=read('src/components/AppLayout.jsx');
 assert.match(nav,/onOpenMenu=\{event=>/);
 assert.doesNotMatch(nav,/aria-label="Open menu"/);
 assert.match(read('src/components/WorkspaceNavigationTools.jsx'),/aria-label="Open workspace menu"/);
});

test('unified remote shares the branded header width and separates three sections inside one housing',()=>{
 const bars=read('src/components/WorkspaceNavigationBars.jsx');
 const css=read('src/components/workspaceRemote.css');
 const header=read('src/components/AppLayout.jsx');
 assert.match(bars,/className="workspace-unpinned-navigation workspace-header-width"/);
 assert.match(bars,/aria-label="Workspace navigation remote"/);
 assert.match(header,/className="workspace-header-width bg-white/);
 assert.match(header,/className="workspace-header-width bg-workspace-navy/);
 assert.match(css,/\.workspace-header-width\s*\{[^}]*max-width:1440px/);
 assert.match(css,/\.workspace-unpinned-navigation\s*\{[^}]*border-radius:1.15rem;[^}]*background:linear-gradient/);
 assert.match(css,/\.workspace-unpinned-navigation > \.workspace-remote \+ \.workspace-remote\s*\{[^}]*border-top:/);
 const sectionStyle=css.match(/\.workspace-remote\s*\{([^}]*)\}/)[1];
 assert.doesNotMatch(sectionStyle,/border-radius|background:|box-shadow/);
});

test('embedded and tablet workspaces keep the full navigation width and use compact menu access',()=>{
 const layout=read('src/components/AppLayout.jsx');
 const css=read('src/components/workspaceRemote.css');
 assert.match(layout,/hidden w-80 shrink-0 flex-col bg-workspace-navy lg:flex lg:self-start/);
 assert.match(layout,/aria-label="Mobile workspace navigation"[^>]*lg:hidden/);
 assert.match(layout,/inline-flex min-w-0 max-w-full flex-col items-center text-center/);
 assert.match(layout,/logoClassName="w-64 max-w-full/);
 assert.match(layout,/BrandSlogan[^\n]*flex-wrap whitespace-normal/);
 assert.match(css,/\.workspace-unpinned-navigation\s*\{[^}]*grid-template-columns:minmax\(0,1fr\)/);
 assert.match(css,/\.workspace-remote-grid > \*\s*\{min-width:0;max-width:100%/);
 assert.match(css,/\.workspace-remote-filters\s*\{[^}]*min-width:0;max-width:min\(100%,54rem\)/);
});


test('compact remote stays header-aligned with smaller readable tiles, flexible text and touch targets',()=>{
 const css=read('src/components/workspaceRemote.css');
 const tile=css.match(/\.workspace-remote \.workspace-remote-tile\s*\{([^}]*)\}/)[1];
 assert.match(tile,/min-height:1\.625rem;height:auto/);
 assert.match(tile,/font-size:\.68rem!important/);
 assert.match(tile,/white-space:normal;overflow-wrap:anywhere/);
 assert.match(css,/min\(100%,6\.6rem\)/);
 assert.match(css,/@media \(max-width:639px\), \(pointer:coarse\)/);
 assert.match(css,/min-height:2\.75rem;font-size:\.75rem!important/);
 assert.doesNotMatch(css,/max-height:|text-overflow:|line-clamp:|overflow:\s*hidden/);
});


test('administration, team leader, daily briefing and tasks are role-gated workspace shortcuts only',()=>{
 const code=read('src/components/WorkspaceNavigationTools.jsx');
 const shortcuts=code.split('kind="shortcuts"')[1];
 const controls=code.split('kind="controls"')[1].split('kind="shortcuts"')[0];
 const routes=read('src/App.jsx');
 for(const [key,path] of [['today','/today'],['team-leader','/team-leader'],['daily-briefing','/briefing'],['tasks','/tasks']]){
   assert.ok(WORKSPACE_SHORTCUT_KEYS.includes(key));
   assert.equal(isQuickAppModule(key),false);
   assert.ok(shortcuts.includes("link('"+key+"','"+path+"'"));
   assert.ok(!controls.includes("link('"+key+"'"));
   assert.ok(routes.includes('path="'+path+'" element={<RoleGate navKey="'+key+'"'));
 }
 assert.match(code,/const link = .* => can\(key\) \?/);
 assert.equal(canAccessNav('Employee','today'),false);
 assert.equal(canAccessNav('Employee','team-leader'),false);
 assert.equal(canAccessNav('admin','today'),true);
});

test('16 vibrant gradients keep white tile text and dark icon marks above 4.5:1 contrast',()=>{
 const css=read('src/components/workspaceRemote.css');
 function contrast(hex){
   const [r,g,b]=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
   return 1.05/(.2126*r+.7152*g+.0722*b+.05);
 }
 assert.equal(new Set(REMOTE_TILE_TONES).size,16);
 const gradients=new Set();
 for(const tone of REMOTE_TILE_TONES){
   const suffix=tone==='blue'?'':'--'+tone;
   const rule=css.split('.workspace-remote .workspace-remote-tile'+suffix+' {')[1].split('}')[0];
   const values=Object.fromEntries([...rule.matchAll(/--tile-(start|end|edge|icon):(#(?:[0-9a-fA-F]{6}))/g)].map(m=>[m[1],m[2]]));
   for(const key of ['start','end','icon'])assert.ok(contrast(values[key])>=4.5,tone+' '+key);
   assert.ok(values.edge);
   gradients.add(values.start+' '+values.end);
 }
 assert.equal(gradients.size,REMOTE_TILE_TONES.length);
 for(const module of MODULE_DIRECTORY){
   assert.ok(REMOTE_TILE_TONES.includes(moduleTileTone(module)));
   assert.equal(moduleTileTone(module),moduleTileTone({path:module.path,label:'Renamed'}));
 }
 assert.match(read('src/components/QuickAppModuleList.jsx'),/remoteTile\(moduleTileTone\(module\)\)/);
});


test('workspace view selectors occupy the trailing shortcut heading; equal tile tracks never clip labels',()=>{
 const section=read('src/components/WorkspaceRemote.jsx');
 const nav=read('src/components/WorkspaceNavigationTools.jsx');
 const bars=read('src/components/WorkspaceNavigationBars.jsx');
 const css=read('src/components/workspaceRemote.css');
 assert.match(section,/workspace-remote-heading-actions[^>]*>\{trailing\}/);
 assert.ok(section.indexOf('workspace-remote-heading-actions')<section.indexOf('{children}'));
 assert.match(nav,/kind="shortcuts"[^>]*trailing=\{viewControls\}/);
 assert.match(bars,/value=\{workspaceView\} onChange=\{event=>onSwitchWorkspaceView\(event.target.value\)\}/);
 assert.match(read('src/pages/SecondScreen.jsx'),/viewOptions=\{!!allowedViews.length && <label/);
 assert.match(read('src/pages/SecondScreen.jsx'),/viewActions=\{<>/);
 assert.match(css,/\.workspace-remote-heading-actions\s*\{[^}]*justify-content:flex-end;[^}]*flex-wrap:wrap;[^}]*margin-inline-start:auto/);
 assert.match(css,/\.workspace-remote-grid\s*\{[^}]*repeat\(auto-fill,minmax[^}]*grid-auto-rows:1fr;align-items:stretch/);
 assert.match(css,/\.workspace-remote-filters\s*\{[^}]*grid-auto-rows:1fr;align-items:stretch/);
 assert.doesNotMatch(css,/max-height:|line-clamp:|overflow:\s*hidden/);
});


test('header-height compact navigation measures the real brand header and does not clip overflow',()=>{
 const layout=read('src/components/AppLayout.jsx');
 const bars=read('src/components/WorkspaceNavigationBars.jsx');
 const css=read('src/components/workspaceRemote.css');
 assert.match(layout,/brandHeaderElement.getBoundingClientRect\(\).height/);
 assert.match(layout,/observer\?\.observe\(brandHeaderElement\)/);
 assert.match(layout,/headerHeight=\{compactHeader\?0:brandHeaderHeight\}/);
 assert.match(bars,/--workspace-header-height/);
 assert.match(css,/min-height:var\(--workspace-header-height,0px\)/);
 assert.match(css,/@media \(max-width:639px\), \(pointer:coarse\) \{\s*\.workspace-unpinned-navigation \{min-height:0/);
 assert.doesNotMatch(css,/max-height:|overflow:\s*hidden|line-clamp:/);
});

test('grouped module pages maintain all permitted entries and All Modules expands without paging',()=>{
 const items=Array.from({length:19},(_,index)=>({key:'module-'+index}));
 for(const columns of [1,2,5,7,20]){
   const first=modulePage(items,columns,0,false);
   const visited=[];
   for(let page=0;page<first.pageCount;page++)visited.push(...modulePage(items,columns,page,false).items);
   assert.deepEqual(visited,items);
   assert.equal(modulePage(items,columns,100,false).page,first.pageCount-1);
   assert.deepEqual(modulePage(items,columns,4,true).items,items);
   assert.equal(modulePage(items,columns,4,true).pageCount,1);
 }
 assert.deepEqual(modulePage([],0,-7,false).items,[]);
 assert.equal(modulePage([],3,0,false).first,0);
 const launcher=read('src/components/QuickAppBar.jsx');
 assert.match(launcher,/modulePage\(displayedModules, columns, page, remoteMode==='all'\)/);
 assert.match(launcher,/aria-label="Previous modules"/);
 assert.match(launcher,/aria-label="Next modules"/);
 assert.match(read('src/components/QuickAppModuleList.jsx'),/getComputedStyle\(grid\).gridTemplateColumns/);
});
