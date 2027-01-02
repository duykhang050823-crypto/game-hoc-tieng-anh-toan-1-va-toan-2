import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getAllSharedPbrTextures } from './pbrTextures';

/**
 * Shared Stylized Clay-Satin Diorama Material Kit, Procedural Micro-Grain Textures,
 * Wind-Sway Foliage Shader, Frosted-Glass Badges, and GPU Resource Cleanup Helpers.
 */

export const PALETTE = {
  // Reference-matched warm Clay-Diorama sunlit meadow & earthy terracotta palette
  grassTop: 0x97ca6b,
  grassMid: 0x7cb553,
  grassDeep: 0x5c9b43,
  islandStone: 0xa6815e,
  islandClayMid: 0x8d6849,
  islandClayDark: 0x735238,
  woodWarm: 0xc58550,
  woodDark: 0x8b5630,
  creamClay: 0xfff8ec,
  stoneLight: 0xe9e1d2,
  coral: 0xf27149,
  teal: 0x138d9c,
  skyBlue: 0x5ab7f5,
  gold: 0xffc247,
  crimson: 0xe5484d,
  meadow: 0x3eb376,
  berry: 0xd96b96,
  slateInk: 0x1a3352,
  cloudWhite: 0xfffcf7,
};

let clayNoiseTexture: THREE.CanvasTexture | null = null;
let clayBumpTexture: THREE.CanvasTexture | null = null;
let contactShadowTexture: THREE.CanvasTexture | null = null;

/** Generates a tileable subtle ceramic/clay satin roughness micro-grain map (baked once). */
export function getClayGrainTexture(): THREE.CanvasTexture {
  if (clayNoiseTexture) return clayNoiseTexture;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.floor(178 + rand() * 52);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  clayNoiseTexture = tex;
  return tex;
}

/** Generates a soft organic clay micro-bump texture (sculpted polymer-clay feel, baked once). */
export function getClayBumpTexture(): THREE.CanvasTexture {
  if (clayBumpTexture) return clayBumpTexture;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  let seed = 9001;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Soft overlapping thumb-sculpt dimples + fine matte grain
  for (let i = 0; i < 90; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 14;
    const bright = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, bright);
    g.addColorStop(1, 'rgba(128,128,128,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  clayBumpTexture = tex;
  return tex;
}

/** Generates a soft warm radial ambient-occlusion contact shadow decal texture (baked once). */
export function getContactShadowTexture(): THREE.CanvasTexture {
  if (contactShadowTexture) return contactShadowTexture;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;
  const g = ctx.createRadialGradient(c, c, 4, c, c, c - 4);
  g.addColorStop(0, 'rgba(48, 34, 22, 0.44)');
  g.addColorStop(0.55, 'rgba(48, 34, 22, 0.2)');
  g.addColorStop(1, 'rgba(48, 34, 22, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  contactShadowTexture = tex;
  return tex;
}

export function createClayMaterial(
  color: number | string,
  opts?: {
    roughness?: number;
    metalness?: number;
    emissive?: number | string;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    vertexColors?: boolean;
    bumpScale?: number;
  }
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: opts?.vertexColors ? 0xffffff : color,
    vertexColors: opts?.vertexColors ?? false,
    roughness: opts?.roughness ?? 0.64,
    metalness: opts?.metalness ?? 0.03,
    roughnessMap: getClayGrainTexture(),
    bumpMap: getClayBumpTexture(),
    bumpScale: opts?.bumpScale ?? 0.018,
    emissive:
      opts?.emissive !== undefined
        ? new THREE.Color(opts.emissive)
        : new THREE.Color(0x000000),
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
  });
}

/**
 * Shared Wind-Sway Foliage Painterly-PBR material (vertex displacement in GPU, zero CPU cost!)
 * Adds Genshin-style sunlit crown rim highlight so emerald & amber trees pop against blue shadows.
 */
