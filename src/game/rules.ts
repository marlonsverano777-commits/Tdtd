import { HERO_MAP, MANDATORY_BOSSES, TRAIT_MAP, TRAITS, UNITS, UNIT_MAP } from '../data/roster';
import {
  Difficulty,
  GachaPullResult,
  GameMode,
  GamePhaseId,
  HeroId,
  MapId,
  MovementLayer,
  PlayerProfile,
  Rarity,
  SummonerTraitDef,
  SummonerTraitId,
  TowerCounts,
  TraitDef,
  TraitGachaPullResult,
  UnitCategory,
  UnitDef,
} from '../types/game';
import { SEASON_1_MAP } from './campaign';
import { MAPS } from './maps';

export const AUTHORIZED_ADMIN_EMAILS = [
  'sullenshades@gmail.com',
  'marlonsverano777@gmail.com',
] as const;

export const MAX_DEFENDERS = 15;
export const MAX_FARMS = 2;
export const MAX_SUPPORT = 3;
export const BASE_SUMMONERS = 5;
export const SUMMONER_FAST_RAMP_SEC = 300;
export const BOSS_INTERVAL_SEC = 120; // Mandatory symmetrical boss every 2 minutes!

// Rarity-based per-unit-type placement caps for plant defenders
export const RARITY_DEFENDER_CAPS: Record<Rarity, number> = {
  Common: 15,
  Rare: 12,
  Epic: 8,
  Legendary: 4,
  Mythic: 2,
};

export function getDefenderRarityCap(rarity: Rarity): number {
  return RARITY_DEFENDER_CAPS[rarity] ?? MAX_DEFENDERS;
}

// Splash damage balance constants (no layer restriction on splash blast)
export const SPLASH_MIN_TARGETS = 3;
export const SPLASH_MAX_TARGETS = 5;
export const SPLASH_DEFAULT_MAX_TARGETS = 4;
export const SPLASH_SECONDARY_MULT = 0.4;

// Summoner Passive Income by Rarity & 5,000-Cost Mutations
export const SUMMONER_PASSIVE_DEW_BY_RARITY: Record<Rarity, number> = {
  Common: 4,
  Rare: 6,
  Epic: 8,
  Legendary: 10,
  Mythic: 12,
};
export const SUMMONER_PASSIVE_DEW_PER_TOWER = SUMMONER_PASSIVE_DEW_BY_RARITY.Common;
export const SUMMONER_TRAIT_COST = 5000;

export function getSummonerPassiveDewRate(rarity: Rarity): number {
  return SUMMONER_PASSIVE_DEW_BY_RARITY[rarity] ?? SUMMONER_PASSIVE_DEW_BY_RARITY.Common;
}
export const ARMORED_HP_MULT = 1.4;
export const ARMORED_SPLASH_DMG_MULT = 0.4; // 60% less splash damage
export const SWIFT_SPEED_MULT = 1.45; // +45% movement speed
export const DISRUPTOR_DURATION_SEC = 2.0; // 2s stun/slow aura on death
export const DISRUPTOR_RADIUS = 165;

export const SUMMONER_TRAITS: Record<SummonerTraitId, SummonerTraitDef> = {
  armored: {
    id: 'armored',
    name: 'Armored',
    cost: SUMMONER_TRAIT_COST,
    shortDesc: '+40% Bug HP & -60% Splash DMG taken',
    badgeLabel: 'ARMOR',
    accentHex: '#94A3B8',
  },
  disruptor: {
    id: 'disruptor',
    name: 'Disruptor',
    cost: SUMMONER_TRAIT_COST,
    shortDesc: 'Death spore burst stuns nearby towers 2s',
    badgeLabel: 'SPORE',
    accentHex: '#C084FC',
  },
  swift: {
    id: 'swift',
    name: 'Swift',
    cost: SUMMONER_TRAIT_COST,
    shortDesc: '+45% Bug Speed & glowing dash trail',
    badgeLabel: 'SWIFT',
    accentHex: '#38BDF8',
  },
};

export const SUMMONER_TRAIT_ORDER: SummonerTraitId[] = ['armored', 'disruptor', 'swift'];

export function encodeSummonerTraitIndex(traitId: SummonerTraitId): number {
  const idx = SUMMONER_TRAIT_ORDER.indexOf(traitId);
  return idx >= 0 ? idx + 1 : 0;
}

export function decodeSummonerTraitIndex(idx: number): SummonerTraitId | null {
  return SUMMONER_TRAIT_ORDER[idx - 1] || null;
}

export function computeSummonerPassiveDewBonus(
  summonersOrCount:
    | number
    | readonly (Rarity | { rarity?: Rarity; unitId?: number })[]
): number {
  if (typeof summonersOrCount === 'number') {
    return Math.max(0, Math.floor(summonersOrCount)) * SUMMONER_PASSIVE_DEW_BY_RARITY.Common;
  }
  let total = 0;
  for (const item of summonersOrCount) {
    if (typeof item === 'string') {
      total += getSummonerPassiveDewRate(item);
    } else if (item.rarity) {
      total += getSummonerPassiveDewRate(item.rarity);
    } else if (typeof item.unitId === 'number') {
      const unit = UNIT_MAP[item.unitId];
      if (unit && unit.category === 'summoner') {
        total += getSummonerPassiveDewRate(unit.rarity);
      }
    }
  }
  return total;
}

export interface SplashCandidate {
  id: number;
  x: number;
  y: number;
}

