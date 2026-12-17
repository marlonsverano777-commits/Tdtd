import { MapId } from '../types/game';
import { WorldCollider } from './three/spatialPhysics';

export type LobbyNpcId =
  | 'ai_campaign'
  | 'multiplayer_hub'
  | 'sandbox_guide'
  | 'gacha'
  | 'deck'
  | 'gear';

export interface NpcDialogueChoice {
  label: string;
  nextStep?: number;
  action?: 'primary' | 'secondary' | 'close';
  variant?: 'emerald' | 'sky' | 'amber' | 'slate';
}

export interface NpcDialogueStep {
  line: string;
  speakerMood: string;
  choices: NpcDialogueChoice[];
}

export interface LobbyNpcDef {
  id: LobbyNpcId;
  name: string;
  roleTitle: string;
  buttonLabel: string;
  x: number;
  z: number;
  facingYaw: number;
  shirtColor: string;
  trimColor: string;
  hatColor: string;
  visorColor: string;
  propKind:
    | 'campaign_flag'
    | 'duel_trophy'
    | 'sandbox_cube'
    | 'seed_staff'
    | 'card_board'
    | 'wrench_pack';
  greeting: string;
  primaryCta: string;
  secondaryCta?: string;
  dialogueSteps: NpcDialogueStep[];
}

export interface DuelPadDef {
  id: 'pad_1' | 'pad_2';
  label: string;
  shortLabel: string;
  x: number;
  z: number;
  halfSize: number;
  color: string;
}

// Vast open Sanctuary World Hub Plaza (128 x 96 walkable town inside ~148 x 114 coastal island)
export const LOBBY_HALF_W = 64;
export const LOBBY_HALF_D = 48;
export const LOBBY_NPC_PROXIMITY = 3.4;

// Two dedicated Stand-In Duel Pad Boxes right in front of the center Multiplayer Pergola
export const DUEL_PADS: DuelPadDef[] = [
  {
    id: 'pad_1',
    label: 'PLAYER 1 PAD',
    shortLabel: 'P1 BOX - STEP IN',
    x: -4.0,
    z: 2.5,
    halfSize: 1.85,
    color: '#EF4444',
  },
  {
    id: 'pad_2',
    label: 'PLAYER 2 PAD',
    shortLabel: 'P2 BOX - STEP IN',
    x: 4.0,
    z: 2.5,
    halfSize: 1.85,
    color: '#3B82F6',
  },
];

