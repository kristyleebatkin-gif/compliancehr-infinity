import React, { useState, useEffect } from 'react';
import { Sparkles, UsersRound, Volume2, VolumeX, Trophy, Gift, Plus, PartyPopper } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  SHORELINE_REWARDS,
  playFastCheerSound,
  playHeatmapStepSound,
  playShorelineVictoryFanfare,
} from '@/components/hr/shorelineSoundAndRewards';

const INITIAL_HEATMAP = [
  { id: 's1', staff: 'Example A', area: 'Induction', pct: 100 },
  { id: 's2', staff: 'Example A', area: 'NDIS Screen', pct: 100 },
  { id: 's3', staff: 'Example A', area: 'First Aid', pct: 75 },
  { id: 's4', staff: 'Example A', area: '17-Pt Skill', pct: 50 },
  { id: 's5', staff: 'Example B', area: 'Induction', pct: 100 },
  { id: 's6', staff: 'Example B', area: 'NDIS Screen', pct: 75 },
  { id: 's7', staff: 'Example B', area: 'First Aid', pct: 25 },
  { id: 's8', staff: 'Example B', area: '17-Pt Skill', pct: 0 },
  { id: 's9', staff: 'Example C', area: 'Induction', pct: 100 },
  { id: 's10', staff: 'Example C', area: 'NDIS Screen', pct: 100 },
  { id: 's11', staff: 'Example C', area: 'First Aid', pct: 100 },
  { id: 's12', staff: 'Example C', area: '17-Pt Skill', pct: 75 },
  { id: 's13', staff: 'Example D', area: 'Induction', pct: 50 },
  { id: 's14', staff: 'Example D', area: 'NDIS Screen', pct: 25 },
  { id: 's15', staff: 'Example D', area: 'First Aid', pct: 0 },
  { id: 's16', staff: 'Example D', area: '17-Pt Skill', pct: 100 },
];

const FAST_CHEERS = [
  { emoji: '☀️', label: 'Sunshine Kudos', desc: 'Brightened a participant’s day' },
  { emoji: '🏄‍♂️', label: 'Wave Rider', desc: 'Handled a busy shift smoothly' },
  { emoji: '⚓', label: 'Solid Anchor', desc: 'Rock-solid compliance & safety' },
  { emoji: '🌴', label: 'Island Calm', desc: 'Calm leadership under pressure' },
];

function heatmapSquareStyle(pct) {
  if (pct <= 0) return { background: '#E6D5B8', color: '#0A2B6D' };
  if (pct <= 25) return { background: '#B8DFD8', color: '#0A2B6D' };
  if (pct <= 50) return { background: '#56CFE1', color: '#0A2B6D' };
  if (pct <= 75) return { background: '#0096C7', color: '#FFFFFF' };
  return { background: '#005F73', color: '#FFFFFF' };
}

const STORAGE_KEY = 'chr-shoreline-custom-reward-v1';

