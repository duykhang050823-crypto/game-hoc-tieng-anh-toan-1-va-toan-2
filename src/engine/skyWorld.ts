import * as THREE from 'three';
import { mergeColoredGeometries, tintGeometry } from './materialKit';

/**
 * threejs-hdri-lighting + threejs-cinematic-post:
 * Genshin Impact (Natlan) Stylized-Realistic Sky World, Procedural HDRI PMREM Environment,
 * Sky-Blue Shadow Lighting Rig, Aerial Perspective Vista Ring, Valley Mist, Cumulus Clouds & Pollen Motes.
 * Total visible draw calls: 8 (all static distant vistas merged, all dynamic layers InstancedMesh!).
 */

interface CloudPuff {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  speed: number;
  phase: number;
}

interface MistPatch {
  x: number;
  y: number;
  z: number;
  scale: number;
  speed: number;
  phase: number;
}

interface DustMote {
  x: number;
  y: number;
  z: number;
  r: number;
  speed: number;
  phase: number;
}

function createSoftMistTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;
  const g = ctx.createRadialGradient(c, c, 4, c, c, c - 2);
  g.addColorStop(0, 'rgba(220, 248, 255, 0.56)');
  g.addColorStop(0.42, 'rgba(182, 232, 252, 0.28)');
  g.addColorStop(0.76, 'rgba(155, 220, 248, 0.08)');
  g.addColorStop(1, 'rgba(155, 220, 248, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSunFlareTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  // Soft radiant solar halo
  const g = ctx.createRadialGradient(c, c, 4, c, c, c);
  g.addColorStop(0, 'rgba(255, 254, 244, 1.0)');
  g.addColorStop(0.18, 'rgba(255, 244, 206, 0.78)');
  g.addColorStop(0.48, 'rgba(255, 226, 158, 0.26)');
  g.addColorStop(1, 'rgba(255, 226, 158, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Subtle 4-ray anime sunbeam streak
  ctx.save();
  ctx.translate(c, c);
  for (let i = 0; i < 2; i++) {
    ctx.rotate(i * Math.PI * 0.5 + 0.35);
    const rg = ctx.createLinearGradient(-c, 0, c, 0);
    rg.addColorStop(0, 'rgba(255, 248, 220, 0)');
    rg.addColorStop(0.5, 'rgba(255, 248, 220, 0.42)');
    rg.addColorStop(1, 'rgba(255, 248, 220, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(-c, -7, size, 14);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SkyWorld {
  public readonly group = new THREE.Group();
  private readonly nearClouds: THREE.InstancedMesh;
  private readonly farClouds: THREE.InstancedMesh;
  private readonly valleyMist: THREE.InstancedMesh;
  private readonly dustMotes: THREE.InstancedMesh;
  private readonly vistaMidMesh: THREE.Mesh;
  private readonly vistaFarMesh: THREE.Mesh;
  private readonly sunFlareSprite: THREE.Sprite;
  private readonly mistTexture: THREE.CanvasTexture;
  private readonly flareTexture: THREE.CanvasTexture;

  private readonly nearPuffs: CloudPuff[] = [];
  private readonly farPuffs: CloudPuff[] = [];
  private readonly mistPatches: MistPatch[] = [];
  private readonly motes: DustMote[] = [];
  private readonly scratchObj = new THREE.Object3D();
  private readonly skyMesh: THREE.Mesh;
  private readonly sunLight: THREE.DirectionalLight;
  private quality: 'high' | 'lite' = 'high';

  constructor(scene: THREE.Scene) {
    // 1. Vibrant Genshin Impact Azure-to-Cyan Sky Dome with Sunlit Horizon & Solar Glow
    const sunDir = new THREE.Vector3(0.56, 0.58, -0.59).normalize();
    const skyGeo = new THREE.SphereGeometry(125, 32, 24);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenithColor: { value: new THREE.Color(0x2192ee) },  // Vivid Genshin sunlit cerulean
        uMidSkyColor: { value: new THREE.Color(0x5ec5fc) },  // Radiant bright sky blue
        uHorizonColor: { value: new THREE.Color(0xcdf3fe) }, // Luminous cyan canyon mist
        uValleyColor: { value: new THREE.Color(0x99d9f6) },  // Cool azure-teal valley depth below
        uSunDir: { value: sunDir },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenithColor;
        uniform vec3 uMidSkyColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uValleyColor;
        uniform vec3 uSunDir;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos + vec3(1e-5));
          // Calibrated to the elevated Hub camera cone (top rays ~dir.y=-0.04..+0.08 -> h=0.48..0.54)
          // so radiant Genshin cerulean sky crowns the upper viewport & melts into cyan canyon mist below!
          float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uValleyColor, uHorizonColor, smoothstep(0.14, 0.34, h));
          col = mix(col, uMidSkyColor, smoothstep(0.34, 0.44, h));
          col = mix(col, uZenithColor, smoothstep(0.43, 0.53, h));

          // Radiant warm afternoon sun glow & crisp anime sun disc
          float sunDot = max(dot(dir, uSunDir), 0.0);
          float halo = pow(max(0.0001, sunDot), 10.0) * 0.32;
          float disc = smoothstep(0.992, 0.9985, sunDot) * 1.1;
          col += vec3(1.0, 0.94, 0.78) * halo + vec3(1.25, 1.15, 0.92) * disc;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.skyMesh.frustumCulled = false;
    this.group.add(this.skyMesh);

    // Subtle HDR sun flare sprite in the upper-right sky (triggers gentle bloom glow)
    this.flareTexture = createSunFlareTexture();
    const flareMat = new THREE.SpriteMaterial({
      map: this.flareTexture,
      color: new THREE.Color(1.45, 1.32, 1.05),
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.sunFlareSprite = new THREE.Sprite(flareMat);
    this.sunFlareSprite.position.set(38, 28, -42);
    this.sunFlareSprite.scale.set(22, 22, 1);
    this.group.add(this.sunFlareSprite);

    // 2. Aerial Perspective Fog (Genshin luminous cyan canyon haze — keeps 7 foreground islands razor-sharp!)
    scene.fog = new THREE.FogExp2(0xbeeafa, 0.0038);

    // 3. Genshin 3-Point Lighting Rig (Luminous Sky-Blue Shadows + Warm Golden Sun!)
    // Sky-Blue Shadow Fill (#5CC4FF) + Warm Terracotta Earth Bounce (#E8A86B)
    const hemi = new THREE.HemisphereLight(0x5cc4ff, 0xe8a86b, 0.96);
    this.group.add(hemi);

    // Key Light: Bright Golden Natlan Sun (#FFF2D6) with tight high-res PCF shadow frustum
    this.sunLight = new THREE.DirectionalLight(0xfff2d6, 2.55);
    this.sunLight.position.set(13, 18.5, 9.5);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 48;
    const d = 14.0;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.022;
    this.sunLight.shadow.radius = 2.2;
    this.group.add(this.sunLight);

    // Warm Rim Light separating sunlit silhouettes of mascot, mesa rims & trees
    const rimLight = new THREE.DirectionalLight(0xffe1a6, 0.92);
    rimLight.position.set(-14, 10, -14);
    this.group.add(rimLight);

    // Deterministic RNG for open-world vista, clouds, mist, and golden pollen
    let seed = 4242;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // 4. Distant Open-World Natlan Canyon & Mesa Vista Ring (2 merged draw calls!)
    const { midMesh, farMesh } = this.buildDistantNatlanVista(rand);
    this.vistaMidMesh = midMesh;
    this.vistaFarMesh = farMesh;
    this.group.add(this.vistaMidMesh, this.vistaFarMesh);

    // 5. Drifting Translucent Canyon Valley Mist Layer beneath the 7 islands (1 draw call!)
    this.mistTexture = createSoftMistTexture();
    const mistGeo = new THREE.PlaneGeometry(1, 1);
    mistGeo.rotateX(-Math.PI / 2);
    const mistMat = new THREE.MeshBasicMaterial({
      map: this.mistTexture,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mistCount = 36;
    for (let i = 0; i < mistCount; i++) {
      const a = (i / mistCount) * Math.PI * 2 + rand() * 0.35;
      const dist = 4.5 + rand() * 26;
      this.mistPatches.push({
        x: Math.cos(a) * dist,
        y: -3.6 - rand() * 2.4,
        z: Math.sin(a) * dist,
        scale: 11 + rand() * 14,
        speed: 0.08 + rand() * 0.09,
        phase: rand() * Math.PI * 2,
      });
    }
    this.valleyMist = new THREE.InstancedMesh(mistGeo, mistMat, mistCount);
    this.valleyMist.frustumCulled = false;
    this.valleyMist.renderOrder = -1;
    this.group.add(this.valleyMist);

    // 6. Crisp Sculpted White Genshin Cumulus Clouds (2 InstancedMeshes = 2 draw calls!)
    const cloudGeo = new THREE.IcosahedronGeometry(1, 2);
    const nearCloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.0,
      emissive: 0xdff3ff,
      emissiveIntensity: 0.16,
    });
    const farCloudMat = new THREE.MeshStandardMaterial({
      color: 0xf6fcff,
      roughness: 0.92,
      metalness: 0.0,
      emissive: 0xcbeafa,
      emissiveIntensity: 0.22,
    });

    const pushCluster = (
      target: CloudPuff[],
      cx: number,
      cy: number,
      cz: number,
      scaleMul: number,
      speed: number
    ) => {
      const puffs = 7;
      for (let p = 0; p < puffs; p++) {
        const ox = (p - 3.0) * 1.15 * scaleMul;
        const oy =
          (p === 3 ? 0.95 : p === 2 || p === 4 ? 0.52 : p === 1 || p === 5 ? 0.16 : -0.1) *
          scaleMul;
        const oz = (rand() - 0.5) * 1.0 * scaleMul;
        const r =
          (p === 3 ? 1.75 : p === 2 || p === 4 ? 1.38 : p === 1 || p === 5 ? 1.06 : 0.82) *
          scaleMul *
          (0.9 + rand() * 0.2);
        target.push({
          x: cx + ox,
          y: cy + oy,
          z: cz + oz,
          sx: r * 1.25,
          sy: r * 0.88,
          sz: r * 0.96,
          speed,
          phase: rand() * Math.PI * 2,
        });
      }
    };

    // Sculpted sky cumulus banks framing upper horizon & flanks (cleanly above the distant mesas!)
    const midCoords: [number, number, number, number][] = [
      [-22.0, 7.8, -18.0, 1.25],
      [22.5, 7.4, -18.5, 1.28],
      [-11.0, 8.8, -30.0, 1.38],
      [11.5, 9.2, -29.0, 1.42],
      [0.0, 10.2, -34.0, 1.35],
      [-24.0, 2.2, -2.0, 1.02],
      [24.5, 2.4, -1.5, 1.05],
    ];
    midCoords.forEach(([x, y, z, s], i) =>
      pushCluster(this.nearPuffs, x, y, z, s, 0.12 + (i % 3) * 0.04)
    );

    // Towering distant Genshin cumulus cloud wall floating cleanly in the azure upper sky
    for (let c = 0; c < 14; c++) {
      const a = (c / 14) * Math.PI * 2 + 0.12;
      const dist = 54 + rand() * 16;
      pushCluster(
        this.farPuffs,
        Math.cos(a) * dist,
        8.5 + rand() * 9.5,
        Math.sin(a) * dist,
        1.85 + rand() * 0.65,
        0.06 + rand() * 0.04
      );
    }

    this.nearClouds = new THREE.InstancedMesh(cloudGeo, nearCloudMat, this.nearPuffs.length);
    this.nearClouds.frustumCulled = false;
    this.farClouds = new THREE.InstancedMesh(cloudGeo, farCloudMat, this.farPuffs.length);
    this.farClouds.frustumCulled = false;
    this.group.add(this.nearClouds, this.farClouds);

    // 7. Wind-Drifting Golden Sunlight Pollen Motes (220 particles <= 250 budget, 1 draw call!)
    const moteCount = 220;
    const moteGeo = new THREE.OctahedronGeometry(0.062, 0);
    const moteMat = new THREE.MeshStandardMaterial({
      color: 0xfff8d6,
      emissive: 0xffd15c,
      emissiveIntensity: 1.75, // Catches Selective HDR Bloom!
      roughness: 0.2,
      metalness: 0.0,
    });
    for (let i = 0; i < moteCount; i++) {
      const a = rand() * Math.PI * 2;
      const rad = 2.0 + rand() * 14.8;
      this.motes.push({
        x: Math.cos(a) * rad,
        y: -1.8 + rand() * 9.0,
        z: Math.sin(a) * rad,
        r: 0.45 + rand() * 0.85,
        speed: 0.35 + rand() * 0.65,
        phase: rand() * Math.PI * 2,
      });
    }
    this.dustMotes = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
    this.dustMotes.frustumCulled = false;
    this.group.add(this.dustMotes);

    this.update(0, false);
    scene.add(this.group);
  }

  /**
   * Builds 2 merged low-poly open-world Natlan vista rings surrounding the 7-island hub:
   * - Midground terraced terracotta mesas with sunlit green-gold tops & turquoise bands
   * - Distant towering blue-hazed canyon spires & mesas melting smoothly into aerial fog!
   */
  private buildDistantNatlanVista(rand: () => number): {
    midMesh: THREE.Mesh;
    farMesh: THREE.Mesh;
  } {
    const midParts: THREE.BufferGeometry[] = [];
    const farParts: THREE.BufferGeometry[] = [];

    // Ring 1: Wide terraced Natlan canyon plateaus sitting BELOW horizon (radius 46..62)
    // Never blocks the vivid blue Genshin sky or top HUD, while creating authentic Natlan depth!
    const midMesaCount = 16;
    for (let i = 0; i < midMesaCount; i++) {
      const a = (i / midMesaCount) * Math.PI * 2 + (rand() - 0.5) * 0.18;
      const dist = 47 + rand() * 15;
      const mx = Math.cos(a) * dist;
      const mz = Math.sin(a) * dist;
      const topY = -1.8 + rand() * 3.2; // Keeps flat sunlit grass tops gracefully below horizon!
      const h = 11 + rand() * 4.5;
      const rTop = 5.2 + rand() * 4.4;
      const rBot = rTop * (1.28 + rand() * 0.22);

      // Lower wide terraced mesa skirt
      const baseSkirt = new THREE.CylinderGeometry(rTop * 1.18, rBot * 1.15, h * 0.55, 7, 1);
      baseSkirt.scale(1.25 + rand() * 0.35, 1, 0.78 + rand() * 0.25);
      baseSkirt.rotateY(rand() * Math.PI);
      baseSkirt.translate(mx, topY - h * 0.72, mz);
      midParts.push(
        tintGeometry(baseSkirt, 0xb86646, {
          topHex: 0xd47b4d,
          bottomHex: 0x865041,
          minY: topY - h,
          maxY: topY - h * 0.45,
        })
      );

      // Upper stepped terracotta plateau body
      const body = new THREE.CylinderGeometry(rTop, rTop * 1.14, h * 0.48, 7, 1);
      body.scale(1.18 + rand() * 0.3, 1, 0.76 + rand() * 0.28);
      body.rotateY(i * 0.85);
      body.translate(mx, topY - h * 0.24, mz);
      midParts.push(
        tintGeometry(body, 0xd87b4a, {
          topHex: 0xe69559,
          bottomHex: 0xb95f3e,
          minY: topY - h * 0.5,
          maxY: topY,
        })
      );

      // Sunlit golden-emerald grass cap perched on flat mesa plateau
      const cap = new THREE.CylinderGeometry(rTop * 0.96, rTop * 1.03, 0.48, 7, 1);
      cap.scale(1.16, 1, 0.8);
      cap.rotateY(i * 0.85);
      cap.translate(mx, topY + 0.16, mz);
      midParts.push(tintGeometry(cap, i % 2 === 0 ? 0xa3d64d : 0x7bc754));

      // Pale turquoise Natlan mineral ribbon streaking across cliff face
      if (i % 2 === 0) {
        const band = new THREE.CylinderGeometry(rTop * 1.08, rTop * 1.12, 0.58, 7, 1);
        band.scale(1.18, 1, 0.8);
        band.rotateZ(0.09 * (i % 4 === 0 ? 1 : -1));
        band.rotateY(i * 0.85);
        band.translate(mx, topY - h * 0.22, mz);
        midParts.push(tintGeometry(band, 0x67ccd0));
      }
    }

    // Ring 2: Far atmospheric pale-blue Genshin mountain ridges melting smoothly into sky mist (radius 74..98)
    const spireCount = 20;
    for (let i = 0; i < spireCount; i++) {
      const a = (i / spireCount) * Math.PI * 2 + 0.14;
      const dist = 76 + rand() * 22;
      const sx = Math.cos(a) * dist;
      const sz = Math.sin(a) * dist;
      const h = 14 + rand() * 14;
      const isSpire = i % 3 !== 0;

      const geo = isSpire
        ? new THREE.ConeGeometry(6.5 + rand() * 5.0, h, 5)
        : new THREE.CylinderGeometry(5.5 + rand() * 4.5, 9.5 + rand() * 5.0, h * 0.72, 6);
      if (isSpire) {
        geo.rotateZ((i % 2 === 0 ? 1 : -1) * (0.14 + rand() * 0.15));
      }
      geo.rotateY(rand() * Math.PI);
      geo.translate(sx, -13.0 + h * 0.55, sz);
      farParts.push(
        tintGeometry(geo, 0x7cbde5, {
          topHex: 0x6eb0df,
          bottomHex: 0xbee9fc,
          minY: -13,
          maxY: -13 + h,
        })
      );
    }

    const midMesh = new THREE.Mesh(
      mergeColoredGeometries(midParts),
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.9,
        metalness: 0.0,
        flatShading: true,
      })
    );
    midMesh.frustumCulled = false;

    const farMesh = new THREE.Mesh(
      mergeColoredGeometries(farParts),
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.95,
        metalness: 0.0,
        flatShading: true,
      })
    );
    farMesh.frustumCulled = false;

    return { midMesh, farMesh };
  }

  /**
   * threejs-hdri-lighting: Bakes a Procedural Genshin HDRI Sky Environment Map via PMREMGenerator
   * so glass jars, water, ceramic monuments, and PBR cliffs reflect vivid azure sky + golden sun!
   */
  public bakeGenshinEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();

    const domeGeo = new THREE.SphereGeometry(20, 24, 16);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir + vec3(1e-5));
          vec3 skyTop = vec3(0.14, 0.56, 0.96);
          vec3 skyHorizon = vec3(0.76, 0.93, 1.0);
          vec3 groundWarm = vec3(0.84, 0.56, 0.36);

          vec3 col = d.y >= 0.0
            ? mix(skyHorizon, skyTop, pow(max(0.0001, d.y), 0.65))
            : mix(skyHorizon, groundWarm, pow(max(0.0001, -d.y), 0.55));

          vec3 sunDir = normalize(vec3(0.56, 0.58, -0.59));
          float sunDot = max(dot(d, sunDir), 0.0);
          col += vec3(3.2, 2.8, 2.0) * pow(max(0.0001, sunDot), 32.0);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    envScene.add(dome);

    const target = pmrem.fromScene(envScene, 0.03);
    domeGeo.dispose();
    domeMat.dispose();
    pmrem.dispose();
    return target;
  }

  public setQuality(q: 'high' | 'lite') {
    this.quality = q;
    const mapSize = q === 'high' ? 2048 : 1024;
    if (this.sunLight.shadow.mapSize.x !== mapSize) {
      this.sunLight.shadow.mapSize.set(mapSize, mapSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
      this.sunLight.shadow.needsUpdate = true;
    }
    this.dustMotes.count = q === 'high' ? this.motes.length : 50;
    this.valleyMist.visible = q === 'high';
    this.sunFlareSprite.visible = q === 'high';
  }

  public update(elapsed: number, reducedMotion: boolean) {
    const motionMul = reducedMotion ? 0.08 : 1.0;

    for (let i = 0; i < this.nearPuffs.length; i++) {
      const p = this.nearPuffs[i];
      const driftX = Math.sin(elapsed * 0.08 * p.speed * motionMul + p.phase) * 1.5;
      const bobY = Math.cos(elapsed * 0.28 * motionMul + p.phase) * 0.16;
      this.scratchObj.position.set(p.x + driftX, p.y + bobY, p.z);
      this.scratchObj.scale.set(p.sx, p.sy, p.sz);
      this.scratchObj.rotation.set(0, p.phase * 0.2, 0);
      this.scratchObj.updateMatrix();
      this.nearClouds.setMatrixAt(i, this.scratchObj.matrix);
    }
    this.nearClouds.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.farPuffs.length; i++) {
      const p = this.farPuffs[i];
      const driftX = Math.sin(elapsed * 0.05 * p.speed * motionMul + p.phase) * 2.4;
      const bobY = Math.cos(elapsed * 0.2 * motionMul + p.phase) * 0.22;
      this.scratchObj.position.set(p.x + driftX, p.y + bobY, p.z);
      this.scratchObj.scale.set(p.sx, p.sy, p.sz);
      this.scratchObj.rotation.set(0, p.phase * 0.2, 0);
      this.scratchObj.updateMatrix();
      this.farClouds.setMatrixAt(i, this.scratchObj.matrix);
    }
    this.farClouds.instanceMatrix.needsUpdate = true;

    // Slow drifting turquoise-white valley mist beneath the 7 islands
    if (this.valleyMist.visible) {
      for (let i = 0; i < this.mistPatches.length; i++) {
        const m = this.mistPatches[i];
        const driftX = Math.sin(elapsed * m.speed * motionMul + m.phase) * 2.8;
        const driftZ = Math.cos(elapsed * m.speed * 0.8 * motionMul + m.phase) * 2.2;
        this.scratchObj.position.set(m.x + driftX, m.y, m.z + driftZ);
        this.scratchObj.rotation.set(0, m.phase + elapsed * 0.025 * motionMul, 0);
        this.scratchObj.scale.set(m.scale, 1, m.scale);
        this.scratchObj.updateMatrix();
        this.valleyMist.setMatrixAt(i, this.scratchObj.matrix);
      }
      this.valleyMist.instanceMatrix.needsUpdate = true;
    }

    // Wind-drifting golden sunlight pollen motes sweeping across the islands
    const activeMotes = this.quality === 'high' ? this.motes.length : 50;
    for (let i = 0; i < activeMotes; i++) {
      const m = this.motes[i];
      const twinkle = 0.55 + 0.45 * Math.sin(elapsed * (1.8 + m.speed) * motionMul + m.phase);
      const yLift = ((elapsed * 0.26 * m.speed * motionMul + m.phase) % 8.2) - 1.8;
      const windX = Math.sin(elapsed * 0.52 * motionMul + m.phase) * 0.72;
      const windZ = Math.cos(elapsed * 0.42 * motionMul + m.phase) * 0.52;
      this.scratchObj.position.set(m.x + windX, yLift, m.z + windZ);
      this.scratchObj.rotation.set(
        elapsed * 0.65 * motionMul + m.phase,
        elapsed * 0.9 * motionMul,
        0
      );
      this.scratchObj.scale.setScalar(m.r * twinkle);
      this.scratchObj.updateMatrix();
      this.dustMotes.setMatrixAt(i, this.scratchObj.matrix);
    }
    this.dustMotes.instanceMatrix.needsUpdate = true;
  }

  public dispose() {
    this.skyMesh.geometry.dispose();
    (this.skyMesh.material as THREE.Material).dispose();
    this.sunFlareSprite.material.dispose();
    this.flareTexture.dispose();
    this.vistaMidMesh.geometry.dispose();
    (this.vistaMidMesh.material as THREE.Material).dispose();
    this.vistaFarMesh.geometry.dispose();
    (this.vistaFarMesh.material as THREE.Material).dispose();
    this.valleyMist.geometry.dispose();
    (this.valleyMist.material as THREE.Material).dispose();
    this.mistTexture.dispose();
    this.nearClouds.geometry.dispose();
    (this.nearClouds.material as THREE.Material).dispose();
    (this.farClouds.material as THREE.Material).dispose();
    this.dustMotes.geometry.dispose();
    (this.dustMotes.material as THREE.Material).dispose();
  }
}