export const LOBBY_NPCS: LobbyNpcDef[] = [
  // === CENTER BATTLE HUB & LANDMARK STATIONS ===
  {
    id: 'ai_campaign',
    name: 'Commander Sprout',
    roleTitle: 'Season 1 Story & AI (6 Levels)',
    buttonLabel: 'Season 1 AI',
    x: 4.2,
    z: -30.5,
    facingYaw: -0.2,
    shirtColor: '#059669',
    trimColor: '#FDE047',
    hatColor: '#064E3B',
    visorColor: '#6EE7B7',
    propKind: 'campaign_flag',
    greeting:
      'Step through the Season 1 AI castle portal! Face 6 rogue Garden Commanders whose AI adapts to your board.',
    primaryCta: 'Open Season 1',
    secondaryCta: 'Quick Rematch',
    dialogueSteps: [
      {
        line: 'Six rogue Garden Commanders seized the Nectar Wells! Each boss—from Pip to Sovereign Malakor—counters splash, Mythic clusters, or reload gaps!',
        speakerMood: 'Briefing',
        choices: [
          { label: 'How do Nectar rewards work?', nextStep: 1, variant: 'sky' },
          { label: 'Select Season 1 Level', action: 'primary', variant: 'emerald' },
          { label: 'Jump Into Last Stage', action: 'secondary', variant: 'amber' },
        ],
      },
      {
        line: 'Earn up to 1,800 Nectar per win (+1,000 First Clear + Crown Relic on Level 6). Spend Nectar at Summon or Ascend units at the Gear Watermill!',
        speakerMood: 'Tactical Intel',
        choices: [
          { label: 'Back', nextStep: 0, variant: 'slate' },
          { label: 'Open Season 1 Map', action: 'primary', variant: 'emerald' },
        ],
      },
    ],
  },
  {
    id: 'multiplayer_hub',
    name: 'Scout Willow',
    roleTitle: 'PvP Duel Pads & Live Match',
    buttonLabel: 'Multiplayer',
    x: 0.0,
    z: -5.4,
    facingYaw: 0.0,
    shirtColor: '#E11D48',
    trimColor: '#FBBF24',
    hatColor: '#312E81',
    visorColor: '#FDE047',
    propKind: 'duel_trophy',
    greeting:
      'Step into the Red P1 Box or Blue P2 Box to lock in a live 1v1 Duel! Pick the map first & edit decks before combat starts.',
    primaryCta: 'Live Players & Prep',
    secondaryCta: 'Practice Duel',
    dialogueSteps: [
      {
        line: 'Welcome to the Center Pergola! Two Wardens can step onto the Red P1 Box and Blue P2 Box to warp straight into Pre-Match Deck & Map Prep!',
        speakerMood: 'Scouting',
        choices: [
          { label: 'How do the Duel Boxes work?', nextStep: 1, variant: 'sky' },
          { label: 'Open Online Wardens', action: 'primary', variant: 'emerald' },
          { label: 'Launch 2P Practice Prep', action: 'secondary', variant: 'amber' },
        ],
      },
      {
        line: 'Once both Duel Boxes are occupied—or when you challenge a Warden—both players choose their Map first, tune their 6-card Decks, hit Ready, and clash!',
        speakerMood: 'Referee',
        choices: [
          { label: 'Back', nextStep: 0, variant: 'slate' },
          { label: 'Open PvP Queue', action: 'primary', variant: 'emerald' },
        ],
      },
    ],
  },
  {
    id: 'sandbox_guide',
    name: 'Architect Moss',
    roleTitle: 'Unlimited Botanical Conservatory',
    buttonLabel: 'Sandbox',
    x: 23.2,
    z: -15.6,
    facingYaw: -0.5,
    shirtColor: '#0284C7',
    trimColor: '#38BDF8',
    hatColor: '#0F172A',
    visorColor: '#BAE6FD',
    propKind: 'sandbox_cube',
    greeting:
      'Welcome to the Botanical Greenhouse! Place ANY of the 45 Plants, Support Totems, Farms, or Summoners on BOTH sides with no caps.',
    primaryCta: 'Enter Sandbox',
    secondaryCta: 'Pick Sandbox Map',
    dialogueSteps: [
      {
        line: 'Welcome to Unlimited Sandbox Mode! Zero unit caps, infinite Dew tools, and free placement of ANY Plant, Support, or Summoner on Side 1 OR Side 2!',
        speakerMood: 'Inventing',
        choices: [
          { label: 'Can Summoners attack my plants?', nextStep: 1, variant: 'sky' },
          { label: 'Launch Sandbox Now', action: 'primary', variant: 'emerald' },
          { label: 'Choose Biome First', action: 'secondary', variant: 'amber' },
        ],
      },
      {
        line: 'Yes! Flip the Side toggle to Side 2 to place enemy Summoners or test 5,000-Dew Armored/Disruptor/Swift traits marching into your Side 1 Plants!',
        speakerMood: 'Testing Lab',
        choices: [
          { label: 'Back', nextStep: 0, variant: 'slate' },
          { label: 'Start Sandbox Lab', action: 'primary', variant: 'emerald' },
        ],
      },
    ],
  },

  // === OUTER PLAZA LANDMARK STATIONS ===
  {
    id: 'gacha',
    name: 'Pip Seedweaver',
    roleTitle: 'Golden Fountain Summon',
    buttonLabel: 'Gacha',
    x: 24.5,
    z: 4.2,
    facingYaw: -1.1,
    shirtColor: '#D97706',
    trimColor: '#FDE047',
    hatColor: '#7C3AED',
    visorColor: '#FEF08A',
    propKind: 'seed_staff',
    greeting:
      'Welcome to the Great Golden Nectar Fountain! Spend Golden Nectar to crack Seed & Ancient Root Trait Pods.',
    primaryCta: 'Open Sanctuary',
    secondaryCta: 'Trait Pods',
    dialogueSteps: [
      {
        line: 'Welcome, Sprout Knight! Our Golden Fountain Pods drop all 45 Defenders, Support Totems, Summoners & Farms—or roll 15 Ancient Root Traits!',
        speakerMood: 'Excited',
        choices: [
          { label: 'How do drop rates work?', nextStep: 1, variant: 'sky' },
          { label: 'Go to Sanctuary World', action: 'primary', variant: 'emerald' },
          { label: 'Open Trait Pods', action: 'secondary', variant: 'amber' },
        ],
      },
      {
        line: 'Mythics have 2% chance, Legendaries 6%, Epics 14%, Rares 28%, and 10x pulls ALWAYS guarantee Rare or higher! Duplicates boost Star Power up to 5★.',
        speakerMood: 'Explaining Odds',
        choices: [
          { label: 'Back', nextStep: 0, variant: 'slate' },
          { label: 'Summon Units Now!', action: 'primary', variant: 'emerald' },
        ],
      },
    ],
  },
  {
    id: 'deck',
    name: 'Captain Bramble',
    roleTitle: 'Gazebo Deck Architect',
    buttonLabel: 'Deck',
    x: -22.5,
    z: -15.6,
    facingYaw: 0.55,
    shirtColor: '#15803D',
    trimColor: '#34D399',
    hatColor: '#064E3B',
    visorColor: '#A7F3D0',
    propKind: 'card_board',
    greeting:
      'Every victory starts at the Deck Gazebo! Build a balanced 6-card deck respecting Rarity Caps (Mythic 2, Legendary 4, Epic 8, Rare 12, Common 15).',
    primaryCta: 'Edit Deck',
    dialogueSteps: [
      {
        line: 'At ease, Knight! A winning 6-card deck packs 1 Farm, splash & single-target Defenders, Support Totems, and Summoners with 5,000-Dew Traits.',
        speakerMood: 'Tactical',
        choices: [
          { label: 'How do Support units help?', nextStep: 1, variant: 'sky' },
          { label: 'Open Deck Builder', action: 'primary', variant: 'emerald' },
        ],
      },
      {
        line: 'Sonic Clover Totem, Amber Sun-Fern Beacon & Chrono Bluebell Spire radiate huge Attack Speed, Damage, Crit, and Range auras to every nearby Plant!',
        speakerMood: 'Sharing Intel',
        choices: [
          { label: 'Back', nextStep: 0, variant: 'slate' },
          { label: 'Customize My 6 Cards', action: 'primary', variant: 'emerald' },
        ],
      },
    ],
  },
  {
    id: 'gear',
    name: 'Tink Sprocket',
    roleTitle: 'Watermill Forge, Ascensions & Traits',
    buttonLabel: 'Gear',
    x: -24.5,
    z: 4.2,
    facingYaw: 1.1,
    shirtColor: '#2563EB',
    trimColor: '#38BDF8',
    hatColor: '#1E293B',
    visorColor: '#7DD3FC',
    propKind: 'wrench_pack',
    greeting:
      'Clink-clank! Spend earned Golden Nectar here to Ascend unit tiers, upgrade Permanent Blessings, and equip Sprout Cube & Root Traits.',
    primaryCta: 'Forge, Ascend & Traits',
    secondaryCta: 'Hero Shrine',
    dialogueSteps: [
      {
        line: 'Clink-clank! Equipping a Pet & Root Trait gives passive income, faster attack rates, or crit boosts for your entire army.',
        speakerMood: 'Tinkering',
        choices: [
          { label: 'Tell me about Heroes', nextStep: 1, variant: 'sky' },
          { label: 'Equip Pets & Traits', action: 'primary', variant: 'emerald' },
          { label: 'Visit Hero Shrine', action: 'secondary', variant: 'amber' },
        ],
      },
      {
        line: 'JM freezes enemy swarms with Time Stop, Raizel unleashes Overdrive firepower, and Mikmik spawns bonus swarm waves!',
        speakerMood: 'Hero Tech',
        choices: [
          { label: 'Back', nextStep: 0, variant: 'slate' },
          { label: 'Open Hero Shrine', action: 'secondary', variant: 'emerald' },
        ],
      },
    ],
  },
];