export function createWindSwayFoliageMaterial(doubleSided = false): THREE.MeshStandardMaterial {
  const mat = createClayMaterial(0xffffff, {
    roughness: 0.64,
    bumpScale: 0.02,
  });
  if (doubleSided) {
    mat.side = THREE.DoubleSide;
  }
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    shader.uniforms.uStrength = { value: 1 };
    mat.userData.shader = shader;
    shader.vertexShader =
      'uniform float uTime;\nuniform float uStrength;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         #ifdef USE_INSTANCING
           float phase = instanceMatrix[3].x * 0.65 + instanceMatrix[3].z * 0.48;
         #else
           float phase = 0.0;
         #endif
         float lift = clamp(position.y + 0.5, 0.0, 1.6);
         transformed.x += sin(uTime * 1.65 + phase) * 0.062 * lift * uStrength;
         transformed.z += cos(uTime * 1.3 + phase * 1.35) * 0.045 * lift * uStrength;`
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       vec3 fNorm = normalize(vNormal + vec3(1e-5));
       vec3 fView = normalize(vViewPosition + vec3(1e-5));
       float sunRim = pow(max(0.0001, 1.0 - clamp(dot(fNorm, fView), 0.0, 1.0)), 3.2);
       totalEmissiveRadiance += vec3(0.18, 0.16, 0.06) * sunRim * 0.45;`
    );
  };
  mat.customProgramCacheKey = () =>
    doubleSided ? 'genshin-wind-sway-foliage-ds-v2' : 'genshin-wind-sway-foliage-v2';
  return mat;
}

export function createCrystalMaterial(
  color: number | string,
  emissiveIntensity = 0.28
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.16,
    metalness: 0.06,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    emissive: new THREE.Color(color),
    emissiveIntensity,
  });
}

