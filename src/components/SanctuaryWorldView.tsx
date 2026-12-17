import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Crown,
  Eye,
  Flame,
  Layers,
  Lock,
  Maximize2,
  Minimize2,
  ShieldAlert,
  Sparkles,
  Star,
  Swords,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { isFullscreenActive, toggleLandscapeFullscreen } from '../utils/displayMode';
import { soundEngine } from '../audio/soundEngine';
import { getUnitRoleTag, HEROES, HERO_MAP, RARITY_COLORS } from '../data/roster';
import {
  formatCompactBuff,
  getTraitBannerOdds,
  getUnitBannerOdds,
  isAuthorizedAdminProfile,
  RARITY_WEIGHTS,
} from '../game/rules';
import {
  SanctuaryPodPhase,
  SanctuaryStageMode,
  SanctuaryWorldEngine,
} from '../game/three/SanctuaryWorldEngine';
import {
  GachaBanner,
  GachaPullResult,
  HeroId,
  PlayerProfile,
  Rarity,
  TraitGachaPullResult,
} from '../types/game';
import { TraitLogoIcon, UnitLayerLogos } from './LayerTraitIcons';
import { HeroAvatarIcon, UnitSpriteIcon } from './UnitSpriteIcon';

interface SanctuaryWorldViewProps {
  profile: PlayerProfile;
  initialTab: SanctuaryStageMode;
  muted: boolean;
  onToggleMute: () => void;
  onOpenAdmin: () => void;
  onBackToHub: () => void;
  onQuickBattle: () => void;
  onPull: (banner: GachaBanner, count: 1 | 10) => {
    ok: boolean;
    reason?: string;
    unitResults?: GachaPullResult[];
    traitResults?: TraitGachaPullResult[];
  };
  onSelectOrUnlockHero: (heroId: HeroId) => { ok: boolean; reason?: string };
}

const RARITY_ORDER: Record<Rarity, number> = {
  Common: 1,
  Rare: 2,
  Epic: 3,
  Legendary: 4,
  Mythic: 5,
};

const RARITY_GLOW_HEX: Record<Rarity, string> = {
  Common: '#10B981',
  Rare: '#3B82F6',
  Epic: '#8B5CF6',
  Legendary: '#F59E0B',
  Mythic: '#EC4899',
};

