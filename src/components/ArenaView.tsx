import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Camera,
  ChevronLeft,
  ChevronRight,
  ChevronsUp,
  Clock,
  Crosshair,
  Droplets,
  FastForward,
  Layers,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Shield,
  ShieldAlert,
  Sparkles,
  Star,
  Swords,
  Trash2,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { getUnitRoleTag, HERO_MAP, RARITY_COLORS, UNITS, UNIT_MAP } from '../data/roster';
import { MAPS } from '../game/maps';
import {
  computeMatchNectarReward,
  computeSeasonRewardBreakdown,
  computeTowerPlacementCost,
  getDefenderRarityCap,
  getSummonerPassiveDewRate,
  MAX_DEFENDERS,
  SeasonRewardBreakdown,
  SUMMONER_TRAIT_COST,
  SUMMONER_TRAIT_ORDER,
  SUMMONER_TRAITS,
} from '../game/rules';
import { ThreeArenaEngine } from '../game/three/ThreeArenaEngine';
import {
  finishOrAbortMatch,
  sendMatchActionEvent,
  subscribeMatchEvents,
  subscribeMatchRoom,
  syncMatchHeroState,
} from '../services/firebaseClient';
import {
  AdminSettings,
  CameraMode,
  Difficulty,
  GameMode,
  HeroId,
  HudSnapshot,
  MapId,
  MultiplayerMatch,
  UnitCategory,
} from '../types/game';
import { isFullscreenActive, toggleLandscapeFullscreen } from '../utils/displayMode';
import { UnitLayerLogos } from './LayerTraitIcons';
import { HeroAvatarIcon, UnitSpriteIcon } from './UnitSpriteIcon';

interface ArenaViewProps {
  mapId: MapId;
  mode: GameMode;
  difficulty: Difficulty;
  seasonStageNumber?: number;
  deck: number[];
  unitStars: Record<string, number>;
  unitAscensions?: Record<string, number>;
  permanentTraitLevels?: Record<string, number>;
  crownRelicUnlocked?: boolean;
  seasonFirstClears?: number[];
  heroId: HeroId;
  petId: string;
  traitId: string | null;
  traitStar: number;
  onlineMatch?: MultiplayerMatch | null;
  currentUid?: string;
  skipIntro?: boolean;
  isAdmin: boolean;
  adminSettings: AdminSettings;
  muted: boolean;
  onToggleMute: () => void;
  onOpenAdmin: () => void;
  onRegisterEngine: (engine: ThreeArenaEngine | null) => void;
  onMatchStateChange: (state: 'playing' | 'paused' | 'gameover', phase?: string, hasBoss?: boolean) => void;
  onMatchFinish: (won: boolean, nectarEarned: number) => void;
  onReturnToLobby: () => void;
}

