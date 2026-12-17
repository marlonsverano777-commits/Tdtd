import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzePlayerBoardTelemetry,
  applyAscensionBonus,
  applyStarScaling,
  ARMORED_HP_MULT,
  ARMORED_SPLASH_DMG_MULT,
  BOSS_INTERVAL_SEC,
  canHeroBeUnlocked,
  canPlaceMoreTowers,
  canPlaceUnitWithCaps,
  canPlantHitLayer,
  checkBugBypass,
  checkMotherTreeVictory,
  computeEffectiveBugLayer,
  computeLevelMultiplier,
  computeMatchNectarReward,
  computePermanentTraitBonuses,
  computePermanentTraitCost,
  computeSeasonRewardBreakdown,
  computeSellRefund,
  computeSplashHitDamage,
  computeSummonerPassiveDewBonus,
  computeSummonerTrackMultipliers,
  computeSummonerTrackUpgradeCost,
  computeTileBonus,
  computeTowerPlacementCost,
  computeTraitPotencyMult,
  computeUnitAscensionCost,
  computeUpgradeCost,
  decodeSummonerTraitIndex,
  DISRUPTOR_DURATION_SEC,
  encodeSummonerTraitIndex,
  formatCompactBuff,
  getBossCountdownSec,
  getDefenderRarityCap,
  getGamePhaseInfo,
  getMandatoryBossForWave,
  getMaxSummonerCap,
  getSummonerPassiveDewRate,
  getTraitBannerOdds,
  getUnitBannerOdds,
  isAuthorizedAdminEmail,
  isAuthorizedAdminProfile,
  isValidTurfPosition,
  MAX_DEFENDERS,
  performGachaPull,
  performTraitGachaPull,
  pickCommanderCounterTrait,
  pickNextAiAction,
  RARITY_DEFENDER_CAPS,
  selectSplashTargets,
  SUMMONER_PASSIVE_DEW_PER_TOWER,
  SUMMONER_TRAIT_COST,
  SUMMONER_TRAITS,
  SWIFT_SPEED_MULT,
} from './rules';
import {
  clampLobbyPosition,
  computeNpcCameraFocusPose,
  computeOnlinePlayerHubSpot,
  DUEL_PADS,
  findNearestLobbyNpc,
  findStandingDuelPad,
  getLobbyWorldColliders,
  LOBBY_HALF_D,
  LOBBY_HALF_W,
  LOBBY_NPC_MAP,
  LOBBY_NPCS,
} from './lobbyNpcs';
import {
  computeCameraRelativeMove,
  computeCenteredOrbitCamera,
  resolveCircleObstacles,
  stepMomentumVelocity,
} from './three/spatialPhysics';
import {
  buildVoiceCacheKey,
  estimateVoiceDurationMs,
  resolveStoryVoicePreset,
} from '../audio/voiceConfig';
import {
  describeUnitTargetLayers,
  getUnitRoleTag,
  getUnitTargetLayers,
  HERO_MAP,
  HEROES,
  TRAITS,
  UNIT_MAP,
  UNITS,
} from '../data/roster';
import { SEASON_1_INTRO_SCENES, SEASON_1_STAGES } from './campaign';
import { MAPS } from './maps';
import {
  didRotateToLandscape,
  isPortraitDimensions,
  shouldShowLandscapeWarning,
} from '../utils/displayMode';

test('Roster contains 45 units (including 2 extra Farms & 3 Support Totems), 3 Heroes, and 5 biome maps', () => {
  assert.equal(UNITS.length, 45);
  assert.equal(HEROES.length, 3);
  assert.equal(Object.keys(MAPS).length, 5);
  assert.equal(HERO_MAP.jm.unlockCostNectar, 0);
  assert.equal(HERO_MAP.raizel.unlockCostNectar, 8000);
  assert.equal(HERO_MAP.mikmik.unlockCostNectar, 8000);
  assert.equal(MAPS.sunlit_meadow.treeMaxHp, 2500);
  assert.equal(MAPS.twilight_cavern.treeMaxHp, 2500);
  assert.equal(MAPS.magma_forge.treeMaxHp, 2500);
  assert.equal(MAPS.frost_glacier.treeMaxHp, 2500);
  assert.equal(MAPS.astral_sanctuary.treeMaxHp, 2500);
  assert.ok((UNIT_MAP[21].bug?.hp || 0) >= 160);
  assert.ok((UNIT_MAP[40].bug?.hp || 0) >= 10000);
  assert.equal(UNIT_MAP[41].category, 'farm');
  assert.equal(UNIT_MAP[42].category, 'farm');
  assert.equal(UNIT_MAP[43].category, 'support');
  assert.equal(UNIT_MAP[44].category, 'support');
  assert.equal(UNIT_MAP[45].category, 'support');
  assert.equal(getUnitRoleTag(UNIT_MAP[1]).fullLabel, 'FARM · DEW');
  assert.equal(getUnitRoleTag(UNIT_MAP[3]).fullLabel, 'DEF · GND');
  assert.equal(getUnitRoleTag(UNIT_MAP[5]).fullLabel, 'DEF · GND+SKY');
  assert.equal(getUnitRoleTag(UNIT_MAP[7]).fullLabel, 'DEF · SKY');
  assert.equal(getUnitRoleTag(UNIT_MAP[22]).fullLabel, 'SUM · SKY');
  assert.equal(getUnitRoleTag(UNIT_MAP[43]).fullLabel, 'SUP · AURA');
});