export function selectSplashTargets<T extends SplashCandidate>(
  candidates: T[],
  impactX: number,
  impactY: number,
  radius: number,
  primaryBugId: number | null = null,
  maxTargets = SPLASH_DEFAULT_MAX_TARGETS
): { bug: T; isPrimary: boolean }[] {
  const clampedCap = Math.max(SPLASH_MIN_TARGETS, Math.min(SPLASH_MAX_TARGETS, Math.floor(maxTargets)));
  const inRadius = candidates
    .map((b) => ({ bug: b, dist: Math.hypot(b.x - impactX, b.y - impactY) }))
    .filter((entry) => entry.dist <= radius);

  if (inRadius.length === 0) return [];

  inRadius.sort((a, b) => a.dist - b.dist);

  let primaryEntry =
    primaryBugId !== null ? inRadius.find((entry) => entry.bug.id === primaryBugId) : undefined;
  if (!primaryEntry) {
    primaryEntry = inRadius[0];
  }

  const out: { bug: T; isPrimary: boolean }[] = [{ bug: primaryEntry.bug, isPrimary: true }];
  for (const entry of inRadius) {
    if (out.length >= clampedCap) break;
    if (entry.bug.id === primaryEntry.bug.id) continue;
    out.push({ bug: entry.bug, isPrimary: false });
  }
  return out;
}

export function computeSplashHitDamage(
  baseDamage: number,
  isPrimary: boolean,
  bugTrait?: SummonerTraitId | null
): number {
  const falloff = isPrimary ? 1 : SPLASH_SECONDARY_MULT;
  const armorReduction = bugTrait === 'armored' ? ARMORED_SPLASH_DMG_MULT : 1;
  return Math.max(1, Math.round(baseDamage * falloff * armorReduction));
}

export function getMaxSummonerCap(matchTimeSec: number): number {
  const t = Math.max(0, matchTimeSec);
  if (t < SUMMONER_FAST_RAMP_SEC) {
    return BASE_SUMMONERS + Math.floor(t / 60);
  }
  return BASE_SUMMONERS + 5 + Math.floor((t - SUMMONER_FAST_RAMP_SEC) / 30);
}

export function getNextSummonerIncreaseCountdownSec(matchTimeSec: number): number {
  const t = Math.max(0, matchTimeSec);
  if (t < SUMMONER_FAST_RAMP_SEC) {
    return Math.max(1, Math.ceil(60 - (t % 60)));
  }
  return Math.max(1, Math.ceil(30 - ((t - SUMMONER_FAST_RAMP_SEC) % 30)));
}

export function getBossCountdownSec(matchTimeSec: number): number {
  const t = Math.max(0, matchTimeSec);
  const rem = t % BOSS_INTERVAL_SEC;
  if (t > 0 && rem < 0.01) return BOSS_INTERVAL_SEC;
  return Math.max(1, Math.ceil(BOSS_INTERVAL_SEC - rem));
}

export function getMandatoryBossForWave(waveIndex1Based: number) {
  const idx = Math.max(0, waveIndex1Based - 1) % MANDATORY_BOSSES.length;
  const base = MANDATORY_BOSSES[idx];
  const cycleScale =
    1 +
    Math.floor((Math.max(1, waveIndex1Based) - 1) / MANDATORY_BOSSES.length) * 0.45 +
    Math.max(0, waveIndex1Based - 1) * 0.25;
  return {
    title: base.title,
    bug: {
      ...base.bug,
      hp: Math.round(base.bug.hp * cycleScale),
      treeDamage: Math.round(
        base.bug.treeDamage * (1 + Math.max(0, waveIndex1Based - 1) * 0.15)
      ),
      bountyDew: Math.round(
        base.bug.bountyDew * (1 + Math.max(0, waveIndex1Based - 1) * 0.25)
      ),
    },
  };
}

export function getMaxTowersForCategory(
  category: UnitCategory,
  matchTimeSec = 0,
  isSandbox = false
): number {
  if (isSandbox) return 9999;
  if (category === 'farm') return MAX_FARMS;
  if (category === 'support') return MAX_SUPPORT;
  if (category === 'summoner') return getMaxSummonerCap(matchTimeSec);
  return MAX_DEFENDERS;
}

export function isAuthorizedAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const norm = email.trim().toLowerCase();
  return (AUTHORIZED_ADMIN_EMAILS as readonly string[]).includes(norm);
}

export function isAuthorizedAdminProfile(
  profile: Pick<PlayerProfile, 'email' | 'isGuest'> | null | undefined
): boolean {
  if (!profile || profile.isGuest) return false;
  return isAuthorizedAdminEmail(profile.email);
}

export function canHeroBeUnlocked(
  heroId: HeroId,
  unlockedHeroes: HeroId[],
  goldenNectar: number
): { ok: boolean; reason?: string; cost: number } {
  const hero = HERO_MAP[heroId];
  if (!hero) return { ok: false, reason: 'Unknown hero', cost: 0 };
  if (unlockedHeroes.includes(heroId))
    return { ok: false, reason: 'Already unlocked', cost: 0 };
  if (goldenNectar < hero.unlockCostNectar) {
    return {
      ok: false,
      reason: `Need ${hero.unlockCostNectar.toLocaleString()} Nectar`,
      cost: hero.unlockCostNectar,
    };
  }
  return { ok: true, cost: hero.unlockCostNectar };
}

export function canPlantHitLayer(
  hitsLayers: MovementLayer[] | undefined,
  bugLayer: MovementLayer
): boolean {
  if (!hitsLayers || hitsLayers.length === 0) return false;
  return hitsLayers.includes(bugLayer);
}

