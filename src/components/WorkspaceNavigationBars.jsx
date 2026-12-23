import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import SlimHeaderBar from '@/components/SlimHeaderBar';
import '@/components/slimHeader.css';
import WorkspaceNavigationTools from '@/components/WorkspaceNavigationTools';
import QuickAppBar from '@/components/QuickAppBar';
import {remoteTile} from '@/components/WorkspaceRemote';

// A slim bar on every page. "All controls" opens the full remote beneath it.
// One shared remote with three independently labelled sections, including standalone dashboards.
export default function WorkspaceNavigationBars({defaultOpen=false,workspaceView,onSwitchWorkspaceView,unread,darkMode,onToggleTheme,onOpenMenu,menuOpen,onSecurityPin,onScreensaver,viewOptions,viewActions}) {
  const [open,setOpen]=useState(defaultOpen);
  const {pathname}=useLocation();
  useEffect(()=>{setOpen(defaultOpen);},[pathname,defaultOpen]);
  const viewControls = (onSwitchWorkspaceView || viewOptions) ? <>
    {onSwitchWorkspaceView && <label className={remoteTile('indigo')+' workspace-remote-select'}>
      <span>Workspace view</span>
      <select aria-label="Workspace view" value={workspaceView} onChange={event=>onSwitchWorkspaceView(event.target.value)}>
        <option value="both">Dual view</option><option value="office">Office view</option><option value="profiles">Roster and messages</option>
      </select>
    </label>}
    {viewOptions}
  </> : null;
  return <>
  <SlimHeaderBar controlsOpen={open} onToggleControls={()=>setOpen(value=>!value)} onOpenMenu={onOpenMenu} menuOpen={menuOpen}/>
  <div id="workspace-controls" hidden={!open} className="workspace-unpinned-navigation workspace-header-width" role="region" aria-label="Workspace navigation remote">
    <WorkspaceNavigationTools unread={unread} darkMode={darkMode} onToggleTheme={onToggleTheme} onOpenMenu={onOpenMenu} menuOpen={menuOpen} onSecurityPin={onSecurityPin} onScreensaver={onScreensaver} viewControls={viewControls} viewActions={viewActions}/>
    <QuickAppBar/>
  </div>
  </>;
}
