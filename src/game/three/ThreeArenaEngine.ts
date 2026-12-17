import * as THREE from 'three';
import { HERO_MAP, PET_MAP, TRAIT_MAP, UNIT_MAP } from '../../data/roster';
import {
  analyzePlayerBoardTelemetry,
  applyAscensionBonus,
  applyStarScaling,
  ARMORED_HP_MULT,
  BOSS_INTERVAL_SEC,
  canPlaceUnitWithCaps,
  canPlantHitLayer,
  checkMotherTreeVictory,
  computeEffectiveBugLayer,
  computeLevelMultiplier,
  computePermanentTraitBonuses,
  computeSellRefund,
  computeSplashHitDamage,
  computeSummonerTrackMultipliers,
  computeSummonerTrackUpgradeCost,
  computeTileBonus,
  computeTowerPlacementCost,
  computeTraitPotencyMult,
  computeUpgradeCost,
  decodeSummonerTraitIndex,
  DISRUPTOR_DURATION_SEC,
  DISRUPTOR_RADIUS,
  encodeSummonerTraitIndex,
  getBossCountdownSec,
  getGamePhaseInfo,
  getMandatoryBossForWave,
  getMaxSummonerCap,
  getMaxTowersForCategory,
  getNextSummonerIncreaseCountdownSec,
  getSummonerPassiveDewRate,
  isValidTurfPosition,
  pickNextAiAction,
  selectSplashTargets,
  SPLASH_DEFAULT_MAX_TARGETS,
  SPLASH_MAX_TARGETS,
  SUMMONER_TRAIT_COST,
  SUMMONER_TRAITS,
  SWIFT_SPEED_MULT,
} from '../rules';
import { MAPS } from '../maps';
import { soundEngine } from '../../audio/soundEngine';
import {
  AdminSettings,
  BugTemplate,
  CameraMode,
  CutsceneHudState,
  Difficulty,
  GameMode,
  GamePhaseId,
  HeroDef,
  HeroId,
  HudSnapshot,
  InspectedTowerSnapshot,
  MapDef,
  MapId,
  MatchActionEvent,
  MatchActionType,
  MovementLayer,
  PetDef,
  PlacedTowerSummary,
  SummonerTraitId,
  TargetPriority,
  TowerCounts,
  TraitDef,
  UnitCategory,
  UnitDef,
} from '../../types/game';
import {
  createEnvironmentTexture,
  createSharedThreeAssets,
  detectSoftwareWebGL,
  SharedThreeAssets,
} from './materials';
import {
  buildBugMesh,
  buildGiantSunflower,
  buildGoldenFountain,
  buildHeroMesh,
  buildMotherTreeMesh,
  buildPetMesh,
  buildTowerMesh,
  getToyMaterial,
  setSoftwareMaterialMode,
} from './models';
import {
  computeCenteredOrbitCamera,
  resolveCircleObstacles,
  stepMomentumVelocity,
  WorldCollider,
} from './spatialPhysics';

export interface MatchConfig {
  mapId: MapId;
  mode: GameMode;
  difficulty: Difficulty;
  p1Deck: number[];
  p1UnitStars: Record<string, number>;
  p1UnitAscensions?: Record<string, number>;
  p1PermanentTraitLevels?: Record<string, number>;
  p1CrownRelicUnlocked?: boolean;
  p1HeroId: HeroId;
  p1PetId: string;
  p1TraitId: string | null;
  p1TraitStar: number;
  skipIntro?: boolean;
  p1Name?: string;
  p2Name?: string;
  p2Deck?: number[];
  p2UnitStars?: Record<string, number>;
  p2HeroId?: HeroId;
  p2PetId?: string;
  p2TraitId?: string | null;
  p2TraitStar?: number;
  p2StartingDewBonus?: number;
  aiHpMult?: number;
  aiDewMult?: number;
  seasonStageNumber?: number;
  onLocalMatchAction?: (ev: {
    action: MatchActionType;
    unitId: number;
    clientTowerId: string;
    x: number;
    y: number;
    priority: TargetPriority;
  }) => void;
}

const WORLD_SCALE = 0.064; // 1680 -> 107.52 units, 945 -> 60.48 units
const WORLD_RANGE_SCALE = 1.18;

interface PlacedTower {
  id: string;
  owner: 1 | 2;
  unitId: number;
  starLevel: number;
  towerLevel: number;
  hpLevel: number;
  speedLevel: number;
  summonerTrait: SummonerTraitId | null;
  disruptedTimer: number;
  priority: TargetPriority;
  totalSpent: number;
  x: number;
  y: number;
  isFertile: boolean;
  fireTimer: number;
  cycleTimer: number;
  healTimer: number;
  squash: number;
  barrelRecoil: number;
  aimAngle: number;
  mesh: THREE.Group;
}

interface ActiveBug {
  id: number;
  owner: 1 | 2;
  targetOwner: 1 | 2;
  unit: UnitDef | null;
  name: string;
  isBoss: boolean;
  shape: BugTemplate['shape'];
  summonerTrait: SummonerTraitId | null;
  hp: number;
  maxHp: number;
  speed: number;
  treeDamage: number;
  bountyDew: number;
  baseLayer: MovementLayer;
  hybridToLayer?: MovementLayer;
  currentLayer: MovementLayer;
  path: { x: number; y: number }[];
  segIndex: number;
  segProgress: number;
  totalProgress: number;
  totalPathLen: number;
  x: number;
  y: number;
  weaveSeed: number;
  hitFlash: number;
  erupted: boolean;
  slowTimer: number;
  slowMult: number;
  trailTimer: number;
  mesh: THREE.Group;
}

interface ActiveProjectile {
  active: boolean;
  owner: 1 | 2;
  x: number;
  y: number;
  zHeight: number;
  vx: number;
  vy: number;
  vz: number;
  targetBugId: number | null;
  targetX: number;
  targetY: number;
  damage: number;
  splashRadius: number;
  slowAmount: number;
  hitsLayers: MovementLayer[];
  color: string;
  kind: 'direct' | 'lob' | 'flak' | 'acid' | 'spore';
  life: number;
  lobDuration: number;
  lobProgress: number;
  lobStartX: number;
  lobStartY: number;
  mesh: THREE.Mesh;
}

interface ActiveParticle {
  active: boolean;
  x3: number;
  y3: number;
  z3: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  mesh: THREE.Mesh;
}

interface ActiveShockwave {
  active: boolean;
  life: number;
  maxLife: number;
  maxRadius3: number;
  mesh: THREE.Mesh;
}

interface ActiveBeam {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

interface ActivePuddle {
  x: number;
  y: number;
  radius: number;
  damagePerSec: number;
  hitsLayers: MovementLayer[];
  owner: 1 | 2;
  life: number;
  tickTimer: number;
  mesh: THREE.Mesh;
}

interface FloatingOverlayText {
  x3: number;
  y3: number;
  z3: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  big?: boolean;
}

interface AmbientMote {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
}

const PRIORITIES: TargetPriority[] = ['FIRST', 'STRONG', 'CLOSE', 'AIR_SUB'];

export class ThreeArenaEngine {
  private container: HTMLElement;
  private overlayCanvas: HTMLCanvasElement;
  private overlayCtx: CanvasRenderingContext2D;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private assets: SharedThreeAssets;
  private envTex: THREE.Texture;
  private isSoftwareGl: boolean;

  private map: MapDef;
  private config: MatchConfig;
  private getAdminSettings: () => AdminSettings;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private onMatchEnd: (winner: 1 | 2, snapshot: HudSnapshot) => void;

  private p1Hero: HeroDef;
  private p1Pet: PetDef;
  private p1Trait: TraitDef | null;
  private p1TraitMult = 1;
  private p1UnitAscensions: Record<string, number> = {};
  private p1PermBonuses = {
    dewIncomeBonus: 0,
    plantDamageBonus: 0,
    treeMaxHpBonus: 0,
    bugSpeedBonus: 0,
    summonRateBonus: 0,
  };
  private p1CrownRelicUnlocked = false;
  private p1Kills = 0;

  private p2Hero: HeroDef;
  private p2Pet: PetDef;
  private p2Trait: TraitDef | null = null;
  private p2TraitMult = 1;
  private p2Kills = 0;
  private p2UnitStars: Record<string, number> = {};
  private isOnlinePvp = false;
  private isSandbox = false;
  private sandboxPlacementSide: 1 | 2 = 1;

  private p1Hp: number;
  private p1MaxHp: number;
  private p2Hp: number;
  private p2MaxHp: number;
  private p1Dew = 180;
  private p2Dew = 180;
  private matchTime = 0;
  private winner: 1 | 2 | null = null;

  private p1DamageDealt = 0;
  private p1BugsSummoned = 0;
  private p1DewEarned = 0;

  private cooldownsP1: Record<number, number> = {};
  private cooldownsP2: Record<number, number> = {};
  private p2Deck: number[] = [1, 3, 5, 8, 21, 22];

  private towers: PlacedTower[] = [];
  private bugs: ActiveBug[] = [];
  private projectiles: ActiveProjectile[] = [];
  private particles: ActiveParticle[] = [];
  private shockwaves: ActiveShockwave[] = [];
  private beams: ActiveBeam[] = [];
  private puddles: ActivePuddle[] = [];
  private floatingTexts: FloatingOverlayText[] = [];
  private ambientMotes: AmbientMote[] = [];
  private fertileRings: THREE.Mesh[] = [];
  private windmillHub: THREE.Group | null = null;
  private floatingMonoliths: THREE.Object3D[] = [];

  private nextBugId = 1;
  private nextTowerId = 1;
  private aiTimer = 0.65;
  private aiPatrolTimer = 0;
  private aiJumpY = 0;
  private aiJumpVy = 0;
  private aiHeroAbilityCd = 16;
  private petRegenTimer = 0;
  private p2PetRegenTimer = 0;
  private shakeTrauma = 0;
  private hitstopTimer = 0;
  private p1TreeFlash = 0;
  private p2TreeFlash = 0;
  private hudEmitAccum = 0;
  private lastPhase: GamePhaseId = 'sprout';

  // Mandatory Symmetrical Boss State (30s in Stage 6, 120s otherwise)
  private bossWaveCount = 0;
  private bossIntervalSec = BOSS_INTERVAL_SEC;
  private nextBossAtSec = BOSS_INTERVAL_SEC;
  private activeBossName: string | null = null;

  // Hero Avatar & Ability State
  private heroMesh!: THREE.Group;
  private heroPetMesh!: THREE.Group;
  private heroPos = new THREE.Vector3(-30.7, 0, 5.2);
  private heroVx = 0;
  private heroVz = 0;
  private heroVelY = 0;
  private heroGrounded = true;
  private heroYaw = Math.PI / 2; // Facing +X toward center portal!
  private heroWalkDist = 0;
  private arenaColliders: WorldCollider[] = [];
  private heroJumpSquash = 0;
  private heroAbilityCd = 0;
  private heroAbilityActiveLeft = 0;
  private timeStopDomeMesh!: THREE.Mesh;
  private abilityBannerTimer = 0;

  // Online PvP & AI Opponent Warden State
  private remoteHeroMesh: THREE.Group | null = null;
  private remotePetMesh: THREE.Group | null = null;
  private remoteHeroPos = new THREE.Vector3(18.2, 0, 3.4);
  private remoteHeroTargetPos = new THREE.Vector3(18.2, 0, 3.4);
  private remoteHeroYaw = -Math.PI / 2;
  private remoteHeroWalkDist = 0;
  private p2AbilityActiveLeft = 0;
  private remoteTimeStopDomeMesh: THREE.Mesh | null = null;
  private processedRemoteEventIds = new Set<string>();
  private remoteTowerIdMap = new Map<string, string>();

  // Input State (separated held vs edge-triggered)
  private keysHeld = new Set<string>();
  private moveVec = { x: 0, y: 0 }; // touch joystick (-1..1)

  // Cutscene State
  private cutsceneKind: CutsceneHudState['kind'] = null;
  private cutsceneTimer = 0;
  private cutsceneDuration = 0;
  private cutsceneTitle = '';
  private cutsceneSubtitle = '';
  private cutsceneAccent = '#10B981';

  private p1TreeMesh!: THREE.Group;
  private p2TreeMesh!: THREE.Group;
  private portalGroup!: THREE.Group;
  private previewGroup!: THREE.Group;
  private previewValidMesh!: THREE.Mesh;
  private previewRangeBorder!: THREE.Mesh;
  private previewRangeFill!: THREE.Mesh;
  private inspectRangeBorder!: THREE.Mesh;
  private inspectRangeFill!: THREE.Mesh;
  private selectedTowerId: string | null = null;
  private nearbyTowerId: string | null = null;

  private cameraMode: CameraMode = 'roblox_3p';
  private robloxYaw = -Math.PI / 2; // Behind hero looking toward +X!
  private robloxPitch = 0.52;
  private robloxDist = 14.5;
  private currentCamPos = new THREE.Vector3(-42.0, 10.5, 6.0);
  private currentLookAt = new THREE.Vector3(-30.7, 1.55, 5.2);
  private currentFov = 58;

  private raycaster = new THREE.Raycaster();
  private ndcVec = new THREE.Vector2();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private _hitPoint = new THREE.Vector3();
  private _projVec = new THREE.Vector3();
  private _camTargetPos = new THREE.Vector3();
  private _camTargetLook = new THREE.Vector3();

  private paused = false;
  private destroyed = false;
  private rafId = 0;
  private softTimerId: number | null = null;
  private lastTs = 0;

  constructor(
    container: HTMLElement,
    overlayCanvas: HTMLCanvasElement,
    config: MatchConfig,
    cameraMode: CameraMode,
    getAdminSettings: () => AdminSettings,
    onHudUpdate: (hud: HudSnapshot) => void,
    onMatchEnd: (winner: 1 | 2, snapshot: HudSnapshot) => void
  ) {
    this.container = container;
    this.overlayCanvas = overlayCanvas;
    this.overlayCtx = overlayCanvas.getContext('2d')!;
    this.config = config;
    this.cameraMode = cameraMode;
    this.getAdminSettings = getAdminSettings;
    this.onHudUpdate = onHudUpdate;
    this.onMatchEnd = onMatchEnd;

    this.map = MAPS[config.mapId];
    this.heroPos.set(this.to3DX(360), 0, this.to3DZ(560));
    this.remoteHeroPos.set(this.to3DX(this.map.worldWidth - 360), 0, this.to3DZ(560));
    this.remoteHeroTargetPos.copy(this.remoteHeroPos);
    this.isOnlinePvp = config.mode === 'online_pvp';
    this.isSandbox = config.mode === 'sandbox';
    this.p1Hero = HERO_MAP[config.p1HeroId] || HERO_MAP.jm;
    this.p1Pet = PET_MAP[config.p1PetId] || PET_MAP.dewdrop_slime;
    this.p1Trait = config.p1TraitId ? TRAIT_MAP[config.p1TraitId] || null : null;
    this.p1TraitMult = computeTraitPotencyMult(config.p1TraitStar || 1);
    this.p1UnitAscensions = config.p1UnitAscensions || {};
    this.p1CrownRelicUnlocked = Boolean(config.p1CrownRelicUnlocked);
    this.p1PermBonuses = computePermanentTraitBonuses(
      config.p1PermanentTraitLevels,
      this.p1CrownRelicUnlocked
    );
    this.bossIntervalSec = config.seasonStageNumber === 6 ? 30 : BOSS_INTERVAL_SEC;
    this.nextBossAtSec = this.bossIntervalSec;

    this.p2Hero = HERO_MAP[config.p2HeroId || 'jm'] || HERO_MAP.jm;
    this.p2Pet = PET_MAP[config.p2PetId || 'dewdrop_slime'] || PET_MAP.dewdrop_slime;
    this.p2Trait =
      (this.isOnlinePvp || config.mode === 'ai') && config.p2TraitId
        ? TRAIT_MAP[config.p2TraitId] || null
        : null;
    this.p2TraitMult = computeTraitPotencyMult(config.p2TraitStar || 1);
    this.p2UnitStars = config.p2UnitStars || {};

    const traitTreeHp = Math.round((this.p1Trait?.treeMaxHpBonus || 0) * this.p1TraitMult);
    const traitStartDew = Math.round((this.p1Trait?.startingDewBonus || 0) * this.p1TraitMult);
    this.p1Dew = this.isSandbox ? 50000 : 180 + traitStartDew;
    this.p1MaxHp =
      this.map.treeMaxHp +
      this.p1Pet.treeMaxHpBonus +
      traitTreeHp +
      this.p1PermBonuses.treeMaxHpBonus;

    if (this.isOnlinePvp) {
      const p2TraitTreeHp = Math.round((this.p2Trait?.treeMaxHpBonus || 0) * this.p2TraitMult);
      const p2TraitStartDew = Math.round((this.p2Trait?.startingDewBonus || 0) * this.p2TraitMult);
      this.p2Dew = 180 + p2TraitStartDew;
      this.p2MaxHp = this.map.treeMaxHp + this.p2Pet.treeMaxHpBonus + p2TraitTreeHp;
      this.p2Deck = config.p2Deck?.length ? config.p2Deck : [1, 3, 5, 6, 21, 22];
    } else if (this.isSandbox) {
      this.p2Dew = 50000;
      this.p2MaxHp = this.map.treeMaxHp * 4;
      this.p1MaxHp = this.map.treeMaxHp * 4;
      this.p2Deck = config.p1Deck;
    } else {
      const aiHeroId: HeroId =
        config.p2HeroId ||
        (config.difficulty === 'nightmare'
          ? 'raizel'
          : config.difficulty === 'normal'
          ? 'mikmik'
          : 'jm');
      this.p2Hero = HERO_MAP[aiHeroId] || HERO_MAP.jm;
      this.p2Pet =
        PET_MAP[config.p2PetId || ''] ||
        (config.difficulty === 'nightmare'
          ? PET_MAP.mini_bumblebee
          : config.difficulty === 'normal'
          ? PET_MAP.baby_ladybug
          : PET_MAP.dewdrop_slime);
      const baseAiDew = config.difficulty === 'nightmare' ? 280 : config.difficulty === 'normal' ? 230 : 200;
      this.p2Dew = baseAiDew + (config.p2StartingDewBonus || 0);
      this.p2MaxHp = Math.round(this.map.treeMaxHp * (config.aiHpMult || 1));
      if (config.p2Deck?.length) {
        this.p2Deck = config.p2Deck;
      } else {
        this.chooseAiDeck();
      }
      this.aiTimer = 0.25;
    }
    this.p1Hp = this.p1MaxHp;
    this.p2Hp = this.p2MaxHp;

    const probeCanvas = document.createElement('canvas');
    const probeGl =
      probeCanvas.getContext('webgl2') ||
      probeCanvas.getContext('webgl') ||
      probeCanvas.getContext('experimental-webgl');
    this.isSoftwareGl = probeGl ? detectSoftwareWebGL(probeGl as WebGLRenderingContext) : false;
    try {
      (probeGl as WebGLRenderingContext | null)?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      // ignore
    }

    const w = Math.max(320, container.clientWidth || window.innerWidth);
    const h = Math.max(200, container.clientHeight || window.innerHeight);

    setSoftwareMaterialMode(this.isSoftwareGl);
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(this.isSoftwareGl ? 0.6 : Math.min(window.devicePixelRatio || 1, 2.5));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    if (!this.isSoftwareGl) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.overlayCanvas.width = w;
    this.overlayCanvas.height = h;

    this.scene = new THREE.Scene();
    const isCavern = this.map.id === 'twilight_cavern';
    const isForge = this.map.id === 'magma_forge';
    const isFrost = this.map.id === 'frost_glacier';
    const isAstral = this.map.id === 'astral_sanctuary';
    const skyColor = isCavern
      ? 0x163d1e
      : isForge
      ? 0x241310
      : isFrost
      ? 0x0e2a47
      : isAstral
      ? 0x1a0d36
      : 0x6ec6ff;
    this.scene.background = new THREE.Color(skyColor);
    this.scene.fog = new THREE.FogExp2(skyColor, isCavern ? 0.0085 : 0.0052);

    this.envTex = createEnvironmentTexture(this.renderer);
    if (!this.isSoftwareGl) {
      this.scene.environment = this.envTex;
    }

    this.camera = new THREE.PerspectiveCamera(55, w / h, 0.25, 280);
    this.assets = createSharedThreeAssets(
      this.isSoftwareGl,
      this.isSoftwareGl ? 1 : Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    );

    this.buildLights();
    this.buildArenaDiorama();
    this.buildHeroAndPet();
    this.buildPreviewAndInspectRings();
    this.initPools();

    if (!config.skipIntro) {
      this.startCutscene(
        'intro',
        2.8,
        this.map.name.toUpperCase(),
        this.isSandbox
          ? 'SANDBOX LAB · Unlimited Caps & Dual-Side Building'
          : this.isOnlinePvp
          ? `${config.p1Name || this.p1Hero.name} vs ${config.p2Name || this.p2Hero.name} · Live 1v1`
          : config.seasonStageNumber
          ? `Season 1 Chapter ${config.seasonStageNumber} · vs ${config.p2Name || this.p2Hero.name}`
          : `Warden ${this.p1Hero.name} Entering Arena · Twin Bosses Every 2:00`,
        this.map.themeAccent
      );
    }

    this.applyImmediateCameraPose(w / h);
    this.resize();
    this.emitHud();
    this.render();
    soundEngine.setMusicScene('early');
    this.startLoop();
  }

  private to3DX(x2d: number): number {
    return (x2d - this.map.worldWidth / 2) * WORLD_SCALE;
  }

  private to3DZ(y2d: number): number {
    return (y2d - this.map.worldHeight / 2) * WORLD_SCALE;
  }

  private from3D(x3: number, z3: number): { x: number; y: number } {
    return {
      x: x3 / WORLD_SCALE + this.map.worldWidth / 2,
      y: z3 / WORLD_SCALE + this.map.worldHeight / 2,
    };
  }

  private chooseAiDeck() {
    if (this.config.difficulty === 'easy') {
      this.p2Deck = [1, 3, 5, 6, 21, 22];
    } else if (this.config.difficulty === 'normal') {
      this.p2Deck = [41, 5, 7, 8, 22, 26];
    } else {
      this.p2Deck = [42, 15, 18, 44, 36, 39];
    }
  }

  private buildLights() {
    const isCavern = this.map.id === 'twilight_cavern';
    const isForge = this.map.id === 'magma_forge';
    const isFrost = this.map.id === 'frost_glacier';
    const isAstral = this.map.id === 'astral_sanctuary';
    const hemi = new THREE.HemisphereLight(
      isCavern
        ? 0x86efac
        : isForge
        ? 0xfed7aa
        : isFrost
        ? 0xe0f2fe
        : isAstral
        ? 0xf5d0fe
        : 0xdbeafe,
      isCavern
        ? 0x14532d
        : isForge
        ? 0x451a03
        : isFrost
        ? 0x0c4a6e
        : isAstral
        ? 0x2e1065
        : 0x166534,
      isCavern || isAstral ? 0.94 : 0.96
    );
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(
      isCavern ? 0xd9f99d : isForge ? 0xffedd5 : isFrost ? 0xf0f9ff : isAstral ? 0xfdf4ff : 0xfffbeb,
      isCavern ? 1.38 : 1.52
    );
    sun.position.set(28, 52, 34);
    if (!this.isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.left = -64;
      sun.shadow.camera.right = 64;
      sun.shadow.camera.top = 38;
      sun.shadow.camera.bottom = -38;
      sun.shadow.camera.near = 2;
      sun.shadow.camera.far = 150;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.02;
    }
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(
      isCavern ? 0x38bdf8 : isForge ? 0xf97316 : isFrost ? 0x38bdf8 : isAstral ? 0xe879f9 : 0xfde047,
      0.55
    );
    rim.position.set(-16, 12, -14);
    this.scene.add(rim);
  }