test('Hero unlock validation checks ownership and Nectar cost', () => {
  assert.equal(canHeroBeUnlocked('raizel', ['jm'], 7999).ok, false);
  assert.equal(canHeroBeUnlocked('raizel', ['jm'], 8000).ok, true);
  assert.equal(canHeroBeUnlocked('mikmik', ['jm', 'mikmik'], 15000).ok, false);
});

test('Epic, Legendary, and Mythic Dewdrop costs scale steeply between 1,200 and 4,400 with scaled Farm income', () => {
  const epicUnits = UNITS.filter((u) => u.rarity === 'Epic');
  const legUnits = UNITS.filter((u) => u.rarity === 'Legendary');
  const mythUnits = UNITS.filter((u) => u.rarity === 'Mythic');
  for (const u of epicUnits) assert.ok(u.cost >= 1200 && u.cost <= 1800, `${u.name} cost ${u.cost}`);
  for (const u of legUnits) assert.ok(u.cost >= 2200 && u.cost <= 3000, `${u.name} cost ${u.cost}`);
  for (const u of mythUnits) assert.ok(u.cost >= 3800 && u.cost <= 4400, `${u.name} cost ${u.cost}`);

  assert.ok((UNIT_MAP[1].dewPerCycle || 0) >= 60);
  assert.ok((UNIT_MAP[2].dewPerCycle || 0) >= 340);
  assert.equal(getGamePhaseInfo(10).passiveDewPerSec, 14);
  assert.equal(getGamePhaseInfo(95).passiveDewPerSec, 34);
  assert.equal(getGamePhaseInfo(185).passiveDewPerSec, 68);
  assert.equal(getGamePhaseInfo(305).passiveDewPerSec, 110);
});

test('Mandatory 2-minute symmetrical bosses count down and scale per wave', () => {
  assert.equal(BOSS_INTERVAL_SEC, 120);
  assert.equal(getBossCountdownSec(0), 120);
  assert.equal(getBossCountdownSec(75), 45);
  const w1 = getMandatoryBossForWave(1);
  const w2 = getMandatoryBossForWave(2);
  const w4 = getMandatoryBossForWave(4);
  assert.equal(w1.bug.isBoss, true);
  assert.equal(w2.bug.layer, 'airborne');
  assert.ok(w4.bug.hp > w1.bug.hp);
});

test('Strict 3-layer targeting, hybrid cicada eruption, Support cap 3, and Sandbox unlimited mode work cleanly', () => {
  assert.equal(canPlantHitLayer(UNIT_MAP[3].hitsLayers, 'ground'), true);
  assert.equal(canPlantHitLayer(UNIT_MAP[3].hitsLayers, 'airborne'), false);
  assert.equal(canPlantHitLayer(UNIT_MAP[19].hitsLayers, 'underground'), true);
  const bug36 = UNIT_MAP[36].bug!;
  assert.equal(computeEffectiveBugLayer(bug36.layer, bug36.hybridToLayer, 0.2), 'underground');
  assert.equal(computeEffectiveBugLayer(bug36.layer, bug36.hybridToLayer, 0.5), 'airborne');
  assert.equal(getMaxSummonerCap(0), 5);
  assert.equal(getMaxSummonerCap(300), 10);
  assert.equal(
    canPlaceMoreTowers({ total: 2, farm: 2, summoner: 0, plant: 0, support: 0 }, 'farm', 0).allowed,
    false
  );
  assert.equal(
    canPlaceMoreTowers({ total: 3, farm: 0, summoner: 0, plant: 0, support: 3 }, 'support', 0).allowed,
    false
  );
  assert.equal(
    canPlaceMoreTowers({ total: 50, farm: 10, summoner: 15, plant: 20, support: 5 }, 'farm', 0, true).allowed,
    true
  );
  assert.equal(computeTowerPlacementCost(100, 0), 100);
  assert.equal(computeTowerPlacementCost(100, 2), 100);
  assert.equal(computeTowerPlacementCost(100, 10), 100);
});

test('Turf validation, upgrades, tile bonuses, gacha pity, and victory rules pass', () => {
  assert.equal(isValidTurfPosition('sunlit_meadow', 1, 645, 460, []).isFertile, true);
  assert.equal(isValidTurfPosition('magma_forge', 1, 475, 365, []).isFertile, true);
  assert.equal(isValidTurfPosition('frost_glacier', 1, 500, 325, []).isFertile, true);
  assert.equal(isValidTurfPosition('astral_sanctuary', 1, 645, 360, []).isFertile, true);
  assert.equal(computeTileBonus('magma_forge', true, 'plant').attackSpeedMult, 1.18);
  assert.equal(computeUpgradeCost(100, 5), null);
  assert.equal(computeSellRefund(200), 150);
  assert.ok(computeLevelMultiplier(3).powerMult > 1.5);
  assert.ok(Math.abs(applyStarScaling(100, 5) - 140) < 0.001);
  assert.deepEqual(checkBugBypass(1, 2), { canCollide: false, damage: 0 });
  assert.equal(checkMotherTreeVictory(1000, 0), 1);
  assert.equal(computeMatchNectarReward(true, 'ai', 'normal'), 450);
  assert.equal(computeMatchNectarReward(true, 'sandbox', 'normal'), 0);
  const res = performGachaPull(10, {}, () => 0.05);
  assert.equal(res.results.length, 10);
  assert.notEqual(res.results[9].unit.rarity, 'Common');
  assert.equal(TRAITS.length, 15);
  const tres = performTraitGachaPull(10, {}, () => 0.05);
  assert.notEqual(tres.results[9].trait.rarity, 'Common');
  assert.ok(Math.abs(computeTraitPotencyMult(5) - 1.4) < 0.001);
});

