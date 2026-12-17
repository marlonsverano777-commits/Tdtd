export type Rarity = 'Common' | 'Rare' | 'Epic' | 'Legendary' | 'Mythic';
export type UnitCategory = 'farm' | 'plant' | 'summoner' | 'support';
export type MovementLayer = 'ground' | 'airborne' | 'underground';
export type MapId =
  | 'sunlit_meadow'
  | 'twilight_cavern'
  | 'magma_forge'
  | 'frost_glacier'
  | 'astral_sanctuary';
export type GameMode = 'ai' | 'local_duel' | 'sandbox' | 'online_pvp';
export type Difficulty = 'easy' | 'normal' | 'nightmare';
export type CameraMode = 'roblox_3p' | 'angled_25d' | 'top_2d';
export type TargetPriority = 'FIRST' | 'STRONG' | 'CLOSE' | 'AIR_SUB';
export type GamePhaseId = 'sprout' | 'bloom' | 'overgrowth' | 'apex';
export type VfxIntensity = 'low' | 'high' | 'overdrive';
export type GachaBanner = 'units' | 'traits';
export type HeroId = 'jm' | 'raizel' | 'mikmik';
export type DuelPadId = 'pad_1' | 'pad_2';

export type PlantBehavior =
  | 'projectile'
  | 'radial_thorns'
  | 'splash_lob'
  | 'flak_air'
  | 'sonar_pulse'
  | 'slow_goo'
  | 'gatling'
  | 'railgun_laser'
  | 'acid_puddle'
  | 'spore_mortar'
  | 'root_spikes'
  | 'flame_cone'
  | 'prism_chain'
  | 'void_chomp'
  | 'tectonic_boulder'
  | 'tesla_fork'
  | 'solar_orbital'
  | 'yggdrasil_barrage'
  | 'seismic_slam'
  | 'support_aura';

export interface BugTemplate {
  name: string;
  layer: MovementLayer;
  hybridToLayer?: MovementLayer;
  hp: number;
  speed: number;
  treeDamage: number;
  bountyDew: number;
  spawnCount?: number;
  color: string;
  accentColor: string;
  size: number;
  shape:
    | 'ant'
    | 'mosquito'
    | 'worm'
    | 'pillbug'
    | 'firefly'
    | 'beetle'
    | 'hornet'
    | 'mole'
    | 'termite'
    | 'cicada'
    | 'spider'
    | 'wasp'
    | 'centipede'
    | 'mantis'
    | 'grub'
    | 'scorpion'
    | 'moth'
    | 'stag_boss'
    | 'wyrm_boss';
  isBoss?: boolean;
}

export interface UnitDef {
  id: number;
  name: string;
  category: UnitCategory;
  rarity: Rarity;
  cost: number;
  cooldown: number;
  description: string;
  color: string;
  glowColor: string;
  dewPerCycle?: number;
  cycleSeconds?: number;
  speedAuraBonus?: number;
  damageAuraBonus?: number;
  rangeAuraBonus?: number;
  critAuraBonus?: number;
  enemySlowAura?: number;
  auraRadius?: number;
  hitsLayers?: MovementLayer[];
  damage?: number;
  range?: number;
  fireRate?: number;
  behavior?: PlantBehavior;
  splashRadius?: number;
  slowAmount?: number;
  treeHealPerCycle?: number;
  spawnInterval?: number;
  bug?: BugTemplate;
}

export interface HeroDef {
  id: HeroId;
  name: string;
  title: string;
  unlockCostNectar: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  visorColor: string;
  weaponStyle: 'chrono_staff' | 'crimson_blade' | 'hive_beacon';
  activeSkillName: string;
  activeSkillDesc: string;
  activeCooldownSec: number;
  activeDurationSec: number;
  passiveName: string;
  passiveDesc: string;
  plantSpeedBonus?: number;
  cooldownReduction?: number;
  plantDamageBonus?: number;
  critChance?: number;
  summonRateBonus?: number;
  dewIncomeBonus?: number;
}

export interface PetDef {
  id: string;
  name: string;
  description: string;
  buffLabel: string;
  color: string;
  accentColor: string;
  dewIncomeBonus: number;
  plantSpeedBonus: number;
  bugSpeedBonus: number;
  treeMaxHpBonus: number;
  airborneDamageBonus: number;
  treeRegenPer10s: number;
}