export function computeEffectiveBugLayer(
  baseLayer: MovementLayer,
  hybridToLayer: MovementLayer | undefined,
  progress01: number
): MovementLayer {
  if (hybridToLayer && progress01 >= 0.5) {
    return hybridToLayer;
  }
  return baseLayer;
}

export function applyStarScaling(baseValue: number, starLevel: number): number {
  const clamped = Math.max(1, Math.min(5, Math.floor(starLevel || 1)));
  return baseValue * (1 + (clamped - 1) * 0.1);
}

export function getGamePhaseInfo(matchTimeSec: number): {
  phase: GamePhaseId;
  label: string;
  passiveDewPerSec: number;
} {
  if (matchTimeSec < 90) {
    return { phase: 'sprout', label: 'Sprout Phase', passiveDewPerSec: 14 };
  }
  if (matchTimeSec < 180) {
    return { phase: 'bloom', label: 'Bloom Phase', passiveDewPerSec: 34 };
  }
  if (matchTimeSec < 300) {
    return { phase: 'overgrowth', label: 'Overgrowth Phase', passiveDewPerSec: 68 };
  }
  return { phase: 'apex', label: 'Apex Surge', passiveDewPerSec: 110 };
}

export function isRarityUnlockedAtTime(rarity: Rarity, matchTimeSec: number): boolean {
  void rarity;
  void matchTimeSec;
  return true;
}

export function getRarityUnlockCountdownSec(rarity: Rarity, matchTimeSec: number): number {
  void rarity;
  void matchTimeSec;
  return 0;
}

export type PermanentTraitId = 'dew_harvest' | 'bastion_bark' | 'swarm_haste';

export interface PermanentTraitUpgradeDef {
  id: PermanentTraitId;
  name: string;
  desc: string;
  maxLevel: number;
  baseCost: number;
  stepCost: number;
  bonusPerLevelLabel: string;
}

export const PERMANENT_TRAIT_UPGRADES: PermanentTraitUpgradeDef[] = [
  {
    id: 'dew_harvest',
    name: 'Golden Dew Harvest',
    desc: 'Boosts passive & Farm Dewdrop income permanently in every match.',
    maxLevel: 5,
    baseCost: 120,
    stepCost: 110,
    bonusPerLevelLabel: '+6% Dew Income / Lv',
  },
  {
    id: 'bastion_bark',
    name: 'Bastion Bark Mastery',
    desc: 'Increases all Plant Defender damage and Mother Tree Max HP.',
    maxLevel: 5,
    baseCost: 140,
    stepCost: 120,
    bonusPerLevelLabel: '+5% Plant DMG & +100 Tree HP / Lv',
  },
  {
    id: 'swarm_haste',
    name: 'Conservatory Swarm Haste',
    desc: 'Speeds up allied Summoner hatches and bug march speed.',
    maxLevel: 5,
    baseCost: 150,
    stepCost: 130,
    bonusPerLevelLabel: '+5% Bug Speed & +5% Spawn Rate / Lv',
  },
];

export function computePermanentTraitCost(
  traitId: PermanentTraitId,
  currentLevel: number
): number | null {
  const def = PERMANENT_TRAIT_UPGRADES.find((t) => t.id === traitId);
  if (!def) return null;
  const lv = Math.max(0, Math.floor(currentLevel || 0));
  if (lv >= def.maxLevel) return null;
  return def.baseCost + lv * def.stepCost;
}

export function computePermanentTraitBonuses(
  levels: Record<string, number> | undefined,
  crownRelicUnlocked = false
): {
  dewIncomeBonus: number;
  plantDamageBonus: number;
  treeMaxHpBonus: number;
  bugSpeedBonus: number;
  summonRateBonus: number;
} {
  const dewLv = Math.max(0, Math.min(5, Math.floor(levels?.dew_harvest || 0)));
  const barkLv = Math.max(0, Math.min(5, Math.floor(levels?.bastion_bark || 0)));
  const swarmLv = Math.max(0, Math.min(5, Math.floor(levels?.swarm_haste || 0)));
  const relicDew = crownRelicUnlocked ? 0.15 : 0;
  const relicDmg = crownRelicUnlocked ? 0.1 : 0;
  return {
    dewIncomeBonus: dewLv * 0.06 + relicDew,
    plantDamageBonus: barkLv * 0.05 + relicDmg,
    treeMaxHpBonus: barkLv * 100 + (crownRelicUnlocked ? 250 : 0),
    bugSpeedBonus: swarmLv * 0.05,
    summonRateBonus: swarmLv * 0.05,
  };
}

export const MAX_ASCENSION_TIER = 5;

export function computeUnitAscensionCost(
  rarity: Rarity,
  currentTier: number
): number | null {
  const tier = Math.max(0, Math.floor(currentTier || 0));
  if (tier >= MAX_ASCENSION_TIER) return null;
  const baseByRarity: Record<Rarity, number> = {
    Common: 80,
    Rare: 140,
    Epic: 240,
    Legendary: 380,
    Mythic: 560,
  };
  return Math.round((baseByRarity[rarity] || 100) * (1 + tier * 0.65));
}

export function applyAscensionBonus(baseValue: number, ascensionTier: number): number {
  const tier = Math.max(0, Math.min(MAX_ASCENSION_TIER, Math.floor(ascensionTier || 0)));
  return baseValue * (1 + tier * 0.08);
}

export interface SeasonRewardBreakdown {
  baseNectar: number;
  firstClearBonus: number;
  totalNectar: number;
  unlockedCrownRelic: boolean;
}