export function createGlassJarMaterial(useTransmission = false): THREE.MeshPhysicalMaterial {
  if (useTransmission) {
    return new THREE.MeshPhysicalMaterial({
      color: 0xf4fbff,
      roughness: 0.08,
      metalness: 0.0,
      transmission: 0.78,
      thickness: 0.35,
      ior: 1.45,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.95,
    });
  }
  return new THREE.MeshPhysicalMaterial({
    color: 0xe6f8ff,
    roughness: 0.08,
    metalness: 0.02,
    transparent: true,
    opacity: 0.34,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
}

/**
 * Helper to colorize a BufferGeometry with a uniform (or shaded) vertex color and merge
 * multiple static clay geometries into ONE single draw call (key to < 60 draw calls!).
 */
export function tintGeometry(
  geo: THREE.BufferGeometry,
  colorHex: number,
  verticalShade?: { topHex: number; bottomHex: number; minY: number; maxY: number }
): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo.clone();
  const pos = nonIndexed.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color(colorHex);
  const cTop = verticalShade ? new THREE.Color(verticalShade.topHex) : c;
  const cBot = verticalShade ? new THREE.Color(verticalShade.bottomHex) : c;
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    if (verticalShade) {
      const t = THREE.MathUtils.clamp(
        (pos.getY(i) - verticalShade.minY) /
          Math.max(0.001, verticalShade.maxY - verticalShade.minY),
        0,
        1
      );
      tmp.lerpColors(cBot, cTop, t);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    } else {
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
  }
  nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  // Ensure consistent UV attribute so mergeGeometries never fails across primitives
  if (!nonIndexed.attributes.uv) {
    nonIndexed.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  }
  geo.dispose();
  return nonIndexed;
}

export function mergeColoredGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  if (!merged) {
    throw new Error('Failed to merge studio diorama geometries');
  }
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Generates crisp Frosted-Glass Floating Station Labels for the 7 Hub Islands.
 * Translucent milky glass fill + bright specular rim + high-contrast dark slate ink.
 */
export function createFrostedIslandLabelTexture(opts: {
  title: string;
  subtitle: string;
  accentHex: string;
}): THREE.CanvasTexture {
  const width = 520;
  const height = 168;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, width, height);

  const pad = 16;
  const w = width - pad * 2;
  const h = height - pad * 2;
  const r = 36;

  // Soft studio drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(26, 44, 68, 0.22)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  roundRect(ctx, pad, pad, w, h, r);
  const grad = ctx.createLinearGradient(0, pad, 0, pad + h);
  grad.addColorStop(0, 'rgba(255, 254, 251, 0.94)');
  grad.addColorStop(1, 'rgba(248, 245, 239, 0.86)');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  // Crisp frosted-glass outer accent rim + bright white inner specular edge
  roundRect(ctx, pad, pad, w, h, r);
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = opts.accentHex;
  ctx.stroke();

  roundRect(ctx, pad + 5, pad + 5, w - 10, h - 10, r - 4);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.stroke();

  // Left color pill indicator
  roundRect(ctx, pad + 22, pad + 28, 12, h - 56, 6);
  ctx.fillStyle = opts.accentHex;
  ctx.fill();

  // Bold title & crisp subtitle
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#17304f';
  ctx.font = '800 44px "Be Vietnam Pro", "Nunito", sans-serif';
  ctx.fillText(opts.title, width / 2 + 6, height * 0.41, w - 76);

  ctx.fillStyle = '#486582';
  ctx.font = '700 25px "Nunito", "Be Vietnam Pro", sans-serif';
  ctx.fillText(opts.subtitle, width / 2 + 6, height * 0.71, w - 76);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Crisp printed cube face texture for Station 7 Sentence Builder 3D letter blocks */
export function createLetterBlockTexture(
  letter: string,
  bgHex: string,
  borderHex: string,
  textHex = '#ffffff'
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, size, size);

  roundRect(ctx, 18, 18, size - 36, size - 36, 30);
  ctx.lineWidth = 10;
  ctx.strokeStyle = borderHex;
  ctx.stroke();

  ctx.fillStyle = textHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 132px "Space Grotesk", "Be Vietnam Pro", sans-serif';
  ctx.fillText(letter, size / 2, size / 2 + 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp high-DPI CanvasTexture for 3D floating signs, cards, and cloud badges.
 * Supports sharp Vietnamese diacritics via Be Vietnam Pro / Nunito.
 */
export function createBadgeTexture(opts: {
  title: string;
  subtitle?: string;
  bgColor?: string;
  borderColor?: string;
  textColor?: string;
  subtitleColor?: string;
  width?: number;
  height?: number;
  accentDotColor?: string;
  opaqueFill?: string;
}): THREE.CanvasTexture {
  const width = opts.width ?? 512;
  const height = opts.height ?? 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  if (opts.opaqueFill) {
    ctx.fillStyle = opts.opaqueFill;
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.clearRect(0, 0, width, height);
  }

  // Rounded clay card
  const pad = 14;
  const r = 34;
  const w = width - pad * 2;
  const h = height - pad * 2;

  // Bottom shadow lip
  roundRect(ctx, pad, pad + 8, w, h - 4, r);
  ctx.fillStyle = opts.borderColor ?? '#d5c7ae';
  ctx.fill();

  // Main surface
  roundRect(ctx, pad, pad, w, h - 6, r);
  ctx.fillStyle = opts.bgColor ?? '#fffdf7';
  ctx.fill();

  ctx.lineWidth = 6;
  ctx.strokeStyle = opts.borderColor ?? '#dfd2bc';
  ctx.stroke();

  if (opts.accentDotColor) {
    ctx.beginPath();
    ctx.arc(pad + 34, pad + 34, 11, 0, Math.PI * 2);
    ctx.fillStyle = opts.accentDotColor;
    ctx.fill();
  }

  // Title text with auto-fit wrapping
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = opts.textColor ?? '#17304f';

  const hasSub = Boolean(opts.subtitle);
  const titleY = hasSub ? height * 0.41 : height * 0.5;
  const maxW = w - 56;

  let fontSize = opts.title.length > 18 ? 40 : opts.title.length > 12 ? 48 : 58;
  ctx.font = `800 ${fontSize}px "Be Vietnam Pro", "Nunito", sans-serif`;
  while (ctx.measureText(opts.title).width > maxW && fontSize > 24) {
    fontSize -= 3;
    ctx.font = `800 ${fontSize}px "Be Vietnam Pro", "Nunito", sans-serif`;
  }
  ctx.fillText(opts.title, width / 2, titleY, maxW);

  if (opts.subtitle) {
    let subSize = 30;
    ctx.font = `700 ${subSize}px "Nunito", "Be Vietnam Pro", sans-serif`;
    while (ctx.measureText(opts.subtitle).width > maxW && subSize > 18) {
      subSize -= 2;
      ctx.font = `700 ${subSize}px "Nunito", "Be Vietnam Pro", sans-serif`;
    }
    ctx.fillStyle = opts.subtitleColor ?? '#476585';
    ctx.fillText(opts.subtitle, width / 2, height * 0.71, maxW);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const OP_SYMBOLS: Record<string, { sym: string; color: string; bg: string; sample: string }> = {
  plus: { sym: '+', color: '#1d8052', bg: '#e6f9ef', sample: '3 + 2 = 5' },
  minus: { sym: '−', color: '#c94723', bg: '#fff0eb', sample: '5 − 2 = 3' },
  times: { sym: '×', color: '#095f6b', bg: '#e6f6f8', sample: '3 × 3 = 9' },
  divide: { sym: '÷', color: '#b57005', bg: '#fff5d9', sample: '9 ÷ 3 = 3' },
  equals: { sym: '=', color: '#17304f', bg: '#edf2f7', sample: '3 + 2 = 5' },
  greater: { sym: '>', color: '#c94723', bg: '#fff0eb', sample: '8 > 5' },
  less: { sym: '<', color: '#095f6b', bg: '#e6f6f8', sample: '3 < 7' },
};

/**
 * Dedicated non-overlapping high-DPI CanvasTexture for Mode 3 Dual-Coding Visual Cards:
 * - Numbers & Place Value: crisp large numeral / digit strip / counting visual (NO 3D polyhedron!)
 * - Operations & Comparison: huge clear operator glyph + mini equation example below
 * - Fractions: shaded fraction pie in upper zone + clean 1/2, 1/3, 1/4 label below
 * - Concrete 3D Geometry / Objects: soft circular stage spotlight in upper zone + optional bottom unit pill
 */
export function createMathVisualCardTexture(opts: {
  cue: string;
  subLabel?: string;
  has3DMeshOnCard: boolean;
  width?: number;
  height?: number;
}): THREE.CanvasTexture {
  const width = opts.width ?? 380;
  const height = opts.height ?? 320;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Solid cream fill so box-face corners never appear dark/black
  ctx.fillStyle = '#fff8ec';
  ctx.fillRect(0, 0, width, height);

  const pad = 14;
  const w = width - pad * 2;
  const h = height - pad * 2;
  roundRect(ctx, pad, pad, w, h, 30);
  ctx.fillStyle = opts.has3DMeshOnCard ? '#eef9f4' : '#fffdf8';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = opts.has3DMeshOnCard ? '#2ca86e' : '#0d8291';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Case 1: Concrete 3D shape/object card -> clean recessed spotlight circle + optional bottom unit pill ONLY
  if (opts.has3DMeshOnCard) {
    const spotY = opts.subLabel ? height * 0.42 : height * 0.5;
    const spotR = opts.subLabel ? 92 : 106;
    ctx.beginPath();
    ctx.arc(width / 2, spotY, spotR, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#cdebd9';
    ctx.stroke();

    if (opts.subLabel) {
      // Strictly confined bottom unit strip (never collides with 3D model above!)
      roundRect(ctx, width / 2 - 86, height - 66, 172, 40, 16);
      ctx.fillStyle = '#0d8291';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 24px "Space Grotesk", "Be Vietnam Pro", sans-serif';
      ctx.fillText(opts.subLabel, width / 2, height - 45, 152);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  // Case 2: Fractions (1/2, 1/3, 1/4) -> clean pie visual on top + fraction pill at bottom
  if (
    opts.cue === 'fraction_half' ||
    opts.cue === 'fraction_third' ||
    opts.cue === 'fraction_fourth'
  ) {
    const parts = opts.cue === 'fraction_half' ? 2 : opts.cue === 'fraction_third' ? 3 : 4;
    const fracColor =
      parts === 2 ? '#f2643d' : parts === 3 ? '#0d8291' : '#2ca86e';
    const cx = width / 2;
    const cy = height * 0.42;
    const r = 78;

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // Shaded slice (1 / parts)
    const slice = (Math.PI * 2) / parts;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + slice);
    ctx.closePath();
    ctx.fillStyle = fracColor;
    ctx.fill();

    // Division lines & crisp outline
    ctx.strokeStyle = '#17304f';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < parts; i++) {
      const a = -Math.PI / 2 + i * slice;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
    }

    // Bottom fraction label pill
    roundRect(ctx, cx - 68, height - 74, 136, 46, 16);
    ctx.fillStyle = fracColor;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 30px "Space Grotesk", sans-serif';
    ctx.fillText(`1/${parts}`, cx, height - 50);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  // Case 3: Operations & Comparison (+, -, x, ÷, =, >, <) -> huge symbol + mini equation example below
  if (OP_SYMBOLS[opts.cue]) {
    const info = OP_SYMBOLS[opts.cue];
    const cx = width / 2;
    const cy = height * 0.41;

    ctx.beginPath();
    ctx.arc(cx, cy, 74, 0, Math.PI * 2);
    ctx.fillStyle = info.bg;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = info.color;
    ctx.stroke();

    ctx.fillStyle = info.color;
    ctx.font = '800 94px "Space Grotesk", "Be Vietnam Pro", sans-serif';
    ctx.fillText(info.sym, cx, cy + 4);

    // Mini equation / component visual strictly below circle
    const bottomText =
      opts.subLabel && opts.subLabel.length > 1 ? opts.subLabel : info.sample;
    roundRect(ctx, 48, height - 74, width - 96, 46, 16);
    ctx.fillStyle = '#f4efe4';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#d8cbb4';
    ctx.stroke();

    ctx.fillStyle = '#17304f';
    ctx.font = '800 28px "Space Grotesk", "Be Vietnam Pro", sans-serif';
    ctx.fillText(bottomText, cx, height - 50, width - 116);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  // Case 4: Numbers & Place Value (one..twenty, thirty..ninety, digit, ones, tens, hundreds, ordinal numbers)
  const label = opts.subLabel ?? '123';
  const cx = width / 2;
  const numericVal = /^\d+$/.test(label) ? Number(label) : NaN;

  // Soft decorative arithmetic card frame inside
  roundRect(ctx, 36, 36, width - 72, height - 72, 22);
  ctx.fillStyle = '#eef8fc';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#bce0ee';
  ctx.stroke();

  // Choose crisp font size so text never clips or wraps awkwardly
  let fontSize = 104;
  if (label.length >= 10) fontSize = 36;
  else if (label.length >= 7) fontSize = 46;
  else if (label.length >= 5) fontSize = 58;
  else if (label.length >= 3) fontSize = 78;

  ctx.fillStyle = '#0d8291';
  ctx.font = `800 ${fontSize}px "Space Grotesk", "Be Vietnam Pro", sans-serif`;
  const mainY = !Number.isNaN(numericVal) && numericVal <= 10 ? height * 0.41 : height * 0.46;
  ctx.fillText(label, cx, mainY, width - 96);

  // Subtle intuitive counting dots for small numbers 1..10, or ten-bars for 20..90
  if (!Number.isNaN(numericVal) && numericVal >= 1 && numericVal <= 10) {
    const dotR = 9;
    const cols = Math.min(5, numericVal);
    const rows = Math.ceil(numericVal / 5);
    const gap = 26;
    const startY = height * 0.72 - ((rows - 1) * gap) / 2;
    for (let i = 0; i < numericVal; i++) {
      const rIdx = Math.floor(i / 5);
      const cIdx = i % 5;
      const rowItems = rIdx === 0 ? cols : numericVal - 5;
      const x = cx + (cIdx - (rowItems - 1) / 2) * gap;
      const y = startY + rIdx * gap;
      ctx.beginPath();
      ctx.arc(x, y, dotR, 0, Math.PI * 2);
      ctx.fillStyle = '#f2643d';
      ctx.fill();
    }
  } else if (!Number.isNaN(numericVal) && numericVal >= 20 && numericVal <= 90 && numericVal % 10 === 0) {
    // Draw neat 10-bars underneath (e.g., 2 bars for 20, 5 bars for 50)
    const bars = numericVal / 10;
    const barW = 14;
    const gap = 22;
    for (let b = 0; b < bars; b++) {
      const bx = cx + (b - (bars - 1) / 2) * gap - barW / 2;
      roundRect(ctx, bx, height * 0.69, barW, 34, 4);
      ctx.fillStyle = '#ffb830';
      ctx.fill();
      ctx.strokeStyle = '#c98006';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  } else {
    // Subtle decorative bar indicating number concept
    roundRect(ctx, cx - 54, height - 66, 108, 12, 6);
    ctx.fillStyle = '#ffb830';
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Recursively disposes geometries, materials, and non-shared textures inside a subtree.
 * Guaranteed cleanup on mode transitions (prevents VRAM growth).
 */
export function disposeObjectTree(root: THREE.Object3D): void {
  const sharedTextures = new Set<THREE.Texture | null>([
    clayNoiseTexture,
    clayBumpTexture,
    contactShadowTexture,
    ...getAllSharedPbrTextures(),
  ]);
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        const std = mat as THREE.MeshStandardMaterial;
        if (std.map && !sharedTextures.has(std.map)) std.map.dispose();
        if (std.emissiveMap && !sharedTextures.has(std.emissiveMap)) std.emissiveMap.dispose();
        if (std.alphaMap && !sharedTextures.has(std.alphaMap)) std.alphaMap.dispose();
        if (std.bumpMap && !sharedTextures.has(std.bumpMap)) std.bumpMap.dispose();
        if (std.normalMap && !sharedTextures.has(std.normalMap)) std.normalMap.dispose();
        if (std.roughnessMap && !sharedTextures.has(std.roughnessMap)) std.roughnessMap.dispose();
        mat.dispose();
      }
    }
  });
}
