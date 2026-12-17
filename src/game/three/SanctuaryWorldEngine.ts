import * as THREE from 'three';
import { HERO_MAP, RARITY_COLORS } from '../../data/roster';
import { HeroId, Rarity } from '../../types/game';
import {
  createEnvironmentTexture,
  createSharedThreeAssets,
  detectSoftwareWebGL,
  SharedThreeAssets,
} from './materials';
import { buildHeroMesh, getToyMaterial, setSoftwareMaterialMode } from './models';

export type SanctuaryStageMode = 'units' | 'traits' | 'heroes';
export type SanctuaryPodPhase = 'ready' | 'charging' | 'revealed';

const _camPos = new THREE.Vector3();
const _camLook = new THREE.Vector3();

export class SanctuaryWorldEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private assets: SharedThreeAssets;
  private envTex: THREE.Texture;
  private isSoftwareGl: boolean;

  private worldGroup = new THREE.Group();
  private podGroup = new THREE.Group();
  private podLidGroup = new THREE.Group();
  private podCoreMesh!: THREE.Mesh;
  private beamMesh!: THREE.Mesh;
  private ringGroup = new THREE.Group();
  private heroStageGroup = new THREE.Group();
  private heroMesh: THREE.Group | null = null;
  private motes: { mesh: THREE.Mesh; bx: number; by: number; bz: number; phase: number }[] = [];

  private mode: SanctuaryStageMode = 'units';
  private podPhase: SanctuaryPodPhase = 'ready';
  private burstRarity: Rarity = 'Common';
  private previewHeroId: HeroId = 'jm';

  private orbitYaw = 0;
  private targetYaw = 0;
  private dragging = false;
  private activePointerId: number | null = null;
  private lastX = 0;

  private elapsed = 0;
  private lastTs = 0;
  private rafId = 0;
  private softTimerId: number | null = null;
  private destroyed = false;

  constructor(
    container: HTMLElement,
    initialMode: SanctuaryStageMode,
    initialHeroId: HeroId
  ) {
    this.container = container;
    this.mode = initialMode;
    this.previewHeroId = initialHeroId;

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
    const h = Math.max(240, container.clientHeight || window.innerHeight);

    setSoftwareMaterialMode(this.isSoftwareGl);
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    if (!this.isSoftwareGl) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1528);
    this.scene.fog = new THREE.Fog(0x0b1528, 16, 42);
    this.envTex = createEnvironmentTexture(this.renderer);
    this.scene.environment = this.envTex;

    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.2, 90);
    this.assets = createSharedThreeAssets(
      this.isSoftwareGl,
      this.isSoftwareGl ? 1 : Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    );

    this.setupLights();
    this.scene.add(this.worldGroup);
    this.buildSanctuaryRealm();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindPointer();
    this.resize();
    this.renderer.render(this.scene, this.camera);
    this.startLoop();
  }

  private setupLights() {
    const hemi = new THREE.HemisphereLight(0xfef3c7, 0x0f172a, 0.9);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfde68a, 1.75);
    key.position.set(6, 12, 7);
    if (!this.isSoftwareGl) {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.left = -8;
      key.shadow.camera.right = 8;
      key.shadow.camera.top = 8;
      key.shadow.camera.bottom = -8;
      key.shadow.bias = -0.0005;
    }
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.95);
    rim.position.set(-7, 6, -6);
    this.scene.add(rim);
  }

  private buildSanctuaryRealm() {
    const floorMat = getToyMaterial('#0F2942', { roughness: 0.32, metalness: 0.14 });
    const slateMat = getToyMaterial('#1E293B', { roughness: 0.55 });
    const stoneMat = getToyMaterial('#334155', { roughness: 0.42 });
    const goldMat = this.assets.mat.goldTrim;
    const crystalMat = this.assets.mat.crystalTrim;

    // Floating Celestial Brick Temple Base
    const baseMain = new THREE.Mesh(this.assets.geo.cyl1, floorMat);
    baseMain.scale.set(10.6, 0.55, 10.6);
    baseMain.position.set(0, -0.28, 0);
    baseMain.receiveShadow = true;
    this.worldGroup.add(baseMain);

    const underRim = new THREE.Mesh(this.assets.geo.cyl1, slateMat);
    underRim.scale.set(8.6, 1.1, 8.6);
    underRim.position.set(0, -1.05, 0);
    this.worldGroup.add(underRim);

    const underCore = new THREE.Mesh(this.assets.geo.cyl1, stoneMat);
    underCore.scale.set(5.4, 1.1, 5.4);
    underCore.position.set(0, -2.0, 0);
    this.worldGroup.add(underCore);

    // Stepped Golden Shrine Altar at Center
    const altar1 = new THREE.Mesh(this.assets.geo.brick1, stoneMat);
    altar1.scale.set(3.8, 0.28, 3.8);
    altar1.position.set(0, 0.14, 0);
    altar1.receiveShadow = true;
    const altar2 = new THREE.Mesh(this.assets.geo.cyl1, goldMat);
    altar2.scale.set(2.4, 0.2, 2.4);
    altar2.position.set(0, 0.34, 0);
    const altarTop = new THREE.Mesh(this.assets.geo.cyl1, floorMat);
    altarTop.scale.set(2.0, 0.22, 2.0);
    altarTop.position.set(0, 0.38, 0);
    this.worldGroup.add(altar1, altar2, altarTop);

    // 6 Temple Obelisk Pillars with floating Star Crystals (leaving +Z front corridor clear)
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const rx = Math.cos(angle) * 4.85;
      const rz = Math.sin(angle) * 4.85;
      const pillar = new THREE.Mesh(this.assets.geo.brick1, stoneMat);
      pillar.position.set(rx, 1.45, rz);
      pillar.scale.set(0.56, 2.9, 0.56);
      pillar.lookAt(0, 1.45, 0);
      pillar.castShadow = true;

      const cap = new THREE.Mesh(this.assets.geo.brick1, goldMat);
      cap.position.set(rx, 2.98, rz);
      cap.scale.set(0.7, 0.2, 0.7);
      cap.lookAt(0, 2.98, 0);

      const shard = new THREE.Mesh(
        this.assets.geo.octa1,
        i % 2 === 0 ? goldMat : crystalMat
      );
      shard.position.set(rx, 3.45, rz);
      shard.scale.set(0.32, 0.52, 0.32);

      this.worldGroup.add(pillar, cap, shard);
    }

    // Orbiting Sanctuary Halo Rings
    const halo1 = new THREE.Mesh(this.assets.geo.torus1, goldMat);
    halo1.rotation.x = Math.PI / 2;
    halo1.scale.setScalar(2.75);
    const halo2 = new THREE.Mesh(this.assets.geo.torus1, crystalMat);
    halo2.rotation.x = Math.PI / 2.6;
    halo2.scale.setScalar(3.3);
    this.ringGroup.position.set(0, 1.85, 0);
    this.ringGroup.add(halo1, halo2);
    this.worldGroup.add(this.ringGroup);

    // Central Sanctuary Light Beam Column
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.beamMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.35, 5.2, 20, 1, true), beamMat);
    this.beamMesh.position.set(0, 2.95, 0);
    this.worldGroup.add(this.beamMesh);

    // 3D LEGO Gacha Seed / Trait Pod Capsule
    this.podGroup.position.set(0, 1.85, 0);
    const podLower = new THREE.Mesh(
      this.assets.geo.brick1,
      getToyMaterial('#059669', { roughness: 0.22, clearcoat: 0.88 })
    );
    podLower.scale.set(1.05, 0.78, 1.05);
    podLower.position.set(0, -0.26, 0);
    podLower.castShadow = true;

    const band = new THREE.Mesh(this.assets.geo.brick1, goldMat);
    band.scale.set(1.16, 0.16, 1.16);
    band.position.set(0, 0.14, 0);

    this.podCoreMesh = new THREE.Mesh(
      this.assets.geo.octa1,
      getToyMaterial('#FDE047', { emissive: 0.9 })
    );
    this.podCoreMesh.scale.set(0.45, 0.62, 0.45);
    this.podCoreMesh.position.set(0, 0.15, 0);

    const lidTop = new THREE.Mesh(
      this.assets.geo.brick1,
      getToyMaterial('#10B981', { roughness: 0.22, clearcoat: 0.88 })
    );
    lidTop.scale.set(1.02, 0.56, 1.02);
    lidTop.position.set(0, 0.48, 0);
    const lidStud = new THREE.Mesh(this.assets.geo.cyl1, goldMat);
    lidStud.scale.set(0.46, 0.18, 0.46);
    lidStud.position.set(0, 0.82, 0);
    this.podLidGroup.add(lidTop, lidStud);

    this.podGroup.add(podLower, band, this.podCoreMesh, this.podLidGroup);
    this.worldGroup.add(this.podGroup);

    // Hero Showcase Stage Group
    this.heroStageGroup.position.set(0, 0.48, 0);
    this.worldGroup.add(this.heroStageGroup);
    this.rebuildHero();

    // Starlight Motes
    const moteMat = getToyMaterial('#FEF08A', { emissive: 0.92 });
    for (let i = 0; i < 22; i++) {
      const m = new THREE.Mesh(this.assets.geo.octa1, moteMat);
      const a = i * 1.15;
      const dist = 2.4 + (i % 4) * 0.95;
      const bx = Math.cos(a) * dist;
      const by = 0.85 + (i % 5) * 0.72;
      const bz = Math.sin(a) * dist;
      m.position.set(bx, by, bz);
      m.scale.setScalar(0.08 + (i % 3) * 0.025);
      this.worldGroup.add(m);
      this.motes.push({ mesh: m, bx, by, bz, phase: i * 0.55 });
    }

    this.syncStageState();
  }

  private rebuildHero() {
    if (this.heroMesh) {
      this.heroStageGroup.remove(this.heroMesh);
    }
    const hero = HERO_MAP[this.previewHeroId] || HERO_MAP.jm;
    this.heroMesh = buildHeroMesh(hero, this.assets);
    this.heroMesh.scale.setScalar(1.42);
    this.heroStageGroup.add(this.heroMesh);
  }

  public setState(
    mode: SanctuaryStageMode,
    podPhase: SanctuaryPodPhase,
    heroId: HeroId,
    rarity: Rarity = 'Common'
  ) {
    const heroChanged = heroId !== this.previewHeroId;
    this.mode = mode;
    this.podPhase = podPhase;
    this.burstRarity = rarity;
    this.previewHeroId = heroId;
    if (heroChanged) this.rebuildHero();
    this.syncStageState();
  }

  private syncStageState() {
    const isHeroes = this.mode === 'heroes';
    this.podGroup.visible = !isHeroes;
    this.heroStageGroup.visible = isHeroes;

    const beamColorHex =
      isHeroes
        ? HERO_MAP[this.previewHeroId]?.accentColor || '#38BDF8'
        : this.podPhase === 'revealed'
        ? RARITY_COLORS[this.burstRarity]?.beam || '#FDE047'
        : this.mode === 'traits'
        ? '#A855F7'
        : '#FDE047';

    const bMat = this.beamMesh.material as THREE.MeshBasicMaterial;
    bMat.color.set(beamColorHex);
    bMat.opacity = this.podPhase === 'charging' ? 0.36 : this.podPhase === 'revealed' ? 0.28 : 0.18;

    const shellColor = this.mode === 'traits' ? '#6D28D9' : '#059669';
    const lidColor = this.mode === 'traits' ? '#8B5CF6' : '#10B981';
    const lowerMesh = this.podGroup.children[0] as THREE.Mesh;
    const lidMesh = this.podLidGroup.children[0] as THREE.Mesh;
    if (lowerMesh) lowerMesh.material = getToyMaterial(shellColor, { roughness: 0.22, clearcoat: 0.88 });
    if (lidMesh) lidMesh.material = getToyMaterial(lidColor, { roughness: 0.22, clearcoat: 0.88 });
  }

  private bindPointer() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', (e) => {
      if (this.activePointerId !== null && this.activePointerId !== e.pointerId) return;
      this.dragging = true;
      this.activePointerId = e.pointerId;
      this.lastX = e.clientX;
      dom.setPointerCapture?.(e.pointerId);
    });
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
    dom.addEventListener('webglcontextlost', (e) => e.preventDefault());
  }

  private onMove = (e: PointerEvent) => {
    if (!this.dragging || this.activePointerId !== e.pointerId) return;
    const dx = e.clientX - this.lastX;
    this.lastX = e.clientX;
    this.targetYaw -= dx * 0.008;
  };

  private onUp = (e: PointerEvent) => {
    if (this.activePointerId !== e.pointerId) return;
    this.dragging = false;
    this.activePointerId = null;
    try {
      this.renderer.domElement.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
  };

  public resize() {
    if (this.destroyed) return;
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private startLoop() {
    this.lastTs = performance.now();
    const tick = () => {
      if (this.destroyed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
      this.lastTs = now;
      this.elapsed += dt;

      if (!this.dragging) {
        this.targetYaw += dt * (this.podPhase === 'charging' ? 0.65 : 0.22);
      }
      this.orbitYaw = THREE.MathUtils.damp(this.orbitYaw, this.targetYaw, 6, dt);

      const isPortrait = this.camera.aspect < 1;
      const dist = isPortrait ? 7.6 : 6.4;
      const camH = isPortrait ? 3.2 : 2.55;
      _camPos.set(Math.sin(this.orbitYaw) * dist, camH, Math.cos(this.orbitYaw) * dist);
      _camLook.set(0, 1.55, 0);
      this.camera.position.copy(_camPos);
      this.camera.lookAt(_camLook);

      // Halo & Pod / Hero Animations
      this.ringGroup.rotation.y += dt * (this.podPhase === 'charging' ? 2.6 : 0.55);
      if (this.ringGroup.children[1]) {
        this.ringGroup.children[1].rotation.z += dt * 0.7;
      }

      if (this.podGroup.visible) {
        const spinSpeed =
          this.podPhase === 'charging' ? 7.5 : this.podPhase === 'revealed' ? 1.8 : 1.05;
        this.podGroup.rotation.y += dt * spinSpeed;
        const bobAmp = this.podPhase === 'charging' ? 0.08 : 0.2;
        this.podGroup.position.y =
          (this.podPhase === 'charging' ? 2.05 : 1.85) +
          Math.sin(this.elapsed * (this.podPhase === 'charging' ? 14 : 2.6)) * bobAmp;

        const targetLidY = this.podPhase === 'revealed' ? 0.85 : 0;
        this.podLidGroup.position.y = THREE.MathUtils.damp(this.podLidGroup.position.y, targetLidY, 8, dt);
        this.podCoreMesh.rotation.y += dt * 3.5;
        this.podCoreMesh.scale.setScalar(this.podPhase === 'revealed' ? 0.72 : 0.45);
      }

      if (this.heroMesh && this.heroStageGroup.visible) {
        const body = this.heroMesh.userData.body as THREE.Object3D | undefined;
        const rightArm = this.heroMesh.userData.rightArm as THREE.Object3D | undefined;
        const leftArm = this.heroMesh.userData.leftArm as THREE.Object3D | undefined;
        if (body) body.position.y = Math.sin(this.elapsed * 2.5) * 0.04;
        if (rightArm) rightArm.rotation.x = -0.38 + Math.sin(this.elapsed * 2.2) * 0.1;
        if (leftArm) leftArm.rotation.x = Math.sin(this.elapsed * 2.2) * 0.08;
      }

      for (const m of this.motes) {
        m.mesh.position.y = m.by + Math.sin(this.elapsed * 1.8 + m.phase) * 0.28;
        m.mesh.rotation.y += dt * 1.8;
      }

      this.renderer.render(this.scene, this.camera);
      this.scheduleNext(tick);
    };
    this.scheduleNext(tick);
  }

  private scheduleNext(cb: () => void) {
    if (this.destroyed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (sync) {
        gl.flush();
        const poll = () => {
          if (this.destroyed) return;
          const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            this.softTimerId = window.setTimeout(poll, 5);
          } else {
            gl.deleteSync(sync);
            this.softTimerId = window.setTimeout(cb, 80);
          }
        };
        this.softTimerId = window.setTimeout(poll, 5);
      } else {
        this.softTimerId = window.setTimeout(cb, 80);
      }
    } else {
      this.rafId = requestAnimationFrame(cb);
    }
  }

  public dispose() {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    if (this.softTimerId !== null) clearTimeout(this.softTimerId);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
    this.assets.dispose();
    this.envTex.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