export function computeSeasonRewardBreakdown(
  seasonStageNumber: number,
  won: boolean,
  alreadyCleared: boolean
): SeasonRewardBreakdown {
  const st = SEASON_1_MAP[seasonStageNumber];
  if (!st) {
    const fallback = won ? 150 : 40;
    return {
      baseNectar: fallback,
      firstClearBonus: 0,
      totalNectar: fallback,
      unlockedCrownRelic: false,
    };
  }
  if (!won) {
    const consolation = Math.round(st.nectarReward * 0.28);
    return {
      baseNectar: consolation,
      firstClearBonus: 0,
      totalNectar: consolation,
      unlockedCrownRelic: false,
    };
  }
  const firstClearBonus = alreadyCleared ? 0 : st.firstClearBonus;
  return {
    baseNectar: st.nectarReward,
    firstClearBonus,
    totalNectar: st.nectarReward + firstClearBonus,
    unlockedCrownRelic: Boolean(st.unlocksCrownRelic && !alreadyCleared),
  };
}

export function computeMatchNectarReward(
  won: boolean,
  mode: GameMode,
  difficulty: Difficulty,
  seasonStageNumber?: number,
  alreadyCleared = true
): number {
  if (mode === 'sandbox') return 0;
  if (mode === 'online_pvp') return won ? 1400 : 400;
  if (seasonStageNumber && SEASON_1_MAP[seasonStageNumber]) {
    return computeSeasonRewardBreakdown(seasonStageNumber, won, alreadyCleared).totalNectar;
  }
  if (!won) return 120;
  if (mode === 'local_duel') return 500;
  if (difficulty === 'easy') return 250;
  if (difficulty === 'normal') return 450;
  return 850;
}

export function computeTowerPlacementCost(
  baseCost: number,
  _existingSameUnitCount = 0
): number {
  void _existingSameUnitCount;
  return Math.max(1, Math.round(baseCost));
}

export function canPlaceMoreTowers(
  counts: TowerCounts,
  category: UnitCategory,
  matchTimeSec = 0,
  isSandbox = false
): { allowed: boolean; reason?: string } {
  if (isSandbox) return { allowed: true };
  const maxCat = getMaxTowersForCategory(category, matchTimeSec, false);
  if (counts[category] >= maxCat) {
    const label =
      category === 'farm'
        ? 'Farms'
        : category === 'support'
        ? 'Support Totems'
        : category === 'summoner'
        ? 'Summoners'
        : 'Defenders';
    return { allowed: false, reason: `Max ${maxCat} ${label} reached` };
  }
  return { allowed: true };
}

export function canPlaceUnitWithCaps(
  counts: TowerCounts,
  unit: Pick<UnitDef, 'id' | 'name' | 'category' | 'rarity'>,
  existingSameUnitCount: number,
  matchTimeSec = 0,
  isSandbox = false
): { allowed: boolean; reason?: string } {
  if (isSandbox) return { allowed: true };
  const catCheck = canPlaceMoreTowers(counts, unit.category, matchTimeSec, false);
  if (!catCheck.allowed) return catCheck;
  if (unit.category === 'plant') {
    const rarityCap = getDefenderRarityCap(unit.rarity);
    if (existingSameUnitCount >= rarityCap) {
      return {
        allowed: false,
        reason: `Max ${rarityCap} ${unit.rarity} (${unit.name.split(' ')[0]}) placed`,
      };
    }
  }
  return { allowed: true };
}

export function distToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  return Math.hypot(px - projX, py - projY);
}

export function isPointInFertileZone(
  mapId: MapId,
  owner: 1 | 2,
  x: number,
  y: number
): boolean {
  const map = MAPS[mapId];
  for (const z of map.fertileZones) {
    if (z.owner !== owner) continue;
    if (Math.hypot(x - z.x, y - z.y) <= z.radius) return true;
  }
  return false;
}

export function isValidTurfPosition(
  mapId: MapId,
  owner: 1 | 2,
  x: number,
  y: number,
  existingTowers: { x: number; y: number }[],
  allowAnySide = false
): { valid: boolean; reason?: string; isFertile: boolean; resolvedOwner: 1 | 2 } {
  const map = MAPS[mapId];
  const halfX = map.worldWidth / 2;
  const halfY = map.worldHeight / 2;
  const resolvedOwner: 1 | 2 = allowAnySide ? (x >= halfX ? 2 : 1) : owner;
  const edgePadX = 68;
  const centerGap = 36;
  const edgePadY = 66;
  const minX = resolvedOwner === 1 ? edgePadX : halfX + centerGap;
  const maxX = resolvedOwner === 1 ? halfX - centerGap : map.worldWidth - edgePadX;
  if (x < minX || x > maxX || y < edgePadY || y > map.worldHeight - edgePadY) {
    return {
      valid: false,
      reason: allowAnySide ? 'Stay inside turf lanes (avoid center rift)' : 'Outside friendly garden turf',
      isFertile: false,
      resolvedOwner,
    };
  }

  const treePos = resolvedOwner === 1 ? map.p1TreePos : map.p2TreePos;
  if (Math.hypot(x - treePos.x, y - treePos.y) < 82) {
    return {
      valid: false,
      reason: 'Too close to Mother Tree',
      isFertile: false,
      resolvedOwner,
    };
  }

  if (Math.hypot(x - halfX, y - halfY) < 62) {
    return {
      valid: false,
      reason: 'Too close to Hive Rift',
      isFertile: false,
      resolvedOwner,
    };
  }

  const defPaths = resolvedOwner === 1 ? map.p1DefensePaths : map.p2DefensePaths;
  const pathLists = [defPaths.upper, defPaths.lower];
  for (const pts of pathLists) {
    for (let i = 0; i < pts.length - 1; i++) {
      if (distToSegment(x, y, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y) < 44) {
        return {
          valid: false,
          reason: 'Cannot build on brick path',
          isFertile: false,
          resolvedOwner,
        };
      }
    }
  }

  for (const t of existingTowers) {
    if (Math.hypot(x - t.x, y - t.y) < 46) {
      return {
        valid: false,
        reason: 'Too close to another unit',
        isFertile: false,
        resolvedOwner,
      };
    }
  }

  return {
    valid: true,
    isFertile: isPointInFertileZone(mapId, resolvedOwner, x, y),
    resolvedOwner,
  };
}

