import React from 'react';
import '@/components/workspaceRemote.css';

export default function WorkspaceRemote({kind, title, icon:Icon, details, children, id}) {
  return <section id={id} className={'workspace-remote workspace-remote--'+kind} aria-label={title}>
    <div className="workspace-remote-heading">
      <h2><span className="workspace-remote-emblem"><Icon aria-hidden="true" /></span>{title}</h2>
      {details && <span className="workspace-remote-details">{details}</span>}
    </div>
    {children}
  </section>;
}

export const remoteTile = (tone='blue') => 'workspace-remote-tile workspace-remote-tile--'+tone;
