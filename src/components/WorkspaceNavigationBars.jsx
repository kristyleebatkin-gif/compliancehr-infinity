import React from 'react';
import WorkspaceNavigationTools from '@/components/WorkspaceNavigationTools';
import QuickAppBar from '@/components/QuickAppBar';
import {remoteTile} from '@/components/WorkspaceRemote';

// One shared remote with three independently labelled sections, including standalone dashboards.
export default function WorkspaceNavigationBars({headerHeight,workspaceView,onSwitchWorkspaceView,unread,darkMode,onToggleTheme,onOpenMenu,menuOpen,onSecurityPin,onScreensaver,viewOptions,viewActions}) {
  const viewControls = (onSwitchWorkspaceView || viewOptions) ? <>
    {onSwitchWorkspaceView && <label className={remoteTile('indigo')+' workspace-remote-select'}>
      <span>Workspace view</span>
      <select aria-label="Workspace view" value={workspaceView} onChange={event=>onSwitchWorkspaceView(event.target.value)}>
        <option value="both">Dual view</option><option value="office">Office view</option><option value="profiles">Roster and messages</option>
      </select>
    </label>}
    {viewOptions}
  </> : null;
  return <div className="workspace-unpinned-navigation workspace-header-width" role="region" aria-label="Workspace navigation remote" style={headerHeight>0?{'--workspace-header-height':headerHeight+'px'}:undefined}>
    <WorkspaceNavigationTools unread={unread} darkMode={darkMode} onToggleTheme={onToggleTheme} onOpenMenu={onOpenMenu} menuOpen={menuOpen} onSecurityPin={onSecurityPin} onScreensaver={onScreensaver} viewControls={viewControls} viewActions={viewActions}/>
    <QuickAppBar/>
  </div>;
}