export function computeTileBonus(
  mapId: MapId,
  isFertile: boolean,
  category: UnitCategory
): { attackSpeedMult: number; dewYieldMult: number } {
  if (!isFertile) return { attackSpeedMult: 1, dewYieldMult: 1 };
  let bonus = 1;
  if (mapId === 'sunlit_meadow') bonus = 1.15;
  else if (mapId === 'magma_forge' || mapId === 'frost_glacier') bonus = 1.18;
  else if (mapId === 'astral_sanctuary') bonus = 1.2;

  if (bonus > 1) {
    if (category === 'plant' || category === 'support') {
      return { attackSpeedMult: bonus, dewYieldMult: 1 };
    }
    if (category === 'farm') {
      return { attackSpeedMult: 1, dewYieldMult: bonus };
    }
  }
  return { attackSpeedMult: 1, dewYieldMult: 1 };
}

export function computeUpgradeCost(baseUnitCost: number, currentLevel: number): number | null {
  if (currentLevel >= 5) return null;
  const lv = Math.max(1, Math.min(4, Math.floor(currentLevel)));
  return Math.round(baseUnitCost * (0.55 + lv * 0.3));
}

export function computeSummonerTrackUpgradeCost(
  baseUnitCost: number,
  currentTrackLevel: number
): number | null {
  if (currentTrackLevel >= 5) return null;
  const lv = Math.max(1, Math.min(4, Math.floor(currentTrackLevel)));
  return Math.round(baseUnitCost * (0.36 + lv * 0.22));
}

export function computeLevelMultiplier(towerLevel: number): {
  powerMult: number;
  rateMult: number;
  rangeMult: number;
} {
  const lv = Math.max(1, Math.min(5, Math.floor(towerLevel)));
  const bonusSteps = lv - 1;
  return {
    powerMult: 1 + bonusSteps * 0.28,
    rateMult: 1 + bonusSteps * 0.1,
    rangeMult: 1 + bonusSteps * 0.06,
  };
}

export function computeSummonerTrackMultipliers(
  hpLevel: number,
  speedLevel: number
): {
  hpMult: number;
  spawnRateMult: number;
  bugSpeedMult: number;
} {
  const hpSteps = Math.max(0, Math.min(4, Math.floor(hpLevel) - 1));
  const spdSteps = Math.max(0, Math.min(4, Math.floor(speedLevel) - 1));
  return {
    hpMult: 1 + hpSteps * 0.34,
    spawnRateMult: 1 + spdSteps * 0.16,
    bugSpeedMult: 1 + spdSteps * 0.14,
  };
}

export function computeSellRefund(totalDewSpent: number): number {
  return Math.max(1, Math.round(totalDewSpent * 0.75));
}

export function checkBugBypass(
  bugAOwner: 1 | 2,
  bugBOwner: 1 | 2
): { canCollide: boolean; damage: number } {
  void bugAOwner;
  void bugBOwner;
  return { canCollide: false, damage: 0 };
}

export function checkMotherTreeVictory(p1Hp: number, p2Hp: number): 1 | 2 | null {
  if (p2Hp <= 0 && p1Hp > 0) return 1;
  if (p1Hp <= 0 && p2Hp > 0) return 2;
  if (p1Hp <= 0 && p2Hp <= 0) return 1;
  return null;
}

export const RARITY_WEIGHTS: { rarity: Rarity; weight: number }[] = [
  { rarity: 'Common', weight: 50 },
  { rarity: 'Rare', weight: 28 },
  { rarity: 'Epic', weight: 14 },
  { rarity: 'Legendary', weight: 6 },
  { rarity: 'Mythic', weight: 2 },
];

export interface BannerUnitOdd {
  unit: UnitDef;
  rarityChancePct: number;
  unitChancePct: number;
}

export interface BannerTraitOdd {
  trait: TraitDef;
  rarityChancePct: number;
  traitChancePct: number;
}

export function getRarityChancePercent(rarity: Rarity): number {
  const total = RARITY_WEIGHTS.reduce((acc, r) => acc + r.weight, 0);
  const entry = RARITY_WEIGHTS.find((r) => r.rarity === rarity);
  return entry ? (entry.weight / total) * 100 : 0;
}

export function getUnitBannerOdds(): BannerUnitOdd[] {
  const rarityCounts: Record<Rarity, number> = {
    Common: 0,
    Rare: 0,
    Epic: 0,
    Legendary: 0,
    Mythic: 0,
  };
  for (const u of UNITS) rarityCounts[u.rarity] += 1;

  return [...UNITS]
    .sort((a, b) => {
      const rDiff = getRarityChancePercent(a.rarity) - getRarityChancePercent(b.rarity);
      if (Math.abs(rDiff) > 0.001) return rDiff;
      return a.id - b.id;
    })
    .map((unit) => {
      const rarityChancePct = getRarityChancePercent(unit.rarity);
      const poolCount = Math.max(1, rarityCounts[unit.rarity]);
      return {
        unit,
        rarityChancePct,
        unitChancePct: Number((rarityChancePct / poolCount).toFixed(2)),
      };
    });
}