test('Admin panel email checks and online PvP match rewards work properly', () => {
  assert.equal(isAuthorizedAdminEmail('sullenshades@gmail.com'), true);
  assert.equal(isAuthorizedAdminEmail('MarlonSverano777@gmail.com'), true);
  assert.equal(isAuthorizedAdminEmail('randomplayer@gmail.com'), false);
  assert.equal(isAuthorizedAdminProfile({ email: 'sullenshades@gmail.com', isGuest: true }), false);
  assert.equal(isAuthorizedAdminProfile({ email: 'sullenshades@gmail.com', isGuest: false }), true);
  assert.equal(isAuthorizedAdminProfile({ email: 'marlonsverano777@gmail.com', isGuest: false }), true);
  assert.ok(computeMatchNectarReward(true, 'online_pvp', 'normal') >= 1400);
});

test('Playable Lobby Center Battle Trio, Duel Pads, movement bounds, and camera poses behave cleanly', () => {
  assert.equal(LOBBY_NPCS.length, 6);
  assert.ok(LOBBY_NPC_MAP.ai_campaign);
  assert.ok(LOBBY_NPC_MAP.multiplayer_hub);
  assert.ok(LOBBY_NPC_MAP.sandbox_guide);
  assert.equal(DUEL_PADS.length, 2);
  assert.equal(findNearestLobbyNpc(0, 8.4), null);
  const nearGacha = findNearestLobbyNpc(LOBBY_NPC_MAP.gacha.x - 0.5, LOBBY_NPC_MAP.gacha.z + 0.5);
  assert.equal(nearGacha?.id, 'gacha');
  assert.equal(findStandingDuelPad(DUEL_PADS[0].x, DUEL_PADS[0].z)?.id, 'pad_1');
  assert.equal(findStandingDuelPad(DUEL_PADS[1].x, DUEL_PADS[1].z)?.id, 'pad_2');
  const clamped = clampLobbyPosition(99, -99);
  assert.equal(clamped.x, LOBBY_HALF_W);
  assert.equal(clamped.z, -LOBBY_HALF_D);
  assert.ok(LOBBY_HALF_W >= 20 && LOBBY_HALF_D >= 15);
  const pose = computeNpcCameraFocusPose(LOBBY_NPC_MAP.deck, false);
  assert.ok(Math.hypot(pose.camPos.x - LOBBY_NPC_MAP.deck.x, pose.camPos.z - LOBBY_NPC_MAP.deck.z) > 2.5);
  const spotA = computeOnlinePlayerHubSpot('warden-alpha-uid', 0);
  const spotB = computeOnlinePlayerHubSpot('warden-beta-uid', 1);
  assert.ok(Math.abs(spotA.x) <= LOBBY_HALF_W && Math.abs(spotA.z) <= LOBBY_HALF_D);
  assert.notEqual(spotA.x, spotB.x);
});

test('Landscape warning and auto-fullscreen rotation helpers behave accurately', () => {
  assert.equal(isPortraitDimensions(390, 844), true);
  assert.equal(isPortraitDimensions(844, 390), false);
  assert.equal(shouldShowLandscapeWarning(390, 844, false), true);
  assert.equal(shouldShowLandscapeWarning(390, 844, true), false);
  assert.equal(shouldShowLandscapeWarning(844, 390, false), false);
  assert.equal(shouldShowLandscapeWarning(1440, 900, false), false);
  assert.equal(didRotateToLandscape(390, 844, 844, 390), true);
  assert.equal(didRotateToLandscape(844, 390, 390, 844), false);
  assert.equal(didRotateToLandscape(1440, 900, 1280, 720), false);
});

test('v13 Expanded Hub Plaza dimensions and interactive NPC dialogueSteps are valid', () => {
  assert.ok(LOBBY_HALF_W >= 20 && LOBBY_HALF_D >= 15);
  for (const npc of LOBBY_NPCS) {
    assert.ok(npc.dialogueSteps.length >= 2, `${npc.id} should have multi-beat cutscene steps`);
    for (const step of npc.dialogueSteps) {
      assert.ok(step.line.length > 10);
      assert.ok(step.choices.length >= 2);
    }
  }
  const step0Pose = computeNpcCameraFocusPose(LOBBY_NPC_MAP.gacha, false, 0);
  const step1Pose = computeNpcCameraFocusPose(LOBBY_NPC_MAP.gacha, false, 1);
  assert.notEqual(step0Pose.camPos.x, step1Pose.camPos.x);
});

test('v16 Banner odds list all 45 Units & 15 Traits summing to 100%', () => {
  const unitOdds = getUnitBannerOdds();
  assert.equal(unitOdds.length, 45);
  const unitSum = unitOdds.reduce((acc, item) => acc + item.unitChancePct, 0);
  assert.ok(Math.abs(unitSum - 100) < 0.35, `Unit odds sum ${unitSum} expected ~100%`);

  const traitOdds = getTraitBannerOdds();
  assert.equal(traitOdds.length, 15);
  const traitSum = traitOdds.reduce((acc, item) => acc + item.traitChancePct, 0);
  assert.ok(Math.abs(traitSum - 100) < 0.25, `Trait odds sum ${traitSum} expected ~100%`);
});

