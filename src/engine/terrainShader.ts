import * as THREE from 'three';
import { getCliffPbrSet, getMeadowPbrSet, getTrailPbrSet } from './pbrTextures';

/**
 * threejs-terrain-blending: World-Space Triplanar & Slope-Height Terrain Splatting Shader
 * Injects directly into MeshStandardMaterial via onBeforeCompile so full PBR lighting,
 * PCF shadows, HDRI reflections, and atmospheric FogExp2 work natively!
 *
 * Blending rules:
 * - Flat plateau tops (worldNormal.y > 0.62): Sunlit Emerald-to-Golden Meadow Grass
 *   modulated by macro world-space sunlight patches (zero UV tiling!) + Sandy Dirt Trails
 *   where vertex color R channel marks bridge footpaths.
 * - Steep cliff walls & mesa ledges (worldNormal.y <= 0.62): Triplanar-projected Natlan
 *   terracotta / ochre / turquoise-vein sedimentary cliff rock (zero stretched UVs!).
 * - Subtle warm Genshin rim highlight along sunlit rock ledges & grass edges.
 */
export function createNatlanTerrainMaterial(): THREE.MeshStandardMaterial {
  const cliff = getCliffPbrSet();
  const meadow = getMeadowPbrSet();
  const trail = getTrailPbrSet();

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.84,
    metalness: 0.02,
    vertexColors: true, // R = dirt trail weight, G = subtle AO / darkening
    normalMap: cliff.normal,
    normalScale: new THREE.Vector2(0.75, 0.75),
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCliffMap = { value: cliff.albedo };
    shader.uniforms.uCliffRough = { value: cliff.roughness };
    shader.uniforms.uMeadowMap = { value: meadow.albedo };
    shader.uniforms.uTrailMap = { value: trail.albedo };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vTriWorldPos;
varying vec3 vTriWorldNormal;
varying vec3 vTerrainSplat;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vec4 triWp = modelMatrix * vec4(transformed, 1.0);
vTriWorldPos = triWp.xyz;
vTriWorldNormal = normalize(mat3(modelMatrix) * normal);
#ifdef USE_COLOR
  vTerrainSplat = color;
#else
  vTerrainSplat = vec3(0.0, 1.0, 0.0);
#endif`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uCliffMap;
uniform sampler2D uCliffRough;
uniform sampler2D uMeadowMap;
uniform sampler2D uTrailMap;
varying vec3 vTriWorldPos;
varying vec3 vTriWorldNormal;
varying vec3 vTerrainSplat;`
      )
      // Disable stock vertex color multiplication so vertex color serves purely as splat/AO weights
      .replace('#include <color_fragment>', '')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
vec3 triN = normalize(vTriWorldNormal + vec3(1e-5));
vec3 blendW = abs(triN);
blendW = pow(max(vec3(0.0001), blendW), vec3(4.0));
blendW /= max(0.0001, blendW.x + blendW.y + blendW.z);

// 1. Triplanar Natlan sedimentary terracotta cliff sampling (zero UV stretching!)
vec2 uvX = vTriWorldPos.zy * vec2(0.22, 0.28);
vec2 uvY = vTriWorldPos.xz * 0.26;
vec2 uvZ = vTriWorldPos.xy * vec2(0.22, 0.28);

vec3 cliffCol =
  texture2D(uCliffMap, uvX).rgb * blendW.x +
  texture2D(uCliffMap, uvY).rgb * blendW.y +
  texture2D(uCliffMap, uvZ).rgb * blendW.z;

// 2. Top sunlit emerald-to-golden meadow grass with macro sunlight variation
vec3 meadowCol = texture2D(uMeadowMap, vTriWorldPos.xz * 0.34).rgb;
float sunPatch = sin(vTriWorldPos.x * 0.42 + 0.6) * cos(vTriWorldPos.z * 0.38 - 0.4) * 0.5 + 0.5;
meadowCol = mix(meadowCol * vec3(0.92, 1.03, 0.94), meadowCol * vec3(1.16, 1.1, 0.78), smoothstep(0.25, 0.85, sunPatch));

// 3. Worn sandy footpath trail leading toward bridges (vertex splat R)
vec3 trailCol = texture2D(uTrailMap, vTriWorldPos.xz * 0.42).rgb;
float trailMask = smoothstep(0.18, 0.78, vTerrainSplat.r);
vec3 topCol = mix(meadowCol, trailCol, trailMask);

// 4. Crisp height-slope transition between flat meadow top & steep terracotta mesa cliff
// vertex splat B = 1.0 on top plateau cap, 0.0 on lower stepped mesa shelves (world-Y independent!)
float slopeGrass = smoothstep(0.56, 0.78, triN.y) * smoothstep(0.25, 0.72, vTerrainSplat.b);
vec3 blendedAlbedo = mix(cliffCol, topCol, slopeGrass);

// Subtle overhang crease AO from vertex splat G
float aoFactor = mix(0.68, 1.0, clamp(vTerrainSplat.g, 0.0, 1.0));
diffuseColor.rgb = blendedAlbedo * aoFactor;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
float cliffR = texture2D(uCliffRough, vTriWorldPos.xy * 0.25).g;
float grassMaskR = smoothstep(0.56, 0.78, normalize(vTriWorldNormal + vec3(1e-5)).y) * smoothstep(0.25, 0.72, vTerrainSplat.b);
roughnessFactor = mix(0.8 + cliffR * 0.13, 0.72, grassMaskR);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
// Signature Genshin sunlit rim along sunlit mesa edges (NaN-safe Fresnel)
vec3 vNormSafe = normalize(vNormal + vec3(1e-5));
vec3 vViewSafe = normalize(vViewPosition + vec3(1e-5));
float genshinRim = pow(max(0.0001, 1.0 - clamp(dot(vNormSafe, vViewSafe), 0.0, 1.0)), 3.4);
float topLight = smoothstep(-0.1, 0.75, normalize(vTriWorldNormal + vec3(1e-5)).y);
totalEmissiveRadiance += vec3(0.24, 0.17, 0.07) * genshinRim * topLight * 0.48;`
      );
  };

  mat.customProgramCacheKey = () => 'natlan-triplanar-terrain-v2';
  return mat;
}
