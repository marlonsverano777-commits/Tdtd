import * as THREE from 'three';
import { BugTemplate, HeroDef, MapId, PetDef, SummonerTraitId, UnitDef } from '../../types/game';
import { SharedThreeAssets } from './materials';

const colorMatCache = new Map<string, THREE.Material>();
let softwareMatMode = false;

export function setSoftwareMaterialMode(enabled: boolean) {
  if (softwareMatMode !== enabled) {
    softwareMatMode = enabled;
    colorMatCache.clear();
  }
}

export function getToyMaterial(
  hex: string,
  opts?: { emissive?: number; metalness?: number; roughness?: number; clearcoat?: number }
): THREE.Material {
  const key = `${softwareMatMode ? 'sw' : 'hw'}_${hex}_${opts?.emissive ?? 0}_${opts?.metalness ?? 0.06}_${opts?.roughness ?? 0.28}_${opts?.clearcoat ?? 0.68}`;
  let m = colorMatCache.get(key);
  if (!m) {
    if (softwareMatMode) {
      m = new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex),
        emissive: opts?.emissive ? new THREE.Color(hex) : new THREE.Color(0x000000),
        emissiveIntensity: opts?.emissive ?? 0,
        roughness: opts?.roughness ?? 0.28,
        metalness: opts?.metalness ?? 0.06,
      });
    } else {
      m = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(hex),
        emissive: opts?.emissive ? new THREE.Color(hex) : new THREE.Color(0x000000),
        emissiveIntensity: opts?.emissive ?? 0,
        roughness: opts?.roughness ?? 0.28,
        metalness: opts?.metalness ?? 0.06,
        clearcoat: opts?.clearcoat ?? 0.68,
        clearcoatRoughness: 0.14,
      });
    }
    colorMatCache.set(key, m);
  }
  return m;
}

function addPart(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  pos: [number, number, number],
  scale: [number, number, number],
  rot?: [number, number, number]
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addOutlinedPart(
  parent: THREE.Object3D,
  assets: SharedThreeAssets,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  pos: [number, number, number],
  scale: [number, number, number],
  rot?: [number, number, number],
  pad = 0.055
): THREE.Mesh {
  const mesh = addPart(parent, geometry, material, pos, scale, rot);
  const outline = new THREE.Mesh(geometry, assets.mat.outlineInk);
  outline.position.set(pos[0], pos[1], pos[2]);
  outline.scale.set(scale[0] + pad, scale[1] + pad, scale[2] + pad);
  if (rot) outline.rotation.set(rot[0], rot[1], rot[2]);
  outline.castShadow = false;
  outline.receiveShadow = false;
  parent.add(outline);
  return mesh;
}

function addBrickStuds(
  parent: THREE.Object3D,
  assets: SharedThreeAssets,
  material: THREE.Material,
  positions: [number, number, number][],
  studScale = 0.26
) {
  for (const [x, y, z] of positions) {
    addPart(parent, assets.geo.stud1, material, [x, y, z], [studScale, studScale, studScale]);
  }
}

function addTowerEyes(
  parent: THREE.Object3D,
  assets: SharedThreeAssets,
  eyeMat: THREE.Material,
  xOffset: number,
  yOffset: number,
  zSpread = 0.1,
  style: 'dark_slit' | 'recessed_glow' = 'recessed_glow',
  angryBrows = false
) {
  const darkInkMat = getToyMaterial('#090D16', { roughness: 0.45, clearcoat: 0 });
  if (style === 'recessed_glow') {
    // Deep recessed black square face cavity + glowing twin tall slit eyes (Refs 1, 2, 4)
    addPart(parent, assets.geo.box1, darkInkMat, [xOffset - 0.02, yOffset, 0], [0.06, 0.28, zSpread * 3.1]);
    addPart(parent, assets.geo.box1, eyeMat, [xOffset + 0.02, yOffset, zSpread * 0.85], [0.04, 0.16, 0.07]);
    addPart(parent, assets.geo.box1, eyeMat, [xOffset + 0.02, yOffset, -zSpread * 0.85], [0.04, 0.16, 0.07]);
  } else {
    // Crisp tall black vertical ink slit eyes directly on head block (Refs 1, 3, 4)
    addPart(parent, assets.geo.box1, darkInkMat, [xOffset, yOffset, zSpread * 0.85], [0.05, 0.15, 0.06]);
    addPart(parent, assets.geo.box1, darkInkMat, [xOffset, yOffset, -zSpread * 0.85], [0.05, 0.15, 0.06]);
  }
  if (angryBrows) {
    addPart(parent, assets.geo.box1, darkInkMat, [xOffset + 0.01, yOffset + 0.1, zSpread * 0.9], [0.05, 0.04, 0.1], [-0.36, 0, 0]);
    addPart(parent, assets.geo.box1, darkInkMat, [xOffset + 0.01, yOffset + 0.1, -zSpread * 0.9], [0.05, 0.04, 0.1], [0.36, 0, 0]);
  }
}

/**
 * Playable Roblox / LEGO Blocky Hero Characters: JM, Raizel, and Mikmik!
 */
export function buildHeroMesh(hero: HeroDef, assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.userData.body = body;

  const primaryMat = getToyMaterial(hero.primaryColor, { roughness: 0.24, clearcoat: 0.85 });
  const secondaryMat = getToyMaterial(hero.secondaryColor, { roughness: 0.45, metalness: 0.22, clearcoat: 0.4 });
  const accentMat = getToyMaterial(hero.accentColor, { emissive: 0.42, roughness: 0.2, metalness: 0.45 });
  const visorMat = getToyMaterial(hero.visorColor, { emissive: 0.85, roughness: 0.12 });
  const skinMat = getToyMaterial('#FDE68A', { roughness: 0.35, clearcoat: 0.55 });

  const shadow = new THREE.Mesh(assets.geo.disc1, assets.mat.shadowDisc);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, 0.02, 0);
  shadow.scale.setScalar(0.65);
  root.add(shadow);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.18, 0.58, 0);
  addOutlinedPart(leftLegPivot, assets, assets.geo.brick1, secondaryMat, [0, -0.27, 0], [0.28, 0.54, 0.3]);
  addOutlinedPart(leftLegPivot, assets, assets.geo.brick1, primaryMat, [0, -0.5, 0.03], [0.3, 0.14, 0.36]);
  body.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.18, 0.58, 0);
  addOutlinedPart(rightLegPivot, assets, assets.geo.brick1, secondaryMat, [0, -0.27, 0], [0.28, 0.54, 0.3]);
  addOutlinedPart(rightLegPivot, assets, assets.geo.brick1, primaryMat, [0, -0.5, 0.03], [0.3, 0.14, 0.36]);
  body.add(rightLegPivot);

  addOutlinedPart(body, assets, assets.geo.brick1, primaryMat, [0, 0.94, 0], [0.68, 0.68, 0.38]);
  addPart(body, assets.geo.brick1, secondaryMat, [0, 0.96, 0.19], [0.42, 0.42, 0.08]);
  addPart(body, assets.geo.octa1, accentMat, [0, 0.96, 0.25], [0.22, 0.24, 0.1]);
  addOutlinedPart(body, assets, assets.geo.brick1, accentMat, [-0.42, 1.22, 0], [0.24, 0.18, 0.4]);
  addOutlinedPart(body, assets, assets.geo.brick1, accentMat, [0.42, 1.22, 0], [0.24, 0.18, 0.4]);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.46, 1.18, 0);
  addOutlinedPart(leftArmPivot, assets, assets.geo.brick1, primaryMat, [0, -0.24, 0], [0.22, 0.52, 0.26]);
  addOutlinedPart(leftArmPivot, assets, assets.geo.brick1, skinMat, [0, -0.52, 0], [0.2, 0.16, 0.22]);
  body.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.46, 1.18, 0);
  addOutlinedPart(rightArmPivot, assets, assets.geo.brick1, primaryMat, [0, -0.24, 0], [0.22, 0.52, 0.26]);
  addOutlinedPart(rightArmPivot, assets, assets.geo.brick1, skinMat, [0, -0.52, 0], [0.2, 0.16, 0.22]);
  body.add(rightArmPivot);

  if (hero.id === 'jm') {
    addPart(rightArmPivot, assets.geo.brick1, secondaryMat, [0, -0.5, 0.14], [0.1, 0.1, 0.28]);
    addPart(rightArmPivot, assets.geo.brick1, accentMat, [0, -0.5, 0.3], [0.3, 0.1, 0.08]);
    addOutlinedPart(rightArmPivot, assets, assets.geo.brick1, visorMat, [0, -0.42, 0.72], [0.09, 0.2, 0.84], undefined, 0.045);
    addOutlinedPart(rightArmPivot, assets, assets.geo.cone1, visorMat, [0, -0.42, 1.2], [0.18, 0.24, 0.12], [Math.PI / 2, 0, 0], 0.045);
    addPart(body, assets.geo.brick1, accentMat, [0, 0.65, 0], [0.72, 0.12, 0.42]);
  } else if (hero.weaponStyle === 'chrono_staff') {
    addOutlinedPart(rightArmPivot, assets, assets.geo.cyl1, secondaryMat, [0, -0.52, 0.28], [0.08, 1.35, 0.08], [Math.PI / 2.2, 0, 0], 0.04);
    addPart(rightArmPivot, assets.geo.torus1, accentMat, [0, -0.28, 0.85], [0.34, 0.34, 0.34], [0, Math.PI / 2, 0]);
    addPart(rightArmPivot, assets.geo.octa1, visorMat, [0, -0.28, 0.85], [0.18, 0.24, 0.18]);
  } else if (hero.weaponStyle === 'crimson_blade') {
    addPart(rightArmPivot, assets.geo.brick1, secondaryMat, [0, -0.52, 0.18], [0.1, 0.1, 0.34]);
    addPart(rightArmPivot, assets.geo.brick1, accentMat, [0, -0.52, 0.38], [0.26, 0.12, 0.08]);
    addOutlinedPart(rightArmPivot, assets, assets.geo.brick1, visorMat, [0, -0.44, 0.82], [0.09, 0.18, 0.92], undefined, 0.045);
  } else {
    addOutlinedPart(rightArmPivot, assets, assets.geo.cyl1, secondaryMat, [0, -0.52, 0.26], [0.09, 1.2, 0.09], [Math.PI / 2.2, 0, 0], 0.04);
    addOutlinedPart(rightArmPivot, assets, assets.geo.brick1, accentMat, [0, -0.32, 0.78], [0.3, 0.3, 0.3], undefined, 0.045);
    addPart(rightArmPivot, assets.geo.cone1, visorMat, [0, -0.1, 0.78], [0.26, 0.3, 0.26]);
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.54, 0);
  addOutlinedPart(headGroup, assets, assets.geo.brick1, skinMat, [0, 0, 0], [0.54, 0.5, 0.52]);

  if (hero.id === 'jm') {
    const darkEye = getToyMaterial('#090D16', { roughness: 0.2 });
    addPart(headGroup, assets.geo.brick1, darkEye, [-0.11, 0.04, 0.27], [0.07, 0.12, 0.04]);
    addPart(headGroup, assets.geo.brick1, darkEye, [0.11, 0.04, 0.27], [0.07, 0.12, 0.04]);
    addPart(headGroup, assets.geo.brick1, darkEye, [0, -0.09, 0.27], [0.16, 0.04, 0.04]);
    addOutlinedPart(headGroup, assets, assets.geo.brick1, accentMat, [0, 0.25, 0], [0.62, 0.2, 0.6]);
    addOutlinedPart(headGroup, assets, assets.geo.brick1, accentMat, [-0.26, 0.03, 0.05], [0.1, 0.42, 0.5], undefined, 0.04);
    addOutlinedPart(headGroup, assets, assets.geo.brick1, accentMat, [0.26, 0.03, 0.05], [0.1, 0.42, 0.5], undefined, 0.04);
    addOutlinedPart(headGroup, assets, assets.geo.brick1, primaryMat, [0, 0.38, 0.02], [0.22, 0.16, 0.36], undefined, 0.04);
    addOutlinedPart(headGroup, assets, assets.geo.cone1, visorMat, [-0.36, 0.44, 0], [0.14, 0.38, 0.14], [0, 0, 0.48], 0.04);
    addOutlinedPart(headGroup, assets, assets.geo.cone1, visorMat, [0.36, 0.44, 0], [0.14, 0.38, 0.14], [0, 0, -0.48], 0.04);
    addOutlinedPart(body, assets, assets.geo.brick1, primaryMat, [0, 0.9, -0.24], [0.56, 0.78, 0.08], [0.12, 0, 0], 0.045);
  } else if (hero.id === 'raizel') {
    addPart(headGroup, assets.geo.brick1, secondaryMat, [0, 0.04, 0.24], [0.46, 0.18, 0.08]);
    addPart(headGroup, assets.geo.brick1, visorMat, [-0.11, 0.04, 0.28], [0.09, 0.14, 0.04]);
    addPart(headGroup, assets.geo.brick1, visorMat, [0.11, 0.04, 0.28], [0.09, 0.14, 0.04]);
    addOutlinedPart(headGroup, assets, assets.geo.brick1, primaryMat, [0, 0.24, -0.02], [0.62, 0.22, 0.58]);
    addOutlinedPart(headGroup, assets, assets.geo.brick1, visorMat, [-0.36, 0.22, -0.04], [0.14, 0.34, 0.32], [0, 0, 0.35], 0.04);
    addOutlinedPart(headGroup, assets, assets.geo.brick1, visorMat, [0.36, 0.22, -0.04], [0.14, 0.34, 0.32], [0, 0, -0.35], 0.04);
    addOutlinedPart(body, assets, assets.geo.brick1, primaryMat, [-0.46, 1.05, -0.34], [0.65, 0.22, 0.12], [0, 0.3, 0.4], 0.045);
    addOutlinedPart(body, assets, assets.geo.brick1, primaryMat, [0.46, 1.05, -0.34], [0.65, 0.22, 0.12], [0, -0.3, -0.4], 0.045);
  } else {
    addPart(headGroup, assets.geo.brick1, secondaryMat, [0, 0.04, 0.24], [0.46, 0.18, 0.08]);
    addPart(headGroup, assets.geo.brick1, visorMat, [-0.11, 0.04, 0.28], [0.09, 0.14, 0.04]);
    addPart(headGroup, assets.geo.brick1, visorMat, [0.11, 0.04, 0.28], [0.09, 0.14, 0.04]);
    addOutlinedPart(headGroup, assets, assets.geo.brick1, primaryMat, [0, 0.26, 0], [0.6, 0.2, 0.58]);
    addOutlinedPart(headGroup, assets, assets.geo.cone1, accentMat, [-0.2, 0.44, 0.08], [0.14, 0.34, 0.14], [0.2, 0, 0.25], 0.04);
    addOutlinedPart(headGroup, assets, assets.geo.cone1, accentMat, [0.2, 0.44, 0.08], [0.14, 0.34, 0.14], [0.2, 0, -0.25], 0.04);
    addOutlinedPart(body, assets, assets.geo.brick1, secondaryMat, [0, 0.96, -0.28], [0.46, 0.5, 0.24]);
    addPart(body, assets.geo.cyl1, visorMat, [-0.12, 1.0, -0.38], [0.14, 0.4, 0.14]);
    addPart(body, assets.geo.cyl1, visorMat, [0.12, 1.0, -0.38], [0.14, 0.4, 0.14]);
  }
  body.add(headGroup);

  root.userData.leftLeg = leftLegPivot;
  root.userData.rightLeg = rightLegPivot;
  root.userData.leftArm = leftArmPivot;
  root.userData.rightArm = rightArmPivot;
  root.userData.head = headGroup;
  return root;
}

