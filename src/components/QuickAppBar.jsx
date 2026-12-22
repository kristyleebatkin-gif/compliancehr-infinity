import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LayoutGrid, ChevronLeft, ChevronRight } from 'lucide-react';
import { MODULE_DIRECTORY } from '@/lib/moduleDirectory';
import { permittedRemoteEntries } from '@/lib/remoteNavigationDirectory';
import { PRIMARY_11_OS_NAV, FOCUSED_5_PILLAR_NAV } from '@/components/ObsidianSidebarRemote';
import { useRole } from '@/lib/useRole';
import { useAuth } from '@/lib/AuthContext';
import { isQuickAppModule } from '@/lib/workspaceNavigation';
import { modulePage } from '@/lib/remoteModulePaging';
import WorkspaceRemote, {remoteTile} from '@/components/WorkspaceRemote';
import QuickAppModuleList from '@/components/QuickAppModuleList';
import { matchesModulePath } from '@/lib/navigationPreferences';
import '@/components/executive/executiveGlass.css';

export default function QuickAppBar() {
  const location = useLocation();
  const [moduleQuery,setModuleQuery]=useState('');
  const [columns,setColumns]=useState(6);
  const [page,setPage]=useState(0);
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { can, role, user, navRole } = useRole();
  const [remoteMode, setRemoteMode] = useState(
    () => { try { const mode=localStorage.getItem('chr-active-remote-mode'); return ['all','os11','pillars5'].includes(mode)?mode:'os11'; } catch { return 'os11'; } }
  );
  const [selectedPillarId, setSelectedPillarId] = useState(
    () => {try{return localStorage.getItem('chr-active-remote-pillar') || 'my-workspace';}catch{return 'my-workspace';}}
  );
  const prevPathnameRef = useRef(location.pathname);

  const allAccessibleModules = useMemo(
    () =>
      permittedRemoteEntries(can,navRole).filter(m=> (!m.kind || m.kind==='module') && isQuickAppModule(m.key)),
    [role, user, navRole]
  );

  const sourceSections = useMemo(() => {
    if (remoteMode === 'all') {
      return [
        {
          id: 'all-46-modules',
          label: `All ${allAccessibleModules.length} Modules`,
          sub: 'Complete directory of all connected workspaces',
          path: '/dashboard',
          icon: LayoutGrid,
          colourIndex: 0,
          modules: allAccessibleModules.map((m) => ({
            key: m.key || m.path,
            label: m.label,
            path: m.path,
            blurb: m.blurb || m.group || `Open ${m.label}`,
            icon: m.icon || LayoutGrid,
          })),
        },
      ];
    }

    const baseList = remoteMode === 'pillars5' ? FOCUSED_5_PILLAR_NAV : PRIMARY_11_OS_NAV;
    const groups = baseList.map((pillar, colourIndex) => {
      const enrichedChildren = pillar.children.filter((child) => allAccessibleModules.some((module) => module.path === child.path)).map((ch) => {
        const dirMatch = MODULE_DIRECTORY.find((m) => m.path === ch.path);
        return {
          key: dirMatch?.key || `${ch.path}-${ch.label}`,
          label: ch.label,
          path: ch.path,
          blurb: ch.sub || dirMatch?.blurb || `Open ${ch.label}`,
          icon: ch.icon || dirMatch?.icon || pillar.icon,
        };
      });

      return {
        ...pillar,
        path: enrichedChildren[0]?.path,
        colourIndex,
        modules: enrichedChildren,
      };
    }).filter((group) => group.modules.length);
    const shown = new Set(groups.flatMap(g=>g.modules.map(m=>m.path)));
    const remaining = allAccessibleModules.filter(m=>!shown.has(m.path));
    return remaining.length?[...groups,{id:'other-modules',label:'Other modules',icon:LayoutGrid,modules:remaining}]:groups;
  }, [remoteMode, allAccessibleModules]);

  useEffect(() => {
    if (remoteMode === 'all') return;
    if (prevPathnameRef.current === location.pathname) return;
    prevPathnameRef.current = location.pathname;
    const currentStillMatches = sourceSections.some(
      (p) =>
        p.id === selectedPillarId &&
        (location.pathname === p.path ||
          p.modules.some((m) => matchesModulePath(location.pathname, m.path)))
    );
    if (currentStillMatches) return;
    const match = sourceSections.find(
      (p) =>
        location.pathname === p.path ||
        p.modules.some((m) => matchesModulePath(location.pathname, m.path))
    );
    if (match) {
      setSelectedPillarId(match.id);
      try{localStorage.setItem('chr-active-remote-pillar', match.id);}catch{}
    }
  }, [location.pathname, sourceSections, remoteMode, selectedPillarId]);

  useEffect(() => {
    const onRemoteSelect = (e) => {
      if (e?.detail?.navMode) setRemoteMode(e.detail.navMode);
      if (e?.detail?.pillarId) setSelectedPillarId(e.detail.pillarId);
    };
    window.addEventListener('chr-remote-pillar-select', onRemoteSelect);
    return () => window.removeEventListener('chr-remote-pillar-select', onRemoteSelect);
  }, []);

  const expandedGroup =
    remoteMode === 'all'
      ? sourceSections[0]
      : sourceSections.find((g) => g.id === selectedPillarId) || sourceSections[0];

  const handleSelectMajorSection = (pillar, shouldNavigate = false) => {
    setSelectedPillarId(pillar.id);
    try{localStorage.setItem('chr-active-remote-pillar', pillar.id);}catch{}
    window.dispatchEvent(
      new CustomEvent('chr-remote-pillar-select', {
        detail: { pillarId: pillar.id, navMode: remoteMode, pillar },
      })
    );
    const canAutoRoute = location.pathname !== '/' || isAuthenticated;
    if (shouldNavigate && canAutoRoute && pillar?.path && location.pathname !== pillar.path) {
      navigate(pillar.path);
    }
  };

  const switchRemoteMode = (nextMode) => {
    setRemoteMode(nextMode);
    try{localStorage.setItem('chr-active-remote-mode', nextMode);}catch{}
    const list = nextMode === 'pillars5' ? FOCUSED_5_PILLAR_NAV : PRIMARY_11_OS_NAV;
    const match =
      list.find(
        (p) =>
          location.pathname === p.path ||
          p.children.some((c) => matchesModulePath(location.pathname, c.path))
      ) || list[0];
    const nextPillarId = nextMode === 'all' ? 'all-46-modules' : match.id;
    setSelectedPillarId(nextPillarId);
    try{localStorage.setItem('chr-active-remote-pillar', nextPillarId);}catch{}
    window.dispatchEvent(
      new CustomEvent('chr-remote-pillar-select', {
        detail: { pillarId: nextPillarId, navMode: nextMode },
      })
    );
  };

  const query=moduleQuery.trim().toLowerCase();
  const displayedModules=query?allAccessibleModules.filter(m=>[m.label,m.group,m.blurb].filter(Boolean).join(' ').toLowerCase().includes(query)):expandedGroup?.modules||[];
  const pageData=modulePage(displayedModules, columns, page, remoteMode==='all');
  useEffect(()=>{
    const currentIndex=query?-1:displayedModules.findIndex(module=>matchesModulePath(location.pathname,module.path));
    setPage(currentIndex>=0?Math.floor(currentIndex/Math.max(1,columns)):0);
  },[remoteMode,expandedGroup?.id,query,navRole,columns,location.pathname]);
  const pager=pageData.pageCount>1?<div className="workspace-remote-pager" aria-label="Module pages">
    <button type="button" aria-label="Previous modules" disabled={pageData.page===0} onClick={()=>setPage(pageData.page-1)}><ChevronLeft aria-hidden="true"/></button>
    <span role="status">{pageData.first}–{pageData.last} of {pageData.total}</span>
    <button type="button" aria-label="Next modules" disabled={pageData.page+1===pageData.pageCount} onClick={()=>setPage(pageData.page+1)}><ChevronRight aria-hidden="true"/></button>
  </div>:null;
  const filterClass = tone => remoteTile(tone)+' workspace-remote-select';
  return (
    <WorkspaceRemote id="main-view-navigator-remote" kind="apps" title="Quick App Bar · Modules" icon={LayoutGrid} trailing={pager}
      details={query ? displayedModules.length+' matching modules' : expandedGroup ? expandedGroup.modules.length+' of '+allAccessibleModules.length+' · '+expandedGroup.label : undefined}>
      <div className="workspace-remote-filters" aria-label="Quick App module filters">
        <label className={filterClass('cyan')}>
          <span>Search all modules</span>
          <input type="search" aria-label="Search all permitted modules" value={moduleQuery} onChange={event=>setModuleQuery(event.target.value)} placeholder="Find a module" />
        </label>
        <label className={filterClass('royal')}>
          <span>Module view</span>
          <select aria-label="Module view" value={remoteMode} onChange={event => {setModuleQuery('');switchRemoteMode(event.target.value);}}>
            <option value="pillars5">5 Pillars</option>
            <option value="os11">{PRIMARY_11_OS_NAV.length} Groups</option>
            <option value="all">All {allAccessibleModules.length} modules</option>
          </select>
        </label>
        {remoteMode !== 'all' && <label className={filterClass('violet')}>
          <span>Module group</span>
          <select aria-label="Module group" value={expandedGroup?.id || ''} onChange={event => { const group = sourceSections.find(item => item.id === event.target.value); if (group) {setModuleQuery('');handleSelectMajorSection(group, false);} }} disabled={!sourceSections.length}>
            {!sourceSections.length && <option value="">No groups</option>}
            {sourceSections.map(group => <option key={group.id} value={group.id}>{group.label}</option>)}
          </select>
        </label>}
      </div>
      {displayedModules.length ? <QuickAppModuleList modules={pageData.items} pathname={location.pathname} onColumnsChange={setColumns} /> : <p className="workspace-remote-empty" role="status">{query?'No matching modules. Try another search.':'No modules available for your role.'}</p>}
    </WorkspaceRemote>
  );
}
