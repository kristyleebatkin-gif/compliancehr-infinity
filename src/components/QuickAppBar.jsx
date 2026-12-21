import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Zap, ArrowRight, Cpu, LayoutGrid, Search } from 'lucide-react';
import { MODULE_DIRECTORY } from '@/lib/moduleDirectory';
import { PRIMARY_11_OS_NAV, FOCUSED_5_PILLAR_NAV } from '@/components/ObsidianSidebarRemote';
import { useRole } from '@/lib/useRole';
import { useAuth } from '@/lib/AuthContext';
import EnterpriseFloatingWorkspaceDock from '@/components/EnterpriseFloatingWorkspaceDock';
import TabletQuickAppControls from '@/components/TabletQuickAppControls';
import QuickAppModuleList from '@/components/QuickAppModuleList';
import QuickAppBarActions from '@/components/QuickAppBarActions';
import { matchesModulePath } from '@/lib/navigationPreferences';
import '@/components/executive/executiveGlass.css';

const APP_DESIGN_COLOURS = ['#0072FF', '#A855F7', '#FF2E9A'];

const TILE_GRADIENTS = [
  'linear-gradient(135deg, #00C6FF 0%, #0072FF 100%)',
  'linear-gradient(135deg, #0072FF 0%, #5A00D6 100%)',
  'linear-gradient(135deg, #A855F7 0%, #5A00D6 100%)',
  'linear-gradient(135deg, #FF2E9A 0%, #D9006C 100%)',
  'linear-gradient(135deg, #00C6FF 0%, #5A00D6 100%)',
];