/**
 * Blocky LEGO Companion Pet Mesh (Sprout Cube yellow cube + twin green sprout leaves)
 */
export function buildPetMesh(pet: PetDef, assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.userData.body = body;

  const mainMat = getToyMaterial(pet.color, { emissive: 0.18, roughness: 0.22, clearcoat: 0.85 });
  const accMat = getToyMaterial(pet.accentColor, { emissive: 0.25, roughness: 0.22 });
  const eyeMat = getToyMaterial('#090D16', { roughness: 0.15 });

  const shadow = new THREE.Mesh(assets.geo.disc1, assets.mat.shadowDisc);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  shadow.scale.setScalar(0.38);
  root.add(shadow);

  if (pet.id === 'dewdrop_slime') {
    addOutlinedPart(body, assets, assets.geo.brick1, mainMat, [0, 0.36, 0], [0.54, 0.5, 0.54]);
    addOutlinedPart(body, assets, assets.geo.cyl1, accMat, [0, 0.72, 0], [0.08, 0.24, 0.08], undefined, 0.03);
    addOutlinedPart(body, assets, assets.geo.brick1, accMat, [-0.14, 0.82, 0], [0.24, 0.08, 0.16], [0, 0, 0.42], 0.035);
    addOutlinedPart(body, assets, assets.geo.brick1, accMat, [0.14, 0.82, 0], [0.24, 0.08, 0.16], [0, 0, -0.42], 0.035);
    addPart(body, assets.geo.brick1, eyeMat, [-0.12, 0.39, 0.28], [0.07, 0.12, 0.04]);
    addPart(body, assets.geo.brick1, eyeMat, [0.12, 0.39, 0.28], [0.07, 0.12, 0.04]);
    addPart(body, assets.geo.brick1, eyeMat, [0, 0.28, 0.28], [0.12, 0.04, 0.04]);
  } else {
    addOutlinedPart(body, assets, assets.geo.brick1, mainMat, [0, 0.34, 0], [0.48, 0.42, 0.48]);
    addOutlinedPart(body, assets, assets.geo.brick1, accMat, [0, 0.58, 0], [0.3, 0.14, 0.3]);
    addBrickStuds(body, assets, accMat, [[0, 0.68, 0]], 0.22);
    addPart(body, assets.geo.brick1, eyeMat, [-0.11, 0.36, 0.24], [0.07, 0.12, 0.04]);
    addPart(body, assets.geo.brick1, eyeMat, [0.11, 0.36, 0.24], [0.07, 0.12, 0.04]);
  }
  return root;
}

/**
 * 4K LEGO Blocky Mother Tree for all 5 Biomes
 */
export function buildMotherTreeMesh(
  owner: 1 | 2,
  mapId: MapId,
  assets: SharedThreeAssets
): THREE.Group {
  const root = new THREE.Group();
  const leafHex =
    owner === 1
      ? mapId === 'twilight_cavern'
        ? '#10B981'
        : mapId === 'magma_forge'
        ? '#F59E0B'
        : mapId === 'frost_glacier'
        ? '#38BDF8'
        : mapId === 'astral_sanctuary'
        ? '#C084FC'
        : '#22C55E'
      : mapId === 'twilight_cavern'
      ? '#7C3AED'
      : mapId === 'magma_forge'
      ? '#EF4444'
      : mapId === 'frost_glacier'
      ? '#6366F1'
      : mapId === 'astral_sanctuary'
      ? '#F43F5E'
      : '#0EA5E9';
  const accentHex =
    mapId === 'astral_sanctuary'
      ? '#FDE047'
      : mapId === 'frost_glacier'
      ? '#BAE6FD'
      : owner === 1
      ? '#FBBF24'
      : '#38BDF8';
  const leafMat = getToyMaterial(leafHex, { emissive: 0.12, roughness: 0.34, clearcoat: 0.35 });
  const leafLightMat = getToyMaterial(
    owner === 1
      ? mapId === 'frost_glacier'
        ? '#BAE6FD'
        : mapId === 'astral_sanctuary'
        ? '#F0ABFC'
        : '#4ADE80'
      : '#A78BFA',
    { emissive: 0.16, roughness: 0.32, clearcoat: 0.35 }
  );
  const gemMat = getToyMaterial(accentHex, { emissive: 0.72, roughness: 0.14, metalness: 0.35 });

  addOutlinedPart(root, assets, assets.geo.brick1, assets.mat.stone, [0, 0.12, 0], [2.6, 0.24, 2.6], undefined, 0.08);
  addPart(
    root,
    assets.geo.ringThin,
    owner === 1 ? assets.mat.p1BaseRing : assets.mat.p2BaseRing,
    [0, 0.25, 0],
    [1.68, 1.68, 1],
    [-Math.PI / 2, 0, 0]
  );

  addOutlinedPart(root, assets, assets.geo.brick1, assets.mat.darkWood, [0, 1.05, 0], [0.82, 1.9, 0.82], undefined, 0.08);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    addOutlinedPart(
      root,
      assets,
      assets.geo.brick1,
      assets.mat.darkWood,
      [Math.cos(a) * 0.66, 0.34, Math.sin(a) * 0.66],
      [0.44, 0.44, 0.68],
      [0, -a, 0],
      0.06
    );
  }

  const canopyGroup = new THREE.Group();
  addOutlinedPart(canopyGroup, assets, assets.geo.brick1, leafMat, [0, 2.2, 0], [2.35, 0.92, 2.35], undefined, 0.09);
  addOutlinedPart(canopyGroup, assets, assets.geo.brick1, leafLightMat, [-0.75, 2.65, 0.55], [1.2, 0.75, 1.2], undefined, 0.08);
  addOutlinedPart(canopyGroup, assets, assets.geo.brick1, leafLightMat, [0.75, 2.65, -0.55], [1.2, 0.75, 1.2], undefined, 0.08);
  addOutlinedPart(canopyGroup, assets, assets.geo.brick1, leafMat, [0, 3.15, 0], [1.45, 0.72, 1.45], undefined, 0.08);

  addBrickStuds(
    canopyGroup,
    assets,
    leafLightMat,
    [
      [-0.4, 3.55, -0.4],
      [0.4, 3.55, -0.4],
      [-0.4, 3.55, 0.4],
      [0.4, 3.55, 0.4],
      [-0.9, 2.7, 0.9],
      [0.9, 2.7, -0.9],
    ],
    0.42
  );

  const gem = addOutlinedPart(canopyGroup, assets, assets.geo.octa1, gemMat, [0, 4.1, 0], [0.42, 0.64, 0.42], undefined, 0.06);
  addOutlinedPart(canopyGroup, assets, assets.geo.brick1, gemMat, [-0.95, 2.35, 0.85], [0.24, 0.24, 0.24], undefined, 0.04);
  addOutlinedPart(canopyGroup, assets, assets.geo.brick1, gemMat, [0.95, 2.35, -0.85], [0.24, 0.24, 0.24], undefined, 0.04);

  root.add(canopyGroup);
  root.userData.canopy = canopyGroup;
  root.userData.crownGem = gem;
  return root;
}

