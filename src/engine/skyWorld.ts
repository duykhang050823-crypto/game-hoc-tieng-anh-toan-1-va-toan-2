import * as THREE from 'three';

/**
 * Persistent Stylized Clay-Pastel Sky World:
 * - Sunlit Azure-to-Cream Sky Gradient Dome (NaN-safe GLSL shader)
 * - Soft Drifting Instanced Cloud Banks (single InstancedMesh = 1 draw call!)
 * - Warm Key + Cool Sky Hemisphere + Soft Rim Lighting Rig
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

export class SkyWorld {
  public readonly group = new THREE.Group();
  private readonly cloudInstanced: THREE.InstancedMesh;
  private readonly puffs: CloudPuff[] = [];
  private readonly scratchObj = new THREE.Object3D();
  private readonly skyMesh: THREE.Mesh;
  private readonly sunLight: THREE.DirectionalLight;

  constructor(scene: THREE.Scene) {
    // 1. Custom Gradient Sky Dome (Cerulean Zenith -> Mint-Sky Horizon -> Warm Cloud Mist)
    const skyGeo = new THREE.SphereGeometry(95, 28, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x3f9ae8) },
        uMidColor: { value: new THREE.Color(0x8fd2fc) },
        uBottomColor: { value: new THREE.Color(0xfff6e8) },
        uSunDir: { value: new THREE.Vector3(0.45, 0.58, -0.68).normalize() },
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
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uBottomColor;
        uniform vec3 uSunDir;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos + vec3(1e-5));
          float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uBottomColor, uMidColor, smoothstep(0.32, 0.58, h));
          col = mix(col, uTopColor, smoothstep(0.55, 0.92, h));
          float sunDot = max(dot(dir, uSunDir), 0.0);
          float sunGlow = pow(max(0.0001, sunDot), 14.0) * 0.35;
          float sunCore = smoothstep(0.992, 0.998, sunDot) * 0.65;
          col += vec3(1.0, 0.94, 0.78) * (sunGlow + sunCore);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.group.add(this.skyMesh);

    // Subtle aerial perspective fog
    scene.fog = new THREE.FogExp2(0xd9f1ff, 0.0095);

    // 2. Soft Clay Studio Lighting Rig
    const hemi = new THREE.HemisphereLight(0xd9f2ff, 0xf2dfc4, 1.15);
    this.group.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff5e4, 2.2);
    this.sunLight.position.set(11, 18, 12);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 48;
    const d = 16;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.normalBias = 0.025;
    this.sunLight.shadow.bias = -0.0002;
    this.group.add(this.sunLight);

    const rimLight = new THREE.DirectionalLight(0x9be2ff, 0.65);
    rimLight.position.set(-12, 7, -14);
    this.group.add(rimLight);

    // 3. Instanced Fluffy Clay Cloud Banks (18 clusters × 5 puffs = 90 instances, 1 draw call!)
    const cloudGeo = new THREE.IcosahedronGeometry(1, 2);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.0,
      emissive: 0xe6f4ff,
      emissiveIntensity: 0.14,
    });

    let seed = 4242;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const clusterCount = 18;
    for (let c = 0; c < clusterCount; c++) {
      const angle = (c / clusterCount) * Math.PI * 2 + rand() * 0.25;
      const dist = 19 + rand() * 24;
      const cx = Math.cos(angle) * dist;
      const cz = Math.sin(angle) * dist;
      const cy = -7 + rand() * 14;
      const spd = 0.15 + rand() * 0.22;

      for (let p = 0; p < 5; p++) {
        const ox = (p - 2) * (1.1 + rand() * 0.55);
        const oy = (p === 2 ? 0.55 : rand() * 0.4) - 0.15;
        const oz = (rand() - 0.5) * 1.1;
        const r = p === 2 ? 1.55 + rand() * 0.5 : 0.95 + rand() * 0.55;
        this.puffs.push({
          x: cx + ox,
          y: cy + oy,
          z: cz + oz,
          sx: r * 1.28,
          sy: r * 0.72,
          sz: r * 1.0,
          speed: spd,
          phase: rand() * Math.PI * 2,
        });
      }
    }

    this.cloudInstanced = new THREE.InstancedMesh(cloudGeo, cloudMat, this.puffs.length);
    this.cloudInstanced.frustumCulled = false;
    this.update(0, false);
    this.group.add(this.cloudInstanced);

    scene.add(this.group);
  }

  public update(elapsed: number, reducedMotion: boolean) {
    const motionMul = reducedMotion ? 0.08 : 1.0;
    for (let i = 0; i < this.puffs.length; i++) {
      const p = this.puffs[i];
      const driftX = Math.sin(elapsed * 0.06 * p.speed * motionMul + p.phase) * 1.8;
      const bobY = Math.cos(elapsed * 0.35 * motionMul + p.phase) * 0.22;
      this.scratchObj.position.set(p.x + driftX, p.y + bobY, p.z);
      this.scratchObj.scale.set(p.sx, p.sy, p.sz);
      this.scratchObj.rotation.set(0, p.phase * 0.2, 0);
      this.scratchObj.updateMatrix();
      this.cloudInstanced.setMatrixAt(i, this.scratchObj.matrix);
    }
    this.cloudInstanced.instanceMatrix.needsUpdate = true;
  }

  public dispose() {
    this.skyMesh.geometry.dispose();
    (this.skyMesh.material as THREE.Material).dispose();
    this.cloudInstanced.geometry.dispose();
    (this.cloudInstanced.material as THREE.Material).dispose();
  }
}