  private buildArenaDiorama() {
    const isCavern = this.map.id === 'twilight_cavern';
    const isForge = this.map.id === 'magma_forge';
    const isFrost = this.map.id === 'frost_glacier';
    const isAstral = this.map.id === 'astral_sanctuary';
    const turfMat = isCavern
      ? this.assets.mat.turfCavern
      : isForge
      ? this.assets.mat.turfForge
      : isFrost
      ? this.assets.mat.turfFrost
      : isAstral
      ? this.assets.mat.turfAstral
      : this.assets.mat.turfMeadow;
    const cliffMat = isCavern
      ? this.assets.mat.cliffCavern
      : isForge
      ? this.assets.mat.cliffForge
      : isFrost
      ? this.assets.mat.cliffFrost
      : isAstral
      ? this.assets.mat.cliffAstral
      : this.assets.mat.cliffMeadow;
    const pathMat = isCavern
      ? this.assets.mat.pathCavern
      : isForge
      ? this.assets.mat.pathForge
      : isFrost
      ? this.assets.mat.pathFrost
      : isAstral
      ? this.assets.mat.pathAstral
      : this.assets.mat.pathMeadow;

    // 1. Extended Terrain & LEGO Brick Cliff Skirts (107.52 x 60.48 turf)
    const turf = new THREE.Mesh(this.assets.geo.brick1, turfMat);
    turf.scale.set(112, 0.9, 64);
    turf.position.set(0, -0.45, 0);
    turf.receiveShadow = true;
    this.scene.add(turf);

    const cliffLayer1 = new THREE.Mesh(this.assets.geo.brick1, cliffMat);
    cliffLayer1.scale.set(107, 2.8, 59);
    cliffLayer1.position.set(0, -2.2, 0);
    this.scene.add(cliffLayer1);

    const cliffLayer2 = new THREE.Mesh(this.assets.geo.brick1, cliffMat);
    cliffLayer2.scale.set(95, 3.5, 50);
    cliffLayer2.position.set(0, -5.0, 0);
    this.scene.add(cliffLayer2);

    // 2. Surrounding Sea / Lava / Cryo Ocean / Astral Void
    const seaMat = getToyMaterial(
      isCavern
        ? '#1E1B4B'
        : isForge
        ? '#EA580C'
        : isFrost
        ? '#0284C7'
        : isAstral
        ? '#2E1065'
        : '#0EA5E9',
      {
        emissive: isForge ? 0.55 : isCavern || isAstral ? 0.3 : 0.1,
        roughness: 0.16,
        clearcoat: 0.9,
      }
    );
    const seaPlane = new THREE.Mesh(this.assets.geo.box1, seaMat);
    seaPlane.scale.set(420, 0.4, 340);
    seaPlane.position.set(0, -3.6, 0);
    this.scene.add(seaPlane);

    // Distant floating LEGO diorama islands around perimeter for horizon depth
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.18;
      const dist = 82 + (i % 3) * 14;
      const ix = Math.cos(a) * dist;
      const iz = Math.sin(a) * (dist * 0.68);
      const isl = new THREE.Group();
      const top = new THREE.Mesh(this.assets.geo.brick1, turfMat);
      top.scale.set(12 + (i % 3) * 3.0, 1.4, 9.5 + (i % 2) * 2.5);
      const base = new THREE.Mesh(this.assets.geo.brick1, cliffMat);
      base.scale.set(9.0, 3.8, 7.5);
      base.position.y = -2.3;
      const landmark = new THREE.Mesh(
        isCavern || isFrost || isAstral ? this.assets.geo.octa1 : this.assets.geo.brick1,
        getToyMaterial(
          isCavern
            ? '#7C3AED'
            : isForge
            ? '#F97316'
            : isFrost
            ? '#BAE6FD'
            : isAstral
            ? '#E879F9'
            : '#22C55E',
          {
            emissive: isCavern || isForge || isFrost || isAstral ? 0.35 : 0.05,
          }
        )
      );
      landmark.position.y = 2.1;
      landmark.scale.set(2.4, 3.6 + (i % 3) * 1.1, 2.4);
      isl.add(top, base, landmark);
      isl.position.set(ix, -1.8 + (i % 3) * 0.55, iz);
      this.scene.add(isl);
    }

    // 3. Center Divider Stream / Magma Fissure / Crystal Seam
    const dividerMat = getToyMaterial(
      isForge ? '#F97316' : isAstral ? '#E879F9' : '#38BDF8',
      { emissive: 0.45, roughness: 0.15, clearcoat: 0.9 }
    );
    const divider = new THREE.Mesh(this.assets.geo.brick1, dividerMat);
    divider.scale.set(1.1, 0.14, 61.0);
    divider.position.set(0, 0.02, 0);
    this.scene.add(divider);

    // 4. Extruded LEGO Brick Paths + Stone Curb Borders + Glowing Chevrons
    const curbMat = isForge
      ? this.assets.mat.magmaTrim
      : isFrost
      ? this.assets.mat.frostTrim
      : isAstral
      ? this.assets.mat.astralTrim
      : this.assets.mat.stone;
    const addPathList = (pathList: { x: number; y: number }[][], isSub = false) => {
      for (const pts of pathList) {
        for (let i = 0; i < pts.length - 1; i++) {
          const ax = this.to3DX(pts[i].x);
          const az = this.to3DZ(pts[i].y);
          const bx = this.to3DX(pts[i + 1].x);
          const bz = this.to3DZ(pts[i + 1].y);
          const len = Math.hypot(bx - ax, bz - az);
          const ang = -Math.atan2(bz - az, bx - ax);

          const slab = new THREE.Mesh(
            this.assets.geo.brick1,
            isSub
              ? isFrost
                ? this.assets.mat.frostTrim
                : isAstral
                ? this.assets.mat.astralTrim
                : this.assets.mat.crystalTrim
              : pathMat
          );
          slab.scale.set(len + (isSub ? 1.65 : 3.2), isSub ? 0.15 : 0.18, isSub ? 1.65 : 3.2);
          slab.position.set((ax + bx) / 2, isSub ? 0.04 : 0.05, (az + bz) / 2);
          slab.rotation.y = ang;
          slab.receiveShadow = true;
          this.scene.add(slab);

          if (!isSub && len > 3.6) {
            for (const side of [-1.72, 1.72]) {
              const curb = new THREE.Mesh(this.assets.geo.brick1, curbMat);
              curb.scale.set(len - 3.2, 0.22, 0.24);
              curb.position.set(
                (ax + bx) / 2 - Math.sin(ang) * side,
                0.08,
                (az + bz) / 2 - Math.cos(ang) * side
              );
              curb.rotation.y = ang;
              this.scene.add(curb);
            }
          }
        }
      }
    };

    const hasSplitPaths = this.map.p1DefensePaths.upper !== this.map.p1DefensePaths.lower;
    addPathList([this.map.p1DefensePaths.upper, this.map.p1DefensePaths.lower]);
    addPathList([this.map.p2DefensePaths.upper, this.map.p2DefensePaths.lower]);
    if (hasSplitPaths) {
      addPathList([this.map.p1DefensePaths.underground, this.map.p2DefensePaths.underground], true);
    }

    const markerMat = getToyMaterial(
      isCavern ? '#A855F7' : isForge ? '#F97316' : isFrost ? '#38BDF8' : isAstral ? '#FDE047' : '#F59E0B',
      { emissive: 0.45, roughness: 0.3 }
    );
    for (const pts of [this.map.p1DefensePaths.upper, this.map.p2DefensePaths.upper]) {
      for (let i = 0; i < pts.length - 1; i++) {
        const ax = this.to3DX(pts[i].x);
        const az = this.to3DZ(pts[i].y);
        const bx = this.to3DX(pts[i + 1].x);
        const bz = this.to3DZ(pts[i + 1].y);
        const ang = -Math.atan2(bz - az, bx - ax);
        for (const t of [0.33, 0.67]) {
          const stone = new THREE.Mesh(this.assets.geo.brick1, markerMat);
          stone.scale.set(0.55, 0.08, 0.92);
          stone.position.set(ax + (bx - ax) * t, 0.14, az + (bz - az) * t);
          stone.rotation.y = ang;
          this.scene.add(stone);
        }
      }
    }

    // 5. Fertile Flowerbeds / Ember / Permafrost / Starlight Pads
    for (const z of this.map.fertileZones) {
      const r3 = z.radius * WORLD_SCALE;
      const disc = new THREE.Mesh(this.assets.geo.disc1, this.assets.mat.fertileGlow);
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(this.to3DX(z.x), 0.03, this.to3DZ(z.y));
      disc.scale.setScalar(r3);
      this.scene.add(disc);

      const border = new THREE.Mesh(
        this.assets.geo.ringThin,
        isForge
          ? this.assets.mat.magmaTrim
          : isFrost
          ? this.assets.mat.frostTrim
          : isAstral
          ? this.assets.mat.astralTrim
          : this.assets.mat.goldTrim
      );
      border.rotation.x = -Math.PI / 2;
      border.position.set(this.to3DX(z.x), 0.04, this.to3DZ(z.y));
      border.scale.setScalar(r3);
      this.scene.add(border);
      this.fertileRings.push(border);
    }

    // 6. Rich Perimeter Props & Map-Specific Animated Landmarks!
    const treeLeafMat = getToyMaterial(
      isCavern
        ? '#7C3AED'
        : isForge
        ? '#DC2626'
        : isFrost
        ? '#38BDF8'
        : isAstral
        ? '#C084FC'
        : '#16A34A',
      { emissive: isCavern || isForge || isFrost || isAstral ? 0.32 : 0.04, clearcoat: 0.65 }
    );
    const treeAccentLeafMat = getToyMaterial(
      isCavern ? '#38BDF8' : isForge ? '#F97316' : isFrost ? '#E0F2FE' : isAstral ? '#F472B6' : '#4ADE80',
      { emissive: isCavern || isForge ? 0.35 : 0.04 }
    );
    for (let i = -49; i <= 49; i += 7.0) {
      for (const zEdge of [-30.8, 30.8]) {
        const post = new THREE.Mesh(
          isCavern || isFrost || isAstral ? this.assets.geo.octa1 : this.assets.geo.brick1,
          isCavern
            ? this.assets.mat.crystalTrim
            : isForge
            ? this.assets.mat.magmaTrim
            : isFrost
            ? this.assets.mat.frostTrim
            : isAstral
            ? this.assets.mat.astralTrim
            : this.assets.mat.whiteFence
        );
        post.scale.set(0.65, isCavern || isFrost || isAstral ? 1.8 : 1.2, 0.65);
        post.position.set(i, 0.6, zEdge);
        post.castShadow = true;
        this.scene.add(post);

        if (Math.abs(i) > 7.5) {
          const outZ = zEdge + (zEdge > 0 ? 1.8 : -1.8);
          const treeGeo = isCavern || isFrost || isAstral ? this.assets.geo.octa1 : this.assets.geo.box1;
          const trunk = new THREE.Mesh(this.assets.geo.box1, this.assets.mat.darkWood);
          trunk.scale.set(0.75, 1.8, 0.75);
          trunk.position.set(i + 1.4, 0.9, outZ);
          const trunkOut = new THREE.Mesh(this.assets.geo.box1, this.assets.mat.outlineInk);
          trunkOut.scale.set(0.85, 1.88, 0.85);
          trunkOut.position.copy(trunk.position);

          const crownLow = new THREE.Mesh(treeGeo, treeLeafMat);
          crownLow.scale.set(2.2, 1.6, 2.2);
          crownLow.position.set(i + 1.4, 2.35, outZ);
          crownLow.castShadow = true;
          const crownLowOut = new THREE.Mesh(treeGeo, this.assets.mat.outlineInk);
          crownLowOut.scale.set(2.32, 1.72, 2.32);
          crownLowOut.position.copy(crownLow.position);

          const crownTop = new THREE.Mesh(treeGeo, treeAccentLeafMat);
          crownTop.scale.set(1.4, 1.3, 1.4);
          crownTop.position.set(i + 1.4, 3.4, outZ);
          crownTop.castShadow = true;
          const crownTopOut = new THREE.Mesh(treeGeo, this.assets.mat.outlineInk);
          crownTopOut.scale.set(1.5, 1.4, 1.5);
          crownTopOut.position.copy(crownTop.position);

          this.scene.add(trunk, trunkOut, crownLow, crownLowOut, crownTop, crownTopOut);
        }
      }
    }

    // Side edge boulders / spires along X flanks
    for (const xEdge of [-54.0, 54.0]) {
      for (const zPos of [-22, -11, 11, 22]) {
        const rock = new THREE.Mesh(
          isCavern || isFrost || isAstral ? this.assets.geo.octa1 : this.assets.geo.brick1,
          isForge ? this.assets.mat.magmaTrim : isCavern ? this.assets.mat.crystalTrim : this.assets.mat.stone
        );
        rock.scale.set(1.65, 1.9, 1.65);
        rock.position.set(xEdge, 0.95, zPos);
        rock.rotation.y = xEdge * 0.2 + zPos * 0.3;
        this.scene.add(rock);
      }
    }

    // Rich Biome-Specific 3D Landmarks!
    if (this.map.id === 'sunlit_meadow') {
      // Crystal Brook running under wooden bridges + twin Windmills + Garden Gazebos
      const riverMat = getToyMaterial('#38BDF8', { emissive: 0.3, roughness: 0.14, clearcoat: 0.92 });
      const river = new THREE.Mesh(this.assets.geo.brick1, riverMat);
      river.scale.set(2.4, 0.12, 62.5);
      river.position.set(0, 0.01, 0);
      this.scene.add(river);
      for (const bz of [-14.8, 14.8]) {
        const bridge = new THREE.Mesh(this.assets.geo.brick1, this.assets.mat.wood);
        bridge.scale.set(3.8, 0.22, 3.4);
        bridge.position.set(0, 0.14, bz);
        this.scene.add(bridge);
      }
      const centerBridge = new THREE.Mesh(this.assets.geo.brick1, this.assets.mat.stone);
      centerBridge.scale.set(4.6, 0.18, 4.8);
      centerBridge.position.set(0, 0.07, 0);
      centerBridge.receiveShadow = true;
      this.scene.add(centerBridge);
      const mill = new THREE.Group();
      const tower = new THREE.Mesh(this.assets.geo.brick1, this.assets.mat.whiteFence);
      tower.scale.set(1.85, 4.1, 1.85);
      tower.position.y = 2.05;
      const roof = new THREE.Mesh(this.assets.geo.cone1, getToyMaterial('#EF4444'));
      roof.scale.set(2.3, 1.5, 2.3);
      roof.position.y = 4.6;
      this.windmillHub = new THREE.Group();
      this.windmillHub.position.set(0, 3.4, 1.05);
      for (let b = 0; b < 4; b++) {
        const blade = new THREE.Mesh(this.assets.geo.brick1, this.assets.mat.wood);
        const a = (b * Math.PI) / 2;
        blade.scale.set(0.35, 2.1, 0.14);
        blade.position.set(Math.cos(a) * 1.1, Math.sin(a) * 1.1, 0);
        blade.rotation.z = a + Math.PI / 2;
        this.windmillHub.add(blade);
      }
      mill.add(tower, roof, this.windmillHub);
      mill.scale.setScalar(1.35);
      mill.position.set(-24, 0, -34.5);
      this.scene.add(mill);

      // Robloxian Garden Accent Props (Giant Sunflowers, Flowerbeds & Sanctuary Fountain)
      for (const [sfx, sfz] of [
        [-36, -30],
        [-12, -30],
        [12, -30],
        [36, -30],
        [-36, 30],
        [36, 30],
      ]) {
        const sunFlower = buildGiantSunflower(this.assets);
        sunFlower.scale.setScalar(1.25);
        sunFlower.position.set(sfx, 0, sfz);
        this.scene.add(sunFlower);
      }
      const fountainBg = buildGoldenFountain(this.assets);
      fountainBg.scale.setScalar(1.15);
      fountainBg.position.set(24, 0, -35.5);
      this.scene.add(fountainBg);
      const petalColors = ['#F43F5E', '#FACC15', '#EC4899', '#38BDF8'];
      for (let fx = -44; fx <= 44; fx += 9) {
        if (Math.abs(fx) < 4.5) continue;
        for (const fz of [-29.2, 29.2]) {
          const bloom = new THREE.Mesh(
            this.assets.geo.brick1,
            getToyMaterial(petalColors[Math.abs(Math.round(fx)) % petalColors.length], { emissive: 0.15 })
          );
          bloom.scale.set(0.5, 0.34, 0.5);
          bloom.position.set(fx, 0.17, fz);
          this.scene.add(bloom);
        }
      }
    } else if (this.map.id === 'twilight_cavern') {
      // Glowing Amethyst Crystal Spires & Bioluminescent Mushroom Groves
      for (const [mx, mz] of [[-27, -33.5], [27, -33.5], [-27, 33.5], [27, 33.5]]) {
        const stem = new THREE.Mesh(this.assets.geo.cyl1, this.assets.mat.whiteFence);
        stem.scale.set(0.75, 2.4, 0.75);
        stem.position.set(mx, 1.2, mz);
        const cap = new THREE.Mesh(this.assets.geo.cone1, this.assets.mat.crystalTrim);
        cap.scale.set(2.8, 1.4, 2.8);
        cap.position.set(mx, 2.8, mz);
        this.scene.add(stem, cap);
      }
      for (const sx of [-19, 19]) {
        const mono = new THREE.Mesh(this.assets.geo.octa1, this.assets.mat.crystalTrim);
        mono.scale.set(1.9, 4.1, 1.9);
        mono.position.set(sx, 3.6, -33.5);
        this.scene.add(mono);
        this.floatingMonoliths.push(mono);
      }
    } else {
      // Magma Forge / Frost Glacier / Astral Sanctuary Towers & Floating Monoliths
      const accentMat = isForge
        ? this.assets.mat.magmaTrim
        : isFrost
        ? this.assets.mat.frostTrim
        : this.assets.mat.astralTrim;
      for (const [fx, fz] of [[-27, -33.5], [27, -33.5], [-27, 33.5], [27, 33.5]]) {
        const spire = new THREE.Mesh(this.assets.geo.brick1, cliffMat);
        spire.scale.set(2.4, 4.2, 2.4);
        spire.position.set(fx, 2.1, fz);
        const beacon = new THREE.Mesh(this.assets.geo.octa1, accentMat);
        beacon.scale.set(1.5, 2.1, 1.5);
        beacon.position.set(fx, 5.1, fz);
        this.scene.add(spire, beacon);
      }
      for (const sx of [-19, 19]) {
        const mono = new THREE.Mesh(this.assets.geo.octa1, accentMat);
        mono.scale.set(1.8, 3.8, 1.8);
        mono.position.set(sx, 3.6, -33.5);
        this.scene.add(mono);
        this.floatingMonoliths.push(mono);
      }
    }

    // 7. Ambient Motes across full 107.5 x 60.5 field
    const moteMat = getToyMaterial(
      isCavern
        ? '#7DD3FC'
        : isForge
        ? '#FDBA74'
        : isFrost
        ? '#E0F2FE'
        : isAstral
        ? '#F5D0FE'
        : '#FEF08A',
      { emissive: 0.9, roughness: 0.15 }
    );
    for (let i = 0; i < 36; i++) {
      const m = new THREE.Mesh(this.assets.geo.octa1, moteMat);
      const bx = ((i * 211) % 96) - 48;
      const by = 1.0 + (i % 5) * 0.85;
      const bz = ((i * 137) % 52) - 26;
      m.scale.setScalar(0.13 + (i % 3) * 0.04);
      m.position.set(bx, by, bz);
      this.scene.add(m);
      this.ambientMotes.push({
        mesh: m,
        baseX: bx,
        baseY: by,
        baseZ: bz,
        phase: i * 0.7,
        speed: 0.9 + (i % 4) * 0.35,
      });
    }

    // 8. Center Hive Rift Stone Archway + Portal
    this.portalGroup = new THREE.Group();
    const archL = new THREE.Mesh(this.assets.geo.brick1, this.assets.mat.stone);
    archL.scale.set(0.85, 3.4, 0.85);
    archL.position.set(0, 1.7, -2.05);
    const archR = new THREE.Mesh(this.assets.geo.brick1, this.assets.mat.stone);
    archR.scale.set(0.85, 3.4, 0.85);
    archR.position.set(0, 1.7, 2.05);
    const archTop = new THREE.Mesh(this.assets.geo.brick1, this.assets.mat.stone);
    archTop.scale.set(1.0, 0.78, 5.1);
    archTop.position.set(0, 3.55, 0);

    const portalRing = new THREE.Mesh(
      this.assets.geo.torus1,
      getToyMaterial(isForge ? '#F97316' : isFrost ? '#38BDF8' : '#A855F7', { emissive: 0.75 })
    );
    portalRing.rotation.x = Math.PI / 2;
    portalRing.scale.setScalar(1.55);
    const portalCore = new THREE.Mesh(
      this.assets.geo.octa1,
      getToyMaterial(isForge ? '#FDE047' : isAstral ? '#F472B6' : '#38BDF8', { emissive: 0.9 })
    );
    portalCore.position.y = 1.55;
    portalCore.scale.set(0.68, 1.1, 0.68);
    this.portalGroup.add(portalRing, portalCore, archL, archR, archTop);
    this.portalGroup.position.set(0, 0.08, 0);
    this.scene.add(this.portalGroup);

    // 9. Mother Trees
    const p1TreeX = this.to3DX(this.map.p1TreePos.x);
    const p1TreeZ = this.to3DZ(this.map.p1TreePos.y);
    this.p1TreeMesh = buildMotherTreeMesh(1, this.map.id, this.assets);
    this.p1TreeMesh.position.set(p1TreeX, 0, p1TreeZ);
    this.p1TreeMesh.scale.setScalar(1.38);
    this.scene.add(this.p1TreeMesh);

    const p2TreeX = this.to3DX(this.map.p2TreePos.x);
    const p2TreeZ = this.to3DZ(this.map.p2TreePos.y);
    this.p2TreeMesh = buildMotherTreeMesh(2, this.map.id, this.assets);
    this.p2TreeMesh.position.set(p2TreeX, 0, p2TreeZ);
    this.p2TreeMesh.scale.setScalar(1.38);
    this.scene.add(this.p2TreeMesh);

    // Solid colliders for Mother Trees and Center Rift Arch pillars
    this.arenaColliders = [
      { kind: 'circle', x: p1TreeX, z: p1TreeZ, radius: 2.5, label: 'P1 Mother Tree' },
      { kind: 'circle', x: p2TreeX, z: p2TreeZ, radius: 2.5, label: 'P2 Mother Tree' },
      { kind: 'circle', x: 0, z: -2.05, radius: 0.85, label: 'Hive Rift North Pier' },
      { kind: 'circle', x: 0, z: 2.05, radius: 0.85, label: 'Hive Rift South Pier' },
    ];
  }

  private buildHeroAndPet() {
    this.heroMesh = buildHeroMesh(this.p1Hero, this.assets);
    this.heroMesh.position.copy(this.heroPos);
    this.heroMesh.rotation.y = this.heroYaw;
    this.scene.add(this.heroMesh);

    this.heroPetMesh = buildPetMesh(this.p1Pet, this.assets);
    this.heroPetMesh.position.set(this.heroPos.x - 1.2, 0, this.heroPos.z + 1.0);
    this.scene.add(this.heroPetMesh);

    // JM Time-Stop Clockwork Ground Ring VFX mesh (hidden until activated)
    const domeGeo = new THREE.RingGeometry(0.9, 1.0, 48);
    const domeMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.timeStopDomeMesh = new THREE.Mesh(domeGeo, domeMat);
    this.timeStopDomeMesh.rotation.x = -Math.PI / 2;
    this.timeStopDomeMesh.position.set(-26.0, 0.14, 0);
    this.timeStopDomeMesh.scale.setScalar(26.5);
    this.timeStopDomeMesh.visible = false;
    this.scene.add(this.timeStopDomeMesh);

    if (this.isOnlinePvp || this.config.mode === 'ai') {
      this.remoteHeroMesh = buildHeroMesh(this.p2Hero, this.assets);
      this.remoteHeroMesh.position.copy(this.remoteHeroPos);
      this.remoteHeroMesh.rotation.y = this.remoteHeroYaw;
      this.scene.add(this.remoteHeroMesh);

      this.remotePetMesh = buildPetMesh(this.p2Pet, this.assets);
      this.remotePetMesh.position.set(this.remoteHeroPos.x + 1.2, 0, this.remoteHeroPos.z + 1.0);
      this.scene.add(this.remotePetMesh);

      this.remoteTimeStopDomeMesh = new THREE.Mesh(domeGeo, domeMat);
      this.remoteTimeStopDomeMesh.rotation.x = -Math.PI / 2;
      this.remoteTimeStopDomeMesh.position.set(26.0, 0.14, 0);
      this.remoteTimeStopDomeMesh.scale.setScalar(26.5);
      this.remoteTimeStopDomeMesh.visible = false;
      this.scene.add(this.remoteTimeStopDomeMesh);
    }
  }

