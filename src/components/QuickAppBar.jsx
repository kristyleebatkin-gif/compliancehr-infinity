import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { Zap, LayoutGrid } from 'lucide-react';
import { MODULE_DIRECTORY } from '@/lib/moduleDirectory';
import { PRIMARY_11_OS_NAV, FOCUSED_5_PILLAR_NAV } from '@/components/ObsidianSidebarRemote';
import { useRole } from '@/lib/useRole';
import { useAuth } from '@/lib/AuthContext';
import { isQuickAppModule } from '@/lib/workspaceNavigation';
import QuickAppModuleList from '@/components/QuickAppModuleList';
import { matchesModulePath } from '@/lib/navigationPreferences';
import '@/components/executive/executiveGlass.css';

export default function QuickAppBar({ workspaceView, onSwitchWorkspaceView, controlsTarget }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { can, role, user } = useRole();
  const [remoteMode, setRemoteMode] = useState(
    () => { try { const mode=localStorage.getItem('chr-active-remote-mode'); return ['all','os11','pillars5'].includes(mode)?mode:'os11'; } catch { return 'os11'; } }
  );
  const [selectedPillarId, setSelectedPillarId] = useState(
    () => localStorage.getItem('chr-active-remote-pillar') || 'my-workspace'
  );
  const prevPathnameRef = useRef(location.pathname);

  const allAccessibleModules = useMemo(
    () =>
      MODULE_DIRECTORY.filter(
        (m) =>
          can(m.key) && !(m.key === 'staff-progress' && MODULE_DIRECTORY.some((e) => e.key === 'staff')) &&
          isQuickAppModule(m.key)
      ),
    [role, user]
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
      localStorage.setItem('chr-active-remote-pillar', match.id);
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
    localStorage.setItem('chr-active-remote-pillar', pillar.id);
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
    localStorage.setItem('chr-active-remote-mode', nextMode);
    const list = nextMode === 'pillars5' ? FOCUSED_5_PILLAR_NAV : PRIMARY_11_OS_NAV;
    const match =
      list.find(
        (p) =>
          location.pathname === p.path ||
          p.children.some((c) => matchesModulePath(location.pathname, c.path))
      ) || list[0];
    const nextPillarId = nextMode === 'all' ? 'all-46-modules' : match.id;
    setSelectedPillarId(nextPillarId);
    localStorage.setItem('chr-active-remote-pillar', nextPillarId);
    window.dispatchEvent(
      new CustomEvent('chr-remote-pillar-select', {
        detail: { pillarId: nextPillarId, navMode: nextMode },
      })
    );
  };

  const controlClass = 'min-h-10 min-w-0 max-w-[min(100%,18rem)] rounded-lg border border-border bg-background px-2.5 text-xs font-semibold text-foreground';
  return (
    <>
      {controlsTarget && createPortal(
        <div className="flex min-w-0 flex-wrap items-center gap-2" aria-label="Module and workspace display options">
          <label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            Modules
            <select aria-label="Module view" value={remoteMode} onChange={event => switchRemoteMode(event.target.value)} className={controlClass}>
              <option value="pillars5">5 Pillars</option>
              <option value="os11">{PRIMARY_11_OS_NAV.length} Groups</option>
              <option value="all">All {allAccessibleModules.length} modules</option>
            </select>
          </label>
          {remoteMode !== 'all' && <label className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
            Group
            <select aria-label="Module group" value={expandedGroup?.id || ''} onChange={event => { const group = sourceSections.find(item => item.id === event.target.value); if (group) handleSelectMajorSection(group, false); }} className={controlClass + " min-w-0"} disabled={!sourceSections.length}>
              {!sourceSections.length && <option value="">No groups</option>}
              {sourceSections.map(group => <option key={group.id} value={group.id}>{group.label}</option>)}
            </select>
          </label>}
          {onSwitchWorkspaceView && <label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            Workspace view
            <select aria-label="Workspace view" value={workspaceView} onChange={event => onSwitchWorkspaceView(event.target.value)} className={controlClass}>
              <option value="both">Dual view</option><option value="office">Office view</option><option value="profiles">Roster and messages</option>
            </select>
          </label>}
        </div>, controlsTarget)}
      <div id="main-view-navigator-remote" className="mx-auto w-full max-w-[1440px] min-w-0 px-2 sm:px-3">
        <section aria-label="Quick App Bar" className="rounded-2xl border-2 border-[#6561C9] bg-[#112C60] p-3 shadow-md">
          <div className="flex flex-wrap items-center gap-2 pb-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#6846C6] text-white"><Zap className="h-4 w-4" /></span>
            <h2 className="text-base font-extrabold text-white">Quick App Bar · Modules</h2>
            {expandedGroup && <span className="ml-auto text-xs font-semibold text-[#C8DEFF]">{expandedGroup.modules.length} of {allAccessibleModules.length} · {expandedGroup.label}</span>}
          </div>
          {expandedGroup?.modules?.length > 0 ? <QuickAppModuleList key={expandedGroup.id} modules={expandedGroup.modules} pathname={location.pathname} tileStyle={remoteMode === 'all'} /> : <p className="p-2 text-sm text-[#DCEAFF]">No modules available for your role.</p>}
        </section>
      </div>
    </>
  );
}