test('v16 AI placement planner deploys Farm, Defender, Summoner & Support Totem immediately', () => {
  const nightmareDeck = [1, 5, 22, 43, 18, 39];
  const step1 = pickNextAiAction({
    deck: nightmareDeck,
    dew: 240,
    matchTime: 1,
    cooldowns: {},
    counts: { total: 0, farm: 0, plant: 0, summoner: 0, support: 0 },
    towers: [],
  });
  assert.deepEqual(step1, { kind: 'place', unitId: 1 });

  const step2 = pickNextAiAction({
    deck: nightmareDeck,
    dew: 140,
    matchTime: 3,
    cooldowns: { 1: 4 },
    counts: { total: 1, farm: 1, plant: 0, summoner: 0, support: 0 },
    towers: [{ id: 't1', unitId: 1, towerLevel: 1, category: 'farm' }],
  });
  assert.deepEqual(step2, { kind: 'place', unitId: 5 });

  const step3 = pickNextAiAction({
    deck: nightmareDeck,
    dew: 120,
    matchTime: 6,
    cooldowns: { 1: 1, 5: 3 },
    counts: { total: 2, farm: 1, plant: 1, summoner: 0, support: 0 },
    towers: [
      { id: 't1', unitId: 1, towerLevel: 1, category: 'farm' },
      { id: 't2', unitId: 5, towerLevel: 1, category: 'plant' },
    ],
  });
  assert.deepEqual(step3, { kind: 'place', unitId: 22 });

  const step4 = pickNextAiAction({
    deck: nightmareDeck,
    dew: 750,
    matchTime: 10,
    cooldowns: { 1: 1, 5: 1, 22: 2 },
    counts: { total: 3, farm: 1, plant: 1, summoner: 1, support: 0 },
    towers: [
      { id: 't1', unitId: 1, towerLevel: 1, category: 'farm' },
      { id: 't2', unitId: 5, towerLevel: 1, category: 'plant' },
      { id: 't3', unitId: 22, towerLevel: 1, hpLevel: 1, speedLevel: 1, category: 'summoner' },
    ],
  });
  assert.deepEqual(step4, { kind: 'place', unitId: 43 });
});

test('v14 formatCompactBuff compresses trait and pet stats cleanly for compact cards', () => {
  assert.equal(formatCompactBuff('+22% Dew · +16% Plant Spd · +650 HP'), '+22% Dew | +16% Spd | +650 HP');
  assert.equal(formatCompactBuff('+12% Passive & Farm Dewdrop Income'), '+12% Dew Inc');
  assert.equal(formatCompactBuff('Heals Mother Tree +20 HP every 10s'), 'Heals Tree +20 HP /10s');
});

test('v15 getUnitTargetLayers identifies ground, sky, underground, hybrid, support aura, and dew badges', () => {
  assert.deepEqual(getUnitTargetLayers(UNIT_MAP[1]), ['dew']);
  assert.deepEqual(getUnitTargetLayers(UNIT_MAP[3]), ['ground']);
  assert.deepEqual(getUnitTargetLayers(UNIT_MAP[5]), ['ground', 'airborne']);
  assert.deepEqual(getUnitTargetLayers(UNIT_MAP[7]), ['airborne']);
  assert.deepEqual(getUnitTargetLayers(UNIT_MAP[19]), ['ground', 'airborne', 'underground']);
  assert.deepEqual(getUnitTargetLayers(UNIT_MAP[22]), ['airborne']);
  assert.deepEqual(getUnitTargetLayers(UNIT_MAP[36]), ['underground', 'airborne']);
  assert.deepEqual(getUnitTargetLayers(UNIT_MAP[43]), ['support']);
  assert.equal(describeUnitTargetLayers(UNIT_MAP[5]), 'Hits: Ground + Sky');
  assert.equal(describeUnitTargetLayers(UNIT_MAP[22]), 'Spawns: Sky');
  assert.equal(describeUnitTargetLayers(UNIT_MAP[43]), 'Aura Support');
});

