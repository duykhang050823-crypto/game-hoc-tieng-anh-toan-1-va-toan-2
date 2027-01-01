import * as THREE from 'three';

/**
 * Zero-Allocation Bounded 3D Particle & Beam VFX System
 * Strictly bounded <= 320 active particles via a single InstancedMesh draw call.
 * Respects prefers-reduced-motion cleanly.
 */

const MAX_PARTICLES = 300;

interface ParticleSlot {
  active: boolean;
  age: number;
  life: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  scale: number;
}

interface ShockRingSlot {
  mesh: THREE.Mesh;
  active: boolean;
  age: number;
  life: number;
  maxScale: number;
}

interface LaserBeamState {
  mesh: THREE.Mesh;
  active: boolean;
  age: number;
  life: number;
}

export class VfxSystem {
  public readonly group = new THREE.Group();
  private instanced: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private rings: ShockRingSlot[] = [];
  private beam: LaserBeamState;
  private reducedMotion = false;

  // Scratch transforms to guarantee zero per-frame allocations
  private readonly scratchObj = new THREE.Object3D();
  private readonly scratchColor = new THREE.Color();
  private readonly scratchDir = new THREE.Vector3();
  private readonly scratchUp = new THREE.Vector3(0, 1, 0);

  constructor() {
    const geo = new THREE.OctahedronGeometry(0.14, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.1,
      emissive: 0x333333,
      emissiveIntensity: 0.35,
    });

    this.instanced = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
    this.instanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.instanced.frustumCulled = false;

    this.scratchObj.scale.set(0, 0, 0);
    this.scratchObj.updateMatrix();

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        age: 0,
        life: 1,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        scale: 1,
      });
      this.instanced.setMatrixAt(i, this.scratchObj.matrix);
      this.instanced.setColorAt(i, this.scratchColor.setHex(0xffb830));
    }
    this.instanced.instanceMatrix.needsUpdate = true;
    if (this.instanced.instanceColor) this.instanced.instanceColor.needsUpdate = true;
    this.group.add(this.instanced);

    // Pre-allocate 3 expanding shockwave rings
    const ringGeo = new THREE.TorusGeometry(0.55, 0.06, 8, 28);
    for (let i = 0; i < 3; i++) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffb830,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, ringMat);
      mesh.visible = false;
      this.group.add(mesh);
      this.rings.push({ mesh, active: false, age: 0, life: 0.45, maxScale: 3.2 });
    }

    // Pre-allocate 1 Crystal Light Beam for Mode 2 word shatter
    const beamGeo = new THREE.CylinderGeometry(0.06, 0.14, 1, 10);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe47a,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.visible = false;
    this.group.add(beamMesh);
    this.beam = { mesh: beamMesh, active: false, age: 0, life: 0.28 };
  }

  public setReducedMotion(on: boolean) {
    this.reducedMotion = on;
  }

  public spawnBurst(
    origin: THREE.Vector3,
    colors: number[] = [0xffb830, 0x4cc38a, 0xf2643d, 0x4da8f2],
    count = 36,
    speed = 5.4
  ) {
    const actualCount = this.reducedMotion ? Math.min(8, count) : count;
    let spawned = 0;
    for (let i = 0; i < MAX_PARTICLES && spawned < actualCount; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      p.active = true;
      p.age = 0;
      p.life = 0.65 + ((spawned * 37) % 100) * 0.0055;
      p.pos.copy(origin);

      const theta = ((spawned * 137.5) * Math.PI) / 180;
      const phi = Math.acos(1 - 2 * ((spawned + 0.5) / actualCount));
      const sp = speed * (0.55 + ((spawned * 53) % 100) * 0.007);
      p.vel.set(
        Math.sin(phi) * Math.cos(theta) * sp,
        Math.abs(Math.cos(phi)) * sp * 0.9 + 2.2,
        Math.sin(phi) * Math.sin(theta) * sp
      );
      p.rot.set(spawned * 0.4, spawned * 0.8, 0);
      p.rotVel.set(3.2, 4.1, 2.5);
      p.scale = 0.8 + ((spawned * 19) % 10) * 0.09;

      this.scratchColor.setHex(colors[spawned % colors.length]);
      this.instanced.setColorAt(i, this.scratchColor);
      spawned++;
    }
    if (this.instanced.instanceColor) this.instanced.instanceColor.needsUpdate = true;

    // Trigger shock ring
    const ring = this.rings.find((r) => !r.active) ?? this.rings[0];
    ring.active = true;
    ring.age = 0;
    ring.life = this.reducedMotion ? 0.25 : 0.48;
    ring.maxScale = this.reducedMotion ? 1.8 : 3.2;
    ring.mesh.position.copy(origin);
    ring.mesh.rotation.set(Math.PI / 2, 0, 0);
    ring.mesh.scale.setScalar(0.3);
    (ring.mesh.material as THREE.MeshBasicMaterial).color.setHex(colors[0]);
    (ring.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85;
    ring.mesh.visible = true;
  }

  public spawnBeam(from: THREE.Vector3, to: THREE.Vector3, colorHex = 0xffe47a) {
    this.scratchDir.subVectors(to, from);
    const len = Math.max(0.1, this.scratchDir.length());
    this.beam.mesh.position.copy(from).add(to).multiplyScalar(0.5);
    this.beam.mesh.scale.set(1, len, 1);
    this.beam.mesh.quaternion.setFromUnitVectors(this.scratchUp, this.scratchDir.normalize());
    (this.beam.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
    (this.beam.mesh.material as THREE.MeshBasicMaterial).opacity = 0.92;
    this.beam.mesh.visible = true;
    this.beam.active = true;
    this.beam.age = 0;
    this.beam.life = 0.26;
  }

  public update(dt: number) {
    let dirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        this.scratchObj.scale.set(0, 0, 0);
        this.scratchObj.updateMatrix();
        this.instanced.setMatrixAt(i, this.scratchObj.matrix);
        dirty = true;
        continue;
      }

      const t = p.age / p.life;
      p.vel.y -= 9.8 * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.rot.x += p.rotVel.x * dt;
      p.rot.y += p.rotVel.y * dt;

      const s = p.scale * (1 - t * t);
      this.scratchObj.position.copy(p.pos);
      this.scratchObj.rotation.copy(p.rot);
      this.scratchObj.scale.setScalar(Math.max(0.001, s));
      this.scratchObj.updateMatrix();
      this.instanced.setMatrixAt(i, this.scratchObj.matrix);
      dirty = true;
    }

    if (dirty) {
      this.instanced.instanceMatrix.needsUpdate = true;
    }

    for (const r of this.rings) {
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= r.life) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const t = r.age / r.life;
      const eased = 1 - Math.pow(1 - t, 3);
      r.mesh.scale.setScalar(0.35 + eased * r.maxScale);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
    }

    if (this.beam.active) {
      this.beam.age += dt;
      if (this.beam.age >= this.beam.life) {
        this.beam.active = false;
        this.beam.mesh.visible = false;
      } else {
        const t = this.beam.age / this.beam.life;
        (this.beam.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.92;
        const width = 1.2 - t * 0.7;
        this.beam.mesh.scale.x = width;
        this.beam.mesh.scale.z = width;
      }
    }
  }

  public dispose() {
    this.instanced.geometry.dispose();
    (this.instanced.material as THREE.Material).dispose();
    this.rings.forEach((r) => {
      r.mesh.geometry.dispose();
      (r.mesh.material as THREE.Material).dispose();
    });
    this.beam.mesh.geometry.dispose();
    (this.beam.mesh.material as THREE.Material).dispose();
  }
}