/**
 * Distinct Garden TD Outlined Blocky Models for ALL 45 Units (matching Refs 1-4)
 */
export function buildTowerMesh(
  unit: UnitDef,
  owner: 1 | 2,
  level: number,
  assets: SharedThreeAssets,
  summonerTrait: SummonerTraitId | null = null
): THREE.Group {
  const root = new THREE.Group();
  const bodyMat = getToyMaterial(unit.color, { emissive: 0.12, roughness: 0.28, clearcoat: 0.45 });
  const glowMat = getToyMaterial(unit.glowColor, { emissive: 0.62, roughness: 0.18, clearcoat: 0.65 });
  const stemMat = getToyMaterial('#22A63C', { roughness: 0.42, clearcoat: 0.3 });
  const darkLeafMat = getToyMaterial('#15803D', { roughness: 0.42, clearcoat: 0.3 });
  const barkMat = getToyMaterial('#8D645B', { roughness: 0.62, clearcoat: 0.15 });
  const totemWoodMat = getToyMaterial('#C88D48', { roughness: 0.56, clearcoat: 0.2 });
  const cobblePurpleMat = getToyMaterial('#7A698E', { roughness: 0.58, clearcoat: 0.18 });
  const hiveMat = getToyMaterial('#78350F', { roughness: 0.65, clearcoat: 0.2 });
  const eyeMat = getToyMaterial('#FEF08A', { emissive: 1.05, roughness: 0.08 });

  addPart(
    root,
    assets.geo.ringThin,
    owner === 1 ? assets.mat.p1BaseRing : assets.mat.p2BaseRing,
    [0, 0.03, 0],
    [0.68, 0.68, 1],
    [-Math.PI / 2, 0, 0]
  );
  const plinthMat =
    unit.category === 'summoner'
      ? hiveMat
      : unit.category === 'support'
      ? cobblePurpleMat
      : darkLeafMat;
  addOutlinedPart(root, assets, assets.geo.box1, plinthMat, [0, 0.09, 0], [0.88, 0.16, 0.88], undefined, 0.045);
  addBrickStuds(
    root,
    assets,
    plinthMat,
    [
      [-0.26, 0.19, -0.26],
      [0.26, 0.19, -0.26],
      [-0.26, 0.19, 0.26],
      [0.26, 0.19, 0.26],
    ],
    0.2
  );

  const head = new THREE.Group();
  head.position.set(0, 0.18, 0);
  root.add(head);
  root.userData.head = head;

  if (unit.category === 'farm') {
    if (unit.id === 1) {
      // Ref 4 Iconic Blocky Sunflower: slender tilted green stem, twin pointed ground leaf blades, brown seed cube face with slit eyes + 8 tilted yellow brick petals!
      addOutlinedPart(head, assets, assets.geo.box1, stemMat, [-0.03, 0.36, 0], [0.16, 0.68, 0.16], [0, 0, -0.09], 0.04);
      addOutlinedPart(head, assets, assets.geo.box1, stemMat, [-0.22, 0.07, 0.16], [0.46, 0.08, 0.22], [0, 0.38, 0.08], 0.035);
      addOutlinedPart(head, assets, assets.geo.box1, stemMat, [0.22, 0.07, -0.16], [0.46, 0.08, 0.22], [0, -0.38, -0.08], 0.035);
      addOutlinedPart(head, assets, assets.geo.box1, darkLeafMat, [-0.12, 0.56, 0.24], [0.14, 0.09, 0.3], [-0.45, 0.2, 0], 0.035);
      addOutlinedPart(head, assets, assets.geo.box1, darkLeafMat, [-0.12, 0.56, -0.24], [0.14, 0.09, 0.3], [0.45, -0.2, 0], 0.035);

      const seedCenter = getToyMaterial('#783F1D', { roughness: 0.52, clearcoat: 0.2 });
      addOutlinedPart(head, assets, assets.geo.box1, seedCenter, [0.04, 0.86, 0], [0.18, 0.44, 0.44], [0, 0, -0.12], 0.045);
      addTowerEyes(head, assets, eyeMat, 0.14, 0.88, 0.1, 'dark_slit', true);

      const petals = new THREE.Group();
      petals.position.set(-0.02, 0.86, 0);
      petals.rotation.z = -0.12;
      const petalYellow = getToyMaterial('#FACC15', { emissive: 0.16, roughness: 0.28 });
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI * 2) / 8;
        addOutlinedPart(
          petals,
          assets,
          assets.geo.box1,
          petalYellow,
          [0, Math.sin(a) * 0.34, Math.cos(a) * 0.34],
          [0.08, 0.2, 0.22],
          [a, 0.16, 0],
          0.038
        );
      }
      head.add(petals);
      root.userData.petals = petals;
      const orb = addOutlinedPart(head, assets, assets.geo.octa1, glowMat, [0.04, 1.42, 0], [0.22, 0.28, 0.22], undefined, 0.04);
      root.userData.orb = orb;
    } else if (unit.id === 41) {
      // Honeycomb Apiary Farm
      addOutlinedPart(head, assets, assets.geo.brick1, assets.mat.wood, [0, 0.16, 0], [0.74, 0.22, 0.74]);
      addOutlinedPart(head, assets, assets.geo.cyl1, bodyMat, [0, 0.48, 0], [0.58, 0.42, 0.58]);
      addOutlinedPart(head, assets, assets.geo.cone1, assets.mat.goldTrim, [0, 0.84, 0], [0.64, 0.34, 0.64]);
      addTowerEyes(head, assets, eyeMat, 0.28, 0.5, 0.1, 'recessed_glow');
      const orb = new THREE.Group();
      orb.position.set(0, 0.82, 0);
      addOutlinedPart(orb, assets, assets.geo.brick1, glowMat, [0.42, 0, 0], [0.18, 0.14, 0.14], undefined, 0.035);
      head.add(orb);
      root.userData.orb = orb;
    } else if (unit.id === 42) {
      // Astral Hydro-Pod
      addOutlinedPart(head, assets, assets.geo.brick1, assets.mat.stone, [0, 0.14, 0], [0.84, 0.2, 0.84]);
      addOutlinedPart(head, assets, assets.geo.cyl1, bodyMat, [-0.32, 0.44, 0], [0.14, 0.62, 0.14]);
      addOutlinedPart(head, assets, assets.geo.cyl1, bodyMat, [0.32, 0.44, 0], [0.14, 0.62, 0.14]);
      const orb = addOutlinedPart(head, assets, assets.geo.icosa1, glowMat, [0, 0.78, 0], [0.44, 0.44, 0.44]);
      root.userData.orb = orb;
      const petals = addPart(head, assets.geo.torus1, assets.mat.crystalTrim, [0, 0.78, 0], [0.72, 0.72, 0.72], [Math.PI / 2.4, 0.3, 0]);
      root.userData.petals = petals;
    } else {
      // #2 Dewdrop Crystal Greenhouse
      addOutlinedPart(head, assets, assets.geo.brick1, assets.mat.stone, [0, 0.12, 0], [0.82, 0.2, 0.82]);
      addPart(head, assets.geo.brick1, assets.mat.glassDome, [0, 0.48, 0], [0.72, 0.58, 0.72]);
      const orb = addOutlinedPart(head, assets, assets.geo.octa1, glowMat, [0, 0.48, 0], [0.34, 0.46, 0.34]);
      root.userData.orb = orb;
      const petals = addPart(head, assets.geo.torus1, assets.mat.crystalTrim, [0, 0.82, 0], [0.65, 0.65, 0.65], [Math.PI / 2, 0, 0]);
      root.userData.petals = petals;
    }
  } else if (unit.category === 'support') {
    // Ref 3 Iconic Ancient Carved Rune Pillar Totem! Purple cobblestone plinth + tan totem trunk + dark slit eyes + twig arms with cube leaves + forked crown cradling glowing orb!
    const auraRing = new THREE.Mesh(assets.geo.ringThin, assets.mat.supportAuraGlow);
    auraRing.rotation.x = -Math.PI / 2;
    auraRing.position.set(0, 0.05, 0);
    auraRing.scale.setScalar(1.38);
    root.add(auraRing);
    root.userData.auraRing = auraRing;

    const pillarTone = unit.id === 44 ? getToyMaterial('#D99B4E', { roughness: 0.52 }) : unit.id === 45 ? bodyMat : totemWoodMat;
    const crownLeafMat = unit.id === 45 ? glowMat : stemMat;

    // Purple cobblestone stepped plinth + corner buttress roots
    addOutlinedPart(head, assets, assets.geo.box1, cobblePurpleMat, [0, 0.16, 0], [0.76, 0.3, 0.76], undefined, 0.05);
    addOutlinedPart(head, assets, assets.geo.box1, pillarTone, [0, 0.62, 0], [0.46, 0.74, 0.46], undefined, 0.05);
    // Buttress wooden roots gripping cobble base
    addOutlinedPart(head, assets, assets.geo.box1, pillarTone, [0, 0.32, 0.36], [0.16, 0.46, 0.22], [-0.45, 0, 0], 0.04);
    addOutlinedPart(head, assets, assets.geo.box1, pillarTone, [0, 0.32, -0.36], [0.16, 0.46, 0.22], [0.45, 0, 0], 0.04);

    // Carved black vertical slit eyes on totem trunk (Ref 3)
    addTowerEyes(head, assets, eyeMat, 0.24, 0.56, 0.11, 'dark_slit');

    // Crooked leafy twig arms with bright green voxel leaf cubes
    addOutlinedPart(head, assets, assets.geo.box1, pillarTone, [0.04, 0.72, 0.36], [0.1, 0.1, 0.36], [0.45, 0, 0], 0.035);
    addOutlinedPart(head, assets, assets.geo.box1, crownLeafMat, [0.04, 0.86, 0.52], [0.22, 0.2, 0.22], [0.2, 0.3, 0], 0.04);
    addOutlinedPart(head, assets, assets.geo.box1, pillarTone, [0.04, 0.66, -0.36], [0.1, 0.1, 0.36], [-0.45, 0, 0], 0.035);
    addOutlinedPart(head, assets, assets.geo.box1, crownLeafMat, [0.04, 0.8, -0.52], [0.22, 0.2, 0.22], [-0.2, -0.3, 0], 0.04);

    // Forked diamond/arch cradle at top framing glowing crystal core (Ref 3)
    addOutlinedPart(head, assets, assets.geo.box1, pillarTone, [0, 1.12, 0.26], [0.16, 0.44, 0.16], [0.38, 0, 0], 0.04);
    addOutlinedPart(head, assets, assets.geo.box1, pillarTone, [0, 1.12, -0.26], [0.16, 0.44, 0.16], [-0.38, 0, 0], 0.04);
    addOutlinedPart(head, assets, assets.geo.box1, pillarTone, [0, 1.46, 0.22], [0.16, 0.32, 0.16], [-0.28, 0, 0], 0.04);
    addOutlinedPart(head, assets, assets.geo.box1, pillarTone, [0, 1.46, -0.22], [0.16, 0.32, 0.16], [0.28, 0, 0], 0.04);

    const coreMat = unit.id === 43 ? getToyMaterial('#D946EF', { emissive: 0.95 }) : glowMat;
    const orb = addOutlinedPart(head, assets, assets.geo.octa1, coreMat, [0, 1.24, 0], [0.26, 0.32, 0.26], undefined, 0.04);
    root.userData.orb = orb;
    const petals = addPart(head, assets.geo.torus1, unit.id === 43 ? assets.mat.astralTrim : glowMat, [0, 1.24, 0], [0.54, 0.54, 0.54], [0, Math.PI / 2, 0]);
    root.userData.petals = petals;
  } else if (unit.category === 'summoner') {
    const isBossHome = unit.id >= 39;
    const isSkyNest = unit.bug?.layer === 'airborne';
    const isSubNest = unit.bug?.layer === 'underground' || unit.bug?.hybridToLayer === 'airborne';

    addOutlinedPart(head, assets, assets.geo.brick1, hiveMat, [0, 0.24, 0], [0.84, 0.4, 0.84]);
    addOutlinedPart(head, assets, assets.geo.brick1, bodyMat, [0, 0.54, 0], [0.62, 0.32, 0.62]);
    addPart(head, assets.geo.box1, glowMat, [0.34, 0.3, 0], [0.1, 0.28, 0.32]);
    addTowerEyes(head, assets, eyeMat, 0.32, 0.56, 0.12, 'recessed_glow');

    if (isSkyNest) {
      addOutlinedPart(head, assets, assets.geo.cyl1, bodyMat, [0, 0.92, 0], [0.22, 0.58, 0.22], undefined, 0.04);
      const petals = addPart(head, assets.geo.torus1, glowMat, [0, 1.15, 0], [0.54, 0.54, 0.54], [Math.PI / 2, 0, 0]);
      root.userData.petals = petals;
      const orb = addOutlinedPart(head, assets, assets.geo.octa1, glowMat, [0, 1.32, 0], [0.26, 0.34, 0.26], undefined, 0.04);
      root.userData.orb = orb;
    } else if (isSubNest) {
      addOutlinedPart(head, assets, assets.geo.cone1, hiveMat, [0, 0.88, 0], [0.56, 0.46, 0.56]);
      const orb = addOutlinedPart(head, assets, assets.geo.cone1, glowMat, [0, 1.05, 0], [0.24, 0.38, 0.24], undefined, 0.04);
      root.userData.orb = orb;
    } else {
      addOutlinedPart(head, assets, assets.geo.cone1, glowMat, [0, 0.92, 0], [isBossHome ? 0.54 : 0.38, isBossHome ? 0.56 : 0.42, isBossHome ? 0.54 : 0.38]);
    }
    if (isBossHome) {
      addOutlinedPart(head, assets, assets.geo.brick1, assets.mat.goldTrim, [-0.46, 0.64, 0], [0.18, 0.66, 0.18], undefined, 0.04);
      addOutlinedPart(head, assets, assets.geo.brick1, assets.mat.goldTrim, [0.46, 0.64, 0], [0.18, 0.66, 0.18], undefined, 0.04);
    }
  } else {
    // === 18 UNIQUE PLANT DEFENDERS (Exact Garden TD Outlined Voxel Aesthetic: Refs 1-4) ===
    const barrelGroup = new THREE.Group();
    head.add(barrelGroup);
    root.userData.barrel = barrelGroup;

    if (unit.id === 8 || unit.id === 13 || unit.id === 17) {
      // Ref 4 MOSSY BRICK GOLEM SILHOUETTE (#8 Root-Thumper Bamboo, #13 Bramble Mortar Oak, #17 Tectonic Bonsai)
      const rockMat = unit.id === 17 ? getToyMaterial('#A16207', { roughness: 0.55 }) : barkMat;
      const mossMat = unit.id === 8 ? glowMat : stemMat;
      // Chunky legs + feet
      addOutlinedPart(head, assets, assets.geo.box1, rockMat, [0.02, 0.22, 0.22], [0.28, 0.36, 0.26], undefined, 0.045);
      addOutlinedPart(head, assets, assets.geo.box1, rockMat, [0.02, 0.22, -0.22], [0.28, 0.36, 0.26], undefined, 0.045);
      // Heavy blocky torso + thick fists
      addOutlinedPart(head, assets, assets.geo.box1, rockMat, [0, 0.62, 0], [0.54, 0.56, 0.64], undefined, 0.055);
      addOutlinedPart(barrelGroup, assets, assets.geo.box1, rockMat, [0.14, 0.54, 0.48], [0.3, 0.46, 0.26], [0, 0, -0.22], 0.045);
      addOutlinedPart(barrelGroup, assets, assets.geo.box1, rockMat, [0.14, 0.54, -0.48], [0.3, 0.46, 0.26], [0, 0, -0.22], 0.045);
      // Green moss shoulder & crown patches + top sprout twig
      addOutlinedPart(head, assets, assets.geo.box1, mossMat, [-0.02, 0.94, 0], [0.5, 0.16, 0.62], undefined, 0.045);
      addOutlinedPart(head, assets, assets.geo.box1, mossMat, [0.02, 0.78, 0.48], [0.24, 0.14, 0.24], undefined, 0.035);
      addOutlinedPart(head, assets, assets.geo.box1, mossMat, [0.02, 0.78, -0.48], [0.24, 0.14, 0.24], undefined, 0.035);
      addOutlinedPart(head, assets, assets.geo.box1, darkLeafMat, [-0.04, 1.12, 0.08], [0.18, 0.24, 0.18], [0.2, 0, 0], 0.04);
      // Dark recessed face + twin glowing yellow rectangular eyes (Ref 4)
      addTowerEyes(head, assets, eyeMat, 0.29, 0.7, 0.13, 'recessed_glow');
      if (unit.id === 17) {
        const orb = addOutlinedPart(barrelGroup, assets, assets.geo.box1, glowMat, [0.04, 1.38, 0], [0.34, 0.34, 0.34], [0.4, 0.5, 0.2], 0.045);
        root.userData.orb = orb;
      }
    } else if (unit.id === 4 || unit.id === 14 || unit.id === 16 || unit.id === 18) {
      // Ref 2 CRIMSON RADIAL THORN BLOSSOM / INFERNO / VOID / TESLA (#4, #14, #16, #18)
      const thornPetalMat = unit.id === 4 ? getToyMaterial('#DC2626', { roughness: 0.32 }) : bodyMat;
      const spikeMat = unit.id === 16 ? eyeMat : unit.id === 18 ? glowMat : getToyMaterial('#FB923C', { emissive: 0.92, roughness: 0.14 });
      // Twisting green stem + curving thorny background tendrils (Ref 2)
      addOutlinedPart(head, assets, assets.geo.box1, darkLeafMat, [-0.06, 0.32, 0], [0.2, 0.62, 0.2], [0, 0, 0.14], 0.04);
      for (const side of [-1, 1]) {
        addOutlinedPart(head, assets, assets.geo.box1, stemMat, [-0.2, 0.62, side * 0.34], [0.1, 0.42, 0.1], [side * 0.55, 0, -0.35], 0.035);
        addOutlinedPart(head, assets, assets.geo.box1, darkLeafMat, [-0.32, 0.96, side * 0.52], [0.08, 0.32, 0.08], [side * -0.4, 0, 0.45], 0.03);
      }
      // Pitch-black recessed square face with twin bright glowing slit eyes!
      addOutlinedPart(head, assets, assets.geo.box1, getToyMaterial('#090D16', { roughness: 0.4 }), [0.04, 0.78, 0], [0.28, 0.42, 0.4], undefined, 0.03);
      addTowerEyes(head, assets, eyeMat, 0.19, 0.78, 0.1, 'recessed_glow');

      // 6 Radial brick petals studded with glowing orange/gold spikes (Ref 2)
      const petals = new THREE.Group();
      petals.position.set(0.06, 0.78, 0);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        const py = Math.sin(a) * 0.36;
        const pz = Math.cos(a) * 0.36;
        addOutlinedPart(petals, assets, assets.geo.box1, thornPetalMat, [0, py, pz], [0.16, 0.24, 0.26], [a, 0, 0], 0.04);
        addPart(petals, assets.geo.box1, spikeMat, [0.08, py * 1.15, pz * 1.15], [0.14, 0.07, 0.07], [a, 0, 0]);
        addPart(petals, assets.geo.box1, spikeMat, [-0.04, py * 1.35, pz * 1.35], [0.07, 0.07, 0.14], [a, 0, 0]);
      }
      head.add(petals);
      root.userData.petals = petals;

      if (unit.id === 16 || unit.id === 14) {
        addOutlinedPart(barrelGroup, assets, assets.geo.box1, thornPetalMat, [0.3, 0.74, 0.16], [0.36, 0.12, 0.12], [0, 0, 0.2], 0.035);
        addOutlinedPart(barrelGroup, assets, assets.geo.box1, thornPetalMat, [0.3, 0.74, -0.16], [0.36, 0.12, 0.12], [0, 0, -0.2], 0.035);
      }
      if (unit.id === 18) {
        const orb = addOutlinedPart(head, assets, assets.geo.octa1, glowMat, [0.04, 1.38, 0], [0.24, 0.32, 0.24], undefined, 0.04);
        root.userData.orb = orb;
      }
    } else if (unit.id === 6 || unit.id === 7 || unit.id === 9 || unit.id === 12) {
      // Ref 1 Right Character: ARCHED STEM + HOODED PITCHER SNOUT WITH GLOWING RECESS MOUTH-EYES (#6, #7, #9, #12)
      addOutlinedPart(head, assets, assets.geo.box1, stemMat, [-0.14, 0.32, 0], [0.18, 0.62, 0.18], [0, 0, -0.28], 0.04);
      addOutlinedPart(head, assets, assets.geo.box1, darkLeafMat, [-0.26, 0.66, 0], [0.18, 0.38, 0.18], [0, 0, 0.35], 0.04);
      addOutlinedPart(head, assets, assets.geo.box1, stemMat, [0.16, 0.07, 0.18], [0.38, 0.08, 0.16], [0, 0.4, 0], 0.035);
      addOutlinedPart(head, assets, assets.geo.box1, stemMat, [0.16, 0.07, -0.18], [0.38, 0.08, 0.16], [0, -0.4, 0], 0.035);
      // Hooded snout facing +X with black recessed throat and glowing eyes (Ref 1 right)
      addOutlinedPart(barrelGroup, assets, assets.geo.box1, bodyMat, [0.12, 0.84, 0], [0.54, 0.42, 0.48], undefined, 0.05);
      addOutlinedPart(barrelGroup, assets, assets.geo.box1, glowMat, [0.08, 1.07, 0], [0.58, 0.1, 0.52], [0, 0, 0.08], 0.04);
      addTowerEyes(barrelGroup, assets, eyeMat, 0.41, 0.82, 0.11, 'recessed_glow');
      if (unit.id === 7) {
        const orb = addOutlinedPart(barrelGroup, assets, assets.geo.icosa1, glowMat, [0.08, 1.28, 0], [0.42, 0.42, 0.42], undefined, 0.04);
        root.userData.orb = orb;
      }
    } else if (unit.id === 19 || unit.id === 20) {
      // Mythics (#19 Solar Helios Sunflower — Giant Blazing Ref 4/1 Sunflower, #20 World-Tree Yggdrasil — Tiered Canopy Ref 1 Center)
      if (unit.id === 19) {
        addOutlinedPart(head, assets, assets.geo.box1, stemMat, [-0.04, 0.48, 0], [0.2, 0.92, 0.2], [0, 0, -0.08], 0.045);
        addOutlinedPart(head, assets, assets.geo.box1, darkLeafMat, [-0.24, 0.08, 0.22], [0.52, 0.1, 0.24], [0, 0.4, 0], 0.04);
        addOutlinedPart(head, assets, assets.geo.box1, darkLeafMat, [0.24, 0.08, -0.22], [0.52, 0.1, 0.24], [0, -0.4, 0], 0.04);
        addOutlinedPart(head, assets, assets.geo.box1, getToyMaterial('#9A3412', { roughness: 0.45 }), [0.04, 1.04, 0], [0.24, 0.52, 0.52], [0, 0, -0.1], 0.05);
        addTowerEyes(head, assets, eyeMat, 0.17, 1.06, 0.12, 'recessed_glow', true);
        const petals = new THREE.Group();
        petals.position.set(0, 1.04, 0);
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI * 2) / 10;
          addOutlinedPart(petals, assets, assets.geo.box1, glowMat, [0, Math.sin(a) * 0.44, Math.cos(a) * 0.44], [0.1, 0.22, 0.24], [a, 0.18, 0], 0.04);
        }
        head.add(petals);
        root.userData.petals = petals;
        const orb = addOutlinedPart(head, assets, assets.geo.octa1, assets.mat.goldTrim, [0, 1.66, 0], [0.34, 0.46, 0.34], undefined, 0.05);
        root.userData.orb = orb;
      } else {
        // #20 Yggdrasil Sapling: Multi-tiered jagged canopy slabs + fierce slit eyes + glowing arm cannons (Ref 1 center)
        addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0, 0.42, 0], [0.34, 0.82, 0.34], undefined, 0.05);
        addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0.02, 0.88, 0], [0.46, 0.46, 0.46], undefined, 0.05);
        addTowerEyes(head, assets, eyeMat, 0.27, 0.9, 0.1, 'dark_slit', true);
        // Stacked flared horizontal canopy plates (Ref 1 center)
        addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0, 1.18, 0], [0.88, 0.12, 0.92], undefined, 0.045);
        addOutlinedPart(head, assets, assets.geo.box1, glowMat, [0, 1.35, 0], [0.7, 0.1, 0.72], undefined, 0.04);
        addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0, 1.5, 0], [0.5, 0.1, 0.52], undefined, 0.04);
        // Outstretched glowing blade-arms
        addOutlinedPart(barrelGroup, assets, assets.geo.box1, glowMat, [0.22, 0.62, 0.42], [0.52, 0.16, 0.18], [0, -0.32, 0.18], 0.04);
        addOutlinedPart(barrelGroup, assets, assets.geo.box1, glowMat, [0.22, 0.62, -0.42], [0.52, 0.16, 0.18], [0, 0.32, 0.18], 0.04);
        const orb = addOutlinedPart(head, assets, assets.geo.octa1, glowMat, [0, 1.78, 0], [0.28, 0.38, 0.28], undefined, 0.04);
        root.userData.orb = orb;
      }
    } else {
      // Ref 1 CENTER / LEFT TIERED CANOPY & FLAME DEFENDERS (#3 Pea, #5 Clover, #10 Twin Gatling, #11 Cactus, #15 Lotus)
      addOutlinedPart(head, assets, assets.geo.box1, stemMat, [0, 0.28, 0], [0.24, 0.52, 0.24], undefined, 0.045);
      addOutlinedPart(head, assets, assets.geo.box1, darkLeafMat, [-0.22, 0.1, 0.2], [0.4, 0.08, 0.18], [0, 0.45, 0], 0.035);
      addOutlinedPart(head, assets, assets.geo.box1, darkLeafMat, [-0.22, 0.1, -0.2], [0.4, 0.08, 0.18], [0, -0.45, 0], 0.035);
      addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0, 0.66, 0], [0.46, 0.46, 0.46], undefined, 0.05);
      // Fierce slanted brows + vertical dark slit eyes (Ref 1)
      addTowerEyes(head, assets, eyeMat, 0.25, 0.68, 0.1, 'dark_slit', true);

      // Stacked flat canopy crown plates (Ref 1 center)
      addOutlinedPart(head, assets, assets.geo.box1, bodyMat, [0, 0.96, 0], [0.76, 0.1, 0.8], undefined, 0.04);
      addOutlinedPart(head, assets, assets.geo.box1, glowMat, [0, 1.12, 0], [0.56, 0.09, 0.58], undefined, 0.038);

      if (unit.id === 10) {
        addOutlinedPart(barrelGroup, assets, assets.geo.cyl1, glowMat, [0.34, 0.68, 0.14], [0.14, 0.42, 0.14], [0, 0, Math.PI / 2], 0.035);
        addOutlinedPart(barrelGroup, assets, assets.geo.cyl1, glowMat, [0.34, 0.56, -0.14], [0.14, 0.42, 0.14], [0, 0, Math.PI / 2], 0.035);
      } else if (unit.id === 11 || unit.id === 15) {
        const orb = addOutlinedPart(head, assets, assets.geo.octa1, glowMat, [0, 1.36, 0], [0.28, 0.42, 0.28], undefined, 0.04);
        root.userData.orb = orb;
        const petals = addPart(head, assets.geo.torus1, glowMat, [0, 1.16, 0], [0.54, 0.54, 0.54], [Math.PI / 2, 0, 0]);
        root.userData.petals = petals;
      } else {
        addOutlinedPart(barrelGroup, assets, assets.geo.cyl1, glowMat, [0.32, 0.58, 0], [0.2, 0.36, 0.2], [0, 0, Math.PI / 2], 0.038);
      }
      if (unit.id === 5) {
        const petals = new THREE.Group();
        petals.position.set(0, 1.24, 0);
        addOutlinedPart(petals, assets, assets.geo.box1, glowMat, [0, 0, 0], [0.64, 0.07, 0.16], undefined, 0.03);
        addOutlinedPart(petals, assets, assets.geo.box1, glowMat, [0, 0, 0], [0.16, 0.07, 0.64], undefined, 0.03);
        head.add(petals);
        root.userData.petals = petals;
      }
    }
  }

  // Upgrade Lv. 2-5 Golden / Crystal LEGO Crown Bars
  if (level >= 2) {
    const trimMat = level >= 4 ? assets.mat.crystalTrim : assets.mat.goldTrim;
    addPart(root, assets.geo.torus1, trimMat, [0, 0.22, 0], [0.84, 0.84, 0.84], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < Math.min(4, level - 1); i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      addOutlinedPart(head, assets, assets.geo.brick1, trimMat, [Math.cos(a) * 0.42, 0.14, Math.sin(a) * 0.42], [0.13, 0.2, 0.13], undefined, 0.03);
    }
  }

  // Distinct Summoner Trait Aura Crest when mutated
  if (unit.category === 'summoner' && summonerTrait) {
    const traitColor =
      summonerTrait === 'armored' ? '#94A3B8' : summonerTrait === 'disruptor' ? '#C084FC' : '#38BDF8';
    const traitMat = getToyMaterial(traitColor, {
      emissive: summonerTrait === 'armored' ? 0.22 : 0.72,
      metalness: summonerTrait === 'armored' ? 0.78 : 0.25,
      roughness: 0.2,
    });
    addPart(root, assets.geo.torus1, traitMat, [0, 0.08, 0], [1.14, 1.14, 1.14], [Math.PI / 2, 0, 0]);
    if (summonerTrait === 'armored') {
      addOutlinedPart(head, assets, assets.geo.brick1, traitMat, [0, 0.36, 0.46], [0.54, 0.28, 0.12], undefined, 0.035);
      addOutlinedPart(head, assets, assets.geo.brick1, traitMat, [0, 0.36, -0.46], [0.54, 0.28, 0.12], undefined, 0.035);
    } else if (summonerTrait === 'disruptor') {
      addOutlinedPart(head, assets, assets.geo.icosa1, traitMat, [-0.42, 0.84, 0], [0.22, 0.22, 0.22], undefined, 0.035);
      addOutlinedPart(head, assets, assets.geo.icosa1, traitMat, [0.42, 0.84, 0], [0.22, 0.22, 0.22], undefined, 0.035);
    } else {
      addOutlinedPart(head, assets, assets.geo.cone1, traitMat, [-0.46, 0.86, 0], [0.16, 0.46, 0.28], [0, 0, 0.4], 0.035);
      addOutlinedPart(head, assets, assets.geo.cone1, traitMat, [0.46, 0.86, 0], [0.16, 0.46, 0.28], [0, 0, -0.4], 0.035);
    }
  }

  const s = 1 + (level - 1) * 0.065;
  root.scale.setScalar(s);
  return root;
}