  private buildPreviewAndInspectRings() {
    this.previewGroup = new THREE.Group();
    this.previewValidMesh = new THREE.Mesh(this.assets.geo.ringThin, this.assets.mat.validRing);
    this.previewValidMesh.rotation.x = -Math.PI / 2;
    this.previewValidMesh.position.y = 0.08;
    this.previewValidMesh.scale.setScalar(0.65);

    this.previewRangeFill = new THREE.Mesh(this.assets.geo.disc1, this.assets.mat.rangeFill);
    this.previewRangeFill.rotation.x = -Math.PI / 2;
    this.previewRangeFill.position.y = 0.06;

    this.previewRangeBorder = new THREE.Mesh(this.assets.geo.ringThin, this.assets.mat.rangeBorder);
    this.previewRangeBorder.rotation.x = -Math.PI / 2;
    this.previewRangeBorder.position.y = 0.07;

    this.previewGroup.add(this.previewValidMesh, this.previewRangeFill, this.previewRangeBorder);
    this.previewGroup.visible = false;
    this.scene.add(this.previewGroup);

    this.inspectRangeFill = new THREE.Mesh(this.assets.geo.disc1, this.assets.mat.rangeFill);
    this.inspectRangeFill.rotation.x = -Math.PI / 2;
    this.inspectRangeFill.position.y = 0.05;
    this.inspectRangeFill.visible = false;
    this.scene.add(this.inspectRangeFill);

    this.inspectRangeBorder = new THREE.Mesh(this.assets.geo.ringThin, this.assets.mat.rangeBorder);
    this.inspectRangeBorder.rotation.x = -Math.PI / 2;
    this.inspectRangeBorder.position.y = 0.06;
    this.inspectRangeBorder.visible = false;
    this.scene.add(this.inspectRangeBorder);
  }

  private initPools() {
    for (let i = 0; i < 48; i++) {
      const m = new THREE.Mesh(this.assets.geo.brick1, getToyMaterial('#86EFAC', { emissive: 0.65 }));
      m.visible = false;
      this.scene.add(m);
      this.projectiles.push({
        active: false,
        owner: 1,
        x: 0,
        y: 0,
        zHeight: 0.6,
        vx: 0,
        vy: 0,
        vz: 0,
        targetBugId: null,
        targetX: 0,
        targetY: 0,
        damage: 0,
        splashRadius: 0,
        slowAmount: 0,
        hitsLayers: ['ground'],
        color: '#86EFAC',
        kind: 'direct',
        life: 0,
        lobDuration: 0.45,
        lobProgress: 0,
        lobStartX: 0,
        lobStartY: 0,
        mesh: m,
      });
    }

    for (let i = 0; i < 140; i++) {
      const m = new THREE.Mesh(this.assets.geo.brick1, getToyMaterial('#FBBF24', { emissive: 0.6 }));
      m.visible = false;
      this.scene.add(m);
      this.particles.push({
        active: false,
        x3: 0,
        y3: 0,
        z3: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        scale: 0.14,
        mesh: m,
      });
    }

    for (let i = 0; i < 36; i++) {
      const m = new THREE.Mesh(this.assets.geo.ringThin, this.assets.mat.sonarRing.clone());
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      this.scene.add(m);
      this.shockwaves.push({ active: false, life: 0, maxLife: 0.5, maxRadius3: 3, mesh: m });
    }
  }

  // === CAMERA & CUTSCENES ===
  private startCutscene(
    kind: NonNullable<CutsceneHudState['kind']>,
    duration: number,
    title: string,
    subtitle: string,
    accentColor: string
  ) {
    this.cutsceneKind = kind;
    this.cutsceneDuration = duration;
    this.cutsceneTimer = duration;
    this.cutsceneTitle = title;
    this.cutsceneSubtitle = subtitle;
    this.cutsceneAccent = accentColor;
    this.emitHud();
  }

  public skipCutscene() {
    if (!this.cutsceneKind) return;
    this.cutsceneKind = null;
    this.cutsceneTimer = 0;
    this.emitHud();
  }

  private getTargetCameraPose(aspect: number): {
    pos: THREE.Vector3;
    lookAt: THREE.Vector3;
    fov: number;
  } {
    // Cutscene Camera Overrides
    if (this.cutsceneKind === 'intro' && this.cutsceneDuration > 0) {
      const p = 1 - Math.max(0, this.cutsceneTimer) / this.cutsceneDuration;
      if (p < 0.45) {
        const t = p / 0.45;
        this._camTargetPos.set(THREE.MathUtils.lerp(24, 3, t), 11.5, THREE.MathUtils.lerp(13, 15, t));
        this._camTargetLook.set(THREE.MathUtils.lerp(20, 0, t), 1.6, 0);
        return { pos: this._camTargetPos, lookAt: this._camTargetLook, fov: 48 };
      }
      const t = (p - 0.45) / 0.55;
      this._camTargetPos.set(
        THREE.MathUtils.lerp(3, this.heroPos.x - 9.0, t),
        THREE.MathUtils.lerp(11.5, 6.2, t),
        THREE.MathUtils.lerp(15, this.heroPos.z + 5.2, t)
      );
      this._camTargetLook.set(
        THREE.MathUtils.lerp(0, this.heroPos.x, t),
        1.55,
        THREE.MathUtils.lerp(0, this.heroPos.z, t)
      );
      return { pos: this._camTargetPos, lookAt: this._camTargetLook, fov: 53 };
    }

    if (this.cutsceneKind === 'boss' && this.cutsceneDuration > 0) {
      const p = 1 - Math.max(0, this.cutsceneTimer) / this.cutsceneDuration;
      const sway = Math.sin(p * Math.PI) * 5.2;
      this._camTargetPos.set(-8.5, 10.5 - p * 1.6, 13.5 - sway);
      this._camTargetLook.set(0, 2.2, 0);
      return { pos: this._camTargetPos, lookAt: this._camTargetLook, fov: 46 };
    }

    if (this.winner) {
      const winPos = this.winner === 1 ? this.map.p2TreePos : this.map.p1TreePos;
      const a = this.matchTime * 0.8;
      this._camTargetPos.set(
        this.to3DX(winPos.x) + Math.cos(a) * 15.0,
        8.5,
        this.to3DZ(winPos.y) + Math.sin(a) * 15.0
      );
      this._camTargetLook.set(this.to3DX(winPos.x), 2.0, this.to3DZ(winPos.y));
      return { pos: this._camTargetPos, lookAt: this._camTargetLook, fov: 46 };
    }

    if (this.cameraMode === 'roblox_3p') {
      const distBoost = aspect > 1.7 ? 1.0 : 0;
      const dist = this.robloxDist + distBoost;
      const pose = computeCenteredOrbitCamera(
        this.heroPos.x,
        this.heroPos.y + 1.55,
        this.heroPos.z,
        this.robloxYaw,
        this.robloxPitch,
        dist,
        0.9
      );
      let camY = pose.camY;
      const p1tx = this.to3DX(this.map.p1TreePos.x);
      const p1tz = this.to3DZ(this.map.p1TreePos.y);
      const p2tx = this.to3DX(this.map.p2TreePos.x);
      const p2tz = this.to3DZ(this.map.p2TreePos.y);
      const d1 = Math.hypot(pose.camX - p1tx, pose.camZ - p1tz);
      const d2 = Math.hypot(pose.camX - p2tx, pose.camZ - p2tz);
      const minTreeDist = Math.min(d1, d2);
      if (minTreeDist < 7.8) {
        const blend = 1 - Math.max(0, Math.min(1, (minTreeDist - 3.2) / 4.6));
        camY = Math.max(camY, THREE.MathUtils.lerp(camY, 7.8, blend));
      }
      this._camTargetPos.set(pose.camX, camY, pose.camZ);
      this._camTargetLook.set(pose.lookX, pose.lookY, pose.lookZ);
      return {
        pos: this._camTargetPos,
        lookAt: this._camTargetLook,
        fov: aspect < 1 ? 62 : 58,
      };
    }

    const aspectScale = aspect < 1.65 ? 1.65 / Math.max(0.85, aspect) : 1.0;
    if (this.cameraMode === 'top_2d') {
      this._camTargetPos.set(0, 94 * aspectScale, 16 * aspectScale);
      this._camTargetLook.set(0, 0, 0);
      return { pos: this._camTargetPos, lookAt: this._camTargetLook, fov: 40 };
    }
    this._camTargetPos.set(0, 62 * aspectScale, 50 * aspectScale);
    this._camTargetLook.set(0, 0, 0.6);
    return { pos: this._camTargetPos, lookAt: this._camTargetLook, fov: 43 };
  }

  private applyImmediateCameraPose(aspect: number) {
    const target = this.getTargetCameraPose(aspect);
    this.currentCamPos.copy(target.pos);
    this.currentLookAt.copy(target.lookAt);
    this.currentFov = target.fov;
    this.camera.position.copy(this.currentCamPos);
    this.camera.fov = this.currentFov;
    this.camera.lookAt(this.currentLookAt);
    this.camera.updateProjectionMatrix();
  }