export const SanctuaryWorldView: React.FC<SanctuaryWorldViewProps> = ({
  profile,
  initialTab,
  muted,
  onToggleMute,
  onOpenAdmin,
  onBackToHub,
  onQuickBattle,
  onPull,
  onSelectOrUnlockHero,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SanctuaryWorldEngine | null>(null);
  const confettiRef = useRef<HTMLCanvasElement | null>(null);
  const timerRef = useRef<number | null>(null);

  const [tab, setTab] = useState<SanctuaryStageMode>(initialTab);
  const [phase, setPhase] = useState<SanctuaryPodPhase>('ready');
  const [unitResults, setUnitResults] = useState<GachaPullResult[]>([]);
  const [traitResults, setTraitResults] = useState<TraitGachaPullResult[]>([]);
  const [bestRarity, setBestRarity] = useState<Rarity>('Common');
  const [revealSkipped, setRevealSkipped] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewHeroId, setPreviewHeroId] = useState<HeroId>(profile.equippedHero);
  const [heroFeedback, setHeroFeedback] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(() => isFullscreenActive());
  const [showBannerModal, setShowBannerModal] = useState(true);
  const [bannerSubView, setBannerSubView] = useState<'pool' | 'rates'>('pool');

  const isAdmin = isAuthorizedAdminProfile(profile);

  useEffect(() => {
    const onFs = () => setIsFullscreen(isFullscreenActive());
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    setTab(initialTab);
    setPhase('ready');
    setErrorMsg(null);
    setShowBannerModal(initialTab !== 'heroes');
  }, [initialTab]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    const engine = new SanctuaryWorldEngine(container, tab, previewHeroId);
    engineRef.current = engine;
    const onResize = () => {
      engine.resize();
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      engine.dispose();
      engineRef.current = null;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setState(tab, phase, previewHeroId, bestRarity);
  }, [tab, phase, previewHeroId, bestRarity]);

  const spawnConfetti = (rarity: Rarity) => {
    const canvas = confettiRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.width = canvas.clientWidth || 640;
    canvas.height = canvas.clientHeight || 360;
    const col = RARITY_COLORS[rarity]?.beam || '#10B981';
    const pieces = Array.from({ length: 36 }, () => ({
      x: canvas.width / 2,
      y: canvas.height * 0.44,
      vx: (Math.random() - 0.5) * 11,
      vy: -Math.random() * 8 - 2,
      size: 4 + Math.random() * 5,
      color: Math.random() > 0.4 ? col : '#FDE047',
      life: 1,
    }));

    const step = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;
      for (const p of pieces) {
        if (p.life <= 0) continue;
        alive = true;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.28;
        p.life -= 0.026;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size);
      }
      ctx.globalAlpha = 1;
      if (alive) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  const activeBanner: GachaBanner = tab === 'traits' ? 'traits' : 'units';
  const cost1 = activeBanner === 'units' ? 100 : 120;
  const cost10 = activeBanner === 'units' ? 900 : 1080;

  const finishChargeToReveal = (highest: Rarity) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setPhase('revealed');
    soundEngine.playPodBurst(highest);
    spawnConfetti(highest);
  };

  const handlePull = (count: 1 | 10) => {
    setErrorMsg(null);
    const res = onPull(activeBanner, count);
    if (!res.ok) {
      setErrorMsg(res.reason || 'Not enough Golden Nectar');
      return;
    }
    setUnitResults(res.unitResults || []);
    setTraitResults(res.traitResults || []);
    setRevealSkipped(false);
    setPhase('charging');
    soundEngine.playPodDrop();

    const highest =
      activeBanner === 'units'
        ? (res.unitResults || []).reduce<Rarity>(
            (b, r) => (RARITY_ORDER[r.unit.rarity] > RARITY_ORDER[b] ? r.unit.rarity : b),
            'Common'
          )
        : (res.traitResults || []).reduce<Rarity>(
            (b, r) => (RARITY_ORDER[r.trait.rarity] > RARITY_ORDER[b] ? r.trait.rarity : b),
            'Common'
          );
    setBestRarity(highest);

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      finishChargeToReveal(highest);
    }, 360);
  };

  const handleHeroAction = (heroId: HeroId) => {
    setPreviewHeroId(heroId);
    const res = onSelectOrUnlockHero(heroId);
    if (!res.ok) {
      setHeroFeedback(res.reason || 'Cannot unlock hero');
      window.setTimeout(() => setHeroFeedback(null), 2600);
    } else {
      setHeroFeedback(null);
    }
  };

  const previewHero = HERO_MAP[previewHeroId] || HERO_MAP.jm;
  const totalResults = tab === 'units' ? unitResults.length : traitResults.length;

  const unitOddsList = useMemo(() => getUnitBannerOdds(), []);
  const traitOddsList = useMemo(() => getTraitBannerOdds(), []);
  const featuredUnits = useMemo(
    () => unitOddsList.filter((e) => e.unit.rarity === 'Mythic' || e.unit.rarity === 'Legendary').slice(0, 4),
    [unitOddsList]
  );
  const featuredTraits = useMemo(
    () => traitOddsList.filter((e) => e.trait.rarity === 'Mythic' || e.trait.rarity === 'Legendary').slice(0, 4),
    [traitOddsList]
  );

  return (
    <div
      data-testid="sanctuary-world-view"
      className="relative h-dvh w-screen overflow-hidden bg-slate-950"
    >
      {/* Dedicated 3D Sanctuary Temple World Canvas */}
      <div
        ref={mountRef}
        className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing"
      />
      <canvas
        ref={confettiRef}
        className="pointer-events-none absolute inset-0 z-10 h-full w-full"
      />

      {/* TOP HUD BAR: Adaptive Tokenized Hub-style pills */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex flex-nowrap items-center justify-between gap-2 px-2.5 pt-2 lg:px-4">
        {/* Top-Left HUD */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            data-testid="sanctuary-back-hub-btn"
            onClick={() => {
              soundEngine.playUiTap();
              onBackToHub();
            }}
            className="hud-pill hud-top-pill flex items-center gap-1.5 whitespace-nowrap px-3 font-extrabold hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-emerald-400 lg:h-4 lg:w-4" />
            <span>Hub Plaza</span>
          </button>

          <div className="hud-pill-world hud-top-pill hidden items-center gap-1.5 whitespace-nowrap px-3 sm:flex">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            <span className="font-display font-black text-white lg:text-[13px]">
              Sanctuary World
            </span>
            <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[8px] font-black leading-none text-slate-950">
              v16
            </span>
          </div>
        </div>

        {/* Top-Center Golden Nectar Pill */}
        <div className="pointer-events-auto hud-pill-nectar hud-top-pill flex items-center gap-1.5 px-3.5 lg:px-5">
          <Sparkles className="h-3.5 w-3.5 text-amber-100 lg:h-4 lg:w-4" />
          <span className="font-mono-num text-[12px] font-black text-white lg:text-[15px]">
            {profile.goldenNectar.toLocaleString()}
          </span>
        </div>

        {/* Top-Right HUD utility buttons */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              aria-label="Open Admin Console"
              title="Admin Console"
              className="hud-pill hud-top-icon flex items-center justify-center text-amber-300 hover:bg-slate-800"
            >
              <ShieldAlert className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            title={muted ? 'Unmute' : 'Mute'}
            className="hud-pill hud-top-icon flex items-center justify-center text-slate-200 hover:bg-slate-800"
          >
            {muted ? (
              <VolumeX className="h-3.5 w-3.5 text-rose-400 lg:h-4 lg:w-4" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-emerald-400 lg:h-4 lg:w-4" />
            )}
          </button>

          <button
            type="button"
            data-testid="enlarge-fullscreen-btn"
            onClick={async () => {
              const res = await toggleLandscapeFullscreen();
              setIsFullscreen(res.active);
            }}
            aria-label="Enlarge and switch to landscape"
            title="Fullscreen Landscape"
            className="hud-pill hud-top-icon flex items-center justify-center text-slate-200 hover:bg-slate-800"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5 text-emerald-400 lg:h-4 lg:w-4" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5 text-amber-300 lg:h-4 lg:w-4" />
            )}
          </button>
        </div>
      </header>

      {/* LEFT EDGE QUICK-WARP RAIL: Slim vertical 32x32px station warp buttons */}
      <nav
        aria-label="Sanctuary Quick Warp"
        className="pointer-events-auto fixed left-1.5 top-1/2 z-30 flex -translate-y-1/2 flex-col gap-1"
      >
        <button
          type="button"
          data-testid="sanctuary-warp-battle"
          onClick={onQuickBattle}
          title="Play Battle"
          aria-label="Play Battle"
          className="td-panel td-icon-32 flex items-center justify-center text-emerald-400 transition hover:bg-emerald-500/20 active:scale-95"
        >
          <Swords className="h-4 w-4" />
        </button>
        <button
          type="button"
          data-testid="sanctuary-warp-summon"
          onClick={() => {
            setTab('units');
            setPhase('ready');
            setShowBannerModal(true);
            soundEngine.playUiTap();
          }}
          title="Summon Unit Pods"
          aria-label="Summon Unit Pods"
          className={`td-panel td-icon-32 flex items-center justify-center transition active:scale-95 ${
            tab === 'units' && showBannerModal
              ? 'border-emerald-400 bg-emerald-500/25 text-emerald-300'
              : 'text-amber-300 hover:bg-slate-800'
          }`}
        >
          <Sparkles className="h-4 w-4" />
        </button>
        <button
          type="button"
          data-testid="sanctuary-warp-vault"
          onClick={() => {
            setShowBannerModal(false);
            setPhase('ready');
            soundEngine.playUiTap();
          }}
          title="3D Vault View"
          aria-label="3D Vault View"
          className={`td-panel td-icon-32 flex items-center justify-center transition active:scale-95 ${
            !showBannerModal && phase === 'ready'
              ? 'border-sky-400 bg-sky-500/25 text-sky-300'
              : 'text-sky-300 hover:bg-slate-800'
          }`}
        >
          <Layers className="h-4 w-4" />
        </button>
        <button
          type="button"
          data-testid="sanctuary-warp-traits"
          onClick={() => {
            setTab('traits');
            setPhase('ready');
            setShowBannerModal(true);
            soundEngine.playUiTap();
          }}
          title="Ancient Root Traits"
          aria-label="Ancient Root Traits"
          className={`td-panel td-icon-32 flex items-center justify-center transition active:scale-95 ${
            tab === 'traits' && showBannerModal
              ? 'border-violet-400 bg-violet-500/25 text-violet-300'
              : 'text-violet-300 hover:bg-slate-800'
          }`}
        >
          <Flame className="h-4 w-4" />
        </button>
      </nav>

      {/* CHARGING BEAT SKIP BUTTON */}
      {phase === 'charging' && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center">
          <div className="pointer-events-auto td-panel flex items-center gap-3 rounded-lg px-3 py-1.5">
            <span className="font-display text-xs font-black text-amber-300">
              Opening {tab === 'units' ? 'Golden Seed' : 'Ancient Root'} Pod...
            </span>
            <button
              type="button"
              data-testid="charging-skip-btn"
              onClick={() => finishChargeToReveal(bestRarity)}
              className="td-btn bg-slate-800 text-white hover:bg-slate-700"
            >
              Skip
            </button>
          </div>
        </div>
      )}

      {/* GARDEN TD STUDDED GACHA BANNER MODAL */}
      {tab !== 'heroes' && phase === 'ready' && showBannerModal && (
        <div
          data-testid="gacha-odds-board"
          onClick={() => setShowBannerModal(false)}
          className="gacha-overlay pointer-events-auto fixed inset-0 z-20 flex items-center justify-center p-2"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="gacha-modal flex flex-col overflow-hidden"
          >
            {/* Header Row */}
            <div className="gacha-header flex shrink-0 items-center justify-between gap-2 px-3 py-2 lg:px-4 lg:py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 border-slate-950 bg-amber-300 text-slate-950 lg:h-7 lg:w-7">
                  <Sparkles className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
                </span>
                <h2 className="ui-title-text font-display font-black leading-none text-slate-950">
                  {tab === 'units' ? 'Golden Seed Summon' : 'Ancient Root Summon'}
                </h2>
                <span className="rounded-md border-2 border-slate-950 bg-emerald-500 px-2 py-0.5 text-[9px] font-black leading-none text-white shadow-[0_2px_0_#14532d] lg:text-[11px]">
                  10x = Rare+ Guarantee
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  data-testid="toggle-rates-view-btn"
                  onClick={() =>
                    setBannerSubView((v) => (v === 'pool' ? 'rates' : 'pool'))
                  }
                  className={`td-btn flex items-center gap-1 ${
                    bannerSubView === 'rates'
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-sky-500 text-white hover:bg-sky-400'
                  }`}
                >
                  <span>{bannerSubView === 'pool' ? 'Rates' : 'Pool'}</span>
                </button>
                <button
                  type="button"
                  aria-label="Close summon modal"
                  onClick={() => setShowBannerModal(false)}
                  className="gtd-close-btn flex h-7 w-7 items-center justify-center hover:brightness-110"
                >
                  <X className="h-4 w-4 stroke-[3]" />
                </button>
              </div>
            </div>

            {/* Rarity Odds Strip */}
            <div className="gacha-odds-bar mx-2.5 mt-2 flex shrink-0 flex-wrap items-center justify-center gap-2 rounded-t-[8px] px-3 py-1 text-[9px] font-black lg:mx-3 lg:text-[10px]">
              {[...RARITY_WEIGHTS].reverse().map((rw, idx) => {
                const rc = RARITY_COLORS[rw.rarity] || RARITY_COLORS.Common;
                return (
                  <React.Fragment key={rw.rarity}>
                    {idx > 0 && <span className="text-slate-600">•</span>}
                    <span style={{ color: rc.border }} className="whitespace-nowrap">
                      {rw.rarity} {rw.weight}%
                    </span>
                  </React.Fragment>
                );
              })}
            </div>

            {/* Body Inside Dark Cutout Pit */}
            {bannerSubView === 'pool' ? (
              <div className="mx-2.5 mb-2 flex min-h-0 flex-1 flex-col gap-2 rounded-b-[8px] border-x-[2.5px] border-b-[2.5px] border-slate-950 bg-[#151b28] p-2.5 lg:mx-3">
                {/* Featured Mythic & Legendary Showcase */}
                <div className="shrink-0">
                  <div className="mb-1 flex items-center justify-between text-[9px] font-black text-slate-300 lg:text-[10px]">
                    <span className="text-amber-300">Featured Mythic &amp; Legendary Drops</span>
                    <span className="font-mono-num">
                      {tab === 'units'
                        ? `${unitOddsList.length} Total Units`
                        : `${traitOddsList.length} Total Traits`}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {tab === 'units'
                      ? featuredUnits.map((entry) => {
                          const u = entry.unit;
                          const rc = RARITY_COLORS[u.rarity] || RARITY_COLORS.Common;
                          const ownedStar = profile.unlockedUnits[String(u.id)] || 0;
                          return (
                            <div
                              key={u.id}
                              style={{
                                background: `linear-gradient(180deg, ${rc.bg} 0%, #111827 100%)`,
                                borderColor: '#0f172a',
                                boxShadow: `inset 0 0 0 1.5px ${rc.border}, 0 3px 0 #090d16`,
                              }}
                              className="gacha-featured-card flex items-center gap-1.5 px-2 py-1.5"
                            >
                              <UnitSpriteIcon unitId={u.id} size={28} />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-[10px] font-black leading-tight text-white">
                                  {u.name}
                                </p>
                                <div className="mt-0.5 flex items-center justify-between gap-1 text-[8.5px] font-black">
                                  <UnitLayerLogos unit={u} size={10} />
                                  <span className="font-mono-num text-lime-400">
                                    {entry.unitChancePct}%
                                  </span>
                                  <span className="text-amber-300">
                                    {ownedStar > 0 ? `${ownedStar}★` : 'NEW'}
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })
                      : featuredTraits.map((entry) => {
                          const t = entry.trait;
                          const rc = RARITY_COLORS[t.rarity] || RARITY_COLORS.Common;
                          const ownedStar = (profile.unlockedTraits || {})[t.id] || 0;
                          return (
                            <div
                              key={t.id}
                              style={{
                                background: `linear-gradient(180deg, ${rc.bg} 0%, #111827 100%)`,
                                borderColor: '#0f172a',
                                boxShadow: `inset 0 0 0 1.5px ${rc.border}, 0 3px 0 #090d16`,
                              }}
                              className="gacha-featured-card flex items-center gap-1.5 px-2 py-1.5"
                            >
                              <TraitLogoIcon traitId={t.id} size={24} />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-[10px] font-black leading-tight text-white">
                                  {t.name}
                                </p>
                                <p className="mt-0.5 truncate text-[8px] font-bold leading-tight text-sky-300">
                                  {formatCompactBuff(t.buffLabel)}
                                </p>
                                <p className="flex items-center justify-between text-[8.5px] font-black">
                                  <span className="font-mono-num text-lime-400">
                                    {entry.traitChancePct}%
                                  </span>
                                  <span className="text-amber-300">
                                    {ownedStar > 0 ? `${ownedStar}★` : 'NEW'}
                                  </span>
                                </p>
                              </div>
                            </div>
                          );
                        })}
                  </div>
                </div>

                {/* Scrollable Full Pool Mini-Grid */}
                <div className="gacha-pool-scroll min-h-0 flex-1 overflow-y-auto custom-scroll p-2">
                  <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                    {tab === 'units'
                      ? unitOddsList.map((entry) => {
                          const u = entry.unit;
                          const rc = RARITY_COLORS[u.rarity] || RARITY_COLORS.Common;
                          const tag = getUnitRoleTag(u);
                          const ownedStar = profile.unlockedUnits[String(u.id)] || 0;
                          return (
                            <div
                              key={u.id}
                              style={{
                                background: `linear-gradient(180deg, ${rc.bg} 0%, #111827 100%)`,
                                boxShadow: `inset 0 0 0 2px ${rc.border}, 0 3px 0 #090d16`,
                              }}
                              className="gacha-pool-card flex flex-col items-center justify-between px-1.5 py-1.5 text-center"
                            >
                              <div className="flex w-full items-center justify-between text-[8.5px] font-black">
                                <span style={{ color: rc.border }}>
                                  {u.rarity}
                                </span>
                                <span className="font-mono-num text-lime-300">
                                  {entry.unitChancePct}%
                                </span>
                              </div>
                              <UnitSpriteIcon unitId={u.id} size={26} />
                              <span className="mt-0.5 line-clamp-1 text-[9.5px] font-black leading-tight text-white">
                                {u.name}
                              </span>
                              <div className="mt-0.5 flex items-center justify-center gap-1 text-[8px] font-black leading-tight">
                                <span style={{ color: tag.accentHex }}>{tag.shortRole}</span>
                                <UnitLayerLogos unit={u} size={10} />
                                {ownedStar > 0 && (
                                  <span className="text-amber-300">{ownedStar}★</span>
                                )}
                              </div>
                            </div>
                          );
                        })
                      : traitOddsList.map((entry) => {
                          const t = entry.trait;
                          const rc = RARITY_COLORS[t.rarity] || RARITY_COLORS.Common;
                          const ownedStar = (profile.unlockedTraits || {})[t.id] || 0;
                          return (
                            <div
                              key={t.id}
                              style={{
                                background: `linear-gradient(180deg, ${rc.bg} 0%, #111827 100%)`,
                                boxShadow: `inset 0 0 0 2px ${rc.border}, 0 3px 0 #090d16`,
                              }}
                              className="gacha-pool-card flex flex-col items-center justify-between px-1.5 py-1.5 text-center"
                            >
                              <div className="flex w-full items-center justify-between text-[8.5px] font-black">
                                <span style={{ color: rc.border }}>
                                  {t.rarity}
                                </span>
                                <span className="font-mono-num text-lime-300">
                                  {entry.traitChancePct}%
                                </span>
                              </div>
                              <div className="my-0.5">
                                <TraitLogoIcon traitId={t.id} size={24} />
                              </div>
                              <span className="line-clamp-1 text-[9.5px] font-black leading-tight text-white">
                                {t.name}
                              </span>
                              <span className="mt-0.5 line-clamp-1 text-[8px] font-bold leading-tight text-sky-300">
                                {formatCompactBuff(t.buffLabel)}
                              </span>
                              <span className="text-[8px] font-black text-amber-300">
                                {ownedStar > 0 ? `${ownedStar}★ Owned` : 'Locked'}
                              </span>
                            </div>
                          );
                        })}
                  </div>
                </div>
              </div>
            ) : (
              /* Detailed Rates Breakdown */
              <div className="mx-2.5 mb-2 min-h-0 flex-1 overflow-y-auto rounded-b-[8px] border-x-[2.5px] border-b-[2.5px] border-slate-950 bg-[#151b28] custom-scroll p-3 lg:mx-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[...RARITY_WEIGHTS].reverse().map((rw) => {
                    const rc = RARITY_COLORS[rw.rarity] || RARITY_COLORS.Common;
                    const count =
                      tab === 'units'
                        ? unitOddsList.filter((u) => u.unit.rarity === rw.rarity).length
                        : traitOddsList.filter((t) => t.trait.rarity === rw.rarity).length;
                    const perItem = (rw.weight / Math.max(1, count)).toFixed(2);
                    return (
                      <div
                        key={rw.rarity}
                        style={{
                          background: `linear-gradient(180deg, ${rc.bg} 0%, #111827 100%)`,
                          boxShadow: `inset 0 0 0 2px ${rc.border}, 0 3px 0 #090d16`,
                        }}
                        className="gacha-featured-card flex items-center justify-between px-3 py-2"
                      >
                        <div>
                          <p style={{ color: rc.border }} className="text-[11px] font-black">
                            {rw.rarity}
                          </p>
                          <p className="text-[9px] text-slate-300">
                            {count} items in pool · {perItem}% each
                          </p>
                        </div>
                        <span className="font-mono-num text-[13px] font-black text-white">
                          {rw.weight}%
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-2.5 rounded-[8px] border-2 border-slate-950 bg-slate-900/95 px-3 py-2 text-[9px] font-bold text-slate-200">
                  10x Summon guarantees pull #10 upgrades Common into Rare or higher. Duplicate pulls star up owned units/traits up to 5★; 5★ duplicates refund Golden Nectar.
                </p>
              </div>
            )}

            {/* Footer Action Bar */}
            <div className="gacha-footer flex shrink-0 items-center justify-between gap-2 px-3 py-2 lg:px-4">
              <div className="min-w-0 text-[9.5px] font-black lg:text-[11px]">
                {errorMsg ? (
                  <span className="text-rose-700">{errorMsg}</span>
                ) : (
                  <span className="text-slate-800">
                    Guaranteed Rare+ on 10x · All {tab === 'units' ? unitOddsList.length : traitOddsList.length} drops shown
                  </span>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  data-testid="sanctuary-pull-1x"
                  onClick={() => handlePull(1)}
                  className="hud-cta-play td-btn flex items-center gap-1.5 whitespace-nowrap !rounded-[8px]"
                >
                  <span>Summon 1</span>
                  <span className="font-mono-num text-amber-200">({cost1})</span>
                </button>
                <button
                  type="button"
                  data-testid="sanctuary-pull-10x"
                  onClick={() => handlePull(10)}
                  className="hud-cta-play td-btn flex items-center gap-1.5 whitespace-nowrap !rounded-[8px]"
                >
                  <span>Summon 10</span>
                  <span className="font-mono-num text-amber-200">({cost10})</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* GARDEN TD STUDDED 5x2 10x GACHA REVEAL MODAL */}
      {tab !== 'heroes' && phase === 'revealed' && (
        <div
          data-testid="gacha-reveal-modal"
          className="gacha-overlay pointer-events-auto fixed inset-0 z-30 flex items-center justify-center p-2"
        >
          <div className="gacha-reveal-modal flex flex-col overflow-hidden">
            {/* Top Header Bar */}
            <div className="gacha-header flex shrink-0 items-center justify-between gap-2 px-3 py-2 lg:px-4 lg:py-2.5">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 border-slate-950 bg-amber-300 text-slate-950">
                  <Sparkles className="h-3.5 w-3.5" />
                </span>
                <h2 className="ui-title-text font-display font-black leading-none text-slate-950">
                  {tab === 'units' ? 'Golden Seed Reveal' : 'Ancient Root Reveal'}
                </h2>
                <span className="font-mono-num rounded-md border-2 border-slate-950 bg-amber-300 px-2 py-0.5 text-[9px] font-black text-slate-950 lg:text-[11px]">
                  {totalResults}x Pull · Best: {bestRarity}
                </span>
              </div>

              <button
                type="button"
                data-testid="reveal-skip-btn"
                onClick={() => setRevealSkipped(true)}
                className="td-btn flex items-center gap-1 bg-sky-500 text-white hover:bg-sky-400"
              >
                <Zap className="h-3 w-3 text-amber-200" />
                <span>{revealSkipped ? 'Revealed' : 'Skip'}</span>
              </button>
            </div>

            {/* 5x2 Responsive Brick Reveal Pit */}
            <div className="mx-2.5 my-2 min-h-0 flex-1 overflow-y-auto rounded-[8px] border-[2.5px] border-slate-950 bg-[#151b28] custom-scroll p-2.5 lg:mx-3">
              <div
                data-testid="gacha-reveal-grid"
                className={`gacha-reveal-grid ${
                  totalResults === 1
                    ? 'gacha-reveal-grid--single'
                    : 'gacha-reveal-grid--ten'
                }`}
              >
                {tab === 'units'
                  ? unitResults.map((r, idx) => {
                      const rc = RARITY_COLORS[r.unit.rarity] || RARITY_COLORS.Common;
                      const glow = RARITY_GLOW_HEX[r.unit.rarity] || '#10B981';
                      const tag = getUnitRoleTag(r.unit);
                      return (
                        <div
                          key={`${r.unit.id}-${idx}`}
                          data-testid={`reveal-card-${idx}`}
                          style={{
                            background: `linear-gradient(180deg, ${rc.bg} 0%, #111827 100%)`,
                            borderColor: '#0f172a',
                            boxShadow: `inset 0 0 0 2px ${glow}, 0 4px 0 #090d16`,
                            animationDelay: revealSkipped ? '0ms' : `${idx * 40}ms`,
                          }}
                          className={`gacha-reveal-card ${
                            revealSkipped ? 'animate-reveal-instant' : 'animate-reveal-pop'
                          }`}
                        >
                          {r.isNew && (
                            <span className="absolute right-1 top-1 rounded border border-slate-950 bg-rose-500 px-1 py-0.5 text-[7px] font-black leading-none text-white">
                              NEW
                            </span>
                          )}
                          <div className="mt-0.5 flex flex-1 items-center justify-center">
                            <UnitSpriteIcon unitId={r.unit.id} size={36} />
                          </div>
                          <div className="w-full space-y-0.5">
                            <p className="line-clamp-1 text-[10px] font-black leading-tight text-white">
                              {r.unit.name}
                            </p>
                            <div className="flex items-center justify-center gap-1 text-[8px] font-extrabold leading-none">
                              <span style={{ color: tag.accentHex }}>{tag.shortRole}</span>
                              <UnitLayerLogos unit={r.unit} size={11} />
                            </div>
                            <p className="flex items-center justify-center gap-1 text-[9px] font-extrabold leading-none">
                              <span style={{ color: rc.border }}>{r.unit.rarity}</span>
                              <span className="flex items-center text-amber-300">
                                {r.newStarLevel}
                                <Star className="ml-0.5 h-2.5 w-2.5 fill-amber-300" />
                              </span>
                            </p>
                          </div>
                        </div>
                      );
                    })
                  : traitResults.map((r, idx) => {
                      const rc = RARITY_COLORS[r.trait.rarity] || RARITY_COLORS.Common;
                      const glow = RARITY_GLOW_HEX[r.trait.rarity] || '#10B981';
                      return (
                        <div
                          key={`${r.trait.id}-${idx}`}
                          data-testid={`reveal-card-${idx}`}
                          style={{
                            background: `linear-gradient(180deg, ${rc.bg} 0%, #111827 100%)`,
                            borderColor: '#0f172a',
                            boxShadow: `inset 0 0 0 2px ${glow}, 0 4px 0 #090d16`,
                            animationDelay: revealSkipped ? '0ms' : `${idx * 40}ms`,
                          }}
                          className={`gacha-reveal-card ${
                            revealSkipped ? 'animate-reveal-instant' : 'animate-reveal-pop'
                          }`}
                        >
                          {r.isNew && (
                            <span className="absolute right-1 top-1 rounded border border-slate-950 bg-rose-500 px-1 py-0.5 text-[7px] font-black leading-none text-white">
                              NEW
                            </span>
                          )}
                          <div className="mt-0.5 flex flex-1 items-center justify-center">
                            <TraitLogoIcon traitId={r.trait.id} size={34} />
                          </div>
                          <div className="w-full space-y-0.5">
                            <p className="line-clamp-1 text-[10px] font-black leading-tight text-white">
                              {r.trait.name}
                            </p>
                            <p className="line-clamp-1 text-[8px] font-bold leading-tight text-sky-300">
                              {formatCompactBuff(r.trait.buffLabel)}
                            </p>
                            <p className="flex items-center justify-center gap-1 text-[9px] font-extrabold leading-none">
                              <span style={{ color: rc.border }}>{r.trait.rarity}</span>
                              <span className="text-amber-300">{r.newStarLevel}★</span>
                            </p>
                          </div>
                        </div>
                      );
                    })}
              </div>
            </div>

            {/* Bottom Action Bar */}
            <div className="gacha-footer flex shrink-0 items-center justify-between gap-2 px-3 py-2 lg:px-4">
              <button
                type="button"
                data-testid="reveal-confirm-btn"
                onClick={() => setPhase('ready')}
                className="gtd-close-btn td-btn hover:brightness-110"
              >
                Confirm / Close
              </button>

              {errorMsg && <span className="text-[9px] font-black text-rose-700">{errorMsg}</span>}

              <button
                type="button"
                data-testid="reveal-again-btn"
                onClick={() => handlePull(10)}
                className="hud-cta-play td-btn flex items-center gap-1 !rounded-[8px]"
              >
                <Sparkles className="h-3 w-3" />
                <span>Summon 10x Again</span>
                <span className="font-mono-num text-amber-200">({cost10})</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HERO SELECTOR STRIP (Centered neatly above flush bottom dock, keeping 3D hero open!) */}
      {tab === 'heroes' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[44px] z-20 flex flex-col items-center gap-1 px-2">
          {heroFeedback && (
            <div className="pointer-events-auto rounded-[7px] bg-rose-600 px-2.5 py-1 text-[10px] font-black text-white shadow">
              {heroFeedback}
            </div>
          )}
          <div className="pointer-events-auto td-panel flex w-[min(78vw,700px)] flex-col gap-1 rounded-[9px] p-1.5">
            <div className="flex items-center justify-between gap-2 px-1 text-[10px]">
              <span className="font-display font-black text-white">
                {previewHero.name} · <span className="text-emerald-300">{previewHero.activeSkillName}</span>
              </span>
              <span className="text-[9px] font-semibold text-slate-300">
                {formatCompactBuff(previewHero.passiveDesc)}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {HEROES.map((h) => {
                const unlocked = profile.unlockedHeroes.includes(h.id);
                const equipped = profile.equippedHero === h.id;
                const activePreview = previewHeroId === h.id;
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => handleHeroAction(h.id)}
                    className={`flex items-center justify-between gap-1.5 rounded-[7px] border px-2 py-1 text-left transition ${
                      equipped
                        ? 'border-emerald-400 bg-emerald-950/60'
                        : activePreview
                        ? 'border-amber-400 bg-slate-800/95'
                        : 'border-slate-700 bg-slate-900/90 hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <HeroAvatarIcon heroId={h.id} size={22} />
                      <div className="min-w-0">
                        <p className="text-[10px] font-black leading-tight text-white">{h.name}</p>
                        <p className="text-[8px] font-bold leading-tight text-amber-300">
                          {equipped ? 'Equipped' : unlocked ? 'Equip' : `${h.unlockCostNectar.toLocaleString()}`}
                        </p>
                      </div>
                    </div>
                    {!unlocked && <Lock className="h-3 w-3 shrink-0 text-amber-400" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* FLUSH BOTTOM DOCK: Adaptive height for Phone and Desktop */}
      <footer className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex min-h-[40px] items-center justify-between gap-2 px-2 pb-1.5 lg:min-h-[52px] lg:px-4 lg:pb-2.5">
        {errorMsg && !showBannerModal && phase === 'ready' && (
          <div className="pointer-events-auto fixed bottom-12 left-1/2 -translate-x-1/2 rounded-[7px] bg-rose-600 px-2.5 py-1 text-[10px] font-black text-white shadow lg:bottom-16 lg:text-[12px]">
            {errorMsg}
          </div>
        )}

        {/* Bottom-Left/Center Compact Tab Strip */}
        <div className="pointer-events-auto td-panel flex items-center gap-1 rounded-[8px] p-1">
          <button
            type="button"
            onClick={() => {
              setTab('units');
              setPhase('ready');
              setShowBannerModal(true);
            }}
            className={`td-btn whitespace-nowrap transition ${
              tab === 'units'
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700'
            }`}
          >
            Unit Pods
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('traits');
              setPhase('ready');
              setShowBannerModal(true);
            }}
            className={`td-btn whitespace-nowrap transition ${
              tab === 'traits'
                ? 'bg-violet-500 text-white'
                : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700'
            }`}
          >
            Trait Pods
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('heroes');
              setPhase('ready');
              setShowBannerModal(false);
            }}
            className={`td-btn flex items-center gap-1 whitespace-nowrap transition ${
              tab === 'heroes'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <Crown className="h-3 w-3 shrink-0" />
            <span>Heroes</span>
          </button>
        </div>

        {/* Bottom-Right Compact [3D Vault] & Quick Summon Actions */}
        <div className="pointer-events-auto td-panel flex items-center gap-1 rounded-[8px] p-1">
          {tab !== 'heroes' ? (
            <>
              {!showBannerModal && phase === 'ready' && (
                <>
                  <button
                    type="button"
                    data-testid="sanctuary-pull-1x"
                    onClick={() => handlePull(1)}
                    className="td-btn flex items-center gap-1 whitespace-nowrap bg-slate-800 text-white hover:bg-slate-700"
                  >
                    <span>Buy 1</span>
                    <span className="font-mono-num text-amber-300">({cost1})</span>
                  </button>
                  <button
                    type="button"
                    data-testid="sanctuary-pull-10x"
                    onClick={() => handlePull(10)}
                    className="td-btn flex items-center gap-1 whitespace-nowrap bg-lime-500 text-slate-950 hover:bg-lime-400"
                  >
                    <span>Buy 10</span>
                    <span className="font-mono-num">({cost10})</span>
                  </button>
                </>
              )}
              <button
                type="button"
                data-testid="toggle-odds-board-btn"
                onClick={() => {
                  setPhase('ready');
                  setShowBannerModal((v) => !v);
                }}
                className="td-btn flex items-center gap-1 whitespace-nowrap bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/50 hover:bg-sky-500/30"
              >
                <Eye className="h-3 w-3 shrink-0" />
                <span>{showBannerModal ? '3D Vault' : 'Open Pool'}</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onBackToHub}
              className="td-btn whitespace-nowrap bg-emerald-500 text-slate-950 hover:bg-emerald-400"
            >
              Return to Hub Plaza
            </button>
          )}
        </div>
      </footer>
    </div>
  );
};