export interface TraitDef {
  id: string;
  name: string;
  rarity: Rarity;
  description: string;
  buffLabel: string;
  color: string;
  accentColor: string;
  dewIncomeBonus?: number;
  plantSpeedBonus?: number;
  plantDamageBonus?: number;
  plantRangeBonus?: number;
  bugSpeedBonus?: number;
  bugHpBonus?: number;
  summonRateBonus?: number;
  treeMaxHpBonus?: number;
  airborneDamageBonus?: number;
  undergroundDamageBonus?: number;
  cooldownReduction?: number;
  startingDewBonus?: number;
  critChance?: number;
  critMult?: number;
  bountyDewBonus?: number;
  splashRadiusBonus?: number;
  vampiricHealEvery15Kills?: number;
}

export type SeasonCommanderTactic =
  | 'multi_wave'
  | 'splash_armor'
  | 'disrupt_cluster'
  | 'swift_bait'
  | 'dynamic_counter'
  | 'sovereign_apex';

export interface PlayerProfile {
  uid: string;
  email: string;
  displayName: string;
  isGuest: boolean;
  goldenNectar: number;
  unlockedUnits: Record<string, number>;
  equippedDeck: number[];
  unlockedHeroes: HeroId[];
  equippedHero: HeroId;
  equippedPet: string;
  unlockedTraits?: Record<string, number>;
  equippedTrait?: string | null;
  seasonMaxStage?: number;
  seasonCutsceneSeen?: boolean;
  seasonFirstClears?: number[];
  crownRelicUnlocked?: boolean;
  unitAscensions?: Record<string, number>;
  permanentTraitLevels?: Record<string, number>;
  wins: number;
  losses: number;
  updatedAt: number;
}

export interface AdminSettings {
  dewMultiplier: number;
  instantCooldowns: boolean;
  gameSpeed: 1 | 2 | 4;
  vfxIntensity: VfxIntensity;
}

export interface GachaPullResult {
  unit: UnitDef;
  isNew: boolean;
  newStarLevel: number;
  refundNectar: number;
}

export interface TraitGachaPullResult {
  trait: TraitDef;
  isNew: boolean;
  newStarLevel: number;
  refundNectar: number;
}

export interface FertileZone {
  id: string;
  owner: 1 | 2;
  x: number;
  y: number;
  radius: number;
}

export interface MapDef {
  id: MapId;
  name: string;
  subtitle: string;
  mechanicName: string;
  mechanicDesc: string;
  themeAccent: string;
  worldWidth: number;
  worldHeight: number;
  treeMaxHp: number;
  p1TreePos: { x: number; y: number };
  p2TreePos: { x: number; y: number };
  fertileZones: FertileZone[];
  p1DefensePaths: {
    upper: { x: number; y: number }[];
    lower: { x: number; y: number }[];
    underground: { x: number; y: number }[];
  };
  p2DefensePaths: {
    upper: { x: number; y: number }[];
    lower: { x: number; y: number }[];
    underground: { x: number; y: number }[];
  };
}

export type SummonerTraitId = 'armored' | 'disruptor' | 'swift';

export interface SummonerTraitDef {
  id: SummonerTraitId;
  name: string;
  cost: number;
  shortDesc: string;
  badgeLabel: string;
  accentHex: string;
}

export interface InspectedTowerSnapshot {
  id: string;
  owner: 1 | 2;
  unitId: number;
  level: number;
  hpLevel?: number;
  speedLevel?: number;
  summonerTrait?: SummonerTraitId | null;
  starLevel: number;
  priority: TargetPriority;
  totalSpent: number;
  upgradeCost: number | null;
  hpUpgradeCost?: number | null;
  speedUpgradeCost?: number | null;
  sellRefund: number;
  isFertile: boolean;
  currentStatLabel: string;
  nextStatLabel: string | null;
  statName: string;
  statBefore: string;
  statAfter: string | null;
  rateLabel: string;
  rateBefore: string;
  rateAfter: string | null;
  hpStatBefore?: string;
  hpStatAfter?: string | null;
  speedStatBefore?: string;
  speedStatAfter?: string | null;
  categoryCount: number;
  categoryMax: number;
  screenX: number;
  screenY: number;
}

export interface TowerCounts {
  total: number;
  farm: number;
  summoner: number;
  plant: number;
  support: number;
}

