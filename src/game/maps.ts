import { FertileZone, MapDef, MapId } from '../types/game';

const WORLD_WIDTH = 1680;
const WORLD_HEIGHT = 945;

const mirror = (pts: { x: number; y: number }[]) =>
  pts.map((pt) => ({ x: WORLD_WIDTH - pt.x, y: pt.y }));

function buildSunlitMeadow(): MapDef {
  const p1Path = [
    { x: 840, y: 472 },
    { x: 735, y: 185 },
    { x: 565, y: 185 },
    { x: 510, y: 745 },
    { x: 355, y: 745 },
    { x: 300, y: 215 },
    { x: 168, y: 215 },
    { x: 145, y: 472 },
    { x: 96, y: 472 },
  ];

  const p1Zones: { x: number; y: number }[] = [
    { x: 645, y: 460 },
    { x: 432, y: 480 },
    { x: 235, y: 472 },
    { x: 660, y: 735 },
  ];

  const fertileZones: FertileZone[] = [];
  p1Zones.forEach((z, idx) => {
    fertileZones.push({
      id: `p1_fertile_${idx}`,
      owner: 1,
      x: z.x,
      y: z.y,
      radius: 64,
    });
    fertileZones.push({
      id: `p2_fertile_${idx}`,
      owner: 2,
      x: WORLD_WIDTH - z.x,
      y: z.y,
      radius: 64,
    });
  });

  return {
    id: 'sunlit_meadow',
    name: 'Sunlit Meadow',
    subtitle: 'Grand LEGO Stud Valley & River Bridges',
    mechanicName: 'Fertile Golden Flowerbeds',
    mechanicDesc:
      '4 glowing golden brick patches per side grant +15% Plant attack speed or +15% Farm Dewdrop yield.',
    themeAccent: '#10B981',
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    treeMaxHp: 2500,
    p1TreePos: { x: 96, y: 472 },
    p2TreePos: { x: WORLD_WIDTH - 96, y: 472 },
    fertileZones,
    p1DefensePaths: {
      upper: p1Path,
      lower: p1Path,
      underground: p1Path,
    },
    p2DefensePaths: {
      upper: mirror(p1Path),
      lower: mirror(p1Path),
      underground: mirror(p1Path),
    },
  };
}

function buildTwilightCavern(): MapDef {
  const p1Upper = [
    { x: 840, y: 472 },
    { x: 745, y: 215 },
    { x: 590, y: 150 },
    { x: 445, y: 270 },
    { x: 295, y: 155 },
    { x: 175, y: 265 },
    { x: 96, y: 472 },
  ];
  const p1Lower = [
    { x: 840, y: 472 },
    { x: 745, y: 730 },
    { x: 590, y: 795 },
    { x: 445, y: 675 },
    { x: 295, y: 790 },
    { x: 175, y: 680 },
    { x: 96, y: 472 },
  ];
  const p1Underground = [
    { x: 840, y: 472 },
    { x: 650, y: 472 },
    { x: 460, y: 472 },
    { x: 265, y: 472 },
    { x: 96, y: 472 },
  ];

  return {
    id: 'twilight_cavern',
    name: 'Twilight Cavern',
    subtitle: 'Deep Amethyst Cavern & Crystal Archways',
    mechanicName: 'Amethyst Dual-Lane & Shortcut',
    mechanicDesc:
      'Surface & Air bugs weave through sweeping crystal caverns while Underground bugs rush the glowing bridge.',
    themeAccent: '#8B5CF6',
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    treeMaxHp: 2500,
    p1TreePos: { x: 96, y: 472 },
    p2TreePos: { x: WORLD_WIDTH - 96, y: 472 },
    fertileZones: [],
    p1DefensePaths: {
      upper: p1Upper,
      lower: p1Lower,
      underground: p1Underground,
    },
    p2DefensePaths: {
      upper: mirror(p1Upper),
      lower: mirror(p1Lower),
      underground: mirror(p1Underground),
    },
  };
}

function buildMagmaForge(): MapDef {
  const p1Upper = [
    { x: 840, y: 472 },
    { x: 730, y: 275 },
    { x: 575, y: 275 },
    { x: 490, y: 155 },
    { x: 330, y: 155 },
    { x: 245, y: 305 },
    { x: 155, y: 305 },
    { x: 96, y: 472 },
  ];
  const p1Lower = [
    { x: 840, y: 472 },
    { x: 730, y: 670 },
    { x: 575, y: 670 },
    { x: 490, y: 790 },
    { x: 330, y: 790 },
    { x: 245, y: 640 },
    { x: 155, y: 640 },
    { x: 96, y: 472 },
  ];
  const p1Underground = [
    { x: 840, y: 472 },
    { x: 635, y: 415 },
    { x: 430, y: 530 },
    { x: 245, y: 472 },
    { x: 96, y: 472 },
  ];

  const p1Zones = [
    { x: 475, y: 365 },
    { x: 475, y: 580 },
    { x: 270, y: 472 },
  ];
  const fertileZones: FertileZone[] = [];
  p1Zones.forEach((z, idx) => {
    fertileZones.push({ id: `p1_forge_${idx}`, owner: 1, x: z.x, y: z.y, radius: 60 });
    fertileZones.push({ id: `p2_forge_${idx}`, owner: 2, x: WORLD_WIDTH - z.x, y: z.y, radius: 60 });
  });

  return {
    id: 'magma_forge',
    name: 'Magma Forge',
    subtitle: 'Obsidian Brick Citadel & Molten Channels',
    mechanicName: 'Ember Power Pads',
    mechanicDesc:
      'Extended volcanic switchbacks plus 3 Ember Power Pads per side (+18% Plant Speed & +18% Farm Dew).',
    themeAccent: '#F97316',
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    treeMaxHp: 2500,
    p1TreePos: { x: 96, y: 472 },
    p2TreePos: { x: WORLD_WIDTH - 96, y: 472 },
    fertileZones,
    p1DefensePaths: {
      upper: p1Upper,
      lower: p1Lower,
      underground: p1Underground,
    },
    p2DefensePaths: {
      upper: mirror(p1Upper),
      lower: mirror(p1Lower),
      underground: mirror(p1Underground),
    },
  };
}

