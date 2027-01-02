import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

/**
 * threejs-gltf-pipeline: Standardized GLB/GLTF + Draco Asset Loader, Normalizer & Cache
 * Ready for drop-in external .glb hero props when needed, while guaranteeing 100%
 * self-contained zero-network-failure procedural fallbacks today.
 */

const gltfCache = new Map<string, Promise<GLTF>>();
let sharedGltfLoader: GLTFLoader | null = null;
let sharedDracoLoader: DRACOLoader | null = null;

function getSharedLoader(): GLTFLoader {
  if (sharedGltfLoader) return sharedGltfLoader;
  sharedDracoLoader = new DRACOLoader();
  // Local-first Draco path (falls back gracefully if an external .glb is never fetched)
  sharedDracoLoader.setDecoderPath('/draco/');
  sharedGltfLoader = new GLTFLoader();
  sharedGltfLoader.setDRACOLoader(sharedDracoLoader);
  return sharedGltfLoader;
}

export interface NormalizedModelOptions {
  targetHeight?: number;
  maxAnisotropy?: number;
  envMapIntensity?: number;
  skinned?: boolean;
  fallbackFactory?: () => THREE.Group;
}

export interface NormalizedModelResult {
  root: THREE.Group;
  animations: THREE.AnimationClip[];
  bounds: THREE.Box3;
  isFallback: boolean;
}

/**
 * Loads, caches, clones, shadow-normalizes, and auto-grounds a .glb asset.
 * Always wraps network loads in try/catch and falls back cleanly to a procedural mesh.
 */
export async function loadNormalizedGltf(
  url: string,
  opts: NormalizedModelOptions = {}
): Promise<NormalizedModelResult> {
  const {
    targetHeight,
    maxAnisotropy = 8,
    envMapIntensity = 0.85,
    skinned = false,
    fallbackFactory,
  } = opts;

  try {
    const loader = getSharedLoader();
    if (!gltfCache.has(url)) {
      gltfCache.set(url, loader.loadAsync(url));
    }
    const gltf = await gltfCache.get(url)!;
    const cloned = (skinned ? SkeletonUtils.clone(gltf.scene) : gltf.scene.clone(true)) as THREE.Group;

    cloned.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const isTransparentGlass = mats.some((m) => m && m.transparent);
      mesh.castShadow = !isTransparentGlass;
      mesh.receiveShadow = true;

      for (const m of mats) {
        if (!m) continue;
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) std.map.anisotropy = maxAnisotropy;
        if (std.normalMap) std.normalMap.anisotropy = maxAnisotropy;
        if ('envMapIntensity' in std) std.envMapIntensity = envMapIntensity;
      }
    });

    // Normalize scale & auto-ground base flush to y = 0
    const box = new THREE.Box3().setFromObject(cloned);
    const size = box.getSize(new THREE.Vector3());
    if (targetHeight && size.y > 0.0001) {
      cloned.scale.multiplyScalar(targetHeight / size.y);
      box.setFromObject(cloned);
    }
    cloned.position.y -= box.min.y;
    box.setFromObject(cloned);

    return {
      root: cloned,
      animations: gltf.animations ?? [],
      bounds: box,
      isFallback: false,
    };
  } catch {
    const fallback = fallbackFactory ? fallbackFactory() : new THREE.Group();
    const box = new THREE.Box3().setFromObject(fallback);
    return {
      root: fallback,
      animations: [],
      bounds: box,
      isFallback: true,
    };
  }
}

export function disposeGltfPipeline(): void {
  gltfCache.clear();
  if (sharedDracoLoader) {
    sharedDracoLoader.dispose();
    sharedDracoLoader = null;
  }
  sharedGltfLoader = null;
}
