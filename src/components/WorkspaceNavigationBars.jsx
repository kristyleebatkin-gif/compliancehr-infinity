import React, {useState} from 'react';
import WorkspaceNavigationTools from '@/components/WorkspaceNavigationTools';
import QuickAppBar from '@/components/QuickAppBar';

// A shared pair of bars for every signed-in workspace, including standalone dashboards.
export default function WorkspaceNavigationBars({workspaceView,onSwitchWorkspaceView,unread,darkMode,onToggleTheme}) {
  const [controlsTarget,setControlsTarget]=useState(null);
  return <div className="workspace-unpinned-navigation min-w-0 space-y-2 pb-2">
    <WorkspaceNavigationTools controlsRef={setControlsTarget} unread={unread} darkMode={darkMode} onToggleTheme={onToggleTheme}/>
    <QuickAppBar controlsTarget={controlsTarget} workspaceView={workspaceView} onSwitchWorkspaceView={onSwitchWorkspaceView}/>
  </div>;
}
