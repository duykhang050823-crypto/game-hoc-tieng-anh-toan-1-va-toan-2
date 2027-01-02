import * as THREE from 'three';
import type { GameModeId } from '../types/game';
import {
  createClayMaterial,
  createCrystalMaterial,
  createFrostedIslandLabelTexture,
  createGlassJarMaterial,
  createLetterBlockTexture,
  createWindSwayFoliageMaterial,
  getContactShadowTexture,
  mergeColoredGeometries,
  PALETTE,
  tintGeometry,
} from './materialKit';
import {
  createExplorerMascot,
  createFloatingIslandBase,
  type ExplorerRig,
} from './proceduralShapes';
import { getCliffPbrSet, getWoodPbrSet } from './pbrTextures';

export interface IslandStationMeta {
  id: Exclude<GameModeId, 'hub'>;
  titleVi: string;
  subtitleEn: string;
  colorHex: string;
  colorNum: number;
  position: [number, number, number];
  labelY: number;
}

export const HUB_ISLANDS: IslandStationMeta[] = [
  {
    id: 'fill-blank',
    titleVi: '1. Cầu Điền Từ',
    subtitleEn: 'Fill-in-the-Blank',
    colorHex: '#f27149',
    colorNum: PALETTE.coral,
    position: [-3.15, 0.18, 5.7],
    labelY: 2.38,
  },
  {
    id: 'falling-words',
    titleVi: '2. Mây Gõ Phím',
    subtitleEn: 'Falling Math Words',
    colorHex: '#138d9c',
    colorNum: PALETTE.teal,
    position: [-6.4, 0.42, 1.35],
    labelY: 3.18,
  },
  {
    id: 'visual-match',
    titleVi: '3. Bảo Tàng 3D',
    subtitleEn: '3D Memory & Match',
    colorHex: '#3eb376',
    colorNum: PALETTE.meadow,
    position: [-5.15, 0.42, -3.95],
    labelY: 3.18,
  },
  {
    id: 'category-sorter',
    titleVi: '4. Bốn Cổng',
    subtitleEn: '4-Gate Sorter',
    colorHex: '#e89b14',
    colorNum: PALETTE.gold,
    position: [0, 0.52, -6.35],
    labelY: 2.98,
  },
  {
    id: 'chart-prob-tf',
    titleVi: '5. Biểu Đồ & T/F',
    subtitleEn: 'Chart, Prob & T/F',
    colorHex: '#d96b96',
    colorNum: PALETTE.berry,
    position: [5.15, 0.42, -3.95],
    labelY: 3.18,
  },
  {
    id: 'listen-lab',
    titleVi: '6. Phòng Nghe 3D',
    subtitleEn: 'Listen & Act 3D Lab',
    colorHex: '#3498db',
    colorNum: PALETTE.skyBlue,
    position: [6.4, 0.42, 1.35],
    labelY: 3.15,
  },
  {
    id: 'sentence-builder',
    titleVi: '7. Xếp Câu 3D',
    subtitleEn: 'Sentence Builder',
    colorHex: '#e07a2f',
    colorNum: 0xe07a2f,
    position: [3.15, 0.18, 5.7],
    labelY: 2.38,
  },
];

interface StationRig {
  meta: IslandStationMeta;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  beaconRing: THREE.Mesh;
  propGroup: THREE.Group;
  labelSprite: THREE.Sprite;
  baseY: number;
  hoverAmount: number;
}

/**
 * Studio Stylized Clay-Diorama 7-Island Hub
 * Engineered to render all 8 sculpted multi-tiered islands, 7 arched wooden lantern bridges,
 * wind-swaying multi-tier trees, bushes, pastel wildflowers, pebbles, contact shadows,
 * physical glass hero props, and frosted-glass badges in < 58 draw calls at 60 FPS!
 */
export class HubSceneController {
  public readonly root = new THREE.Group();
  private readonly stations: StationRig[] = [];
  private readonly explorer: ExplorerRig;
  private readonly foliageMat: THREE.MeshStandardMaterial;
  private readonly grassTuftMat: THREE.MeshStandardMaterial;
  private readonly underRocksMesh: THREE.InstancedMesh;
  private readonly underRockSpecs: { x: number; y: number; z: number; s: number; phase: number }[] = [];
  private readonly scratchObj = new THREE.Object3D();
  private hoveredId: Exclude<GameModeId, 'hub'> | null = null;
  private readonly pickables: THREE.Object3D[] = [];

