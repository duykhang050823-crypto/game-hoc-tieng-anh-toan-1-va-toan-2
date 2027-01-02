import * as THREE from 'three';

/**
 * threejs-pbr-textures: Procedural 5-Map Painterly-Realistic PBR Texture Suite
 * Generates crisp offscreen Albedo (SRGBColorSpace) + Tangent Normal Map (NoColorSpace)
 * + Roughness Map (NoColorSpace) for Natlan Terracotta Cliffs, Sunlit Meadow Grass,
 * Sandy Dirt Trails, and Weathered Timber Planks. Cached once for zero memory bloat.
 */

export interface PbrTextureSet {
  albedo: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
}

let cliffSet: PbrTextureSet | null = null;
let meadowSet: PbrTextureSet | null = null;
let trailSet: PbrTextureSet | null = null;
let woodSet: PbrTextureSet | null = null;

// Deterministic fast hash / value noise for painterly organic textures
function hash2(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function tileNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const wrap = (k: number) => ((k % freq) + freq) % freq;
  const a = hash2(wrap(ix), wrap(iy), seed);
  const b = hash2(wrap(ix + 1), wrap(iy), seed);
  const c = hash2(wrap(ix), wrap(iy + 1), seed);
  const d = hash2(wrap(ix + 1), wrap(iy + 1), seed);

  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbmTile(u: number, v: number, baseFreq: number, seed: number): number {
  return (
    tileNoise(u, v, baseFreq, seed) * 0.55 +
    tileNoise(u, v, baseFreq * 2, seed + 13) * 0.28 +
    tileNoise(u, v, baseFreq * 4, seed + 29) * 0.17
  );
}

/** Converts a 2D scalar heightfield [0..1] into a tangent-space normal map CanvasTexture. */
function buildNormalFromHeight(
  height: Float32Array,
  size: number,
  strength: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  const at = (x: number, y: number) =>
    height[((y + size) % size) * size + ((x + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      img.data[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function finalizePbrSet(
  albedoCanvas: HTMLCanvasElement,
  roughCanvas: HTMLCanvasElement,
  height: Float32Array,
  size: number,
  normalStrength: number
): PbrTextureSet {
  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.anisotropy = 8;
  albedo.needsUpdate = true;

  const roughness = new THREE.CanvasTexture(roughCanvas);
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.colorSpace = THREE.NoColorSpace;
  roughness.anisotropy = 4;
  roughness.needsUpdate = true;

  const normal = buildNormalFromHeight(height, size, normalStrength);
  return { albedo, normal, roughness };
}

/**
 * 1. Natlan Layered Sedimentary Terracotta Mesa Cliff PBR Set
 * Rich burnt terracotta, golden ochre, warm cream limestone strata, & signature turquoise mineral veins!
 */
export function getCliffPbrSet(): PbrTextureSet {
  if (cliffSet) return cliffSet;
  const size = 256;
  const aCan = document.createElement('canvas');
  const rCan = document.createElement('canvas');
  aCan.width = rCan.width = size;
  aCan.height = rCan.height = size;
  const aCtx = aCan.getContext('2d')!;
  const rCtx = rCan.getContext('2d')!;
  const aImg = aCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const height = new Float32Array(size * size);

  const cTerracotta = new THREE.Color(0xdf7648);
  const cOchre = new THREE.Color(0xf2b06b);
  const cDeepRust = new THREE.Color(0xa85b3f);
  const cCreamBand = new THREE.Color(0xfce3be);
  const cTurquoiseVein = new THREE.Color(0x5ad0d2);
  const col = new THREE.Color();

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = fbmTile(u, v, 4, 11) * 0.16;
      const bandCoord = (v + warp) * 7.0;
      const bandWave = Math.sin(bandCoord * Math.PI * 2) * 0.5 + 0.5;
      const crack = fbmTile(u * 2, v * 0.8, 8, 37);
      const fine = tileNoise(u, v, 24, 71);

      // Base terracotta-ochre rock strata
      col.lerpColors(cDeepRust, cTerracotta, THREE.MathUtils.smoothstep(bandWave, 0.12, 0.7));
      col.lerp(cOchre, THREE.MathUtils.smoothstep(crack, 0.42, 0.82) * 0.58);

      // Warm cream sedimentary ribbon
      const creamBand = Math.exp(-Math.pow((bandCoord % 3.5) - 1.1, 2) * 24);
      col.lerp(cCreamBand, creamBand * 0.72);

      // Iconic Genshin Natlan diagonal turquoise mineral vein streaking cleanly through strata!
      const veinDist = Math.abs(((v + u * 0.25 + warp * 1.35) % 1 + 1) % 1 - 0.58);
      const veinMask = Math.exp(-veinDist * veinDist * 300) * (0.55 + 0.45 * fine);
      col.lerp(cTurquoiseVein, veinMask * 0.82);

      // Vertical & horizontal rock crevices (gentle painterly AO darkening, never muddy!)
      const crevice = THREE.MathUtils.smoothstep(Math.abs(crack - 0.5), 0.0, 0.065);
      const ao = 0.82 + 0.18 * crevice;
      col.multiplyScalar(ao);

      const hVal = bandWave * 0.45 + crack * 0.38 + fine * 0.17 - (1 - crevice) * 0.25;
      height[y * size + x] = hVal;

      const idx = (y * size + x) * 4;
      aImg.data[idx] = Math.min(255, Math.round(col.r * 255));
      aImg.data[idx + 1] = Math.min(255, Math.round(col.g * 255));
      aImg.data[idx + 2] = Math.min(255, Math.round(col.b * 255));
      aImg.data[idx + 3] = 255;

      const rough = Math.round((0.8 + (1 - hVal) * 0.14) * 255);
      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  cliffSet = finalizePbrSet(aCan, rCan, height, size, 3.6);
  return cliffSet;
}

/**
 * 2. Sunlit Emerald-to-Golden Meadow Grass PBR Set (Genshin painterly meadow!)
 */
export function getMeadowPbrSet(): PbrTextureSet {
  if (meadowSet) return meadowSet;
  const size = 256;
  const aCan = document.createElement('canvas');
  const rCan = document.createElement('canvas');
  aCan.width = rCan.width = size;
  aCan.height = rCan.height = size;
  const aCtx = aCan.getContext('2d')!;
  const rCtx = rCan.getContext('2d')!;
  const aImg = aCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const height = new Float32Array(size * size);

  const cDeepMeadow = new THREE.Color(0x4cb852);
  const cSunlitGrass = new THREE.Color(0x98d84a);
  const cGoldenTip = new THREE.Color(0xe2ea60);
  const col = new THREE.Color();

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = fbmTile(u, v, 4, 103);
      const blade = tileNoise(u * 2, v * 2, 24, 211);
      const detail = tileNoise(u, v, 32, 307);

      col.lerpColors(cDeepMeadow, cSunlitGrass, THREE.MathUtils.smoothstep(macro, 0.25, 0.78));
      col.lerp(cGoldenTip, THREE.MathUtils.smoothstep(blade * macro, 0.36, 0.72) * 0.45);
      col.multiplyScalar(0.88 + detail * 0.2);

      const hVal = macro * 0.35 + blade * 0.45 + detail * 0.2;
      height[y * size + x] = hVal;

      const idx = (y * size + x) * 4;
      aImg.data[idx] = Math.min(255, Math.round(col.r * 255));
      aImg.data[idx + 1] = Math.min(255, Math.round(col.g * 255));
      aImg.data[idx + 2] = Math.min(255, Math.round(col.b * 255));
      aImg.data[idx + 3] = 255;

      const rough = Math.round((0.72 + (1 - detail) * 0.16) * 255);
      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  meadowSet = finalizePbrSet(aCan, rCan, height, size, 1.8);
  return meadowSet;
}

/**
 * 3. Sun-Baked Sandy Dirt Trail PBR Set (paths leading to wooden bridges!)
 */
export function getTrailPbrSet(): PbrTextureSet {
  if (trailSet) return trailSet;
  const size = 256;
  const aCan = document.createElement('canvas');
  const rCan = document.createElement('canvas');
  aCan.width = rCan.width = size;
  aCan.height = rCan.height = size;
  const aCtx = aCan.getContext('2d')!;
  const rCtx = rCan.getContext('2d')!;
  const aImg = aCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const height = new Float32Array(size * size);

  const cSoil = new THREE.Color(0xc78952);
  const cSand = new THREE.Color(0xe6be8a);
  const col = new THREE.Color();

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n = fbmTile(u, v, 6, 409);
      const grit = tileNoise(u, v, 32, 503);
      col.lerpColors(cSoil, cSand, n * 0.72 + grit * 0.28);

      height[y * size + x] = n * 0.6 + grit * 0.4;
      const idx = (y * size + x) * 4;
      aImg.data[idx] = Math.min(255, Math.round(col.r * 255));
      aImg.data[idx + 1] = Math.min(255, Math.round(col.g * 255));
      aImg.data[idx + 2] = Math.min(255, Math.round(col.b * 255));
      aImg.data[idx + 3] = 255;

      const rough = Math.round((0.86 + (1 - grit) * 0.1) * 255);
      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  trailSet = finalizePbrSet(aCan, rCan, height, size, 2.2);
  return trailSet;
}

/**
 * 4. Weathered Cedar Timber Wood PBR Set (3D Bridges & Lantern Posts)
 */
export function getWoodPbrSet(): PbrTextureSet {
  if (woodSet) return woodSet;
  const size = 256;
  const aCan = document.createElement('canvas');
  const rCan = document.createElement('canvas');
  aCan.width = rCan.width = size;
  aCan.height = rCan.height = size;
  const aCtx = aCan.getContext('2d')!;
  const rCtx = rCan.getContext('2d')!;
  const aImg = aCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const height = new Float32Array(size * size);

  const cDark = new THREE.Color(0x8c5630);
  const cMid = new THREE.Color(0xc4864f);
  const cLight = new THREE.Color(0xe3ae77);
  const col = new THREE.Color();

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const plankEdge = Math.min((v * 4) % 1, 1 - ((v * 4) % 1));
    const seam = THREE.MathUtils.smoothstep(plankEdge, 0.0, 0.045);

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const grain = Math.sin((v * 28 + fbmTile(u, v, 6, 617) * 2.6) * Math.PI) * 0.5 + 0.5;
      const streak = tileNoise(u, v * 4, 16, 733);

      col.lerpColors(cMid, cLight, grain * 0.65 + streak * 0.25);
      col.lerp(cDark, (1 - seam) * 0.8 + (1 - grain) * 0.22);

      height[y * size + x] = seam * (0.55 + grain * 0.35 + streak * 0.1);
      const idx = (y * size + x) * 4;
      aImg.data[idx] = Math.min(255, Math.round(col.r * 255));
      aImg.data[idx + 1] = Math.min(255, Math.round(col.g * 255));
      aImg.data[idx + 2] = Math.min(255, Math.round(col.b * 255));
      aImg.data[idx + 3] = 255;

      const rough = Math.round((0.68 + (1 - grain) * 0.22) * 255);
      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  woodSet = finalizePbrSet(aCan, rCan, height, size, 3.0);
  return woodSet;
}

export function getAllSharedPbrTextures(): THREE.Texture[] {
  const list: THREE.Texture[] = [];
  for (const s of [cliffSet, meadowSet, trailSet, woodSet]) {
    if (s) list.push(s.albedo, s.normal, s.roughness);
  }
  return list;
}
