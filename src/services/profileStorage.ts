import { DEFAULT_STARTER_DECK, HERO_MAP } from '../data/roster';
import { canHeroBeUnlocked } from '../game/rules';
import { HeroId, PlayerProfile } from '../types/game';

const STORAGE_KEY = 'verdant_clash_v7_profile';

export function createDefaultProfile(): PlayerProfile {
  const unlockedUnits: Record<string, number> = {};
  DEFAULT_STARTER_DECK.forEach((id) => {
    unlockedUnits[String(id)] = 1;
  });

  return {
    uid: 'local_warden',
    email: 'warden@verdantclash.local',
    displayName: 'Warden',
    isGuest: true,
    goldenNectar: 2500,
    unlockedUnits,
    equippedDeck: [...DEFAULT_STARTER_DECK],
    unlockedHeroes: ['jm'],
    equippedHero: 'jm',
    equippedPet: 'dewdrop_slime',
    unlockedTraits: { sunlit_sapling: 1 },
    equippedTrait: 'sunlit_sapling',
    seasonMaxStage: 1,
    seasonCutsceneSeen: false,
    seasonFirstClears: [],
    crownRelicUnlocked: false,
    unitAscensions: {},
    permanentTraitLevels: { dew_harvest: 0, bastion_bark: 0, swarm_haste: 0 },
    wins: 0,
    losses: 0,
    updatedAt: Date.now(),
  };
}

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const def = createDefaultProfile();
      saveProfile(def);
      return def;
    }
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const def = createDefaultProfile();

    const unlockedHeroes: HeroId[] = Array.isArray(parsed.unlockedHeroes)
      ? (parsed.unlockedHeroes.filter((h): h is HeroId => h === 'jm' || h === 'raizel' || h === 'mikmik'))
      : ['jm'];
    if (!unlockedHeroes.includes('jm')) unlockedHeroes.unshift('jm');

    const equippedHero: HeroId =
      parsed.equippedHero && unlockedHeroes.includes(parsed.equippedHero)
        ? parsed.equippedHero
        : 'jm';

    const equippedDeck =
      Array.isArray(parsed.equippedDeck) && parsed.equippedDeck.length === 6
        ? parsed.equippedDeck
        : def.equippedDeck;

    const seasonMaxStage = Math.max(
      1,
      Math.min(6, Math.floor(Number(parsed.seasonMaxStage) || 1))
    );

    const seasonFirstClears = Array.isArray(parsed.seasonFirstClears)
      ? parsed.seasonFirstClears.filter((n): n is number => typeof n === 'number' && n >= 1 && n <= 6)
      : [];

    return {
      ...def,
      ...parsed,
      unlockedUnits: { ...def.unlockedUnits, ...(parsed.unlockedUnits || {}) },
      equippedDeck,
      unlockedHeroes,
      equippedHero,
      unlockedTraits: { ...def.unlockedTraits, ...(parsed.unlockedTraits || {}) },
      seasonMaxStage,
      seasonCutsceneSeen: Boolean(parsed.seasonCutsceneSeen),
      seasonFirstClears,
      crownRelicUnlocked: Boolean(parsed.crownRelicUnlocked),
      unitAscensions: { ...(parsed.unitAscensions || {}) },
      permanentTraitLevels: { ...def.permanentTraitLevels, ...(parsed.permanentTraitLevels || {}) },
    };
  } catch {
    return createDefaultProfile();
  }
}

export function saveProfile(profile: PlayerProfile): PlayerProfile {
  const next: PlayerProfile = {
    ...profile,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota failures
  }
  return next;
}

export function resetProfile(): PlayerProfile {
  const fresh = createDefaultProfile();
  return saveProfile(fresh);
}

export function unlockAndEquipHero(
  profile: PlayerProfile,
  heroId: HeroId
): { ok: boolean; profile: PlayerProfile; reason?: string } {
  if (profile.unlockedHeroes.includes(heroId)) {
    const updated = saveProfile({ ...profile, equippedHero: heroId });
    return { ok: true, profile: updated };
  }
  const check = canHeroBeUnlocked(heroId, profile.unlockedHeroes, profile.goldenNectar);
  if (!check.ok) {
    return { ok: false, profile, reason: check.reason };
  }
  const hero = HERO_MAP[heroId];
  const updated = saveProfile({
    ...profile,
    goldenNectar: Math.max(0, profile.goldenNectar - (hero?.unlockCostNectar || check.cost)),
    unlockedHeroes: [...profile.unlockedHeroes, heroId],
    equippedHero: heroId,
  });
  return { ok: true, profile: updated };
}