test('v18 Season 1 Campaign has 6 Commander levels, Intro 3-scene script, First Clear + Crown Relic, Adaptive Counter AI & Ascensions', () => {
  assert.equal(SEASON_1_INTRO_SCENES.length, 3);
  assert.ok(SEASON_1_INTRO_SCENES[0].narration.includes('Golden Nectar'));
  assert.ok(SEASON_1_INTRO_SCENES[1].narration.includes('Blighted Conservatory'));
  assert.ok(SEASON_1_INTRO_SCENES[2].narration.includes('Sprout Knight'));

  assert.equal(SEASON_1_STAGES.length, 6);
  const expectedRewards = [150, 300, 500, 750, 1100, 1800];
  const expectedFirst = [75, 150, 250, 350, 500, 1000];
  for (let i = 0; i < SEASON_1_STAGES.length; i++) {
    const st = SEASON_1_STAGES[i];
    assert.equal(st.stageNumber, i + 1);
    assert.equal(st.deck.length, 6);
    assert.equal(st.nectarReward, expectedRewards[i]);
    assert.equal(st.firstClearBonus, expectedFirst[i]);
    assert.ok(st.storyCutscene.length >= 3);
    assert.equal(computeMatchNectarReward(true, 'ai', st.difficulty, st.stageNumber, true), st.nectarReward);
    assert.equal(
      computeMatchNectarReward(true, 'ai', st.difficulty, st.stageNumber, false),
      st.nectarReward + st.firstClearBonus
    );
  }

  const stage6First = computeSeasonRewardBreakdown(6, true, false);
  assert.equal(stage6First.totalNectar, 2800);
  assert.equal(stage6First.unlockedCrownRelic, true);

  assert.equal(computeSummonerTrackUpgradeCost(100, 5), null);
  assert.ok((computeSummonerTrackUpgradeCost(100, 1) || 0) > 0);
  const hpOnly = computeSummonerTrackMultipliers(4, 1);
  assert.ok(hpOnly.hpMult > 2.0);
  assert.equal(hpOnly.spawnRateMult, 1);
  assert.equal(hpOnly.bugSpeedMult, 1);
  const spdOnly = computeSummonerTrackMultipliers(1, 5);
  assert.equal(spdOnly.hpMult, 1);
  assert.ok(spdOnly.spawnRateMult > 1.6);
  assert.ok(spdOnly.bugSpeedMult > 1.5);

  // Adaptive Commander AI telemetry & trait counter
  const splashBoard = analyzePlayerBoardTelemetry([
    { unitId: 6, x: 300, y: 300 },
    { unitId: 19, x: 400, y: 300 },
    { unitId: 20, x: 440, y: 320 },
  ]);
  assert.ok(splashBoard.splashDefenderCount >= 3);
  assert.ok(splashBoard.highRarityClusterCount >= 2);
  assert.equal(pickCommanderCounterTrait(2, splashBoard, 0), 'armored');
  assert.equal(pickCommanderCounterTrait(3, splashBoard, 0), 'disruptor');
  assert.equal(pickCommanderCounterTrait(4, splashBoard, 0), 'swift');

  const buyTraitAction = pickNextAiAction({
    deck: SEASON_1_STAGES[1].deck,
    dew: 5200,
    matchTime: 80,
    cooldowns: {},
    counts: { total: 3, farm: 1, plant: 1, summoner: 1, support: 0 },
    towers: [
      { id: 'f1', unitId: 41, towerLevel: 1, category: 'farm' },
      { id: 'p1', unitId: 7, towerLevel: 1, category: 'plant' },
      { id: 's1', unitId: 26, towerLevel: 1, hpLevel: 1, speedLevel: 1, summonerTrait: null, category: 'summoner' },
    ],
    seasonStageNumber: 2,
    playerTelemetry: splashBoard,
  });
  assert.deepEqual(buyTraitAction, { kind: 'buy_trait', towerId: 's1', traitId: 'armored' });

  // Unit Ascensions & Permanent Traits & Duel Pad colors
  assert.ok((computeUnitAscensionCost('Mythic', 0) || 0) > (computeUnitAscensionCost('Common', 0) || 0));
  assert.equal(computeUnitAscensionCost('Rare', 5), null);
  assert.ok(Math.abs(applyAscensionBonus(100, 3) - 124) < 0.001);
  assert.ok((computePermanentTraitCost('dew_harvest', 0) || 0) > 0);
  assert.equal(computePermanentTraitCost('dew_harvest', 5), null);
  const perm = computePermanentTraitBonuses({ dew_harvest: 2, bastion_bark: 1, swarm_haste: 3 }, true);
  assert.ok(Math.abs(perm.dewIncomeBonus - 0.27) < 0.001);
  assert.ok(Math.abs(perm.plantDamageBonus - 0.15) < 0.001);
  assert.equal(DUEL_PADS[0].color, '#EF4444');
  assert.equal(DUEL_PADS[1].color, '#3B82F6');
});

test('v17 Splash damage caps at 3-5 bugs, uses 100%/40% falloff, and ignores layer restrictions', () => {
  const candidates = [
    { id: 1, x: 100, y: 100 },
    { id: 2, x: 112, y: 100 },
    { id: 3, x: 120, y: 104 },
    { id: 4, x: 130, y: 106 },
    { id: 5, x: 136, y: 108 },
    { id: 6, x: 142, y: 110 },
    { id: 7, x: 260, y: 100 },
  ];
  const four = selectSplashTargets(candidates, 100, 100, 80, 3, 4);
  assert.equal(four.length, 4);
  assert.equal(four[0].bug.id, 3);
  assert.equal(four[0].isPrimary, true);
  assert.equal(four.slice(1).every((e) => !e.isPrimary), true);

  const clampedHigh = selectSplashTargets(candidates, 100, 100, 80, 1, 9);
  assert.equal(clampedHigh.length, 5);

  const clampedLow = selectSplashTargets(candidates, 100, 100, 80, 1, 1);
  assert.equal(clampedLow.length, 3);

  assert.equal(computeSplashHitDamage(100, true, null), 100);
  assert.equal(computeSplashHitDamage(100, false, null), 40);
  assert.equal(
    computeSplashHitDamage(100, true, 'armored'),
    Math.round(100 * ARMORED_SPLASH_DMG_MULT)
  );
  assert.equal(
    computeSplashHitDamage(100, false, 'armored'),
    Math.round(40 * ARMORED_SPLASH_DMG_MULT)
  );
});

