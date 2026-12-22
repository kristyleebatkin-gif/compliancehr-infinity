import React, {useState} from 'react';
import WorkspaceNavigationTools from '@/components/WorkspaceNavigationTools';
import QuickAppBar from '@/components/QuickAppBar';

// Three shared remotes for every signed-in workspace, including standalone dashboards.
export default function WorkspaceNavigationBars({workspaceView,onSwitchWorkspaceView,unread,darkMode,onToggleTheme}) {
  const [controlsTarget,setControlsTarget]=useState(null);
  return <div className="workspace-unpinned-navigation">
    <WorkspaceNavigationTools controlsRef={setControlsTarget} unread={unread} darkMode={darkMode} onToggleTheme={onToggleTheme}/>
    <QuickAppBar controlsTarget={controlsTarget} workspaceView={workspaceView} onSwitchWorkspaceView={onSwitchWorkspaceView}/>
  </div>;
}