export function getTraitBannerOdds(): BannerTraitOdd[] {
  const rarityCounts: Record<Rarity, number> = {
    Common: 0,
    Rare: 0,
    Epic: 0,
    Legendary: 0,
    Mythic: 0,
  };
  for (const t of TRAITS) rarityCounts[t.rarity] += 1;

  return [...TRAITS]
    .sort((a, b) => getRarityChancePercent(a.rarity) - getRarityChancePercent(b.rarity))
    .map((trait) => {
      const rarityChancePct = getRarityChancePercent(trait.rarity);
      const poolCount = Math.max(1, rarityCounts[trait.rarity]);
      return {
        trait,
        rarityChancePct,
        traitChancePct: Number((rarityChancePct / poolCount).toFixed(2)),
      };
    });
}

export function formatCompactBuff(raw: string): string {
  return raw
    .replace(/\s*·\s*/g, ' | ')
    .replace(/All Plant Attack Speed/gi, 'Atk Spd')
    .replace(/Plant Attack Speed/gi, 'Atk Spd')
    .replace(/Plant Spd/gi, 'Spd')
    .replace(/Plant Damage/gi, 'DMG')
    .replace(/Plant Range/gi, 'Range')
    .replace(/Summoned Bug Move Speed/gi, 'Bug Spd')
    .replace(/Summoned Bug Speed/gi, 'Bug Spd')
    .replace(/Summon Speed/gi, 'Sum Spd')
    .replace(/Mother Tree Max HP/gi, 'Tree HP')
    .replace(/Mother Tree/gi, 'Tree')
    .replace(/Passive & Farm Dewdrop Income/gi, 'Dew Inc')
    .replace(/Dewdrop Income/gi, 'Dew Inc')
    .replace(/Dew Income/gi, 'Dew')
    .replace(/Start Dew/gi, 'Start Dew')
    .replace(/Placement Cooldowns/gi, 'Place CD')
    .replace(/Damage vs Airborne Bugs/gi, 'vs Sky')
    .replace(/Damage vs Underground Bugs/gi, 'vs Sub')
    .replace(/Crit Chance/gi, 'Crit')
    .replace(/Bug Kill Dew/gi, 'Kill Dew')
    .replace(/every (\d+)s/gi, '/$1s')
    .replace(/every (\d+) Kills/gi, '/$1 Kills')
    .trim();
}

export function rollRarity(rng: () => number = Math.random): Rarity {
  const total = RARITY_WEIGHTS.reduce((acc, r) => acc + r.weight, 0);
  let roll = rng() * total;
  for (const entry of RARITY_WEIGHTS) {
    roll -= entry.weight;
    if (roll <= 0) return entry.rarity;
  }
  return 'Common';
}

export interface AiTowerSummary {
  id: string;
  unitId: number;
  towerLevel: number;
  hpLevel?: number;
  speedLevel?: number;
  summonerTrait?: SummonerTraitId | null;
  x?: number;
  y?: number;
  category: UnitCategory;
}

export interface PlayerBoardTelemetry {
  splashDefenderCount: number;
  highRarityClusterCount: number;
  legendaryCount: number;
  mythicCount: number;
  totalDefenders: number;
}

export function analyzePlayerBoardTelemetry(
  playerTowers: { unitId: number; x: number; y: number }[]
): PlayerBoardTelemetry {
  const plants = playerTowers
    .map((t) => ({ t, unit: UNIT_MAP[t.unitId] }))
    .filter((item): item is { t: { unitId: number; x: number; y: number }; unit: UnitDef } =>
      Boolean(item.unit && item.unit.category === 'plant')
    );

  const splashDefenderCount = plants.filter(
    (p) => (p.unit.splashRadius || 0) > 0 || p.unit.behavior === 'prism_chain' || p.unit.behavior === 'tesla_fork'
  ).length;

  const highRarity = plants.filter(
    (p) => p.unit.rarity === 'Legendary' || p.unit.rarity === 'Mythic'
  );
  let highRarityClusterCount = 0;
  for (let i = 0; i < highRarity.length; i++) {
    let neighbors = 0;
    for (let j = 0; j < highRarity.length; j++) {
      if (i === j) continue;
      if (Math.hypot(highRarity[i].t.x - highRarity[j].t.x, highRarity[i].t.y - highRarity[j].t.y) <= 170) {
        neighbors++;
      }
    }
    if (neighbors > 0) highRarityClusterCount++;
  }

  return {
    splashDefenderCount,
    highRarityClusterCount,
    legendaryCount: plants.filter((p) => p.unit.rarity === 'Legendary').length,
    mythicCount: plants.filter((p) => p.unit.rarity === 'Mythic').length,
    totalDefenders: plants.length,
  };
}

export type AiPlannedAction =
  | { kind: 'place'; unitId: number }
  | { kind: 'upgrade'; towerId: string }
  | { kind: 'upgrade_hp'; towerId: string }
  | { kind: 'upgrade_speed'; towerId: string }
  | { kind: 'buy_trait'; towerId: string; traitId: SummonerTraitId };