test('v17 Rarity-based defender placement caps, zero duplicate tax, and 1680x945 maps', () => {
  assert.deepEqual(RARITY_DEFENDER_CAPS, {
    Common: 15,
    Rare: 12,
    Epic: 8,
    Legendary: 4,
    Mythic: 2,
  });
  assert.equal(MAX_DEFENDERS, 15);

  // Two different Mythics can each have 2 placed (total 4 out of 15)
  const mythicA = UNITS.filter((u) => u.category === 'plant' && u.rarity === 'Mythic')[0];
  const mythicB = UNITS.filter((u) => u.category === 'plant' && u.rarity === 'Mythic')[1];
  assert.ok(mythicA && mythicB);

  const countsAfterTwoA = { total: 2, farm: 0, summoner: 0, plant: 2, support: 0 };
  assert.equal(
    canPlaceUnitWithCaps(countsAfterTwoA, mythicA, 2, 60, false).allowed,
    false
  );
  assert.equal(
    canPlaceUnitWithCaps(countsAfterTwoA, mythicB, 1, 60, false).allowed,
    true
  );

  // Common capped at global 15 defenders
  const commonPlant = UNITS.find((u) => u.category === 'plant' && u.rarity === 'Common')!;
  assert.equal(getDefenderRarityCap(commonPlant.rarity), 15);
  assert.equal(
    canPlaceUnitWithCaps(
      { total: 15, farm: 0, summoner: 0, plant: 15, support: 0 },
      commonPlant,
      10,
      60,
      false
    ).allowed,
    false
  );
  // Sandbox ignores caps
  assert.equal(
    canPlaceUnitWithCaps(
      { total: 30, farm: 0, summoner: 0, plant: 30, support: 0 },
      mythicA,
      5,
      60,
      true
    ).allowed,
    true
  );

  for (const map of Object.values(MAPS)) {
    assert.equal(map.worldWidth, 1680);
    assert.equal(map.worldHeight, 945);
  }
});

test('v17 Summoner passive Dew scaling by rarity (4/6/8/10/12), 5,000-cost traits, and encoding helpers', () => {
  assert.equal(SUMMONER_TRAIT_COST, 5000);
  assert.equal(getSummonerPassiveDewRate('Common'), 4);
  assert.equal(getSummonerPassiveDewRate('Rare'), 6);
  assert.equal(getSummonerPassiveDewRate('Epic'), 8);
  assert.equal(getSummonerPassiveDewRate('Legendary'), 10);
  assert.equal(getSummonerPassiveDewRate('Mythic'), 12);
  assert.equal(computeSummonerPassiveDewBonus(0), 0);
  assert.equal(computeSummonerPassiveDewBonus(3), 3 * SUMMONER_PASSIVE_DEW_PER_TOWER);
  assert.equal(
    computeSummonerPassiveDewBonus(['Common', 'Rare', 'Epic', 'Legendary', 'Mythic']),
    4 + 6 + 8 + 10 + 12
  );
  assert.equal(
    computeSummonerPassiveDewBonus([{ unitId: 21 }, { unitId: 26 }, { unitId: 39 }]),
    4 + 6 + 12
  );
  assert.equal(ARMORED_HP_MULT, 1.4);
  assert.equal(SWIFT_SPEED_MULT, 1.45);
  assert.equal(DISRUPTOR_DURATION_SEC, 2.0);
  assert.ok(SUMMONER_TRAITS.armored && SUMMONER_TRAITS.disruptor && SUMMONER_TRAITS.swift);
  for (const id of ['armored', 'disruptor', 'swift'] as const) {
    assert.equal(decodeSummonerTraitIndex(encodeSummonerTraitIndex(id)), id);
  }
});

test('Spatial physics: camera-relative steering, momentum acceleration/braking, and hero-centered orbit camera', () => {
  // 1. Camera-relative steering at yaw = 0 (looking -Z)
  const w0 = computeCameraRelativeMove(0, -1, 0);
  assert.equal(w0.active, true);
  assert.ok(Math.abs(w0.dirX) < 1e-6 && Math.abs(w0.dirZ - -1) < 1e-6);

  const d0 = computeCameraRelativeMove(1, 0, 0);
  assert.ok(Math.abs(d0.dirX - 1) < 1e-6 && Math.abs(d0.dirZ) < 1e-6);

  // 2. Camera rotated +90 deg (yaw = +pi/2, camera at +X looking -X)
  const w90 = computeCameraRelativeMove(0, -1, Math.PI / 2);
  assert.ok(Math.abs(w90.dirX - -1) < 1e-6 && Math.abs(w90.dirZ) < 1e-6);
  const d90 = computeCameraRelativeMove(1, 0, Math.PI / 2);
  assert.ok(Math.abs(d90.dirX) < 1e-6 && Math.abs(d90.dirZ - -1) < 1e-6);

  // 3. Camera rotated -90 deg (yaw = -pi/2, camera at -X looking +X)
  const wNeg90 = computeCameraRelativeMove(0, -1, -Math.PI / 2);
  assert.ok(Math.abs(wNeg90.dirX - 1) < 1e-6 && Math.abs(wNeg90.dirZ) < 1e-6);

  // 4. Camera rotated 180 deg (yaw = pi, looking +Z)
  const w180 = computeCameraRelativeMove(0, -1, Math.PI);
  assert.ok(Math.abs(w180.dirX) < 1e-6 && Math.abs(w180.dirZ - 1) < 1e-6);

  // 5. Momentum ramps up smoothly and decays cleanly to 0 when input stops
  let vx = 0;
  let vz = 0;
  const maxSpd = 14.5;
  const step1 = stepMomentumVelocity(vx, vz, 0, -1, 0, 36, 26, maxSpd, 0.016);
  assert.ok(step1.speed > 0 && step1.speed < maxSpd, 'First frame ramps smoothly below maxSpeed');
  vx = step1.vx;
  vz = step1.vz;
  for (let i = 0; i < 12; i++) {
    const nxt = stepMomentumVelocity(vx, vz, 0, -1, 0, 36, 26, maxSpd, 0.016);
    vx = nxt.vx;
    vz = nxt.vz;
  }
  assert.ok(Math.hypot(vx, vz) > maxSpd * 0.92, 'Reaches near maxSpeed after sustained hold');

  for (let i = 0; i < 20; i++) {
    const brk = stepMomentumVelocity(vx, vz, 0, 0, 0, 36, 26, maxSpd, 0.016);
    vx = brk.vx;
    vz = brk.vz;
  }
  assert.equal(Math.hypot(vx, vz), 0, 'Decays cleanly to zero after release');

  // 6. Centered orbit camera always looks dead-center on heroTarget & respects minCamY
  for (const yaw of [0, 0.8, -1.7, Math.PI]) {
    const pose = computeCenteredOrbitCamera(-24.5, 1.55, 8.2, yaw, 0.48, 13.5, 0.9);
    assert.equal(pose.lookX, -24.5);
    assert.equal(pose.lookY, 1.55);
    assert.equal(pose.lookZ, 8.2);
    assert.ok(pose.camY >= 0.9);
  }
});

