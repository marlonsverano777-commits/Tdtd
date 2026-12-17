import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export function detectSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    return /SwiftShader|llvmpipe|Software|Mesa OffScreen/i.test(rendererStr);
  } catch {
    return false;
  }
}

export function createEnvironmentTexture(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  const rt = pmrem.fromScene(envScene, 0.04);
  envScene.dispose();
  pmrem.dispose();
  return rt.texture;
}

export interface SharedThreeAssets {
  geo: {
    brick1: RoundedBoxGeometry;
    box1: THREE.BoxGeometry;
    stud1: THREE.CylinderGeometry;
    sphere1: THREE.SphereGeometry;
    cyl1: THREE.CylinderGeometry;
    cone1: THREE.ConeGeometry;
    torus1: THREE.TorusGeometry;
    octa1: THREE.OctahedronGeometry;
    icosa1: THREE.IcosahedronGeometry;
    capsule1: THREE.CapsuleGeometry;
    ringThin: THREE.RingGeometry;
    disc1: THREE.CircleGeometry;
  };
  mat: {
    turfMeadow: THREE.MeshPhysicalMaterial;
    turfCavern: THREE.MeshPhysicalMaterial;
    turfForge: THREE.MeshPhysicalMaterial;
    turfFrost: THREE.MeshPhysicalMaterial;
    turfAstral: THREE.MeshPhysicalMaterial;
    pathMeadow: THREE.MeshStandardMaterial;
    pathCavern: THREE.MeshStandardMaterial;
    pathForge: THREE.MeshStandardMaterial;
    pathFrost: THREE.MeshStandardMaterial;
    pathAstral: THREE.MeshStandardMaterial;
    cliffMeadow: THREE.MeshStandardMaterial;
    cliffCavern: THREE.MeshStandardMaterial;
    cliffForge: THREE.MeshStandardMaterial;
    cliffFrost: THREE.MeshStandardMaterial;
    cliffAstral: THREE.MeshStandardMaterial;
    wood: THREE.MeshStandardMaterial;
    darkWood: THREE.MeshStandardMaterial;
    soil: THREE.MeshStandardMaterial;
    stone: THREE.MeshStandardMaterial;
    whiteFence: THREE.MeshPhysicalMaterial;
    goldTrim: THREE.MeshStandardMaterial;
    crystalTrim: THREE.MeshPhysicalMaterial;
    magmaTrim: THREE.MeshStandardMaterial;
    frostTrim: THREE.MeshPhysicalMaterial;
    astralTrim: THREE.MeshStandardMaterial;
    p1BaseRing: THREE.MeshBasicMaterial;
    p2BaseRing: THREE.MeshBasicMaterial;
    shadowDisc: THREE.MeshBasicMaterial;
    wingTranslucent: THREE.MeshPhysicalMaterial;
    glassDome: THREE.MeshPhysicalMaterial;
    validRing: THREE.MeshBasicMaterial;
    invalidRing: THREE.MeshBasicMaterial;
    rangeFill: THREE.MeshBasicMaterial;
    rangeBorder: THREE.MeshBasicMaterial;
    fertileGlow: THREE.MeshBasicMaterial;
    supportAuraGlow: THREE.MeshBasicMaterial;
    sonarRing: THREE.MeshBasicMaterial;
    outlineInk: THREE.MeshBasicMaterial;
  };
  dispose: () => void;
}

function makeStudBumpTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#6c6c6c';
  ctx.fillRect(0, 0, 512, 512);

  const step = 64;
  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      ctx.strokeStyle = '#3a3a3a';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, step - 2, step - 2);

      const cx = x + step / 2;
      const cy = y + step / 2;
      ctx.fillStyle = '#363636';
      ctx.beginPath();
      ctx.arc(cx + 2, cy + 3, 20, 0, Math.PI * 2);
      ctx.fill();

      const grad = ctx.createRadialGradient(cx - 5, cy - 5, 2, cx, cy, 18);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.7, '#d8d8d8');
      grad.addColorStop(1, '#8c8c8c');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(34, 22);
  return tex;
}