export const LOBBY_NPC_MAP: Record<LobbyNpcId, LobbyNpcDef> = Object.fromEntries(
  LOBBY_NPCS.map((n) => [n.id, n])
) as Record<LobbyNpcId, LobbyNpcDef>;

export function clampLobbyPosition(x: number, z: number): { x: number; z: number } {
  return {
    x: Math.max(-LOBBY_HALF_W, Math.min(LOBBY_HALF_W, x)),
    z: Math.max(-LOBBY_HALF_D, Math.min(LOBBY_HALF_D, z)),
  };
}

export function findNearestLobbyNpc(
  heroX: number,
  heroZ: number,
  maxDist = LOBBY_NPC_PROXIMITY
): LobbyNpcDef | null {
  let best: LobbyNpcDef | null = null;
  let bestDist = maxDist;
  for (const npc of LOBBY_NPCS) {
    const d = Math.hypot(heroX - npc.x, heroZ - npc.z);
    if (d <= bestDist) {
      bestDist = d;
      best = npc;
    }
  }
  return best;
}

export function findStandingDuelPad(heroX: number, heroZ: number): DuelPadDef | null {
  for (const pad of DUEL_PADS) {
    if (
      Math.abs(heroX - pad.x) <= pad.halfSize &&
      Math.abs(heroZ - pad.z) <= pad.halfSize
    ) {
      return pad;
    }
  }
  return null;
}