test('Sanctuary Hub Plaza colliders block solid landmarks & koi canals while bridges, NPCs & Duel Pads remain unobstructed', () => {
  const colliders = getLobbyWorldColliders();
  const bounds = { minX: -LOBBY_HALF_W, maxX: LOBBY_HALF_W, minZ: -LOBBY_HALF_D, maxZ: LOBBY_HALF_D };
  const heroR = 0.72;

  // Solid Golden Fountain center (31.5, 2.0) blocks entry
  const fountainPush = resolveCircleObstacles(31.5, 2.0, heroR, colliders, bounds);
  assert.equal(fountainPush.hit, true);
  assert.ok(Math.hypot(fountainPush.x - 31.5, fountainPush.z - 2.0) >= 4.1 + heroR - 0.01);

  // Solid Watermill Forge (-31.5, 2.0) blocks entry
  const millPush = resolveCircleObstacles(-31.5, 2.0, heroR, colliders, bounds);
  assert.equal(millPush.hit, true);

  // Koi canals block walking into water (z = -8.0 at x = ±16.0)
  assert.equal(resolveCircleObstacles(-16.0, -8.0, heroR, colliders, bounds).hit, true);
  assert.equal(resolveCircleObstacles(16.0, 10.0, heroR, colliders, bounds).hit, true);

  // Both Wooden Arched Bridges at z = 2.0 across x = -20..+20 are completely clear!
  for (let x = -20; x <= 20; x += 2) {
    const res = resolveCircleObstacles(x, 2.0, heroR, colliders, bounds);
    assert.equal(res.hit, false, `Bridge corridor at x=${x}, z=2.0 should be walkable`);
  }

  // Every NPC position and both Duel Pads sit clear of colliders
  for (const npc of LOBBY_NPCS) {
    const check = resolveCircleObstacles(npc.x, npc.z, heroR, colliders, bounds);
    assert.equal(check.hit, false, `NPC ${npc.id} (${npc.x}, ${npc.z}) must not overlap colliders`);
  }
  for (const pad of DUEL_PADS) {
    const check = resolveCircleObstacles(pad.x, pad.z, heroR, colliders, bounds);
    assert.equal(check.hit, false, `Duel Pad ${pad.id} must not overlap colliders`);
  }
});