export function pickCommanderCounterTrait(
  seasonStageNumber: number | undefined,
  telemetry: PlayerBoardTelemetry | undefined,
  summonerIndex = 0
): SummonerTraitId | null {
  if (!seasonStageNumber || seasonStageNumber < 2) return null;
  if (seasonStageNumber === 2) {
    return (telemetry?.splashDefenderCount || 0) >= 1 ? 'armored' : null;
  }
  if (seasonStageNumber === 3) {
    return (telemetry?.highRarityClusterCount || 0) >= 1 || (telemetry?.mythicCount || 0) + (telemetry?.legendaryCount || 0) >= 2
      ? 'disruptor'
      : 'armored';
  }
  if (seasonStageNumber === 4) {
    return 'swift';
  }
  if (seasonStageNumber === 5) {
    if ((telemetry?.highRarityClusterCount || 0) >= 2 || summonerIndex % 2 === 1) {
      return 'disruptor';
    }
    return 'armored';
  }
  const order: SummonerTraitId[] = ['armored', 'disruptor', 'swift'];
  return order[summonerIndex % order.length];
}

export function pickNextAiAction(params: {
  deck: number[];
  dew: number;
  matchTime: number;
  cooldowns: Record<number, number>;
  counts: TowerCounts;
  towers: AiTowerSummary[];
  seasonStageNumber?: number;
  playerTelemetry?: PlayerBoardTelemetry;
  rng?: () => number;
}): AiPlannedAction | null {
  const {
    deck,
    dew,
    matchTime,
    cooldowns,
    counts,
    towers,
    seasonStageNumber,
    playerTelemetry,
    rng = Math.random,
  } = params;

  const affordablePlaces = deck
    .map((id) => {
      const u = UNIT_MAP[id];
      if (!u) return null;
      const same = towers.filter((t) => t.unitId === id).length;
      if (!canPlaceUnitWithCaps(counts, u, same, matchTime).allowed) return null;
      if ((cooldowns[id] || 0) > 0) return null;
      const cost = computeTowerPlacementCost(u.cost, same);
      if (dew < cost) return null;
      return { unit: u, cost };
    })
    .filter((x): x is { unit: UnitDef; cost: number } => x !== null);

  // Opening priority: Farm -> Defender -> Summoner -> Support aura!
  if (counts.farm === 0) {
    const farmPick = affordablePlaces.find((p) => p.unit.category === 'farm');
    if (farmPick) return { kind: 'place', unitId: farmPick.unit.id };
  }

  if (counts.plant === 0) {
    const cheapPlant = [...affordablePlaces]
      .filter((p) => p.unit.category === 'plant')
      .sort((a, b) => a.cost - b.cost)[0];
    if (cheapPlant) return { kind: 'place', unitId: cheapPlant.unit.id };
  }

  if (counts.summoner === 0) {
    const cheapSum = [...affordablePlaces]
      .filter((p) => p.unit.category === 'summoner')
      .sort((a, b) => a.cost - b.cost)[0];
    if (cheapSum) return { kind: 'place', unitId: cheapSum.unit.id };
  }

  // Stage 1 (Pip) prioritizes building multi-summoner waves early
  if (seasonStageNumber === 1 && counts.summoner < 3 && counts.plant >= 1) {
    const sumPick = affordablePlaces.find((p) => p.unit.category === 'summoner');
    if (sumPick) return { kind: 'place', unitId: sumPick.unit.id };
  }

  if (counts.support === 0 && counts.plant >= 1) {
    const supPick = affordablePlaces.find((p) => p.unit.category === 'support');
    if (supPick) return { kind: 'place', unitId: supPick.unit.id };
  }

  // Adaptive 5,000-Dew Summoner Counter Trait Purchase for Commanders Lv.2-6
  if (seasonStageNumber && seasonStageNumber >= 2 && dew >= SUMMONER_TRAIT_COST) {
    const unmutatedSummoners = towers.filter(
      (t) => t.category === 'summoner' && !t.summonerTrait
    );
    if (unmutatedSummoners.length > 0) {
      const targetTrait = pickCommanderCounterTrait(
        seasonStageNumber,
        playerTelemetry,
        towers.filter((t) => t.category === 'summoner' && Boolean(t.summonerTrait)).length
      );
      if (targetTrait) {
        return {
          kind: 'buy_trait',
          towerId: unmutatedSummoners[0].id,
          traitId: targetTrait,
        };
      }
    }
  }

  // Stage 4 (Kael) pairs cheap bait + Swift flyers
  if (seasonStageNumber === 4 && counts.summoner < 4) {
    const cheapOrSwift = [...affordablePlaces]
      .filter((p) => p.unit.category === 'summoner')
      .sort((a, b) => (rng() < 0.5 ? a.cost - b.cost : b.cost - a.cost))[0];
    if (cheapOrSwift && rng() < 0.55) {
      return { kind: 'place', unitId: cheapOrSwift.unit.id };
    }
  }

  // Stage 6 (Malakor) aggressively fills all 15 rarity-capped defender slots
  if (seasonStageNumber === 6 && counts.plant < MAX_DEFENDERS) {
    const heavyPlant = [...affordablePlaces]
      .filter((p) => p.unit.category === 'plant')
      .sort((a, b) => b.cost - a.cost)[0];
    if (heavyPlant && rng() < 0.72) {
      return { kind: 'place', unitId: heavyPlant.unit.id };
    }
  }

  // Upgrade options (including Summoner HP & Speed tracks)
  const upgradeActions: { action: AiPlannedAction; cost: number; level: number }[] = [];
  for (const t of towers) {
    const u = UNIT_MAP[t.unitId];
    if (!u) continue;
    if (t.category === 'summoner') {
      const hpLv = t.hpLevel || 1;
      const spdLv = t.speedLevel || 1;
      const hpCost = computeSummonerTrackUpgradeCost(u.cost, hpLv);
      const spdCost = computeSummonerTrackUpgradeCost(u.cost, spdLv);
      if (hpCost !== null && dew >= hpCost && hpLv <= spdLv) {
        upgradeActions.push({ action: { kind: 'upgrade_hp', towerId: t.id }, cost: hpCost, level: hpLv });
      } else if (spdCost !== null && dew >= spdCost) {
        upgradeActions.push({
          action: { kind: 'upgrade_speed', towerId: t.id },
          cost: spdCost,
          level: spdLv,
        });
      }
    } else {
      const cost = computeUpgradeCost(u.cost, t.towerLevel);
      if (cost !== null && dew >= cost) {
        upgradeActions.push({ action: { kind: 'upgrade', towerId: t.id }, cost, level: t.towerLevel });
      }
    }
  }
  upgradeActions.sort((a, b) => a.level - b.level || a.cost - b.cost);

  if (
    affordablePlaces.length > 0 &&
    (counts.total < 8 || upgradeActions.length === 0 || rng() < 0.68)
  ) {
    if (counts.plant <= counts.summoner + 1) {
      const plants = affordablePlaces.filter((p) => p.unit.category === 'plant');
      if (plants.length > 0) {
        const pick = plants[Math.floor(rng() * plants.length)];
        return { kind: 'place', unitId: pick.unit.id };
      }
    }
    const nonFarms = affordablePlaces.filter((p) => p.unit.category !== 'farm');
    const pool = nonFarms.length > 0 ? nonFarms : affordablePlaces;
    const sorted = [...pool].sort((a, b) => b.cost - a.cost);
    const idx = rng() < 0.65 ? 0 : Math.floor(rng() * sorted.length);
    return { kind: 'place', unitId: sorted[idx].unit.id };
  }

  if (upgradeActions.length > 0) {
    return upgradeActions[0].action;
  }

  return null;
}

