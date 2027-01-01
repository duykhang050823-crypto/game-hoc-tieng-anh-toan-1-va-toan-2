import * as THREE from 'three';

/**
 * Shared Stylized Clay-Pastel Material Kit & GPU Resource Cleanup Helpers.
 * Keeps draw-call shader compilation low and prevents memory leaks across mode transitions.
 */

export const PALETTE = {
  grassTop: 0x54c789,
  grassMid: 0x3eb376,
  islandStone: 0xd9c2a3,
  islandClayDark: 0xb79675,
  woodWarm: 0xd99b66,
  woodDark: 0xa66a3c,
  creamClay: 0xfff8ec,
  coral: 0xf2643d,
  teal: 0x0d8291,
  skyBlue: 0x4caef5,
  gold: 0xffb830,
  crimson: 0xe5484d,
  meadow: 0x2ca86e,
  berry: 0xd96b96,
  slateInk: 0x1a3352,
  cloudWhite: 0xffffff,
};

let clayNoiseTexture: THREE.CanvasTexture | null = null;

/** Generates a tiny tileable subtle ceramic/clay grain roughness map (baked once). */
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
    const v = Math.floor(195 + rand() * 32);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  clayNoiseTexture = tex;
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
  }
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts?.roughness ?? 0.62,
    metalness: opts?.metalness ?? 0.04,
    roughnessMap: getClayGrainTexture(),
    emissive: opts?.emissive !== undefined ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
  });
}

export function createCrystalMaterial(
  color: number | string,
  emissiveIntensity = 0.28
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.16,
    metalness: 0.05,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
    emissive: new THREE.Color(color),
    emissiveIntensity,
  });
}

export function createGlassJarMaterial(): THREE.MeshPhysicalMaterial {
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

/**
 * Recursively disposes geometries, materials, and non-shared textures inside a subtree.
 * Guaranteed cleanup on mode transitions (prevents VRAM growth).
 */
export function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        const std = mat as THREE.MeshStandardMaterial;
        if (std.map && std.map !== clayNoiseTexture) std.map.dispose();
        if (std.emissiveMap && std.emissiveMap !== clayNoiseTexture) std.emissiveMap.dispose();
        if (std.alphaMap && std.alphaMap !== clayNoiseTexture) std.alphaMap.dispose();
        mat.dispose();
      }
    }
  });
}