/**
 * Outlined Blocky LEGO Bug & Boss Meshes
 */
export function buildBugMesh(
  bug: BugTemplate,
  assets: SharedThreeAssets,
  summonerTrait: SummonerTraitId | null = null
): THREE.Group {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.userData.body = body;

  const baseScale = Math.max(0.45, bug.size / 14);
  const shellMat = getToyMaterial(bug.color, {
    emissive: bug.isBoss ? 0.26 : 0.08,
    roughness: 0.28,
    metalness: bug.shape === 'beetle' || bug.shape === 'scorpion' ? 0.3 : 0.06,
    clearcoat: 0.65,
  });
  const accMat = getToyMaterial(bug.accentColor, { emissive: 0.48, roughness: 0.18, clearcoat: 0.75 });
  const eyeMat = getToyMaterial('#FEF08A', { emissive: 0.95, roughness: 0.1 });

  const shadow = new THREE.Mesh(assets.geo.disc1, assets.mat.shadowDisc);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  shadow.scale.setScalar(0.54 * baseScale);
  root.add(shadow);

  if (bug.shape === 'worm' || bug.shape === 'centipede' || bug.shape === 'grub' || bug.shape === 'wyrm_boss') {
    const segs = bug.isBoss ? 5 : 4;
    for (let i = 0; i < segs; i++) {
      const sc = (1 - i * 0.12) * baseScale * 0.44;
      addOutlinedPart(body, assets, assets.geo.brick1, i % 2 === 0 ? shellMat : accMat, [-i * 0.36 * baseScale, 0.26 * baseScale, 0], [sc, sc * 0.9, sc], undefined, 0.045);
    }
    addPart(body, assets.geo.box1, eyeMat, [0.22 * baseScale, 0.34 * baseScale, 0.12 * baseScale], [0.06 * baseScale, 0.13 * baseScale, 0.06 * baseScale]);
    addPart(body, assets.geo.box1, eyeMat, [0.22 * baseScale, 0.34 * baseScale, -0.12 * baseScale], [0.06 * baseScale, 0.13 * baseScale, 0.06 * baseScale]);
  } else {
    addOutlinedPart(body, assets, assets.geo.brick1, shellMat, [0, 0.28 * baseScale, 0], [0.58 * baseScale, 0.42 * baseScale, 0.44 * baseScale], undefined, 0.05);
    addOutlinedPart(body, assets, assets.geo.brick1, accMat, [0.32 * baseScale, 0.28 * baseScale, 0], [0.3 * baseScale, 0.3 * baseScale, 0.34 * baseScale], undefined, 0.045);
    addPart(body, assets.geo.box1, eyeMat, [0.47 * baseScale, 0.33 * baseScale, 0.1 * baseScale], [0.05 * baseScale, 0.13 * baseScale, 0.06 * baseScale]);
    addPart(body, assets.geo.box1, eyeMat, [0.47 * baseScale, 0.33 * baseScale, -0.1 * baseScale], [0.05 * baseScale, 0.13 * baseScale, 0.06 * baseScale]);
    addBrickStuds(body, assets, accMat, [[0, 0.52 * baseScale, 0]], 0.24 * baseScale);

    for (const side of [-1, 1]) {
      for (const lx of [-0.18, 0, 0.18]) {
        addOutlinedPart(
          body,
          assets,
          assets.geo.brick1,
          accMat,
          [lx * baseScale, 0.14 * baseScale, side * 0.28 * baseScale],
          [0.1 * baseScale, 0.22 * baseScale, 0.1 * baseScale],
          undefined,
          0.03
        );
      }
    }
  }

  if (bug.isBoss) {
    addOutlinedPart(body, assets, assets.geo.octa1, assets.mat.goldTrim, [0.34 * baseScale, 0.64 * baseScale, 0], [0.28 * baseScale, 0.38 * baseScale, 0.28 * baseScale], undefined, 0.05);
    addOutlinedPart(body, assets, assets.geo.cone1, assets.mat.goldTrim, [0.55 * baseScale, 0.35 * baseScale, 0.16 * baseScale], [0.14 * baseScale, 0.48 * baseScale, 0.14 * baseScale], [0, 0, -Math.PI / 2.3], 0.04);
    addOutlinedPart(body, assets, assets.geo.cone1, assets.mat.goldTrim, [0.55 * baseScale, 0.35 * baseScale, -0.16 * baseScale], [0.14 * baseScale, 0.48 * baseScale, 0.14 * baseScale], [0, 0, -Math.PI / 2.3], 0.04);
  }

  if (bug.layer === 'airborne' || bug.hybridToLayer === 'airborne') {
    const wingGroup = new THREE.Group();
    const wingL = addPart(
      wingGroup,
      assets.geo.brick1,
      assets.mat.wingTranslucent,
      [-0.04 * baseScale, 0.5 * baseScale, 0.42 * baseScale],
      [0.44 * baseScale, 0.05, 0.72 * baseScale]
    );
    const wingR = addPart(
      wingGroup,
      assets.geo.brick1,
      assets.mat.wingTranslucent,
      [-0.04 * baseScale, 0.5 * baseScale, -0.42 * baseScale],
      [0.44 * baseScale, 0.05, 0.72 * baseScale]
    );
    wingGroup.visible = bug.layer === 'airborne';
    body.add(wingGroup);
    root.userData.wingGroup = wingGroup;
    root.userData.wings = [wingL, wingR];
  }

  if (bug.layer === 'underground') {
    const subGroup = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      addOutlinedPart(subGroup, assets, assets.geo.brick1, assets.mat.soil, [Math.cos(a) * 0.45 * baseScale, 0.28, Math.sin(a) * 0.45 * baseScale], [0.22 * baseScale, 0.26 * baseScale, 0.22 * baseScale], undefined, 0.035);
    }
    root.add(subGroup);
    root.userData.subGroup = subGroup;
  }

  if (summonerTrait === 'armored') {
    const armorMat = getToyMaterial('#CBD5E1', { metalness: 0.84, roughness: 0.24, clearcoat: 0.9 });
    addOutlinedPart(body, assets, assets.geo.brick1, armorMat, [0, 0.54 * baseScale, 0], [0.64 * baseScale, 0.14 * baseScale, 0.52 * baseScale], undefined, 0.04);
    addOutlinedPart(body, assets, assets.geo.brick1, armorMat, [0.36 * baseScale, 0.28 * baseScale, 0], [0.22 * baseScale, 0.26 * baseScale, 0.46 * baseScale], undefined, 0.04);
    addOutlinedPart(body, assets, assets.geo.brick1, armorMat, [-0.1 * baseScale, 0.3 * baseScale, 0.28 * baseScale], [0.42 * baseScale, 0.24 * baseScale, 0.1 * baseScale], undefined, 0.035);
    addOutlinedPart(body, assets, assets.geo.brick1, armorMat, [-0.1 * baseScale, 0.3 * baseScale, -0.28 * baseScale], [0.42 * baseScale, 0.24 * baseScale, 0.1 * baseScale], undefined, 0.035);
  } else if (summonerTrait === 'disruptor') {
    const sporeMat = getToyMaterial('#C084FC', { emissive: 0.78, roughness: 0.18 });
    addOutlinedPart(body, assets, assets.geo.icosa1, sporeMat, [-0.1 * baseScale, 0.54 * baseScale, 0.14 * baseScale], [0.2 * baseScale, 0.2 * baseScale, 0.2 * baseScale], undefined, 0.035);
    addOutlinedPart(body, assets, assets.geo.icosa1, sporeMat, [-0.1 * baseScale, 0.54 * baseScale, -0.14 * baseScale], [0.2 * baseScale, 0.2 * baseScale, 0.2 * baseScale], undefined, 0.035);
    addOutlinedPart(body, assets, assets.geo.icosa1, sporeMat, [-0.28 * baseScale, 0.44 * baseScale, 0], [0.22 * baseScale, 0.22 * baseScale, 0.22 * baseScale], undefined, 0.035);
  } else if (summonerTrait === 'swift') {
    const swiftMat = getToyMaterial('#38BDF8', { emissive: 0.82, roughness: 0.15 });
    addOutlinedPart(body, assets, assets.geo.cone1, swiftMat, [-0.16 * baseScale, 0.42 * baseScale, 0.3 * baseScale], [0.12 * baseScale, 0.38 * baseScale, 0.12 * baseScale], [0.25, 0, 1.15], 0.035);
    addOutlinedPart(body, assets, assets.geo.cone1, swiftMat, [-0.16 * baseScale, 0.42 * baseScale, -0.3 * baseScale], [0.12 * baseScale, 0.38 * baseScale, 0.12 * baseScale], [-0.25, 0, 1.15], 0.035);
    addOutlinedPart(body, assets, assets.geo.brick1, swiftMat, [-0.36 * baseScale, 0.32 * baseScale, 0], [0.28 * baseScale, 0.12 * baseScale, 0.16 * baseScale], undefined, 0.035);
  }

  return root;
}