export function computeNpcCameraFocusPose(
  npc: LobbyNpcDef,
  isPortrait: boolean,
  stepIndex = 0
): {
  camPos: { x: number; y: number; z: number };
  lookAt: { x: number; y: number; z: number };
} {
  const sideSign = npc.x >= 0 ? 1 : -1;
  const angleOffset = sideSign * (stepIndex > 0 ? 0.42 : 0.28);
  const yaw = npc.facingYaw + angleOffset;
  const dirX = Math.sin(yaw);
  const dirZ = Math.cos(yaw);
  const dist = (isPortrait ? 4.9 : 4.25) - (stepIndex > 0 ? 0.35 : 0);
  const sideShift = sideSign * (isPortrait ? 0.25 : 0.48);
  return {
    camPos: {
      x: npc.x + dirX * dist + sideShift,
      y: isPortrait ? 2.55 : stepIndex > 0 ? 1.92 : 2.15,
      z: npc.z + dirZ * dist,
    },
    lookAt: {
      x: npc.x - sideSign * 0.25,
      y: 1.15,
      z: npc.z,
    },
  };
}

export function computeOnlinePlayerHubSpot(
  uid: string,
  index: number
): { x: number; z: number; phase: number } {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * 31 + uid.charCodeAt(i)) | 0;
  }
  const abs = Math.abs(hash);
  const angle = ((abs % 360) * Math.PI) / 180 + index * 0.9;
  const radiusX = 9.0 + (abs % 7) * 2.1;
  const radiusZ = 7.5 + ((abs >> 3) % 6) * 2.1;
  const clamped = clampLobbyPosition(Math.cos(angle) * radiusX, Math.sin(angle) * radiusZ);
  return {
    x: clamped.x,
    z: clamped.z,
    phase: (abs % 100) * 0.0628,
  };
}

/**
 * Solid obstacles across the Sanctuary World Hub Plaza.
 * Twin Koi Canals split cleanly around z in [-1.6, 5.6] so the arched wooden bridges remain walkable.
 */
