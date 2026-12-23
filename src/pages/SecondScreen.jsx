import React, {useEffect,useState} from 'react';
import { useSearchParams } from 'react-router-dom';
import Rostering from '@/pages/Rostering';
import InvoicingCentre from '@/pages/InvoicingCentre';
import QuoteCentre from '@/pages/QuoteCentre';
import WorkspaceNavigationBars from '@/components/WorkspaceNavigationBars';
import {remoteTile} from '@/components/WorkspaceRemote';
import {Link} from 'react-router-dom';
import {LayoutDashboard,X} from 'lucide-react';
import { SECOND_SCREEN_VIEWS } from '@/lib/secondScreen';
import { useRole } from '@/lib/useRole';

const VIEWS = {
  roster: Rostering,
  invoicing: InvoicingCentre,
  quotes: QuoteCentre
};

export default function SecondScreen() {
  const [params, setParams] = useSearchParams();
  const { can } = useRole();
  const [darkMode,setDarkMode]=useState(()=>{try{return localStorage.getItem('ch-theme')==='dark';}catch{return false;}});
  useEffect(()=>{document.documentElement.classList.toggle('dark',darkMode);try{localStorage.setItem('ch-theme',darkMode?'dark':'light');}catch{}},[darkMode]);
  const allowedViews=SECOND_SCREEN_VIEWS.filter(view=>can(view.navKey));
  const requested = params.get('module');
  const current = VIEWS[requested] ? requested : allowedViews[0]?.key||'roster';
  const active = SECOND_SCREEN_VIEWS.find((view) => view.key === current);
  const View = VIEWS[current];

  return (
    <div className="app-unpinned-workspace min-h-screen bg-background pb-8">
      <WorkspaceNavigationBars defaultOpen darkMode={darkMode} onToggleTheme={()=>setDarkMode(v=>!v)} viewOptions={!!allowedViews.length && <label className={remoteTile('indigo')+' workspace-remote-select'}><span>Second-screen view</span><select aria-label="Second-screen view" value={allowedViews.some(v=>v.key===current)?current:''} onChange={e=>setParams({module:e.target.value},{replace:true})}>
        {!allowedViews.some(v=>v.key===current)&&<option value="" disabled>Select a permitted view</option>}{allowedViews.map(v=><option key={v.key} value={v.key}>{v.label}</option>)}</select></label>} viewActions={<>
        {can('dashboard')&&<Link to="/dashboard" className={remoteTile('cyan')}><LayoutDashboard aria-hidden="true"/><span>Main app</span></Link>}
        {window.opener && <button type="button" className={remoteTile('blue')} onClick={()=>window.close()}><X aria-hidden="true"/><span>Close second screen</span></button>}
      </>} />
      {can(active.navKey) ? (
        <div className="pt-3">
          <View />
        </div>
      ) : (
        <div role="alert" className="m-4 rounded-lg border border-border bg-card p-4 text-sm font-semibold text-workspace-navy">
          Your role does not have access to {active.label}.
        </div>
      )}
    </div>
  );
}