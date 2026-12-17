import React, { useCallback, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { soundEngine } from './audio/soundEngine';
import { AdminPanelDrawer } from './components/AdminPanelDrawer';
import { ArenaView } from './components/ArenaView';
import { AuthScreen } from './components/AuthScreen';
import { LandscapeManager } from './components/LandscapeManager';
import { LobbyView } from './components/LobbyView';
import { SanctuaryWorldView } from './components/SanctuaryWorldView';
import { HERO_MAP, TRAITS, UNITS, UNIT_MAP } from './data/roster';
import { SanctuaryStageMode } from './game/three/SanctuaryWorldEngine';
import {
  canHeroBeUnlocked,
  computePermanentTraitCost,
  computeUnitAscensionCost,
  isAuthorizedAdminProfile,
  performGachaPull,
  performTraitGachaPull,
  PermanentTraitId,
} from './game/rules';
import {
  SEASON_1_MAP,
} from './game/campaign';
import { ThreeArenaEngine } from './game/three/ThreeArenaEngine';
import {
  acceptBattleInvite,
  cancelBattleInvite,
  claimDuelPad,
  declineBattleInvite,
  fetchMatchOnce,
  finishOrAbortMatch,
  leaveDuelPad,
  loadOrCreateCloudProfile,
  markPresenceAway,
  saveCloudProfile,
  sendBattleInvite,
  signOutFirebase,
  subscribeAuth,
  subscribeDuelPads,
  subscribeIncomingInvites,
  subscribeMatchRoom,
  subscribeOnlinePlayers,
  subscribeOutgoingInvites,
  updateMatchPrep,
  upsertPresence,
} from './services/firebaseClient';
import {
  createDefaultProfile,
  loadProfile,
  saveProfile,
} from './services/profileStorage';
import {
  AdminSettings,
  BattleInvite,
  Difficulty,
  DuelPadId,
  DuelPadState,
  GachaBanner,
  GameMode,
  HeroId,
  MapId,
  MultiplayerMatch,
  OnlinePresence,
  PlayerProfile,
} from './types/game';

function hasAutostartParam(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

function getAutostartScreen(): 'lobby' | 'sanctuary' | 'arena' {
  if (typeof window === 'undefined') return 'lobby';
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') !== '1') return 'lobby';
  const v = params.get('view');
  if (v === 'lobby') return 'lobby';
  if (v === 'sanctuary') return 'sanctuary';
  return 'arena';
}

export default function App() {
  const [autostart] = useState<boolean>(() => hasAutostartParam());
  const [guestMode, setGuestMode] = useState<boolean>(false);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profileLoading, setProfileLoading] = useState<boolean>(true);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [screen, setScreen] = useState<'lobby' | 'sanctuary' | 'arena'>(() =>
    getAutostartScreen()
  );
  const [profile, setProfile] = useState<PlayerProfile>(() => createDefaultProfile());
  const [selectedMapId, setSelectedMapId] = useState<MapId>('sunlit_meadow');
  const [selectedMode, setSelectedMode] = useState<GameMode>('ai');
  const [selectedDifficulty, setSelectedDifficulty] = useState<Difficulty>('normal');
  const [seasonStageNumber, setSeasonStageNumber] = useState<number | undefined>(undefined);
  const [muted, setMuted] = useState<boolean>(false);

  const [onlinePlayers, setOnlinePlayers] = useState<OnlinePresence[]>([]);
  const [incomingInvites, setIncomingInvites] = useState<BattleInvite[]>([]);
  const [outgoingInvites, setOutgoingInvites] = useState<BattleInvite[]>([]);
  const [activeOnlineMatch, setActiveOnlineMatch] = useState<MultiplayerMatch | null>(null);
  const [duelPadStates, setDuelPadStates] = useState<Partial<Record<DuelPadId, DuelPadState | null>>>({});
  const [prepMatch, setPrepMatch] = useState<MultiplayerMatch | null>(null);

  const [sanctuaryTab, setSanctuaryTab] = useState<SanctuaryStageMode>('units');
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminSettings, setAdminSettings] = useState<AdminSettings>({
    dewMultiplier: 1,
    instantCooldowns: false,
    gameSpeed: 1,
    vfxIntensity: 'high',
  });

  const arenaEngineRef = useRef<ThreeArenaEngine | null>(null);
  const cloudSaveTimerRef = useRef<number | null>(null);
  const launchedMatchIdsRef = useRef<Set<string>>(new Set());
  const isAdmin = isAuthorizedAdminProfile(profile);

  if (fatalError) {
    throw fatalError;
  }

  // Subscribe to Firebase Auth & hydrate Cloud Firestore profile
  useEffect(() => {
    let active = true;
    const unsub = subscribeAuth(async (user) => {
      if (!active) return;
      setFirebaseUser(user);
      if (!user) {
        setProfile(createDefaultProfile());
        setOnlinePlayers([]);
        setIncomingInvites([]);
        setOutgoingInvites([]);
        setActiveOnlineMatch(null);
        setDuelPadStates({});
        setPrepMatch(null);
        setSeasonStageNumber(undefined);
        if (!autostart) setScreen('lobby');
        setProfileLoading(false);
        setAuthReady(true);
        return;
      }

      setProfileLoading(true);
      try {
        const cloudProfile = await loadOrCreateCloudProfile(user);
        if (!active) return;
        setProfile(cloudProfile);
        saveProfile(cloudProfile);
      } catch (err) {
        if (!active) return;
        setFatalError(err instanceof Error ? err : new Error(String(err)));
      } finally {
        if (active) {
          setProfileLoading(false);
          setAuthReady(true);
        }
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [autostart]);

  const scheduleCloudSave = useCallback((next: PlayerProfile) => {
    if (next.isGuest) return;
    if (cloudSaveTimerRef.current !== null) {
      window.clearTimeout(cloudSaveTimerRef.current);
    }
    cloudSaveTimerRef.current = window.setTimeout(() => {
      void saveCloudProfile(next).catch((err) => {
        console.error('Failed cloud profile sync:', err);
      });
    }, 240);
  }, []);

  const commitProfile = useCallback(
    (updater: (prev: PlayerProfile) => PlayerProfile) => {
      setProfile((prev) => {
        const next = { ...updater(prev), updatedAt: Date.now() };
        saveProfile(next);
        scheduleCloudSave(next);
        return next;
      });
    },
    [scheduleCloudSave]
  );

  // Sync document.body.dataset.state & Lobby/Auth music
  useEffect(() => {
    if (!autostart && !guestMode && (!authReady || !firebaseUser)) {
      document.body.dataset.state = 'auth';
      soundEngine.setMusicScene('silent');
      return;
    }
    if (screen === 'lobby' || screen === 'sanctuary') {
      document.body.dataset.state = 'title';
      soundEngine.setMusicScene('lobby');
    }
  }, [screen, autostart, guestMode, authReady, firebaseUser]);

  // Live Online Presence Heartbeat + Activity Listeners
  useEffect(() => {
    if (!firebaseUser || profile.isGuest) return;
    const status = screen === 'arena' ? 'in_match' : 'lobby';
    void upsertPresence(profile, status, selectedMapId).catch(() => {});

    let lastPingMs = Date.now();
    const pingIfStale = () => {
      const now = Date.now();
      if (now - lastPingMs >= 22000) {
        lastPingMs = now;
        void upsertPresence(profile, status, selectedMapId).catch(() => {});
      }
    };

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        lastPingMs = Date.now();
        void upsertPresence(profile, status, selectedMapId).catch(() => {});
      }
    }, 25000);

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void markPresenceAway();
      } else {
        lastPingMs = Date.now();
        void upsertPresence(profile, status, selectedMapId).catch(() => {});
      }
    };

    const onPageHide = () => {
      void markPresenceAway();
    };

    window.addEventListener('pointerdown', pingIfStale, { passive: true });
    window.addEventListener('keydown', pingIfStale);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pointerdown', pingIfStale);
      window.removeEventListener('keydown', pingIfStale);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [
    firebaseUser?.uid,
    profile.isGuest,
    profile.displayName,
    profile.equippedHero,
    profile.equippedPet,
    profile.equippedTrait,
    profile.equippedDeck,
    profile.wins,
    profile.losses,
    screen,
    selectedMapId,
  ]);

  // Subscribe to Online Wardens, Duel Pads & Incoming/Outgoing Battle Invites
  useEffect(() => {
    if (!firebaseUser) return;
    const unsubPlayers = subscribeOnlinePlayers(setOnlinePlayers);
    const unsubPads = subscribeDuelPads(setDuelPadStates);
    const unsubIn = subscribeIncomingInvites(firebaseUser.uid, setIncomingInvites);
    const unsubOut = subscribeOutgoingInvites(firebaseUser.uid, (invites) => {
      setOutgoingInvites(invites);
      const accepted = invites.find(
        (inv) =>
          inv.status === 'accepted' &&
          inv.matchId &&
          !launchedMatchIdsRef.current.has(inv.matchId)
      );
      if (accepted) {
        launchedMatchIdsRef.current.add(accepted.matchId);
        void fetchMatchOnce(accepted.matchId).then((match) => {
          if (match && match.status === 'active') {
            setSeasonStageNumber(undefined);
            setPrepMatch(null);
            setActiveOnlineMatch(match);
            setSelectedMapId(match.mapId);
            setSelectedMode('online_pvp');
            setScreen('arena');
            soundEngine.playUpgrade();
          }
        });
      }
    });

    return () => {
      unsubPlayers();
      unsubPads();
      unsubIn();
      unsubOut();
    };
  }, [firebaseUser?.uid]);

  // Watch Duel Pad pairings & live Pre-Match Prep Room
  const pairedPadMatchId = (() => {
    if (!firebaseUser) return '';
    const p1 = duelPadStates.pad_1;
    const p2 = duelPadStates.pad_2;
    if (p1?.uid === firebaseUser.uid && p1.matchId) return p1.matchId;
    if (p2?.uid === firebaseUser.uid && p2.matchId) return p2.matchId;
    return '';
  })();

  const activePrepMatchId = prepMatch?.id || pairedPadMatchId;

  useEffect(() => {
    if (!firebaseUser || !activePrepMatchId || screen !== 'lobby') return;
    if (launchedMatchIdsRef.current.has(activePrepMatchId)) return;

    const unsub = subscribeMatchRoom(activePrepMatchId, (match) => {
      if (match.status === 'prep') {
        setPrepMatch(match);
        setSelectedMapId(match.mapId);
      } else if (match.status === 'active') {
        launchedMatchIdsRef.current.add(match.id);
        setPrepMatch(null);
        void leaveDuelPad();
        setSeasonStageNumber(undefined);
        setActiveOnlineMatch(match);
        setSelectedMapId(match.mapId);
        setSelectedMode('online_pvp');
        setScreen('arena');
        soundEngine.playUpgrade();
      } else if (match.status === 'aborted' || match.status === 'finished') {
        setPrepMatch(null);
        void leaveDuelPad();
      }
    });
    return () => unsub();
  }, [firebaseUser?.uid, activePrepMatchId, screen]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  const handleSelectOrUnlockHero = useCallback(
    (heroId: HeroId) => {
      if (profile.unlockedHeroes.includes(heroId)) {
        commitProfile((prev) => ({ ...prev, equippedHero: heroId }));
        soundEngine.playUpgrade();
        return { ok: true };
      }
      const check = canHeroBeUnlocked(heroId, profile.unlockedHeroes, profile.goldenNectar);
      if (!check.ok) return { ok: false, reason: check.reason };
      const hero = HERO_MAP[heroId];
      commitProfile((prev) => ({
        ...prev,
        goldenNectar: prev.goldenNectar - hero.unlockCostNectar,
        unlockedHeroes: [...prev.unlockedHeroes, heroId],
        equippedHero: heroId,
      }));
      soundEngine.playUpgrade();
      return { ok: true };
    },
    [profile.unlockedHeroes, profile.goldenNectar, commitProfile]
  );

  const handleEquipPet = useCallback(
    (petId: string) => {
      commitProfile((prev) => ({ ...prev, equippedPet: petId }));
      soundEngine.playUiTap();
    },
    [commitProfile]
  );

  const handleEquipTrait = useCallback(
    (traitId: string | null) => {
      commitProfile((prev) => ({ ...prev, equippedTrait: traitId }));
      soundEngine.playUiTap();
    },
    [commitProfile]
  );

  const handleUpdateDeck = useCallback(
    (deck: number[]) => {
      commitProfile((prev) => ({ ...prev, equippedDeck: deck }));
      soundEngine.playUiTap();
    },
    [commitProfile]
  );

  const handleGachaPull = useCallback(
    (banner: GachaBanner, count: 1 | 10) => {
      const cost =
        banner === 'units' ? (count === 1 ? 100 : 900) : count === 1 ? 120 : 1080;
      if (profile.goldenNectar < cost) {
        return { ok: false, reason: `Need ${cost.toLocaleString()} Golden Nectar` };
      }

      if (banner === 'units') {
        const pull = performGachaPull(count, profile.unlockedUnits);
        commitProfile((prev) => ({
          ...prev,
          goldenNectar: prev.goldenNectar - cost + pull.bonusNectar,
          unlockedUnits: pull.updatedUnlocked,
        }));
        return { ok: true, unitResults: pull.results };
      } else {
        const pull = performTraitGachaPull(count, profile.unlockedTraits || {});
        commitProfile((prev) => ({
          ...prev,
          goldenNectar: prev.goldenNectar - cost + pull.bonusNectar,
          unlockedTraits: pull.updatedUnlockedTraits,
        }));
        return { ok: true, traitResults: pull.results };
      }
    },
    [profile.goldenNectar, profile.unlockedUnits, profile.unlockedTraits, commitProfile]
  );

  const handleMatchStateChange = useCallback(
    (state: 'playing' | 'paused' | 'gameover', phase?: string, hasBoss?: boolean) => {
      document.body.dataset.state = state;
      if (state === 'playing') {
        if (hasBoss) {
          soundEngine.setMusicScene('boss');
        } else if (phase === 'sprout') {
          soundEngine.setMusicScene('early');
        } else if (phase === 'bloom') {
          soundEngine.setMusicScene('mid');
        } else {
          soundEngine.setMusicScene('late');
        }
      } else {
        soundEngine.setMusicScene('silent');
      }
    },
    []
  );

  const handleMarkCutsceneSeen = useCallback(() => {
    commitProfile((prev) => (prev.seasonCutsceneSeen ? prev : { ...prev, seasonCutsceneSeen: true }));
  }, [commitProfile]);

  const handleAscendUnit = useCallback(
    (unitId: number): { ok: boolean; reason?: string } => {
      const unit = UNIT_MAP[unitId];
      if (!unit) return { ok: false, reason: 'Unknown unit' };
      const curTier = profile.unitAscensions?.[String(unitId)] || 0;
      const cost = computeUnitAscensionCost(unit.rarity, curTier);
      if (cost === null) return { ok: false, reason: 'Max Ascension Tier reached' };
      if (profile.goldenNectar < cost) {
        return { ok: false, reason: `Need ${cost.toLocaleString()} Golden Nectar` };
      }
      commitProfile((prev) => ({
        ...prev,
        goldenNectar: prev.goldenNectar - cost,
        unitAscensions: {
          ...(prev.unitAscensions || {}),
          [String(unitId)]: curTier + 1,
        },
      }));
      soundEngine.playUpgrade();
      return { ok: true };
    },
    [profile.goldenNectar, profile.unitAscensions, commitProfile]
  );

  const handleUpgradePermanentTrait = useCallback(
    (traitId: PermanentTraitId): { ok: boolean; reason?: string } => {
      const curLv = profile.permanentTraitLevels?.[traitId] || 0;
      const cost = computePermanentTraitCost(traitId, curLv);
      if (cost === null) return { ok: false, reason: 'Max Blessing Level reached' };
      if (profile.goldenNectar < cost) {
        return { ok: false, reason: `Need ${cost.toLocaleString()} Golden Nectar` };
      }
      commitProfile((prev) => ({
        ...prev,
        goldenNectar: prev.goldenNectar - cost,
        permanentTraitLevels: {
          ...(prev.permanentTraitLevels || {}),
          [traitId]: curLv + 1,
        },
      }));
      soundEngine.playUpgrade();
      return { ok: true };
    },
    [profile.goldenNectar, profile.permanentTraitLevels, commitProfile]
  );

  const handleMatchFinish = useCallback(
    (won: boolean, nectarEarned: number) => {
      commitProfile((prev) => {
        const curMax = prev.seasonMaxStage || 1;
        const nextMax =
          won && seasonStageNumber && seasonStageNumber >= curMax
            ? Math.min(6, seasonStageNumber + 1)
            : curMax;
        const existingClears = prev.seasonFirstClears || [];
        const nextClears =
          won && seasonStageNumber && !existingClears.includes(seasonStageNumber)
            ? [...existingClears, seasonStageNumber]
            : existingClears;
        const nextRelic = Boolean(prev.crownRelicUnlocked || (won && seasonStageNumber === 6));
        return {
          ...prev,
          goldenNectar: prev.goldenNectar + nectarEarned,
          seasonMaxStage: nextMax,
          seasonFirstClears: nextClears,
          crownRelicUnlocked: nextRelic,
          wins: prev.wins + (won ? 1 : 0),
          losses: prev.losses + (won ? 0 : 1),
        };
      });
    },
    [commitProfile, seasonStageNumber]
  );

  const handleInvitePlayer = useCallback(
    async (target: OnlinePresence, mapId: MapId) => {
      await sendBattleInvite(profile, target, mapId);
      soundEngine.playUiTap();
    },
    [profile]
  );

  const handleAcceptInvite = useCallback(
    async (invite: BattleInvite) => {
      const matchId = await acceptBattleInvite(invite, profile);
      launchedMatchIdsRef.current.add(matchId);
      const match = await fetchMatchOnce(matchId);
      if (match) {
        setSeasonStageNumber(undefined);
        setPrepMatch(null);
        setActiveOnlineMatch(match);
        setSelectedMapId(match.mapId);
        setSelectedMode('online_pvp');
        setScreen('arena');
        soundEngine.playUpgrade();
      }
    },
    [profile]
  );

  const handleDeclineInvite = useCallback(async (inviteId: string) => {
    await declineBattleInvite(inviteId);
    soundEngine.playUiTap();
  }, []);

  const handleCancelInvite = useCallback(async (inviteId: string) => {
    await cancelBattleInvite(inviteId);
    soundEngine.playUiTap();
  }, []);

  const handleStandDuelPad = useCallback(
    (padId: DuelPadId | null) => {
      if (!firebaseUser) return;
      if (padId) {
        void claimDuelPad(padId, profile, selectedMapId);
      } else if (!prepMatch) {
        void leaveDuelPad();
      }
    },
    [firebaseUser, profile, selectedMapId, prepMatch]
  );

  const handleUpdatePrepMatch = useCallback(
    async (patch: { mapId?: MapId; deck?: number[]; ready?: boolean }) => {
      if (!prepMatch || !firebaseUser) return;
      const isHost = prepMatch.hostUid === firebaseUser.uid;
      await updateMatchPrep(prepMatch, isHost, patch);
    },
    [prepMatch, firebaseUser]
  );

  const handleLeavePrepMatch = useCallback(async () => {
    if (prepMatch && firebaseUser) {
      const otherUid =
        prepMatch.hostUid === firebaseUser.uid ? prepMatch.guestUid : prepMatch.hostUid;
      await finishOrAbortMatch(prepMatch.id, 'aborted', otherUid);
      setPrepMatch(null);
    }
    await leaveDuelPad();
    soundEngine.playUiTap();
  }, [prepMatch, firebaseUser]);

  const handleStartCampaignStage = useCallback((stageNumber: number) => {
    const stage = SEASON_1_MAP[stageNumber];
    if (!stage) return;
    setActiveOnlineMatch(null);
    setPrepMatch(null);
    void leaveDuelPad();
    setSelectedMapId(stage.mapId);
    setSelectedMode('ai');
    setSelectedDifficulty(stage.difficulty);
    setSeasonStageNumber(stage.stageNumber);
    soundEngine.playUpgrade();
    setScreen('arena');
  }, []);

  const handleStartSandbox = useCallback((mapId: MapId) => {
    setActiveOnlineMatch(null);
    setPrepMatch(null);
    void leaveDuelPad();
    setSelectedMapId(mapId);
    setSelectedMode('sandbox');
    setSeasonStageNumber(undefined);
    soundEngine.playUpgrade();
    setScreen('arena');
  }, []);

  const handleSignOut = useCallback(async () => {
    await leaveDuelPad();
    setActiveOnlineMatch(null);
    setPrepMatch(null);
    setSeasonStageNumber(undefined);
    setAdminOpen(false);
    setGuestMode(false);
    setScreen('lobby');
    await signOutFirebase();
  }, []);

  // Strict Firebase Google Auth Gate (bypassed by ?autostart=1 or explicit Offline Guest Mode)
  if (!autostart && !guestMode) {
    if (!authReady || (firebaseUser && profileLoading)) {
      return (
        <div className="flex h-dvh w-screen items-center justify-center bg-slate-950 p-4 text-center">
          <div className="hud-panel rounded-2xl px-6 py-4">
            <p className="font-display text-sm font-black text-white">
              Verdant Clash 3D <span className="text-amber-300">v16</span>
            </p>
            <p className="mt-1 text-xs font-semibold text-emerald-300">
              Syncing Warden Sanctuary...
            </p>
          </div>
        </div>
      );
    }

    if (!firebaseUser) {
      return (
        <AuthScreen
          muted={muted}
          onToggleMute={handleToggleMute}
          onPlayGuest={() => {
            setProfile({ ...loadProfile(), isGuest: true });
            setGuestMode(true);
          }}
        />
      );
    }
  }

  const equippedTraitStar =
    (profile.equippedTrait && profile.unlockedTraits?.[profile.equippedTrait]) || 1;

  return (
    <>
      <LandscapeManager />
      {screen === 'lobby' ? (
        <LobbyView
          profile={profile}
          selectedMapId={selectedMapId}
          selectedMode={selectedMode}
          selectedDifficulty={selectedDifficulty}
          muted={muted}
          onlinePlayers={onlinePlayers}
          incomingInvites={incomingInvites}
          outgoingInvites={outgoingInvites}
          duelPadStates={duelPadStates}
          prepMatch={prepMatch}
          onToggleMute={handleToggleMute}
          onSelectMap={(m) => {
            setSelectedMapId(m);
            soundEngine.playUiTap();
          }}
          onSelectMode={(m) => {
            setSelectedMode(m);
            soundEngine.playUiTap();
          }}
          onSelectDifficulty={(d) => {
            setSelectedDifficulty(d);
            soundEngine.playUiTap();
          }}
          onSelectOrUnlockHero={handleSelectOrUnlockHero}
          onEquipPet={handleEquipPet}
          onEquipTrait={handleEquipTrait}
          onUpdateDeck={handleUpdateDeck}
          onOpenSanctuary={(tab) => {
            void leaveDuelPad();
            setSanctuaryTab(tab);
            setScreen('sanctuary');
            soundEngine.playUiTap();
          }}
          onOpenAdmin={() => setAdminOpen(true)}
          onUpdateDisplayName={(displayName) => {
            commitProfile((prev) => ({ ...prev, displayName }));
            soundEngine.playUiTap();
          }}
          onSignOut={handleSignOut}
          onInvitePlayer={handleInvitePlayer}
          onAcceptInvite={handleAcceptInvite}
          onDeclineInvite={handleDeclineInvite}
          onCancelInvite={handleCancelInvite}
          onStandDuelPad={handleStandDuelPad}
          onUpdatePrepMatch={handleUpdatePrepMatch}
          onLeavePrepMatch={handleLeavePrepMatch}
          onStartCampaignStage={handleStartCampaignStage}
          onStartSandbox={handleStartSandbox}
          onMarkCutsceneSeen={handleMarkCutsceneSeen}
          onAscendUnit={handleAscendUnit}
          onUpgradePermanentTrait={handleUpgradePermanentTrait}
          onStartBattle={() => {
            setActiveOnlineMatch(null);
            setPrepMatch(null);
            void leaveDuelPad();
            setSeasonStageNumber(undefined);
            if (selectedMode === 'online_pvp') setSelectedMode('ai');
            soundEngine.playUiTap();
            setScreen('arena');
          }}
        />
      ) : screen === 'sanctuary' ? (
        <SanctuaryWorldView
          profile={profile}
          initialTab={sanctuaryTab}
          muted={muted}
          onToggleMute={handleToggleMute}
          onOpenAdmin={() => setAdminOpen(true)}
          onBackToHub={() => setScreen('lobby')}
          onQuickBattle={() => {
            setActiveOnlineMatch(null);
            setPrepMatch(null);
            setSeasonStageNumber(undefined);
            if (selectedMode === 'online_pvp') setSelectedMode('ai');
            soundEngine.playUiTap();
            setScreen('arena');
          }}
          onPull={handleGachaPull}
          onSelectOrUnlockHero={handleSelectOrUnlockHero}
        />
      ) : (
        <ArenaView
          mapId={activeOnlineMatch ? activeOnlineMatch.mapId : selectedMapId}
          mode={activeOnlineMatch ? 'online_pvp' : selectedMode}
          difficulty={selectedDifficulty}
          seasonStageNumber={activeOnlineMatch ? undefined : seasonStageNumber}
          deck={profile.equippedDeck}
          unitStars={profile.unlockedUnits}
          unitAscensions={profile.unitAscensions}
          permanentTraitLevels={profile.permanentTraitLevels}
          crownRelicUnlocked={profile.crownRelicUnlocked}
          seasonFirstClears={profile.seasonFirstClears}
          heroId={profile.equippedHero}
          petId={profile.equippedPet}
          traitId={profile.equippedTrait || null}
          traitStar={equippedTraitStar}
          onlineMatch={activeOnlineMatch}
          currentUid={firebaseUser?.uid || profile.uid}
          skipIntro={autostart}
          isAdmin={isAdmin}
          adminSettings={adminSettings}
          muted={muted}
          onToggleMute={handleToggleMute}
          onOpenAdmin={() => setAdminOpen(true)}
          onRegisterEngine={(eng) => {
            arenaEngineRef.current = eng;
          }}
          onMatchStateChange={handleMatchStateChange}
          onMatchFinish={handleMatchFinish}
          onReturnToLobby={() => {
            setActiveOnlineMatch(null);
            setPrepMatch(null);
            setSeasonStageNumber(undefined);
            if (selectedMode === 'online_pvp') setSelectedMode('ai');
            setScreen('lobby');
          }}
        />
      )}

      {isAdmin && (
        <AdminPanelDrawer
          open={adminOpen}
          onClose={() => setAdminOpen(false)}
          inMatch={screen === 'arena' && !activeOnlineMatch}
          settings={adminSettings}
          onUpdateSettings={setAdminSettings}
          onGrantNectar={(amt) =>
            commitProfile((prev) => ({
              ...prev,
              goldenNectar: prev.goldenNectar + amt,
            }))
          }
          onUnlockAllHeroes={() =>
            commitProfile((prev) => ({
              ...prev,
              unlockedHeroes: ['jm', 'raizel', 'mikmik'],
            }))
          }
          onUnlockAllUnits={() => {
            const allU: Record<string, number> = {};
            UNITS.forEach((u) => {
              allU[String(u.id)] = 5;
            });
            const allT: Record<string, number> = {};
            TRAITS.forEach((t) => {
              allT[t.id] = 5;
            });
            commitProfile((prev) => ({
              ...prev,
              unlockedUnits: allU,
              unlockedTraits: allT,
            }));
          }}
          onResetAccount={() => {
            commitProfile((prev) => ({
              ...createDefaultProfile(),
              uid: prev.uid,
              email: prev.email,
              displayName: prev.displayName,
              isGuest: false,
            }));
            soundEngine.playUiTap();
          }}
          onMatchAddDew={() => arenaEngineRef.current?.adminAddDewdrops(10000)}
          onMatchHealTree={() => arenaEngineRef.current?.adminHealMotherTree()}
          onMatchKillBugs={() => arenaEngineRef.current?.adminKillEnemyBugs()}
          onMatchSpawnBoss={() => arenaEngineRef.current?.adminSpawnTestBossWave()}
        />
      )}
    </>
  );
}
