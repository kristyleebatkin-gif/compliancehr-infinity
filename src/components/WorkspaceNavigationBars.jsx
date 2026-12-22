import React, {useState} from 'react';
import WorkspaceNavigationTools from '@/components/WorkspaceNavigationTools';
import QuickAppBar from '@/components/QuickAppBar';

// One shared remote with three independently labelled sections, including standalone dashboards.
export default function WorkspaceNavigationBars({workspaceView,onSwitchWorkspaceView,unread,darkMode,onToggleTheme,onOpenMenu,menuOpen,onSecurityPin,onScreensaver,viewOptions}) {
  const [controlsTarget,setControlsTarget]=useState(null);
  return <div className="workspace-unpinned-navigation workspace-header-width" role="region" aria-label="Workspace navigation remote">
    <WorkspaceNavigationTools controlsRef={setControlsTarget} unread={unread} darkMode={darkMode} onToggleTheme={onToggleTheme} onOpenMenu={onOpenMenu} menuOpen={menuOpen} onSecurityPin={onSecurityPin} onScreensaver={onScreensaver} viewOptions={viewOptions}/>
    <QuickAppBar controlsTarget={controlsTarget} workspaceView={workspaceView} onSwitchWorkspaceView={onSwitchWorkspaceView}/>
  </div>;
}