export default function ShorelineCommandCenter() {
  const [expanded, setExpanded] = useState(false);
  const [squares, setSquares] = useState(INITIAL_HEATMAP);
  const [cheers, setCheers] = useState({ '☀️': 0, '🏄‍♂️': 0, '⚓': 0, '🌴': 0 });
  const [lastCheer, setLastCheer] = useState('No practice cheers yet.');
  const [soundMuted, setSoundMuted] = useState(true);
  const [victoryOpen, setVictoryOpen] = useState(false);
  const [editingReward, setEditingReward] = useState(false);
  const [customRewardDraft, setCustomRewardDraft] = useState('');
  const [burstEmoji, setBurstEmoji] = useState(null);
  const [rewardConfig, setRewardConfig] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : { presetId: 'golden-anchor-voucher', customTitle: '' };
    } catch {
      return { presetId: 'golden-anchor-voucher', customTitle: '' };
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(rewardConfig));
    } catch {
      // ignore storage errors
    }
  }, [rewardConfig]);

  const activePreset =
    SHORELINE_REWARDS.find((r) => r.id === rewardConfig.presetId) || SHORELINE_REWARDS[0];
  const displayRewardTitle = rewardConfig.customTitle?.trim() || activePreset.title;

  const avgReadiness = Math.round(
    squares.reduce((acc, s) => acc + s.pct, 0) / (squares.length || 1)
  );
  const totalCheers = Object.values(cheers).reduce((a, b) => a + b, 0);

  const triggerVictoryScreen = (reason = 'Shoreline 100% Deep Teal Victory') => {
    setVictoryOpen(true);
    playShorelineVictoryFanfare(displayRewardTitle, reason, soundMuted);
  };

  const cycleSquare = (id) => {
    setSquares((prev) => {
      const updated = prev.map((sq) => {
        if (sq.id !== id) return sq;
        const next = sq.pct >= 100 ? 0 : sq.pct + 25;
        playHeatmapStepSound(next, soundMuted);
        return { ...sq, pct: next };
      });
      if (updated.every((s) => s.pct >= 100)) {
        setTimeout(() => triggerVictoryScreen('All 16 Heatmap Squares Reached 100% Deep Teal'), 120);
      }
      return updated;
    });
  };

  const completeAllTo100 = () => {
    setSquares((prev) => prev.map((sq) => ({ ...sq, pct: 100 })));
    triggerVictoryScreen('Practice heatmap completed');
  };

  const sendFastCheer = (c) => {
    setCheers((prev) => ({ ...prev, [c.emoji]: (prev[c.emoji] || 0) + 1 }));
    setLastCheer(`${c.emoji} ${c.label} — "${c.desc}" previewed locally. Example reward: ${displayRewardTitle}`);
    setBurstEmoji(c.emoji);
    setTimeout(() => setBurstEmoji(null), 900);
    playFastCheerSound(c.emoji, c.label, soundMuted);
  };

  const saveCustomReward = () => {
    setRewardConfig((prev) => ({ ...prev, customTitle: customRewardDraft.trim() }));
    setEditingReward(false);
  };

  if (!expanded) return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
      <div><h3 className="font-semibold text-[#0A2B6D]">Recognition practice</h3><p className="mt-1 text-sm text-slate-600">Optional interactive demo. Not workforce compliance or live recognition.</p></div>
      <Button variant="outline" onClick={() => setExpanded(true)}>Open demo</Button>
    </section>
  );
  return (
    <div
      data-preserve-theme="true"
      className="preserve-island-theme relative overflow-hidden rounded-2xl border-[3px] border-[#0A2B6D] p-4 shadow-md text-center"
      style={{
        background: 'linear-gradient(165deg, #0096C7 0%, #56CFE1 35%, #F4E0B2 70%, #E6D5B8 100%)',
      }}
    >
      {burstEmoji && (
        <div className="pointer-events-none absolute right-8 top-4 z-30 flex animate-bounce items-center gap-1.5 rounded-full border-2 border-[#0A2B6D] bg-[#FFD166] px-3 py-1 text-sm font-extrabold text-[#0A2B6D] shadow-lg">
          <span className="text-xl">{burstEmoji}</span> +1 Shoreline Cheer!
        </div>
      )}

      {/* Centered Beach Scene Header */}
      <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-[#0A2B6D] bg-white px-4 py-3 text-center shadow-sm">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#005F73] px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-white">
            <UsersRound className="h-3.5 w-3.5" /> Demo · Not live data
          </span>
          <h3 className="font-editorial text-base sm:text-lg md:text-xl font-extrabold text-[#0A2B6D]">
            Shoreline recognition practice
          </h3>
        </div>
        <p
          className="mx-auto max-w-3xl text-center text-xs font-extrabold text-workspace-navy"
        >
          Interactive practice only — fictional staff and example readiness. No compliance records, team notifications or rewards are changed.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
          <Button variant="outline" onClick={() => setExpanded(false)}>Close demo</Button>
          <button
            type="button"
            onClick={() => setSoundMuted((m) => !m)}
            className={`inline-flex h-[34px] items-center gap-1.5 rounded-full border-2 border-[#0A2B6D] px-3.5 text-xs font-extrabold ${
              soundMuted
                ? 'bg-slate-100 text-[#0A2B6D]'
                : 'bg-[#FFD166] text-[#0A2B6D] shadow-2xs'
            }`}
          >
            {soundMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            {soundMuted ? 'Sound Muted' : 'Shoreline Audio: ON'}
          </button>

          <Button
            size="sm"
            onClick={completeAllTo100}
            className="h-[34px] rounded-full border-2 border-[#0A2B6D] bg-[#005F73] px-4 text-xs font-extrabold text-white hover:bg-[#0A2B6D]"
          >
            <Trophy className="h-3.5 w-3.5 text-[#FFD166]" /> Complete sample heatmap
          </Button>
        </div>
      </div>

      {/* Victory Banner */}
      {victoryOpen && (
        <div
          className="mt-3 relative overflow-hidden rounded-2xl border-2 border-[#0A2B6D] p-4 text-center text-white shadow-xl"
          style={{
            background: 'linear-gradient(125deg, #005F73 0%, #0A2B6D 38%, #5A00D6 72%, #FF2E9A 100%)',
          }}
        >
          <div className="flex flex-col items-center justify-center gap-2">
            <div className="flex items-center justify-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#FFD166]">
              <PartyPopper className="h-4 w-4" /> Practice celebration · {avgReadiness}% Readiness · {totalCheers} Team Cheers!
            </div>
            <h4 className="text-base sm:text-lg font-extrabold text-white">
              🏆 Custom Example Reward: {displayRewardTitle}
            </h4>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <Button
                size="sm"
                onClick={() => playShorelineVictoryFanfare(displayRewardTitle, 'Shoreline Grand Victory', soundMuted)}
                className="rounded-full border-2 border-white bg-[#FFD166] font-extrabold text-[#0A2B6D]"
              >
                <Volume2 className="h-3.5 w-3.5" /> Replay Fanfare
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setVictoryOpen(false)}
                className="rounded-full border-2 border-white bg-white/90 font-extrabold text-[#0A2B6D]"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="mt-3.5 grid grid-cols-1 gap-3.5 lg:grid-cols-12 items-stretch">
        {/* Left 7 Cols: Centered 16 Beach Heatmap Squares — 4-Column Grid So Full Staff Names & Areas Fit Cleanly */}
        <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl border-2 border-[#0A2B6D] bg-white/95 p-3.5 text-center">
          <div>
            <div className="mb-3 flex flex-col sm:flex-row items-center justify-between gap-2 rounded-2xl border-2 border-[#0A2B6D]/25 bg-[#FBF7EE] px-4 py-2 text-xs font-extrabold text-[#0A2B6D]">
              <span>🏖️ Sample Readiness Heatmap ({avgReadiness}% Avg)</span>
              <div className="flex items-center gap-1.5 text-[10.5px] font-extrabold text-[#0A2B6D]">
                <span className="rounded-full border border-[#0A2B6D] bg-[#E6D5B8] px-2.5 py-0.5">0% Sand</span>
                <span>→</span>
                <span className="rounded-full border border-[#0A2B6D] bg-[#005F73] px-2.5 py-0.5 text-white">100% Ocean</span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-stretch">
              {squares.map((sq) => {
                const st = heatmapSquareStyle(sq.pct);
                return (
                  <button
                    key={sq.id}
                    type="button"
                    onClick={() => cycleSquare(sq.id)}
                    style={st}
                    className="flex min-h-[68px] w-full flex-col items-center justify-between gap-1 rounded-xl border-2 border-[#0A2B6D] px-2.5 py-2 text-center shadow-2xs transition-transform hover:scale-[1.02]"
                    title={`${sq.staff} · ${sq.area}: ${sq.pct}%`}
                  >
                    <span className="w-full rounded-full bg-white/90 px-2 py-0.5 text-[10.5px] font-extrabold leading-tight text-[#0A2B6D]">
                      {sq.staff}
                    </span>
                    <span className="text-[10.5px] font-extrabold leading-tight">
                      {sq.area}
                    </span>
                    <span className="rounded-full border border-current/30 bg-workspace-navy/15 px-2 py-0.5 text-[10px] font-black leading-none">
                      {sq.pct}%
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-3 rounded-xl border-2 border-[#0A2B6D] bg-[#FBF7EE] p-2.5 text-center">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase text-[#0A2B6D]">
                <Gift className="h-3.5 w-3.5 text-[#5A00D6]" /> Example reward: <span className="text-[#5A00D6] underline">{displayRewardTitle}</span>
              </span>
              <div className="flex items-center gap-1">
                {SHORELINE_REWARDS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setRewardConfig((prev) => ({ ...prev, presetId: r.id }));
                      playHeatmapStepSound(80, soundMuted);
                    }}
                    aria-label={`Select example reward: ${r.title}`} title={r.title}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg border text-sm ${
                      rewardConfig.presetId === r.id
                        ? 'border-[#0A2B6D] bg-[#FFD166] ring-1 ring-[#0A2B6D]'
                        : 'border-[#0A2B6D]/30 bg-white'
                    }`}
                  >
                    {r.icon}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setEditingReward((v) => !v);
                    setCustomRewardDraft(rewardConfig.customTitle || '');
                  }}
                  className="inline-flex items-center gap-0.5 rounded-full border border-[#0A2B6D] bg-white px-2.5 py-0.5 text-[10px] font-extrabold text-[#0A2B6D] hover:bg-[#FFD166]"
                >
                  <Plus className="h-3 w-3" /> Custom
                </button>
              </div>
            </div>

            {editingReward && (
              <div className="mt-2 flex gap-1.5">
                <Input aria-label="Enter example reward"
                  value={customRewardDraft}
                  onChange={(e) => setCustomRewardDraft(e.target.value)}
                  placeholder="Enter example reward…"
                  className="h-7 border-[#0A2B6D] bg-white text-xs text-[#0A2B6D]"
                />
                <Button size="sm" onClick={saveCustomReward} className="h-7 px-2.5 text-xs font-extrabold">
                  Save
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Right 5 Cols: Fast-Cheer Beach Kudos */}
        <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl border-2 border-[#0A2B6D] bg-white/95 p-3.5 text-center">
          <div>
            <div className="mb-2.5 flex items-center justify-center gap-1.5 rounded-full border border-[#0A2B6D]/20 bg-[#FBF7EE] px-4 py-1 text-xs font-extrabold uppercase tracking-wide text-[#0A2B6D]">
              <Sparkles className="h-3.5 w-3.5 text-[#FF2E9A]" />
              <span>Practice Kudos Reactions</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {FAST_CHEERS.map((c) => (
                <button
                  key={c.emoji}
                  type="button"
                  onClick={() => sendFastCheer(c)}
                  className="flex flex-col items-center justify-center gap-1 rounded-2xl border-2 border-[#0A2B6D] bg-[#FBF7EE] p-2.5 text-center transition-transform hover:-translate-y-0.5 hover:bg-[#FFF3C4]"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#0A2B6D] bg-white text-xl shadow-2xs">
                    {c.emoji}
                  </span>
                  <div className="text-xs font-extrabold text-[#0A2B6D]">{c.label}</div>
                  <div className="text-[10px] font-bold text-[#5A00D6]">
                    {cheers[c.emoji]} cheers
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 flex flex-col sm:flex-row items-center justify-between gap-2 rounded-xl border border-[#0A2B6D] bg-[#F5F0FF] px-3 py-2 text-center text-[11px] font-extrabold text-[#0A2B6D]">
            <span className="break-words">{lastCheer}</span>
            <button
              type="button"
              onClick={() => triggerVictoryScreen('Shoreline Fast-Cheer Team Celebration')}
              className="shrink-0 rounded-full border border-[#0A2B6D] bg-[#FFD166] px-3 py-0.5 text-[10px] font-extrabold text-[#0A2B6D] hover:bg-white"
            >
              🎉 Celebrate
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}