const CAMERA_CYCLE: CameraMode[] = ['roblox_3p', 'angled_25d', 'top_2d'];
const CAMERA_LABELS: Record<CameraMode, string> = {
  roblox_3p: '3P Cam',
  angled_25d: '2.5D Cam',
  top_2d: 'Top Cam',
};

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export const ArenaView: React.FC<ArenaViewProps> = ({
  mapId,
  mode,
  difficulty,
  seasonStageNumber,
  deck,
  unitStars,
  unitAscensions,
  permanentTraitLevels,
  crownRelicUnlocked,
  seasonFirstClears,
  heroId,
  petId,
  traitId,
  traitStar,
  onlineMatch = null,
  currentUid = '',
  skipIntro,
  isAdmin,
  adminSettings,
  muted,
  onToggleMute,
  onOpenAdmin,
  onRegisterEngine,
  onMatchStateChange,
  onMatchFinish,
  onReturnToLobby,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ThreeArenaEngine | null>(null);
  const adminRef = useRef<AdminSettings>(adminSettings);
  adminRef.current = adminSettings;

  const [matchNonce, setMatchNonce] = useState(0);
  const [selectedUnitId, setSelectedUnitId] = useState<number>(deck[0] || 1);
  const [cameraMode, setCameraMode] = useState<CameraMode>('roblox_3p');
  const [paused, setPaused] = useState(false);
  const [unitsPanelOpen, setUnitsPanelOpen] = useState(false);
  const [unitsPage, setUnitsPage] = useState(0);
  const [sandboxSide, setSandboxSide] = useState<1 | 2>(1);
  const [sandboxPaletteOpen, setSandboxPaletteOpen] = useState(false);
  const [sandboxCatFilter, setSandboxCatFilter] = useState<UnitCategory | 'all'>('all');
  const [isShortViewport, setIsShortViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight < 520 : false
  );
  const [toast, setToast] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(() => isFullscreenActive());
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [endSummary, setEndSummary] = useState<{
    won: boolean;
    nectar: number;
    breakdown?: SeasonRewardBreakdown;
    snapshot: HudSnapshot;
  } | null>(null);

  // Pointer drag vs tap tracking for Roblox 3P orbit & placement
  const dragState = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  }>({ active: false, pointerId: -1, startX: 0, startY: 0, lastX: 0, lastY: 0, moved: false });
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchDistRef = useRef<number | null>(null);

  // Compact touch thumbstick tracking
  const stickRef = useRef<HTMLDivElement | null>(null);
  const [stickOffset, setStickOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const stickPointerId = useRef<number | null>(null);

  const selectedUnitRef = useRef<number>(selectedUnitId);
  selectedUnitRef.current = selectedUnitId;

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2200);
  };

  const isOnlinePvp = Boolean(onlineMatch && mode === 'online_pvp');
  const isHost = onlineMatch ? onlineMatch.hostUid === currentUid : true;
  const localPlayerName = onlineMatch
    ? isHost
      ? onlineMatch.hostName
      : onlineMatch.guestName
    : 'YOU';
  const opponentName = onlineMatch
    ? isHost
      ? onlineMatch.guestName
      : onlineMatch.hostName
    : 'FOE';
  const opponentUid = onlineMatch
    ? isHost
      ? onlineMatch.guestUid
      : onlineMatch.hostUid
    : '';

  useEffect(() => {
    const container = containerRef.current;
    const overlayCanvas = overlayCanvasRef.current;
    if (!container || !overlayCanvas) return;

    setPaused(false);
    setEndSummary(null);
    setSandboxSide(1);
    setSandboxPaletteOpen(false);
    onMatchStateChange('playing', 'sprout', false);

    const engine = new ThreeArenaEngine(
      container,
      overlayCanvas,
      {
        mapId,
        mode,
        difficulty,
        seasonStageNumber,
        p1Deck: deck,
        p1UnitStars: unitStars,
        p1UnitAscensions: unitAscensions,
        p1PermanentTraitLevels: permanentTraitLevels,
        p1CrownRelicUnlocked: crownRelicUnlocked,
        p1HeroId: heroId,
        p1PetId: petId,
        p1TraitId: traitId,
        p1TraitStar: traitStar,
        skipIntro: Boolean(skipIntro || matchNonce > 0),
        ...(onlineMatch
          ? {
              p1Name: localPlayerName,
              p2Name: opponentName,
              p2Deck: isHost ? onlineMatch.guestDeck : onlineMatch.hostDeck,
              p2UnitStars: isHost ? onlineMatch.guestUnitStars : onlineMatch.hostUnitStars,
              p2HeroId: isHost ? onlineMatch.guestHeroId : onlineMatch.hostHeroId,
              p2PetId: isHost ? onlineMatch.guestPetId : onlineMatch.hostPetId,
              p2TraitId: (isHost ? onlineMatch.guestTraitId : onlineMatch.hostTraitId) || null,
              p2TraitStar: 1,
              onLocalMatchAction: (ev) => {
                void sendMatchActionEvent(onlineMatch.id, ev);
              },
            }
          : {}),
      },
      cameraMode,
      () => adminRef.current,
      (snap: HudSnapshot) => {
        setHud(snap);
        if (!snap.winner) {
          onMatchStateChange(
            'playing',
            snap.phase,
            Boolean(snap.activeBossName)
          );
        }
      },
      (winner: 1 | 2, snap: HudSnapshot) => {
        const won = winner === 1;
        const alreadyCleared = Boolean(
          seasonStageNumber && seasonFirstClears?.includes(seasonStageNumber)
        );
        const breakdown = seasonStageNumber
          ? computeSeasonRewardBreakdown(seasonStageNumber, won, alreadyCleared)
          : undefined;
        const nectar = breakdown
          ? breakdown.totalNectar
          : computeMatchNectarReward(won, mode, difficulty, seasonStageNumber, alreadyCleared);
        setEndSummary({ won, nectar, breakdown, snapshot: snap });
        onMatchStateChange('gameover');
        onMatchFinish(won, nectar);
        if (onlineMatch && currentUid) {
          void finishOrAbortMatch(onlineMatch.id, 'finished', won ? currentUid : opponentUid);
        }
      }
    );

    engineRef.current = engine;
    onRegisterEngine(engine);

    const onResize = () => engine.resize();
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      engine.dispose();
      engineRef.current = null;
      onRegisterEngine(null);
    };
  }, [mapId, mode, difficulty, seasonStageNumber, heroId, petId, traitId, traitStar, matchNonce, onlineMatch?.id]);

  // Real-time PvP subscriptions (Room pose/HP/status + Action Event stream + periodic Hero sync)
  useEffect(() => {
    if (!onlineMatch || !isOnlinePvp || !currentUid) return;
    const matchId = onlineMatch.id;

    const unsubRoom = subscribeMatchRoom(matchId, (room) => {
      const engine = engineRef.current;
      if (!engine) return;
      const rx = isHost ? room.guestHeroX : room.hostHeroX;
      const rz = isHost ? room.guestHeroZ : room.hostHeroZ;
      engine.setRemoteHeroPose(rx, rz);

      if (!isHost) {
        engine.syncAuthoritativeHpFromHost(room.guestHp, room.hostHp);
      }

      if (room.status === 'finished' || room.status === 'aborted') {
        const won = room.winnerUid ? room.winnerUid === currentUid : true;
        engine.forceFinishFromRemote(won ? 1 : 2);
      }
    });

    const unsubEvents = subscribeMatchEvents(matchId, (events) => {
      const engine = engineRef.current;
      if (!engine) return;
      for (const ev of events) {
        if (ev.senderUid !== currentUid) {
          engine.applyRemoteMatchAction(ev);
        }
      }
    });

    const syncTimer = window.setInterval(() => {
      const engine = engineRef.current;
      if (!engine) return;
      const st = engine.getMatchSyncState();
      if (st.winner) return;
      void syncMatchHeroState(
        matchId,
        isHost,
        st.heroX,
        st.heroZ,
        isHost ? st.p1Hp : undefined,
        isHost ? st.p2Hp : undefined
      );
    }, 1400);

    return () => {
      unsubRoom();
      unsubEvents();
      window.clearInterval(syncTimer);
    };
  }, [onlineMatch?.id, isOnlinePvp, isHost, currentUid]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(isFullscreenActive());
    const onViewportResize = () => setIsShortViewport(window.innerHeight < 520);
    document.addEventListener('fullscreenchange', onFs);
    window.addEventListener('resize', onViewportResize);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      window.removeEventListener('resize', onViewportResize);
    };
  }, []);

  // Keyboard bindings & window blur input clearing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;
      if (endSummary) return;

      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        setPaused((prev) => {
          const next = !prev;
          engine.setPaused(next);
          onMatchStateChange(next ? 'paused' : 'playing');
          return next;
        });
        return;
      }

      if (paused) return;

      if (e.code === 'KeyM') {
        onToggleMute();
        return;
      }

      if (e.code === 'KeyC') {
        setCameraMode((prev) => {
          const next = CAMERA_CYCLE[(CAMERA_CYCLE.indexOf(prev) + 1) % CAMERA_CYCLE.length];
          engine.setCameraMode(next);
          return next;
        });
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        engine.triggerJump();
        return;
      }

      if (e.code === 'KeyQ') {
        const ok = engine.triggerHeroAbility();
        if (!ok) showToast('Ability cooling down');
        return;
      }

      if (e.code === 'KeyE') {
        const res = engine.placeUnitNearHero(selectedUnitRef.current);
        if (!res.ok && res.reason) showToast(res.reason);
        return;
      }

      if (e.key >= '1' && e.key <= '6') {
        const idx = Number(e.key) - 1;
        if (deck[idx]) setSelectedUnitId(deck[idx]);
        return;
      }

      engine.setKeyHeld(e.code, true);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      engineRef.current?.setKeyHeld(e.code, false);
    };

    const onBlur = () => {
      engineRef.current?.clearAllHeldInputs();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [deck, paused, endSummary, onMatchStateChange, onToggleMute]);

  const togglePause = () => {
    const engine = engineRef.current;
    if (!engine || endSummary) return;
    setPaused((prev) => {
      const next = !prev;
      engine.setPaused(next);
      onMatchStateChange(next ? 'paused' : 'playing');
      return next;
    });
  };

  const cycleCamera = () => {
    const next = CAMERA_CYCLE[(CAMERA_CYCLE.indexOf(cameraMode) + 1) % CAMERA_CYCLE.length];
    setCameraMode(next);
    engineRef.current?.setCameraMode(next);
  };

  const toggleFullscreen = async () => {
    const res = await toggleLandscapeFullscreen();
    setIsFullscreen(res.active);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointersRef.current.size >= 2) {
      dragState.current.active = false;
      dragState.current.moved = true;
      const pts = Array.from(activePointersRef.current.values());
      pinchDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    } else {
      pinchDistRef.current = null;
      dragState.current = {
        active: true,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        moved: false,
      };
    }
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore synthetic or expired pointer id
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const engine = engineRef.current;
    if (!engine) return;
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (activePointersRef.current.size >= 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (pinchDistRef.current !== null && cameraMode === 'roblox_3p') {
        engine.zoomCamera((pinchDistRef.current - dist) * 0.045);
      }
      pinchDistRef.current = dist;
      return;
    }

    const d = dragState.current;
    if (d.active && d.pointerId === e.pointerId) {
      const dx = e.clientX - d.lastX;
      const dy = e.clientY - d.lastY;
      d.lastX = e.clientX;
      d.lastY = e.clientY;
      if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) >= 6) {
        d.moved = true;
      }
      if (d.moved && cameraMode === 'roblox_3p') {
        engine.orbitCamera(-dx * 0.007, dy * 0.005);
      }
    } else if (!paused && !endSummary) {
      engine.previewPlacement(selectedUnitId, e.clientX, e.clientY);
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchDistRef.current = null;
    }
    const engine = engineRef.current;
    const d = dragState.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    d.active = false;
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture?.(e.pointerId);
      }
    } catch {
      // ignore
    }
    if (!d.moved && engine && !paused && !endSummary) {
      const res = engine.handleTapAtScreenPoint(e.clientX, e.clientY, selectedUnitId);
      if (res.action === 'blocked' && res.message) {
        showToast(res.message);
      }
    }
  };

  // Virtual thumbstick handlers
  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.38;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR && dist > 0) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setStickOffset({ x: dx, y: dy });
    engineRef.current?.setTouchMoveVector(dx / maxR, dy / maxR);
  };

  const heroDef = HERO_MAP[heroId] || HERO_MAP.jm;
  const p1HpPct = hud ? Math.max(0, Math.min(100, (hud.p1Hp / hud.p1MaxHp) * 100)) : 100;
  const p2HpPct = hud ? Math.max(0, Math.min(100, (hud.p2Hp / hud.p2MaxHp) * 100)) : 100;
  const inspected = hud?.inspectedTower || null;
  const inspectedUnit = inspected ? UNIT_MAP[inspected.unitId] : null;
  const p1Towers = hud?.p1Towers || [];
  const p1Dew = hud?.p1Dew || 0;
  const isSandbox = mode === 'sandbox';
  const affordableUpgradeCount = p1Towers.filter((t) => {
    const tu = UNIT_MAP[t.unitId];
    if (tu?.category === 'summoner') {
      return (
        (t.hpUpgradeCost !== null && t.hpUpgradeCost !== undefined && p1Dew >= t.hpUpgradeCost) ||
        (t.speedUpgradeCost !== null && t.speedUpgradeCost !== undefined && p1Dew >= t.speedUpgradeCost)
      );
    }
    return t.upgradeCost !== null && p1Dew >= t.upgradeCost;
  }).length;
  const unitsPerPage = isShortViewport ? 2 : 3;
  const unitsTotalPages = Math.max(1, Math.ceil(p1Towers.length / unitsPerPage));
  const safeUnitsPage = Math.min(unitsPage, unitsTotalPages - 1);
  const visibleTowers = p1Towers.slice(
    safeUnitsPage * unitsPerPage,
    (safeUnitsPage + 1) * unitsPerPage
  );
  const sandboxUnitsList =
    sandboxCatFilter === 'all' ? UNITS : UNITS.filter((u) => u.category === sandboxCatFilter);
  const activeSelectedUnit = UNIT_MAP[selectedUnitId];

  return (
    <div
      data-testid="arena-root"
      data-p1-towers={hud?.p1TowerCounts.total ?? 0}
      data-p2-towers={hud?.p2TowerCounts.total ?? 0}
      data-match-time={Math.floor(hud?.matchTime || 0)}
      className="relative h-dvh w-screen overflow-hidden bg-slate-950"
    >
      {/* 3D WebGL & 2D Overlay Mount */}
      <div
        ref={containerRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        onPointerLeave={() => engineRef.current?.clearPreview()}
        onWheel={(e) => engineRef.current?.zoomCamera(e.deltaY * 0.012)}
        className="absolute inset-0 h-full w-full touch-none"
      />
      <canvas
        ref={overlayCanvasRef}
        className="pointer-events-none absolute inset-0 z-10 h-full w-full"
      />

      {/* Non-blocking Cutscene Letterbox Overlay */}
      {hud?.cutscene.active && (
        <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between">
          <div className="h-10 w-full bg-slate-950/90 sm:h-12" />
          <div className="flex flex-col items-center px-4 text-center">
            <span
              style={{ borderColor: hud.cutscene.accentColor, color: hud.cutscene.accentColor }}
              className="rounded-full border bg-slate-950/90 px-3 py-1 text-[10px] font-black uppercase tracking-widest"
            >
              {hud.cutscene.kind === 'boss' ? 'Symmetrical Boss Alert' : MAPS[mapId].name}
            </span>
            <h2 className="text-stroke-dark mt-2 font-display text-2xl font-black text-white sm:text-4xl">
              {hud.cutscene.title}
            </h2>
            <p className="text-stroke-dark mt-1 max-w-md text-xs font-bold text-slate-200 sm:text-sm">
              {hud.cutscene.subtitle}
            </p>
          </div>
          <div className="pointer-events-auto flex h-12 w-full items-center justify-end bg-slate-950/90 px-4">
            <button
              type="button"
              onClick={() => engineRef.current?.skipCutscene()}
              className="flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-700"
            >
              <FastForward className="h-3.5 w-3.5" /> Skip
            </button>
          </div>
        </div>
      )}

      {/* Main Arena HUD (Pointer-events-none wrapper, ultra-compact flush edges) */}
      {!hud?.cutscene.active && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-1 sm:p-1.5">
          {/* Top Adaptive Status Strip */}
          <div className="arena-top-bar flex items-center justify-between gap-1.5">
            {/* P1 & P2 Mother Tree Bars */}
            <div className="pointer-events-auto td-panel arena-top-chip flex items-center gap-2 rounded-lg px-2.5 lg:gap-3 lg:px-3">
              <div className="w-16 sm:w-24 lg:w-32">
                <div className="flex items-center justify-between text-[9px] font-extrabold leading-none text-emerald-300 lg:text-[11px]">
                  <span>YOU</span>
                  <span className="font-mono-num">{hud?.p1Hp ?? 2500}</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800 lg:h-2">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-150"
                    style={{ width: `${p1HpPct}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-col items-center px-1 text-center leading-none">
                <span className="font-mono-num text-[10px] font-black text-white lg:text-[12px]">
                  {formatClock(hud?.matchTime || 0)}
                </span>
                <span
                  className={`mt-0.5 font-mono-num text-[8px] font-extrabold uppercase lg:text-[9.5px] ${
                    hud?.activeBossName ? 'text-rose-400' : 'text-amber-300'
                  }`}
                >
                  {hud?.activeBossName
                    ? 'BOSS LIVE'
                    : `BOSS ${formatClock(hud?.nextBossInSec ?? 120)}`}
                </span>
              </div>

              <div className="w-16 sm:w-24 lg:w-32">
                <div className="flex items-center justify-between text-[9px] font-extrabold leading-none text-rose-300 lg:text-[11px]">
                  <span className="font-mono-num">{hud?.p2Hp ?? 2500}</span>
                  <span>{isOnlinePvp ? opponentName.slice(0, 7) : 'FOE'}</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800 lg:h-2">
                  <div
                    className="ml-auto h-full bg-rose-500 transition-all duration-150"
                    style={{ width: `${p2HpPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Dew Counter, Defender Cap & Square Utility Buttons */}
            <div className="pointer-events-auto flex items-center gap-1 lg:gap-1.5">
              <div className="td-panel arena-top-chip flex items-center gap-1.5 rounded-lg border-lime-500/40 px-2 lg:px-3">
                <span className="flex h-3.5 w-3.5 items-center justify-center rounded bg-emerald-500 text-slate-950 lg:h-4 lg:w-4">
                  <Droplets className="h-2.5 w-2.5 lg:h-3 lg:w-3" />
                </span>
                <span className="font-mono-num text-[11px] font-black text-lime-400 lg:text-[14px]">
                  {Math.floor(p1Dew).toLocaleString()}
                </span>
                <span className="font-mono-num text-[9px] font-bold text-slate-300 lg:text-[11px]">
                  +{hud?.passiveDewPerSec ?? 14}/s
                </span>
                {(hud?.summonerIncomeBonus || 0) > 0 && (
                  <span
                    data-testid="summoner-income-badge"
                    className="hidden font-mono-num text-[8px] font-black text-sky-300 sm:inline lg:text-[10px]"
                  >
                    (SUM +{hud!.summonerIncomeBonus}/s)
                  </span>
                )}
              </div>

              {!isSandbox && (
                <div
                  data-testid="defender-cap-counter"
                  className="td-panel arena-top-chip flex items-center gap-1 rounded-lg px-2 font-mono-num text-[10px] font-black lg:px-2.5 lg:text-[12px]"
                >
                  <span className="text-[8px] uppercase text-emerald-300 lg:text-[10px]">DEF</span>
                  <span
                    className={
                      (hud?.p1TowerCounts.plant ?? 0) >= MAX_DEFENDERS
                        ? 'text-amber-300'
                        : 'text-white'
                    }
                  >
                    {hud?.p1TowerCounts.plant ?? 0}/{MAX_DEFENDERS}
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={cycleCamera}
                title="Switch Camera [C]"
                className="td-panel arena-top-chip td-btn flex items-center gap-1.5 whitespace-nowrap text-slate-100 hover:bg-slate-800"
              >
                <Camera className="h-3 w-3 text-emerald-400 lg:h-4 lg:w-4" />
                <span className="hidden sm:inline">{CAMERA_LABELS[cameraMode]}</span>
              </button>

              {isAdmin && !isOnlinePvp && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  aria-label="Open Admin"
                  className="td-panel td-icon-28 inline-flex items-center justify-center text-amber-300 hover:bg-slate-800"
                >
                  <ShieldAlert className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
                </button>
              )}

              <button
                type="button"
                onClick={onToggleMute}
                aria-label="Mute toggle"
                className="td-panel td-icon-28 inline-flex items-center justify-center text-slate-200 hover:bg-slate-800"
              >
                {muted ? (
                  <VolumeX className="h-3.5 w-3.5 text-rose-400 lg:h-4 lg:w-4" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 text-emerald-400 lg:h-4 lg:w-4" />
                )}
              </button>

              <button
                type="button"
                onClick={togglePause}
                aria-label="Pause game"
                className="td-panel td-icon-28 inline-flex items-center justify-center text-slate-100 hover:bg-slate-800"
              >
                <Pause className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
              </button>

              <button
                type="button"
                data-testid="enlarge-fullscreen-btn"
                onClick={toggleFullscreen}
                aria-label="Enlarge and switch to landscape"
                title="Enlarge & Landscape"
                className="td-panel td-icon-28 inline-flex items-center justify-center text-slate-200 hover:bg-slate-800"
              >
                {isFullscreen ? (
                  <Minimize2 className="h-3.5 w-3.5 text-emerald-400 lg:h-4 lg:w-4" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5 text-amber-300 lg:h-4 lg:w-4" />
                )}
              </button>
            </div>
          </div>

          {/* Sandbox Dual-Side Unlimited Action Strip (only shown in Sandbox mode) */}
          {isSandbox && (
            <div
              data-testid="sandbox-toolbar"
              className="pointer-events-auto absolute left-1.5 top-10 z-30 flex flex-wrap items-center gap-1"
            >
              <button
                type="button"
                data-testid="sandbox-side-toggle"
                onClick={() => {
                  const next = sandboxSide === 1 ? 2 : 1;
                  setSandboxSide(next);
                  engineRef.current?.setSandboxPlacementSide(next);
                }}
                className={`td-panel td-btn flex items-center gap-1 whitespace-nowrap font-black ${
                  sandboxSide === 1
                    ? 'border-emerald-400 bg-emerald-950/90 text-emerald-300'
                    : 'border-rose-400 bg-rose-950/90 text-rose-300'
                }`}
              >
                <Swords className="h-3 w-3" />
                <span>Placing: Side {sandboxSide} ({sandboxSide === 1 ? 'Ally' : 'Foe'})</span>
              </button>
              <button
                type="button"
                data-testid="sandbox-palette-toggle"
                onClick={() => setSandboxPaletteOpen((v) => !v)}
                className={`td-panel td-btn whitespace-nowrap ${
                  sandboxPaletteOpen
                    ? 'border-sky-400 bg-sky-500 text-slate-950'
                    : 'text-sky-300 hover:bg-slate-800'
                }`}
              >
                All 45 Units ({activeSelectedUnit?.name.split(' ')[0]})
              </button>
              <button
                type="button"
                data-testid="sandbox-add-dew"
                onClick={() => engineRef.current?.sandboxAddDew(50000)}
                className="td-panel td-btn whitespace-nowrap text-lime-300 hover:bg-slate-800"
              >
                +50K Dew
              </button>
              <button
                type="button"
                data-testid="sandbox-clear-btn"
                onClick={() => engineRef.current?.sandboxClearAll()}
                className="td-panel td-btn whitespace-nowrap text-rose-300 hover:bg-slate-800"
              >
                Clear
              </button>
            </div>
          )}

          {/* Sandbox Full 45-Unit Picker Popover */}
          {isSandbox && sandboxPaletteOpen && (
            <div
              data-testid="sandbox-palette-modal"
              className="pointer-events-auto td-panel absolute left-1.5 top-[72px] z-30 flex max-h-[62dvh] w-[min(76vw,430px)] flex-col overflow-hidden rounded-xl p-2"
            >
              <div className="mb-1 flex items-center justify-between gap-1 border-b border-slate-700/80 pb-1">
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      ['all', 'All 45'],
                      ['plant', 'Defenders'],
                      ['support', 'Support'],
                      ['summoner', 'Summoners'],
                      ['farm', 'Farms'],
                    ] as const
                  ).map(([cat, lbl]) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSandboxCatFilter(cat)}
                      className={`td-btn ${
                        sandboxCatFilter === cat
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setSandboxPaletteOpen(false)}
                  aria-label="Close sandbox unit palette"
                  className="flex h-5 w-5 items-center justify-center rounded bg-rose-600 text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto custom-scroll grid grid-cols-3 gap-1">
                {sandboxUnitsList.map((u) => {
                  const sel = selectedUnitId === u.id;
                  const rc = RARITY_COLORS[u.rarity] || RARITY_COLORS.Common;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        setSelectedUnitId(u.id);
                        setSandboxPaletteOpen(false);
                      }}
                      style={{ borderColor: sel ? '#38BDF8' : `${rc.border}88` }}
                      className={`flex items-center gap-1 rounded-md border px-1.5 py-1 text-left ${
                        sel ? 'bg-sky-950/75 ring-1 ring-sky-400' : 'bg-slate-900/90 hover:bg-slate-800'
                      }`}
                    >
                      <UnitSpriteIcon unitId={u.id} size={18} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[9px] font-bold text-white">{u.name}</p>
                        <div className="flex items-center gap-1">
                          <UnitLayerLogos unit={u} size={9} />
                          <span className="font-mono-num text-[8px] text-lime-300">Free</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Collapsible Side Upgrading Tab & Drawer (Right Edge) */}
          <div className="pointer-events-none absolute right-1.5 top-10 z-30 flex flex-col items-end">
            {!unitsPanelOpen ? (
              <button
                type="button"
                data-testid="units-tab-toggle"
                onClick={() => setUnitsPanelOpen(true)}
                className="pointer-events-auto td-panel td-btn flex items-center gap-1 whitespace-nowrap text-slate-100 hover:bg-slate-800"
              >
                <Layers className="h-3 w-3 text-emerald-400" />
                <span>Units ({p1Towers.length})</span>
                {affordableUpgradeCount > 0 && (
                  <span className="rounded bg-emerald-500 px-1 py-0.5 font-mono-num text-[8px] font-black text-slate-950">
                    ↑{affordableUpgradeCount}
                  </span>
                )}
              </button>
            ) : (
              <div
                data-testid="units-upgrade-drawer"
                className="pointer-events-auto td-panel flex max-h-[68dvh] w-[236px] flex-col overflow-hidden rounded-xl p-1.5 sm:w-[264px]"
              >
                <div className="flex items-center justify-between gap-1 border-b border-slate-700/70 px-1 pb-1">
                  <div className="flex items-center gap-1">
                    <Layers className="h-3 w-3 text-lime-400" />
                    <span className="text-[11px] font-black text-white">
                      Your Units ({p1Towers.length})
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      data-testid="upgrade-all-btn"
                      disabled={affordableUpgradeCount === 0}
                      onClick={() => {
                        const res = engineRef.current?.upgradeAllAffordableTowers();
                        if (res && res.upgraded > 0) {
                          showToast(
                            `Upgraded ${res.upgraded} unit${res.upgraded > 1 ? 's' : ''} (-${res.spent.toLocaleString()} Dew)`
                          );
                        } else {
                          showToast('Need more Dew to upgrade');
                        }
                      }}
                      className={`td-btn flex items-center gap-1 whitespace-nowrap ${
                        affordableUpgradeCount > 0
                          ? 'bg-lime-500 text-slate-950 hover:bg-lime-400'
                          : 'cursor-not-allowed bg-slate-800 text-slate-500'
                      }`}
                    >
                      <ChevronsUp className="h-3 w-3" />
                      Up All
                    </button>
                    <button
                      type="button"
                      aria-label="Close units panel"
                      onClick={() => setUnitsPanelOpen(false)}
                      className="flex h-6 w-6 items-center justify-center rounded-md bg-rose-600 text-white hover:bg-rose-500"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <div className="mt-1 flex flex-col gap-1 overflow-hidden">
                  {p1Towers.length === 0 ? (
                    <div className="td-subpanel rounded-lg px-2 py-2.5 text-center text-[10px] font-bold text-slate-300">
                      Tap green turf or press Drop to place a unit.
                    </div>
                  ) : (
                    visibleTowers.map((t) => {
                      const u = UNIT_MAP[t.unitId];
                      if (!u) return null;
                      const tag = getUnitRoleTag(u);
                      const isSum = u.category === 'summoner';
                      const canUpgrade = t.upgradeCost !== null && p1Dew >= t.upgradeCost;
                      const canUpHp =
                        t.hpUpgradeCost !== null &&
                        t.hpUpgradeCost !== undefined &&
                        p1Dew >= t.hpUpgradeCost;
                      const canUpSpd =
                        t.speedUpgradeCost !== null &&
                        t.speedUpgradeCost !== undefined &&
                        p1Dew >= t.speedUpgradeCost;
                      return (
                        <div
                          key={t.id}
                          className="td-subpanel flex items-center justify-between gap-1 rounded-lg px-1.5 py-1"
                        >
                          <button
                            type="button"
                            onClick={() => engineRef.current?.focusTowerById(t.id)}
                            className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                          >
                            <UnitSpriteIcon unitId={u.id} size={20} />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-baseline gap-1 leading-tight">
                                {isSandbox && (
                                  <span
                                    className={`text-[8px] font-black ${
                                      t.owner === 2 ? 'text-rose-400' : 'text-emerald-400'
                                    }`}
                                  >
                                    S{t.owner}
                                  </span>
                                )}
                                <span className="text-[10px] font-black text-white">
                                  {u.name}
                                </span>
                                <span className="font-mono-num text-[9px] font-black text-amber-300">
                                  {isSum
                                    ? `H${t.hpLevel ?? 1}/S${t.speedLevel ?? 1}`
                                    : `Lv.${t.level}`}
                                </span>
                                {isSum && t.summonerTrait && (
                                  <span
                                    style={{ color: SUMMONER_TRAITS[t.summonerTrait].accentHex }}
                                    className="text-[8px] font-black uppercase"
                                  >
                                    {SUMMONER_TRAITS[t.summonerTrait].badgeLabel}
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-1 leading-tight">
                                <span
                                  style={{ color: tag.accentHex }}
                                  className="text-[8px] font-black uppercase tracking-tight"
                                >
                                  {tag.shortRole}
                                </span>
                                <UnitLayerLogos unit={u} size={10} />
                                <span className="font-mono-num text-[9px] text-slate-300">
                                  {t.statLabel}
                                </span>
                              </div>
                            </div>
                          </button>

                          <div className="flex shrink-0 items-center gap-1">
                            {isSum ? (
                              <>
                                {t.hpUpgradeCost !== null && t.hpUpgradeCost !== undefined ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (!engineRef.current?.upgradeTowerTrack(t.id, 'hp')) {
                                        showToast('Need more Dew');
                                      }
                                    }}
                                    className={`rounded-md px-1 py-1 font-mono-num text-[8px] font-black ${
                                      canUpHp
                                        ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                                        : 'bg-slate-800 text-slate-400'
                                    }`}
                                  >
                                    HP {t.hpUpgradeCost}
                                  </button>
                                ) : (
                                  <span className="rounded bg-amber-500/20 px-1 py-1 text-[8px] font-black text-amber-300">
                                    HMAX
                                  </span>
                                )}
                                {t.speedUpgradeCost !== null && t.speedUpgradeCost !== undefined ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (!engineRef.current?.upgradeTowerTrack(t.id, 'speed')) {
                                        showToast('Need more Dew');
                                      }
                                    }}
                                    className={`rounded-md px-1 py-1 font-mono-num text-[8px] font-black ${
                                      canUpSpd
                                        ? 'bg-sky-400 text-slate-950 hover:bg-sky-300'
                                        : 'bg-slate-800 text-slate-400'
                                    }`}
                                  >
                                    SPD {t.speedUpgradeCost}
                                  </button>
                                ) : (
                                  <span className="rounded bg-amber-500/20 px-1 py-1 text-[8px] font-black text-amber-300">
                                    SMAX
                                  </span>
                                )}
                              </>
                            ) : t.upgradeCost !== null ? (
                              <button
                                type="button"
                                onClick={() => {
                                  if (!engineRef.current?.upgradeTowerById(t.id)) {
                                    showToast('Need more Dew');
                                  }
                                }}
                                className={`flex items-center gap-0.5 whitespace-nowrap rounded-md px-1.5 py-1 font-mono-num text-[9px] font-black ${
                                  canUpgrade
                                    ? 'bg-lime-500 text-slate-950 hover:bg-lime-400'
                                    : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                <ArrowUp className="h-2.5 w-2.5" />
                                {t.upgradeCost}
                              </button>
                            ) : (
                              <span className="rounded-md bg-amber-500/20 px-1.5 py-1 text-[8px] font-black text-amber-300">
                                MAX
                              </span>
                            )}
                            <button
                              type="button"
                              aria-label={`Sell ${u.name}`}
                              onClick={() => engineRef.current?.sellTowerById(t.id)}
                              className="flex items-center gap-0.5 whitespace-nowrap rounded-md bg-rose-600 px-1.5 py-1 font-mono-num text-[9px] font-black text-white hover:bg-rose-500"
                            >
                              <Trash2 className="h-2.5 w-2.5" />
                              {t.sellRefund}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {unitsTotalPages > 1 && (
                  <div className="mt-1 flex items-center justify-between border-t border-slate-700/70 pt-1">
                    <button
                      type="button"
                      disabled={safeUnitsPage === 0}
                      onClick={() => setUnitsPage((p) => Math.max(0, p - 1))}
                      className="td-btn flex items-center gap-0.5 bg-slate-800 text-slate-200 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3 w-3" /> Prev
                    </button>
                    <span className="font-mono-num text-[9px] font-bold text-slate-400">
                      {safeUnitsPage + 1} / {unitsTotalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safeUnitsPage >= unitsTotalPages - 1}
                      onClick={() => setUnitsPage((p) => Math.min(unitsTotalPages - 1, p + 1))}
                      className="td-btn flex items-center gap-0.5 bg-slate-800 text-slate-200 disabled:opacity-40"
                    >
                      Next <ChevronRight className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Non-blocking Toast */}
          {toast && (
            <div className="td-panel mx-auto rounded-lg border-amber-400/50 px-2.5 py-1 text-[10px] font-extrabold text-amber-300">
              {toast}
            </div>
          )}

          {/* Bottom Controls + Flush 6-Card Deck */}
          <div className="mt-auto flex flex-col gap-1">
            {/* Compact Side-Docked Tower Upgrade Card (leaves center arena unobstructed) */}
            {inspected && inspectedUnit && !unitsPanelOpen && (() => {
              const rc = RARITY_COLORS[inspectedUnit.rarity] || RARITY_COLORS.Common;
              const roleTag = getUnitRoleTag(inspectedUnit);
              const isSum = inspectedUnit.category === 'summoner';
              const canUpgrade = inspected.upgradeCost !== null && p1Dew >= inspected.upgradeCost;
              const canUpHp =
                inspected.hpUpgradeCost !== null &&
                inspected.hpUpgradeCost !== undefined &&
                p1Dew >= inspected.hpUpgradeCost;
              const canUpSpd =
                inspected.speedUpgradeCost !== null &&
                inspected.speedUpgradeCost !== undefined &&
                p1Dew >= inspected.speedUpgradeCost;
              const boughtTrait = inspected.summonerTrait || null;
              const traitCost = isSandbox ? 0 : SUMMONER_TRAIT_COST;
              const canSelectTraits = inspected.owner === 1 || isSandbox;
              return (
                <div className="mb-0.5 ml-1 flex items-end gap-1.5">
                <div
                  data-testid="tower-upgrade-card"
                  className={`pointer-events-auto td-panel overflow-hidden rounded-xl p-1.5 ${
                    isSum && canSelectTraits
                      ? 'w-[238px] max-w-[50vw] sm:w-[270px]'
                      : 'w-[250px] max-w-[78vw] sm:w-[286px]'
                  }`}
                >
                  {/* Top Header Strip */}
                  <div className="mb-1 flex items-center justify-between gap-1 border-b border-slate-700/70 pb-1">
                    <div className="flex min-w-0 items-center gap-1">
                      <span className="font-mono-num text-[9px] font-black text-amber-300">
                        {isSandbox ? `S${inspected.owner}` : `${inspected.categoryCount}/${inspected.categoryMax}`}
                      </span>
                      <span
                        style={{ color: roleTag.accentHex }}
                        className="text-[8px] font-black uppercase"
                      >
                        {roleTag.shortRole}
                      </span>
                      <UnitLayerLogos unit={inspectedUnit} size={11} />
                      <span className="flex items-center gap-0.5 text-[9px] font-black text-amber-300">
                        {inspected.starLevel}
                        <Star className="h-2.5 w-2.5 fill-amber-300" />
                      </span>
                      {inspected.isFertile && (
                        <span className="text-[8px] font-black text-lime-400">· FERT</span>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label="Close upgrade card"
                      onClick={() => engineRef.current?.clearSelection()}
                      className="flex h-4 w-4 items-center justify-center rounded bg-rose-600 text-white hover:bg-rose-500"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </div>

                  {/* Main Body: Left Unit Preview Square + Right Compact Stats */}
                  <div className="grid grid-cols-12 gap-1">
                    <div
                      style={{ borderColor: rc.border }}
                      className="col-span-4 flex flex-col items-center justify-between rounded-lg border bg-slate-950/90 p-1 text-center"
                    >
                      <span
                        style={{ color: rc.border }}
                        className="text-[8px] font-black uppercase leading-none"
                      >
                        {inspectedUnit.rarity.slice(0, 4)}
                      </span>
                      <UnitSpriteIcon unitId={inspectedUnit.id} size={isShortViewport ? 22 : 28} />
                      <p className="w-full text-[9px] font-black leading-tight text-white">
                        {inspectedUnit.name.split(' ')[0]}{' '}
                        {isSum ? `H${inspected.hpLevel ?? 1}/S${inspected.speedLevel ?? 1}` : `Lv.${inspected.level}`}
                      </p>
                    </div>

                    <div className="col-span-8 flex flex-col gap-1">
                      {inspectedUnit.category === 'plant' ? (
                        <button
                          type="button"
                          data-testid="upgrade-target-btn"
                          onClick={() => engineRef.current?.cycleSelectedTowerPriority()}
                          className="flex h-5 w-full items-center justify-center gap-1 rounded-md bg-amber-400 px-1.5 text-[9.5px] font-black text-slate-950 hover:bg-amber-300"
                        >
                          <Crosshair className="h-2.5 w-2.5 shrink-0" />
                          <span>Target: {inspected.priority}</span>
                        </button>
                      ) : (
                        <div className="flex h-5 items-center justify-center rounded-md border border-slate-700 bg-slate-800 px-1.5 text-[9px] font-black text-sky-300">
                          {inspectedUnit.category === 'farm'
                            ? 'Dew Generator'
                            : inspectedUnit.category === 'support'
                            ? 'Aura Support Totem'
                            : 'Dual-Track Summoner'}
                        </div>
                      )}

                      {isSum ? (
                        <div className="td-subpanel flex flex-1 flex-col justify-center gap-0.5 rounded-md px-1.5 py-1 font-mono-num text-[9px] font-bold text-white">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-slate-300">Spawns / Dew:</span>
                            <div className="flex items-center gap-1">
                              <UnitLayerLogos unit={inspectedUnit} size={11} />
                              <span className="text-emerald-300">
                                +{getSummonerPassiveDewRate(inspectedUnit.rarity)}/s
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-emerald-300">HP Lv.{inspected.hpLevel ?? 1}:</span>
                            <span>
                              {inspected.hpStatBefore}
                              {inspected.hpStatAfter && (
                                <>
                                  {' → '}
                                  <span className="text-lime-400">{inspected.hpStatAfter}</span>
                                </>
                              )}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-sky-300">SPD Lv.{inspected.speedLevel ?? 1}:</span>
                            <span>
                              {inspected.speedStatBefore}
                              {inspected.speedStatAfter && (
                                <>
                                  {' → '}
                                  <span className="text-cyan-300">{inspected.speedStatAfter}</span>
                                </>
                              )}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="td-subpanel flex flex-1 flex-col justify-center gap-0.5 rounded-md px-1.5 py-1 font-mono-num text-[9px] font-bold text-white">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-slate-300">Level:</span>
                            <span>
                              {inspected.level}
                              {inspected.level < 5 ? (
                                <>
                                  {' '}
                                  → <span className="text-lime-400">{inspected.level + 1}</span>
                                </>
                              ) : (
                                <span className="ml-1 text-amber-300">MAX</span>
                              )}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-slate-300">
                              {inspectedUnit.category === 'farm'
                                ? 'Yield:'
                                : inspectedUnit.category === 'support'
                                ? 'Aura:'
                                : 'Hits:'}
                            </span>
                            <UnitLayerLogos unit={inspectedUnit} size={11} />
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="flex items-center gap-0.5 text-amber-300">
                              <Swords className="h-2.5 w-2.5 shrink-0" />
                              <span>{inspected.statName}:</span>
                            </span>
                            <span>
                              {inspected.statBefore}
                              {inspected.statAfter && (
                                <>
                                  {' '}
                                  → <span className="text-lime-400">{inspected.statAfter}</span>
                                </>
                              )}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="flex items-center gap-0.5 text-sky-300">
                              <Clock className="h-2.5 w-2.5 shrink-0" />
                              <span>{inspected.rateLabel}:</span>
                            </span>
                            <span>
                              {inspected.rateBefore}
                              {inspected.rateAfter && (
                                <>
                                  {' '}
                                  → <span className="text-lime-400">{inspected.rateAfter}</span>
                                </>
                              )}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bottom Action Buttons: Dual HP/Speed for Summoners, or Sell + Up */}
                  {isSum ? (
                    <div className="mt-1 grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        data-testid="upgrade-sell-btn"
                        onClick={() => engineRef.current?.sellSelectedTower()}
                        className="td-btn flex items-center justify-center gap-0.5 bg-rose-600 font-mono-num text-[9px] text-white hover:bg-rose-500 active:scale-95"
                      >
                        <Trash2 className="h-2.5 w-2.5 shrink-0" />
                        <span>+{inspected.sellRefund}</span>
                      </button>

                      {inspected.hpUpgradeCost !== null && inspected.hpUpgradeCost !== undefined ? (
                        <button
                          type="button"
                          data-testid="upgrade-hp-btn"
                          onClick={() => {
                            if (!engineRef.current?.upgradeSelectedTowerTrack('hp')) {
                              showToast('Need more Dew');
                            }
                          }}
                          className={`td-btn flex items-center justify-center gap-0.5 font-mono-num text-[9px] active:scale-95 ${
                            canUpHp
                              ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          <ArrowUp className="h-2.5 w-2.5 shrink-0" />
                          <span>HP {inspected.hpUpgradeCost}</span>
                        </button>
                      ) : (
                        <div className="flex items-center justify-center rounded-md border border-amber-700 bg-amber-500/20 px-1 py-1 font-mono-num text-[8px] font-black text-amber-300">
                          HP MAX
                        </div>
                      )}

                      {inspected.speedUpgradeCost !== null && inspected.speedUpgradeCost !== undefined ? (
                        <button
                          type="button"
                          data-testid="upgrade-speed-btn"
                          onClick={() => {
                            if (!engineRef.current?.upgradeSelectedTowerTrack('speed')) {
                              showToast('Need more Dew');
                            }
                          }}
                          className={`td-btn flex items-center justify-center gap-0.5 font-mono-num text-[9px] active:scale-95 ${
                            canUpSpd
                              ? 'bg-sky-400 text-slate-950 hover:bg-sky-300'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          <ArrowUp className="h-2.5 w-2.5 shrink-0" />
                          <span>SPD {inspected.speedUpgradeCost}</span>
                        </button>
                      ) : (
                        <div className="flex items-center justify-center rounded-md border border-amber-700 bg-amber-500/20 px-1 py-1 font-mono-num text-[8px] font-black text-amber-300">
                          SPD MAX
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="mt-1 grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        data-testid="upgrade-sell-btn"
                        onClick={() => engineRef.current?.sellSelectedTower()}
                        className="td-btn flex items-center justify-center gap-1 bg-rose-600 font-mono-num text-white hover:bg-rose-500 active:scale-95"
                      >
                        <Trash2 className="h-2.5 w-2.5 shrink-0" />
                        <span>Sell +{inspected.sellRefund.toLocaleString()}</span>
                      </button>

                      {inspected.upgradeCost !== null ? (
                        <button
                          type="button"
                          data-testid="upgrade-confirm-btn"
                          onClick={() => {
                            if (!engineRef.current?.upgradeSelectedTower()) showToast('Need more Dew');
                          }}
                          className={`td-btn flex items-center justify-center gap-1 font-mono-num active:scale-95 ${
                            canUpgrade
                              ? 'bg-lime-500 text-slate-950 hover:bg-lime-400'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          <ArrowUp className="h-2.5 w-2.5 shrink-0" />
                          <span>Up {inspected.upgradeCost.toLocaleString()}</span>
                        </button>
                      ) : (
                        <div className="flex items-center justify-center rounded-md border border-amber-700 bg-amber-500/20 px-2 py-1 font-mono-num text-[9px] font-black text-amber-300">
                          MAX LEVEL
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Side-Panel Summoner Trait Selector (1 trait per summoner, 5,000 Dew lock) */}
                {isSum && canSelectTraits && (
                  <div
                    data-testid="summoner-trait-panel"
                    className="pointer-events-auto td-panel w-[176px] max-w-[44vw] overflow-hidden rounded-xl p-1.5 sm:w-[202px]"
                  >
                    <div className="mb-1 flex items-center justify-between gap-1 border-b border-slate-700/70 pb-1">
                      <span className="text-[9.5px] font-black uppercase tracking-tight text-white">
                        Bug Mutation
                      </span>
                      <span
                        className={`font-mono-num text-[8.5px] font-black ${
                          boughtTrait ? 'text-amber-300' : 'text-sky-300'
                        }`}
                      >
                        {boughtTrait
                          ? 'LOCKED 1/1'
                          : isSandbox
                          ? 'FREE'
                          : `${traitCost.toLocaleString()} Dew`}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1">
                      {SUMMONER_TRAIT_ORDER.map((tid) => {
                        const td = SUMMONER_TRAITS[tid];
                        const isOwned = boughtTrait === tid;
                        const isLockedOut = Boolean(boughtTrait && boughtTrait !== tid);
                        const canBuy = !boughtTrait && (isSandbox || p1Dew >= traitCost);
                        const TraitIcon =
                          tid === 'armored' ? Shield : tid === 'disruptor' ? Zap : Wind;

                        return (
                          <button
                            key={tid}
                            type="button"
                            data-testid={`summoner-trait-btn-${tid}`}
                            disabled={Boolean(boughtTrait)}
                            onClick={() => {
                              const ok = engineRef.current?.buySelectedSummonerTrait(tid);
                              if (!ok) {
                                showToast(
                                  boughtTrait
                                    ? 'Trait already locked on this summoner'
                                    : `Need ${traitCost.toLocaleString()} Dew`
                                );
                              } else {
                                showToast(`${td.name} Mutation Applied!`);
                              }
                            }}
                            style={{
                              borderColor: isOwned ? td.accentHex : undefined,
                            }}
                            className={`flex flex-col rounded-lg border px-1.5 py-1 text-left transition ${
                              isOwned
                                ? 'bg-slate-800/95 ring-1 ring-white/30'
                                : isLockedOut
                                ? 'cursor-not-allowed border-slate-800 bg-slate-950/60 opacity-45'
                                : canBuy
                                ? 'border-slate-700 bg-slate-900/90 hover:border-sky-400 hover:bg-slate-800'
                                : 'border-slate-800 bg-slate-900/70 opacity-75'
                            }`}
                          >
                            <div className="flex w-full items-center justify-between gap-1 leading-none">
                              <span
                                style={{ color: td.accentHex }}
                                className="flex items-center gap-1 text-[9.5px] font-black"
                              >
                                <TraitIcon className="h-2.5 w-2.5 shrink-0" />
                                <span>{td.name}</span>
                              </span>
                              <span
                                className={`font-mono-num text-[8px] font-black ${
                                  isOwned
                                    ? 'text-emerald-300'
                                    : isLockedOut
                                    ? 'text-slate-500'
                                    : canBuy
                                    ? 'text-lime-300'
                                    : 'text-rose-400'
                                }`}
                              >
                                {isOwned
                                  ? 'ACTIVE'
                                  : isLockedOut
                                  ? 'LOCKED'
                                  : isSandbox
                                  ? 'FREE'
                                  : traitCost.toLocaleString()}
                              </span>
                            </div>
                            <span className="mt-0.5 block text-[8px] font-semibold leading-tight text-slate-300">
                              {td.shortDesc}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                </div>
              );
            })()}

            {/* Side Action Clusters: Thumbstick (Left) + Hero Skill & Jump (Right) */}
            <div className="flex items-end justify-between px-0.5">
              {/* Compact Touch Thumbstick (Phone/Tablet friendly) */}
              <div
                ref={stickRef}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  stickPointerId.current = e.pointerId;
                  try {
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                  } catch {
                    // ignore
                  }
                  updateStickFromPointer(e.clientX, e.clientY);
                }}
                onPointerMove={(e) => {
                  if (stickPointerId.current === e.pointerId) {
                    updateStickFromPointer(e.clientX, e.clientY);
                  }
                }}
                onPointerUp={(e) => {
                  if (stickPointerId.current === e.pointerId) {
                    stickPointerId.current = null;
                    try {
                      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                        e.currentTarget.releasePointerCapture?.(e.pointerId);
                      }
                    } catch {
                      // ignore
                    }
                    setStickOffset({ x: 0, y: 0 });
                    engineRef.current?.setTouchMoveVector(0, 0);
                  }
                }}
                onPointerCancel={() => {
                  stickPointerId.current = null;
                  setStickOffset({ x: 0, y: 0 });
                  engineRef.current?.setTouchMoveVector(0, 0);
                }}
                className="hud-stick-scaled pointer-events-auto relative flex touch-none items-center justify-center rounded-full border border-slate-500/40 bg-slate-900/65"
              >
                <div
                  style={{
                    transform: `translate(${stickOffset.x}px, ${stickOffset.y}px)`,
                  }}
                  className="hud-knob-scaled rounded-full bg-emerald-400/90 shadow-md"
                />
              </div>

              {/* Hero Skill + Place-Near-Hero + Jump */}
              <div className="pointer-events-auto flex items-center gap-1 lg:gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const res = engineRef.current?.placeUnitNearHero(selectedUnitId);
                    if (res && !res.ok && res.reason) showToast(res.reason);
                  }}
                  className="td-panel td-btn flex items-center gap-1 text-emerald-300 hover:bg-slate-800 active:scale-95"
                >
                  <Swords className="h-3 w-3 lg:h-3.5 lg:w-3.5" />
                  <span className="hidden sm:inline [@media(max-height:520px)]:hidden">Drop [E]</span>
                  <span className="sm:hidden [@media(max-height:520px)]:inline">Drop</span>
                </button>

                <button
                  type="button"
                  onClick={() => engineRef.current?.triggerJump()}
                  className="td-panel td-btn text-slate-100 hover:bg-slate-800 active:scale-95"
                >
                  Jump
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!engineRef.current?.triggerHeroAbility()) {
                      showToast('Skill cooling down');
                    }
                  }}
                  className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10px] font-black transition active:scale-95 lg:px-3 lg:py-1.5 lg:text-[12px] ${
                    (hud?.heroAbilityActiveLeft || 0) > 0
                      ? 'border-amber-300 bg-amber-400 text-slate-950'
                      : (hud?.heroAbilityCd || 0) > 0
                      ? 'border-slate-700 bg-slate-900/90 text-slate-400'
                      : 'border-emerald-300 bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                  }`}
                >
                  <HeroAvatarIcon heroId={heroDef.id} size={22} />
                  <div className="text-left leading-tight">
                    <div className="flex items-center gap-0.5 text-[10px] lg:text-[12px]">
                      <Zap className="h-2.5 w-2.5 lg:h-3 lg:w-3" />
                      <span>{heroDef.activeSkillName}</span>
                    </div>
                    <span className="font-mono-num text-[8px] opacity-85 lg:text-[10px]">
                      {(hud?.heroAbilityActiveLeft || 0) > 0
                        ? `ACTIVE ${hud!.heroAbilityActiveLeft.toFixed(1)}s`
                        : (hud?.heroAbilityCd || 0) > 0
                        ? `${Math.ceil(hud!.heroAbilityCd)}s`
                        : 'READY [Q]'}
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {/* Adaptive 6-Card Deck Dock */}
            <div className="pointer-events-auto td-panel arena-deck-dock mx-auto grid grid-cols-6 gap-1 rounded-lg p-1 lg:gap-1.5 lg:p-1.5">
              {deck.map((uId, idx) => {
                const u = UNIT_MAP[uId];
                if (!u) return null;
                const sameCount = hud?.p1UnitCounts?.[uId] || 0;
                const cost = isSandbox ? 0 : computeTowerPlacementCost(u.cost, sameCount);
                const cd = isSandbox ? 0 : hud?.cooldownsP1?.[uId] || 0;
                const unitCap = !isSandbox && u.category === 'plant' ? getDefenderRarityCap(u.rarity) : null;
                const globalPlantFull =
                  !isSandbox && u.category === 'plant' && (hud?.p1TowerCounts.plant || 0) >= MAX_DEFENDERS;
                const atCap = Boolean(
                  unitCap !== null && (sameCount >= unitCap || globalPlantFull)
                );
                const canAfford = isSandbox || p1Dew >= cost;
                const selected = selectedUnitId === uId;
                const rc = RARITY_COLORS[u.rarity] || RARITY_COLORS.Common;
                const sumPassive = u.category === 'summoner' ? getSummonerPassiveDewRate(u.rarity) : 0;

                return (
                  <button
                    key={`${uId}-${idx}`}
                    type="button"
                    data-testid={`arena-deck-card-${uId}`}
                    onClick={() => setSelectedUnitId(uId)}
                    style={{ borderColor: selected ? '#34D399' : rc.border }}
                    className={`arena-deck-card relative flex touch-manipulation items-center justify-center gap-1 overflow-hidden rounded-md border px-1 text-left transition lg:gap-1.5 lg:px-2 ${
                      selected
                        ? 'bg-emerald-950/80 ring-1 ring-emerald-400'
                        : canAfford && !atCap
                        ? 'bg-slate-900/90 hover:bg-slate-800'
                        : 'bg-slate-950/75 opacity-60'
                    }`}
                  >
                    <UnitSpriteIcon unitId={u.id} size={18} />
                    <div className="min-w-0 flex-1 leading-none">
                      <div className="flex items-center justify-between gap-0.5">
                        <UnitLayerLogos unit={u} size={9} />
                        {unitCap !== null ? (
                          <span
                            data-testid={`deck-cap-${u.id}`}
                            className={`font-mono-num text-[7.5px] font-black leading-none lg:text-[9px] ${
                              sameCount >= unitCap ? 'text-amber-300' : 'text-slate-300'
                            }`}
                          >
                            {sameCount}/{unitCap}
                          </span>
                        ) : sumPassive > 0 ? (
                          <span className="font-mono-num text-[7.5px] font-black leading-none text-emerald-300 lg:text-[9px]">
                            +{sumPassive}/s
                          </span>
                        ) : null}
                      </div>
                      <span className="mt-0.5 block truncate text-[9px] font-bold leading-none text-white lg:text-[11px]">
                        {u.name.split(' ')[0]}
                      </span>
                      <span
                        className={`block font-mono-num text-[9px] font-extrabold leading-tight lg:text-[10.5px] ${
                          atCap ? 'text-amber-300' : canAfford ? 'text-sky-300' : 'text-rose-400'
                        }`}
                      >
                        {isSandbox ? 'FREE' : cost.toLocaleString()}
                      </span>
                    </div>

                    {cd > 0 && (
                      <div className="absolute inset-0 flex items-center justify-center bg-slate-950/95 font-mono-num text-[11px] font-black text-amber-300 lg:text-[13px]">
                        {cd.toFixed(1)}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {paused && !endSummary && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/65 p-2">
          <div className="td-panel td-modal w-[min(76vw,340px)] rounded-xl p-3 text-center sm:p-4">
            <h2 className="font-display text-[15px] font-black text-white">
              {isOnlinePvp ? 'Match Options' : isSandbox ? 'Sandbox Paused' : 'Battle Paused'}
            </h2>
            <p className="mt-0.5 text-[10px] text-slate-400">
              {MAPS[mapId].name} · {heroDef.name}
              {seasonStageNumber ? ` · Season 1 Ch.${seasonStageNumber}` : ''}
              {isOnlinePvp ? ` · vs ${opponentName}` : ''}
            </p>
            <div className="mt-3 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={togglePause}
                className="td-btn flex items-center justify-center gap-1.5 bg-emerald-500 py-1.5 text-slate-950 hover:bg-emerald-400"
              >
                <Play className="h-3.5 w-3.5 fill-slate-950" /> Resume Battle
              </button>
              {!isOnlinePvp && (
                <button
                  type="button"
                  onClick={() => setMatchNonce((n) => n + 1)}
                  className="td-btn flex items-center justify-center gap-1.5 bg-slate-800 py-1.5 text-white hover:bg-slate-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Restart Match
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  if (onlineMatch && opponentUid) {
                    await finishOrAbortMatch(onlineMatch.id, 'aborted', opponentUid);
                  }
                  onReturnToLobby();
                }}
                className="td-btn bg-slate-900 py-1.5 text-slate-300 ring-1 ring-slate-700 hover:bg-slate-800"
              >
                {isOnlinePvp ? 'Forfeit & Return to Lobby' : 'Return to Lobby'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Defeat Modal */}
      {endSummary && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 p-2">
          <div className="td-panel td-modal w-[min(78vw,400px)] rounded-xl p-3.5 text-center sm:p-4">
            <span
              className={`inline-block rounded-md px-2 py-0.5 text-[9px] font-black uppercase ${
                endSummary.won
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-rose-500/20 text-rose-300'
              }`}
            >
              {endSummary.won ? 'Mother Tree Defended' : 'Mother Tree Fallen'}
            </span>
            <h2
              className={`mt-1.5 font-display text-xl font-black ${
                endSummary.won ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {endSummary.won ? 'VICTORY!' : 'DEFEAT'}
            </h2>

            <div className="td-subpanel mt-2.5 grid grid-cols-3 gap-1.5 rounded-lg p-2 text-center">
              <div>
                <p className="text-[9px] text-slate-400">Damage</p>
                <p className="font-mono-num text-[12px] font-extrabold text-white">
                  {Math.round(endSummary.snapshot.p1DamageDealt).toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-[9px] text-slate-400">Summoned</p>
                <p className="font-mono-num text-[12px] font-extrabold text-white">
                  {endSummary.snapshot.p1BugsSummoned}
                </p>
              </div>
              <div>
                <p className="text-[9px] text-slate-400">Nectar</p>
                <p className="font-mono-num flex items-center justify-center gap-0.5 text-[12px] font-extrabold text-amber-300">
                  <Sparkles className="h-3 w-3" />+{endSummary.nectar.toLocaleString()}
                </p>
              </div>
            </div>

            {endSummary.breakdown && (endSummary.breakdown.firstClearBonus > 0 || endSummary.breakdown.unlockedCrownRelic) && (
              <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                {endSummary.breakdown.firstClearBonus > 0 && (
                  <span className="rounded-md bg-amber-400/20 px-2 py-0.5 text-[10px] font-black text-amber-300 ring-1 ring-amber-400/40">
                    First-Clear Bonus +{endSummary.breakdown.firstClearBonus.toLocaleString()} Nectar
                  </span>
                )}
                {endSummary.breakdown.unlockedCrownRelic && (
                  <span className="rounded-md bg-emerald-400/20 px-2 py-0.5 text-[10px] font-black text-emerald-300 ring-1 ring-emerald-400/50">
                    Crown Relic Unlocked! (+15% Dew, +10% DMG, +250 HP)
                  </span>
                )}
              </div>
            )}

            <div className="mt-3 flex gap-2">
              {!isOnlinePvp && (
                <button
                  type="button"
                  data-start="true"
                  onClick={() => setMatchNonce((n) => n + 1)}
                  className="td-btn flex flex-1 items-center justify-center gap-1 bg-emerald-500 py-1.5 text-slate-950 hover:bg-emerald-400"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Play Again
                </button>
              )}
              <button
                type="button"
                onClick={onReturnToLobby}
                className="td-btn flex-1 bg-slate-800 py-1.5 text-white hover:bg-slate-700"
              >
                Return to Lobby
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
