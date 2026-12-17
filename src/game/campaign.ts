import { Difficulty, HeroId, MapId, SeasonCommanderTactic } from '../types/game';

export interface StoryCutsceneBeat {
  speaker: string;
  role: string;
  mood: string;
  accentHex: string;
  line: string;
  sfx: 'chime' | 'alert' | 'roar' | 'warp';
}

export interface SeasonIntroScene {
  sceneNumber: 1 | 2 | 3;
  title: string;
  cameraHint: string;
  narration: string;
  accentHex: string;
  durationMs: number;
}

export const SEASON_1_INTRO_SCENES: SeasonIntroScene[] = [
  {
    sceneNumber: 1,
    title: 'The Great Sunlit Fountain',
    cameraHint: 'Hub Plaza & Golden Nectar Fountain',
    narration:
      'Long ago, the Sanctuary World thrived on Golden Nectar—pure garden energy flowing from the Great Sunlit Fountain that kept defenders and bug summoners in harmony.',
    accentHex: '#FBBF24',
    durationMs: 9800,
  },
  {
    sceneNumber: 2,
    title: 'Breach at Blighted Conservatory',
    cameraHint: 'Northern Castle Ramparts & Swarm Gates',
    narration:
      "When the Blighted Conservatory cracked open beyond the northern castle gates, six rogue Garden Commanders seized the Nectar Wells and twisted the sanctuary's insects into relentless siege swarms.",
    accentHex: '#F43F5E',
    durationMs: 11200,
  },
  {
    sceneNumber: 3,
    title: 'Rise of the Sprout Knight',
    cameraHint: 'Sprout Knight & Season 1 AI Stone Portal',
    narration:
      'As the Sprout Knight of Hub Plaza, you must step through the Season 1 AI stone portal, outsmart each rival tactician as their AI learns to counter your board, and reclaim the stolen Nectars level by level.',
    accentHex: '#10B981',
    durationMs: 11800,
  },
];

export interface SeasonStageDef {
  stageNumber: 1 | 2 | 3 | 4 | 5 | 6;
  title: string;
  subtitle: string;
  tacticLabel: string;
  tactic: SeasonCommanderTactic;
  mapId: MapId;
  difficulty: Difficulty;
  enemyName: string;
  enemyTitle: string;
  heroId: HeroId;
  petId: string;
  traitId: string;
  deck: number[];
  nectarReward: number;
  firstClearBonus: number;
  unlocksCrownRelic?: boolean;
  startingDewBonus: number;
  aiHpMult: number;
  aiDewMult: number;
  accentHex: string;
  storyCutscene: StoryCutsceneBeat[];
}