export function performGachaPull(
  count: 1 | 10,
  currentUnlocked: Record<string, number>,
  rng: () => number = Math.random
): {
  results: GachaPullResult[];
  updatedUnlocked: Record<string, number>;
  bonusNectar: number;
} {
  const updated: Record<string, number> = { ...currentUnlocked };
  const results: GachaPullResult[] = [];
  let bonusNectar = 0;

  for (let i = 0; i < count; i++) {
    let rarity = rollRarity(rng);
    if (count === 10 && i === 9 && rarity === 'Common') {
      rarity = 'Rare';
    }
    const pool: UnitDef[] = UNITS.filter((u) => u.rarity === rarity);
    const chosen = pool[Math.floor(rng() * pool.length)] || UNIT_MAP[3];
    const key = String(chosen.id);
    const prevStar = updated[key] || 0;
    let isNew = false;
    let newStarLevel = prevStar;
    let refundNectar = 0;

    if (prevStar === 0) {
      isNew = true;
      newStarLevel = 1;
      updated[key] = 1;
    } else if (prevStar < 5) {
      newStarLevel = prevStar + 1;
      updated[key] = newStarLevel;
    } else {
      newStarLevel = 5;
      refundNectar = rarity === 'Mythic' ? 240 : rarity === 'Legendary' ? 180 : 90;
      bonusNectar += refundNectar;
    }

    results.push({
      unit: chosen,
      isNew,
      newStarLevel,
      refundNectar,
    });
  }

  return { results, updatedUnlocked: updated, bonusNectar };
}

export function computeTraitPotencyMult(starLevel: number): number {
  const clamped = Math.max(1, Math.min(5, Math.floor(starLevel || 1)));
  return 1 + (clamped - 1) * 0.1;
}

export function performTraitGachaPull(
  count: 1 | 10,
  currentUnlockedTraits: Record<string, number>,
  rng: () => number = Math.random
): {
  results: TraitGachaPullResult[];
  updatedUnlockedTraits: Record<string, number>;
  bonusNectar: number;
} {
  const updated: Record<string, number> = { ...currentUnlockedTraits };
  const results: TraitGachaPullResult[] = [];
  let bonusNectar = 0;

  for (let i = 0; i < count; i++) {
    let rarity = rollRarity(rng);
    if (count === 10 && i === 9 && rarity === 'Common') {
      rarity = 'Rare';
    }
    const pool: TraitDef[] = TRAITS.filter((t) => t.rarity === rarity);
    const chosen =
      pool[Math.floor(rng() * pool.length)] || TRAIT_MAP.sunlit_sapling || TRAITS[0];
    const key = chosen.id;
    const prevStar = updated[key] || 0;
    let isNew = false;
    let newStarLevel = prevStar;
    let refundNectar = 0;

    if (prevStar === 0) {
      isNew = true;
      newStarLevel = 1;
      updated[key] = 1;
    } else if (prevStar < 5) {
      newStarLevel = prevStar + 1;
      updated[key] = newStarLevel;
    } else {
      newStarLevel = 5;
      refundNectar = rarity === 'Mythic' ? 260 : rarity === 'Legendary' ? 190 : 100;
      bonusNectar += refundNectar;
    }

    results.push({
      trait: chosen,
      isNew,
      newStarLevel,
      refundNectar,
    });
  }

  return { results, updatedUnlockedTraits: updated, bonusNectar };
}