export interface CutsceneHudState {
  active: boolean;
  kind: 'intro' | 'boss' | 'victory' | null;
  title: string;
  subtitle: string;
  accentColor: string;
}

export interface PlacedTowerSummary {
  id: string;
  owner: 1 | 2;
  unitId: number;
  level: number;
  hpLevel?: number;
  speedLevel?: number;
  summonerTrait?: SummonerTraitId | null;
  priority: TargetPriority;
  upgradeCost: number | null;
  hpUpgradeCost?: number | null;
  speedUpgradeCost?: number | null;
  sellRefund: number;
  isFertile: boolean;
  statLabel: string;
}

export interface HudSnapshot {
  p1Hp: number;
  p1MaxHp: number;
  p2Hp: number;
  p2MaxHp: number;
  p1Dew: number;
  p2Dew: number;
  matchTime: number;
  phase: GamePhaseId;
  passiveDewPerSec: number;
  summonerIncomeBonus?: number;
  activeP1Bugs: number;
  activeP2Bugs: number;
  cooldownsP1: Record<number, number>;
  cooldownsP2: Record<number, number>;
  p1TowerCounts: TowerCounts;
  p2TowerCounts: TowerCounts;
  p1Towers: PlacedTowerSummary[];
  maxSummonerCap: number;
  nextSummonerUnlockInSec: number;
  p1UnitCounts: Record<number, number>;
  p2UnitCounts: Record<number, number>;
  inspectedTower: InspectedTowerSnapshot | null;
  nearbyTowerId: string | null;
  winner: 1 | 2 | null;
  p1DamageDealt: number;
  p1BugsSummoned: number;
  p1DewEarned: number;
  heroId: HeroId;
  heroAbilityCd: number;
  heroAbilityMaxCd: number;
  heroAbilityActiveLeft: number;
  nextBossInSec: number;
  bossWaveCount: number;
  activeBossName: string | null;
  cutscene: CutsceneHudState;
}

export type PresenceStatus = 'lobby' | 'in_match' | 'away';

export interface OnlinePresence {
  uid: string;
  displayName: string;
  status: PresenceStatus;
  heroId: HeroId;
  petId: string;
  traitId: string;
  deck: number[];
  wins: number;
  losses: number;
  mapId: MapId;
  lastActiveMs: number;
}

export type InviteStatus = 'pending' | 'accepted' | 'declined' | 'cancelled';

export interface BattleInvite {
  id: string;
  fromUid: string;
  fromName: string;
  fromHeroId: HeroId;
  fromPetId: string;
  fromTraitId: string;
  fromDeck: number[];
  toUid: string;
  toName: string;
  mapId: MapId;
  status: InviteStatus;
  matchId: string;
  createdAtMs: number;
}

export type MatchStatus = 'prep' | 'active' | 'finished' | 'aborted';

export interface MultiplayerMatch {
  id: string;
  hostUid: string;
  guestUid: string;
  hostName: string;
  guestName: string;
  hostHeroId: HeroId;
  guestHeroId: HeroId;
  hostPetId: string;
  guestPetId: string;
  hostTraitId: string;
  guestTraitId: string;
  hostDeck: number[];
  guestDeck: number[];
  hostUnitStars: Record<string, number>;
  guestUnitStars: Record<string, number>;
  hostReady?: boolean;
  guestReady?: boolean;
  mapId: MapId;
  status: MatchStatus;
  winnerUid: string;
  hostHp: number;
  guestHp: number;
  hostHeroX: number;
  hostHeroZ: number;
  guestHeroX: number;
  guestHeroZ: number;
}

export interface DuelPadState {
  padId: DuelPadId;
  uid: string;
  displayName: string;
  heroId: HeroId;
  petId: string;
  traitId: string;
  deck: number[];
  unitStars: Record<string, number>;
  matchId: string;
  updatedAtMs: number;
}

export type MatchActionType =
  | 'place'
  | 'upgrade'
  | 'upgrade_hp'
  | 'upgrade_speed'
  | 'buy_trait'
  | 'sell'
  | 'priority'
  | 'ability'
  | 'upgrade_all';

export interface MatchActionEvent {
  id: string;
  senderUid: string;
  action: MatchActionType;
  unitId: number;
  clientTowerId: string;
  x: number;
  y: number;
  priority: TargetPriority;
}
