import React from 'react';
import '@/components/workspaceRemote.css';

export default function WorkspaceRemote({kind, title, icon:Icon, details, children, id, leading, trailing}) {
  return <section id={id} className={'workspace-remote workspace-remote--'+kind} aria-label={title}>
    <div className="workspace-remote-heading">
      <div className="workspace-remote-title">{leading}<h2>{!leading && <span className="workspace-remote-emblem"><Icon aria-hidden="true" /></span>}{title}</h2></div>
      {details && <span className="workspace-remote-details">{details}</span>}
      {trailing && <div className="workspace-remote-heading-actions">{trailing}</div>}
    </div>
    {children}
  </section>;
}

export const remoteTile = (tone='blue') => 'workspace-remote-tile workspace-remote-tile--'+tone;