test('Spatial physics: camera-relative steering, momentum acceleration/braking, and hero-centered orbit camera', () => {
  // 1. Camera-relative steering at yaw = 0 (looking -Z)
  const w0 = computeCameraRelativeMove(0, -1, 0);
  assert.equal(w0.active, true);
  assert.ok(Math.abs(w0.dirX) < 1e-6 && Math.abs(w0.dirZ - -1) < 1e-6);

  const d0 = computeCameraRelativeMove(1, 0, 0);
  assert.ok(Math.abs(d0.dirX - 1) < 1e-6 && Math.abs(d0.dirZ) < 1e-6);

  // 2. Camera rotated +90 deg (yaw = +pi/2, camera at +X looking -X)
  const w90 = computeCameraRelativeMove(0, -1, Math.PI / 2);
  assert.ok(Math.abs(w90.dirX - -1) < 1e-6 && Math.abs(w90.dirZ) < 1e-6);
  const d90 = computeCameraRelativeMove(1, 0, Math.PI / 2);
  assert.ok(Math.abs(d90.dirX) < 1e-6 && Math.abs(d90.dirZ - -1) < 1e-6);

  // 3. Camera rotated -90 deg (yaw = -pi/2, camera at -X looking +X)
  const wNeg90 = computeCameraRelativeMove(0, -1, -Math.PI / 2);
  assert.ok(Math.abs(wNeg90.dirX - 1) < 1e-6 && Math.abs(wNeg90.dirZ) < 1e-6);

  // 4. Camera rotated 180 deg (yaw = pi, looking +Z)
  const w180 = computeCameraRelativeMove(0, -1, Math.PI);
  assert.ok(Math.abs(w180.dirX) < 1e-6 && Math.abs(w180.dirZ - 1) < 1e-6);

  // 5. Momentum ramps up smoothly and decays cleanly to 0 when input stops
  let vx = 0;
  let vz = 0;
  const maxSpd = 14.5;
  const step1 = stepMomentumVelocity(vx, vz, 0, -1, 0, 36, 26, maxSpd, 0.016);
  assert.ok(step1.speed > 0 && step1.speed < maxSpd, 'First frame ramps smoothly below maxSpeed');
  vx = step1.vx;
  vz = step1.vz;
  for (let i = 0; i < 12; i++) {
    const nxt = stepMomentumVelocity(vx, vz, 0, -1, 0, 36, 26, maxSpd, 0.016);
    vx = nxt.vx;
    vz = nxt.vz;
  }
  assert.ok(Math.hypot(vx, vz) > maxSpd * 0.92, 'Reaches near maxSpeed after sustained hold');

  for (let i = 0; i < 20; i++) {
    const brk = stepMomentumVelocity(vx, vz, 0, 0, 0, 36, 26, maxSpd, 0.016);
    vx = brk.vx;
    vz = brk.vz;
  }
  assert.equal(Math.hypot(vx, vz), 0, 'Decays cleanly to zero after release');

  // 6. Centered orbit camera always looks dead-center on heroTarget & respects minCamY
  for (const yaw of [0, 0.8, -1.7, Math.PI]) {
    const pose = computeCenteredOrbitCamera(-24.5, 1.55, 8.2, yaw, 0.48, 13.5, 0.9);
    assert.equal(pose.lookX, -24.5);
    assert.equal(pose.lookY, 1.55);
    assert.equal(pose.lookZ, 8.2);
    assert.ok(pose.camY >= 0.9);
  }
});

test('Sanctuary Hub Plaza colliders block solid landmarks & koi canals while bridges, NPCs & Duel Pads remain unobstructed', () => {
  const colliders = getLobbyWorldColliders();
  const bounds = { minX: -LOBBY_HALF_W, maxX: LOBBY_HALF_W, minZ: -LOBBY_HALF_D, maxZ: LOBBY_HALF_D };
  const heroR = 0.72;

  // Solid Golden Fountain center (31.5, 2.0) blocks entry
  const fountainPush = resolveCircleObstacles(31.5, 2.0, heroR, colliders, bounds);
  assert.equal(fountainPush.hit, true);
  assert.ok(Math.hypot(fountainPush.x - 31.5, fountainPush.z - 2.0) >= 4.1 + heroR - 0.01);

  // Solid Watermill Forge (-31.5, 2.0) blocks entry
  const millPush = resolveCircleObstacles(-31.5, 2.0, heroR, colliders, bounds);
  assert.equal(millPush.hit, true);

  // Koi canals block walking into water (z = -8.0 at x = ±16.0)
  assert.equal(resolveCircleObstacles(-16.0, -8.0, heroR, colliders, bounds).hit, true);
  assert.equal(resolveCircleObstacles(16.0, 10.0, heroR, colliders, bounds).hit, true);

  // Both Wooden Arched Bridges at z = 2.0 across x = -20..+20 are completely clear!
  for (let x = -20; x <= 20; x += 2) {
    const res = resolveCircleObstacles(x, 2.0, heroR, colliders, bounds);
    assert.equal(res.hit, false, `Bridge corridor at x=${x}, z=2.0 should be walkable`);
  }

  // Every NPC position and both Duel Pads sit clear of colliders
  for (const npc of LOBBY_NPCS) {
    const check = resolveCircleObstacles(npc.x, npc.z, heroR, colliders, bounds);
    assert.equal(check.hit, false, `NPC ${npc.id} (${npc.x}, ${npc.z}) must not overlap colliders`);
  }
  for (const pad of DUEL_PADS) {
    const check = resolveCircleObstacles(pad.x, pad.z, heroR, colliders, bounds);
    assert.equal(check.hit, false, `Duel Pad ${pad.id} must not overlap colliders`);
  }
});

test('Story voice presets map unique voices per speaker and estimate readable subtitle durations', () => {
  const narr = resolveStoryVoicePreset('Narrator', 'The Great Sunlit Fountain');
  assert.equal(narr.voice, 'Charon');
  assert.ok(narr.style.includes('The Great Sunlit Fountain'));

  const hero = resolveStoryVoicePreset('Sprout Knight', 'Heroic');
  const boss = resolveStoryVoicePreset('Malakor, the Blight Sovereign', 'Imperial');
  const scout = resolveStoryVoicePreset('Pip, the Hedge Scout');
  const weaver = resolveStoryVoicePreset('Lyra, the Spore Weaver');
  assert.equal(hero.voice, 'Puck');
  assert.equal(boss.voice, 'Fenrir');
  assert.equal(scout.voice, 'Puck');
  assert.equal(weaver.voice, 'Zephyr');

  const k1 = buildVoiceCacheKey('Hello Garden', narr.voice, narr.style);
  const k2 = buildVoiceCacheKey('Hello Garden', boss.voice, boss.style);
  assert.notEqual(k1, k2);

  const shortDur = estimateVoiceDurationMs('Charge!');
  const longDur = estimateVoiceDurationMs(SEASON_1_INTRO_SCENES[1].narration);
  assert.ok(shortDur >= 4200);
  assert.ok(longDur > shortDur && longDur <= 13500);
});