function makeBrickBaseplateTexture(
  baseHex: string,
  altHex: string,
  accentDotHex: string,
  seamRgba: string,
  studShadowRgba = 'rgba(5, 46, 22, 0.34)'
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  const step = 64;
  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      const idx = (x / step + y / step) % 2;
      if (idx === 0) {
        ctx.fillStyle = altHex;
        ctx.fillRect(x, y, step, step);
      }
      ctx.strokeStyle = seamRgba;
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 0.5, y + 0.5, step - 1, step - 1);

      const cx = x + step / 2;
      const cy = y + step / 2;
      // Crisp lower-right stud drop shadow
      ctx.fillStyle = studShadowRgba;
      ctx.beginPath();
      ctx.arc(cx + 2, cy + 3.5, 19, 0, Math.PI * 2);
      ctx.fill();

      // Stud outer rim
      ctx.fillStyle = baseHex;
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.fill();

      // Stud top face highlight
      ctx.fillStyle = accentDotHex;
      ctx.beginPath();
      ctx.arc(cx - 1.5, cy - 1.5, 14, 0, Math.PI * 2);
      ctx.fill();

      // Crisp upper-left rim glint
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx - 1, cy - 1, 15, Math.PI * 0.9, Math.PI * 1.85);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(34, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBrickPathTexture(
  studTopHex: string,
  stoneA: string,
  stoneB: string,
  mortarHex: string
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = mortarHex;
  ctx.fillRect(0, 0, 512, 512);

  const rows = 8;
  const rowH = 512 / rows;
  const brickW = 128;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (brickW / 2);
    for (let x = -brickW; x < 512 + brickW; x += brickW) {
      const tileColor = (r + Math.floor(x / brickW)) % 2 === 0 ? stoneA : stoneB;
      ctx.fillStyle = tileColor;
      ctx.fillRect(x + offset + 3, r * rowH + 3, brickW - 6, rowH - 6);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + offset + 4, r * rowH + 4, brickW - 8, rowH - 8);
      const cy = r * rowH + rowH / 2;
      for (const sx of [x + offset + brickW * 0.28, x + offset + brickW * 0.72]) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
        ctx.beginPath();
        ctx.arc(sx + 1.5, cy + 2.5, 11, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = studTopHex;
        ctx.beginPath();
        ctx.arc(sx, cy, 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSharedThreeAssets(
  isSoftwareGl: boolean,
  maxAnisotropy = 4
): SharedThreeAssets {
  const studBump = makeStudBumpTexture();
  studBump.anisotropy = maxAnisotropy;

  const meadowTex = makeBrickBaseplateTexture(
    '#2EC63E',
    '#25B634',
    '#52E05E',
    'rgba(10, 74, 24, 0.30)',
    'rgba(5, 46, 22, 0.38)'
  );
  const cavernTex = makeBrickBaseplateTexture(
    '#169641',
    '#137E37',
    '#34D369',
    'rgba(20, 15, 55, 0.42)',
    'rgba(4, 38, 22, 0.48)'
  );
  const forgeTex = makeBrickBaseplateTexture(
    '#292524',
    '#211D1B',
    '#F97316',
    'rgba(234, 88, 12, 0.28)',
    'rgba(0, 0, 0, 0.45)'
  );
  const frostTex = makeBrickBaseplateTexture(
    '#67CCF7',
    '#4FBCEB',
    '#E0F2FE',
    'rgba(2, 132, 199, 0.32)',
    'rgba(7, 89, 133, 0.36)'
  );
  const astralTex = makeBrickBaseplateTexture(
    '#3B1D6E',
    '#31165E',
    '#D946EF',
    'rgba(88, 28, 135, 0.42)',
    'rgba(15, 7, 36, 0.46)'
  );
  meadowTex.anisotropy = maxAnisotropy;
  cavernTex.anisotropy = maxAnisotropy;
  forgeTex.anisotropy = maxAnisotropy;
  frostTex.anisotropy = maxAnisotropy;
  astralTex.anisotropy = maxAnisotropy;

  const pathMeadowTex = makeBrickPathTexture('#C96A3B', '#A94D24', '#94411C', '#4A1D0B');
  const pathCavernTex = makeBrickPathTexture('#B85D32', '#94411D', '#7D3515', '#2D140A');
  const pathForgeTex = makeBrickPathTexture('#FDBA74', '#57534E', '#44403C', '#9A3412');
  const pathFrostTex = makeBrickPathTexture('#E0F2FE', '#38BDF8', '#0284C7', '#075985');
  const pathAstralTex = makeBrickPathTexture('#FDE047', '#6D28D9', '#5B21B6', '#C084FC');
  pathMeadowTex.anisotropy = maxAnisotropy;
  pathCavernTex.anisotropy = maxAnisotropy;
  pathForgeTex.anisotropy = maxAnisotropy;
  pathFrostTex.anisotropy = maxAnisotropy;
  pathAstralTex.anisotropy = maxAnisotropy;

  const geo = {
    brick1: new RoundedBoxGeometry(1, 1, 1, 2, 0.08),
    box1: new THREE.BoxGeometry(1, 1, 1),
    stud1: new THREE.CylinderGeometry(0.32, 0.32, 0.16, 12),
    sphere1: new THREE.SphereGeometry(0.5, 16, 14),
    cyl1: new THREE.CylinderGeometry(0.5, 0.5, 1, 16),
    cone1: new THREE.ConeGeometry(0.5, 1, 12),
    torus1: new THREE.TorusGeometry(0.5, 0.13, 10, 26),
    octa1: new THREE.OctahedronGeometry(0.5, 0),
    icosa1: new THREE.IcosahedronGeometry(0.5, 0),
    capsule1: new THREE.CapsuleGeometry(0.3, 0.6, 6, 10),
    ringThin: new THREE.RingGeometry(0.84, 1.0, 32),
    disc1: new THREE.CircleGeometry(1, 32),
  };

  const mat = {
    turfMeadow: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: meadowTex,
      bumpMap: isSoftwareGl ? null : studBump,
      bumpScale: isSoftwareGl ? 0 : 0.042,
      roughness: 0.44,
      metalness: 0.02,
      clearcoat: isSoftwareGl ? 0 : 0.26,
      clearcoatRoughness: 0.24,
    }),
    turfCavern: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: cavernTex,
      bumpMap: isSoftwareGl ? null : studBump,
      bumpScale: isSoftwareGl ? 0 : 0.035,
      roughness: 0.3,
      metalness: 0.12,
      clearcoat: isSoftwareGl ? 0 : 0.65,
      clearcoatRoughness: 0.15,
    }),
    turfForge: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: forgeTex,
      bumpMap: isSoftwareGl ? null : studBump,
      bumpScale: isSoftwareGl ? 0 : 0.038,
      roughness: 0.38,
      metalness: 0.22,
      clearcoat: isSoftwareGl ? 0 : 0.45,
      clearcoatRoughness: 0.22,
    }),
    turfFrost: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: frostTex,
      bumpMap: isSoftwareGl ? null : studBump,
      bumpScale: isSoftwareGl ? 0 : 0.035,
      roughness: 0.22,
      metalness: 0.1,
      clearcoat: isSoftwareGl ? 0 : 0.85,
      clearcoatRoughness: 0.12,
    }),
    turfAstral: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: astralTex,
      bumpMap: isSoftwareGl ? null : studBump,
      bumpScale: isSoftwareGl ? 0 : 0.038,
      roughness: 0.28,
      metalness: 0.2,
      clearcoat: isSoftwareGl ? 0 : 0.72,
      clearcoatRoughness: 0.15,
    }),
    pathMeadow: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pathMeadowTex,
      bumpMap: isSoftwareGl ? null : studBump,
      bumpScale: isSoftwareGl ? 0 : 0.02,
      roughness: 0.52,
      metalness: 0.04,
    }),
    pathCavern: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pathCavernTex,
      bumpMap: isSoftwareGl ? null : studBump,
      bumpScale: isSoftwareGl ? 0 : 0.02,
      roughness: 0.35,
      metalness: 0.16,
    }),
    pathForge: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pathForgeTex,
      bumpMap: isSoftwareGl ? null : studBump,
      bumpScale: isSoftwareGl ? 0 : 0.02,
      roughness: 0.42,
      metalness: 0.25,
    }),
    pathFrost: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pathFrostTex,
      bumpMap: isSoftwareGl ? null : studBump,
      bumpScale: isSoftwareGl ? 0 : 0.02,
      roughness: 0.25,
      metalness: 0.18,
    }),
    pathAstral: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pathAstralTex,
      bumpMap: isSoftwareGl ? null : studBump,
      bumpScale: isSoftwareGl ? 0 : 0.02,
      roughness: 0.3,
      metalness: 0.28,
    }),
    cliffMeadow: new THREE.MeshStandardMaterial({ color: 0x7c5334, roughness: 0.78, metalness: 0.04 }),
    cliffCavern: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.62, metalness: 0.18 }),
    cliffForge: new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.68, metalness: 0.22 }),
    cliffFrost: new THREE.MeshStandardMaterial({ color: 0x0c4a6e, roughness: 0.45, metalness: 0.18 }),
    cliffAstral: new THREE.MeshStandardMaterial({ color: 0x2e1065, roughness: 0.5, metalness: 0.25 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x9c6644, roughness: 0.76, metalness: 0.04 }),
    darkWood: new THREE.MeshStandardMaterial({ color: 0x5c361d, roughness: 0.82, metalness: 0.05 }),
    soil: new THREE.MeshStandardMaterial({ color: 0x7a4e2a, roughness: 0.88, metalness: 0.02 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.52, metalness: 0.15 }),
    whiteFence: new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      roughness: 0.24,
      metalness: 0.05,
      clearcoat: isSoftwareGl ? 0 : 0.75,
      clearcoatRoughness: 0.12,
    }),
    goldTrim: new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xb45309,
      emissiveIntensity: 0.38,
      roughness: 0.2,
      metalness: 0.85,
    }),
    crystalTrim: new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.55,
      roughness: 0.12,
      metalness: 0.22,
      clearcoat: isSoftwareGl ? 0 : 1.0,
    }),
    magmaTrim: new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.75,
      roughness: 0.28,
      metalness: 0.15,
    }),
    frostTrim: new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.6,
      roughness: 0.12,
      metalness: 0.2,
      clearcoat: isSoftwareGl ? 0 : 1.0,
    }),
    astralTrim: new THREE.MeshStandardMaterial({
      color: 0xe879f9,
      emissive: 0x9333ea,
      emissiveIntensity: 0.68,
      roughness: 0.2,
      metalness: 0.45,
    }),
    p1BaseRing: new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide }),
    p2BaseRing: new THREE.MeshBasicMaterial({ color: 0xe11d48, side: THREE.DoubleSide }),
    shadowDisc: new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    wingTranslucent: new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.3,
      transparent: true,
      opacity: 0.76,
      roughness: 0.15,
      clearcoat: isSoftwareGl ? 0 : 0.8,
      side: THREE.DoubleSide,
    }),
    glassDome: new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: isSoftwareGl ? 0.52 : 0.44,
      roughness: 0.1,
      metalness: 0.05,
      clearcoat: isSoftwareGl ? 0 : 1.0,
    }),
    validRing: new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    invalidRing: new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    rangeFill: new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    rangeBorder: new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    fertileGlow: new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    supportAuraGlow: new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    sonarRing: new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    outlineInk: new THREE.MeshBasicMaterial({
      color: 0x090d16,
      side: THREE.BackSide,
    }),
  };

  const dispose = () => {
    studBump.dispose();
    meadowTex.dispose();
    cavernTex.dispose();
    forgeTex.dispose();
    frostTex.dispose();
    astralTex.dispose();
    pathMeadowTex.dispose();
    pathCavernTex.dispose();
    pathForgeTex.dispose();
    pathFrostTex.dispose();
    pathAstralTex.dispose();
    Object.values(geo).forEach((g) => g.dispose());
    Object.values(mat).forEach((m) => m.dispose());
  };

  return { geo, mat, dispose };
}