export interface LobbyNpcVisualConfig {
  id: string;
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
}

export function buildLobbyNpcMesh(
  npc: LobbyNpcVisualConfig,
  assets: SharedThreeAssets
): THREE.Group {
  const root = new THREE.Group();
  const shirtMat = getToyMaterial(npc.shirtColor, { roughness: 0.28, clearcoat: 0.72 });
  const trimMat = getToyMaterial(npc.trimColor, { emissive: 0.35, roughness: 0.22, metalness: 0.3 });
  const hatMat = getToyMaterial(npc.hatColor, { roughness: 0.38, metalness: 0.12 });
  const visorMat = getToyMaterial(npc.visorColor, { emissive: 0.75, roughness: 0.14 });
  const darkMat = getToyMaterial('#1E293B', { roughness: 0.55 });
  const skinMat = getToyMaterial('#FDE68A', { roughness: 0.34, clearcoat: 0.5 });

  const ring = new THREE.Mesh(
    assets.geo.ringThin,
    getToyMaterial(npc.trimColor, { emissive: 0.55 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  ring.scale.setScalar(1.35);
  root.add(ring);
  root.userData.ring = ring;

  const counterBase = addPart(root, assets.geo.brick1, darkMat, [0, 0.36, -0.78], [1.65, 0.72, 0.65]);
  counterBase.castShadow = true;
  addPart(root, assets.geo.brick1, trimMat, [0, 0.75, -0.78], [1.75, 0.1, 0.72]);
  addPart(root, assets.geo.octa1, trimMat, [0, 1.12, -0.78], [0.28, 0.36, 0.28]);
  addPart(root, assets.geo.brick1, darkMat, [-0.72, 1.35, -0.78], [0.14, 1.9, 0.14]);
  addPart(root, assets.geo.brick1, darkMat, [0.72, 1.35, -0.78], [0.14, 1.9, 0.14]);
  addPart(root, assets.geo.brick1, shirtMat, [0, 2.24, -0.78], [1.78, 0.34, 0.34]);
  addPart(root, assets.geo.brick1, trimMat, [0, 2.24, -0.59], [1.2, 0.14, 0.06]);

  const actor = new THREE.Group();
  actor.position.set(0, 0.04, 0.15);
  root.add(actor);
  root.userData.actor = actor;

  addPart(actor, assets.geo.brick1, darkMat, [-0.15, 0.28, 0], [0.24, 0.52, 0.26]);
  addPart(actor, assets.geo.brick1, darkMat, [0.15, 0.28, 0], [0.24, 0.52, 0.26]);
  addPart(actor, assets.geo.brick1, shirtMat, [0, 0.84, 0], [0.6, 0.62, 0.34]);
  addPart(actor, assets.geo.brick1, trimMat, [0, 0.84, 0.19], [0.34, 0.34, 0.06]);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.42, 1.04, 0);
  addPart(leftArm, assets.geo.brick1, shirtMat, [0, -0.22, 0], [0.2, 0.44, 0.22]);
  addPart(leftArm, assets.geo.brick1, skinMat, [0, -0.46, 0], [0.18, 0.14, 0.18]);
  actor.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.42, 1.04, 0);
  addPart(rightArm, assets.geo.brick1, shirtMat, [0, -0.22, 0], [0.2, 0.44, 0.22]);
  addPart(rightArm, assets.geo.brick1, skinMat, [0, -0.46, 0], [0.18, 0.14, 0.18]);
  actor.add(rightArm);
  root.userData.rightArm = rightArm;

  if (npc.propKind === 'seed_staff') {
    addPart(rightArm, assets.geo.cyl1, darkMat, [0, -0.45, 0.22], [0.07, 1.15, 0.07], [Math.PI / 2.2, 0, 0]);
    addPart(rightArm, assets.geo.octa1, visorMat, [0, -0.22, 0.72], [0.24, 0.3, 0.24]);
  } else if (npc.propKind === 'card_board') {
    addPart(rightArm, assets.geo.brick1, trimMat, [0.05, -0.36, 0.25], [0.32, 0.42, 0.06], [-0.45, 0.2, 0]);
  } else if (npc.propKind === 'wrench_pack') {
    addPart(rightArm, assets.geo.brick1, trimMat, [0, -0.42, 0.28], [0.12, 0.12, 0.54]);
    addPart(rightArm, assets.geo.brick1, trimMat, [0, -0.42, 0.56], [0.26, 0.14, 0.14]);
  } else if (npc.propKind === 'campaign_flag') {
    addPart(rightArm, assets.geo.cyl1, darkMat, [0, -0.3, 0.26], [0.07, 1.35, 0.07]);
    addPart(rightArm, assets.geo.brick1, trimMat, [0.18, 0.18, 0.26], [0.38, 0.28, 0.06]);
  } else if (npc.propKind === 'duel_trophy') {
    addPart(rightArm, assets.geo.torus1, trimMat, [0, -0.34, 0.34], [0.28, 0.28, 0.28]);
    addPart(rightArm, assets.geo.octa1, visorMat, [0, -0.34, 0.34], [0.18, 0.24, 0.18]);
  } else {
    // sandbox_cube
    addPart(rightArm, assets.geo.brick1, visorMat, [0, -0.36, 0.34], [0.3, 0.3, 0.3], [0.4, 0.5, 0]);
  }

  const head = new THREE.Group();
  head.position.set(0, 1.4, 0);
  addPart(head, assets.geo.brick1, skinMat, [0, 0, 0], [0.48, 0.44, 0.46]);
  addPart(head, assets.geo.brick1, visorMat, [-0.1, 0.03, 0.24], [0.1, 0.08, 0.04]);
  addPart(head, assets.geo.brick1, visorMat, [0.1, 0.03, 0.24], [0.1, 0.08, 0.04]);
  addPart(head, assets.geo.brick1, hatMat, [0, 0.26, 0], [0.56, 0.14, 0.56]);
  addPart(head, assets.geo.brick1, trimMat, [0, 0.38, 0], [0.34, 0.16, 0.34]);
  actor.add(head);

  const beacon = new THREE.Mesh(assets.geo.octa1, visorMat);
  beacon.position.set(0, 2.35, 0.15);
  beacon.scale.set(0.24, 0.34, 0.24);
  root.add(beacon);
  root.userData.beacon = beacon;

  const hitProxy = new THREE.Mesh(
    assets.geo.box1,
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.position.set(0, 1.25, -0.25);
  hitProxy.scale.set(2.1, 2.6, 2.2);
  hitProxy.userData.npcId = npc.id;
  root.add(hitProxy);
  root.userData.hitProxy = hitProxy;

  return root;
}

export function buildDuelPadMesh(
  padId: 'pad_1' | 'pad_2',
  padColor: string,
  halfSize: number,
  assets: SharedThreeAssets
): THREE.Group {
  const root = new THREE.Group();
  const colorMat = getToyMaterial(padColor, { emissive: 0.55, roughness: 0.2, clearcoat: 0.85 });
  const floorMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(padColor),
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const floor = new THREE.Mesh(assets.geo.box1, floorMat);
  floor.scale.set(halfSize * 2, 0.06, halfSize * 2);
  floor.position.set(0, 0.03, 0);
  root.add(floor);
  root.userData.floor = floor;

  // 4 Glowing Brick Border Edges forming a crisp Duel Stand-In Box
  const barThick = 0.2;
  const barLen = halfSize * 2 + barThick;
  addPart(root, assets.geo.brick1, colorMat, [0, 0.08, -halfSize], [barLen, 0.16, barThick]);
  addPart(root, assets.geo.brick1, colorMat, [0, 0.08, halfSize], [barLen, 0.16, barThick]);
  addPart(root, assets.geo.brick1, colorMat, [-halfSize, 0.08, 0], [barThick, 0.16, barLen]);
  addPart(root, assets.geo.brick1, colorMat, [halfSize, 0.08, 0], [barThick, 0.16, barLen]);

  // Corner Cornerstone Pillars
  for (const cx of [-halfSize, halfSize]) {
    for (const cz of [-halfSize, halfSize]) {
      addPart(root, assets.geo.brick1, assets.mat.stone, [cx, 0.22, cz], [0.3, 0.44, 0.3]);
      addPart(root, assets.geo.octa1, colorMat, [cx, 0.56, cz], [0.22, 0.24, 0.22]);
    }
  }

  const hitProxy = new THREE.Mesh(
    assets.geo.box1,
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.scale.set(halfSize * 2, 0.8, halfSize * 2);
  hitProxy.position.y = 0.4;
  hitProxy.userData.duelPadId = padId;
  root.add(hitProxy);
  root.userData.hitProxy = hitProxy;

  return root;
}

/**
 * Robloxian Voxel Sanctuary World Architectural Landmarks
 */
export function buildWatermillForge(assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const plasterMat = getToyMaterial('#E7E5E4', { roughness: 0.6 });
  const roofMat = getToyMaterial('#78350F', { roughness: 0.72 });
  const metalMat = getToyMaterial('#475569', { metalness: 0.6, roughness: 0.3 });
  const glowMat = getToyMaterial('#F97316', { emissive: 0.75 });

  // Stone foundation & cottage walls
  addPart(root, assets.geo.brick1, assets.mat.stone, [0, 0.45, 0], [4.6, 0.9, 3.8]);
  addPart(root, assets.geo.brick1, plasterMat, [0, 1.9, 0], [4.2, 2.1, 3.4]);
  // Timber beams & peaked roof
  addPart(root, assets.geo.brick1, roofMat, [0, 3.35, 0], [4.8, 0.7, 4.0]);
  addPart(root, assets.geo.brick1, roofMat, [0, 3.9, 0], [3.6, 0.6, 3.2]);
  // Stone Chimney
  addPart(root, assets.geo.brick1, assets.mat.stone, [1.2, 4.4, -0.9], [0.8, 1.8, 0.8]);
  // Forge Hearth & Tool Rack Shed Wing
  addPart(root, assets.geo.brick1, assets.mat.darkWood, [2.7, 1.1, 0.4], [1.8, 2.2, 2.4]);
  addPart(root, assets.geo.brick1, roofMat, [2.7, 2.4, 0.4], [2.1, 0.35, 2.7]);
  addPart(root, assets.geo.brick1, glowMat, [0, 1.0, 1.72], [0.85, 0.95, 0.16]);
  // Crates & Barrels
  addPart(root, assets.geo.brick1, assets.mat.wood, [-1.6, 0.45, 2.2], [0.85, 0.85, 0.85]);
  addPart(root, assets.geo.brick1, assets.mat.wood, [1.7, 0.4, 2.1], [0.75, 0.75, 0.75]);
  // Crossed Forge Swords Crest on Gable
  addPart(root, assets.geo.brick1, metalMat, [0, 3.3, 2.05], [0.16, 1.05, 0.12], [0, 0, 0.65]);
  addPart(root, assets.geo.brick1, metalMat, [0, 3.3, 2.05], [0.16, 1.05, 0.12], [0, 0, -0.65]);

  // Rotating Wooden Waterwheel on left flank
  const wheel = new THREE.Group();
  wheel.position.set(-2.55, 1.55, 0.3);
  addPart(wheel, assets.geo.torus1, assets.mat.darkWood, [0, 0, 0], [2.2, 2.2, 0.9], [0, Math.PI / 2, 0]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    addPart(wheel, assets.geo.brick1, assets.mat.wood, [0, Math.cos(a) * 0.6, Math.sin(a) * 0.6], [0.35, 0.12, 1.25], [a, 0, 0]);
  }
  root.add(wheel);
  root.userData.waterwheel = wheel;
  return root;
}

export function buildDeckGazebo(assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const roofMat = getToyMaterial('#92400E', { roughness: 0.68 });
  const leafTrim = getToyMaterial('#22C55E', { roughness: 0.4 });
  const cardMatA = getToyMaterial('#38BDF8', { emissive: 0.5 });
  const cardMatB = getToyMaterial('#F59E0B', { emissive: 0.5 });
  const cardMatC = getToyMaterial('#A855F7', { emissive: 0.5 });

  // Raised timber deck platform
  addPart(root, assets.geo.cyl1, assets.mat.wood, [0, 0.25, 0], [5.2, 0.5, 5.2]);
  addPart(root, assets.geo.cyl1, assets.mat.stone, [0, 0.08, 0], [5.6, 0.18, 5.6]);

  // 6 Gazebo Pillars
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const px = Math.cos(a) * 2.15;
    const pz = Math.sin(a) * 2.15;
    addPart(root, assets.geo.brick1, assets.mat.darkWood, [px, 1.55, pz], [0.28, 2.3, 0.28]);
    addPart(root, assets.geo.brick1, leafTrim, [px, 2.45, pz], [0.46, 0.35, 0.46]);
  }

  // Two-tier pagoda / garden gazebo roof
  addPart(root, assets.geo.cone1, roofMat, [0, 3.25, 0], [5.4, 1.25, 5.4]);
  addPart(root, assets.geo.cone1, roofMat, [0, 4.1, 0], [3.1, 1.0, 3.1]);
  addPart(root, assets.geo.octa1, assets.mat.goldTrim, [0, 4.8, 0], [0.4, 0.55, 0.4]);

  // Floating Display Unit Cards inside Gazebo
  const cards = new THREE.Group();
  cards.position.set(0, 1.45, 0);
  addPart(cards, assets.geo.brick1, cardMatA, [-1.0, 0, 0.3], [0.62, 0.88, 0.08], [0, 0.3, 0]);
  addPart(cards, assets.geo.brick1, cardMatB, [0, 0.12, 0.45], [0.68, 0.94, 0.08]);
  addPart(cards, assets.geo.brick1, cardMatC, [1.0, 0, 0.3], [0.62, 0.88, 0.08], [0, -0.3, 0]);
  root.add(cards);
  root.userData.floatingCards = cards;
  return root;
}

export function buildMultiplayerPergola(assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const vineMat = getToyMaterial('#22C55E', { roughness: 0.45 });
  const blossomMat = getToyMaterial('#F472B6', { emissive: 0.15 });
  const lampMat = getToyMaterial('#FDE047', { emissive: 0.85 });

  addPart(root, assets.geo.brick1, assets.mat.stone, [0, 0.14, 0], [6.6, 0.28, 3.8]);
  for (const sx of [-2.7, 2.7]) {
    for (const sz of [-1.4, 1.4]) {
      addPart(root, assets.geo.brick1, assets.mat.darkWood, [sx, 1.65, sz], [0.34, 2.8, 0.34]);
    }
  }
  for (let i = -2.6; i <= 2.6; i += 1.3) {
    addPart(root, assets.geo.brick1, assets.mat.wood, [i, 3.1, 0], [0.28, 0.24, 3.6]);
    addPart(root, assets.geo.brick1, vineMat, [i, 3.32, 0], [0.65, 0.26, 3.5]);
  }
  addPart(root, assets.geo.brick1, assets.mat.darkWood, [0, 3.05, 1.4], [6.2, 0.28, 0.32]);
  addPart(root, assets.geo.brick1, assets.mat.darkWood, [0, 3.05, -1.4], [6.2, 0.28, 0.32]);
  addPart(root, assets.geo.brick1, blossomMat, [-1.5, 3.4, 1.3], [0.65, 0.28, 0.4]);
  addPart(root, assets.geo.brick1, blossomMat, [1.6, 3.4, 1.3], [0.65, 0.28, 0.4]);
  addPart(root, assets.geo.octa1, lampMat, [-1.8, 2.72, 1.3], [0.28, 0.32, 0.28]);
  addPart(root, assets.geo.octa1, lampMat, [1.8, 2.72, 1.3], [0.28, 0.32, 0.28]);
  return root;
}

export function buildCastleGatePortal(assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const wallMat = getToyMaterial('#CBD5E1', { roughness: 0.55 });
  const trimStone = getToyMaterial('#64748B', { roughness: 0.6 });
  const portalOuterMat = getToyMaterial('#38BDF8', { emissive: 0.72, roughness: 0.15 });
  const portalCoreMat = getToyMaterial('#A855F7', { emissive: 0.88, roughness: 0.12 });
  const roofBlue = getToyMaterial('#1D4ED8', { roughness: 0.35 });

  // Flanking stone towers + castle wall archway
  for (const sx of [-2.4, 2.4]) {
    addPart(root, assets.geo.brick1, wallMat, [sx, 2.4, 0], [1.65, 4.8, 1.65]);
    addPart(root, assets.geo.brick1, trimStone, [sx, 4.9, 0], [1.95, 0.45, 1.95]);
    addPart(root, assets.geo.cone1, roofBlue, [sx, 5.85, 0], [1.75, 1.6, 1.75]);
    addPart(root, assets.geo.brick1, trimStone, [sx - 0.65, 5.28, 0.65], [0.35, 0.45, 0.35]);
    addPart(root, assets.geo.brick1, trimStone, [sx + 0.65, 5.28, 0.65], [0.35, 0.45, 0.35]);
  }
  addPart(root, assets.geo.brick1, wallMat, [0, 4.05, 0], [3.6, 1.35, 1.35]);
  for (let cx = -1.3; cx <= 1.3; cx += 0.85) {
    addPart(root, assets.geo.brick1, trimStone, [cx, 4.95, 0.45], [0.45, 0.5, 0.35]);
  }

  // Swirling Season 1 AI Portal Archway inside Gatehouse
  const portalRing = new THREE.Mesh(assets.geo.torus1, portalOuterMat);
  portalRing.position.set(0, 1.85, 0.15);
  portalRing.scale.set(2.3, 3.0, 1.3);
  root.add(portalRing);

  const portalCore = new THREE.Mesh(assets.geo.disc1, portalCoreMat);
  portalCore.position.set(0, 1.85, 0.15);
  portalCore.scale.set(1.05, 1.42, 1);
  root.add(portalCore);

  const crystal = new THREE.Mesh(assets.geo.octa1, portalOuterMat);
  crystal.position.set(0, 1.85, 0.28);
  crystal.scale.set(0.55, 0.9, 0.45);
  root.add(crystal);

  root.userData.portalRing = portalRing;
  root.userData.portalCore = crystal;
  return root;
}

export function buildBotanicalGreenhouse(assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const frameMat = getToyMaterial('#064E3B', { roughness: 0.42 });
  const plantMat = getToyMaterial('#22C55E', { roughness: 0.35 });
  const flowerMat = getToyMaterial('#FACC15', { emissive: 0.25 });

  // Stone foundation & soil garden plot beds
  addPart(root, assets.geo.brick1, assets.mat.stone, [0, 0.35, 0], [5.8, 0.7, 4.2]);
  // Translucent Glass Conservatory Barrel Vault + Central Dome
  addPart(root, assets.geo.brick1, assets.mat.glassDome, [0, 1.85, 0], [5.2, 2.3, 3.6]);
  addPart(root, assets.geo.cyl1, assets.mat.glassDome, [0, 3.1, 0], [3.2, 1.3, 2.9]);
  // Ribbed dark green steel mullions
  for (const rx of [-2.55, -0.85, 0.85, 2.55]) {
    addPart(root, assets.geo.brick1, frameMat, [rx, 1.9, 0], [0.16, 2.45, 3.74]);
  }
  addPart(root, assets.geo.brick1, frameMat, [0, 3.78, 0], [3.3, 0.18, 0.22]);

  // Glowing plants & specimens visible inside the greenhouse!
  addPart(root, assets.geo.brick1, plantMat, [-1.3, 1.25, 0.3], [0.95, 1.1, 0.95]);
  addPart(root, assets.geo.brick1, plantMat, [1.2, 1.35, -0.2], [1.05, 1.3, 1.05]);
  addPart(root, assets.geo.octa1, flowerMat, [0, 1.6, 0.1], [0.65, 0.9, 0.65]);

  // Raised wooden planter boxes in front
  for (const px of [-1.8, 1.8]) {
    addPart(root, assets.geo.brick1, assets.mat.wood, [px, 0.28, 2.75], [2.1, 0.45, 1.1]);
    addPart(root, assets.geo.brick1, assets.mat.soil, [px, 0.48, 2.75], [1.9, 0.16, 0.9]);
    addPart(root, assets.geo.brick1, plantMat, [px - 0.5, 0.72, 2.75], [0.42, 0.38, 0.42]);
    addPart(root, assets.geo.brick1, flowerMat, [px + 0.45, 0.75, 2.75], [0.35, 0.42, 0.35]);
  }
  return root;
}

export function buildGoldenFountain(assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const marbleMat = getToyMaterial('#E2E8F0', { roughness: 0.28, clearcoat: 0.6 });
  const waterMat = getToyMaterial('#38BDF8', { emissive: 0.42, roughness: 0.12, clearcoat: 0.95 });

  // Outer octagonal pool + golden trim
  addPart(root, assets.geo.cyl1, marbleMat, [0, 0.32, 0], [5.4, 0.64, 5.4]);
  addPart(root, assets.geo.cyl1, assets.mat.goldTrim, [0, 0.66, 0], [5.55, 0.14, 5.55]);
  addPart(root, assets.geo.cyl1, waterMat, [0, 0.56, 0], [4.75, 0.2, 4.75]);

  // Middle basin
  addPart(root, assets.geo.cyl1, assets.mat.goldTrim, [0, 1.25, 0], [1.1, 1.4, 1.1]);
  addPart(root, assets.geo.cyl1, marbleMat, [0, 1.85, 0], [3.1, 0.45, 3.1]);
  addPart(root, assets.geo.cyl1, assets.mat.goldTrim, [0, 2.1, 0], [3.22, 0.12, 3.22]);
  addPart(root, assets.geo.cyl1, waterMat, [0, 2.02, 0], [2.75, 0.16, 2.75]);

  // Upper basin + Nectar Spire
  addPart(root, assets.geo.cyl1, assets.mat.goldTrim, [0, 2.7, 0], [0.75, 1.2, 0.75]);
  addPart(root, assets.geo.cyl1, assets.mat.goldTrim, [0, 3.25, 0], [1.65, 0.36, 1.65]);
  addPart(root, assets.geo.octa1, getToyMaterial('#FDE047', { emissive: 0.85 }), [0, 4.05, 0], [0.65, 0.95, 0.65]);

  // Animated water jet sprays
  const jets = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    addPart(jets, assets.geo.brick1, waterMat, [Math.cos(a) * 1.1, 2.45, Math.sin(a) * 1.1], [0.22, 0.85, 0.22]);
    addPart(jets, assets.geo.brick1, waterMat, [Math.cos(a) * 1.9, 1.25, Math.sin(a) * 1.9], [0.28, 1.15, 0.28]);
  }
  root.add(jets);
  root.userData.waterJets = jets;
  return root;
}

export function buildCherryBlossomTree(assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const pinkA = getToyMaterial('#F472B6', { roughness: 0.35, clearcoat: 0.6 });
  const pinkB = getToyMaterial('#FBCFE8', { roughness: 0.32, clearcoat: 0.7 });
  addPart(root, assets.geo.brick1, assets.mat.darkWood, [0, 1.45, 0], [0.85, 2.9, 0.85]);
  addPart(root, assets.geo.brick1, pinkA, [0, 3.1, 0], [3.2, 1.3, 3.0]);
  addPart(root, assets.geo.brick1, pinkB, [-0.95, 3.7, 0.7], [1.9, 1.0, 1.8]);
  addPart(root, assets.geo.brick1, pinkB, [0.95, 3.6, -0.6], [1.9, 1.0, 1.8]);
  addPart(root, assets.geo.brick1, pinkA, [0, 4.35, 0], [1.85, 0.9, 1.85]);
  return root;
}

export function buildGiantSunflower(assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const stemMat = getToyMaterial('#16A34A', { roughness: 0.45 });
  const petalMat = getToyMaterial('#FACC15', { emissive: 0.2, roughness: 0.28 });
  const centerMat = getToyMaterial('#78350F', { roughness: 0.6 });
  addPart(root, assets.geo.brick1, stemMat, [0, 1.1, 0], [0.22, 2.2, 0.22]);
  addPart(root, assets.geo.brick1, stemMat, [0.3, 0.9, 0], [0.48, 0.14, 0.28], [0, 0, 0.35]);
  addPart(root, assets.geo.brick1, petalMat, [0, 2.3, 0], [1.35, 1.35, 0.24]);
  addPart(root, assets.geo.brick1, centerMat, [0, 2.3, 0.14], [0.72, 0.72, 0.18]);
  return root;
}

export function buildWindmillTower(assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const plaster = getToyMaterial('#F1F5F9', { roughness: 0.5 });
  const roof = getToyMaterial('#B91C1C', { roughness: 0.45 });
  addPart(root, assets.geo.brick1, assets.mat.stone, [0, 0.8, 0], [3.2, 1.6, 3.2]);
  addPart(root, assets.geo.brick1, plaster, [0, 3.2, 0], [2.6, 3.4, 2.6]);
  addPart(root, assets.geo.cone1, roof, [0, 5.65, 0], [3.2, 1.8, 3.2]);

  const blades = new THREE.Group();
  blades.position.set(0, 4.15, 1.48);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const arm = new THREE.Group();
    arm.rotation.z = a;
    addPart(arm, assets.geo.brick1, assets.mat.darkWood, [0, 1.45, 0], [0.22, 2.9, 0.12]);
    addPart(arm, assets.geo.brick1, plaster, [0.34, 1.75, 0.04], [0.64, 2.0, 0.06]);
    blades.add(arm);
  }
  root.add(blades);
  root.userData.blades = blades;
  return root;
}