export function getLobbyWorldColliders(): WorldCollider[] {
  return [
    // Landmarks
    { kind: 'aabb', minX: -36.5, maxX: -26.8, minZ: -2.8, maxZ: 6.4, label: 'watermill_forge' },
    { kind: 'circle', x: -28.5, z: -20.5, radius: 4.1, label: 'deck_gazebo' },
    { kind: 'aabb', minX: -3.8, maxX: 3.8, minZ: -11.9, maxZ: -8.1, label: 'multiplayer_pergola' },
    { kind: 'aabb', minX: 24.4, maxX: 35.0, minZ: -25.0, maxZ: -16.4, label: 'botanical_greenhouse' },
    { kind: 'circle', x: 31.5, z: 2.0, radius: 4.1, label: 'golden_fountain' },
    { kind: 'circle', x: 42.0, z: -33.0, radius: 3.6, label: 'windmill_tower' },

    // Northern Castle Curtain Walls & Gatehouse Piers (portal threshold stays walkable up to z = -37.2)
    { kind: 'aabb', minX: -56.0, maxX: -7.2, minZ: -39.5, maxZ: -35.8, label: 'north_wall_west' },
    { kind: 'aabb', minX: 7.2, maxX: 56.0, minZ: -39.5, maxZ: -35.8, label: 'north_wall_east' },
    { kind: 'aabb', minX: -7.2, maxX: -2.8, minZ: -39.2, maxZ: -34.2, label: 'gate_pier_west' },
    { kind: 'aabb', minX: 2.8, maxX: 7.2, minZ: -39.2, maxZ: -34.2, label: 'gate_pier_east' },
    { kind: 'aabb', minX: -3.2, maxX: 3.2, minZ: -40.2, maxZ: -37.2, label: 'gate_portal_back' },

    // Twin Koi Canals (split north/south of z in [-1.6, 5.6] wooden bridge decks)
    { kind: 'aabb', minX: -19.2, maxX: -12.8, minZ: -15.5, maxZ: -1.6, label: 'left_canal_north' },
    { kind: 'aabb', minX: -19.2, maxX: -12.8, minZ: 5.6, maxZ: 18.5, label: 'left_canal_south' },
    { kind: 'aabb', minX: 12.8, maxX: 19.2, minZ: -15.5, maxZ: -1.6, label: 'right_canal_north' },
    { kind: 'aabb', minX: 12.8, maxX: 19.2, minZ: 5.6, maxZ: 18.5, label: 'right_canal_south' },

    // Foreground Terrace Balustrades (opening in center x in [-3.4, 3.4])
    { kind: 'aabb', minX: -10.4, maxX: -3.4, minZ: 17.5, maxZ: 18.6, label: 'terrace_rail_west' },
    { kind: 'aabb', minX: 3.4, maxX: 10.4, minZ: 17.5, maxZ: 18.6, label: 'terrace_rail_east' },

    // Cherry Blossom & Oak Tree Trunks framing the town
    { kind: 'circle', x: -38.0, z: -26.5, radius: 1.4, label: 'cherry_tree' },
    { kind: 'circle', x: -48.0, z: -12.0, radius: 1.2, label: 'oak_1' },
    { kind: 'circle', x: -46.0, z: 18.0, radius: 1.2, label: 'oak_2' },
    { kind: 'circle', x: 48.0, z: -8.0, radius: 1.2, label: 'oak_3' },
    { kind: 'circle', x: 46.0, z: 18.0, radius: 1.2, label: 'oak_4' },
    { kind: 'circle', x: -20.0, z: -29.0, radius: 1.1, label: 'oak_5' },
    { kind: 'circle', x: 20.0, z: -29.0, radius: 1.1, label: 'oak_6' },
  ];
}

export function getSanctuarySkyPalette(mapId: MapId): {
  skyHex: number;
  floorHex: string;
  accentHex: string;
} {
  if (mapId === 'twilight_cavern') {
    return { skyHex: 0x0f1230, floorHex: '#1E1B4B', accentHex: '#38BDF8' };
  }
  if (mapId === 'magma_forge') {
    return { skyHex: 0x1e110f, floorHex: '#292524', accentHex: '#F97316' };
  }
  if (mapId === 'frost_glacier') {
    return { skyHex: 0x0b1f33, floorHex: '#0F2942', accentHex: '#38BDF8' };
  }
  if (mapId === 'astral_sanctuary') {
    return { skyHex: 0x160c2b, floorHex: '#221042', accentHex: '#E879F9' };
  }
  return { skyHex: 0x111c2d, floorHex: '#0F2942', accentHex: '#FBBF24' };
}