export default function QuickAppBar({ workspaceView, onSwitchWorkspaceView, shortcutsRef }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { can, role, user } = useRole();
  const [remoteMode, setRemoteMode] = useState(
    () => localStorage.getItem('chr-active-remote-mode') || 'os11'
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
          !['company-safe', 'universal-storage', 'registers', 'record-intelligence', 'our-participants'].includes(m.key)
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
    return baseList.map((pillar, colourIndex) => {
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

  return (
    <div id="main-view-navigator-remote" className="scroll-mt-48 mx-auto w-full max-w-[1440px] bg-workspace-navy px-3 pt-1.5">
      <section
        aria-label="Quick Access Bar"
        className="overflow-hidden rounded-xl p-[2px] shadow-panel"
        style={{ background: 'linear-gradient(120deg, #00C6FF 0%, #0072FF 35%, #5A00D6 70%, #FF2E9A 100%)' }}
      >
        <div className="preserve-island-theme executive-glass-surface overflow-hidden md:overflow-visible lg:overflow-hidden rounded-[10px] p-1.5 space-y-1 md:flex md:flex-col lg:block">
          {/* LINE 1: Quick Access Bar Title + AI Quick Ask & 4 Buttons Next To It + Mode Switcher */}
          <div className="flex flex-wrap items-center justify-start gap-1.5">
            <div className="hidden min-w-0 flex-wrap items-center gap-1.5 lg:flex">
              {remoteMode !== 'all' && expandedGroup?.path && (
                <Link
                  to={expandedGroup.path}
                  className="inline-flex min-h-9 max-w-full items-center gap-1 rounded-full border border-header-foreground/20 bg-workspace-navy/80 px-3 text-xs font-extrabold text-header-foreground backdrop-blur-md transition hover:bg-workspace-navy"
                >
                  <span className="truncate">Open {expandedGroup.label.replace(/^\d+\.\s*/, '')}</span>
                  <ArrowRight className="h-2 w-2 text-[#0072FF]" />
                </Link>
              )}
            </div>
            <TabletQuickAppControls sections={sourceSections} selected={expandedGroup} onSelect={(section) => handleSelectMajorSection(section, true)} mode={remoteMode} onModeChange={switchRemoteMode} moduleCount={allAccessibleModules.length} groupCount={PRIMARY_11_OS_NAV.length} showAiCore={can('assistant') && !sourceSections.some((section) => section.id === 'ai-core')} workspaceView={workspaceView} onSwitchWorkspaceView={onSwitchWorkspaceView} />
            <EnterpriseFloatingWorkspaceDock inline />
          </div>

          {/* White bar surface: name, view filters, module finder and the modules listed under them */}
          <div className="min-w-0 space-y-1.5 rounded-lg border border-[#0A2B6D]/25 bg-white p-1.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2 border-b border-[#0A2B6D]/15 pb-1.5 md:hidden lg:flex lg:flex-nowrap">
            <span className="inline-flex min-h-8 min-w-0 shrink-0 items-center gap-1.5 rounded-full border-2 border-white/70 px-2.5 shadow-[0_2px_8px_rgba(6,26,68,0.35)]" style={{ background: 'linear-gradient(120deg, #0072FF 0%, #5A00D6 100%)' }}>
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] bg-white">
                <Zap className="h-3.5 w-3.5 shrink-0" style={{ color: '#0072FF' }} />
              </span>
              <span className="min-w-0 truncate text-[11px] font-extrabold uppercase tracking-wide text-white">
                Quick App Bar
              </span>
            </span>
            <div className="flex min-w-0 flex-1 items-center gap-1 rounded-full border border-[#0A2B6D]/20 bg-white p-0.5">
              {[
                { id: 'pillars5', label: '5 Pillars' },
                { id: 'os11', label: `${PRIMARY_11_OS_NAV.length} Groups` },
                { id: 'all', label: `All ${allAccessibleModules.length}` },
              ].map((m, modeIndex) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => switchRemoteMode(m.id)}
                  aria-pressed={remoteMode === m.id}
                  style={{ background: TILE_GRADIENTS[modeIndex % TILE_GRADIENTS.length] }}
                  className={`min-h-7 flex-1 whitespace-nowrap rounded-full border-2 border-white/60 px-2.5 text-[10px] font-extrabold tracking-wide text-white shadow-[0_2px_6px_rgba(6,26,68,0.28)] transition hover:opacity-95 focus-visible:ring-2 focus-visible:ring-[#0072FF] ${
                    remoteMode === m.id
                      ? 'border-white shadow-[0_2px_8px_rgba(0,114,255,0.55)] ring-2 ring-[#0A2B6D]'
                      : 'opacity-85'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('chr-open-module-directory'))}
              className="inline-flex min-h-8 min-w-[13rem] shrink-0 items-center justify-center gap-1.5 rounded-full border-2 border-white/70 px-5 text-[11px] font-extrabold text-white shadow-[0_2px_8px_rgba(6,26,68,0.35)] transition hover:border-white hover:opacity-95 focus-visible:ring-2 focus-visible:ring-[#0072FF]"
              style={{ background: 'linear-gradient(120deg, #5A00D6 0%, #FF2E9A 100%)' }}
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] bg-white">
                <Search className="h-3 w-3 shrink-0" style={{ color: '#0072FF' }} />
              </span>
              Find a module
            </button>
          </div>

          <QuickAppBarActions />

          {/* LINE 2: 50%-Reduced Compact Section Modulars (Tight Grid Without Gaps) */}
          <div
            className={`grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:hidden lg:grid items-stretch lg:order-none ${
              remoteMode === 'pillars5' ? 'lg:grid-cols-3' : 'lg:grid-cols-5'
            }`}
          >
            {remoteMode !== 'all' && can('assistant') && !sourceSections.some((section) => section.id === 'ai-core') && <Link
              to="/assistant"
              title="AI Core Hub"
              className="group block w-full rounded-lg border-2 border-white/70 p-[1px] text-left shadow-[0_2px_8px_rgba(6,26,68,0.35)] transition-all duration-150 hover:border-white"
              style={{ background: TILE_GRADIENTS[0] }}
            >
              <div className="flex min-h-11 items-center justify-between gap-2 rounded-[5px] bg-transparent px-2 py-1.5">
                <div className="flex min-w-0 flex-1 items-center gap-1">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[3px] bg-white" style={{ border: '1px solid #0072FF' }}>
                    <Cpu className="h-3.5 w-3.5 shrink-0" style={{ color: '#0072FF' }} />
                  </span>
                  <span className="min-w-0 break-words text-xs font-extrabold leading-tight text-header-foreground">AI Core</span>
                </div>
                <span aria-hidden="true" className="flex h-2.5 w-2.5 shrink-0 items-center justify-center rounded-[2px] bg-white" style={{ border: '1px solid #0072FF' }}>
                  <span className="h-1 w-1 rounded-[1px]" style={{ backgroundColor: '#0072FF' }} />
                </span>
              </div>
            </Link>}

            {remoteMode !== 'all' && sourceSections.map((item, gIdx) => {
              const isSelectedSection = expandedGroup?.id === item.id;
              const Icon = item.icon || item.modules[0]?.icon || Cpu;
              const symColor = APP_DESIGN_COLOURS[gIdx % APP_DESIGN_COLOURS.length];

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectMajorSection(item, true)}
                  aria-pressed={isSelectedSection}
                  title={item.label}
                  className={`group block w-full rounded-lg border-2 border-white/70 p-[1px] text-left shadow-[0_2px_8px_rgba(6,26,68,0.35)] transition-all duration-150 hover:border-white focus-visible:ring-2 focus-visible:ring-[#00C6FF] ${
                    isSelectedSection ? 'ring-2 ring-white' : ''
                  }`}
                  style={{ background: TILE_GRADIENTS[gIdx % TILE_GRADIENTS.length] }}
                >
                  <div className="flex min-h-11 items-center justify-between gap-2 rounded-[5px] bg-transparent px-2 py-1.5">
                    <div className="flex min-w-0 flex-1 items-center gap-1">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[3px] bg-white"
                        style={{ border: `1px solid ${symColor}` }}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: symColor }} />
                      </span>
                      <span className="min-w-0 break-words text-[10.5px] font-extrabold leading-[1.2] text-header-foreground">
                        {item.label.replace(/\s+OS$/, '')}
                      </span>
                    </div>
                    <span
                      aria-hidden="true"
                      className="flex h-2.5 w-2.5 shrink-0 items-center justify-center rounded-[2px] bg-white"
                      style={{ border: `1px solid ${symColor}` }}
                    >
                      <span className="h-1 w-1 rounded-[1px]" style={{ backgroundColor: symColor }} />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {expandedGroup && expandedGroup.modules?.length > 0 && (
            <QuickAppModuleList key={expandedGroup.id} modules={expandedGroup.modules} pathname={location.pathname} tileStyle={remoteMode === 'all'} />
          )}
          </div>
          {onSwitchWorkspaceView && (
            <label className="flex flex-wrap items-center gap-2 pt-2 text-sm font-semibold text-header-foreground md:hidden lg:flex">
              Workspace view
              <select value={workspaceView} onChange={event => onSwitchWorkspaceView(event.target.value)} className="min-h-10 max-w-full rounded-md border border-header-foreground/25 bg-workspace-navy px-3 text-header-foreground">
                <option value="both">Dual view</option>
                <option value="office">Office view</option>
                <option value="profiles">Roster and messages</option>
              </select>
            </label>
          )}
          <div ref={shortcutsRef} />
        </div>
      </section>
    </div>
  );
}