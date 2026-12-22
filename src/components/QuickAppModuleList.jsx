import React from 'react';
import { Link } from 'react-router-dom';
import { LayoutGrid } from 'lucide-react';
import { matchesModulePath } from '@/lib/navigationPreferences';
import { remoteTile } from '@/components/WorkspaceRemote';

const tones=['blue','cyan','violet','indigo','pink','teal'];
export default function QuickAppModuleList({ modules, pathname }) {
  return <nav aria-label="Quick app modules" className="workspace-remote-grid">
    {modules.map((module,index)=>{
      const Icon=module.icon||LayoutGrid;
      return <Link key={module.key} to={module.path} title={module.label} aria-current={matchesModulePath(pathname,module.path)?'page':undefined} className={remoteTile(tones[index%tones.length])}>
        <Icon aria-hidden="true"/><span>{module.label}</span>
      </Link>;
    })}
    {!modules.length && <p className="workspace-remote-empty">No quick apps available.</p>}
  </nav>;
}
