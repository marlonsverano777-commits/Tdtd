import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  Check,
  Crown,
  Flame,
  FlaskConical,
  Layers,
  Lock,
  LogOut,
  Map as MapIcon,
  Maximize2,
  MessageSquare,
  Minimize2,
  Play,
  RotateCcw,
  Settings,
  Shield,
  ShieldAlert,
  Sparkles,
  Swords,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import {
  playCutsceneVoice,
  prefetchCutsceneLines,
  stopCutsceneVoice,
} from '../audio/voiceService';
import {
  getUnitRoleTag,
  HEROES,
  HERO_MAP,
  PETS,
  PET_MAP,
  RARITY_COLORS,
  TRAITS,
  TRAIT_MAP,
  UNITS,
  UNIT_MAP,
} from '../data/roster';
import {
  SEASON_1_INTRO_SCENES,
  SEASON_1_MAP,
  SEASON_1_STAGES,
  SeasonStageDef,
} from '../game/campaign';
import { DUEL_PADS, LOBBY_NPC_MAP, LobbyNpcId } from '../game/lobbyNpcs';
import { MAPS } from '../game/maps';
import {
  computePermanentTraitCost,
  computeUnitAscensionCost,
  formatCompactBuff,
  getSummonerPassiveDewRate,
  isAuthorizedAdminProfile,
  MAX_ASCENSION_TIER,
  PERMANENT_TRAIT_UPGRADES,
  PermanentTraitId,
} from '../game/rules';
import { LobbySceneEngine } from '../game/three/LobbySceneEngine';
import { SanctuaryStageMode } from '../game/three/SanctuaryWorldEngine';
import {
  BattleInvite,
  Difficulty,
  DuelPadId,
  DuelPadState,
  GameMode,
  HeroId,
  MapId,
  MultiplayerMatch,
  OnlinePresence,
  PlayerProfile,
} from '../types/game';
import { isFullscreenActive, toggleLandscapeFullscreen } from '../utils/displayMode';
import { TraitLogoIcon, UnitLayerLogos } from './LayerTraitIcons';
import { HeroAvatarIcon, PetSpriteIcon, UnitSpriteIcon } from './UnitSpriteIcon';

type LobbyDrawerTab =
  | 'play_menu'
  | 'campaign'
  | 'prep'
  | 'sandbox'
  | 'online'
  | 'heroes'
  | 'maps'
  | 'deck'
  | 'traits_pets'
  | 'account'
  | null;

type UnitCategoryFilter = 'plant' | 'summoner' | 'support' | 'farm' | 'all';
type OwnershipFilter = 'all' | 'unlocked' | 'locked';

interface LobbyViewProps {
  profile: PlayerProfile;
  selectedMapId: MapId;
  selectedMode: GameMode;
  selectedDifficulty: Difficulty;
  muted: boolean;
  onlinePlayers: OnlinePresence[];
  incomingInvites: BattleInvite[];
  outgoingInvites: BattleInvite[];
  duelPadStates: Partial<Record<DuelPadId, DuelPadState | null>>;
  prepMatch: MultiplayerMatch | null;
  onToggleMute: () => void;
  onSelectMap: (mapId: MapId) => void;
  onSelectMode: (mode: GameMode) => void;
  onSelectDifficulty: (diff: Difficulty) => void;
  onSelectOrUnlockHero: (heroId: HeroId) => { ok: boolean; reason?: string };
  onEquipPet: (petId: string) => void;
  onEquipTrait: (traitId: string | null) => void;
  onUpdateDeck: (deck: number[]) => void;
  onOpenSanctuary: (tab: SanctuaryStageMode) => void;
  onOpenAdmin: () => void;
  onUpdateDisplayName: (displayName: string) => void;
  onSignOut: () => void;
  onInvitePlayer: (target: OnlinePresence, mapId: MapId) => Promise<void>;
  onAcceptInvite: (invite: BattleInvite) => Promise<void>;
  onDeclineInvite: (inviteId: string) => Promise<void>;
  onCancelInvite: (inviteId: string) => Promise<void>;
  onStandDuelPad: (padId: DuelPadId | null) => void;
  onUpdatePrepMatch: (patch: { mapId?: MapId; deck?: number[]; ready?: boolean }) => Promise<void>;
  onLeavePrepMatch: () => Promise<void>;
  onStartCampaignStage: (stageNumber: number) => void;
  onStartSandbox: (mapId: MapId) => void;
  onMarkCutsceneSeen: () => void;
  onAscendUnit: (unitId: number) => { ok: boolean; reason?: string };
  onUpgradePermanentTrait: (traitId: PermanentTraitId) => { ok: boolean; reason?: string };
  onStartBattle: () => void;
}