export function buildVoxelVillager(
  shirtHex: string,
  hairHex: string,
  assets: SharedThreeAssets
): THREE.Group {
  const root = new THREE.Group();
  const shirt = getToyMaterial(shirtHex, { roughness: 0.35 });
  const pants = getToyMaterial('#1E293B', { roughness: 0.55 });
  const hair = getToyMaterial(hairHex, { roughness: 0.5 });
  const skin = getToyMaterial('#FDE68A', { roughness: 0.4 });
  const lLeg = new THREE.Group();
  lLeg.position.set(-0.13, 0.45, 0);
  addPart(lLeg, assets.geo.brick1, pants, [0, -0.22, 0], [0.22, 0.44, 0.24]);
  const rLeg = new THREE.Group();
  rLeg.position.set(0.13, 0.45, 0);
  addPart(rLeg, assets.geo.brick1, pants, [0, -0.22, 0], [0.22, 0.44, 0.24]);
  root.add(lLeg, rLeg);
  addPart(root, assets.geo.brick1, shirt, [0, 0.74, 0], [0.5, 0.52, 0.28]);
  addPart(root, assets.geo.brick1, skin, [0, 1.22, 0], [0.42, 0.4, 0.4]);
  addPart(root, assets.geo.brick1, hair, [0, 1.44, 0], [0.46, 0.14, 0.44]);
  root.userData.leftLeg = lLeg;
  root.userData.rightLeg = rLeg;
  return root;
}