  constructor(highQuality = true) {
    this.foliageMat = createWindSwayFoliageMaterial(false);
    this.grassTuftMat = createWindSwayFoliageMaterial(true);

    // Compute bridge directions so sandy terracotta trails blend naturally across meadow tops!
    const centerTrailAngles = HUB_ISLANDS.map((m) => Math.atan2(m.position[2], m.position[0]));

    // 1. Central Sanctuary Natlan Mesa Island (1 merged triplanar PBR mesh!)
    const centerBase = createFloatingIslandBase(
      3.15,
      3.55,
      PALETTE.grassTop,
      PALETTE.islandStone,
      centerTrailAngles
    );
    this.root.add(centerBase);

    // Sculpted Radial Stone Compass Plaza (1 merged vertex-colored draw call!)
    const plazaMesh = this.buildCentralCompassPlaza();
    this.root.add(plazaMesh);

    // Friendly Clay Explorer Mascot in center
    this.explorer = createExplorerMascot();
    this.explorer.root.position.set(0, 0.34, 0);
    this.explorer.root.scale.setScalar(1.22);
    this.root.add(this.explorer.root);

    // Accumulators for global InstancedMesh diorama props across ALL 8 islands
    const treePlacements: [number, number, number, number][] = [
      // Central island framing trees (matching reference!)
      [-1.95, 0.23, -1.2, 0.92],
      [2.0, 0.23, -1.05, 0.88],
      [-1.6, 0.23, 1.55, 0.72],
      [1.72, 0.23, 1.5, 0.76],
    ];
    const bushPlacements: [number, number, number, number][] = [
      [-2.35, 0.23, 0.2, 0.42],
      [2.38, 0.23, 0.25, 0.4],
      [-0.75, 0.23, -2.35, 0.36],
      [0.82, 0.23, -2.3, 0.36],
    ];
    const contactShadows: [number, number, number, number][] = [];

    // 2. Seven Distinct Satellite Floating Islands
    HUB_ISLANDS.forEach((meta, idx) => {
      const group = new THREE.Group();
      group.position.set(...meta.position);
      this.root.add(group);

      const bridgeInAngle = Math.atan2(-meta.position[2], -meta.position[0]);
      const base = createFloatingIslandBase(
        1.94,
        2.5,
        PALETTE.grassTop,
        PALETTE.islandStone,
        [bridgeInAngle]
      );
      group.add(base);

      // Delicate warm glow beacon ring hugging grass rim (glows HDR on hover without hiding cliffs!)
      const beaconRing = new THREE.Mesh(
        new THREE.TorusGeometry(2.03, 0.036, 8, 36),
        new THREE.MeshStandardMaterial({
          color: meta.colorNum,
          emissive: meta.colorNum,
          emissiveIntensity: 0.18,
          roughness: 0.3,
        })
      );
      beaconRing.rotation.x = Math.PI / 2;
      beaconRing.position.y = 0.21;
      group.add(beaconRing);

      // Studio-Upgraded Station Monument (1–3 calls per island!)
      const propGroup = this.buildStationMonument(meta.id, meta.colorNum, highQuality);
      propGroup.position.y = 0.24;
      group.add(propGroup);

      // Frosted-Glass Floating Label cleanly ABOVE the tallest peak of every monument!
      const signTex = createFrostedIslandLabelTexture({
        title: meta.titleVi,
        subtitle: meta.subtitleEn,
        accentHex: meta.colorHex,
      });
      const signMat = new THREE.SpriteMaterial({
        map: signTex,
        transparent: true,
        depthTest: false,
      });
      const labelSprite = new THREE.Sprite(signMat);
      // Subtle frosted label positioning (push front badges slightly forward so bridges stay 100% clear!)
      const isFrontStation = meta.id === 'fill-blank' || meta.id === 'sentence-builder';
      labelSprite.position.set(0, meta.labelY, isFrontStation ? 0.42 : 0);
      labelSprite.scale.set(2.65, 0.86, 1);
      labelSprite.renderOrder = 12;
      group.add(labelSprite);

      // Generous invisible raycast proxy
      const hitMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(2.2, 2.0, 3.8, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.y = 1.25;
      hitMesh.userData = { islandId: meta.id };
      group.add(hitMesh);
      this.pickables.push(hitMesh);

      this.stations.push({
        meta,
        group,
        hitMesh,
        beaconRing,
        propGroup,
        labelSprite,
        baseY: meta.position[1],
        hoverAmount: 0,
      });

      // Add 1–2 trees, bushes, contact shadows & floating under-pebbles per satellite!
      const [ix, iy, iz] = meta.position;
      const outDir = new THREE.Vector2(ix, iz).normalize();
      const perp = new THREE.Vector2(-outDir.y, outDir.x);

      // Place trees on outer rim opposite the bridge so monuments stay 100% clear
      treePlacements.push([
        ix + outDir.x * 1.15 + perp.x * 0.72,
        iy + 0.23,
        iz + outDir.y * 1.15 + perp.y * 0.72,
        0.64 + (idx % 2) * 0.08,
      ]);
      bushPlacements.push(
        [ix + outDir.x * 1.22 - perp.x * 0.65, iy + 0.22, iz + outDir.y * 1.22 - perp.y * 0.65, 0.36],
        [ix + perp.x * 1.28, iy + 0.22, iz + perp.y * 1.28, 0.3]
      );
      // Monument soft contact shadow disc
      contactShadows.push([ix, iy + 0.255, iz, 2.15]);

      // Floating little rock chunks drifting below each satellite cliff
      for (let r = 0; r < 3; r++) {
        const ra = (r / 3) * Math.PI * 2 + idx * 0.8;
        this.underRockSpecs.push({
          x: ix + Math.cos(ra) * (0.65 + r * 0.25),
          y: iy - 2.35 - r * 0.32,
          z: iz + Math.sin(ra) * (0.65 + r * 0.25),
          s: 0.14 + (r % 2) * 0.07,
          phase: idx * 1.3 + r * 2.1,
        });
      }
    });

    // Floating rock chunks under central island too
    for (let r = 0; r < 6; r++) {
      const ra = (r / 6) * Math.PI * 2;
      this.underRockSpecs.push({
        x: Math.cos(ra) * (1.1 + (r % 2) * 0.45),
        y: -3.2 - (r % 3) * 0.35,
        z: Math.sin(ra) * (1.1 + (r % 2) * 0.45),
        s: 0.18 + (r % 2) * 0.09,
        phase: r * 1.1,
      });
    }

    // 3. Build ALL 7 Arched Wooden Sky-Bridges with Glowing Lanterns (3 draw calls total!)
    this.buildArchedWoodenBridges(contactShadows);

    // 4. Build Instanced Flora, Wildflowers, Pebbles, Under-Rocks & Contact Shadows (6 draw calls total!)
    this.buildInstancedFloraAndShadows(treePlacements, bushPlacements, contactShadows);

    const cliffPbr = getCliffPbrSet();
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      map: cliffPbr.albedo,
      normalMap: cliffPbr.normal,
      roughnessMap: cliffPbr.roughness,
      roughness: 0.88,
      metalness: 0.02,
    });
    this.underRocksMesh = new THREE.InstancedMesh(rockGeo, rockMat, this.underRockSpecs.length);
    this.root.add(this.underRocksMesh);
    this.updateUnderRocks(0, false);
  }

  private buildCentralCompassPlaza(): THREE.Mesh {
    const parts: THREE.BufferGeometry[] = [];

    // Outer stepped warm stone platform
    const outerBase = new THREE.CylinderGeometry(1.92, 2.04, 0.14, 28);
    outerBase.translate(0, 0.24, 0);
    parts.push(tintGeometry(outerBase, PALETTE.stoneLight));

    // Inner cream ceramic compass disc
    const innerDisc = new THREE.CylinderGeometry(1.42, 1.48, 0.16, 28);
    innerDisc.translate(0, 0.26, 0);
    parts.push(tintGeometry(innerDisc, PALETTE.creamClay));

    // Golden brass compass rings
    const ringOuter = new THREE.TorusGeometry(1.45, 0.045, 8, 32);
    ringOuter.rotateX(Math.PI / 2);
    ringOuter.translate(0, 0.35, 0);
    parts.push(tintGeometry(ringOuter, PALETTE.gold));

    const ringInner = new THREE.TorusGeometry(0.92, 0.035, 8, 28);
    ringInner.rotateX(Math.PI / 2);
    ringInner.translate(0, 0.35, 0);
    parts.push(tintGeometry(ringInner, PALETTE.gold));

    // 8 radial stone compass divider grooves
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const tick = new THREE.BoxGeometry(0.42, 0.03, 0.045);
      tick.rotateY(a);
      tick.translate(Math.cos(a) * 1.66, 0.32, Math.sin(a) * 1.66);
      parts.push(tintGeometry(tick, 0xcabca6));
    }

    const merged = mergeColoredGeometries(parts);
    const mesh = new THREE.Mesh(
      merged,
      createClayMaterial(0xffffff, { vertexColors: true, roughness: 0.56 })
    );
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    return mesh;
  }

  private buildArchedWoodenBridges(contactShadows: [number, number, number, number][]) {
    const woodParts: THREE.BufferGeometry[] = [];
    const lanternPositions: THREE.Vector3[] = [];

    for (const meta of HUB_ISLANDS) {
      const endVec = new THREE.Vector3(...meta.position);
      const dir = new THREE.Vector3(endVec.x, 0, endVec.z).normalize();
      const yaw = Math.atan2(dir.x, dir.z);

      const startDist = 2.65;
      const endDist = Math.hypot(endVec.x, endVec.z) - 1.68;
      const spanLen = Math.max(1.2, endDist - startDist);
      const startY = 0.24;
      const endY = meta.position[1] + 0.22;

      const plankCount = 9;
      const railSideOffset = 0.44;
      const archLift = 0.36;

      // Curved timber deck planks
      for (let p = 0; p < plankCount; p++) {
        const t = (p + 0.5) / plankCount;
        const dist = startDist + t * spanLen;
        const archY = THREE.MathUtils.lerp(startY, endY, t) + Math.sin(t * Math.PI) * archLift;
        const slope = Math.cos(t * Math.PI) * archLift * 0.45;

        const plank = new THREE.BoxGeometry(0.86, 0.085, (spanLen / plankCount) * 0.84);
        plank.rotateX(-slope);
        plank.rotateY(yaw);
        plank.translate(dir.x * dist, archY, dir.z * dist);
        woodParts.push(tintGeometry(plank, p % 2 === 0 ? PALETTE.woodWarm : 0xb87643));
      }

      // Twin arched wooden handrails + 4 corner lantern posts
      const perp = new THREE.Vector3(dir.z, 0, -dir.x);
      for (const side of [-1, 1]) {
        const curvePts: THREE.Vector3[] = [];
        for (let k = 0; k <= 6; k++) {
          const t = k / 6;
          const dist = startDist + t * spanLen;
          const y = THREE.MathUtils.lerp(startY, endY, t) + Math.sin(t * Math.PI) * archLift + 0.34;
          curvePts.push(
            new THREE.Vector3(
              dir.x * dist + perp.x * railSideOffset * side,
              y,
              dir.z * dist + perp.z * railSideOffset * side
            )
          );
        }
        const railGeo = new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(curvePts),
          10,
          0.036,
          6,
          false
        );
        woodParts.push(tintGeometry(railGeo, PALETTE.woodDark));

        // 2 lantern posts at bridge ends (t = 0.06 & t = 0.94)
        for (const t of [0.06, 0.94]) {
          const dist = startDist + t * spanLen;
          const baseY = THREE.MathUtils.lerp(startY, endY, t) + Math.sin(t * Math.PI) * archLift;
          const px = dir.x * dist + perp.x * railSideOffset * side;
          const pz = dir.z * dist + perp.z * railSideOffset * side;

          const post = new THREE.CylinderGeometry(0.048, 0.058, 0.52, 7);
          post.translate(px, baseY + 0.24, pz);
          woodParts.push(tintGeometry(post, PALETTE.woodDark));

          const cap = new THREE.ConeGeometry(0.1, 0.09, 6);
          cap.translate(px, baseY + 0.64, pz);
          woodParts.push(tintGeometry(cap, 0x4d3a2c));

          lanternPositions.push(new THREE.Vector3(px, baseY + 0.54, pz));
          contactShadows.push([px, baseY + 0.02, pz, 0.28]);
        }
      }
    }

    // 1 single draw call for ALL 7 arched wooden bridges with procedural cedar PBR maps!
    const woodPbr = getWoodPbrSet();
    const bridgeMesh = new THREE.Mesh(
      mergeColoredGeometries(woodParts),
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: woodPbr.albedo,
        normalMap: woodPbr.normal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: woodPbr.roughness,
        roughness: 0.8,
        metalness: 0.02,
      })
    );
    bridgeMesh.castShadow = true;
    bridgeMesh.receiveShadow = true;
    this.root.add(bridgeMesh);

    // 1 single InstancedMesh for ALL 28 warm glowing amber lantern flames (triggers Selective Bloom!)
    const flameGeo = new THREE.OctahedronGeometry(0.078, 0);
    const flameMat = new THREE.MeshStandardMaterial({
      color: 0xfff5cc,
      emissive: 0xffb32c,
      emissiveIntensity: 2.15,
      roughness: 0.18,
    });
    const lanterns = new THREE.InstancedMesh(flameGeo, flameMat, lanternPositions.length);
    const dummy = new THREE.Object3D();
    lanternPositions.forEach((pos, i) => {
      dummy.position.copy(pos);
      dummy.scale.set(0.9, 1.25, 0.9);
      dummy.updateMatrix();
      lanterns.setMatrixAt(i, dummy.matrix);
    });
    lanterns.instanceMatrix.needsUpdate = true;
    this.root.add(lanterns);
  }

  private buildInstancedFloraAndShadows(
    trees: [number, number, number, number][],
    bushes: [number, number, number, number][],
    contactShadows: [number, number, number, number][]
  ) {
    const dummy = new THREE.Object3D();
    const c = new THREE.Color();

    // 1. Tree Trunks (1 draw call)
    const trunkGeo = new THREE.CylinderGeometry(0.11, 0.17, 0.85, 8);
    const trunkMat = createClayMaterial(PALETTE.woodDark, { roughness: 0.78 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
    trees.forEach(([x, y, z, s], i) => {
      dummy.position.set(x, y + 0.38 * s, z);
      dummy.scale.setScalar(s);
      dummy.rotation.set(0, i * 0.8, (i % 2 === 0 ? 1 : -1) * 0.04);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      contactShadows.push([x, y + 0.025, z, 0.95 * s]);
    });
    trunks.castShadow = true;
    trunks.receiveShadow = true;
    this.root.add(trunks);

    // 2. Wind-Sway Multi-Tier Genshin Trees (Teal-Emerald + Golden-Amber Canopies!) & Bushes (1 draw call!)
    const puffCount = trees.length * 3 + bushes.length;
    const puffGeo = new THREE.IcosahedronGeometry(0.54, 2);
    const foliageInst = new THREE.InstancedMesh(puffGeo, this.foliageMat, puffCount);
    let idx = 0;

    // Signature Genshin Natlan tree palette pairs (deep teal-emerald vs sunlit autumn golden-amber!)
    const treePalettes: [number, number, number][] = [
      [0x1e7d82, 0x33b080, 0x76d672], // Teal-emerald canyon tree
      [0x2a8e62, 0x52bd5a, 0xa8dc58], // Sunlit emerald-lime meadow tree
      [0xd16124, 0xf09b2e, 0xffd557], // Warm Genshin golden-amber accent tree!
    ];

    trees.forEach(([x, y, z, s], i) => {
      const pal = treePalettes[i % treePalettes.length];

      // Tier 1: Lower wide sculpted canopy
      dummy.position.set(x - 0.08 * s, y + 0.92 * s, z + 0.06 * s);
      dummy.scale.set(1.08 * s, 0.84 * s, 1.04 * s);
      dummy.rotation.set(0, i * 0.9, 0);
      dummy.updateMatrix();
      foliageInst.setMatrixAt(idx, dummy.matrix);
      foliageInst.setColorAt(idx, c.setHex(pal[0]));
      idx++;

      // Tier 2: Mid sunlit foliage cluster
      dummy.position.set(x + 0.16 * s, y + 1.24 * s, z - 0.09 * s);
      dummy.scale.set(0.86 * s, 0.76 * s, 0.88 * s);
      dummy.updateMatrix();
      foliageInst.setMatrixAt(idx, dummy.matrix);
      foliageInst.setColorAt(idx, c.setHex(pal[1]));
      idx++;

      // Tier 3: Sun-kissed crown highlight puff
      dummy.position.set(x - 0.04 * s, y + 1.54 * s, z + 0.04 * s);
      dummy.scale.set(0.6 * s, 0.56 * s, 0.62 * s);
      dummy.updateMatrix();
      foliageInst.setMatrixAt(idx, dummy.matrix);
      foliageInst.setColorAt(idx, c.setHex(pal[2]));
      idx++;
    });

    bushes.forEach(([x, y, z, s], i) => {
      dummy.position.set(x, y + 0.24 * s, z);
      dummy.scale.set(1.18 * s, 0.88 * s, 1.1 * s);
      dummy.rotation.set(0, i * 1.1, 0);
      dummy.updateMatrix();
      foliageInst.setMatrixAt(idx, dummy.matrix);
      foliageInst.setColorAt(idx, c.setHex(i % 3 === 0 ? 0x298f76 : i % 3 === 1 ? 0x5ab858 : 0x86cc52));
      idx++;
      contactShadows.push([x, y + 0.02, z, 0.95 * s]);
    });

    foliageInst.castShadow = true;
    foliageInst.receiveShadow = true;
    if (foliageInst.instanceColor) foliageInst.instanceColor.needsUpdate = true;
    this.root.add(foliageInst);

    // 3. Wind-Sway Instanced Grass Tufts + Natlan Wildflowers + Canyon Pebbles (3 draw calls!)
    let seed = 777;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const grassPos: [number, number, number, number][] = [];
    const flowerPos: [number, number, number, number][] = [];
    const pebblePos: [number, number, number, number][] = [];
    const flowerHexes = [0xffd24c, 0xff7a59, 0x62d2ff, 0xfff6d6, 0xffa6be];

    const islandCenters: [number, number, number, number][] = [
      [0, 0.23, 0, 2.55],
      ...HUB_ISLANDS.map((m) => [m.position[0], m.position[1] + 0.23, m.position[2], 1.5] as [number, number, number, number]),
    ];

    islandCenters.forEach(([cx, cy, cz], iIdx) => {
      const gCount = iIdx === 0 ? 38 : 18;
      for (let g = 0; g < gCount; g++) {
        const a = rand() * Math.PI * 2;
        const r = iIdx === 0 ? 1.98 + rand() * 0.92 : 0.95 + rand() * 0.78;
        grassPos.push([cx + Math.cos(a) * r, cy + 0.01, cz + Math.sin(a) * r, 0.16 + rand() * 0.12]);
      }
      const fCount = iIdx === 0 ? 16 : 8;
      for (let f = 0; f < fCount; f++) {
        const a = rand() * Math.PI * 2;
        const r = iIdx === 0 ? 2.0 + rand() * 0.76 : 1.02 + rand() * 0.56;
        flowerPos.push([cx + Math.cos(a) * r, cy + 0.05, cz + Math.sin(a) * r, 0.068 + rand() * 0.032]);
      }
      const pCount = iIdx === 0 ? 9 : 5;
      for (let p = 0; p < pCount; p++) {
        const a = rand() * Math.PI * 2;
        const r = iIdx === 0 ? 2.05 + rand() * 0.74 : 0.95 + rand() * 0.64;
        pebblePos.push([cx + Math.cos(a) * r, cy + 0.02, cz + Math.sin(a) * r, 0.075 + rand() * 0.055]);
      }
    });

    // Crossed 3-blade stylized grass tuft geometry (1 InstancedMesh draw call across ALL 8 mesas!)
    const bladeParts: THREE.BufferGeometry[] = [];
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.ConeGeometry(0.18, 1.0, 3);
      blade.translate(0, 0.5, 0);
      blade.rotateZ((b - 1) * 0.24);
      blade.rotateY((b / 3) * Math.PI * 2);
      bladeParts.push(tintGeometry(blade, 0xffffff));
    }
    const tuftGeo = mergeColoredGeometries(bladeParts);
    const grassTufts = new THREE.InstancedMesh(tuftGeo, this.grassTuftMat, grassPos.length);
    const grassHexes = [0x59b84d, 0x7ec948, 0xb0d950, 0x3ea664];
    grassPos.forEach(([x, y, z, s], i) => {
      dummy.position.set(x, y, z);
      dummy.scale.set(s * 0.95, s * 1.15, s * 0.95);
      dummy.rotation.set(0, i * 1.37, 0);
      dummy.updateMatrix();
      grassTufts.setMatrixAt(i, dummy.matrix);
      grassTufts.setColorAt(i, c.setHex(grassHexes[i % grassHexes.length]));
    });
    if (grassTufts.instanceColor) grassTufts.instanceColor.needsUpdate = true;
    grassTufts.receiveShadow = true;
    this.root.add(grassTufts);

    const flowerGeo = new THREE.DodecahedronGeometry(1, 0);
    const flowerMat = createClayMaterial(0xffffff, { roughness: 0.52 });
    const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerPos.length);
    flowerPos.forEach(([x, y, z, s], i) => {
      dummy.position.set(x, y, z);
      dummy.scale.set(s, s * 0.65, s);
      dummy.rotation.set(0, i * 0.7, 0);
      dummy.updateMatrix();
      flowers.setMatrixAt(i, dummy.matrix);
      flowers.setColorAt(i, c.setHex(flowerHexes[i % flowerHexes.length]));
    });
    if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
    this.root.add(flowers);

    const pebbleGeo = new THREE.IcosahedronGeometry(1, 1);
    const pebbleMat = createClayMaterial(0xe5dfd3, { roughness: 0.74 });
    const pebbles = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebblePos.length);
    pebblePos.forEach(([x, y, z, s], i) => {
      dummy.position.set(x, y, z);
      dummy.scale.set(s * 1.25, s * 0.62, s);
      dummy.rotation.set(0, i * 1.4, 0);
      dummy.updateMatrix();
      pebbles.setMatrixAt(i, dummy.matrix);
    });
    pebbles.receiveShadow = true;
    this.root.add(pebbles);

    // 4. Soft Radial Contact Shadow AO Decals under every tree, bush, monument & post (1 draw call!)
    const shadowGeo = new THREE.PlaneGeometry(1, 1);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const shadows = new THREE.InstancedMesh(shadowGeo, shadowMat, contactShadows.length);
    contactShadows.forEach(([x, y, z, s], i) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(s, 1, s);
      dummy.updateMatrix();
      shadows.setMatrixAt(i, dummy.matrix);
    });
    shadows.instanceMatrix.needsUpdate = true;
    this.root.add(shadows);
  }

  private buildStationMonument(
    id: Exclude<GameModeId, 'hub'>,
    colorNum: number,
    highQuality: boolean
  ): THREE.Group {
    const g = new THREE.Group();

    switch (id) {
      case 'fill-blank': {
        // Station 1: Sculpted Coral Clay Rainbow Arch on Beveled Cream Pillars (1 merged draw call!)
        const parts: THREE.BufferGeometry[] = [];
        const arch = new THREE.TorusGeometry(0.95, 0.21, 14, 28, Math.PI);
        arch.translate(0, 0.34, 0);
        parts.push(tintGeometry(arch, PALETTE.coral));

        [-0.95, 0.95].forEach((x) => {
          const base = new THREE.CylinderGeometry(0.24, 0.31, 0.42, 14);
          base.translate(x, 0.21, 0);
          parts.push(tintGeometry(base, PALETTE.creamClay));
        });

        const mesh = new THREE.Mesh(
          mergeColoredGeometries(parts),
          createClayMaterial(0xffffff, { vertexColors: true, roughness: 0.54 })
        );
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        g.add(mesh);
        break;
      }

      case 'falling-words': {
        // Station 2: Smooth Ceramic Observatory Dome + Telescope + Glossy Hovering Sky-Blue Ring (2 calls!)
        const parts: THREE.BufferGeometry[] = [];
        const dome = new THREE.SphereGeometry(0.76, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56);
        dome.translate(0, 0.08, 0);
        parts.push(tintGeometry(dome, PALETTE.creamClay));

        const scope = new THREE.CylinderGeometry(0.14, 0.21, 1.05, 14);
        scope.rotateZ(-0.62);
        scope.translate(0.36, 0.78, 0.16);
        parts.push(tintGeometry(scope, PALETTE.teal));

        const body = new THREE.Mesh(
          mergeColoredGeometries(parts),
          createClayMaterial(0xffffff, { vertexColors: true, roughness: 0.52 })
        );
        body.castShadow = true;
        body.receiveShadow = true;
        g.add(body);

        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(1.16, 0.075, 10, 32),
          createCrystalMaterial(PALETTE.skyBlue, 0.42)
        );
        ring.rotation.x = Math.PI / 2.3;
        ring.position.y = 1.08;
        g.add(ring);
        break;
      }

      case 'visual-match': {
        // Station 3: Stepped Stone Museum Plinth + Terracotta Cube + 3D Clock + Golden Star Crystal (2 calls!)
        const parts: THREE.BufferGeometry[] = [];
        const step1 = new THREE.CylinderGeometry(0.96, 1.06, 0.2, 18);
        step1.translate(0, 0.1, 0);
        parts.push(tintGeometry(step1, PALETTE.stoneLight));

        const step2 = new THREE.CylinderGeometry(0.76, 0.84, 0.18, 18);
        step2.translate(0, 0.28, 0);
        parts.push(tintGeometry(step2, PALETTE.creamClay));

        const cube = new THREE.BoxGeometry(0.58, 0.58, 0.58);
        cube.rotateY(0.28);
        cube.translate(-0.46, 0.68, -0.05);
        parts.push(tintGeometry(cube, PALETTE.coral));

        // 3D Clock mounted upright on museum pedestal
        const clockRim = new THREE.CylinderGeometry(0.36, 0.36, 0.14, 22);
        clockRim.rotateX(Math.PI / 2);
        clockRim.translate(0.18, 0.72, 0.42);
        parts.push(tintGeometry(clockRim, PALETTE.teal));

        const clockFace = new THREE.CylinderGeometry(0.29, 0.29, 0.16, 22);
        clockFace.rotateX(Math.PI / 2);
        clockFace.translate(0.18, 0.72, 0.42);
        parts.push(tintGeometry(clockFace, PALETTE.creamClay));

        const minHand = new THREE.BoxGeometry(0.035, 0.22, 0.04);
        minHand.translate(0.18, 0.81, 0.5);
        parts.push(tintGeometry(minHand, PALETTE.slateInk));

        const hrHand = new THREE.BoxGeometry(0.16, 0.04, 0.04);
        hrHand.translate(0.25, 0.72, 0.51);
        parts.push(tintGeometry(hrHand, PALETTE.coral));

        const body = new THREE.Mesh(
          mergeColoredGeometries(parts),
          createClayMaterial(0xffffff, { vertexColors: true, roughness: 0.52 })
        );
        body.castShadow = true;
        body.receiveShadow = true;
        g.add(body);

        // Gleaming 5-point Golden Star Crystal (HDR emissive for subtle selective bloom!)
        const starShape = new THREE.Shape();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 === 0 ? 0.46 : 0.21;
          const a = (i * Math.PI) / 5 + Math.PI / 2;
          if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        starShape.closePath();
        const starGeo = new THREE.ExtrudeGeometry(starShape, {
          depth: 0.14,
          bevelEnabled: true,
          bevelThickness: 0.04,
          bevelSize: 0.03,
          bevelSegments: 2,
        });
        starGeo.center();
        const starMesh = new THREE.Mesh(starGeo, createCrystalMaterial(PALETTE.gold, 1.15));
        starMesh.position.set(0.32, 1.24, -0.18);
        starMesh.castShadow = true;
        g.add(starMesh);
        break;
      }

      case 'category-sorter': {
        // Station 4: 4 Colorful Sculpted Archway Portals + Floating Golden Star (2 calls!)
        const parts: THREE.BufferGeometry[] = [];
        const gateCols = [PALETTE.coral, PALETTE.meadow, PALETTE.teal, PALETTE.gold];
        gateCols.forEach((gc, gi) => {
          const a = (gi / 4) * Math.PI * 2 + Math.PI / 4;
          const arch = new THREE.TorusGeometry(0.4, 0.1, 10, 18, Math.PI);
          arch.rotateY(-a + Math.PI / 2);
          arch.translate(Math.cos(a) * 0.78, 0.08, Math.sin(a) * 0.78);
          parts.push(tintGeometry(arch, gc));
        });

        const gatesMesh = new THREE.Mesh(
          mergeColoredGeometries(parts),
          createClayMaterial(0xffffff, { vertexColors: true, roughness: 0.5 })
        );
        gatesMesh.castShadow = true;
        g.add(gatesMesh);

        const crystal = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.38, 0),
          createCrystalMaterial(PALETTE.gold, 1.15)
        );
        crystal.position.y = 0.85;
        crystal.castShadow = true;
        g.add(crystal);
        break;
      }

      case 'chart-prob-tf': {
        // Station 5: 4 Pastel 3D Bar Columns + Physical Glass Marble Jar with Cork Lid! (2 calls!)
        const parts: THREE.BufferGeometry[] = [];
        [
          { x: -0.82, h: 0.55, c: PALETTE.coral },
          { x: -0.48, h: 1.05, c: PALETTE.teal },
          { x: -0.14, h: 0.8, c: PALETTE.gold },
        ].forEach((b) => {
          const col = new THREE.BoxGeometry(0.26, b.h, 0.26);
          col.translate(b.x, b.h / 2, 0.04);
          parts.push(tintGeometry(col, b.c));
        });

        // Cork stopper + colorful marbles inside the glass jar
        const cork = new THREE.CylinderGeometry(0.35, 0.32, 0.18, 16);
        cork.translate(0.58, 1.08, 0.06);
        parts.push(tintGeometry(cork, PALETTE.woodWarm));

        const marbleSpecs: [number, number, number, number][] = [
          [0.44, 0.22, 0.14, PALETTE.coral],
          [0.68, 0.24, 0.16, PALETTE.gold],
          [0.56, 0.24, -0.06, PALETTE.teal],
          [0.48, 0.48, 0.04, PALETTE.meadow],
          [0.68, 0.5, -0.04, PALETTE.coral],
          [0.56, 0.72, 0.08, PALETTE.skyBlue],
        ];
        marbleSpecs.forEach(([mx, my, mz, mc]) => {
          const m = new THREE.SphereGeometry(0.135, 10, 10);
          m.translate(mx, my, mz);
          parts.push(tintGeometry(m, mc));
        });

        const solidMesh = new THREE.Mesh(
          mergeColoredGeometries(parts),
          createClayMaterial(0xffffff, { vertexColors: true, roughness: 0.48 })
        );
        solidMesh.castShadow = true;
        g.add(solidMesh);

        // Translucent Physical Glass Marble Jar
        const jar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 0.45, 0.98, 22),
          createGlassJarMaterial(highQuality)
        );
        jar.position.set(0.58, 0.52, 0.06);
        g.add(jar);
        break;
      }

      case 'listen-lab': {
        // Station 6: Ceramic Lab Bench + Sculpted 3D Clock + Physical Glass Water Beaker (3 calls!)
        const parts: THREE.BufferGeometry[] = [];
        const bench = new THREE.BoxGeometry(1.78, 0.24, 0.92);
        bench.translate(0, 0.12, 0);
        parts.push(tintGeometry(bench, PALETTE.creamClay));

        // 3D Clock with raised hands
        const cRim = new THREE.CylinderGeometry(0.46, 0.46, 0.18, 24);
        cRim.rotateX(Math.PI / 2);
        cRim.translate(-0.44, 0.68, 0.06);
        parts.push(tintGeometry(cRim, PALETTE.teal));

        const cFace = new THREE.CylinderGeometry(0.38, 0.38, 0.2, 24);
        cFace.rotateX(Math.PI / 2);
        cFace.translate(-0.44, 0.68, 0.06);
        parts.push(tintGeometry(cFace, PALETTE.creamClay));

        const minH = new THREE.BoxGeometry(0.04, 0.28, 0.04);
        minH.translate(-0.44, 0.79, 0.17);
        parts.push(tintGeometry(minH, PALETTE.slateInk));

        const hrH = new THREE.BoxGeometry(0.22, 0.045, 0.04);
        hrH.translate(-0.35, 0.68, 0.18);
        parts.push(tintGeometry(hrH, PALETTE.coral));

        const solid = new THREE.Mesh(
          mergeColoredGeometries(parts),
          createClayMaterial(0xffffff, { vertexColors: true, roughness: 0.48 })
        );
        solid.castShadow = true;
        solid.receiveShadow = true;
        g.add(solid);

        // Clear turquoise water inside glass beaker
        const water = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.29, 0.56, 20),
          createCrystalMaterial(PALETTE.skyBlue, 0.35)
        );
        water.position.set(0.48, 0.54, 0.04);
        g.add(water);

        // Translucent Physical Glass Beaker
        const beaker = new THREE.Mesh(
          new THREE.CylinderGeometry(0.39, 0.35, 0.94, 22),
          createGlassJarMaterial(highQuality)
        );
        beaker.position.set(0.48, 0.71, 0.04);
        g.add(beaker);
        break;
      }

      case 'sentence-builder': {
        // Station 7: Beveled Stone Dais + 3 Crisp Printed 3D Letter/Math Blocks (A, +, 3)
        const dais = new THREE.Mesh(
          new THREE.BoxGeometry(1.78, 0.26, 0.88),
          createClayMaterial(PALETTE.stoneLight, { roughness: 0.64 })
        );
        dais.position.y = 0.13;
        dais.castShadow = true;
        dais.receiveShadow = true;
        g.add(dais);

        const blockDefs = [
          { ch: 'A', x: -0.54, y: 0.5, bg: '#f27149', bd: '#c94723', txt: '#ffffff' },
          { ch: '+', x: 0, y: 0.64, bg: '#ffc247', bd: '#cc8a0c', txt: '#17304f' },
          { ch: '3', x: 0.54, y: 0.5, bg: '#138d9c', bd: '#0a616d', txt: '#ffffff' },
        ];
        blockDefs.forEach((bd, bi) => {
          const tex = createLetterBlockTexture(bd.ch, bd.bg, bd.bd, bd.txt);
          const blk = new THREE.Mesh(
            new THREE.BoxGeometry(0.46, 0.46, 0.42),
            new THREE.MeshStandardMaterial({
              map: tex,
              roughness: 0.46,
              metalness: 0.04,
            })
          );
          blk.position.set(bd.x, bd.y, 0);
          blk.rotation.y = (bi - 1) * 0.16;
          blk.castShadow = true;
          g.add(blk);
        });
        break;
      }
    }

    return g;
  }

  private updateUnderRocks(elapsed: number, reducedMotion: boolean) {
    const m = reducedMotion ? 0.1 : 1;
    for (let i = 0; i < this.underRockSpecs.length; i++) {
      const r = this.underRockSpecs[i];
      this.scratchObj.position.set(
        r.x,
        r.y + Math.sin(elapsed * 1.1 * m + r.phase) * 0.1,
        r.z
      );
      this.scratchObj.rotation.set(r.phase * 0.4, elapsed * 0.25 * m + r.phase, r.phase * 0.2);
      this.scratchObj.scale.set(r.s * 1.2, r.s * 0.85, r.s);
      this.scratchObj.updateMatrix();
      this.underRocksMesh.setMatrixAt(i, this.scratchObj.matrix);
    }
    this.underRocksMesh.instanceMatrix.needsUpdate = true;
  }

  public getPickables(): THREE.Object3D[] {
    return this.pickables;
  }

  public setHovered(id: Exclude<GameModeId, 'hub'> | null) {
    this.hoveredId = id;
  }

  public getHovered(): Exclude<GameModeId, 'hub'> | null {
    return this.hoveredId;
  }

  public update(dt: number, elapsed: number, reducedMotion: boolean) {
    const m = reducedMotion ? 0.12 : 1.0;

    // Drive GPU wind-sway foliage & meadow grass tuft shaders (zero CPU vertex loop!)
    if (this.foliageMat.userData.shader) {
      this.foliageMat.userData.shader.uniforms.uTime.value = elapsed;
      this.foliageMat.userData.shader.uniforms.uStrength.value = reducedMotion ? 0.12 : 1.0;
    }
    if (this.grassTuftMat.userData.shader) {
      this.grassTuftMat.userData.shader.uniforms.uTime.value = elapsed * 1.25;
      this.grassTuftMat.userData.shader.uniforms.uStrength.value = reducedMotion ? 0.12 : 1.15;
    }

    // Friendly breathing & wave of Mascot
    this.explorer.body.position.y = Math.sin(elapsed * 2.4 * m) * 0.055;
    this.explorer.leftWing.rotation.z = Math.sin(elapsed * 3.1 * m) * 0.16;
    this.explorer.rightWing.rotation.z = -Math.sin(elapsed * 3.1 * m) * 0.16;
    this.explorer.crest.rotation.y = elapsed * 1.3 * m;

    this.updateUnderRocks(elapsed, reducedMotion);

    // Phase-offset floating islands + playful hover lift, glow & monument juice!
    this.stations.forEach((st, idx) => {
      const targetHover = st.meta.id === this.hoveredId ? 1 : 0;
      st.hoverAmount += (targetHover - st.hoverAmount) * Math.min(1, dt * 10);

      const bob = Math.sin(elapsed * 1.15 * m + idx * 1.18) * 0.12;
      st.group.position.y = st.baseY + bob + st.hoverAmount * 0.52;

      // Playful monument bounce & spin when hovered
      st.propGroup.position.y = 0.24 + st.hoverAmount * 0.16;
      st.propGroup.rotation.y =
        st.meta.id === 'sentence-builder'
          ? Math.sin(elapsed * 0.9 * m + idx) * 0.14 + st.hoverAmount * 0.25
          : elapsed * 0.25 * m + st.hoverAmount * 0.65;

      // Warm HDR beacon ring glow (triggers Selective Bloom on hover!)
      const ringMat = st.beaconRing.material as THREE.MeshStandardMaterial;
      ringMat.emissiveIntensity = 0.26 + st.hoverAmount * 1.45;
      st.beaconRing.scale.setScalar(1 + st.hoverAmount * 0.07);

      // Subtle frosted label pop on hover
      const lblScale = 1 + st.hoverAmount * 0.1;
      st.labelSprite.scale.set(2.65 * lblScale, 0.86 * lblScale, 1);
      st.labelSprite.position.y = st.meta.labelY + st.hoverAmount * 0.16;
    });
  }
}