export const LobbyView: React.FC<LobbyViewProps> = ({
  profile,
  selectedMapId,
  selectedMode,
  selectedDifficulty,
  muted,
  onlinePlayers,
  incomingInvites,
  outgoingInvites,
  duelPadStates,
  prepMatch,
  onToggleMute,
  onSelectMap,
  onSelectMode,
  onSelectDifficulty,
  onSelectOrUnlockHero,
  onEquipPet,
  onEquipTrait,
  onUpdateDeck,
  onOpenSanctuary,
  onOpenAdmin,
  onUpdateDisplayName,
  onSignOut,
  onInvitePlayer,
  onAcceptInvite,
  onDeclineInvite,
  onCancelInvite,
  onStandDuelPad,
  onUpdatePrepMatch,
  onLeavePrepMatch,
  onStartCampaignStage,
  onStartSandbox,
  onMarkCutsceneSeen,
  onAscendUnit,
  onUpgradePermanentTrait,
  onStartBattle,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<LobbySceneEngine | null>(null);

  const [drawer, setDrawer] = useState<LobbyDrawerTab>(null);
  const [focusedNpcId, setFocusedNpcId] = useState<LobbyNpcId | null>(null);
  const [npcDialogueStep, setNpcDialogueStep] = useState(0);
  const [standingPadId, setStandingPadId] = useState<DuelPadId | null>(null);
  const [storyIntroScene, setStoryIntroScene] = useState<1 | 2 | 3 | null>(null);
  const [storyProgressPct, setStoryProgressPct] = useState<number>(0);
  const [activeCutsceneStage, setActiveCutsceneStage] = useState<SeasonStageDef | null>(null);
  const [cutsceneBeatIdx, setCutsceneBeatIdx] = useState(0);
  const [cutsceneBeatProgressPct, setCutsceneBeatProgressPct] = useState<number>(0);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const onMarkCutsceneSeenRef = useRef(onMarkCutsceneSeen);
  onMarkCutsceneSeenRef.current = onMarkCutsceneSeen;
  const onStartCampaignStageRef = useRef(onStartCampaignStage);
  onStartCampaignStageRef.current = onStartCampaignStage;

  const [unitFilter, setUnitFilter] = useState<UnitCategoryFilter>('plant');
  const [unitOwnership, setUnitOwnership] = useState<OwnershipFilter>('all');
  const [selectedSlot, setSelectedSlot] = useState<number>(0);

  const [gearSubTab, setGearSubTab] = useState<'pets' | 'traits' | 'ascend' | 'blessings'>('pets');
  const [gearFeedback, setGearFeedback] = useState<string | null>(null);
  const [traitFilter, setTraitFilter] = useState<OwnershipFilter>('all');

  const [inviteMapId, setInviteMapId] = useState<MapId>(selectedMapId);
  const [sandboxMapId, setSandboxMapId] = useState<MapId>(selectedMapId);
  const [playAiExpanded, setPlayAiExpanded] = useState<boolean>(false);
  const [inviteBusyId, setInviteBusyId] = useState<string | null>(null);

  const [heroFeedback, setHeroFeedback] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState(profile.displayName);
  const [isFullscreen, setIsFullscreen] = useState(() => isFullscreenActive());

  // Mobile Hub Thumbstick State
  const stickRef = useRef<HTMLDivElement | null>(null);
  const stickPointerId = useRef<number | null>(null);
  const [stickOffset, setStickOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const onStandPadRef = useRef(onStandDuelPad);
  onStandPadRef.current = onStandDuelPad;

  const activeHero = HERO_MAP[profile.equippedHero] || HERO_MAP.jm;
  const activePet = PET_MAP[profile.equippedPet] || PETS[0];
  const isAdmin = isAuthorizedAdminProfile(profile);

  const nowMs = Date.now();
  const activeOnline = useMemo(() => {
    return onlinePlayers.filter(
      (p) => nowMs - p.lastActiveMs < 180000 && p.status !== 'away'
    );
  }, [onlinePlayers, nowMs]);

  const otherOnlinePlayers = useMemo(() => {
    return activeOnline.filter((p) => p.uid !== profile.uid);
  }, [activeOnline, profile.uid]);

  useEffect(() => {
    setNameInput(profile.displayName);
  }, [profile.displayName]);

  useEffect(() => {
    const container = mountRef.current;
    const overlay = overlayCanvasRef.current;
    if (!container || !overlay) return;
    const engine = new LobbySceneEngine(
      container,
      overlay,
      profile.equippedHero,
      profile.equippedPet,
      selectedMapId,
      (npcId) => {
        setDrawer(null);
        setFocusedNpcId(npcId);
        if (npcId) soundEngine.playDialogueStep(0);
      },
      () => {
        setFocusedNpcId(null);
        setDrawer('online');
      },
      (padId) => {
        setStandingPadId(padId);
        if (padId) soundEngine.playPadEnter();
        onStandPadRef.current(padId);
      },
      (padId) => {
        setStandingPadId(padId);
        soundEngine.playPadEnter();
        onStandPadRef.current(padId);
      }
    );
    engineRef.current = engine;
    const onResize = () => {
      engine.resize();
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setSelection(
      profile.equippedHero,
      profile.equippedPet,
      selectedMapId
    );
  }, [profile.equippedHero, profile.equippedPet, selectedMapId]);

  useEffect(() => {
    engineRef.current?.setOnlinePlayers(otherOnlinePlayers);
  }, [otherOnlinePlayers]);

  useEffect(() => {
    engineRef.current?.setDuelPadStates(duelPadStates);
  }, [duelPadStates]);

  // Transport straight into Prep modal when an online Duel Pad match enters 'prep'
  useEffect(() => {
    if (prepMatch && prepMatch.status === 'prep') {
      setFocusedNpcId(null);
      setDrawer('prep');
      soundEngine.playCutsceneBeat('warp');
    }
  }, [prepMatch?.id, prepMatch?.status]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(isFullscreenActive());
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Reset & pause thumbstick whenever an NPC cutscene, story cutscene, or drawer opens so touch input never sticks
  useEffect(() => {
    const blocked =
      focusedNpcId !== null ||
      drawer !== null ||
      activeCutsceneStage !== null ||
      storyIntroScene !== null;
    engineRef.current?.setMovementPaused(blocked);
    if (blocked) {
      stickPointerId.current = null;
      setStickOffset({ x: 0, y: 0 });
      engineRef.current?.clearAllHeldInputs();
    }
  }, [focusedNpcId, drawer, activeCutsceneStage, storyIntroScene]);

  // Mandatory Unskippable 3-Scene Season 1 AI Storyline Cutscene Sequence (Voiced & Borderless Subtitles)
  useEffect(() => {
    if (storyIntroScene === null) {
      engineRef.current?.setIntroCutsceneScene(null);
      return;
    }
    const sceneDef = SEASON_1_INTRO_SCENES[storyIntroScene - 1];
    if (!sceneDef) return;

    if (storyIntroScene === 1) {
      prefetchCutsceneLines(
        SEASON_1_INTRO_SCENES.map((sc) => ({
          speaker: 'Narrator',
          text: sc.narration,
          mood: sc.title,
        }))
      );
    }

    let expectedMs = sceneDef.durationMs;
    const startedAt = Date.now();
    engineRef.current?.setIntroCutsceneScene(storyIntroScene, expectedMs / 1000);
    setStoryProgressPct(0);

    const tickId = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const pct = Math.min(100, (elapsed / Math.max(1000, expectedMs)) * 100);
      setStoryProgressPct(pct);
    }, 50);

    const stopVoice = playCutsceneVoice({
      speaker: 'Narrator',
      text: sceneDef.narration,
      mood: sceneDef.title,
      muted: mutedRef.current,
      fallbackDurationMs: sceneDef.durationMs,
      postSpeechPauseMs: 700,
      onDurationReady: (totalMs) => {
        expectedMs = totalMs;
        engineRef.current?.setIntroCutsceneScene(storyIntroScene, totalMs / 1000);
      },
      onComplete: () => {
        window.clearInterval(tickId);
        if (storyIntroScene === 1) {
          soundEngine.playCutsceneBeat('alert');
          setStoryIntroScene(2);
        } else if (storyIntroScene === 2) {
          soundEngine.playCutsceneBeat('warp');
          setStoryIntroScene(3);
        } else {
          setStoryIntroScene(null);
          engineRef.current?.setIntroCutsceneScene(null);
          onMarkCutsceneSeenRef.current();
          soundEngine.playUpgrade();
          setDrawer('campaign');
        }
      },
    });

    return () => {
      window.clearInterval(tickId);
      stopVoice();
    };
  }, [storyIntroScene]);

  // Season 1 Commander Chapter Briefing Auto-Timed Voiced Subtitles
  useEffect(() => {
    if (!activeCutsceneStage || storyIntroScene !== null) return;
    const beats = activeCutsceneStage.storyCutscene;
    const beat = beats[Math.min(cutsceneBeatIdx, beats.length - 1)];
    if (!beat) return;

    if (cutsceneBeatIdx === 0) {
      prefetchCutsceneLines(
        beats.map((b) => ({ speaker: b.speaker, text: b.line, mood: b.mood }))
      );
    }

    let expectedMs = 5500;
    const startedAt = Date.now();
    setCutsceneBeatProgressPct(0);

    const tickId = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const pct = Math.min(100, (elapsed / Math.max(1000, expectedMs)) * 100);
      setCutsceneBeatProgressPct(pct);
    }, 50);

    const stopVoice = playCutsceneVoice({
      speaker: beat.speaker,
      text: beat.line,
      mood: beat.mood,
      muted: mutedRef.current,
      postSpeechPauseMs: 650,
      onDurationReady: (totalMs) => {
        expectedMs = totalMs;
      },
      onComplete: () => {
        window.clearInterval(tickId);
        if (cutsceneBeatIdx >= beats.length - 1) {
          const st = activeCutsceneStage;
          setActiveCutsceneStage(null);
          soundEngine.playUpgrade();
          onStartCampaignStageRef.current(st.stageNumber);
        } else {
          const nextIdx = cutsceneBeatIdx + 1;
          setCutsceneBeatIdx(nextIdx);
          const nextBeat = beats[nextIdx];
          if (nextBeat) soundEngine.playCutsceneBeat(nextBeat.sfx);
        }
      },
    });

    return () => {
      window.clearInterval(tickId);
      stopVoice();
    };
  }, [activeCutsceneStage, cutsceneBeatIdx, storyIntroScene]);

  useEffect(() => {
    setNpcDialogueStep(0);
  }, [focusedNpcId]);

  useEffect(() => {
    engineRef.current?.setDialogueStep(npcDialogueStep);
  }, [npcDialogueStep]);

  // Walkable Hub WASD / Arrow keys + Space jump + Enter Start Battle + Strict Cutscene Key-Block
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Strictly block ALL keyboard dismissal (Escape, Spacebar, Enter) during the mandatory storyline cutscene
      if (storyIntroScene !== null) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        if (drawer !== null) {
          setDrawer(null);
          return;
        }
        if (focusedNpcId !== null) {
          setFocusedNpcId(null);
          engineRef.current?.focusNpc(null, true);
          return;
        }
      }

      if (drawer !== null || activeCutsceneStage !== null) return;

      if (e.key === 'Enter') {
        e.preventDefault();
        setPlayAiExpanded(false);
        setDrawer('play_menu');
        soundEngine.playUiTap();
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        engineRef.current?.triggerJump();
        return;
      }

      if (
        e.code === 'KeyW' ||
        e.code === 'KeyA' ||
        e.code === 'KeyS' ||
        e.code === 'KeyD' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        if (focusedNpcId !== null) {
          setFocusedNpcId(null);
          engineRef.current?.focusNpc(null, true);
        }
        engineRef.current?.setKeyHeld(e.code, true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      engineRef.current?.setKeyHeld(e.code, false);
    };

    const onBlur = () => {
      engineRef.current?.clearAllHeldInputs();
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [drawer, focusedNpcId, storyIntroScene, activeCutsceneStage, onStartBattle]);

  const focusNpcStation = (npcId: LobbyNpcId, forceTeleport = false) => {
    setDrawer(null);
    setFocusedNpcId(npcId);
    engineRef.current?.focusNpc(npcId, false, forceTeleport);
  };

  const dismissNpcDialogue = () => {
    setFocusedNpcId(null);
    engineRef.current?.focusNpc(null, true);
  };

  const triggerUnskippableSeasonIntro = () => {
    setFocusedNpcId(null);
    setDrawer(null);
    engineRef.current?.focusNpc(null, true);
    soundEngine.playCutsceneBeat('chime');
    setStoryIntroScene(1);
  };

  const openCampaignPortal = () => {
    setFocusedNpcId(null);
    engineRef.current?.focusNpc(null, true);
    if (!profile.seasonCutsceneSeen) {
      triggerUnskippableSeasonIntro();
    } else {
      setDrawer('campaign');
    }
  };

  const beginSeasonStageCutscene = (stage: SeasonStageDef) => {
    setFocusedNpcId(null);
    setDrawer(null);
    engineRef.current?.focusNpc(null, true);
    setActiveCutsceneStage(stage);
    setCutsceneBeatIdx(0);
    const firstBeat = stage.storyCutscene[0];
    if (firstBeat) soundEngine.playCutsceneBeat(firstBeat.sfx);
  };

  const handleNpcPrimaryAction = (npcId: LobbyNpcId) => {
    setFocusedNpcId(null);
    engineRef.current?.focusNpc(null, true);
    if (npcId === 'ai_campaign') {
      openCampaignPortal();
    } else if (npcId === 'multiplayer_hub') {
      setDrawer('online');
    } else if (npcId === 'sandbox_guide') {
      onStartSandbox(selectedMapId);
    } else if (npcId === 'gacha') {
      onOpenSanctuary('units');
    } else if (npcId === 'deck') {
      setDrawer('deck');
    } else if (npcId === 'gear') {
      setDrawer('traits_pets');
    }
  };

  const handleNpcSecondaryAction = (npcId: LobbyNpcId) => {
    setFocusedNpcId(null);
    engineRef.current?.focusNpc(null, true);
    if (npcId === 'ai_campaign') {
      if (!profile.seasonCutsceneSeen) {
        triggerUnskippableSeasonIntro();
        return;
      }
      const unlockedMax = Math.max(1, Math.min(6, profile.seasonMaxStage || 1));
      const stage = SEASON_1_MAP[unlockedMax] || SEASON_1_STAGES[0];
      beginSeasonStageCutscene(stage);
    } else if (npcId === 'multiplayer_hub') {
      setDrawer('prep');
    } else if (npcId === 'sandbox_guide') {
      setSandboxMapId(selectedMapId);
      setDrawer('sandbox');
    } else if (npcId === 'gacha') {
      onOpenSanctuary('traits');
    } else if (npcId === 'gear') {
      onOpenSanctuary('heroes');
    }
  };

  const updateStickFromPointer = (clientX: number, clientY: number) => {
    if (focusedNpcId !== null || drawer !== null) return;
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

  const toggleFullscreen = async () => {
    const res = await toggleLandscapeFullscreen();
    setIsFullscreen(res.active);
  };

  const handleHeroClick = (heroId: HeroId) => {
    const res = onSelectOrUnlockHero(heroId);
    if (!res.ok) {
      setHeroFeedback(res.reason || 'Cannot unlock hero');
      window.setTimeout(() => setHeroFeedback(null), 2600);
    } else {
      setHeroFeedback(null);
    }
  };

  const assignUnitToSelectedSlot = (unitId: number) => {
    const next = [...profile.equippedDeck];
    const existingIdx = next.indexOf(unitId);
    if (existingIdx === selectedSlot) return;
    if (existingIdx !== -1) {
      const prevInTarget = next[selectedSlot];
      next[selectedSlot] = unitId;
      next[existingIdx] = prevInTarget;
    } else {
      next[selectedSlot] = unitId;
    }
    onUpdateDeck(next);
  };

  const unlockedUnitIds = Object.keys(profile.unlockedUnits).map(Number);
  const ownedUnitCount = unlockedUnitIds.length;
  const lockedUnitCount = Math.max(0, UNITS.length - ownedUnitCount);

  const filteredUnits = useMemo(() => {
    const list = UNITS.filter((u) => {
      if (unitFilter !== 'all' && u.category !== unitFilter) return false;
      const owned = (profile.unlockedUnits[String(u.id)] || 0) > 0;
      if (unitOwnership === 'unlocked' && !owned) return false;
      if (unitOwnership === 'locked' && owned) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      const aO = (profile.unlockedUnits[String(a.id)] || 0) > 0 ? 1 : 0;
      const bO = (profile.unlockedUnits[String(b.id)] || 0) > 0 ? 1 : 0;
      if (aO !== bO) return bO - aO;
      return a.id - b.id;
    });
  }, [unitFilter, unitOwnership, profile.unlockedUnits]);

  const unlockedTraitsMap = profile.unlockedTraits || {};
  const ownedTraitCount = Object.keys(unlockedTraitsMap).length;
  const lockedTraitCount = Math.max(0, TRAITS.length - ownedTraitCount);

  const filteredTraits = useMemo(() => {
    const list = TRAITS.filter((t) => {
      const owned = (unlockedTraitsMap[t.id] || 0) > 0;
      if (traitFilter === 'unlocked' && !owned) return false;
      if (traitFilter === 'locked' && owned) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      const aO = (unlockedTraitsMap[a.id] || 0) > 0 ? 1 : 0;
      const bO = (unlockedTraitsMap[b.id] || 0) > 0 ? 1 : 0;
      return bO - aO;
    });
  }, [traitFilter, unlockedTraitsMap]);

  const mapIds = Object.keys(MAPS) as MapId[];
  const latestInvite = incomingInvites[0] || null;
  const focusedNpc = focusedNpcId ? LOBBY_NPC_MAP[focusedNpcId] : null;

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-slate-950">
      {/* Live Walkable 3D Hub Plaza Viewport + Projected Multiplayer Nameplates */}
      <div
        ref={mountRef}
        className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing"
      />
      <canvas
        ref={overlayCanvasRef}
        className="pointer-events-none absolute inset-0 z-10 h-full w-full"
      />

      {/* CLEAN ADAPTIVE TOP BAR (Scales cleanly between Phone & Desktop PC) */}
      {storyIntroScene === null && !activeCutsceneStage && (
        <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-1 px-2 pt-2 sm:gap-2 sm:px-3.5 lg:px-5 lg:pt-2.5">
          {/* Left: Brand Pill + Sanctuary World Pill */}
          <div className="pointer-events-auto flex min-w-0 items-center gap-1 sm:gap-1.5 lg:gap-2">
            <button
              type="button"
              onClick={() => {
                setDrawer(null);
                dismissNpcDialogue();
              }}
              className="hud-pill-brand hud-top-pill flex items-center gap-1 px-2 sm:gap-1.5 sm:px-3 lg:px-4"
            >
              <span className="font-display whitespace-nowrap text-[11px] font-black tracking-tight text-white min-[460px]:text-[12px] lg:text-[15px]">
                Verdant Clash 3D
              </span>
              <span className="hidden rounded-full bg-amber-300 px-1.5 py-0.5 text-[9px] font-black leading-none text-slate-950 min-[460px]:inline-block lg:text-[10px]">
                v16
              </span>
            </button>

            <button
              type="button"
              data-testid="realm-sanctuary-tab"
              onClick={() => onOpenSanctuary('units')}
              className="hud-pill-world hud-top-pill hidden items-center gap-1.5 whitespace-nowrap px-3 font-bold hover:brightness-110 sm:flex lg:px-4 lg:text-[12.5px]"
            >
              <span>Hub Plaza</span>
              <span className="opacity-60">•</span>
              <span className="text-teal-100">Sanctuary World</span>
            </button>
          </div>

          {/* Center: Golden Nectar Currency Pill */}
          <div className="pointer-events-auto shrink-0">
            <div
              data-testid="hub-nectar-pill"
              className="hud-pill-nectar hud-top-pill flex items-center gap-1 px-2.5 sm:gap-1.5 sm:px-4 lg:px-5"
            >
              <Sparkles className="h-3 w-3 shrink-0 fill-amber-100 text-amber-100 sm:h-3.5 sm:w-3.5 lg:h-4 lg:w-4" />
              <span className="font-mono-num text-[11.5px] font-black tracking-tight text-white sm:text-[13px] lg:text-[16px]">
                {profile.goldenNectar.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Right: Profile Pill, Shield/Rank, Audio, Settings */}
          <div className="pointer-events-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() => setDrawer(drawer === 'account' ? null : 'account')}
              aria-label="Profile & Account"
              className="hud-pill hud-top-pill flex items-center gap-1.5 px-2 font-bold hover:bg-slate-800 sm:px-2.5 lg:px-3.5"
            >
              <UserCheck className="h-3.5 w-3.5 shrink-0 text-sky-300 lg:h-4 lg:w-4" />
              <span className="hidden max-w-[78px] truncate sm:inline lg:max-w-[130px] lg:text-[12.5px]">
                {profile.displayName}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setDrawer(drawer === 'heroes' ? null : 'heroes')}
              aria-label="Hero Wardens & Rank"
              title={`Equipped: ${activeHero.name}`}
              className="hud-pill hud-top-icon relative flex items-center justify-center hover:bg-slate-800"
            >
              <Shield className="h-3.5 w-3.5 text-slate-100 lg:h-4 lg:w-4" />
              {profile.crownRelicUnlocked && (
                <Crown className="absolute -right-0.5 -top-0.5 h-3 w-3 text-amber-300" />
              )}
            </button>

            {isAdmin && (
              <button
                type="button"
                data-testid="admin-open-btn"
                onClick={onOpenAdmin}
                aria-label="Admin Console"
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
              className="hud-pill hud-top-icon flex items-center justify-center hover:bg-slate-800"
            >
              {muted ? (
                <VolumeX className="h-3.5 w-3.5 text-rose-400 lg:h-4 lg:w-4" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-emerald-300 lg:h-4 lg:w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setDrawer(drawer === 'maps' ? null : 'maps')}
              aria-label="Arena Settings"
              title="Arena Maps & Settings"
              className="hud-pill hud-top-icon flex items-center justify-center text-slate-100 hover:bg-slate-800"
            >
              <Settings className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
            </button>

            <button
              type="button"
              data-testid="enlarge-fullscreen-btn"
              onClick={toggleFullscreen}
              aria-label="Enlarge and switch to landscape"
              title="Enlarge & Landscape"
              className="hud-pill hud-top-icon hidden items-center justify-center text-slate-100 hover:bg-slate-800 sm:flex"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5 text-emerald-300 lg:h-4 lg:w-4" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5 text-amber-300 lg:h-4 lg:w-4" />
              )}
            </button>
          </div>
        </header>
      )}

      {/* Non-Blocking Incoming Battle Invite Banner */}
      {latestInvite && (
        <div
          data-testid="incoming-invite-banner"
          className="pointer-events-auto td-panel fixed right-2.5 top-12 z-30 flex max-w-xs items-center gap-2 rounded-xl border-amber-400/70 px-2.5 py-1.5 shadow-xl lg:top-16"
        >
          <HeroAvatarIcon heroId={latestInvite.fromHeroId} size={24} />
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black leading-tight text-white">
              {latestInvite.fromName} invites you
            </p>
            <p className="text-[9px] font-semibold text-amber-300">
              1v1 · {MAPS[latestInvite.mapId].name}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              disabled={inviteBusyId === latestInvite.id}
              onClick={async () => {
                setInviteBusyId(latestInvite.id);
                try {
                  await onAcceptInvite(latestInvite);
                } finally {
                  setInviteBusyId(null);
                }
              }}
              className="td-btn bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              Accept
            </button>
            <button
              type="button"
              disabled={inviteBusyId === latestInvite.id}
              onClick={() => onDeclineInvite(latestInvite.id)}
              className="td-btn bg-slate-800 text-rose-300 hover:bg-slate-700"
            >
              Decline
            </button>
          </div>
        </div>
      )}

      {/* Interactive NPC Cutscene Dialogue (Compact panel, pauses joystick) */}
      {focusedNpc && drawer === null && (() => {
        const steps = focusedNpc.dialogueSteps;
        const safeStepIdx = Math.min(npcDialogueStep, Math.max(0, steps.length - 1));
        const activeStep = steps[safeStepIdx];
        return (
          <div
            data-testid="npc-dialogue-bubble"
            className="pointer-events-none fixed inset-x-2 bottom-1.5 z-30 flex justify-center"
          >
            <div className="pointer-events-auto td-panel flex w-[min(78vw,640px)] flex-col gap-1.5 rounded-[10px] px-2.5 py-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <div
                    style={{ backgroundColor: focusedNpc.shirtColor, borderColor: focusedNpc.trimColor }}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] border text-white"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="font-display text-[13px] font-black leading-none text-white">
                        {focusedNpc.name}
                      </h2>
                      <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[8px] font-extrabold text-amber-300">
                        {activeStep?.speakerMood || focusedNpc.roleTitle}
                      </span>
                      <span className="font-mono-num text-[9px] font-bold text-slate-400">
                        {safeStepIdx + 1}/{steps.length}
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] leading-snug text-slate-100">
                      &ldquo;{activeStep?.line || focusedNpc.greeting}&rdquo;
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="npc-walk-back-btn"
                  onClick={dismissNpcDialogue}
                  aria-label="Leave conversation"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-rose-600 text-white hover:bg-rose-500"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-slate-800/90 pt-1.5">
                {(activeStep?.choices || []).map((choice, idx) => {
                  const variantCls =
                    choice.variant === 'emerald'
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      : choice.variant === 'amber'
                      ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                      : choice.variant === 'sky'
                      ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/60 hover:bg-sky-500/30'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700';
                  const testId =
                    choice.action === 'primary'
                      ? 'npc-primary-btn'
                      : choice.action === 'secondary'
                      ? 'npc-secondary-btn'
                      : `npc-choice-${idx}`;
                  return (
                    <button
                      key={`${choice.label}-${idx}`}
                      type="button"
                      data-testid={testId}
                      onClick={() => {
                        if (choice.nextStep !== undefined) {
                          setNpcDialogueStep(choice.nextStep);
                          soundEngine.playDialogueStep(choice.nextStep);
                        } else if (choice.action === 'primary') {
                          handleNpcPrimaryAction(focusedNpc.id);
                        } else if (choice.action === 'secondary') {
                          handleNpcSecondaryAction(focusedNpc.id);
                        } else {
                          dismissNpcDialogue();
                        }
                      }}
                      className={`td-btn whitespace-nowrap transition active:scale-95 ${variantCls}`}
                    >
                      {choice.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Center Duel Stand-In Pad Status Pill (when Hero stands in P1 Box / P2 Box) */}
      {standingPadId && drawer === null && !focusedNpc && !activeCutsceneStage && storyIntroScene === null && (
        <div
          data-testid="duel-pad-status-banner"
          className="pointer-events-auto fixed bottom-[114px] left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 td-panel rounded-[9px] border-emerald-400/70 px-2.5 py-1.5 shadow-xl min-[661px]:bottom-[56px] lg:bottom-[74px]"
        >
          <div className="flex items-center gap-1.5 text-[10px] font-black">
            {DUEL_PADS.map((pad) => {
              const occ = duelPadStates[pad.id];
              const isMe = standingPadId === pad.id;
              return (
                <span
                  key={pad.id}
                  style={{ borderColor: pad.color }}
                  className="rounded border bg-slate-900/90 px-1.5 py-0.5 text-white"
                >
                  {pad.shortLabel}:{' '}
                  <span style={{ color: pad.color }}>
                    {occ ? occ.displayName.slice(0, 10) : isMe ? profile.displayName.slice(0, 10) : 'Empty'}
                  </span>
                </span>
              );
            })}
          </div>
          <button
            type="button"
            data-testid="enter-duel-prep-btn"
            onClick={() => {
              setDrawer('prep');
              soundEngine.playCutsceneBeat('warp');
            }}
            className="td-btn bg-emerald-500 text-slate-950 hover:bg-emerald-400"
          >
            Enter Prep
          </button>
        </div>
      )}

      {/* MANDATORY UNSKIPPABLE 3-SCENE SEASON 1 AI STORYLINE CUTSCENE (Borderless Cinema Subtitles) */}
      {storyIntroScene !== null && (() => {
        const scene = SEASON_1_INTRO_SCENES[storyIntroScene - 1];
        if (!scene) return null;
        return (
          <div
            data-testid="season-intro-unskippable-cutscene"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            className="pointer-events-auto fixed inset-0 z-50 flex flex-col justify-between"
          >
            {/* Top cinematic letterbox scrim (NO SKIP BUTTON) */}
            <div className="cinema-top-scrim flex items-center justify-between px-4 pb-8 pt-3 lg:px-8 lg:pt-5">
              <div className="flex items-center gap-2.5">
                <span
                  style={{ backgroundColor: scene.accentHex }}
                  className="h-2.5 w-2.5 rounded-full shadow"
                />
                <span className="font-display text-[11px] font-black uppercase tracking-[0.16em] text-white drop-shadow lg:text-[13px]">
                  Season 1 Chronicle · Scene {scene.sceneNumber} of 3
                </span>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200/90 drop-shadow lg:text-[12px]">
                {scene.cameraHint}
              </span>
            </div>

            {/* Bottom borderless movie subtitle scrim */}
            <div className="cinema-subtitle-scrim px-5 pb-5 pt-14 text-center sm:px-10 lg:pb-8 lg:pt-20">
              <div key={storyIntroScene} className="animate-subtitle-in mx-auto max-w-3xl">
                <p
                  style={{ color: scene.accentHex }}
                  className="font-display text-[11px] font-black uppercase tracking-[0.2em] drop-shadow lg:text-[13px]"
                >
                  {scene.title}
                </p>
                <p className="cinema-subtitle-text mt-1.5 font-semibold text-white">
                  {scene.narration}
                </p>
                <div className="mx-auto mt-3.5 h-1 max-w-md overflow-hidden rounded-full bg-white/15">
                  <div
                    style={{
                      width: `${storyProgressPct}%`,
                      backgroundColor: scene.accentHex,
                    }}
                    className="h-full rounded-full transition-[width] duration-75"
                  />
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Season 1 Chapter Commander Briefing (Borderless Voiced Cinema Subtitles + Auto-Advance) */}
      {activeCutsceneStage && storyIntroScene === null && (() => {
        const beats = activeCutsceneStage.storyCutscene;
        const beat = beats[Math.min(cutsceneBeatIdx, beats.length - 1)];
        const isLast = cutsceneBeatIdx >= beats.length - 1;
        return (
          <div
            data-testid="season-story-cutscene"
            className="pointer-events-auto fixed inset-0 z-40 flex flex-col justify-between"
          >
            {/* Minimal top letterbox scrim */}
            <div className="cinema-top-scrim flex items-center justify-between px-4 pb-8 pt-3 lg:px-8 lg:pt-5">
              <div className="flex items-center gap-2.5">
                <span
                  style={{ color: activeCutsceneStage.accentHex }}
                  className="font-display text-[11px] font-black uppercase tracking-[0.14em] drop-shadow lg:text-[13px]"
                >
                  {activeCutsceneStage.title} · {MAPS[activeCutsceneStage.mapId].name}
                </span>
                <span className="font-mono-num text-[10px] font-bold text-slate-300 lg:text-[12px]">
                  ({cutsceneBeatIdx + 1}/{beats.length})
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  stopCutsceneVoice();
                  setActiveCutsceneStage(null);
                }}
                className="rounded-full bg-slate-950/65 px-3 py-1 text-[11px] font-bold text-slate-200 ring-1 ring-white/20 transition hover:bg-slate-900 lg:px-4 lg:py-1.5 lg:text-[12px]"
              >
                Back
              </button>
            </div>

            {/* Bottom borderless movie subtitle scrim */}
            <div className="cinema-subtitle-scrim px-5 pb-5 pt-16 sm:px-10 lg:pb-8 lg:pt-24">
              <div
                key={`${activeCutsceneStage.stageNumber}-${cutsceneBeatIdx}`}
                className="animate-subtitle-in mx-auto flex max-w-3xl flex-col items-center text-center"
              >
                <div className="flex items-center gap-2.5">
                  <HeroAvatarIcon heroId={activeCutsceneStage.heroId} size={28} />
                  <span
                    style={{ color: beat.accentHex }}
                    className="font-display text-[12px] font-black uppercase tracking-wider drop-shadow lg:text-[14px]"
                  >
                    {beat.speaker}
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-slate-300 drop-shadow lg:text-[11px]">
                    · {beat.mood}
                  </span>
                </div>

                <p className="cinema-subtitle-text mt-2 font-semibold text-white">
                  &ldquo;{beat.line}&rdquo;
                </p>

                <div className="mt-3 flex w-full max-w-lg items-center gap-3">
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/15">
                    <div
                      style={{
                        width: `${cutsceneBeatProgressPct}%`,
                        backgroundColor: beat.accentHex,
                      }}
                      className="h-full rounded-full transition-[width] duration-75"
                    />
                  </div>
                  <button
                    type="button"
                    data-testid="cutscene-next-btn"
                    onClick={() => {
                      stopCutsceneVoice();
                      if (isLast) {
                        const s = activeCutsceneStage;
                        setActiveCutsceneStage(null);
                        soundEngine.playUpgrade();
                        onStartCampaignStage(s.stageNumber);
                      } else {
                        const nextIdx = cutsceneBeatIdx + 1;
                        setCutsceneBeatIdx(nextIdx);
                        const nextBeat = beats[nextIdx];
                        if (nextBeat) soundEngine.playCutsceneBeat(nextBeat.sfx);
                      }
                    }}
                    className="flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500 px-3.5 py-1.5 text-[11px] font-black text-slate-950 shadow-lg transition hover:bg-emerald-400 active:scale-95 lg:px-4 lg:py-2 lg:text-[12.5px]"
                  >
                    <Swords className="h-3.5 w-3.5" />
                    <span>{isLast ? 'Start Battle!' : 'Next'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Adaptive Bottom-Left Virtual Thumbstick + Bottom-Right Jump Offset + High-Contrast PLAY BATTLE CTA */}
      {drawer === null && !focusedNpc && !activeCutsceneStage && storyIntroScene === null && (
        <>
          <div className="pointer-events-auto fixed bottom-[58px] left-2.5 z-20 min-[661px]:bottom-3 min-[661px]:left-4 lg:bottom-4 lg:left-5">
            <div
              ref={stickRef}
              aria-label="Walk Hero Joystick"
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
              className="hud-thumbstick hud-stick-scaled relative flex touch-none items-center justify-center"
            >
              <div
                style={{ transform: `translate(${stickOffset.x}px, ${stickOffset.y}px)` }}
                className="hud-thumbstick-knob hud-knob-scaled"
              />
            </div>
          </div>

          <div className="pointer-events-none fixed bottom-[58px] right-2.5 z-20 flex flex-col items-end gap-1.5 min-[661px]:bottom-3 min-[661px]:right-4 lg:bottom-4 lg:right-5">
            <button
              type="button"
              onClick={() => engineRef.current?.triggerJump()}
              aria-label="Jump"
              className="pointer-events-auto hud-jump-btn hud-jump-scaled mr-1 flex flex-col items-center justify-center font-extrabold active:scale-95"
            >
              <ArrowUp className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
              <span>Jump</span>
            </button>

            <button
              type="button"
              data-start="true"
              data-testid="hub-play-battle-btn"
              onClick={() => {
                setPlayAiExpanded(false);
                setDrawer('play_menu');
                soundEngine.playUiTap();
              }}
              className="pointer-events-auto hud-cta-play hud-play-scaled flex items-center gap-1.5 whitespace-nowrap font-display font-black uppercase tracking-wide transition hover:brightness-110 active:scale-95"
            >
              <Swords className="h-4 w-4 lg:h-5 lg:w-5" />
              <span>PLAY BATTLE</span>
            </button>
          </div>
        </>
      )}

      {/* UNIFIED ADAPTIVE MODALS */}
      {drawer !== null && storyIntroScene === null && (
        <div className="gacha-overlay pointer-events-auto fixed inset-0 z-30 flex items-center justify-center">
          <div
            data-testid={`lobby-drawer-${drawer}`}
            className="td-panel td-modal flex flex-col overflow-hidden rounded-xl"
          >
            <div className="gacha-header flex shrink-0 items-center justify-between px-3 py-2 lg:px-4 lg:py-2.5">
              <h2 className="ui-title-text font-display font-black leading-none text-slate-950">
                {drawer === 'play_menu' && 'Choose Battle Mode'}
                {drawer === 'campaign' && 'Season 1 Story Campaign (AI)'}
                {drawer === 'prep' &&
                  (prepMatch
                    ? `Duel Prep · ${prepMatch.hostName} vs ${prepMatch.guestName}`
                    : 'Pre-Match Duel Prep (Pick Map & Edit Deck)')}
                {drawer === 'sandbox' && 'Unlimited Solo Sandbox Lab'}
                {drawer === 'online' && `Online Wardens (${activeOnline.length} Live)`}
                {drawer === 'heroes' && 'Select Hero Warden & Rank'}
                {drawer === 'maps' && 'Arena Map & Match Rules'}
                {drawer === 'deck' && `Unit Vault & Loadout (${ownedUnitCount}/${UNITS.length})`}
                {drawer === 'traits_pets' && 'Gear Forge · Pets, Traits & Nectar Ascensions'}
                {drawer === 'account' && 'Warden Account'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  if (drawer === 'prep' && prepMatch) {
                    void onLeavePrepMatch();
                  }
                  setDrawer(null);
                }}
                aria-label="Close drawer"
                className="gtd-close-btn flex h-7 w-7 items-center justify-center hover:brightness-110"
              >
                <X className="h-4 w-4 stroke-[3]" />
              </button>
            </div>

            <div className="mx-2.5 my-2 min-h-0 flex-1 overflow-y-auto rounded-[8px] border-[2.5px] border-slate-950 bg-[#151b28] custom-scroll p-2.5 sm:p-3.5 lg:mx-3">
              {/* === PLAY BATTLE 4-MODE LAUNCHER (Campaign, AI Battles, Multiplayer, Sandbox) === */}
              {drawer === 'play_menu' && (
                <div className="flex flex-col gap-3">
                  <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                    <button
                      type="button"
                      data-testid="play-mode-campaign"
                      onClick={() => {
                        soundEngine.playUiTap();
                        openCampaignPortal();
                      }}
                      className="td-subpanel group flex flex-col items-start justify-between rounded-xl border border-emerald-500/45 p-3 text-left transition hover:border-emerald-400 hover:bg-emerald-950/35 active:scale-[0.98]"
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
                          <MapIcon className="h-4 w-4" />
                        </span>
                        <span className="font-mono-num text-[10px] font-black text-emerald-300">
                          {Math.max(profile.seasonFirstClears?.length || 0, Math.min(6, (profile.seasonMaxStage || 1) - 1))}/6
                        </span>
                      </div>
                      <div className="mt-2.5">
                        <h3 className="font-display text-[13px] font-black text-white lg:text-[15px]">
                          Campaign
                        </h3>
                        <p className="mt-0.5 text-[10px] leading-snug text-slate-300 lg:text-[11px]">
                          Season 1 storyline &amp; 6 adaptive Garden Commanders.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      data-testid="play-mode-ai"
                      onClick={() => {
                        onSelectMode('ai');
                        setPlayAiExpanded(true);
                        soundEngine.playUiTap();
                      }}
                      className={`td-subpanel group flex flex-col items-start justify-between rounded-xl border p-3 text-left transition active:scale-[0.98] ${
                        playAiExpanded
                          ? 'border-amber-400 bg-amber-950/35 ring-1 ring-amber-400/60'
                          : 'border-amber-500/45 hover:border-amber-400 hover:bg-amber-950/25'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-400/20 text-amber-300">
                          <Swords className="h-4 w-4" />
                        </span>
                        <span className="text-[10px] font-black uppercase text-amber-300">
                          {selectedDifficulty}
                        </span>
                      </div>
                      <div className="mt-2.5">
                        <h3 className="font-display text-[13px] font-black text-white lg:text-[15px]">
                          AI Battles
                        </h3>
                        <p className="mt-0.5 text-[10px] leading-snug text-slate-300 lg:text-[11px]">
                          Pick any biome map &amp; AI difficulty for quick skirmishes.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      data-testid="play-mode-multiplayer"
                      onClick={() => {
                        soundEngine.playUiTap();
                        setDrawer('online');
                      }}
                      className="td-subpanel group flex flex-col items-start justify-between rounded-xl border border-sky-500/45 p-3 text-left transition hover:border-sky-400 hover:bg-sky-950/35 active:scale-[0.98]"
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/20 text-sky-300">
                          <Users className="h-4 w-4" />
                        </span>
                        <span className="font-mono-num text-[10px] font-black text-sky-300">
                          {activeOnline.length} Live
                        </span>
                      </div>
                      <div className="mt-2.5">
                        <h3 className="font-display text-[13px] font-black text-white lg:text-[15px]">
                          Multiplayer
                        </h3>
                        <p className="mt-0.5 text-[10px] leading-snug text-slate-300 lg:text-[11px]">
                          Challenge live online Wardens or queue 1v1 Duel Prep.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      data-testid="play-mode-sandbox"
                      onClick={() => {
                        soundEngine.playUiTap();
                        setSandboxMapId(selectedMapId);
                        setDrawer('sandbox');
                      }}
                      className="td-subpanel group flex flex-col items-start justify-between rounded-xl border border-violet-500/45 p-3 text-left transition hover:border-violet-400 hover:bg-violet-950/35 active:scale-[0.98]"
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/20 text-violet-300">
                          <FlaskConical className="h-4 w-4" />
                        </span>
                        <span className="text-[10px] font-black uppercase text-violet-300">
                          45 Units
                        </span>
                      </div>
                      <div className="mt-2.5">
                        <h3 className="font-display text-[13px] font-black text-white lg:text-[15px]">
                          Sandbox
                        </h3>
                        <p className="mt-0.5 text-[10px] leading-snug text-slate-300 lg:text-[11px]">
                          Unlimited Dew, zero placement limits &amp; dual-side testing.
                        </p>
                      </div>
                    </button>
                  </div>

                  {/* Inline AI Battles Configurator (Map + Difficulty + Start Battle) */}
                  {playAiExpanded && (
                    <div
                      data-testid="play-ai-configurator"
                      className="td-subpanel flex flex-col gap-2.5 rounded-xl border border-amber-400/50 p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="font-display text-[12px] font-black text-amber-300 lg:text-[14px]">
                            AI Battle Setup
                          </h4>
                          <p className="text-[10px] text-slate-300 lg:text-[11px]">
                            Select biome map and AI tactician difficulty, then launch!
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {(['easy', 'normal', 'nightmare'] as Difficulty[]).map((d) => (
                            <button
                              key={d}
                              type="button"
                              data-testid={`ai-diff-${d}`}
                              onClick={() => onSelectDifficulty(d)}
                              className={`td-btn capitalize ${
                                selectedDifficulty === d
                                  ? d === 'nightmare'
                                    ? 'bg-rose-500 text-white'
                                    : 'bg-amber-400 text-slate-950'
                                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                              }`}
                            >
                              {d}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                        {mapIds.map((mId) => {
                          const m = MAPS[mId];
                          const active = selectedMapId === mId;
                          return (
                            <button
                              key={mId}
                              type="button"
                              data-testid={`ai-map-${mId}`}
                              onClick={() => onSelectMap(mId)}
                              className={`flex flex-col items-start rounded-lg border p-2 text-left transition ${
                                active
                                  ? 'border-emerald-400 bg-emerald-950/50 ring-1 ring-emerald-400/50'
                                  : 'border-slate-700 bg-slate-900/80 hover:border-slate-500'
                              }`}
                            >
                              <span
                                style={{ backgroundColor: m.themeAccent }}
                                className="h-1.5 w-6 rounded-full"
                              />
                              <span className="mt-1 font-display text-[10.5px] font-extrabold text-white lg:text-[12px]">
                                {m.name}
                              </span>
                              <span className="mt-0.5 text-[8.5px] leading-tight text-slate-300 lg:text-[9.5px]">
                                {m.mechanicName}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => setPlayAiExpanded(false)}
                          className="td-btn bg-slate-800 text-slate-300 hover:bg-slate-700"
                        >
                          Hide Setup
                        </button>
                        <button
                          type="button"
                          data-testid="launch-ai-battle-btn"
                          onClick={() => {
                            setDrawer(null);
                            onSelectMode('ai');
                            onStartBattle();
                          }}
                          className="td-btn flex items-center gap-1.5 bg-emerald-500 px-4 py-1.5 text-slate-950 hover:bg-emerald-400"
                        >
                          <Play className="h-3.5 w-3.5 fill-slate-950" />
                          <span>Start AI Battle ({MAPS[selectedMapId].name})</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* === SEASON 1 CAMPAIGN STAGES (6 Garden Commanders + Counter-AI) === */}
              {drawer === 'campaign' && (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-slate-900/80 px-2.5 py-1.5 text-[10px] font-bold text-slate-300">
                    <div className="flex items-center gap-2">
                      <span>Outsmart 6 Rogue Garden Commanders — adaptive AI learns to counter your board!</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid="replay-season-intro-btn"
                        onClick={() => triggerUnskippableSeasonIntro()}
                        className="td-btn flex items-center gap-1 bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40 hover:bg-amber-500/30"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Replay Intro Story</span>
                      </button>
                      <span className="font-mono-num font-black text-amber-300">
                        Cleared: {Math.max(profile.seasonFirstClears?.length || 0, Math.min(6, (profile.seasonMaxStage || 1) - 1))}/6
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {SEASON_1_STAGES.map((stage) => {
                      const unlockedMax = Math.max(1, profile.seasonMaxStage || 1);
                      const isUnlocked = stage.stageNumber <= unlockedMax;
                      const isCleared =
                        Boolean(profile.seasonFirstClears?.includes(stage.stageNumber)) ||
                        stage.stageNumber < unlockedMax;
                      const m = MAPS[stage.mapId];
                      return (
                        <div
                          key={stage.stageNumber}
                          style={{ borderColor: isUnlocked ? stage.accentHex : '#334155' }}
                          className={`flex flex-col justify-between rounded-lg border p-2.5 ${
                            isUnlocked ? 'bg-slate-900/90' : 'bg-slate-950/60 opacity-55'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1">
                              <span
                                style={{ color: stage.accentHex }}
                                className="text-[9px] font-black uppercase"
                              >
                                {m.name}
                              </span>
                              <span className="rounded bg-amber-400/15 px-1.5 py-0.5 font-mono-num text-[8.5px] font-black text-amber-300">
                                +{stage.nectarReward.toLocaleString()} Nectar
                              </span>
                            </div>
                            <h3 className="mt-0.5 font-display text-[11.5px] font-black text-white">
                              {stage.title}
                            </h3>
                            <p className="mt-0.5 text-[9.5px] leading-tight text-slate-300">
                              vs <strong className="text-rose-300">{stage.enemyName}</strong> · {stage.difficulty.toUpperCase()}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[8px] font-bold text-sky-300">
                                {stage.tacticLabel}
                              </span>
                              {!isCleared && (
                                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono-num text-[8px] font-black text-emerald-300">
                                  +{stage.firstClearBonus} 1st Clear
                                </span>
                              )}
                              {stage.unlocksCrownRelic && (
                                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[8px] font-black text-amber-300">
                                  Crown Relic
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-[8.5px] leading-tight text-slate-400">
                              {stage.subtitle}
                            </p>
                          </div>

                          <button
                            type="button"
                            data-testid={`campaign-stage-${stage.stageNumber}`}
                            disabled={!isUnlocked}
                            onClick={() => beginSeasonStageCutscene(stage)}
                            className={`td-btn mt-2 flex w-full items-center justify-center gap-1 ${
                              !isUnlocked
                                ? 'cursor-not-allowed bg-slate-800 text-slate-500'
                                : isCleared
                                ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                                : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                            }`}
                          >
                            {!isUnlocked ? (
                              <>
                                <Lock className="h-3 w-3" /> Complete Ch.{stage.stageNumber - 1}
                              </>
                            ) : isCleared ? (
                              <>
                                <BookOpen className="h-3 w-3" /> Replay Stage
                              </>
                            ) : (
                              <>
                                <Play className="h-3 w-3 fill-slate-950" /> Play Chapter
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* === DUEL PAD PRE-MATCH PREP (Pick Map First + Live 6-Card Deck Edit Before Start) === */}
              {drawer === 'prep' && (() => {
                const isLivePrep = Boolean(prepMatch);
                const isHost = prepMatch ? prepMatch.hostUid === profile.uid : true;
                const activeMapId = prepMatch ? prepMatch.mapId : selectedMapId;
                const myDeck = prepMatch
                  ? isHost
                    ? prepMatch.hostDeck
                    : prepMatch.guestDeck
                  : profile.equippedDeck;
                const myReady = prepMatch ? (isHost ? prepMatch.hostReady : prepMatch.guestReady) : false;
                const oppReady = prepMatch ? (isHost ? prepMatch.guestReady : prepMatch.hostReady) : false;

                const assignPrepSlot = (unitId: number) => {
                  const next = [...myDeck];
                  const existingIdx = next.indexOf(unitId);
                  if (existingIdx === selectedSlot) return;
                  if (existingIdx !== -1) {
                    const prevInTarget = next[selectedSlot];
                    next[selectedSlot] = unitId;
                    next[existingIdx] = prevInTarget;
                  } else {
                    next[selectedSlot] = unitId;
                  }
                  if (prepMatch) {
                    void onUpdatePrepMatch({ deck: next });
                  }
                  onUpdateDeck(next);
                };

                return (
                  <div className="flex flex-col gap-2">
                    {/* Step 1: Pick Battle Biome Map */}
                    <div>
                      <p className="mb-1 text-[9px] font-black uppercase text-amber-300">
                        1. Pick Arena Map {isLivePrep && !isHost ? '(Host Selects Map)' : ''}
                      </p>
                      <div className="grid grid-cols-5 gap-1">
                        {mapIds.map((mId) => {
                          const m = MAPS[mId];
                          const active = activeMapId === mId;
                          return (
                            <button
                              key={mId}
                              type="button"
                              disabled={isLivePrep && !isHost}
                              onClick={() => {
                                onSelectMap(mId);
                                if (prepMatch && isHost) {
                                  void onUpdatePrepMatch({ mapId: mId });
                                }
                              }}
                              className={`rounded-[7px] border p-1.5 text-left transition ${
                                active
                                  ? 'border-emerald-400 bg-emerald-950/50'
                                  : 'border-slate-700 bg-slate-900/80 hover:border-slate-500'
                              }`}
                            >
                              <span
                                style={{ backgroundColor: m.themeAccent }}
                                className="block h-1 w-5 rounded-full"
                              />
                              <p className="mt-1 truncate text-[9px] font-black text-white">{m.name}</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Step 2: Edit 6-Card Deck */}
                    <div>
                      <p className="mb-1 text-[9px] font-black uppercase text-sky-300">
                        2. Edit Your 6-Card Deck (Tap Slot, then Owned Unit)
                      </p>
                      <div className="grid grid-cols-6 gap-1">
                        {myDeck.map((uId, idx) => {
                          const u = UNIT_MAP[uId];
                          if (!u) return null;
                          const isSel = selectedSlot === idx;
                          const rc = RARITY_COLORS[u.rarity] || RARITY_COLORS.Common;
                          return (
                            <button
                              key={`prep-slot-${uId}-${idx}`}
                              type="button"
                              onClick={() => setSelectedSlot(idx)}
                              style={{ borderColor: isSel ? '#FBBF24' : rc.border }}
                              className={`flex items-center gap-1 rounded-md border px-1 py-1 text-left ${
                                isSel ? 'bg-amber-950/60 ring-1 ring-amber-400' : 'bg-slate-900/90'
                              }`}
                            >
                              <UnitSpriteIcon unitId={u.id} size={16} />
                              <span className="truncate text-[8.5px] font-bold text-white">
                                #{idx + 1} {u.name.split(' ')[0]}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="mt-1.5 grid max-h-[118px] grid-cols-4 gap-1 overflow-y-auto custom-scroll sm:grid-cols-6">
                        {unlockedUnitIds.map((id) => {
                          const u = UNIT_MAP[id];
                          if (!u) return null;
                          const inDeck = myDeck.includes(u.id);
                          return (
                            <button
                              key={`prep-pick-${u.id}`}
                              type="button"
                              onClick={() => assignPrepSlot(u.id)}
                              className={`flex items-center gap-1 rounded border px-1 py-0.5 text-left ${
                                inDeck
                                  ? 'border-emerald-400 bg-emerald-950/50'
                                  : 'border-slate-700 bg-slate-900/80 hover:bg-slate-800'
                              }`}
                            >
                              <UnitSpriteIcon unitId={u.id} size={14} />
                              <span className="truncate text-[8px] font-bold text-white">
                                {u.name.split(' ')[0]}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Step 3: Ready / Start */}
                    <div className="flex items-center justify-between gap-2 border-t border-slate-800 pt-1.5">
                      {isLivePrep ? (
                        <div className="text-[9px] font-bold text-slate-300">
                          You: <span className={myReady ? 'text-emerald-400' : 'text-amber-300'}>{myReady ? 'READY' : 'Editing'}</span>
                          {' · '}
                          Opponent: <span className={oppReady ? 'text-emerald-400' : 'text-amber-300'}>{oppReady ? 'READY' : 'Editing'}</span>
                        </div>
                      ) : (
                        <div className="text-[9px] font-bold text-slate-300">
                          Practice Duel · Map: <span className="text-emerald-300">{MAPS[activeMapId].name}</span>
                        </div>
                      )}

                      <div className="flex items-center gap-1.5">
                        {isLivePrep && (
                          <button
                            type="button"
                            onClick={() => {
                              void onLeavePrepMatch();
                              setDrawer(null);
                            }}
                            className="td-btn bg-slate-800 text-rose-300 hover:bg-slate-700"
                          >
                            Leave Pad
                          </button>
                        )}
                        <button
                          type="button"
                          data-testid="prep-ready-btn"
                          onClick={() => {
                            if (isLivePrep) {
                              void onUpdatePrepMatch({ ready: !myReady });
                            } else {
                              setDrawer(null);
                              onSelectMode('local_duel');
                              onStartBattle();
                            }
                          }}
                          className={`td-btn flex items-center gap-1 px-3 ${
                            myReady
                              ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                              : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                          }`}
                        >
                          <Swords className="h-3 w-3" />
                          <span>
                            {isLivePrep ? (myReady ? 'Cancel Ready' : 'Lock Ready') : 'Start Duel'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* === SANDBOX MAP SELECTOR === */}
              {drawer === 'sandbox' && (
                <div className="flex flex-col gap-2">
                  <div className="rounded-[7px] border border-sky-500/35 bg-slate-900/80 px-2.5 py-1.5 text-[9.5px] font-bold text-slate-200">
                    Unlimited Sandbox: Zero placement limits, All 45 units unlocked to place freely, and toggle between Side 1 (Ally) &amp; Side 2 (Enemy) anytime!
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                    {mapIds.map((mId) => {
                      const m = MAPS[mId];
                      const active = sandboxMapId === mId;
                      return (
                        <button
                          key={mId}
                          type="button"
                          onClick={() => setSandboxMapId(mId)}
                          className={`flex flex-col items-start rounded-[8px] border p-2 text-left transition ${
                            active
                              ? 'border-sky-400 bg-sky-950/50'
                              : 'border-slate-700 bg-slate-900/75 hover:border-slate-500'
                          }`}
                        >
                          <span
                            style={{ backgroundColor: m.themeAccent }}
                            className="h-1.5 w-6 rounded-full"
                          />
                          <h3 className="mt-1 font-display text-[11px] font-extrabold text-white">
                            {m.name}
                          </h3>
                          <p className="mt-0.5 text-[8.5px] leading-tight text-slate-300">
                            {m.mechanicName}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      data-testid="launch-sandbox-btn"
                      onClick={() => {
                        setDrawer(null);
                        onStartSandbox(sandboxMapId);
                      }}
                      className="td-btn flex items-center gap-1.5 bg-sky-500 px-4 text-slate-950 hover:bg-sky-400"
                    >
                      <FlaskConical className="h-3.5 w-3.5" />
                      <span>Launch Sandbox on {MAPS[sandboxMapId].name}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* === ONLINE WARDENS === */}
              {drawer === 'online' && (
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 rounded-[7px] border border-slate-800 bg-slate-900/90 px-2 py-1">
                    <span className="text-[10px] font-black text-emerald-300">
                      YOU: {profile.displayName} ({activeOnline.length} live)
                    </span>
                    <select
                      aria-label="Challenge Map"
                      value={inviteMapId}
                      onChange={(e) => setInviteMapId(e.target.value as MapId)}
                      className="h-6 rounded-[6px] border border-slate-700 bg-slate-950 px-2 text-[10px] font-bold text-white outline-none focus:border-emerald-400"
                    >
                      {mapIds.map((mId) => (
                        <option key={mId} value={mId}>
                          {MAPS[mId].name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {otherOnlinePlayers.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-[8px] border border-slate-800 bg-slate-900/60 px-3 py-5 text-center">
                      <Users className="h-6 w-6 text-slate-500" />
                      <p className="mt-1 text-[11px] font-bold text-slate-200">
                        No other online Wardens right now
                      </p>
                      <p className="mt-0.5 max-w-sm text-[9px] text-slate-400">
                        When players join on another device, they walk around the 3D Hub Plaza and appear here to invite.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {otherOnlinePlayers.map((p) => {
                        const pendingOut = outgoingInvites.find(
                          (inv) => inv.toUid === p.uid && inv.status === 'pending'
                        );
                        const activeLabel =
                          p.status === 'in_match'
                            ? 'In Match'
                            : nowMs - p.lastActiveMs < 35000
                            ? 'Active'
                            : 'Lobby';
                        return (
                          <div
                            key={p.uid}
                            className="td-subpanel flex items-center justify-between gap-2 rounded-[7px] p-1.5"
                          >
                            <div className="flex min-w-0 items-center gap-1.5">
                              <HeroAvatarIcon heroId={p.heroId} size={26} />
                              <div className="min-w-0">
                                <p className="text-[10px] font-extrabold text-white">
                                  {p.displayName}{' '}
                                  <span className="text-[9px] text-emerald-300">· {activeLabel}</span>
                                </p>
                                <p className="text-[9px] text-slate-400">
                                  {HERO_MAP[p.heroId]?.name} · {p.wins}W-{p.losses}L · {MAPS[p.mapId]?.name}
                                </p>
                              </div>
                            </div>

                            {pendingOut ? (
                              <button
                                type="button"
                                onClick={() => onCancelInvite(pendingOut.id)}
                                className="td-btn shrink-0 bg-slate-800 text-amber-300 hover:bg-slate-700"
                              >
                                Cancel
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={p.status === 'in_match' || inviteBusyId === p.uid}
                                onClick={async () => {
                                  setInviteBusyId(p.uid);
                                  try {
                                    await onInvitePlayer(p, inviteMapId);
                                  } finally {
                                    setInviteBusyId(null);
                                  }
                                }}
                                className="td-btn flex shrink-0 items-center gap-1 bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500"
                              >
                                <Swords className="h-3 w-3" /> Invite
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* === HEROES === */}
              {drawer === 'heroes' && (
                <div className="flex flex-col gap-1.5">
                  {heroFeedback && (
                    <div className="rounded-[7px] bg-rose-500/20 px-2 py-1 text-[10px] font-bold text-rose-300 ring-1 ring-rose-500/40">
                      {heroFeedback}
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                    {HEROES.map((hero) => {
                      const unlocked = profile.unlockedHeroes.includes(hero.id);
                      const equipped = profile.equippedHero === hero.id;
                      return (
                        <div
                          key={hero.id}
                          className={`flex flex-col justify-between rounded-[8px] border p-2 ${
                            equipped
                              ? 'border-emerald-400 bg-emerald-950/40'
                              : 'border-slate-700 bg-slate-900/75'
                          }`}
                        >
                          <div>
                            <div className="flex items-center gap-1.5">
                              <HeroAvatarIcon heroId={hero.id} size={28} />
                              <div className="min-w-0">
                                <h3 className="font-display text-[11px] font-extrabold leading-tight text-white">
                                  {hero.name}
                                </h3>
                                <p className="text-[9px] font-semibold leading-tight text-slate-400">
                                  {hero.title}
                                </p>
                              </div>
                            </div>
                            <p className="mt-1.5 text-[9px] leading-snug text-slate-300">
                              <strong className="text-amber-300">[Q] {hero.activeSkillName}:</strong>{' '}
                              {hero.activeSkillDesc}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleHeroClick(hero.id)}
                            className={`td-btn mt-2 flex w-full items-center justify-center gap-1 ${
                              equipped
                                ? 'bg-emerald-500 text-slate-950'
                                : unlocked
                                ? 'bg-slate-800 text-white hover:bg-slate-700'
                                : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                            }`}
                          >
                            {equipped ? (
                              'Equipped'
                            ) : unlocked ? (
                              'Select'
                            ) : (
                              <>
                                <Lock className="h-3 w-3" /> {hero.unlockCostNectar.toLocaleString()}
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* === MAPS & MATCH RULES === */}
              {drawer === 'maps' && (
                <div className="flex flex-col gap-2">
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {mapIds.map((mId) => {
                      const m = MAPS[mId];
                      const active = selectedMapId === mId;
                      return (
                        <button
                          key={mId}
                          type="button"
                          onClick={() => onSelectMap(mId)}
                          className={`flex flex-col items-start rounded-[8px] border p-2 text-left transition ${
                            active
                              ? 'border-emerald-400 bg-emerald-950/40'
                              : 'border-slate-700 bg-slate-900/75 hover:border-slate-500'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between">
                            <span
                              style={{ backgroundColor: m.themeAccent }}
                              className="h-1.5 w-6 rounded-full"
                            />
                            {active && (
                              <span className="text-[8px] font-black text-emerald-300">ACTIVE</span>
                            )}
                          </div>
                          <h3 className="mt-1 font-display text-[11px] font-extrabold leading-tight text-white">
                            {m.name}
                          </h3>
                          <p className="mt-0.5 text-[9px] leading-tight text-slate-300">
                            <strong className="text-amber-300">{m.mechanicName}:</strong> {m.mechanicDesc}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <div className="td-subpanel rounded-[8px] p-1.5">
                      <p className="text-[9px] font-bold text-slate-400">Solo / Lab Mode</p>
                      <div className="mt-1 grid grid-cols-3 gap-1">
                        <button
                          type="button"
                          onClick={() => onSelectMode('ai')}
                          className={`td-btn ${
                            selectedMode === 'ai'
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          vs AI
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectMode('sandbox')}
                          className={`td-btn ${
                            selectedMode === 'sandbox'
                              ? 'bg-sky-500 text-slate-950'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          Sandbox
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectMode('local_duel')}
                          className={`td-btn ${
                            selectedMode === 'local_duel'
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          2P Prep
                        </button>
                      </div>
                    </div>

                    <div className="td-subpanel rounded-[8px] p-1.5">
                      <p className="text-[9px] font-bold text-slate-400">AI Difficulty</p>
                      <div className="mt-1 grid grid-cols-3 gap-1">
                        {(['easy', 'normal', 'nightmare'] as Difficulty[]).map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => onSelectDifficulty(d)}
                            className={`td-btn capitalize ${
                              selectedDifficulty === d
                                ? d === 'nightmare'
                                  ? 'bg-rose-500 text-white'
                                  : 'bg-amber-400 text-slate-950'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {d}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* === COMPACT UNIT VAULT & BATTLE DECK (No Next button annoyance, clean compact grid) === */}
              {drawer === 'deck' && (
                <div className="flex flex-col gap-1.5">
                  {/* 6 Selectable Slots */}
                  <div className="grid grid-cols-3 gap-1 sm:grid-cols-6">
                    {profile.equippedDeck.map((uId, idx) => {
                      const u = UNIT_MAP[uId];
                      if (!u) return null;
                      const stars = profile.unlockedUnits[String(uId)] || 1;
                      const rc = RARITY_COLORS[u.rarity] || RARITY_COLORS.Common;
                      const tag = getUnitRoleTag(u);
                      const isSel = selectedSlot === idx;
                      return (
                        <button
                          key={`${uId}-${idx}`}
                          type="button"
                          data-testid={`deck-slot-${idx}`}
                          onClick={() => setSelectedSlot(idx)}
                          style={{ borderColor: isSel ? '#FBBF24' : rc.border }}
                          className={`flex items-center gap-1 rounded-[7px] border px-1.5 py-1 text-left transition ${
                            isSel
                              ? 'bg-amber-950/55 ring-1 ring-amber-400'
                              : 'bg-slate-900/90 hover:bg-slate-800'
                          }`}
                        >
                          <UnitSpriteIcon unitId={u.id} size={18} />
                          <div className="min-w-0 flex-1">
                            <span className="block text-[9px] font-bold leading-tight text-white">
                              #{idx + 1} {u.name.split(' ')[0]}
                            </span>
                            <div className="mt-0.5 flex items-center gap-1 leading-tight">
                              <UnitLayerLogos unit={u} size={9} />
                              <span
                                style={{ color: tag.accentHex }}
                                className="text-[8px] font-black uppercase"
                              >
                                {stars}★
                              </span>
                              {u.category === 'summoner' && (
                                <span className="font-mono-num text-[8px] font-black text-emerald-300">
                                  +{getSummonerPassiveDewRate(u.rarity)}/s
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Category Tabs + Ownership Filter */}
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <div
                      role="tablist"
                      aria-label="Unit Category Tabs"
                      className="flex items-center gap-0.5 rounded-[7px] bg-slate-900 p-0.5"
                    >
                      {(
                        [
                          ['plant', 'Defenders'],
                          ['summoner', 'Summoners'],
                          ['support', 'Support'],
                          ['farm', 'Farms'],
                          ['all', 'All'],
                        ] as const
                      ).map(([cat, label]) => (
                        <button
                          key={cat}
                          type="button"
                          role="tab"
                          aria-selected={unitFilter === cat}
                          data-testid={`unit-tab-${cat}`}
                          onClick={() => setUnitFilter(cat)}
                          className={`td-btn whitespace-nowrap ${
                            unitFilter === cat
                              ? 'bg-emerald-500 text-slate-950'
                              : 'text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1">
                      {(
                        [
                          ['all', 'All'],
                          ['unlocked', `Owned (${ownedUnitCount})`],
                          ['locked', `Locked (${lockedUnitCount})`],
                        ] as const
                      ).map(([own, label]) => (
                        <button
                          key={own}
                          type="button"
                          onClick={() => setUnitOwnership(own)}
                          className={`td-btn whitespace-nowrap ${
                            unitOwnership === own
                              ? 'bg-sky-500 text-slate-950'
                              : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Compact Responsive Grid of Filtered Units */}
                  {filteredUnits.length === 0 ? (
                    <div className="rounded-[8px] border border-slate-800 bg-slate-900/75 p-3 text-center text-[10px] text-slate-300">
                      No units match this filter yet. Open Pods in Sanctuary World!
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      {filteredUnits.map((u) => {
                        const owned = unlockedUnitIds.includes(u.id);
                        const inDeck = profile.equippedDeck.includes(u.id);
                        const stars = profile.unlockedUnits[String(u.id)] || 0;
                        const rc = RARITY_COLORS[u.rarity] || RARITY_COLORS.Common;
                        const tag = getUnitRoleTag(u);
                        return (
                          <button
                            key={u.id}
                            type="button"
                            data-testid={`roster-unit-${u.id}`}
                            disabled={!owned}
                            onClick={() => assignUnitToSelectedSlot(u.id)}
                            style={{ borderColor: inDeck ? '#10B981' : rc.border }}
                            className={`flex items-center gap-1.5 rounded-[7px] border px-1.5 py-1.5 text-left transition active:scale-[0.98] ${
                              !owned
                                ? 'cursor-not-allowed bg-slate-900/40 opacity-50'
                                : inDeck
                                ? 'bg-emerald-950/55'
                                : 'bg-slate-900/90 hover:bg-slate-800'
                            }`}
                          >
                            <UnitSpriteIcon unitId={u.id} size={24} />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-1">
                                <span className="text-[10px] font-extrabold leading-tight text-white">
                                  {u.name}
                                </span>
                                {inDeck && <Check className="h-3 w-3 shrink-0 text-emerald-400" />}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[9px] leading-tight lg:text-[10.5px]">
                                <span style={{ color: tag.accentHex }} className="text-[8px] font-black lg:text-[9.5px]">
                                  {tag.shortRole}
                                </span>
                                <UnitLayerLogos unit={u} size={10} />
                                <span className="font-mono-num font-bold text-sky-300">
                                  {u.cost} Dew
                                </span>
                                {u.category === 'summoner' && (
                                  <span className="font-mono-num rounded bg-emerald-500/15 px-1 font-black text-emerald-300">
                                    +{getSummonerPassiveDewRate(u.rarity)}/s
                                  </span>
                                )}
                              </div>
                              <p className="text-[8px] font-bold leading-tight text-slate-400 lg:text-[9.5px]">
                                {u.rarity} · {owned ? `${stars}★ Slot #${selectedSlot + 1}` : 'Pod Lock'}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* === GEAR FORGE: 3D PETS, ROOT TRAITS, NECTAR ASCENSIONS & PERMANENT BLESSINGS === */}
              {drawer === 'traits_pets' && (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        data-testid="gear-tab-pets"
                        onClick={() => setGearSubTab('pets')}
                        className={`td-btn ${
                          gearSubTab === 'pets'
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        3D Pets ({PETS.length})
                      </button>
                      <button
                        type="button"
                        data-testid="gear-tab-traits"
                        onClick={() => setGearSubTab('traits')}
                        className={`td-btn ${
                          gearSubTab === 'traits'
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        Root Traits ({ownedTraitCount}/{TRAITS.length})
                      </button>
                      <button
                        type="button"
                        data-testid="gear-tab-ascend"
                        onClick={() => setGearSubTab('ascend')}
                        className={`td-btn ${
                          gearSubTab === 'ascend'
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-slate-800 text-amber-300 hover:bg-slate-700'
                        }`}
                      >
                        Ascend Units
                      </button>
                      <button
                        type="button"
                        data-testid="gear-tab-blessings"
                        onClick={() => setGearSubTab('blessings')}
                        className={`td-btn ${
                          gearSubTab === 'blessings'
                            ? 'bg-sky-400 text-slate-950'
                            : 'bg-slate-800 text-sky-300 hover:bg-slate-700'
                        }`}
                      >
                        Blessings
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setDrawer(null);
                        onOpenSanctuary('traits');
                      }}
                      className="td-btn bg-violet-500 text-white hover:bg-violet-400"
                    >
                      Open Trait Pods
                    </button>
                  </div>

                  {gearFeedback && (
                    <div className="rounded-md bg-rose-500/20 px-2.5 py-1 text-[10px] font-bold text-rose-300 ring-1 ring-rose-500/40">
                      {gearFeedback}
                    </div>
                  )}

                  {gearSubTab === 'pets' ? (
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                      {PETS.map((pet) => {
                        const active = profile.equippedPet === pet.id;
                        return (
                          <button
                            key={pet.id}
                            type="button"
                            onClick={() => onEquipPet(pet.id)}
                            className={`flex items-center gap-1.5 rounded-[7px] border px-2 py-1.5 text-left ${
                              active
                                ? 'border-emerald-400 bg-emerald-950/40'
                                : 'border-slate-700 bg-slate-900/80 hover:border-slate-500'
                            }`}
                          >
                            <PetSpriteIcon petId={pet.id} size={24} />
                            <div className="min-w-0">
                              <p className="text-[10px] font-extrabold leading-tight text-white">
                                {pet.name}
                              </p>
                              <p className="mt-0.5 text-[9px] font-semibold leading-tight text-sky-300">
                                {formatCompactBuff(pet.buffLabel)}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : gearSubTab === 'traits' ? (
                    <>
                      <div className="flex items-center gap-1">
                        {(
                          [
                            ['all', 'All'],
                            ['unlocked', `Owned (${ownedTraitCount})`],
                            ['locked', `Locked (${lockedTraitCount})`],
                          ] as const
                        ).map(([f, lbl]) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setTraitFilter(f)}
                            className={`td-btn ${
                              traitFilter === f
                                ? 'bg-sky-500 text-slate-950'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                        {filteredTraits.map((t) => {
                          const star = unlockedTraitsMap[t.id] || 0;
                          const active = profile.equippedTrait === t.id;
                          const rc = RARITY_COLORS[t.rarity] || RARITY_COLORS.Common;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              disabled={star === 0}
                              onClick={() => onEquipTrait(active ? null : t.id)}
                              style={{ borderColor: active ? '#10B981' : rc.border }}
                              className={`flex items-center gap-1.5 rounded-[7px] border px-2 py-1.5 text-left ${
                                star === 0
                                  ? 'cursor-not-allowed bg-slate-900/35 opacity-45'
                                  : active
                                  ? 'bg-emerald-950/45'
                                  : 'bg-slate-900/85 hover:bg-slate-800'
                              }`}
                            >
                              <TraitLogoIcon traitId={t.id} size={24} />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-[10px] font-extrabold leading-tight text-white">
                                    {t.name}
                                  </span>
                                  <span className="shrink-0 text-[9px] font-bold text-amber-300">
                                    {star > 0 ? `${star}★` : 'Lock'}
                                  </span>
                                </div>
                                <p className="mt-0.5 text-[9px] font-semibold leading-tight text-sky-300">
                                  {formatCompactBuff(t.buffLabel)}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : gearSubTab === 'ascend' ? (
                    <div className="flex flex-col gap-2">
                      <div className="rounded-lg border border-amber-500/30 bg-slate-900/80 px-2.5 py-1.5 text-[10px] font-semibold text-slate-300">
                        Forge Golden Nectar at the Watermill to Ascend owned units (+8% Damage, Bug HP, or Dew Yield per Tier, up to Tier {MAX_ASCENSION_TIER}).
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                        {unlockedUnitIds.map((id) => {
                          const u = UNIT_MAP[id];
                          if (!u) return null;
                          const tier = profile.unitAscensions?.[String(id)] || 0;
                          const cost = computeUnitAscensionCost(u.rarity, tier);
                          const canAfford = cost !== null && profile.goldenNectar >= cost;
                          const rc = RARITY_COLORS[u.rarity] || RARITY_COLORS.Common;
                          return (
                            <div
                              key={`asc-${id}`}
                              style={{ borderColor: tier > 0 ? '#FBBF24' : rc.border }}
                              className="flex items-center justify-between gap-1.5 rounded-lg border bg-slate-900/85 p-2"
                            >
                              <div className="flex min-w-0 items-center gap-1.5">
                                <UnitSpriteIcon unitId={u.id} size={24} />
                                <div className="min-w-0">
                                  <p className="truncate text-[10px] font-extrabold text-white">
                                    {u.name}
                                  </p>
                                  <p className="text-[8.5px] font-bold text-amber-300">
                                    Tier {tier}/{MAX_ASCENSION_TIER} (+{tier * 8}%)
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                data-testid={`ascend-unit-${u.id}`}
                                disabled={cost === null}
                                onClick={() => {
                                  const res = onAscendUnit(u.id);
                                  if (!res.ok && res.reason) {
                                    setGearFeedback(res.reason);
                                    window.setTimeout(() => setGearFeedback(null), 2400);
                                  }
                                }}
                                className={`td-btn shrink-0 font-mono-num text-[9px] ${
                                  cost === null
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : canAfford
                                    ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                                    : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                {cost === null ? 'MAX' : `${cost.toLocaleString()}`}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      <div
                        className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                          profile.crownRelicUnlocked
                            ? 'border-amber-400 bg-amber-950/35'
                            : 'border-slate-700 bg-slate-900/80'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Crown
                            className={`h-5 w-5 shrink-0 ${
                              profile.crownRelicUnlocked ? 'text-amber-300' : 'text-slate-500'
                            }`}
                          />
                          <div>
                            <p className="text-[11px] font-black text-white">
                              Sanctuary Crown Relic {profile.crownRelicUnlocked ? '(Active)' : '(Locked)'}
                            </p>
                            <p className="text-[9px] text-slate-300">
                              Clear Season 1 Level 6 (Malakor) for +15% Dew Income, +10% Plant DMG, and +250 Tree HP permanently.
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        {PERMANENT_TRAIT_UPGRADES.map((up) => {
                          const lv = profile.permanentTraitLevels?.[up.id] || 0;
                          const cost = computePermanentTraitCost(up.id, lv);
                          const canAfford = cost !== null && profile.goldenNectar >= cost;
                          return (
                            <div
                              key={up.id}
                              className="flex flex-col justify-between rounded-lg border border-slate-700 bg-slate-900/90 p-2.5"
                            >
                              <div>
                                <div className="flex items-center justify-between">
                                  <h3 className="font-display text-[11px] font-black text-white">
                                    {up.name}
                                  </h3>
                                  <span className="font-mono-num text-[9px] font-black text-sky-300">
                                    Lv.{lv}/{up.maxLevel}
                                  </span>
                                </div>
                                <p className="mt-1 text-[9px] leading-snug text-slate-300">{up.desc}</p>
                                <p className="mt-1 text-[9px] font-bold text-emerald-300">
                                  {up.bonusPerLevelLabel}
                                </p>
                              </div>
                              <button
                                type="button"
                                data-testid={`upgrade-blessing-${up.id}`}
                                disabled={cost === null}
                                onClick={() => {
                                  const res = onUpgradePermanentTrait(up.id);
                                  if (!res.ok && res.reason) {
                                    setGearFeedback(res.reason);
                                    window.setTimeout(() => setGearFeedback(null), 2400);
                                  }
                                }}
                                className={`td-btn mt-2 flex w-full items-center justify-center gap-1 font-mono-num ${
                                  cost === null
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : canAfford
                                    ? 'bg-sky-400 text-slate-950 hover:bg-sky-300'
                                    : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                <Sparkles className="h-3 w-3" />
                                <span>{cost === null ? 'MAX LEVEL' : `Upgrade (${cost.toLocaleString()})`}</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* === ACCOUNT === */}
              {drawer === 'account' && (
                <div className="flex flex-col gap-2">
                  <div className="grid grid-cols-3 gap-1.5 text-center">
                    <div className="td-subpanel rounded-[7px] p-2">
                      <p className="text-[9px] text-slate-400">Wins</p>
                      <p className="font-mono-num text-[14px] font-extrabold text-emerald-400">
                        {profile.wins}
                      </p>
                    </div>
                    <div className="td-subpanel rounded-[7px] p-2">
                      <p className="text-[9px] text-slate-400">Losses</p>
                      <p className="font-mono-num text-[14px] font-extrabold text-rose-400">
                        {profile.losses}
                      </p>
                    </div>
                    <div className="td-subpanel rounded-[7px] p-2">
                      <p className="text-[9px] text-slate-400">Units</p>
                      <p className="font-mono-num text-[14px] font-extrabold text-sky-400">
                        {ownedUnitCount}/{UNITS.length}
                      </p>
                    </div>
                  </div>

                  <div className="td-subpanel rounded-[8px] p-2">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-slate-200">
                      <span className="truncate">Signed in: {profile.email}</span>
                      {isAdmin && <span className="text-[9px] font-black text-amber-300">ADMIN</span>}
                    </div>
                    <div className="mt-1.5 flex gap-1.5">
                      <input
                        type="text"
                        maxLength={32}
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        placeholder="Public Warden name"
                        className="h-7 flex-1 rounded-[7px] border border-slate-700 bg-slate-950 px-2 text-[11px] text-white outline-none focus:border-emerald-400"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const clean = nameInput.trim().slice(0, 32);
                          if (clean) onUpdateDisplayName(clean);
                        }}
                        className="td-btn bg-sky-500 text-slate-950 hover:bg-sky-400"
                      >
                        Save
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onSignOut}
                    className="td-btn flex items-center gap-1 self-start bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40 hover:bg-rose-500/30"
                  >
                    <LogOut className="h-3 w-3" /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CENTERED DARK FROSTED 6-BUTTON DOCK (Adaptive scaling for Phone & PC) */}
      {drawer === null && !focusedNpc && !activeCutsceneStage && storyIntroScene === null && (
        <nav
          aria-label="Hub Plaza Dock"
          className="pointer-events-auto fixed bottom-2 left-1/2 z-20 -translate-x-1/2 sm:bottom-3 lg:bottom-4"
        >
          <div className="hud-dock flex items-center gap-1 px-1.5 py-1 sm:gap-1.5 sm:px-2 sm:py-1.5 lg:gap-2 lg:px-2.5 lg:py-2">
            <button
              type="button"
              data-testid="online-tab-btn"
              onClick={() => {
                setFocusedNpcId(null);
                engineRef.current?.focusNpc(null, true);
                setDrawer('online');
              }}
              className="hud-dock-btn hud-dock-btn-scaled flex flex-col items-center justify-center gap-0.5"
            >
              <Users className="hud-dock-icon-scaled text-sky-300" />
              <span className="hud-dock-label-scaled whitespace-nowrap font-bold text-slate-100">
                Online ({activeOnline.length})
              </span>
            </button>

            <button
              type="button"
              data-testid="hub-btn-campaign"
              onClick={openCampaignPortal}
              className="hud-dock-btn hud-dock-btn-scaled flex flex-col items-center justify-center gap-0.5"
            >
              <MapIcon className="hud-dock-icon-scaled text-emerald-400" />
              <span className="hud-dock-label-scaled whitespace-nowrap font-bold text-slate-100">
                Campaign
              </span>
            </button>

            <button
              type="button"
              data-testid="hub-btn-sandbox"
              onClick={() => {
                setFocusedNpcId(null);
                engineRef.current?.focusNpc(null, true);
                setSandboxMapId(selectedMapId);
                setDrawer('sandbox');
              }}
              className="hud-dock-btn hud-dock-btn-scaled flex flex-col items-center justify-center gap-0.5"
            >
              <FlaskConical className="hud-dock-icon-scaled text-amber-300" />
              <span className="hud-dock-label-scaled whitespace-nowrap font-bold text-slate-100">
                Sandbox
              </span>
            </button>

            <button
              type="button"
              data-testid="hub-btn-deck"
              onClick={() => {
                setFocusedNpcId(null);
                engineRef.current?.focusNpc(null, true);
                setDrawer('deck');
              }}
              className="hud-dock-btn hud-dock-btn-scaled relative flex flex-col items-center justify-center gap-0.5"
            >
              <span className="absolute right-1.5 top-1 h-2 w-2 rounded-full bg-rose-500 ring-1 ring-slate-900" />
              <Layers className="hud-dock-icon-scaled text-fuchsia-300" />
              <span className="hud-dock-label-scaled whitespace-nowrap font-bold text-slate-100">
                Deck
              </span>
            </button>

            <button
              type="button"
              data-testid="hub-btn-gear"
              onClick={() => {
                setFocusedNpcId(null);
                engineRef.current?.focusNpc(null, true);
                setDrawer('traits_pets');
              }}
              className="hud-dock-btn hud-dock-btn-scaled flex flex-col items-center justify-center gap-0.5"
            >
              <Flame className="hud-dock-icon-scaled text-orange-400" />
              <span className="hud-dock-label-scaled whitespace-nowrap font-bold text-slate-100">
                Traits
              </span>
            </button>

            <button
              type="button"
              data-testid="hub-btn-gacha"
              onClick={() => onOpenSanctuary('units')}
              className="hud-dock-btn hud-dock-btn-scaled flex flex-col items-center justify-center gap-0.5"
            >
              <Sparkles className="hud-dock-icon-scaled text-lime-300" />
              <span className="hud-dock-label-scaled whitespace-nowrap font-bold text-slate-100">
                Summon
              </span>
            </button>
          </div>
        </nav>
      )}
    </div>
  );
};