export const SEASON_1_STAGES: SeasonStageDef[] = [
  {
    stageNumber: 1,
    title: 'Level 1: The Hedge Vanguard',
    subtitle: 'Hold Sunlit Meadow against Pip’s relentless multi-summoner waves.',
    tacticLabel: 'Multi-Summoner Waves',
    tactic: 'multi_wave',
    mapId: 'sunlit_meadow',
    difficulty: 'easy',
    enemyName: 'Pip, the Hedge Scout',
    enemyTitle: 'Rogue Garden Commander I',
    heroId: 'jm',
    petId: 'dewdrop_slime',
    traitId: 'sunlit_sapling',
    deck: [1, 3, 5, 6, 21, 22],
    nectarReward: 150,
    firstClearBonus: 75,
    startingDewBonus: 50,
    aiHpMult: 1.0,
    aiDewMult: 1.0,
    accentHex: '#10B981',
    storyCutscene: [
      {
        speaker: 'Sprout Knight',
        role: 'Hub Plaza Defender',
        mood: 'Resolved',
        accentHex: '#10B981',
        line: 'Step through the Season 1 AI portal! Sunlit Meadow is the first Nectar Well under siege.',
        sfx: 'chime',
      },
      {
        speaker: 'Pip, the Hedge Scout',
        role: 'Rogue Commander I',
        mood: 'Cocky',
        accentHex: '#FBBF24',
        line: 'My Red Ant hills and Sky Mosquito nests hatch back-to-back waves—let us test your garden line!',
        sfx: 'alert',
      },
      {
        speaker: 'Sanctuary Guide',
        role: 'Botanical Codex',
        mood: 'Tip',
        accentHex: '#38BDF8',
        line: 'Splash shots hit 3 to 5 bugs at once, and Summoners generate +4 to +12 passive Dew per second by rarity!',
        sfx: 'warp',
      },
    ],
  },
  {
    stageNumber: 2,
    title: 'Level 2: Armored Shell Breach',
    subtitle: 'Bram scans your splash plants and armors his summoners (5,000 Dew trait).',
    tacticLabel: 'Splash Scan -> Armored 5k',
    tactic: 'splash_armor',
    mapId: 'twilight_cavern',
    difficulty: 'normal',
    enemyName: 'Bram, the Shellwright',
    enemyTitle: 'Rogue Garden Commander II',
    heroId: 'jm',
    petId: 'pebble_tortoise',
    traitId: 'thorn_hardened',
    deck: [41, 7, 8, 26, 28, 30],
    nectarReward: 300,
    firstClearBonus: 150,
    startingDewBonus: 140,
    aiHpMult: 1.14,
    aiDewMult: 1.16,
    accentHex: '#8B5CF6',
    storyCutscene: [
      {
        speaker: 'Bram, the Shellwright',
        role: 'Rogue Commander II',
        mood: 'Calculating',
        accentHex: '#94A3B8',
        line: 'Splash lobbers and flak cannons? My Rhino Beetles & Moles forge Armored Plates (-60% Splash DMG)!',
        sfx: 'alert',
      },
      {
        speaker: 'Sprout Knight',
        role: 'Hub Plaza Defender',
        mood: 'Alert',
        accentHex: '#38BDF8',
        line: 'Blend single-target snipers alongside splash defenders so Armored bugs cannot soak your line.',
        sfx: 'chime',
      },
      {
        speaker: 'Bram, the Shellwright',
        role: 'Rogue Commander II',
        mood: 'Ready',
        accentHex: '#A855F7',
        line: 'Step onto the Twilight Cavern bridge and face hardened chitin!',
        sfx: 'warp',
      },
    ],
  },
  {
    stageNumber: 3,
    title: 'Level 3: Spore Cluster Disruption',
    subtitle: 'Lyra counters clustered Mythic & Legendary towers with Disruptor stun bursts.',
    tacticLabel: 'Mythic/Leg Cluster -> Disruptor',
    tactic: 'disrupt_cluster',
    mapId: 'magma_forge',
    difficulty: 'normal',
    enemyName: 'Lyra, the Spore Weaver',
    enemyTitle: 'Rogue Garden Commander III',
    heroId: 'raizel',
    petId: 'baby_ladybug',
    traitId: 'hive_overdrive',
    deck: [2, 12, 14, 43, 31, 35],
    nectarReward: 500,
    firstClearBonus: 250,
    startingDewBonus: 260,
    aiHpMult: 1.28,
    aiDewMult: 1.32,
    accentHex: '#F97316',
    storyCutscene: [
      {
        speaker: 'Lyra, the Spore Weaver',
        role: 'Rogue Commander III',
        mood: 'Tactical',
        accentHex: '#C084FC',
        line: 'Stacking Legendary or Mythic plants shoulder-to-shoulder? My Disruptor swarms burst on death to stun the whole cluster!',
        sfx: 'roar',
      },
      {
        speaker: 'Sprout Knight',
        role: 'Hub Plaza Defender',
        mood: 'Focused',
        accentHex: '#F59E0B',
        line: 'Spread heavy hitters apart and cover every volcanic lane with Sonic Clover support.',
        sfx: 'alert',
      },
      {
        speaker: 'Sanctuary Guide',
        role: 'Botanical Codex',
        mood: 'Intel',
        accentHex: '#38BDF8',
        line: 'Tip: Spend earned Nectar at the Gear Watermill cottage to Ascend favorite defenders!',
        sfx: 'warp',
      },
    ],
  },
  {
    stageNumber: 4,
    title: 'Level 4: Reload-Gap Blitz',
    subtitle: 'Kael baits slow splash volleys, then sprints Swift Trait waves through the gap.',
    tacticLabel: 'Splash Bait + Swift Rush',
    tactic: 'swift_bait',
    mapId: 'frost_glacier',
    difficulty: 'normal',
    enemyName: 'Kael, the Gale Runner',
    enemyTitle: 'Rogue Garden Commander IV',
    heroId: 'raizel',
    petId: 'spark_firefly',
    traitId: 'swift_swarm',
    deck: [42, 11, 15, 44, 27, 32],
    nectarReward: 750,
    firstClearBonus: 350,
    startingDewBonus: 420,
    aiHpMult: 1.44,
    aiDewMult: 1.48,
    accentHex: '#38BDF8',
    storyCutscene: [
      {
        speaker: 'Kael, the Gale Runner',
        role: 'Rogue Commander IV',
        mood: 'Swift',
        accentHex: '#38BDF8',
        line: 'Cheap vanguard bugs draw your heavy mortar shots—then Swift Hornets & Wasps sprint past at +45% speed!',
        sfx: 'alert',
      },
      {
        speaker: 'Sprout Knight',
        role: 'Hub Plaza Defender',
        mood: 'Determined',
        accentHex: '#22D3EE',
        line: 'Keep rapid-fire shooters and Pitcher slow goo ready to catch his Swift rush!',
        sfx: 'chime',
      },
      {
        speaker: 'Kael, the Gale Runner',
        role: 'Rogue Commander IV',
        mood: 'Challenging',
        accentHex: '#38BDF8',
        line: 'Blink across Frostbite Glacier and your Mother Tree freezes!',
        sfx: 'warp',
      },
    ],
  },
  {
    stageNumber: 5,
    title: 'Level 5: Adaptive Botanist Counter',
    subtitle: 'Vespera reads your rarity counts and swaps between Armored tanks & Disruptors.',
    tacticLabel: 'Dynamic Rarity Counter-AI',
    tactic: 'dynamic_counter',
    mapId: 'astral_sanctuary',
    difficulty: 'nightmare',
    enemyName: 'Vespera, the Iron Botanist',
    enemyTitle: 'Rogue Garden Commander V',
    heroId: 'mikmik',
    petId: 'mini_bumblebee',
    traitId: 'tectonic_core',
    deck: [42, 16, 17, 45, 36, 37],
    nectarReward: 1100,
    firstClearBonus: 500,
    startingDewBonus: 620,
    aiHpMult: 1.62,
    aiDewMult: 1.68,
    accentHex: '#A855F7',
    storyCutscene: [
      {
        speaker: 'Vespera, the Iron Botanist',
        role: 'Rogue Commander V',
        mood: 'Analytical',
        accentHex: '#C084FC',
        line: 'Every rarity on your turf feeds my blueprint. Heavy splash? Armored Scorpions. Mythic stacks? Disruptor Cicadas!',
        sfx: 'roar',
      },
      {
        speaker: 'Sprout Knight',
        role: 'Hub Plaza Defender',
        mood: 'Ready',
        accentHex: '#FACC15',
        line: 'Only one Sovereign stands beyond Vespera. Balance all 3 target layers across the Starlight lanes!',
        sfx: 'alert',
      },
      {
        speaker: 'Vespera, the Iron Botanist',
        role: 'Rogue Commander V',
        mood: 'Engaging',
        accentHex: '#E879F9',
        line: 'Show me if your Sanctuary deck can out-adapt an adaptive board!',
        sfx: 'warp',
      },
    ],
  },
  {
    stageNumber: 6,
    title: 'Level 6: Blight Sovereign Finale',
    subtitle: 'Malakor scales passive income, fills 15 defenders, & unleashes 30s multi-trait bosses!',
    tacticLabel: '30s Multi-Trait Bosses + 15 Caps',
    tactic: 'sovereign_apex',
    mapId: 'astral_sanctuary',
    difficulty: 'nightmare',
    enemyName: 'Malakor, the Blight Sovereign',
    enemyTitle: 'Final Conservatory Boss',
    heroId: 'mikmik',
    petId: 'spirit_sprout',
    traitId: 'prismatic_apex',
    deck: [42, 19, 20, 45, 39, 40],
    nectarReward: 1800,
    firstClearBonus: 1000,
    unlocksCrownRelic: true,
    startingDewBonus: 900,
    aiHpMult: 1.85,
    aiDewMult: 1.92,
    accentHex: '#EC4899',
    storyCutscene: [
      {
        speaker: 'Malakor, the Blight Sovereign',
        role: 'Conservatory Overlord',
        mood: 'Imperial',
        accentHex: '#EC4899',
        line: 'The Golden Nectar Wells bow to the Blight Sovereign! Every 30 seconds a multi-trait Colossus descends upon your Mother Tree!',
        sfx: 'roar',
      },
      {
        speaker: 'Sprout Knight',
        role: 'Hub Plaza Defender',
        mood: 'Heroic',
        accentHex: '#FACC15',
        line: 'Reclaim the final Nectar Well, unlock the Crown Relic, and restore harmony to Sanctuary World!',
        sfx: 'alert',
      },
      {
        speaker: 'Commander Sprout',
        role: 'Hub Plaza Sentinel',
        mood: 'Victory Call',
        accentHex: '#10B981',
        line: '1,800 Nectar + 1,000 First-Clear Bonus + the Sovereign Crown Relic await—charge!',
        sfx: 'warp',
      },
    ],
  },
];

export const SEASON_1_MAP: Record<number, SeasonStageDef> = Object.fromEntries(
  SEASON_1_STAGES.map((s) => [s.stageNumber, s])
);