  // === PUBLIC CONTROLS ===
  public setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
    if (this.paused) this.render();
  }

  public orbitCamera(deltaYaw: number, deltaPitch: number) {
    if (this.cameraMode !== 'roblox_3p') return;
    this.robloxYaw += deltaYaw;
    this.robloxPitch = THREE.MathUtils.clamp(this.robloxPitch + deltaPitch, 0.14, 1.16);
  }

  public zoomCamera(delta: number) {
    if (this.cameraMode !== 'roblox_3p') return;
    this.robloxDist = THREE.MathUtils.clamp(this.robloxDist + delta, 6.5, 28.0);
  }

  public getHeroPose() {
    return {
      x: this.heroPos.x,
      y: this.heroPos.y,
      z: this.heroPos.z,
      yaw: this.heroYaw,
      camX: this.camera.position.x,
      camZ: this.camera.position.z,
      lookX: this.currentLookAt.x,
      lookZ: this.currentLookAt.z,
      dist: this.robloxDist,
    };
  }

  public setKeyHeld(code: string, held: boolean) {
    if (held) this.keysHeld.add(code);
    else this.keysHeld.delete(code);
  }

  public clearAllHeldInputs() {
    this.keysHeld.clear();
    this.moveVec.x = 0;
    this.moveVec.y = 0;
    this.heroVx = 0;
    this.heroVz = 0;
  }

  public setTouchMoveVector(x: number, y: number) {
    this.moveVec.x = THREE.MathUtils.clamp(x, -1, 1);
    this.moveVec.y = THREE.MathUtils.clamp(y, -1, 1);
  }

  public triggerJump() {
    if (this.paused || this.winner || !this.heroGrounded) return;
    this.heroVelY = 7.4;
    this.heroGrounded = false;
    this.heroJumpSquash = 0.25;
    soundEngine.playJump();
  }

  public triggerHeroAbility(): boolean {
    if (this.paused || this.winner || this.heroAbilityCd > 0) return false;
    this.heroAbilityCd = this.p1Hero.activeCooldownSec;
    this.heroAbilityActiveLeft = this.p1Hero.activeDurationSec;
    this.abilityBannerTimer = 2.2;
    soundEngine.playHeroAbility(this.p1Hero.id);
    this.triggerShake(0.45);
    this.hitstopTimer = 0.05;

    this.spawnBurst(this.heroPos.x, 1.4, this.heroPos.z, this.p1Hero.accentColor, 20);
    this.spawnShockwave(this.heroPos.x, this.heroPos.z, 4.2, this.p1Hero.primaryColor);
    this.addFloatingText(
      this.heroPos.x,
      2.6,
      this.heroPos.z,
      `${this.p1Hero.activeSkillName.toUpperCase()}!`,
      this.p1Hero.accentColor,
      true
    );

    if (this.p1Hero.id === 'jm') {
      // Time Stop: flash clockwork rings across P1 lane
      this.timeStopDomeMesh.visible = true;
      for (const b of this.bugs) {
        if (b.targetOwner === 1 && b.hp > 0) {
          this.spawnShockwave(this.to3DX(b.x), this.to3DZ(b.y), 1.2, '#38BDF8');
        }
      }
    } else if (this.p1Hero.id === 'raizel') {
      // Overdrive: burst every P1 Plant Defender
      for (const t of this.towers) {
        if (t.owner === 1 && UNIT_MAP[t.unitId]?.category === 'plant') {
          this.spawnShockwave(this.to3DX(t.x), this.to3DZ(t.y), 1.5, '#F97316');
          this.spawnBurst(this.to3DX(t.x), 0.9, this.to3DZ(t.y), '#FDE047', 6);
        }
      }
    } else if (this.p1Hero.id === 'mikmik') {
      // Swarm Boost: instant bonus wave from ALL P1 summoners + buff existing P1 bugs
      for (const t of this.towers) {
        if (t.owner === 1) {
          const u = UNIT_MAP[t.unitId];
          if (u?.category === 'summoner') {
            this.spawnBugFromUnit(1, u, t.starLevel, t.hpLevel, t.speedLevel, t.summonerTrait);
            this.spawnShockwave(this.to3DX(t.x), this.to3DZ(t.y), 1.4, '#A855F7');
          }
        }
      }
      for (const b of this.bugs) {
        if (b.owner === 1 && b.hp > 0) {
          b.hp = Math.round(b.hp * 1.35);
          b.maxHp = Math.max(b.maxHp, b.hp);
          this.spawnBurst(this.to3DX(b.x), 0.6, this.to3DZ(b.y), '#FDE047', 6);
        }
      }
    }

    if (this.isOnlinePvp && this.config.onLocalMatchAction) {
      this.config.onLocalMatchAction({
        action: 'ability',
        unitId: 0,
        clientTowerId: '',
        x: 0,
        y: 0,
        priority: 'FIRST',
      });
    }

    this.emitHud();
    return true;
  }

  public setPaused(p: boolean) {
    this.paused = p;
    if (p) {
      this.clearAllHeldInputs();
      soundEngine.setMusicScene('silent');
    } else {
      this.lastTs = performance.now();
      this.syncMusicToMatch();
    }
  }

  private syncMusicToMatch() {
    if (this.activeBossName) {
      soundEngine.setMusicScene('boss');
      return;
    }
    const phase = getGamePhaseInfo(this.matchTime).phase;
    soundEngine.setMusicScene(
      phase === 'sprout' ? 'early' : phase === 'bloom' ? 'mid' : 'late'
    );
  }

  public resize() {
    if (this.destroyed) return;
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(200, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.overlayCanvas.width = w;
    this.overlayCanvas.height = h;
    if (this.paused) this.render();
  }

  public screenToWorld2D(clientX: number, clientY: number): { x: number; y: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this.ndcVec.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndcVec.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndcVec, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, this._hitPoint);
    if (!hit) return null;
    return this.from3D(hit.x, hit.z);
  }

  // === SANDBOX HELPERS ===
  public setSandboxPlacementSide(side: 1 | 2) {
    this.sandboxPlacementSide = side;
  }

  public getSandboxPlacementSide(): 1 | 2 {
    return this.sandboxPlacementSide;
  }

  public sandboxAddDew(amount = 50000) {
    this.p1Dew += amount;
    this.p2Dew += amount;
    soundEngine.playDewdropChime();
    this.addFloatingText(this.heroPos.x, 2.2, this.heroPos.z, `+${amount.toLocaleString()} DEW`, '#38BDF8', true);
    this.emitHud();
  }

  public sandboxClearAll() {
    for (const t of this.towers) this.scene.remove(t.mesh);
    this.towers = [];
    for (const b of this.bugs) this.scene.remove(b.mesh);
    this.bugs = [];
    for (const pd of this.puddles) this.scene.remove(pd.mesh);
    this.puddles = [];
    this.selectedTowerId = null;
    this.syncInspectRing();
    this.emitHud();
  }

  public previewPlacement(unitId: number | null, clientX: number | null, clientY: number | null) {
    if (!unitId || clientX === null || clientY === null || this.winner) {
      this.previewGroup.visible = false;
      return;
    }
    const unit = UNIT_MAP[unitId];
    const pt = this.screenToWorld2D(clientX, clientY);
    if (!unit || !pt) {
      this.previewGroup.visible = false;
      return;
    }
    const placeOwner: 1 | 2 = this.isSandbox ? (pt.x >= this.map.worldWidth / 2 ? 2 : 1) : 1;
    const ownerTowers = this.towers.filter((t) => t.owner === placeOwner);
    const posCheck = isValidTurfPosition(this.map.id, placeOwner, pt.x, pt.y, ownerTowers, this.isSandbox);
    const counts = this.getTowerCounts(placeOwner);
    const sameCount = ownerTowers.filter((t) => t.unitId === unit.id).length;
    const capCheck = canPlaceUnitWithCaps(counts, unit, sameCount, this.matchTime, this.isSandbox);
    const cost = this.isSandbox ? 0 : computeTowerPlacementCost(unit.cost, sameCount);
    const valid = posCheck.valid && capCheck.allowed && (this.isSandbox || this.p1Dew >= cost);

    this.previewGroup.visible = true;
    this.previewGroup.position.set(this.to3DX(pt.x), 0, this.to3DZ(pt.y));
    this.previewValidMesh.material = valid ? this.assets.mat.validRing : this.assets.mat.invalidRing;

    const auraR = unit.auraRadius || unit.range || 0;
    const showRange = (unit.category === 'plant' || unit.category === 'support') && auraR > 0;
    this.previewRangeFill.visible = showRange;
    this.previewRangeBorder.visible = showRange;
    if (showRange && auraR > 0) {
      const rangeBonus =
        unit.category === 'plant' ? 1 + (this.p1Trait?.plantRangeBonus || 0) * this.p1TraitMult : 1;
      const r3 = auraR * WORLD_RANGE_SCALE * rangeBonus * WORLD_SCALE;
      this.previewRangeFill.scale.setScalar(r3);
      this.previewRangeBorder.scale.setScalar(r3);
    }
  }

  public clearPreview() {
    this.previewGroup.visible = false;
  }

  public placeUnitNearHero(unitId: number): { ok: boolean; reason?: string } {
    const h2 = this.from3D(this.heroPos.x, this.heroPos.z);
    const placeOwner: 1 | 2 = this.isSandbox ? this.sandboxPlacementSide : 1;
    const fwdX = Math.sin(this.heroYaw) * 62;
    const fwdY = Math.cos(this.heroYaw) * 62;
    const offsets: [number, number][] = [
      [fwdX, fwdY],
      [0, 56],
      [0, -56],
      [56, 0],
      [-56, 0],
      [50, 50],
      [-50, -50],
    ];
    let lastReason = 'No valid turf near hero';
    for (const [ox, oy] of offsets) {
      const res = this.tryPlaceUnit(placeOwner, unitId, h2.x + ox, h2.y + oy);
      if (res.ok) return res;
      if (res.reason) lastReason = res.reason;
    }
    return { ok: false, reason: lastReason };
  }

  public handleTapAtScreenPoint(
    clientX: number,
    clientY: number,
    selectedUnitId: number | null
  ): { action: 'placed' | 'inspected' | 'cleared' | 'blocked'; message?: string } {
    if (this.winner) return { action: 'blocked' };
    const pt = this.screenToWorld2D(clientX, clientY);
    if (!pt) return { action: 'blocked' };

    let nearest: PlacedTower | null = null;
    let minD = 40;
    for (const t of this.towers) {
      if (!this.isSandbox && t.owner !== 1) continue;
      const d = Math.hypot(t.x - pt.x, t.y - pt.y);
      if (d < minD) {
        minD = d;
        nearest = t;
      }
    }
    if (nearest) {
      this.selectedTowerId = nearest.id;
      this.syncInspectRing();
      this.emitHud();
      return { action: 'inspected' };
    }

    if (selectedUnitId) {
      const placeOwner: 1 | 2 = this.isSandbox ? (pt.x >= this.map.worldWidth / 2 ? 2 : 1) : 1;
      const res = this.tryPlaceUnit(placeOwner, selectedUnitId, pt.x, pt.y);
      if (res.ok) {
        this.selectedTowerId = null;
        this.syncInspectRing();
        return { action: 'placed' };
      }
      this.selectedTowerId = null;
      this.syncInspectRing();
      this.emitHud();
      return { action: 'blocked', message: res.reason };
    }

    this.selectedTowerId = null;
    this.syncInspectRing();
    this.emitHud();
    return { action: 'cleared' };
  }

  public tryPlaceAtScreenPoint(
    owner: 1 | 2,
    unitId: number,
    clientX: number,
    clientY: number
  ): { ok: boolean; reason?: string } {
    const pt = this.screenToWorld2D(clientX, clientY);
    if (!pt) return { ok: false, reason: 'Off arena turf' };
    const resolvedOwner: 1 | 2 = this.isSandbox ? (pt.x >= this.map.worldWidth / 2 ? 2 : 1) : owner;
    return this.tryPlaceUnit(resolvedOwner, unitId, pt.x, pt.y);
  }

  public tryPlaceUnit(
    owner: 1 | 2,
    unitId: number,
    x: number,
    y: number,
    isRemoteReplay = false
  ): { ok: boolean; towerId?: string; reason?: string } {
    if (this.winner) return { ok: false, reason: 'Match finished' };
    const unit = UNIT_MAP[unitId];
    if (!unit) return { ok: false, reason: 'Unknown unit' };

    const effectiveOwner: 1 | 2 = this.isSandbox ? (x >= this.map.worldWidth / 2 ? 2 : 1) : owner;
    const cds = effectiveOwner === 1 ? this.cooldownsP1 : this.cooldownsP2;
    if (!isRemoteReplay && !this.isSandbox && (cds[unitId] || 0) > 0) {
      return { ok: false, reason: 'Unit cooling down' };
    }

    const ownerTowers = this.towers.filter((t) => t.owner === effectiveOwner);
    const sameCopies = ownerTowers.filter((t) => t.unitId === unitId).length;
    const counts = this.getTowerCounts(effectiveOwner);
    const capCheck = canPlaceUnitWithCaps(counts, unit, sameCopies, this.matchTime, this.isSandbox);
    if (!isRemoteReplay && !capCheck.allowed) {
      return { ok: false, reason: capCheck.reason };
    }

    const posCheck = isValidTurfPosition(this.map.id, effectiveOwner, x, y, ownerTowers, this.isSandbox);
    if (!isRemoteReplay && !posCheck.valid) {
      return { ok: false, reason: posCheck.reason };
    }

    const cost = this.isSandbox ? 0 : computeTowerPlacementCost(unit.cost, sameCopies);
    const dew = effectiveOwner === 1 ? this.p1Dew : this.p2Dew;
    if (!isRemoteReplay && !this.isSandbox && dew < cost) {
      return { ok: false, reason: `Need ${cost.toLocaleString()} Dew` };
    }

    if (effectiveOwner === 1) this.p1Dew -= cost;
    else this.p2Dew = Math.max(0, this.p2Dew - cost);

    const admin = this.getAdminSettings();
    const heroCdr =
      effectiveOwner === 1
        ? this.p1Hero.cooldownReduction || 0
        : this.isOnlinePvp
        ? this.p2Hero.cooldownReduction || 0
        : 0;
    const traitCdr =
      effectiveOwner === 1
        ? (this.p1Trait?.cooldownReduction || 0) * this.p1TraitMult
        : this.isOnlinePvp
        ? (this.p2Trait?.cooldownReduction || 0) * this.p2TraitMult
        : 0;
    const totalCdr = Math.min(0.65, heroCdr + traitCdr);
    cds[unitId] =
      this.isSandbox || (effectiveOwner === 1 && admin.instantCooldowns)
        ? 0
        : Math.max(0.5, unit.cooldown * (1 - totalCdr));

    const starLevel =
      effectiveOwner === 1
        ? this.config.p1UnitStars[String(unitId)] || (this.isSandbox ? 5 : 1)
        : this.isOnlinePvp
        ? this.p2UnitStars[String(unitId)] || 1
        : this.isSandbox
        ? 5
        : this.config.difficulty === 'nightmare'
        ? 3
        : 1;

    const mesh = buildTowerMesh(unit, effectiveOwner, 1, this.assets, null);
    mesh.position.set(this.to3DX(x), 0, this.to3DZ(y));
    if (effectiveOwner === 2) mesh.rotation.y = Math.PI;
    this.scene.add(mesh);

    const tower: PlacedTower = {
      id: `tw_${this.nextTowerId++}`,
      owner: effectiveOwner,
      unitId,
      starLevel,
      towerLevel: 1,
      hpLevel: 1,
      speedLevel: 1,
      summonerTrait: null,
      disruptedTimer: 0,
      priority: 'FIRST',
      totalSpent: cost,
      x,
      y,
      isFertile: posCheck.isFertile,
      fireTimer: 0.15,
      cycleTimer: unit.category === 'summoner' ? 0.5 : (unit.cycleSeconds || 5) * 0.6,
      healTimer: 0,
      squash: 0.35,
      barrelRecoil: 0,
      aimAngle: effectiveOwner === 1 ? 0 : Math.PI,
      mesh,
    };
    this.towers.push(tower);
    this.spawnBurst(this.to3DX(x), 0.45, this.to3DZ(y), unit.glowColor, 12);
    if (effectiveOwner === 1 || this.isSandbox) {
      soundEngine.playPlace();
      if (this.isOnlinePvp && !isRemoteReplay && this.config.onLocalMatchAction) {
        this.config.onLocalMatchAction({
          action: 'place',
          unitId,
          clientTowerId: tower.id,
          x,
          y,
          priority: tower.priority,
        });
      }
    }
    this.emitHud();
    return { ok: true, towerId: tower.id };
  }

  public inspectNearbyTower(): boolean {
    if (!this.nearbyTowerId) return false;
    this.selectedTowerId = this.nearbyTowerId;
    this.syncInspectRing();
    this.emitHud();
    return true;
  }

  public upgradeSelectedTower(): boolean {
    if (!this.selectedTowerId || this.winner) return false;
    return this.upgradeTowerById(this.selectedTowerId);
  }

  public upgradeSelectedTowerTrack(track: 'hp' | 'speed'): boolean {
    if (!this.selectedTowerId || this.winner) return false;
    return this.upgradeTowerTrack(this.selectedTowerId, track);
  }

  public buySelectedSummonerTrait(traitId: SummonerTraitId): boolean {
    if (!this.selectedTowerId || this.winner) return false;
    return this.buySummonerTrait(this.selectedTowerId, traitId);
  }

  public buySummonerTrait(towerId: string, traitId: SummonerTraitId): boolean {
    if (this.winner) return false;
    const t = this.towers.find((tw) => tw.id === towerId && (this.isSandbox || tw.owner === 1));
    if (!t || t.summonerTrait) return false;
    const unit = UNIT_MAP[t.unitId];
    if (!unit || unit.category !== 'summoner') return false;
    const traitDef = SUMMONER_TRAITS[traitId];
    if (!traitDef) return false;

    const cost = this.isSandbox ? 0 : SUMMONER_TRAIT_COST;
    if (!this.isSandbox && this.p1Dew < cost) return false;

    this.p1Dew -= cost;
    t.summonerTrait = traitId;
    t.totalSpent += cost;
    t.squash = 0.48;

    this.scene.remove(t.mesh);
    t.mesh = buildTowerMesh(unit, t.owner, t.towerLevel, this.assets, traitId);
    t.mesh.position.set(this.to3DX(t.x), 0, this.to3DZ(t.y));
    if (t.owner === 2) t.mesh.rotation.y = Math.PI;
    this.scene.add(t.mesh);

    soundEngine.playTraitUnlock();
    this.spawnShockwave(this.to3DX(t.x), this.to3DZ(t.y), 2.4, traitDef.accentHex);
    this.spawnBurst(this.to3DX(t.x), 0.95, this.to3DZ(t.y), traitDef.accentHex, 18);
    this.addFloatingText(
      this.to3DX(t.x),
      1.6,
      this.to3DZ(t.y),
      `${traitDef.name.toUpperCase()} MUTATION!`,
      traitDef.accentHex,
      true
    );
    if (this.isOnlinePvp && this.config.onLocalMatchAction) {
      this.config.onLocalMatchAction({
        action: 'buy_trait',
        unitId: encodeSummonerTraitIndex(traitId),
        clientTowerId: t.id,
        x: t.x,
        y: t.y,
        priority: t.priority,
      });
    }
    this.emitHud();
    return true;
  }

  public sellSelectedTower(): boolean {
    if (!this.selectedTowerId || this.winner) return false;
    return this.sellTowerById(this.selectedTowerId);
  }

  public cycleSelectedTowerPriority() {
    if (!this.selectedTowerId) return;
    const t = this.towers.find(
      (tw) => tw.id === this.selectedTowerId && (this.isSandbox || tw.owner === 1)
    );
    if (!t) return;
    const idx = PRIORITIES.indexOf(t.priority);
    t.priority = PRIORITIES[(idx + 1) % PRIORITIES.length];
    soundEngine.playUiTap();
    if (this.isOnlinePvp && this.config.onLocalMatchAction) {
      this.config.onLocalMatchAction({
        action: 'priority',
        unitId: t.unitId,
        clientTowerId: t.id,
        x: t.x,
        y: t.y,
        priority: t.priority,
      });
    }
    this.emitHud();
  }

  public clearSelection() {
    this.selectedTowerId = null;
    this.syncInspectRing();
    this.emitHud();
  }

  public focusTowerById(towerId: string): boolean {
    const t = this.towers.find((tw) => tw.id === towerId && (this.isSandbox || tw.owner === 1));
    if (!t) return false;
    this.selectedTowerId = t.id;
    this.syncInspectRing();
    this.emitHud();
    return true;
  }

  public upgradeTowerTrack(towerId: string, track: 'hp' | 'speed'): boolean {
    if (this.winner) return false;
    const t = this.towers.find((tw) => tw.id === towerId && (this.isSandbox || tw.owner === 1));
    if (!t) return false;
    const unit = UNIT_MAP[t.unitId];
    if (!unit || unit.category !== 'summoner') return false;
    const curLv = track === 'hp' ? t.hpLevel : t.speedLevel;
    const cost = this.isSandbox
      ? curLv >= 5
        ? null
        : 0
      : computeSummonerTrackUpgradeCost(unit.cost, curLv);
    if (cost === null || (!this.isSandbox && this.p1Dew < cost)) return false;

    this.p1Dew -= cost;
    if (track === 'hp') t.hpLevel += 1;
    else t.speedLevel += 1;
    t.towerLevel = Math.max(t.hpLevel, t.speedLevel);
    t.totalSpent += cost;
    t.squash = 0.42;

    this.scene.remove(t.mesh);
    t.mesh = buildTowerMesh(unit, t.owner, t.towerLevel, this.assets, t.summonerTrait);
    t.mesh.position.set(this.to3DX(t.x), 0, this.to3DZ(t.y));
    if (t.owner === 2) t.mesh.rotation.y = Math.PI;
    this.scene.add(t.mesh);

    soundEngine.playUpgrade();
    const accent = track === 'hp' ? '#10B981' : '#38BDF8';
    this.spawnShockwave(this.to3DX(t.x), this.to3DZ(t.y), 1.9, accent);
    this.spawnBurst(this.to3DX(t.x), 0.85, this.to3DZ(t.y), accent, 14);
    this.addFloatingText(
      this.to3DX(t.x),
      1.45,
      this.to3DZ(t.y),
      track === 'hp' ? `HP LV.${t.hpLevel}!` : `SPD LV.${t.speedLevel}!`,
      accent,
      true
    );
    if (this.isOnlinePvp && this.config.onLocalMatchAction) {
      this.config.onLocalMatchAction({
        action: track === 'hp' ? 'upgrade_hp' : 'upgrade_speed',
        unitId: t.unitId,
        clientTowerId: t.id,
        x: t.x,
        y: t.y,
        priority: t.priority,
      });
    }
    if (this.selectedTowerId === t.id) this.syncInspectRing();
    this.emitHud();
    return true;
  }

  public upgradeTowerById(towerId: string): boolean {
    if (this.winner) return false;
    const t = this.towers.find((tw) => tw.id === towerId && (this.isSandbox || tw.owner === 1));
    if (!t) return false;
    const unit = UNIT_MAP[t.unitId];
    if (!unit) return false;
    if (unit.category === 'summoner') {
      return this.upgradeTowerTrack(towerId, t.hpLevel <= t.speedLevel ? 'hp' : 'speed');
    }
    const cost = this.isSandbox
      ? t.towerLevel >= 5
        ? null
        : 0
      : computeUpgradeCost(unit.cost, t.towerLevel);
    if (cost === null || (!this.isSandbox && this.p1Dew < cost)) return false;

    this.p1Dew -= cost;
    t.towerLevel += 1;
    t.totalSpent += cost;
    t.squash = 0.42;

    this.scene.remove(t.mesh);
    t.mesh = buildTowerMesh(unit, t.owner, t.towerLevel, this.assets, t.summonerTrait);
    t.mesh.position.set(this.to3DX(t.x), 0, this.to3DZ(t.y));
    if (t.owner === 2) t.mesh.rotation.y = Math.PI;
    this.scene.add(t.mesh);

    soundEngine.playUpgrade();
    this.spawnShockwave(this.to3DX(t.x), this.to3DZ(t.y), 1.9, '#F59E0B');
    this.spawnBurst(this.to3DX(t.x), 0.85, this.to3DZ(t.y), '#FDE047', 14);
    this.addFloatingText(this.to3DX(t.x), 1.45, this.to3DZ(t.y), `LV.${t.towerLevel}!`, '#F59E0B', true);
    if (this.isOnlinePvp && this.config.onLocalMatchAction) {
      this.config.onLocalMatchAction({
        action: 'upgrade',
        unitId: t.unitId,
        clientTowerId: t.id,
        x: t.x,
        y: t.y,
        priority: t.priority,
      });
    }
    if (this.selectedTowerId === t.id) this.syncInspectRing();
    this.emitHud();
    return true;
  }

  public sellTowerById(towerId: string): boolean {
    if (this.winner) return false;
    const idx = this.towers.findIndex(
      (tw) => tw.id === towerId && (this.isSandbox || tw.owner === 1)
    );
    if (idx === -1) return false;
    const t = this.towers[idx];
    const refund = this.isSandbox ? 0 : computeSellRefund(t.totalSpent);
    this.p1Dew += refund;
    this.p1DewEarned += refund;
    this.scene.remove(t.mesh);
    this.towers.splice(idx, 1);
    if (this.selectedTowerId === towerId) {
      this.selectedTowerId = null;
      this.syncInspectRing();
    }
    soundEngine.playSell();
    this.spawnBurst(this.to3DX(t.x), 0.55, this.to3DZ(t.y), '#FBBF24', 12);
    if (refund > 0) {
      this.addFloatingText(this.to3DX(t.x), 1.15, this.to3DZ(t.y), `+${refund}`, '#F59E0B', true);
    }
    if (this.isOnlinePvp && this.config.onLocalMatchAction) {
      this.config.onLocalMatchAction({
        action: 'sell',
        unitId: t.unitId,
        clientTowerId: t.id,
        x: t.x,
        y: t.y,
        priority: t.priority,
      });
    }
    this.emitHud();
    return true;
  }

  public upgradeAllAffordableTowers(): { upgraded: number; spent: number } {
    if (this.winner) return { upgraded: 0, spent: 0 };
    let upgraded = 0;
    let spent = 0;
    let madeProgress = true;
    while (madeProgress) {
      madeProgress = false;
      const candidates = this.towers
        .filter((t) => (this.isSandbox || t.owner === 1) && t.towerLevel < 5)
        .map((t) => {
          const u = UNIT_MAP[t.unitId];
          if (!u || u.category === 'summoner') return { t, u, cost: null as number | null };
          const cost = this.isSandbox ? 0 : computeUpgradeCost(u.cost, t.towerLevel);
          return { t, u, cost };
        })
        .filter(
          (x): x is { t: PlacedTower; u: UnitDef; cost: number } =>
            x.cost !== null && Boolean(x.u)
        )
        .sort((a, b) => a.cost - b.cost);

      for (const item of candidates) {
        if (this.isSandbox || this.p1Dew >= item.cost) {
          this.p1Dew -= item.cost;
          spent += item.cost;
          upgraded += 1;
          item.t.towerLevel += 1;
          item.t.totalSpent += item.cost;
          item.t.squash = 0.4;
          this.scene.remove(item.t.mesh);
          item.t.mesh = buildTowerMesh(item.u, item.t.owner, item.t.towerLevel, this.assets, item.t.summonerTrait);
          item.t.mesh.position.set(this.to3DX(item.t.x), 0, this.to3DZ(item.t.y));
          if (item.t.owner === 2) item.t.mesh.rotation.y = Math.PI;
          this.scene.add(item.t.mesh);
          this.spawnShockwave(this.to3DX(item.t.x), this.to3DZ(item.t.y), 1.6, '#F59E0B');
          madeProgress = true;
          break;
        }
      }
    }
    if (upgraded > 0) {
      soundEngine.playUpgrade();
      this.addFloatingText(this.heroPos.x, 2.3, this.heroPos.z, `UPGRADED ${upgraded}!`, '#F59E0B', true);
      if (this.isOnlinePvp && this.config.onLocalMatchAction) {
        this.config.onLocalMatchAction({
          action: 'upgrade_all',
          unitId: 0,
          clientTowerId: '',
          x: 0,
          y: 0,
          priority: 'FIRST',
        });
      }
      if (this.selectedTowerId) this.syncInspectRing();
      this.emitHud();
    }
    return { upgraded, spent };
  }

  // === ONLINE MULTIPLAYER SYNC HELPERS ===
  public setRemoteHeroPose(remoteHeroX: number, remoteHeroZ: number) {
    if (!this.isOnlinePvp) return;
    // Mirror opponent's local left-side pose onto our right turf
    this.remoteHeroTargetPos.set(
      THREE.MathUtils.clamp(-remoteHeroX, -52.0, 52.0),
      0,
      THREE.MathUtils.clamp(remoteHeroZ, -28.8, 28.8)
    );
  }

  public applyRemoteMatchAction(ev: MatchActionEvent) {
    if (!this.isOnlinePvp || this.winner) return;
    if (this.processedRemoteEventIds.has(ev.id)) return;
    this.processedRemoteEventIds.add(ev.id);

    if (ev.action === 'place') {
      const mx = this.map.worldWidth - ev.x;
      const my = ev.y;
      const res = this.tryPlaceUnit(2, ev.unitId, mx, my, true);
      if (res.ok && res.towerId && ev.clientTowerId) {
        this.remoteTowerIdMap.set(ev.clientTowerId, res.towerId);
      }
      return;
    }

    if (ev.action === 'upgrade' || ev.action === 'upgrade_hp' || ev.action === 'upgrade_speed') {
      const localId = this.remoteTowerIdMap.get(ev.clientTowerId);
      const t = localId ? this.towers.find((tw) => tw.id === localId && tw.owner === 2) : null;
      if (!t) return;
      const unit = UNIT_MAP[t.unitId];
      if (!unit) return;
      if (ev.action === 'upgrade_hp' || ev.action === 'upgrade_speed') {
        const curLv = ev.action === 'upgrade_hp' ? t.hpLevel : t.speedLevel;
        if (curLv >= 5) return;
        const cost = computeSummonerTrackUpgradeCost(unit.cost, curLv) || 0;
        this.p2Dew = Math.max(0, this.p2Dew - cost);
        if (ev.action === 'upgrade_hp') t.hpLevel += 1;
        else t.speedLevel += 1;
        t.towerLevel = Math.max(t.hpLevel, t.speedLevel);
        t.totalSpent += cost;
      } else {
        if (t.towerLevel >= 5) return;
        const cost = computeUpgradeCost(unit.cost, t.towerLevel) || 0;
        this.p2Dew = Math.max(0, this.p2Dew - cost);
        t.towerLevel += 1;
        t.totalSpent += cost;
      }
      t.squash = 0.4;
      this.scene.remove(t.mesh);
      t.mesh = buildTowerMesh(unit, 2, t.towerLevel, this.assets, t.summonerTrait);
      t.mesh.position.set(this.to3DX(t.x), 0, this.to3DZ(t.y));
      t.mesh.rotation.y = Math.PI;
      this.scene.add(t.mesh);
      this.spawnShockwave(this.to3DX(t.x), this.to3DZ(t.y), 1.8, '#FB7185');
      this.emitHud();
      return;
    }

    if (ev.action === 'buy_trait') {
      const localId = this.remoteTowerIdMap.get(ev.clientTowerId);
      const t = localId ? this.towers.find((tw) => tw.id === localId && tw.owner === 2) : null;
      const traitId = decodeSummonerTraitIndex(ev.unitId);
      if (!t || t.summonerTrait || !traitId) return;
      const unit = UNIT_MAP[t.unitId];
      if (!unit || unit.category !== 'summoner') return;
      t.summonerTrait = traitId;
      t.totalSpent += SUMMONER_TRAIT_COST;
      this.p2Dew = Math.max(0, this.p2Dew - SUMMONER_TRAIT_COST);
      t.squash = 0.45;
      this.scene.remove(t.mesh);
      t.mesh = buildTowerMesh(unit, 2, t.towerLevel, this.assets, traitId);
      t.mesh.position.set(this.to3DX(t.x), 0, this.to3DZ(t.y));
      t.mesh.rotation.y = Math.PI;
      this.scene.add(t.mesh);
      const traitDef = SUMMONER_TRAITS[traitId];
      this.spawnShockwave(this.to3DX(t.x), this.to3DZ(t.y), 2.3, traitDef.accentHex);
      this.emitHud();
      return;
    }

    if (ev.action === 'sell') {
      const localId = this.remoteTowerIdMap.get(ev.clientTowerId);
      const idx = localId ? this.towers.findIndex((tw) => tw.id === localId && tw.owner === 2) : -1;
      if (idx === -1) return;
      const t = this.towers[idx];
      this.p2Dew += computeSellRefund(t.totalSpent);
      this.scene.remove(t.mesh);
      this.towers.splice(idx, 1);
      this.remoteTowerIdMap.delete(ev.clientTowerId);
      this.spawnBurst(this.to3DX(t.x), 0.55, this.to3DZ(t.y), '#FB7185', 10);
      this.emitHud();
      return;
    }

    if (ev.action === 'priority') {
      const localId = this.remoteTowerIdMap.get(ev.clientTowerId);
      const t = localId ? this.towers.find((tw) => tw.id === localId && tw.owner === 2) : null;
      if (t) t.priority = ev.priority;
      return;
    }

    if (ev.action === 'upgrade_all') {
      let madeProgress = true;
      while (madeProgress) {
        madeProgress = false;
        const candidates = this.towers
          .filter((t) => t.owner === 2 && t.towerLevel < 5)
          .map((t) => {
            const u = UNIT_MAP[t.unitId];
            const cost = u ? computeUpgradeCost(u.cost, t.towerLevel) : null;
            return { t, u, cost };
          })
          .filter((x): x is { t: PlacedTower; u: UnitDef; cost: number } => x.cost !== null && Boolean(x.u))
          .sort((a, b) => a.cost - b.cost);

        for (const item of candidates) {
          if (this.p2Dew >= item.cost) {
            this.p2Dew -= item.cost;
            item.t.towerLevel += 1;
            item.t.totalSpent += item.cost;
            item.t.squash = 0.4;
            this.scene.remove(item.t.mesh);
            item.t.mesh = buildTowerMesh(item.u, 2, item.t.towerLevel, this.assets, item.t.summonerTrait);
            item.t.mesh.position.set(this.to3DX(item.t.x), 0, this.to3DZ(item.t.y));
            item.t.mesh.rotation.y = Math.PI;
            this.scene.add(item.t.mesh);
            this.spawnShockwave(this.to3DX(item.t.x), this.to3DZ(item.t.y), 1.5, '#FB7185');
            madeProgress = true;
            break;
          }
        }
      }
      this.emitHud();
      return;
    }

    if (ev.action === 'ability') {
      this.p2AbilityActiveLeft = this.p2Hero.activeDurationSec;
      this.spawnBurst(this.remoteHeroPos.x, 1.4, this.remoteHeroPos.z, this.p2Hero.accentColor, 18);
      this.spawnShockwave(this.remoteHeroPos.x, this.remoteHeroPos.z, 4.0, this.p2Hero.primaryColor);
      this.addFloatingText(
        this.remoteHeroPos.x,
        2.5,
        this.remoteHeroPos.z,
        `${this.p2Hero.activeSkillName.toUpperCase()}!`,
        '#FB7185',
        true
      );
      if (this.p2Hero.id === 'jm' && this.remoteTimeStopDomeMesh) {
        this.remoteTimeStopDomeMesh.visible = true;
      } else if (this.p2Hero.id === 'mikmik') {
        for (const t of this.towers) {
          if (t.owner === 2) {
            const u = UNIT_MAP[t.unitId];
            if (u?.category === 'summoner') {
              this.spawnBugFromUnit(2, u, t.starLevel, t.hpLevel, t.speedLevel, t.summonerTrait);
              this.spawnShockwave(this.to3DX(t.x), this.to3DZ(t.y), 1.4, '#A855F7');
            }
          }
        }
        for (const b of this.bugs) {
          if (b.owner === 2 && b.hp > 0) {
            b.hp = Math.round(b.hp * 1.35);
            b.maxHp = Math.max(b.maxHp, b.hp);
          }
        }
      }
      this.emitHud();
    }
  }

  public getMatchSyncState() {
    return {
      heroX: this.heroPos.x,
      heroZ: this.heroPos.z,
      p1Hp: Math.round(this.p1Hp),
      p2Hp: Math.round(this.p2Hp),
      winner: this.winner,
    };
  }

  public syncAuthoritativeHpFromHost(localTreeHp: number, remoteTreeHp: number) {
    if (!this.isOnlinePvp || this.winner) return;
    if (Math.abs(this.p1Hp - localTreeHp) > 25) {
      this.p1Hp = Math.max(0, Math.min(this.p1MaxHp, localTreeHp));
    }
    if (Math.abs(this.p2Hp - remoteTreeHp) > 25) {
      this.p2Hp = Math.max(0, Math.min(this.p2MaxHp, remoteTreeHp));
    }
  }

  public forceFinishFromRemote(winner: 1 | 2) {
    if (this.winner) return;
    this.winner = winner;
    this.emitHud();
    this.onMatchEnd(winner, this.buildHudSnapshot());
  }

  // === ADMIN HELPERS ===
  public adminAddDewdrops(amount = 10000) {
    this.p1Dew += amount;
    this.p1DewEarned += amount;
    soundEngine.playDewdropChime();
    this.addFloatingText(this.heroPos.x, 2.2, this.heroPos.z, `+${amount.toLocaleString()} DEW`, '#0EA5E9', true);
    this.emitHud();
  }

  public adminHealMotherTree() {
    this.p1Hp = this.p1MaxHp;
    soundEngine.playUpgrade();
    this.spawnShockwave(this.to3DX(this.map.p1TreePos.x), this.to3DZ(this.map.p1TreePos.y), 3.2, '#10B981');
    this.emitHud();
  }

  public adminKillEnemyBugs() {
    for (const b of this.bugs) {
      if (b.targetOwner === 1) b.hp = 0;
    }
    this.cleanupDeadBugs();
    this.emitHud();
  }

  public adminSpawnTestBossWave() {
    this.triggerMandatoryBossWave(this.bossWaveCount + 1);
    this.emitHud();
  }

  // === SIMULATION LOOP ===
  private startLoop() {
    this.lastTs = performance.now();
    const tick = () => {
      if (this.destroyed) return;
      const now = performance.now();
      const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
      this.lastTs = now;
      if (!this.paused) {
        this.step(rawDt);
        this.render();
      }
      this.scheduleNext(tick);
    };
    this.scheduleNext(tick);
  }

  private scheduleNext(cb: () => void) {
    if (this.destroyed) return;
    if (this.isSoftwareGl) {
      this.softTimerId = window.setTimeout(cb, 110);
    } else {
      this.rafId = requestAnimationFrame(cb);
    }
  }

  private step(rawDt: number) {
    const admin = this.getAdminSettings();
    const dt = rawDt * (admin.gameSpeed || 1);

    // Cutscene timer ticks in real time
    if (this.cutsceneKind) {
      this.cutsceneTimer -= rawDt;
      if (this.cutsceneTimer <= 0) {
        this.cutsceneKind = null;
        this.cutsceneTimer = 0;
        this.emitHud();
      }
    }

    // Update Hero Movement & Jump (always responsive in real time)
    this.updateHeroMovement(rawDt);

    // Smoothly damp camera & apply decaying trauma*trauma shake
    const aspect = this.camera.aspect || 1.77;
    const targetPose = this.getTargetCameraPose(aspect);
    const camK = this.cameraMode === 'roblox_3p' && !this.cutsceneKind ? 14 : 6;
    const alpha = 1 - Math.exp(-camK * rawDt);
    this.currentCamPos.lerp(targetPose.pos, alpha);
    this.currentLookAt.lerp(targetPose.lookAt, alpha);
    const prevFov = this.currentFov;
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetPose.fov, 8, rawDt);

    if (this.shakeTrauma > 0) {
      this.shakeTrauma = Math.max(0, this.shakeTrauma - rawDt * 1.9);
      const mag = this.shakeTrauma * this.shakeTrauma * 0.45;
      this.camera.position.set(
        this.currentCamPos.x + (Math.random() - 0.5) * mag,
        this.currentCamPos.y + (Math.random() - 0.5) * mag * 0.5,
        this.currentCamPos.z + (Math.random() - 0.5) * mag
      );
    } else {
      this.camera.position.copy(this.currentCamPos);
    }
    this.camera.lookAt(this.currentLookAt);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.01 || Math.abs(prevFov - this.currentFov) > 0.01) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Animate Environmental Landmarks & Portal
    if (this.portalGroup) {
      this.portalGroup.children[1].rotation.y += rawDt * 2.1;
      this.portalGroup.children[0].rotation.z += rawDt * 0.7;
    }
    if (this.windmillHub) {
      this.windmillHub.rotation.z += rawDt * 1.3;
    }
    for (let i = 0; i < this.floatingMonoliths.length; i++) {
      const m = this.floatingMonoliths[i];
      m.rotation.y += rawDt * 0.9;
      m.position.y = 2.4 + Math.sin(this.matchTime * 1.8 + i) * 0.25;
    }
    const g1 = this.p1TreeMesh?.userData.crownGem as THREE.Object3D | undefined;
    const g2 = this.p2TreeMesh?.userData.crownGem as THREE.Object3D | undefined;
    if (g1) g1.rotation.y += rawDt * 1.4;
    if (g2) g2.rotation.y -= rawDt * 1.4;

    if (this.p1TreeFlash > 0) this.p1TreeFlash = Math.max(0, this.p1TreeFlash - rawDt);
    if (this.p2TreeFlash > 0) this.p2TreeFlash = Math.max(0, this.p2TreeFlash - rawDt);

    if (this.winner) {
      this.matchTime += rawDt;
      this.updateVfx(rawDt);
      return;
    }

    // Hitstop pauses gameplay simulation briefly for tactile impact while VFX tick
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
      this.updateVfx(rawDt);
      return;
    }

    // Pause simulation wave progression during the 3s Intro Cutscene
    if (this.cutsceneKind === 'intro') {
      this.updateVfx(rawDt);
      return;
    }

    this.matchTime += dt;

    // Hero Ability Cooldown & Active Timers
    if (this.heroAbilityCd > 0) {
      this.heroAbilityCd = admin.instantCooldowns ? 0 : Math.max(0, this.heroAbilityCd - dt);
    }
    if (this.heroAbilityActiveLeft > 0) {
      this.heroAbilityActiveLeft = Math.max(0, this.heroAbilityActiveLeft - dt);
      if (this.heroAbilityActiveLeft <= 0) {
        this.timeStopDomeMesh.visible = false;
      }
    }
    if (this.timeStopDomeMesh.visible) {
      this.timeStopDomeMesh.rotation.z += rawDt * 0.85;
    }

    if (this.p2AbilityActiveLeft > 0) {
      this.p2AbilityActiveLeft = Math.max(0, this.p2AbilityActiveLeft - dt);
      if (this.p2AbilityActiveLeft <= 0 && this.remoteTimeStopDomeMesh) {
        this.remoteTimeStopDomeMesh.visible = false;
      }
    }
    if (this.remoteTimeStopDomeMesh?.visible) {
      this.remoteTimeStopDomeMesh.rotation.z -= rawDt * 0.85;
    }

    // Mandatory Symmetrical Boss Spawn (30s Stage 6 / 120s Standard)!
    if (this.matchTime >= this.nextBossAtSec) {
      this.nextBossAtSec += this.bossIntervalSec;
      this.triggerMandatoryBossWave(this.bossWaveCount + 1);
    }

    // Economy Phase Scaling
    const phase = getGamePhaseInfo(this.matchTime);
    if (phase.phase !== this.lastPhase) {
      this.lastPhase = phase.phase;
      if (phase.phase !== 'sprout') {
        soundEngine.playPhaseTransition(phase.phase as 'bloom' | 'overgrowth' | 'apex');
        this.addFloatingText(0, 2.5, 0, phase.label.toUpperCase(), '#F59E0B', true);
      }
      this.syncMusicToMatch();
    }

    const mult = admin.dewMultiplier || 1;
    const traitDewBonus = (this.p1Trait?.dewIncomeBonus || 0) * this.p1TraitMult;
    const heroDewBonus = this.p1Hero.dewIncomeBonus || 0;
    const permDewBonus = this.p1PermBonuses.dewIncomeBonus;
    const p1SumBonus = this.getOwnerSummonerPassiveDew(1);
    const p2SumBonus = this.getOwnerSummonerPassiveDew(2);
    const p1Gain =
      (phase.passiveDewPerSec + p1SumBonus) *
      (1 + this.p1Pet.dewIncomeBonus + traitDewBonus + heroDewBonus + permDewBonus) *
      mult *
      dt;
    const aiRateMult =
      this.config.aiDewMult ||
      (this.config.difficulty === 'nightmare' ? 1.28 : this.config.difficulty === 'easy' ? 0.9 : 1.05);
    let p2Gain = 0;
    if (this.isOnlinePvp) {
      const p2TraitDew = (this.p2Trait?.dewIncomeBonus || 0) * this.p2TraitMult;
      const p2HeroDew = this.p2Hero.dewIncomeBonus || 0;
      p2Gain =
        (phase.passiveDewPerSec + p2SumBonus) *
        (1 + this.p2Pet.dewIncomeBonus + p2TraitDew + p2HeroDew) *
        dt;
    } else if (!this.isSandbox) {
      p2Gain = (phase.passiveDewPerSec + p2SumBonus) * aiRateMult * mult * dt;
    }
    if (!this.isSandbox) {
      this.p1Dew += p1Gain;
      this.p2Dew += p2Gain;
      this.p1DewEarned += p1Gain;
    }

    // Pet regen every 10s
    if (this.p1Pet.treeRegenPer10s > 0) {
      this.petRegenTimer += dt;
      if (this.petRegenTimer >= 10) {
        this.petRegenTimer -= 10;
        this.p1Hp = Math.min(this.p1MaxHp, this.p1Hp + this.p1Pet.treeRegenPer10s);
        this.addFloatingText(
          this.to3DX(this.map.p1TreePos.x),
          3.4,
          this.to3DZ(this.map.p1TreePos.y),
          `+${this.p1Pet.treeRegenPer10s} HP`,
          '#10B981'
        );
      }
    }
    if (this.isOnlinePvp && this.p2Pet.treeRegenPer10s > 0) {
      this.p2PetRegenTimer += dt;
      if (this.p2PetRegenTimer >= 10) {
        this.p2PetRegenTimer -= 10;
        this.p2Hp = Math.min(this.p2MaxHp, this.p2Hp + this.p2Pet.treeRegenPer10s);
      }
    }

    for (const k of Object.keys(this.cooldownsP1)) {
      const id = Number(k);
      this.cooldownsP1[id] = admin.instantCooldowns ? 0 : Math.max(0, this.cooldownsP1[id] - dt);
    }
    for (const k of Object.keys(this.cooldownsP2)) {
      const id = Number(k);
      this.cooldownsP2[id] = Math.max(0, this.cooldownsP2[id] - dt);
    }

    if (this.config.mode === 'ai') {
      this.updateAi(dt);
    }
    this.updateTowers(dt);
    this.updateBugs(dt);
    this.updateProjectiles(dt);
    this.updatePuddles(dt);
    this.cleanupDeadBugs();
    this.updateVfx(dt);

    const w = checkMotherTreeVictory(this.p1Hp, this.p2Hp);
    if (w) {
      this.winner = w;
      this.emitHud();
      this.onMatchEnd(w, this.buildHudSnapshot());
      return;
    }

    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.14) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updateHeroMovement(rawDt: number) {
    let ix = this.moveVec.x;
    let iz = this.moveVec.y;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) iz -= 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) iz += 1;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) ix -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) ix += 1;

    const steerYaw = this.cameraMode === 'roblox_3p' ? this.robloxYaw : 0;
    const mom = stepMomentumVelocity(
      this.heroVx,
      this.heroVz,
      ix,
      iz,
      steerYaw,
      38,
      28,
      14.8,
      rawDt
    );
    this.heroVx = mom.vx;
    this.heroVz = mom.vz;

    const prevX = this.heroPos.x;
    const prevZ = this.heroPos.z;
    const resolved = resolveCircleObstacles(
      prevX + this.heroVx * rawDt,
      prevZ + this.heroVz * rawDt,
      0.72,
      this.arenaColliders,
      { minX: -52.0, maxX: 52.0, minZ: -28.8, maxZ: 28.8 }
    );
    this.heroPos.x = resolved.x;
    this.heroPos.z = resolved.z;

    const dx = resolved.x - prevX;
    const dz = resolved.z - prevZ;
    const movedDist = Math.hypot(dx, dz);
    if (resolved.hit && rawDt > 1e-4) {
      this.heroVx = THREE.MathUtils.clamp(dx / rawDt, -14.8, 14.8);
      this.heroVz = THREE.MathUtils.clamp(dz / rawDt, -14.8, 14.8);
    }

    const actualSpeed = rawDt > 1e-4 ? movedDist / rawDt : 0;
    if (movedDist > 0.002) {
      this.heroWalkDist += movedDist;
    }

    if (mom.targetYaw !== null) {
      let diff = mom.targetYaw - this.heroYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.heroYaw += diff * Math.min(1, rawDt * 12);
    }

    // Jump gravity & squash-and-stretch
    if (!this.heroGrounded) {
      this.heroVelY -= 21 * rawDt;
      this.heroPos.y += this.heroVelY * rawDt;
      if (this.heroPos.y <= 0) {
        this.heroPos.y = 0;
        this.heroVelY = 0;
        this.heroGrounded = true;
        this.heroJumpSquash = -0.22;
      }
    }
    this.heroJumpSquash = THREE.MathUtils.damp(this.heroJumpSquash, 0, 12, rawDt);

    this.heroMesh.position.copy(this.heroPos);
    this.heroMesh.rotation.y = this.heroYaw;
    const stretch = 1 + this.heroJumpSquash;
    const widen = 1 - this.heroJumpSquash * 0.55;
    this.heroMesh.scale.set(widen, stretch, widen);

    // Distance-synced limb swing
    const swing = actualSpeed > 0.35 && this.heroGrounded ? Math.sin(this.heroWalkDist * 2.2) * 0.65 : 0;
    const leftLeg = this.heroMesh.userData.leftLeg as THREE.Object3D | undefined;
    const rightLeg = this.heroMesh.userData.rightLeg as THREE.Object3D | undefined;
    const leftArm = this.heroMesh.userData.leftArm as THREE.Object3D | undefined;
    const rightArm = this.heroMesh.userData.rightArm as THREE.Object3D | undefined;
    if (leftLeg) leftLeg.rotation.x = swing;
    if (rightLeg) rightLeg.rotation.x = -swing;
    if (leftArm) leftArm.rotation.x = -swing * 0.8;
    if (rightArm) rightArm.rotation.x = -0.25 + swing * 0.8;

    // Companion Pet smoothly trails behind hero
    const desiredPetX = this.heroPos.x - Math.sin(this.heroYaw) * 1.15 - Math.cos(this.heroYaw) * 0.7;
    const desiredPetZ = this.heroPos.z - Math.cos(this.heroYaw) * 1.15 + Math.sin(this.heroYaw) * 0.7;
    const pAlpha = 1 - Math.exp(-6 * rawDt);
    this.heroPetMesh.position.x = THREE.MathUtils.lerp(this.heroPetMesh.position.x, desiredPetX, pAlpha);
    this.heroPetMesh.position.z = THREE.MathUtils.lerp(this.heroPetMesh.position.z, desiredPetZ, pAlpha);
    const pBody = this.heroPetMesh.userData.body as THREE.Object3D | undefined;
    if (pBody) pBody.position.y = Math.abs(Math.sin(this.matchTime * 4.2)) * 0.18;

    // Remote PvP or Walking AI Opponent Avatar & Pet movement
    if ((this.isOnlinePvp || this.config.mode === 'ai') && this.remoteHeroMesh) {
      const rDx = this.remoteHeroTargetPos.x - this.remoteHeroPos.x;
      const rDz = this.remoteHeroTargetPos.z - this.remoteHeroPos.z;
      const rDist = Math.hypot(rDx, rDz);

      if (this.config.mode === 'ai') {
        const moveSpd = 6.2;
        if (rDist > 0.14) {
          const step = Math.min(rDist, moveSpd * rawDt);
          this.remoteHeroPos.x += (rDx / rDist) * step;
          this.remoteHeroPos.z += (rDz / rDist) * step;
          this.remoteHeroWalkDist += step;
          const rTargetYaw = Math.atan2(rDx, rDz);
          let rDiff = rTargetYaw - this.remoteHeroYaw;
          while (rDiff > Math.PI) rDiff -= Math.PI * 2;
          while (rDiff < -Math.PI) rDiff += Math.PI * 2;
          this.remoteHeroYaw += rDiff * Math.min(1, rawDt * 11);
        }
        if (this.aiJumpY > 0 || this.aiJumpVy > 0) {
          this.aiJumpVy -= 21 * rawDt;
          this.aiJumpY += this.aiJumpVy * rawDt;
          if (this.aiJumpY <= 0) {
            this.aiJumpY = 0;
            this.aiJumpVy = 0;
          }
        }
        this.remoteHeroPos.y = this.aiJumpY;
      } else {
        const rAlpha = 1 - Math.exp(-8 * rawDt);
        this.remoteHeroPos.lerp(this.remoteHeroTargetPos, rAlpha);
        if (rDist > 0.08) {
          this.remoteHeroWalkDist += rDist * rAlpha;
          const rTargetYaw = Math.atan2(rDx, rDz);
          let rDiff = rTargetYaw - this.remoteHeroYaw;
          while (rDiff > Math.PI) rDiff -= Math.PI * 2;
          while (rDiff < -Math.PI) rDiff += Math.PI * 2;
          this.remoteHeroYaw += rDiff * Math.min(1, rawDt * 10);
        }
      }

      this.remoteHeroMesh.position.copy(this.remoteHeroPos);
      this.remoteHeroMesh.rotation.y = this.remoteHeroYaw;
      const isMoving = rDist > 0.16;
      const rSwing = isMoving ? Math.sin(this.remoteHeroWalkDist * 2.5) * 0.65 : 0;
      const rLL = this.remoteHeroMesh.userData.leftLeg as THREE.Object3D | undefined;
      const rRL = this.remoteHeroMesh.userData.rightLeg as THREE.Object3D | undefined;
      const rLA = this.remoteHeroMesh.userData.leftArm as THREE.Object3D | undefined;
      const rRA = this.remoteHeroMesh.userData.rightArm as THREE.Object3D | undefined;
      if (rLL) rLL.rotation.x = rSwing;
      if (rRL) rRL.rotation.x = -rSwing;
      if (rLA) rLA.rotation.x = isMoving ? -rSwing * 0.8 : Math.sin(this.matchTime * 2) * 0.08;
      if (rRA) rRA.rotation.x = isMoving ? -0.25 + rSwing * 0.8 : -0.3 + Math.sin(this.matchTime * 2) * 0.08;

      if (this.remotePetMesh) {
        const rpX = this.remoteHeroPos.x - Math.sin(this.remoteHeroYaw) * 1.15 - Math.cos(this.remoteHeroYaw) * 0.7;
        const rpZ = this.remoteHeroPos.z - Math.cos(this.remoteHeroYaw) * 1.15 + Math.sin(this.remoteHeroYaw) * 0.7;
        this.remotePetMesh.position.x = THREE.MathUtils.lerp(this.remotePetMesh.position.x, rpX, pAlpha);
        this.remotePetMesh.position.z = THREE.MathUtils.lerp(this.remotePetMesh.position.z, rpZ, pAlpha);
        const rpBody = this.remotePetMesh.userData.body as THREE.Object3D | undefined;
        if (rpBody) rpBody.position.y = Math.abs(Math.sin(this.matchTime * 4.2 + 1.2)) * 0.18;
      }
    }

    // Find nearest P1 tower within interaction range
    const h2 = this.from3D(this.heroPos.x, this.heroPos.z);
    let nearestId: string | null = null;
    let minD = 92;
    for (const t of this.towers) {
      if (t.owner !== 1) continue;
      const d = Math.hypot(t.x - h2.x, t.y - h2.y);
      if (d < minD) {
        minD = d;
        nearestId = t.id;
      }
    }
    this.nearbyTowerId = nearestId;
  }

  private triggerMandatoryBossWave(waveNum: number) {
    this.bossWaveCount = waveNum;
    const bossDef = getMandatoryBossForWave(waveNum);
    this.activeBossName = bossDef.title;

    const stage6Trait: SummonerTraitId | null =
      this.config.seasonStageNumber === 6
        ? (['armored', 'disruptor', 'swift'] as SummonerTraitId[])[(waveNum - 1) % 3]
        : null;

    // Spawn symmetrical Twin Bosses from Center Hive Rift onto BOTH P1 and P2 lanes!
    this.spawnCustomBug(1, bossDef.bug, 1, 1, 1, null, stage6Trait);
    this.spawnCustomBug(2, bossDef.bug, 1, 1);

    this.spawnBeamPillar(0, 0, bossDef.bug.accentColor);
    this.spawnShockwave(0, 0, 5.2, bossDef.bug.accentColor);
    this.triggerShake(0.55);
    soundEngine.playSummon(true);
    this.syncMusicToMatch();

    this.startCutscene(
      'boss',
      2.4,
      stage6Trait
        ? `APEX ${SUMMONER_TRAITS[stage6Trait].name.toUpperCase()} BOSS WAVE ${waveNum}`
        : `TWIN BOSS WAVE ${waveNum}`,
      `${bossDef.title} Erupting on BOTH Lanes!`,
      bossDef.bug.accentColor
    );
  }

  private findValidAiTurfSpot(unitId: number): { x: number; y: number } | null {
    const unit = UNIT_MAP[unitId];
    const p2Towers = this.towers.filter((t) => t.owner === 2);
    const candidateSpots: { x: number; y: number }[] = [];

    // 1. Prefer fertile zones first for farms and core plants
    for (const z of this.map.fertileZones) {
      if (z.owner === 2 && (unit?.category === 'farm' || unit?.category === 'plant')) {
        candidateSpots.push({ x: z.x, y: z.y });
      }
    }

    // 2. Strategic lane-side spots scaled to 1680x945 P2 turf
    const halfX = this.map.worldWidth / 2;
    const anchors: [number, number][] = [
      [halfX + 195, 360],
      [halfX + 340, 280],
      [halfX + 410, 610],
      [halfX + 240, 600],
      [halfX + 540, 340],
      [halfX + 540, 610],
      [halfX + 145, 195],
      [halfX + 165, 725],
      [halfX + 365, 472],
      [halfX + 485, 190],
      [halfX + 485, 745],
    ];
    for (const [ax, ay] of anchors) {
      candidateSpots.push({ x: ax + (Math.random() - 0.5) * 34, y: ay + (Math.random() - 0.5) * 34 });
    }

    for (const spot of candidateSpots) {
      if (isValidTurfPosition(this.map.id, 2, spot.x, spot.y, p2Towers).valid) {
        return spot;
      }
    }

    for (let tries = 0; tries < 28; tries++) {
      const rx = halfX + 60 + Math.random() * (halfX - 150);
      const ry = 85 + Math.random() * (this.map.worldHeight - 170);
      if (isValidTurfPosition(this.map.id, 2, rx, ry, p2Towers).valid) {
        return { x: rx, y: ry };
      }
    }
    return null;
  }

  private updateAi(dt: number) {
    const halfX = this.map.worldWidth / 2;
    // Active walking patrol around P2 turf between decisions
    this.aiPatrolTimer -= dt;
    if (this.aiPatrolTimer <= 0 && Math.hypot(this.remoteHeroTargetPos.x - this.remoteHeroPos.x, this.remoteHeroTargetPos.z - this.remoteHeroPos.z) < 0.6) {
      this.aiPatrolTimer = 2.4 + Math.random() * 1.8;
      const patrolX = halfX + 140 + Math.random() * (halfX - 310);
      const patrolY = 175 + Math.random() * (this.map.worldHeight - 350);
      this.remoteHeroTargetPos.set(this.to3DX(patrolX), 0, this.to3DZ(patrolY));
      if (Math.random() < 0.35 && this.aiJumpY <= 0.02) {
        this.aiJumpVy = 6.8;
      }
    }

    // AI Hero Active Skill Usage
    this.aiHeroAbilityCd -= dt;
    if (this.aiHeroAbilityCd <= 0 && this.matchTime >= 18) {
      this.aiHeroAbilityCd = this.p2Hero.activeCooldownSec + 6;
      this.p2AbilityActiveLeft = this.p2Hero.activeDurationSec;
      this.spawnBurst(this.remoteHeroPos.x, 1.4, this.remoteHeroPos.z, this.p2Hero.accentColor, 16);
      this.spawnShockwave(this.remoteHeroPos.x, this.remoteHeroPos.z, 3.6, this.p2Hero.primaryColor);
      this.addFloatingText(
        this.remoteHeroPos.x,
        2.5,
        this.remoteHeroPos.z,
        `FOE ${this.p2Hero.activeSkillName.toUpperCase()}!`,
        '#FB7185',
        true
      );
      if (this.p2Hero.id === 'jm' && this.remoteTimeStopDomeMesh) {
        this.remoteTimeStopDomeMesh.visible = true;
      } else if (this.p2Hero.id === 'mikmik') {
        for (const t of this.towers) {
          if (t.owner === 2) {
            const u = UNIT_MAP[t.unitId];
            if (u?.category === 'summoner') {
              this.spawnBugFromUnit(2, u, t.starLevel, t.hpLevel, t.speedLevel, t.summonerTrait);
            }
          }
        }
      }
    }

    this.aiTimer -= dt;
    if (this.aiTimer > 0) return;
    this.aiTimer =
      this.config.difficulty === 'nightmare' ? 1.35 : this.config.difficulty === 'normal' ? 1.85 : 2.35;

    const p1Towers = this.towers.filter((t) => t.owner === 1);
    const p2Towers = this.towers.filter((t) => t.owner === 2);
    const counts = this.getTowerCounts(2);

    // Non-campaign skirmish AI fallback random 5k trait purchase
    if (!this.config.seasonStageNumber && this.p2Dew >= SUMMONER_TRAIT_COST + 400) {
      const untraited = p2Towers.find(
        (t) => !t.summonerTrait && UNIT_MAP[t.unitId]?.category === 'summoner'
      );
      if (untraited) {
        const u = UNIT_MAP[untraited.unitId];
        if (u) {
          const traitOptions: SummonerTraitId[] = ['armored', 'disruptor', 'swift'];
          const chosen = traitOptions[Math.floor(Math.random() * traitOptions.length)];
          untraited.summonerTrait = chosen;
          untraited.totalSpent += SUMMONER_TRAIT_COST;
          this.p2Dew -= SUMMONER_TRAIT_COST;
          this.scene.remove(untraited.mesh);
          untraited.mesh = buildTowerMesh(u, 2, untraited.towerLevel, this.assets, chosen);
          untraited.mesh.position.set(this.to3DX(untraited.x), 0, this.to3DZ(untraited.y));
          untraited.mesh.rotation.y = Math.PI;
          this.scene.add(untraited.mesh);
          this.spawnShockwave(this.to3DX(untraited.x), this.to3DZ(untraited.y), 2.2, SUMMONER_TRAITS[chosen].accentHex);
          return;
        }
      }
    }

    const playerTelemetry = analyzePlayerBoardTelemetry(
      p1Towers.map((t) => ({ unitId: t.unitId, x: t.x, y: t.y }))
    );

    const plan = pickNextAiAction({
      deck: this.p2Deck,
      dew: this.p2Dew,
      matchTime: this.matchTime,
      cooldowns: this.cooldownsP2,
      counts,
      seasonStageNumber: this.config.seasonStageNumber,
      playerTelemetry,
      towers: p2Towers.map((t) => ({
        id: t.id,
        unitId: t.unitId,
        towerLevel: t.towerLevel,
        hpLevel: t.hpLevel,
        speedLevel: t.speedLevel,
        summonerTrait: t.summonerTrait,
        x: t.x,
        y: t.y,
        category: UNIT_MAP[t.unitId]?.category || 'plant',
      })),
    });
    if (!plan) return;

    if (plan.kind === 'buy_trait') {
      const t = this.towers.find((tw) => tw.id === plan.towerId && tw.owner === 2);
      const u = t ? UNIT_MAP[t.unitId] : null;
      if (t && u && !t.summonerTrait && this.p2Dew >= SUMMONER_TRAIT_COST) {
        this.p2Dew -= SUMMONER_TRAIT_COST;
        t.summonerTrait = plan.traitId;
        t.totalSpent += SUMMONER_TRAIT_COST;
        t.squash = 0.45;
        this.scene.remove(t.mesh);
        t.mesh = buildTowerMesh(u, 2, t.towerLevel, this.assets, plan.traitId);
        t.mesh.position.set(this.to3DX(t.x), 0, this.to3DZ(t.y));
        t.mesh.rotation.y = Math.PI;
        this.scene.add(t.mesh);
        this.spawnShockwave(
          this.to3DX(t.x),
          this.to3DZ(t.y),
          2.4,
          SUMMONER_TRAITS[plan.traitId].accentHex
        );
        this.addFloatingText(
          this.to3DX(t.x),
          1.7,
          this.to3DZ(t.y),
          `${SUMMONER_TRAITS[plan.traitId].name.toUpperCase()} COUNTER!`,
          SUMMONER_TRAITS[plan.traitId].accentHex,
          true
        );
      }
      return;
    }

    if (plan.kind === 'place') {
      const spot = this.findValidAiTurfSpot(plan.unitId);
      if (spot) {
        this.remoteHeroTargetPos.set(this.to3DX(spot.x) + 0.85, 0, this.to3DZ(spot.y) + 0.35);
        if (this.aiJumpY <= 0.02) this.aiJumpVy = 6.2;
        this.tryPlaceUnit(2, plan.unitId, spot.x, spot.y);
      }
      return;
    }

    if (plan.kind === 'upgrade' || plan.kind === 'upgrade_hp' || plan.kind === 'upgrade_speed') {
      const t = this.towers.find((tw) => tw.id === plan.towerId && tw.owner === 2);
      if (!t) return;
      const u = UNIT_MAP[t.unitId];
      if (!u) return;
      let cost: number | null = null;
      if (plan.kind === 'upgrade_hp') {
        cost = computeSummonerTrackUpgradeCost(u.cost, t.hpLevel);
        if (cost === null || this.p2Dew < cost) return;
        t.hpLevel += 1;
        t.towerLevel = Math.max(t.hpLevel, t.speedLevel);
      } else if (plan.kind === 'upgrade_speed') {
        cost = computeSummonerTrackUpgradeCost(u.cost, t.speedLevel);
        if (cost === null || this.p2Dew < cost) return;
        t.speedLevel += 1;
        t.towerLevel = Math.max(t.hpLevel, t.speedLevel);
      } else {
        cost = computeUpgradeCost(u.cost, t.towerLevel);
        if (cost === null || this.p2Dew < cost) return;
        t.towerLevel += 1;
      }
      this.remoteHeroTargetPos.set(this.to3DX(t.x) + 0.85, 0, this.to3DZ(t.y) + 0.35);
      this.p2Dew -= cost;
      t.totalSpent += cost;
      t.squash = 0.4;
      this.scene.remove(t.mesh);
      t.mesh = buildTowerMesh(u, 2, t.towerLevel, this.assets, t.summonerTrait);
      t.mesh.position.set(this.to3DX(t.x), 0, this.to3DZ(t.y));
      t.mesh.rotation.y = Math.PI;
      this.scene.add(t.mesh);
      this.spawnShockwave(this.to3DX(t.x), this.to3DZ(t.y), 1.8, '#FB7185');
      this.spawnBurst(this.to3DX(t.x), 0.85, this.to3DZ(t.y), '#FDA4AF', 10);
    }
  }

  private getTowerAuraBuffs(t: PlacedTower): {
    speedAura: number;
    damageAura: number;
    critAura: number;
    rangeAura: number;
  } {
    let speedAura = 0;
    let damageAura = 0;
    let critAura = 0;
    let rangeAura = 0;
    for (const other of this.towers) {
      if (other.owner !== t.owner || other.id === t.id) continue;
      const ou = UNIT_MAP[other.unitId];
      if (!ou) continue;
      const { powerMult, rangeMult } = computeLevelMultiplier(other.towerLevel);
      const auraRadius = (ou.auraRadius || ou.range || 180) * WORLD_RANGE_SCALE * rangeMult;
      if (Math.hypot(other.x - t.x, other.y - t.y) > auraRadius) continue;
      const lvBoost = 1 + (other.towerLevel - 1) * 0.14;
      if (ou.speedAuraBonus) speedAura = Math.max(speedAura, ou.speedAuraBonus * lvBoost);
      if (ou.damageAuraBonus) damageAura = Math.max(damageAura, ou.damageAuraBonus * lvBoost);
      if (ou.critAuraBonus) critAura = Math.max(critAura, ou.critAuraBonus * (1 + (other.towerLevel - 1) * 0.08));
      if (ou.rangeAuraBonus) rangeAura = Math.max(rangeAura, ou.rangeAuraBonus * (1 + (other.towerLevel - 1) * 0.08));
      void powerMult;
    }
    return { speedAura, damageAura, critAura, rangeAura };
  }

  private updateTowers(dt: number) {
    const admin = this.getAdminSettings();
    const dewMult = admin.dewMultiplier || 1;
    const raizelOverdriveP1 =
      this.p1Hero.id === 'raizel' && this.heroAbilityActiveLeft > 0 ? 1.85 : 1;
    const raizelOverdriveP2 =
      (this.isOnlinePvp || this.config.mode === 'ai') && this.p2Hero.id === 'raizel' && this.p2AbilityActiveLeft > 0
        ? 1.85
        : 1;

    for (const t of this.towers) {
      const unit = UNIT_MAP[t.unitId];
      if (!unit) continue;

      if (t.squash > 0) {
        t.squash = Math.max(0, t.squash - dt * 2.8);
        const baseS = 1 + (t.towerLevel - 1) * 0.065;
        t.mesh.scale.set(
          baseS * (1 + t.squash * 0.28),
          baseS * (1 - t.squash * 0.22),
          baseS * (1 + t.squash * 0.28)
        );
      }

      if (t.barrelRecoil > 0) {
        t.barrelRecoil = Math.max(0, t.barrelRecoil - dt * 4.5);
        const barrel = t.mesh.userData.barrel as THREE.Object3D | undefined;
        if (barrel) barrel.position.x = -t.barrelRecoil * 0.16;
      }

      // Per-unit idle procedural animations (rotating petals, bobbing crystal orbs, pulsing aura rings)
      const petals = t.mesh.userData.petals as THREE.Object3D | undefined;
      if (petals) {
        petals.rotation.y += dt * (unit.category === 'support' ? 1.4 : 1.1);
      }
      const orb = t.mesh.userData.orb as THREE.Object3D | undefined;
      if (orb) {
        orb.rotation.y += dt * 2.2;
        orb.position.y += Math.sin(this.matchTime * 4 + Number(t.unitId)) * 0.0018;
      }
      const auraRing = t.mesh.userData.auraRing as THREE.Object3D | undefined;
      if (auraRing) {
        const pulse = 1.28 + Math.sin(this.matchTime * 3.5 + t.x * 0.05) * 0.16;
        auraRing.scale.setScalar(pulse);
        auraRing.rotation.z += dt * 0.9;
      }

      const { powerMult, rateMult, rangeMult } = computeLevelMultiplier(t.towerLevel);
      const tileBonus = computeTileBonus(this.map.id, t.isFertile, unit.category);
      const hasLoadout = t.owner === 1 || this.isOnlinePvp || this.config.mode === 'ai';
      const ownerHero = t.owner === 1 ? this.p1Hero : this.p2Hero;
      const ownerPet = t.owner === 1 ? this.p1Pet : this.p2Pet;
      const ownerTrait = t.owner === 1 ? this.p1Trait : this.p2Trait;
      const ownerTraitMult = t.owner === 1 ? this.p1TraitMult : this.p2TraitMult;

      if (unit.category === 'farm') {
        t.cycleTimer += dt;
        const cycle = unit.cycleSeconds || 5;
        if (t.cycleTimer >= cycle) {
          t.cycleTimer -= cycle;
          const traitDew = hasLoadout ? (ownerTrait?.dewIncomeBonus || 0) * ownerTraitMult : 0;
          const heroDew = hasLoadout ? ownerHero.dewIncomeBonus || 0 : 0;
          const permDew = t.owner === 1 ? this.p1PermBonuses.dewIncomeBonus : 0;
          const ascTier = t.owner === 1 ? this.p1UnitAscensions[String(t.unitId)] || 0 : 0;
          const petBonus = hasLoadout ? 1 + ownerPet.dewIncomeBonus + traitDew + heroDew + permDew : 1;
          const gain = Math.round(
            applyAscensionBonus(
              applyStarScaling(unit.dewPerCycle || 65, t.starLevel),
              ascTier
            ) *
              powerMult *
              tileBonus.dewYieldMult *
              petBonus *
              (t.owner === 1 ? dewMult : 1)
          );
          if (t.owner === 1) {
            this.p1Dew += gain;
            this.p1DewEarned += gain;
            soundEngine.playDewdropChime();
          } else {
            this.p2Dew += gain;
          }
          t.squash = 0.34;
          this.spawnShockwave(this.to3DX(t.x), this.to3DZ(t.y), 1.6, '#F59E0B');
          this.spawnBurst(this.to3DX(t.x), 0.85, this.to3DZ(t.y), '#FDE047', 8);
          this.addFloatingText(this.to3DX(t.x), 1.25, this.to3DZ(t.y), `+${gain}`, '#F59E0B', true);
        }
      } else if (unit.category === 'support') {
        if (unit.treeHealPerCycle) {
          t.healTimer += dt;
          if (t.healTimer >= 10) {
            t.healTimer -= 10;
            const healAmt = Math.round(unit.treeHealPerCycle * powerMult);
            if (t.owner === 1) this.p1Hp = Math.min(this.p1MaxHp, this.p1Hp + healAmt);
            else this.p2Hp = Math.min(this.p2MaxHp, this.p2Hp + healAmt);
            this.addFloatingText(this.to3DX(t.x), 1.4, this.to3DZ(t.y), `+${healAmt} TREE`, '#10B981');
          }
        }
        // Enemy slow pulse & harmonic wave
        t.cycleTimer -= dt;
        if (t.cycleTimer <= 0) {
          t.cycleTimer = 1.8;
          const auraR = (unit.auraRadius || unit.range || 180) * rangeMult * WORLD_RANGE_SCALE;
          if (unit.enemySlowAura) {
            for (const b of this.bugs) {
              if (b.hp > 0 && b.targetOwner === t.owner && Math.hypot(b.x - t.x, b.y - t.y) <= auraR) {
                b.slowTimer = Math.max(b.slowTimer, 1.9);
                b.slowMult = Math.min(b.slowMult, Math.max(0.45, 1 - unit.enemySlowAura));
              }
            }
          }
          this.spawnShockwave(this.to3DX(t.x), this.to3DZ(t.y), Math.min(3.8, auraR * WORLD_SCALE * 0.55), unit.glowColor);
        }
      } else if (unit.category === 'summoner') {
        const trackMult = computeSummonerTrackMultipliers(t.hpLevel, t.speedLevel);
        const traitSummon = hasLoadout ? (ownerTrait?.summonRateBonus || 0) * ownerTraitMult : 0;
        const heroSummon = hasLoadout ? ownerHero.summonRateBonus || 0 : 0;
        const permSummon = t.owner === 1 ? this.p1PermBonuses.summonRateBonus : 0;
        const sumRate = trackMult.spawnRateMult * (1 + traitSummon + heroSummon + permSummon);
        t.cycleTimer -= dt * sumRate;
        if (t.cycleTimer <= 0) {
          t.cycleTimer = unit.spawnInterval || 4.0;
          this.spawnBugFromUnit(t.owner, unit, t.starLevel, t.hpLevel, t.speedLevel, t.summonerTrait);
          t.squash = 0.32;
          this.spawnBurst(this.to3DX(t.x), 0.5, this.to3DZ(t.y), unit.glowColor, 6);
        }
      } else if (unit.category === 'plant') {
        if (unit.treeHealPerCycle) {
          t.healTimer += dt;
          if (t.healTimer >= 10) {
            t.healTimer -= 10;
            if (t.owner === 1) {
              this.p1Hp = Math.min(this.p1MaxHp, this.p1Hp + unit.treeHealPerCycle);
            } else {
              this.p2Hp = Math.min(this.p2MaxHp, this.p2Hp + unit.treeHealPerCycle);
            }
            this.addFloatingText(
              this.to3DX(t.x),
              1.4,
              this.to3DZ(t.y),
              `+${unit.treeHealPerCycle} TREE`,
              '#10B981'
            );
          }
        }

        const head = t.mesh.userData.head as THREE.Object3D | undefined;
        if (t.disruptedTimer > 0) {
          t.disruptedTimer = Math.max(0, t.disruptedTimer - dt);
          t.fireTimer = Math.max(t.fireTimer, 0.08);
          if (head) head.rotation.z = Math.sin(this.matchTime * 24) * 0.14;
          continue;
        } else if (head && head.rotation.z !== 0) {
          head.rotation.z = 0;
        }

        const auraBuffs = this.getTowerAuraBuffs(t);
        const petSpd = hasLoadout ? ownerPet.plantSpeedBonus : 0;
        const traitSpd = hasLoadout ? (ownerTrait?.plantSpeedBonus || 0) * ownerTraitMult : 0;
        const heroSpd = hasLoadout ? ownerHero.plantSpeedBonus || 0 : 0;
        const ovRate = t.owner === 1 ? raizelOverdriveP1 : raizelOverdriveP2;

        const effectiveRate =
          (unit.fireRate || 1) *
          rateMult *
          tileBonus.attackSpeedMult *
          (1 + auraBuffs.speedAura + petSpd + traitSpd + heroSpd) *
          ovRate;

        t.fireTimer -= dt;
        const traitRange = hasLoadout ? 1 + (ownerTrait?.plantRangeBonus || 0) * ownerTraitMult : 1;
        const range = (unit.range || 185) * rangeMult * traitRange * (1 + auraBuffs.rangeAura) * WORLD_RANGE_SCALE;

        if (t.fireTimer <= 0) {
          const target = this.pickTargetBug(t, unit, range);
          if (target) {
            t.fireTimer = 1 / Math.max(0.15, effectiveRate);
            t.barrelRecoil = 1.0;
            this.firePlantAt(t, unit, target, powerMult, auraBuffs);
          } else {
            t.fireTimer = 0.08;
          }
        }
      }
    }
  }

  private pickTargetBug(t: PlacedTower, unit: UnitDef, range: number): ActiveBug | null {
    let best: ActiveBug | null = null;
    let bestScore = -Infinity;
    for (const b of this.bugs) {
      if (b.hp <= 0 || b.targetOwner !== t.owner) continue;
      if (!canPlantHitLayer(unit.hitsLayers, b.currentLayer)) continue;
      const dist = Math.hypot(b.x - t.x, b.y - t.y);
      if (dist > range) continue;
      let score = 0;
      if (t.priority === 'FIRST') score = b.totalProgress;
      else if (t.priority === 'STRONG') score = b.hp + b.totalProgress * 0.001;
      else if (t.priority === 'CLOSE') score = -dist;
      else score = (b.currentLayer === 'ground' ? 0 : 10000) + b.totalProgress;
      if (score > bestScore) {
        bestScore = score;
        best = b;
      }
    }
    return best;
  }

  private firePlantAt(
    t: PlacedTower,
    unit: UnitDef,
    target: ActiveBug,
    powerMult: number,
    auraBuffs: { damageAura: number; critAura: number } = { damageAura: 0, critAura: 0 }
  ) {
    const ascTier = t.owner === 1 ? this.p1UnitAscensions[String(t.unitId)] || 0 : 0;
    const permDmgBonus = t.owner === 1 ? this.p1PermBonuses.plantDamageBonus : 0;
    let dmg =
      applyAscensionBonus(applyStarScaling(unit.damage || 24, t.starLevel), ascTier) *
      powerMult *
      (1 + auraBuffs.damageAura + permDmgBonus);
    let isCrit = false;

    if (t.owner === 1 || this.isOnlinePvp || this.config.mode === 'ai') {
      const ownerHero = t.owner === 1 ? this.p1Hero : this.p2Hero;
      const ownerPet = t.owner === 1 ? this.p1Pet : this.p2Pet;
      const ownerTrait = t.owner === 1 ? this.p1Trait : this.p2Trait;
      const ownerTraitMult = t.owner === 1 ? this.p1TraitMult : this.p2TraitMult;
      const abLeft = t.owner === 1 ? this.heroAbilityActiveLeft : this.p2AbilityActiveLeft;

      const raizelOvDmg = ownerHero.id === 'raizel' && abLeft > 0 ? 1.4 : 1;
      dmg *=
        (1 + (ownerTrait?.plantDamageBonus || 0) * ownerTraitMult + (ownerHero.plantDamageBonus || 0)) *
        raizelOvDmg;

      if (target.currentLayer === 'airborne') {
        dmg *= 1 + ownerPet.airborneDamageBonus + (ownerTrait?.airborneDamageBonus || 0) * ownerTraitMult;
      }
      if (target.currentLayer === 'underground') {
        dmg *= 1 + (ownerTrait?.undergroundDamageBonus || 0) * ownerTraitMult;
      }

      const critChance =
        (ownerTrait?.critChance || 0) * ownerTraitMult +
        (ownerHero.critChance || 0) +
        auraBuffs.critAura;
      if (critChance > 0 && Math.random() < critChance) {
        isCrit = true;
        dmg *= ownerTrait?.critMult || 1.7;
      }
    }

    dmg = Math.round(dmg);
    t.squash = 0.36;
    const dx = target.x - t.x;
    const dy = target.y - t.y;
    const head = t.mesh.userData.head as THREE.Object3D | undefined;
    if (head) {
      const worldHeadRot = -Math.atan2(dy, dx);
      head.rotation.y = t.owner === 2 ? worldHeadRot - Math.PI : worldHeadRot;
    }

    this.spawnBurst(
      this.to3DX(t.x),
      0.78,
      this.to3DZ(t.y),
      isCrit ? '#FDE047' : unit.glowColor,
      isCrit ? 8 : 4
    );

    const behavior = unit.behavior || 'projectile';
    const hits = unit.hitsLayers || ['ground'];
    const splashScale =
      t.owner === 1 ? 1 + (this.p1Trait?.splashRadiusBonus || 0) * this.p1TraitMult : 1;

    if (behavior === 'radial_thorns' || behavior === 'seismic_slam' || behavior === 'sonar_pulse') {
      const rad = (unit.splashRadius || unit.range || 150) * splashScale * WORLD_RANGE_SCALE;
      this.spawnShockwave(this.to3DX(t.x), this.to3DZ(t.y), rad * WORLD_SCALE, unit.glowColor);
      if (behavior === 'seismic_slam') this.triggerShake(0.2);
      const splashPool = this.bugs.filter((b) => b.hp > 0 && b.targetOwner === t.owner);
      const cap = behavior === 'seismic_slam' ? SPLASH_MAX_TARGETS : SPLASH_DEFAULT_MAX_TARGETS;
      const splashHits = selectSplashTargets(splashPool, t.x, t.y, rad, target.id, cap);
      for (const hit of splashHits) {
        const hitDmg = computeSplashHitDamage(dmg, hit.isPrimary, hit.bug.summonerTrait);
        this.damageBug(hit.bug, hitDmg, t.owner, isCrit && hit.isPrimary);
      }
      if (t.owner === 1) soundEngine.playPlantShoot(unit.id);
      return;
    }

    if (
      behavior === 'railgun_laser' ||
      behavior === 'prism_chain' ||
      behavior === 'tesla_fork' ||
      behavior === 'solar_orbital' ||
      behavior === 'yggdrasil_barrage'
    ) {
      if (behavior === 'solar_orbital' || behavior === 'yggdrasil_barrage') {
        this.spawnBeamPillar(this.to3DX(target.x), this.to3DZ(target.y), unit.glowColor);
        const spl = (unit.splashRadius || 85) * splashScale * WORLD_RANGE_SCALE;
        this.spawnShockwave(
          this.to3DX(target.x),
          this.to3DZ(target.y),
          spl * WORLD_SCALE,
          unit.glowColor
        );
        this.triggerShake(0.24);
        const splashPool = this.bugs.filter((b) => b.hp > 0 && b.targetOwner === t.owner);
        const splashHits = selectSplashTargets(
          splashPool,
          target.x,
          target.y,
          spl,
          target.id,
          SPLASH_MAX_TARGETS
        );
        for (const hit of splashHits) {
          const hitDmg = computeSplashHitDamage(dmg, hit.isPrimary, hit.bug.summonerTrait);
          this.damageBug(hit.bug, hitDmg, t.owner, isCrit && hit.isPrimary);
        }
      } else {
        this.damageBug(target, dmg, t.owner, isCrit);
        this.spawnBeamLine(
          this.to3DX(t.x),
          0.85,
          this.to3DZ(t.y),
          this.to3DX(target.x),
          target.currentLayer === 'airborne' ? 2.15 : 0.35,
          this.to3DZ(target.y),
          unit.glowColor
        );
        this.spawnBurst(
          this.to3DX(target.x),
          target.currentLayer === 'airborne' ? 2.15 : 0.4,
          this.to3DZ(target.y),
          unit.glowColor,
          8
        );
        if (behavior === 'prism_chain' || behavior === 'tesla_fork') {
          let chains = 0;
          for (const b of this.bugs) {
            if (chains >= 2) break;
            if (
              b.id !== target.id &&
              b.hp > 0 &&
              b.targetOwner === t.owner &&
              canPlantHitLayer(hits, b.currentLayer)
            ) {
              if (Math.hypot(b.x - target.x, b.y - target.y) <= 155 * WORLD_RANGE_SCALE) {
                this.damageBug(b, Math.round(dmg * 0.72), t.owner, isCrit);
                this.spawnBeamLine(
                  this.to3DX(target.x),
                  0.45,
                  this.to3DZ(target.y),
                  this.to3DX(b.x),
                  0.45,
                  this.to3DZ(b.y),
                  unit.glowColor
                );
                chains++;
              }
            }
          }
        }
      }
      if (t.owner === 1) soundEngine.playPlantShoot(unit.id);
      return;
    }

    if (
      behavior === 'root_spikes' ||
      behavior === 'void_chomp' ||
      behavior === 'tectonic_boulder' ||
      behavior === 'flame_cone'
    ) {
      const spl = (unit.splashRadius || 56) * splashScale * WORLD_RANGE_SCALE;
      this.spawnShockwave(this.to3DX(target.x), this.to3DZ(target.y), spl * WORLD_SCALE, unit.glowColor);
      this.spawnBurst(this.to3DX(target.x), 0.45, this.to3DZ(target.y), unit.color, 12);
      if (behavior === 'tectonic_boulder') this.triggerShake(0.24);
      const splashPool = this.bugs.filter((b) => b.hp > 0 && b.targetOwner === t.owner);
      const splashHits = selectSplashTargets(
        splashPool,
        target.x,
        target.y,
        spl,
        target.id,
        SPLASH_DEFAULT_MAX_TARGETS
      );
      for (const hit of splashHits) {
        const hitDmg = computeSplashHitDamage(dmg, hit.isPrimary, hit.bug.summonerTrait);
        this.damageBug(hit.bug, hitDmg, t.owner, isCrit && hit.isPrimary);
      }
      if (t.owner === 1) soundEngine.playPlantShoot(unit.id);
      return;
    }

    // Projectiles (direct / lob / flak / acid / slow_goo)
    const p = this.projectiles.find((pr) => !pr.active);
    if (!p) return;
    const kind: ActiveProjectile['kind'] =
      behavior === 'splash_lob'
        ? 'lob'
        : behavior === 'flak_air'
        ? 'flak'
        : behavior === 'acid_puddle'
        ? 'acid'
        : behavior === 'spore_mortar'
        ? 'spore'
        : 'direct';

    p.active = true;
    p.owner = t.owner;
    p.x = t.x;
    p.y = t.y;
    p.zHeight = 0.78;
    p.targetBugId = target.id;
    p.targetX = target.x;
    p.targetY = target.y;
    p.damage = dmg;
    p.splashRadius = (unit.splashRadius || 0) * splashScale;
    p.slowAmount = unit.slowAmount || 0;
    p.hitsLayers = hits;
    p.color = isCrit ? '#FDE047' : unit.glowColor;
    p.kind = kind;
    p.life = 1.6;
    p.lobDuration = 0.42;
    p.lobProgress = 0;
    p.lobStartX = t.x;
    p.lobStartY = t.y;

    const dist = Math.max(1, Math.hypot(dx, dy));
    const speed = behavior === 'gatling' ? 760 : 540;
    p.vx = (dx / dist) * speed;
    p.vy = (dy / dist) * speed;
    p.vz = 0;

    p.mesh.material = getToyMaterial(p.color, { emissive: 0.78 });
    if (kind === 'direct') {
      p.mesh.scale.set(0.28, 0.16, 0.16);
      p.mesh.rotation.y = -Math.atan2(dy, dx);
    } else {
      p.mesh.scale.setScalar(0.26);
    }
    p.mesh.position.set(this.to3DX(p.x), p.zHeight, this.to3DZ(p.y));
    p.mesh.visible = true;
    if (t.owner === 1) soundEngine.playPlantShoot(unit.id);
  }

  private spawnBugFromUnit(
    summonerOwner: 1 | 2,
    unit: UnitDef,
    starLevel: number,
    hpLevel = 1,
    speedLevel = 1,
    summonerTrait: SummonerTraitId | null = null
  ) {
    if (!unit.bug) return;
    if (summonerOwner === 1 || unit.bug.isBoss) {
      soundEngine.playSummon(Boolean(unit.bug.isBoss));
    }
    if (unit.bug.isBoss) {
      this.triggerShake(0.35);
      const portalX = this.to3DX(this.map.worldWidth / 2 + (summonerOwner === 1 ? 80 : -80));
      this.spawnShockwave(portalX, 0, 2.8, unit.glowColor);
      this.addFloatingText(portalX, 2.1, 0, `${unit.bug.name.toUpperCase()}!`, '#F59E0B', true);
    }
    this.spawnCustomBug(summonerOwner, unit.bug, starLevel, hpLevel, speedLevel, unit, summonerTrait);
  }

  private spawnCustomBug(
    summonerOwner: 1 | 2,
    bugTpl: BugTemplate,
    starLevel: number,
    hpLevel = 1,
    speedLevel = 1,
    unit: UnitDef | null = null,
    summonerTrait: SummonerTraitId | null = null
  ) {
    const count = bugTpl.spawnCount || 1;
    const targetOwner: 1 | 2 = summonerOwner === 1 ? 2 : 1;
    const defPaths = targetOwner === 1 ? this.map.p1DefensePaths : this.map.p2DefensePaths;
    const hasSplit = defPaths.upper !== defPaths.lower;

    for (let i = 0; i < count; i++) {
      let path = defPaths.upper;
      if (bugTpl.layer === 'underground') {
        path = defPaths.underground;
      } else if (hasSplit && (this.nextBugId + i) % 2 === 1) {
        path = defPaths.lower;
      }

      const len = this.computePathLength(path);
      const trackMult = computeSummonerTrackMultipliers(hpLevel, speedLevel);
      const hasLoadout = summonerOwner === 1 || this.isOnlinePvp || this.config.mode === 'ai';
      const ownerHero = summonerOwner === 1 ? this.p1Hero : this.p2Hero;
      const ownerPet = summonerOwner === 1 ? this.p1Pet : this.p2Pet;
      const ownerTrait = summonerOwner === 1 ? this.p1Trait : this.p2Trait;
      const ownerTraitMult = summonerOwner === 1 ? this.p1TraitMult : this.p2TraitMult;
      const abLeft = summonerOwner === 1 ? this.heroAbilityActiveLeft : this.p2AbilityActiveLeft;

      const ascTier = summonerOwner === 1 && unit ? this.p1UnitAscensions[String(unit.id)] || 0 : 0;
      const permBugSpd = summonerOwner === 1 ? this.p1PermBonuses.bugSpeedBonus : 0;
      const traitBugHp = hasLoadout ? 1 + (ownerTrait?.bugHpBonus || 0) * ownerTraitMult : 1;
      const swarmBoostHp = hasLoadout && ownerHero.id === 'mikmik' && abLeft > 0 ? 1.35 : 1;
      const armorHpMult = summonerTrait === 'armored' ? ARMORED_HP_MULT : 1;
      const hp = Math.round(
        applyAscensionBonus(applyStarScaling(bugTpl.hp, starLevel), ascTier) *
          trackMult.hpMult *
          traitBugHp *
          swarmBoostHp *
          armorHpMult
      );

      const traitBugSpd = hasLoadout ? (ownerTrait?.bugSpeedBonus || 0) * ownerTraitMult : 0;
      const petSpeedMult = hasLoadout ? 1 + ownerPet.bugSpeedBonus + traitBugSpd + permBugSpd : 1;
      const swiftMult = summonerTrait === 'swift' ? SWIFT_SPEED_MULT : 1;
      const speed = bugTpl.speed * trackMult.bugSpeedMult * petSpeedMult * swiftMult;

      const mesh = buildBugMesh(bugTpl, this.assets, summonerTrait);
      const offset = (i - (count - 1) / 2) * 16;
      const sx = path[0].x + offset * 0.5;
      const sy = path[0].y + offset;
      mesh.position.set(this.to3DX(sx), 0, this.to3DZ(sy));
      this.scene.add(mesh);

      const bug: ActiveBug = {
        id: this.nextBugId++,
        owner: summonerOwner,
        targetOwner,
        unit,
        name: bugTpl.name,
        isBoss: Boolean(bugTpl.isBoss),
        shape: bugTpl.shape,
        summonerTrait,
        hp,
        maxHp: hp,
        speed,
        treeDamage: bugTpl.treeDamage,
        bountyDew: bugTpl.bountyDew,
        baseLayer: bugTpl.layer,
        hybridToLayer: bugTpl.hybridToLayer,
        currentLayer: bugTpl.layer,
        path,
        segIndex: 0,
        segProgress: 0,
        totalProgress: 0,
        totalPathLen: len,
        x: sx,
        y: sy,
        weaveSeed: Math.random() * 10,
        hitFlash: 0,
        erupted: false,
        slowTimer: 0,
        slowMult: 1,
        trailTimer: 0,
        mesh,
      };
      this.bugs.push(bug);
      if (summonerOwner === 1) this.p1BugsSummoned += 1;
    }
  }

  private computePathLength(pts: { x: number; y: number }[]): number {
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      total += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    }
    return Math.max(1, total);
  }

  private updateBugs(dt: number) {
    const timeStoppedP1Lane = this.p1Hero.id === 'jm' && this.heroAbilityActiveLeft > 0;
    const timeStoppedP2Lane =
      this.isOnlinePvp && this.p2Hero.id === 'jm' && this.p2AbilityActiveLeft > 0;
    const mikmikBoostP1Bugs =
      this.p1Hero.id === 'mikmik' && this.heroAbilityActiveLeft > 0 ? 1.65 : 1;
    const mikmikBoostP2Bugs =
      this.isOnlinePvp && this.p2Hero.id === 'mikmik' && this.p2AbilityActiveLeft > 0 ? 1.65 : 1;

    for (const b of this.bugs) {
      if (b.hp <= 0) continue;

      if (b.slowTimer > 0) {
        b.slowTimer -= dt;
        if (b.slowTimer <= 0) b.slowMult = 1;
      }

      // JM Time Stop freezes enemy bugs on target's defense lane!
      const isFrozen =
        (timeStoppedP1Lane && b.targetOwner === 1) || (timeStoppedP2Lane && b.targetOwner === 2);
      const swarmMult = b.owner === 1 ? mikmikBoostP1Bugs : mikmikBoostP2Bugs;
      let stepDist = isFrozen ? 0 : b.speed * b.slowMult * swarmMult * dt;

      while (stepDist > 0 && b.segIndex < b.path.length - 1) {
        const a = b.path[b.segIndex];
        const c = b.path[b.segIndex + 1];
        const segLen = Math.max(1, Math.hypot(c.x - a.x, c.y - a.y));
        const remaining = segLen * (1 - b.segProgress);
        if (stepDist >= remaining) {
          stepDist -= remaining;
          b.totalProgress += remaining;
          b.segIndex += 1;
          b.segProgress = 0;
        } else {
          b.segProgress += stepDist / segLen;
          b.totalProgress += stepDist;
          stepDist = 0;
        }
      }

      if (b.segIndex >= b.path.length - 1) {
        if (b.targetOwner === 1) {
          this.p1Hp = Math.max(0, this.p1Hp - b.treeDamage);
          this.p1TreeFlash = 0.25;
          this.triggerShake(0.32);
          soundEngine.playTreeDamage();
        } else {
          this.p2Hp = Math.max(0, this.p2Hp - b.treeDamage);
          this.p2TreeFlash = 0.25;
        }
        const tPos = b.targetOwner === 1 ? this.map.p1TreePos : this.map.p2TreePos;
        this.addFloatingText(this.to3DX(tPos.x), 3.0, this.to3DZ(tPos.y), `-${b.treeDamage}`, '#EF4444', true);
        this.spawnBurst(this.to3DX(tPos.x), 1.4, this.to3DZ(tPos.y), '#EF4444', 14);
        b.hp = 0;
        continue;
      }

      const a = b.path[b.segIndex];
      const c = b.path[b.segIndex + 1];
      b.x = a.x + (c.x - a.x) * b.segProgress;
      b.y = a.y + (c.y - a.y) * b.segProgress;

      const progress01 = b.totalProgress / b.totalPathLen;
      const nextLayer = computeEffectiveBugLayer(b.baseLayer, b.hybridToLayer, progress01);
      if (nextLayer !== b.currentLayer) {
        b.currentLayer = nextLayer;
        if (!b.erupted && nextLayer === 'airborne') {
          b.erupted = true;
          soundEngine.playErupt();
          this.spawnBurst(this.to3DX(b.x), 0.45, this.to3DZ(b.y), '#14B8A6', 14);
          this.spawnShockwave(this.to3DX(b.x), this.to3DZ(b.y), 1.8, '#5EEAD4');
          const subGroup = b.mesh.userData.subGroup as THREE.Group | undefined;
          const wingGroup = b.mesh.userData.wingGroup as THREE.Group | undefined;
          if (subGroup) subGroup.visible = false;
          if (wingGroup) wingGroup.visible = true;
        }
      }

      const weave =
        b.shape === 'firefly' && !isFrozen ? Math.sin(this.matchTime * 5 + b.weaveSeed) * 0.45 : 0;
      b.mesh.position.set(this.to3DX(b.x), 0, this.to3DZ(b.y) + weave);

      if (b.summonerTrait === 'swift' && !isFrozen) {
        b.trailTimer -= dt;
        if (b.trailTimer <= 0) {
          b.trailTimer = 0.085;
          const trailY = b.currentLayer === 'airborne' ? 2.15 : 0.35;
          this.spawnBurst(this.to3DX(b.x), trailY, this.to3DZ(b.y), '#38BDF8', 1);
        }
      }

      const body = b.mesh.userData.body as THREE.Group | undefined;
      if (body) {
        const heading = -Math.atan2(c.y - a.y, c.x - a.x);
        body.rotation.y = heading;
        if (b.currentLayer === 'airborne') {
          body.position.y = 2.15 + Math.sin(this.matchTime * 7 + b.weaveSeed) * 0.14;
        } else if (b.currentLayer === 'underground') {
          body.position.y = -0.22;
        } else {
          body.position.y = isFrozen ? 0 : Math.abs(Math.sin(this.matchTime * 11 + b.weaveSeed)) * 0.08;
        }
      }

      const wings = b.mesh.userData.wings as THREE.Mesh[] | undefined;
      if (wings && b.currentLayer === 'airborne' && !isFrozen) {
        const flap = Math.sin(this.matchTime * 28 + b.weaveSeed) * 0.55;
        wings[0].rotation.x = flap;
        wings[1].rotation.x = -flap;
      }

      const subGroup = b.mesh.userData.subGroup as THREE.Group | undefined;
      if (subGroup && b.currentLayer === 'underground' && !isFrozen) {
        subGroup.rotation.y += dt * 4.5;
      }

      if (b.hitFlash > 0) {
        b.hitFlash = Math.max(0, b.hitFlash - dt);
        const pulse = 1 + (b.hitFlash / 0.14) * 0.22;
        b.mesh.scale.setScalar(pulse);
      } else if (b.mesh.scale.x !== 1) {
        b.mesh.scale.setScalar(1);
      }
    }
  }

  private updateProjectiles(dt: number) {
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      if (p.kind !== 'direct') {
        p.lobProgress = Math.min(1, p.lobProgress + dt / p.lobDuration);
        p.x = p.lobStartX + (p.targetX - p.lobStartX) * p.lobProgress;
        p.y = p.lobStartY + (p.targetY - p.lobStartY) * p.lobProgress;
        const arc = Math.sin(p.lobProgress * Math.PI) * 2.6;
        p.zHeight = 0.5 + arc;
        p.mesh.position.set(this.to3DX(p.x), p.zHeight, this.to3DZ(p.y));
        p.mesh.rotation.x += dt * 10;
        p.mesh.rotation.z += dt * 8;
        if (Math.random() < 0.35) {
          this.spawnBurst(this.to3DX(p.x), p.zHeight, this.to3DZ(p.y), p.color, 1);
        }
        if (p.lobProgress >= 1) {
          this.detonateProjectile(p);
        }
        continue;
      }

      const target = p.targetBugId
        ? this.bugs.find((b) => b.id === p.targetBugId && b.hp > 0)
        : null;
      if (target) {
        const dx = target.x - p.x;
        const dy = target.y - p.y;
        const dist = Math.hypot(dx, dy);
        const speed = 580;
        if (dist < 22) {
          if (p.splashRadius > 0) {
            const rad = p.splashRadius * WORLD_RANGE_SCALE;
            this.spawnShockwave(this.to3DX(target.x), this.to3DZ(target.y), rad * WORLD_SCALE, p.color);
            const splashPool = this.bugs.filter((b) => b.hp > 0 && b.targetOwner === p.owner);
            const splashHits = selectSplashTargets(
              splashPool,
              target.x,
              target.y,
              rad,
              target.id,
              SPLASH_DEFAULT_MAX_TARGETS
            );
            for (const hit of splashHits) {
              const hitDmg = computeSplashHitDamage(p.damage, hit.isPrimary, hit.bug.summonerTrait);
              this.damageBug(hit.bug, hitDmg, p.owner);
              if (p.slowAmount > 0) {
                hit.bug.slowTimer = 2.2;
                hit.bug.slowMult = Math.max(0.45, 1 - p.slowAmount);
              }
            }
          } else {
            this.damageBug(target, p.damage, p.owner);
            if (p.slowAmount > 0) {
              target.slowTimer = 2.2;
              target.slowMult = Math.max(0.45, 1 - p.slowAmount);
            }
          }
          this.spawnBurst(this.to3DX(p.x), p.zHeight, this.to3DZ(p.y), p.color, 6);
          p.active = false;
          p.mesh.visible = false;
          continue;
        }
        p.vx = (dx / dist) * speed;
        p.vy = (dy / dist) * speed;
        const targetH = target.currentLayer === 'airborne' ? 2.1 : 0.45;
        p.zHeight = THREE.MathUtils.lerp(p.zHeight, targetH, dt * 8);
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.mesh.position.set(this.to3DX(p.x), p.zHeight, this.to3DZ(p.y));
    }
  }

  private detonateProjectile(p: ActiveProjectile) {
    p.active = false;
    p.mesh.visible = false;
    const rad = Math.max(36, p.splashRadius) * WORLD_RANGE_SCALE;
    this.spawnShockwave(this.to3DX(p.x), this.to3DZ(p.y), rad * WORLD_SCALE, p.color);
    this.spawnBurst(this.to3DX(p.x), 0.45, this.to3DZ(p.y), p.color, 10);

    const splashPool = this.bugs.filter((b) => b.hp > 0 && b.targetOwner === p.owner);
    const splashHits = selectSplashTargets(
      splashPool,
      p.x,
      p.y,
      rad,
      p.targetBugId,
      SPLASH_DEFAULT_MAX_TARGETS
    );
    for (const hit of splashHits) {
      const hitDmg = computeSplashHitDamage(p.damage, hit.isPrimary, hit.bug.summonerTrait);
      this.damageBug(hit.bug, hitDmg, p.owner);
      if (p.slowAmount > 0) {
        hit.bug.slowTimer = 2.0;
        hit.bug.slowMult = Math.max(0.45, 1 - p.slowAmount);
      }
    }

    if (p.kind === 'acid') {
      const m = new THREE.Mesh(
        this.assets.geo.disc1,
        getToyMaterial('#D946EF', { emissive: 0.45 })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(this.to3DX(p.x), 0.04, this.to3DZ(p.y));
      m.scale.setScalar(rad * WORLD_SCALE);
      this.scene.add(m);
      this.puddles.push({
        x: p.x,
        y: p.y,
        radius: rad,
        damagePerSec: Math.round(p.damage * 0.45),
        hitsLayers: p.hitsLayers,
        owner: p.owner,
        life: 3.2,
        tickTimer: 0.2,
        mesh: m,
      });
    }
  }

  private updatePuddles(dt: number) {
    for (let i = this.puddles.length - 1; i >= 0; i--) {
      const pd = this.puddles[i];
      pd.life -= dt;
      pd.tickTimer -= dt;
      if (pd.tickTimer <= 0) {
        pd.tickTimer = 0.5;
        const splashPool = this.bugs.filter((b) => b.hp > 0 && b.targetOwner === pd.owner);
        const splashHits = selectSplashTargets(
          splashPool,
          pd.x,
          pd.y,
          pd.radius,
          null,
          SPLASH_MAX_TARGETS
        );
        for (const hit of splashHits) {
          const tickDmg = computeSplashHitDamage(
            Math.round(pd.damagePerSec * 0.5),
            true,
            hit.bug.summonerTrait
          );
          this.damageBug(hit.bug, tickDmg, pd.owner);
        }
      }
      if (pd.life <= 0) {
        this.scene.remove(pd.mesh);
        this.puddles.splice(i, 1);
      }
    }
  }

  private damageBug(b: ActiveBug, dmg: number, attackerOwner: 1 | 2, isCrit = false) {
    if (b.hp <= 0) return;
    b.hp -= dmg;
    b.hitFlash = 0.14;
    if (attackerOwner === 1) this.p1DamageDealt += dmg;

    if (isCrit || dmg >= 180) {
      this.addFloatingText(
        this.to3DX(b.x),
        b.currentLayer === 'airborne' ? 2.6 : 0.9,
        this.to3DZ(b.y),
        isCrit ? `${dmg}!` : `${dmg}`,
        isCrit ? '#FDE047' : '#FFFFFF',
        isCrit
      );
    }

    if (b.hp <= 0) {
      const bountyMult =
        attackerOwner === 1
          ? 1 + (this.p1Trait?.bountyDewBonus || 0) * this.p1TraitMult
          : this.isOnlinePvp
          ? 1 + (this.p2Trait?.bountyDewBonus || 0) * this.p2TraitMult
          : 1;
      const bounty = Math.round(b.bountyDew * bountyMult);
      if (attackerOwner === 1) {
        this.p1Dew += bounty;
        this.p1DewEarned += bounty;
        this.p1Kills += 1;
        if (this.p1Trait?.vampiricHealEvery15Kills && this.p1Kills % 12 === 0) {
          const heal = Math.round(this.p1Trait.vampiricHealEvery15Kills * this.p1TraitMult);
          this.p1Hp = Math.min(this.p1MaxHp, this.p1Hp + heal);
          this.addFloatingText(this.to3DX(b.x), 1.4, this.to3DZ(b.y), `+${heal} HP`, '#10B981');
        }
      } else {
        this.p2Dew += bounty;
        if (this.isOnlinePvp) {
          this.p2Kills += 1;
          if (this.p2Trait?.vampiricHealEvery15Kills && this.p2Kills % 12 === 0) {
            const heal = Math.round(this.p2Trait.vampiricHealEvery15Kills * this.p2TraitMult);
            this.p2Hp = Math.min(this.p2MaxHp, this.p2Hp + heal);
          }
        }
      }

      if (b.summonerTrait === 'disruptor') {
        this.spawnShockwave(
          this.to3DX(b.x),
          this.to3DZ(b.y),
          DISRUPTOR_RADIUS * WORLD_SCALE,
          '#C084FC'
        );
        this.spawnBurst(this.to3DX(b.x), 0.65, this.to3DZ(b.y), '#C084FC', 12);
        soundEngine.playDisruptorBurst();
        let stunnedAny = false;
        for (const tw of this.towers) {
          if (tw.owner !== b.targetOwner) continue;
          const u = UNIT_MAP[tw.unitId];
          if (!u || u.category !== 'plant') continue;
          if (Math.hypot(tw.x - b.x, tw.y - b.y) <= DISRUPTOR_RADIUS) {
            tw.disruptedTimer = Math.max(tw.disruptedTimer, DISRUPTOR_DURATION_SEC);
            stunnedAny = true;
          }
        }
        if (stunnedAny) {
          this.addFloatingText(
            this.to3DX(b.x),
            1.55,
            this.to3DZ(b.y),
            'DISRUPT 2s!',
            '#C084FC',
            true
          );
        }
      }

      if (b.isBoss) {
        this.hitstopTimer = 0.06;
        this.triggerShake(0.45);
        this.activeBossName = null;
        this.syncMusicToMatch();
      }

      soundEngine.playBugPop(b.isBoss);
      this.spawnBurst(
        this.to3DX(b.x),
        b.currentLayer === 'airborne' ? 2.1 : 0.45,
        this.to3DZ(b.y),
        b.isBoss ? '#FDE047' : '#86EFAC',
        b.isBoss ? 24 : 9
      );
      if (b.isBoss || bounty >= 35) {
        this.addFloatingText(this.to3DX(b.x), 1.35, this.to3DZ(b.y), `+${bounty} DEW`, '#FDE047', b.isBoss);
      }
    }
  }

  private cleanupDeadBugs() {
    for (let i = this.bugs.length - 1; i >= 0; i--) {
      if (this.bugs[i].hp <= 0) {
        this.scene.remove(this.bugs[i].mesh);
        this.bugs.splice(i, 1);
      }
    }
  }

  private updateVfx(dt: number) {
    for (const pt of this.particles) {
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        pt.mesh.visible = false;
        continue;
      }
      pt.vy -= 9.5 * dt;
      pt.x3 += pt.vx * dt;
      pt.y3 = Math.max(0.06, pt.y3 + pt.vy * dt);
      pt.z3 += pt.vz * dt;
      pt.mesh.position.set(pt.x3, pt.y3, pt.z3);
      pt.mesh.rotation.x += dt * 7;
      pt.mesh.rotation.y += dt * 7;
      const ratio = pt.life / pt.maxLife;
      pt.mesh.scale.setScalar(pt.scale * ratio);
    }

    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.life -= dt;
      if (sw.life <= 0) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const p = 1 - sw.life / sw.maxLife;
      sw.mesh.scale.setScalar(0.35 + p * sw.maxRadius3);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.78;
    }

    for (let i = this.beams.length - 1; i >= 0; i--) {
      const bm = this.beams[i];
      bm.life -= dt;
      if (bm.life <= 0) {
        this.scene.remove(bm.line);
        bm.line.geometry.dispose();
        (bm.line.material as THREE.Material).dispose();
        this.beams.splice(i, 1);
      } else {
        (bm.line.material as THREE.LineBasicMaterial).opacity = bm.life / bm.maxLife;
      }
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y3 += dt * 1.1;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    for (const m of this.ambientMotes) {
      m.mesh.position.y = m.baseY + Math.sin(this.matchTime * m.speed + m.phase) * 0.24;
      m.mesh.rotation.y += dt * 1.6;
    }

    for (let i = 0; i < this.fertileRings.length; i++) {
      this.fertileRings[i].rotation.z += dt * (i % 2 === 0 ? 0.55 : -0.55);
    }
  }

  private spawnBurst(x3: number, y3: number, z3: number, color: string, count: number) {
    const intensity = this.getAdminSettings().vfxIntensity;
    const mult = intensity === 'low' ? 0.5 : intensity === 'overdrive' ? 1.5 : 1;
    const total = Math.max(1, Math.round(count * mult));
    const mat = getToyMaterial(color, { emissive: 0.75 });
    let spawned = 0;
    for (const pt of this.particles) {
      if (pt.active) continue;
      pt.active = true;
      pt.x3 = x3;
      pt.y3 = y3;
      pt.z3 = z3;
      const a = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 4.2;
      pt.vx = Math.cos(a) * spd;
      pt.vy = 2.0 + Math.random() * 4.0;
      pt.vz = Math.sin(a) * spd;
      pt.maxLife = 0.36 + Math.random() * 0.25;
      pt.life = pt.maxLife;
      pt.scale = 0.14 + Math.random() * 0.12;
      pt.mesh.material = mat;
      pt.mesh.position.set(x3, y3, z3);
      pt.mesh.visible = true;
      spawned++;
      if (spawned >= total) break;
    }
  }

  private spawnShockwave(x3: number, z3: number, maxRadius3: number, color: string) {
    const sw = this.shockwaves.find((s) => !s.active);
    if (!sw) return;
    sw.active = true;
    sw.maxLife = 0.45;
    sw.life = sw.maxLife;
    sw.maxRadius3 = maxRadius3;
    (sw.mesh.material as THREE.MeshBasicMaterial).color.set(color);
    (sw.mesh.material as THREE.MeshBasicMaterial).opacity = 0.8;
    sw.mesh.position.set(x3, 0.08, z3);
    sw.mesh.scale.setScalar(0.35);
    sw.mesh.visible = true;
  }

  private spawnBeamLine(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    color: string
  ) {
    const pts: THREE.Vector3[] = [];
    const segs = 4;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const jit = i === 0 || i === segs ? 0 : 0.22;
      pts.push(
        new THREE.Vector3(
          THREE.MathUtils.lerp(x1, x2, t) + (Math.random() - 0.5) * jit,
          THREE.MathUtils.lerp(y1, y2, t) + (Math.random() - 0.5) * jit,
          THREE.MathUtils.lerp(z1, z2, t) + (Math.random() - 0.5) * jit
        )
      );
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 1 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.beams.push({ line, life: 0.22, maxLife: 0.22 });
  }

  private spawnBeamPillar(x3: number, z3: number, color: string) {
    this.spawnBeamLine(x3, 0, z3, x3, 14, z3, color);
    this.spawnBurst(x3, 0.8, z3, color, 16);
  }

  private addFloatingText(
    x3: number,
    y3: number,
    z3: number,
    text: string,
    color: string,
    big = false
  ) {
    this.floatingTexts.push({ x3, y3, z3, text, color, life: 1.0, maxLife: 1.0, big });
  }

  private triggerShake(trauma: number) {
    this.shakeTrauma = Math.min(1, this.shakeTrauma + trauma);
  }

  private render() {
    this.renderer.render(this.scene, this.camera);
    this.renderOverlay2D();
  }

  private renderOverlay2D() {
    const ctx = this.overlayCtx;
    const w = this.overlayCanvas.width;
    const h = this.overlayCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Draw HP bars above bugs with strict NDC depth guard (z in [-1, 1])
    for (const b of this.bugs) {
      if (b.hp <= 0) continue;
      if (b.hp === b.maxHp && !b.isBoss) continue;
      const baseY = b.currentLayer === 'airborne' ? 2.8 : 1.05;
      this._projVec.set(this.to3DX(b.x), baseY, this.to3DZ(b.y)).project(this.camera);
      if (this._projVec.z < -1 || this._projVec.z > 1) continue;
      const sx = (this._projVec.x * 0.5 + 0.5) * w;
      const sy = (-this._projVec.y * 0.5 + 0.5) * h;

      const bw = b.isBoss ? 72 : 34;
      const bh = b.isBoss ? 7 : 4.5;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.fillRect(sx - bw / 2 - 1, sy - 1, bw + 2, bh + 2);
      ctx.fillStyle = b.owner === 1 ? '#10B981' : '#EF4444';
      ctx.fillRect(sx - bw / 2, sy, bw * Math.max(0, b.hp / b.maxHp), bh);

      if (b.isBoss) {
        ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FDE047';
        ctx.fillText(b.name, sx, sy - 5);
      }
    }

    // Floating Damage / Dew / Crit Numbers (Note: [E] Inspect popup removed - tap plants directly to upgrade!)
    for (const ft of this.floatingTexts) {
      this._projVec.set(ft.x3, ft.y3, ft.z3).project(this.camera);
      if (this._projVec.z < -1 || this._projVec.z > 1) continue;
      const sx = (this._projVec.x * 0.5 + 0.5) * w;
      const sy = (-this._projVec.y * 0.5 + 0.5) * h;
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = `${ft.big ? '800 14px' : '700 11px'} "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.lineWidth = 3;
      ctx.strokeText(ft.text, sx, sy);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, sx, sy);
      ctx.restore();
    }
  }

  private syncInspectRing() {
    if (!this.selectedTowerId) {
      this.inspectRangeFill.visible = false;
      this.inspectRangeBorder.visible = false;
      return;
    }
    const t = this.towers.find((tw) => tw.id === this.selectedTowerId);
    const unit = t ? UNIT_MAP[t.unitId] : null;
    const baseR = unit?.auraRadius || unit?.range || 0;
    if (!t || !unit || (unit.category !== 'plant' && unit.category !== 'support') || !baseR) {
      this.inspectRangeFill.visible = false;
      this.inspectRangeBorder.visible = false;
      return;
    }
    const { rangeMult } = computeLevelMultiplier(t.towerLevel);
    const traitRange =
      unit.category === 'plant' ? 1 + (this.p1Trait?.plantRangeBonus || 0) * this.p1TraitMult : 1;
    const auraRangeBonus = unit.category === 'plant' ? this.getTowerAuraBuffs(t).rangeAura : 0;
    const r3 = baseR * rangeMult * traitRange * (1 + auraRangeBonus) * WORLD_RANGE_SCALE * WORLD_SCALE;
    this.inspectRangeFill.position.set(this.to3DX(t.x), 0.05, this.to3DZ(t.y));
    this.inspectRangeFill.scale.setScalar(r3);
    this.inspectRangeFill.visible = true;
    this.inspectRangeBorder.position.set(this.to3DX(t.x), 0.06, this.to3DZ(t.y));
    this.inspectRangeBorder.scale.setScalar(r3);
    this.inspectRangeBorder.visible = true;
  }

  private getTowerCounts(owner: 1 | 2): TowerCounts {
    let farm = 0;
    let summoner = 0;
    let plant = 0;
    let support = 0;
    for (const t of this.towers) {
      if (t.owner !== owner) continue;
      const cat: UnitCategory = UNIT_MAP[t.unitId]?.category || 'plant';
      if (cat === 'farm') farm++;
      else if (cat === 'summoner') summoner++;
      else if (cat === 'support') support++;
      else plant++;
    }
    return { total: farm + summoner + plant + support, farm, summoner, plant, support };
  }

  private getOwnerSummonerPassiveDew(owner: 1 | 2): number {
    let total = 0;
    for (const t of this.towers) {
      if (t.owner !== owner) continue;
      const u = UNIT_MAP[t.unitId];
      if (u && u.category === 'summoner') {
        total += getSummonerPassiveDewRate(u.rarity);
      }
    }
    return total;
  }

  private getUnitCounts(owner: 1 | 2): Record<number, number> {
    const counts: Record<number, number> = {};
    for (const t of this.towers) {
      if (t.owner === owner) counts[t.unitId] = (counts[t.unitId] || 0) + 1;
    }
    return counts;
  }

  private buildInspectedSnapshot(): InspectedTowerSnapshot | null {
    if (!this.selectedTowerId) return null;
    const t = this.towers.find((tw) => tw.id === this.selectedTowerId);
    const unit = t ? UNIT_MAP[t.unitId] : null;
    if (!t || !unit) return null;

    this._projVec.set(this.to3DX(t.x), 1.3, this.to3DZ(t.y)).project(this.camera);
    const w = this.overlayCanvas.width;
    const h = this.overlayCanvas.height;
    const sx = (this._projVec.x * 0.5 + 0.5) * w;
    const sy = (-this._projVec.y * 0.5 + 0.5) * h;

    const { powerMult, rateMult } = computeLevelMultiplier(t.towerLevel);
    const nextLevels = t.towerLevel < 5 ? computeLevelMultiplier(t.towerLevel + 1) : null;
    const nextMult = nextLevels ? nextLevels.powerMult : null;

    const counts = this.getTowerCounts(t.owner);
    const categoryCount = counts[unit.category];
    const categoryMax = getMaxTowersForCategory(unit.category, this.matchTime, this.isSandbox);

    let currentStatLabel = '';
    let nextStatLabel: string | null = null;
    let statName = 'DMG';
    let statBefore = '0';
    let statAfter: string | null = null;
    let rateLabel = 'CD';
    let rateBefore = '1.0s';
    let rateAfter: string | null = null;
    let hpUpgradeCost: number | null | undefined;
    let speedUpgradeCost: number | null | undefined;
    let hpStatBefore: string | undefined;
    let hpStatAfter: string | null | undefined;
    let speedStatBefore: string | undefined;
    let speedStatAfter: string | null | undefined;

    if (unit.category === 'farm') {
      const cur = Math.round(applyStarScaling(unit.dewPerCycle || 65, t.starLevel) * powerMult);
      statName = 'DEW';
      statBefore = `+${cur}`;
      rateLabel = 'CYCLE';
      rateBefore = `${(unit.cycleSeconds || 5).toFixed(1)}s`;
      currentStatLabel = `+${cur} Dew / ${unit.cycleSeconds}s`;
      if (nextMult) {
        const nxt = Math.round(applyStarScaling(unit.dewPerCycle || 65, t.starLevel) * nextMult);
        statAfter = `+${nxt}`;
        nextStatLabel = `+${nxt} Dew`;
        rateAfter = rateBefore;
      }
    } else if (unit.category === 'support') {
      const lvBoost = 1 + (t.towerLevel - 1) * 0.14;
      const curVal = unit.speedAuraBonus
        ? `+${Math.round(unit.speedAuraBonus * lvBoost * 100)}% Spd`
        : unit.damageAuraBonus
        ? `+${Math.round(unit.damageAuraBonus * lvBoost * 100)}% DMG`
        : `+${Math.round((unit.rangeAuraBonus || 0.2) * lvBoost * 100)}% Rng`;
      statName = 'AURA';
      statBefore = curVal;
      rateLabel = 'RADIUS';
      rateBefore = `${Math.round((unit.auraRadius || 180) * computeLevelMultiplier(t.towerLevel).rangeMult)}`;
      currentStatLabel = `${curVal} Aura`;
      if (nextLevels) {
        const nxBoost = 1 + t.towerLevel * 0.14;
        const nxVal = unit.speedAuraBonus
          ? `+${Math.round(unit.speedAuraBonus * nxBoost * 100)}% Spd`
          : unit.damageAuraBonus
          ? `+${Math.round(unit.damageAuraBonus * nxBoost * 100)}% DMG`
          : `+${Math.round((unit.rangeAuraBonus || 0.2) * nxBoost * 100)}% Rng`;
        statAfter = nxVal;
        rateAfter = `${Math.round((unit.auraRadius || 180) * nextLevels.rangeMult)}`;
        nextStatLabel = nxVal;
      }
    } else if (unit.category === 'summoner' && unit.bug) {
      const trackMult = computeSummonerTrackMultipliers(t.hpLevel, t.speedLevel);
      const armorMult = t.summonerTrait === 'armored' ? ARMORED_HP_MULT : 1;
      const swiftMult = t.summonerTrait === 'swift' ? SWIFT_SPEED_MULT : 1;
      const curHp = Math.round(
        applyStarScaling(unit.bug.hp, t.starLevel) * trackMult.hpMult * armorMult
      );
      const curInt = (unit.spawnInterval || 4) / trackMult.spawnRateMult;
      const curSpd = Math.round(unit.bug.speed * trackMult.bugSpeedMult * swiftMult);
      statName = 'BUG HP';
      statBefore = `${curHp}`;
      rateLabel = 'SPAWN';
      rateBefore = `${curInt.toFixed(1)}s`;
      currentStatLabel = `${curHp} HP · ${curSpd} Spd / ${curInt.toFixed(1)}s`;

      hpUpgradeCost = this.isSandbox
        ? t.hpLevel >= 5
          ? null
          : 0
        : computeSummonerTrackUpgradeCost(unit.cost, t.hpLevel);
      speedUpgradeCost = this.isSandbox
        ? t.speedLevel >= 5
          ? null
          : 0
        : computeSummonerTrackUpgradeCost(unit.cost, t.speedLevel);
      hpStatBefore = `${curHp} HP`;
      hpStatAfter =
        t.hpLevel < 5
          ? `${Math.round(
              applyStarScaling(unit.bug.hp, t.starLevel) *
                computeSummonerTrackMultipliers(t.hpLevel + 1, t.speedLevel).hpMult *
                armorMult
            )} HP`
          : null;
      speedStatBefore = `${curInt.toFixed(1)}s (${curSpd})`;
      if (t.speedLevel < 5) {
        const nxTrack = computeSummonerTrackMultipliers(t.hpLevel, t.speedLevel + 1);
        const nxInt = (unit.spawnInterval || 4) / nxTrack.spawnRateMult;
        const nxSpd = Math.round(unit.bug.speed * nxTrack.bugSpeedMult * swiftMult);
        speedStatAfter = `${nxInt.toFixed(1)}s (${nxSpd})`;
      } else {
        speedStatAfter = null;
      }
      statAfter = hpStatAfter || null;
      rateAfter = t.speedLevel < 5 ? speedStatAfter : null;
      nextStatLabel = hpStatAfter || speedStatAfter || null;
    } else {
      const cur = Math.round(applyStarScaling(unit.damage || 24, t.starLevel) * powerMult);
      const curCd = 1 / Math.max(0.15, (unit.fireRate || 1) * rateMult);
      statName = 'DMG';
      statBefore = `${cur}`;
      rateLabel = 'CD';
      rateBefore = `${curCd.toFixed(2)}s`;
      currentStatLabel = `${cur} DMG · ${(unit.fireRate || 1).toFixed(1)}/s`;
      if (nextMult && nextLevels) {
        const nxt = Math.round(applyStarScaling(unit.damage || 24, t.starLevel) * nextMult);
        const nxtCd = 1 / Math.max(0.15, (unit.fireRate || 1) * nextLevels.rateMult);
        statAfter = `${nxt}`;
        rateAfter = `${nxtCd.toFixed(2)}s`;
        nextStatLabel = `${nxt} DMG`;
      }
    }

    return {
      id: t.id,
      owner: t.owner,
      unitId: t.unitId,
      level: t.towerLevel,
      hpLevel: unit.category === 'summoner' ? t.hpLevel : undefined,
      speedLevel: unit.category === 'summoner' ? t.speedLevel : undefined,
      summonerTrait: unit.category === 'summoner' ? t.summonerTrait : undefined,
      starLevel: t.starLevel,
      priority: t.priority,
      totalSpent: t.totalSpent,
      upgradeCost:
        unit.category === 'summoner'
          ? null
          : this.isSandbox
          ? t.towerLevel >= 5
            ? null
            : 0
          : computeUpgradeCost(unit.cost, t.towerLevel),
      hpUpgradeCost,
      speedUpgradeCost,
      sellRefund: this.isSandbox ? 0 : computeSellRefund(t.totalSpent),
      isFertile: t.isFertile,
      currentStatLabel,
      nextStatLabel,
      statName,
      statBefore,
      statAfter,
      rateLabel,
      rateBefore,
      rateAfter,
      hpStatBefore,
      hpStatAfter,
      speedStatBefore,
      speedStatAfter,
      categoryCount,
      categoryMax,
      screenX: sx,
      screenY: sy,
    };
  }

  private buildHudSnapshot(): HudSnapshot {
    let activeP1Bugs = 0;
    let activeP2Bugs = 0;
    for (const b of this.bugs) {
      if (b.hp <= 0) continue;
      if (b.owner === 1) activeP1Bugs++;
      else activeP2Bugs++;
    }
    const p1Towers: PlacedTowerSummary[] = this.towers
      .filter((t) => this.isSandbox || t.owner === 1)
      .map((t) => {
        const u = UNIT_MAP[t.unitId];
        const lvMult = computeLevelMultiplier(t.towerLevel);
        let statLabel = '';
        if (u?.category === 'farm') {
          const yieldAmt = Math.round(
            applyStarScaling(u.dewPerCycle || 65, t.starLevel) * lvMult.powerMult
          );
          statLabel = `+${yieldAmt} Dew/${u.cycleSeconds || 5}s`;
        } else if (u?.category === 'support') {
          const lvBoost = 1 + (t.towerLevel - 1) * 0.14;
          statLabel = u.speedAuraBonus
            ? `+${Math.round(u.speedAuraBonus * lvBoost * 100)}% Spd Aura`
            : `+${Math.round((u.damageAuraBonus || 0.26) * lvBoost * 100)}% DMG Aura`;
        } else if (u?.category === 'summoner' && u.bug) {
          const tm = computeSummonerTrackMultipliers(t.hpLevel, t.speedLevel);
          const armorMult = t.summonerTrait === 'armored' ? ARMORED_HP_MULT : 1;
          const bHp = Math.round(applyStarScaling(u.bug.hp, t.starLevel) * tm.hpMult * armorMult);
          const intv = (u.spawnInterval || 4) / tm.spawnRateMult;
          statLabel = `${bHp} HP / ${intv.toFixed(1)}s`;
        } else if (u) {
          const dmg = Math.round(applyStarScaling(u.damage || 24, t.starLevel) * lvMult.powerMult);
          statLabel = `${dmg} DMG`;
        }
        return {
          id: t.id,
          owner: t.owner,
          unitId: t.unitId,
          level: t.towerLevel,
          hpLevel: u?.category === 'summoner' ? t.hpLevel : undefined,
          speedLevel: u?.category === 'summoner' ? t.speedLevel : undefined,
          summonerTrait: u?.category === 'summoner' ? t.summonerTrait : undefined,
          priority: t.priority,
          upgradeCost:
            u && u.category !== 'summoner'
              ? this.isSandbox
                ? t.towerLevel >= 5
                  ? null
                  : 0
                : computeUpgradeCost(u.cost, t.towerLevel)
              : null,
          hpUpgradeCost:
            u?.category === 'summoner'
              ? this.isSandbox
                ? t.hpLevel >= 5
                  ? null
                  : 0
                : computeSummonerTrackUpgradeCost(u.cost, t.hpLevel)
              : undefined,
          speedUpgradeCost:
            u?.category === 'summoner'
              ? this.isSandbox
                ? t.speedLevel >= 5
                  ? null
                  : 0
                : computeSummonerTrackUpgradeCost(u.cost, t.speedLevel)
              : undefined,
          sellRefund: this.isSandbox ? 0 : computeSellRefund(t.totalSpent),
          isFertile: t.isFertile,
          statLabel,
        };
      });

    const phase = getGamePhaseInfo(this.matchTime);
    const p1TowerCounts = this.getTowerCounts(1);
    const summonerIncomeBonus = this.getOwnerSummonerPassiveDew(1);
    return {
      p1Hp: Math.round(this.p1Hp),
      p1MaxHp: this.p1MaxHp,
      p2Hp: Math.round(this.p2Hp),
      p2MaxHp: this.p2MaxHp,
      p1Dew: Math.floor(this.p1Dew),
      p2Dew: Math.floor(this.p2Dew),
      matchTime: this.matchTime,
      phase: phase.phase,
      passiveDewPerSec: phase.passiveDewPerSec + summonerIncomeBonus,
      summonerIncomeBonus,
      activeP1Bugs,
      activeP2Bugs,
      cooldownsP1: { ...this.cooldownsP1 },
      cooldownsP2: { ...this.cooldownsP2 },
      p1TowerCounts,
      p2TowerCounts: this.getTowerCounts(2),
      p1Towers,
      maxSummonerCap: getMaxSummonerCap(this.matchTime),
      nextSummonerUnlockInSec: getNextSummonerIncreaseCountdownSec(this.matchTime),
      p1UnitCounts: this.getUnitCounts(1),
      p2UnitCounts: this.getUnitCounts(2),
      inspectedTower: this.buildInspectedSnapshot(),
      nearbyTowerId: this.nearbyTowerId,
      winner: this.winner,
      p1DamageDealt: this.p1DamageDealt,
      p1BugsSummoned: this.p1BugsSummoned,
      p1DewEarned: Math.round(this.p1DewEarned),
      heroId: this.p1Hero.id,
      heroAbilityCd: this.heroAbilityCd,
      heroAbilityMaxCd: this.p1Hero.activeCooldownSec,
      heroAbilityActiveLeft: this.heroAbilityActiveLeft,
      nextBossInSec:
        this.config.seasonStageNumber === 6
          ? Math.max(0, Math.ceil(this.nextBossAtSec - this.matchTime))
          : getBossCountdownSec(this.matchTime),
      bossWaveCount: this.bossWaveCount,
      activeBossName: this.activeBossName,
      cutscene: {
        active: Boolean(this.cutsceneKind),
        kind: this.cutsceneKind,
        title: this.cutsceneTitle,
        subtitle: this.cutsceneSubtitle,
        accentColor: this.cutsceneAccent,
      },
    };
  }

  private emitHud() {
    this.onHudUpdate(this.buildHudSnapshot());
  }

  public dispose() {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    if (this.softTimerId !== null) clearTimeout(this.softTimerId);
    this.clearAllHeldInputs();
    this.assets.dispose();
    this.envTex.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