function buildFrostGlacier(): MapDef {
  const p1Upper = [
    { x: 840, y: 472 },
    { x: 730, y: 335 },
    { x: 605, y: 165 },
    { x: 415, y: 165 },
    { x: 315, y: 320 },
    { x: 190, y: 260 },
    { x: 96, y: 472 },
  ];
  const p1Lower = [
    { x: 840, y: 472 },
    { x: 730, y: 610 },
    { x: 605, y: 780 },
    { x: 415, y: 780 },
    { x: 315, y: 625 },
    { x: 190, y: 685 },
    { x: 96, y: 472 },
  ];
  const p1Underground = [
    { x: 840, y: 472 },
    { x: 620, y: 445 },
    { x: 410, y: 472 },
    { x: 225, y: 472 },
    { x: 96, y: 472 },
  ];

  const p1Zones = [
    { x: 500, y: 325 },
    { x: 500, y: 620 },
    { x: 310, y: 472 },
  ];
  const fertileZones: FertileZone[] = [];
  p1Zones.forEach((z, idx) => {
    fertileZones.push({ id: `p1_frost_${idx}`, owner: 1, x: z.x, y: z.y, radius: 60 });
    fertileZones.push({ id: `p2_frost_${idx}`, owner: 2, x: WORLD_WIDTH - z.x, y: z.y, radius: 60 });
  });

  return {
    id: 'frost_glacier',
    name: 'Frostbite Glacier',
    subtitle: 'Cryo Chasm & Permafrost Bridge',
    mechanicName: 'Permafrost Conduits',
    mechanicDesc:
      'Sweeping glacier diamonds and 3 Cryo Conduits per side granting +18% Plant Attack Speed & +18% Farm Dew.',
    themeAccent: '#38BDF8',
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    treeMaxHp: 2500,
    p1TreePos: { x: 96, y: 472 },
    p2TreePos: { x: WORLD_WIDTH - 96, y: 472 },
    fertileZones,
    p1DefensePaths: {
      upper: p1Upper,
      lower: p1Lower,
      underground: p1Underground,
    },
    p2DefensePaths: {
      upper: mirror(p1Upper),
      lower: mirror(p1Lower),
      underground: mirror(p1Underground),
    },
  };
}

function buildAstralSanctuary(): MapDef {
  const p1Upper = [
    { x: 840, y: 472 },
    { x: 725, y: 215 },
    { x: 565, y: 215 },
    { x: 495, y: 360 },
    { x: 355, y: 175 },
    { x: 205, y: 270 },
    { x: 96, y: 472 },
  ];
  const p1Lower = [
    { x: 840, y: 472 },
    { x: 725, y: 730 },
    { x: 565, y: 730 },
    { x: 495, y: 585 },
    { x: 355, y: 770 },
    { x: 205, y: 675 },
    { x: 96, y: 472 },
  ];
  const p1Underground = [
    { x: 840, y: 472 },
    { x: 650, y: 472 },
    { x: 455, y: 472 },
    { x: 265, y: 472 },
    { x: 96, y: 472 },
  ];

  const p1Zones = [
    { x: 645, y: 360 },
    { x: 645, y: 585 },
    { x: 345, y: 472 },
  ];
  const fertileZones: FertileZone[] = [];
  p1Zones.forEach((z, idx) => {
    fertileZones.push({ id: `p1_astral_${idx}`, owner: 1, x: z.x, y: z.y, radius: 62 });
    fertileZones.push({ id: `p2_astral_${idx}`, owner: 2, x: WORLD_WIDTH - z.x, y: z.y, radius: 62 });
  });

  return {
    id: 'astral_sanctuary',
    name: 'Astral Citadel',
    subtitle: 'Starlight Bridges & Void Core',
    mechanicName: 'Starlight Nexus Tiles',
    mechanicDesc:
      'Double-helix Astral lanes with 3 Starlight Nexus zones per side boosting Plant Spd & Farm Dew by +20%.',
    themeAccent: '#E879F9',
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    treeMaxHp: 2500,
    p1TreePos: { x: 96, y: 472 },
    p2TreePos: { x: WORLD_WIDTH - 96, y: 472 },
    fertileZones,
    p1DefensePaths: {
      upper: p1Upper,
      lower: p1Lower,
      underground: p1Underground,
    },
    p2DefensePaths: {
      upper: mirror(p1Upper),
      lower: mirror(p1Lower),
      underground: mirror(p1Underground),
    },
  };
}

export const MAPS: Record<MapId, MapDef> = {
  sunlit_meadow: buildSunlitMeadow(),
  twilight_cavern: buildTwilightCavern(),
  magma_forge: buildMagmaForge(),
  frost_glacier: buildFrostGlacier(),
  astral_sanctuary: buildAstralSanctuary(),
};