export function buildShadowyBugSwarmMesh(assets: SharedThreeAssets): THREE.Group {
  const root = new THREE.Group();
  const shellMat = getToyMaterial('#1E1B4B', { emissive: 0.22, roughness: 0.3 });
  const eyeMat = getToyMaterial('#F43F5E', { emissive: 0.9 });
  const positions: [number, number, number, number][] = [
    [-2.4, 0.45, 0.6, 1.1],
    [-0.9, 0.5, -0.4, 1.35],
    [0.8, 0.45, 0.5, 1.2],
    [2.3, 0.45, -0.3, 1.05],
    [0, 1.65, 0.3, 0.95],
    [-1.6, 1.9, -0.6, 0.85],
  ];
  for (const [bx, by, bz, sc] of positions) {
    const bug = new THREE.Group();
    bug.position.set(bx, by, bz);
    bug.scale.setScalar(sc);
    addPart(bug, assets.geo.brick1, shellMat, [0, 0, 0], [0.75, 0.45, 0.9]);
    addPart(bug, assets.geo.brick1, eyeMat, [-0.18, 0.08, 0.46], [0.12, 0.12, 0.06]);
    addPart(bug, assets.geo.brick1, eyeMat, [0.18, 0.08, 0.46], [0.12, 0.12, 0.06]);
    root.add(bug);
  }
  return root;
}

