import * as THREE from 'three';
import type { GameModeId } from '../types/game';
import { createBadgeTexture, createClayMaterial, createCrystalMaterial, createGlassJarMaterial, PALETTE } from './materialKit';
import { createExplorerMascot, createFloatingIslandBase, createMathVisualMesh, type ExplorerRig } from './proceduralShapes';

export interface IslandStationMeta {
  id: Exclude<GameModeId, 'hub'>;
  titleVi: string;
  subtitleEn: string;
  colorHex: string;
  colorNum: number;
  position: [number, number, number];
}

export const HUB_ISLANDS: IslandStationMeta[] = [
  {
    id: 'fill-blank',
    titleVi: '1. Cầu Điền Từ',
    subtitleEn: 'Fill-in-the-Blank',
    colorHex: '#f2643d',
    colorNum: PALETTE.coral,
    position: [-2.95, 0.22, 5.55],
  },
  {
    id: 'falling-words',
    titleVi: '2. Mây Gõ Phím',
    subtitleEn: 'Falling Math Words',
    colorHex: '#0d8291',
    colorNum: PALETTE.teal,
    position: [-6.15, 0.55, 1.35],
  },
  {
    id: 'visual-match',
    titleVi: '3. Bảo Tàng 3D',
    subtitleEn: '3D Memory & Match',
    colorHex: '#2ca86e',
    colorNum: PALETTE.meadow,
    position: [-5.1, 0.48, -3.75],
  },
  {
    id: 'category-sorter',
    titleVi: '4. Bốn Cổng',
    subtitleEn: '4-Gate Sorter',
    colorHex: '#e89b14',
    colorNum: PALETTE.gold,
    position: [0, 0.62, -6.25],
  },
  {
    id: 'chart-prob-tf',
    titleVi: '5. Biểu Đồ & T/F',
    subtitleEn: 'Chart, Prob & T/F',
    colorHex: '#d96b96',
    colorNum: PALETTE.berry,
    position: [5.1, 0.48, -3.75],
  },
  {
    id: 'listen-lab',
    titleVi: '6. Phòng Nghe 3D',
    subtitleEn: 'Listen & Act 3D Lab',
    colorHex: '#2d9cdb',
    colorNum: PALETTE.skyBlue,
    position: [6.15, 0.55, 1.35],
  },
  {
    id: 'sentence-builder',
    titleVi: '7. Xếp Câu 3D',
    subtitleEn: 'Sentence Builder',
    colorHex: '#e07a2f',
    colorNum: 0xe07a2f,
    position: [2.95, 0.22, 5.55],
  },
];

interface StationRig {
  meta: IslandStationMeta;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  beaconRing: THREE.Mesh;
  propGroup: THREE.Group;
  baseY: number;
  hoverAmount: number;
}

export class HubSceneController {
  public readonly root = new THREE.Group();
  private readonly stations: StationRig[] = [];
  private readonly explorer: ExplorerRig;
  private readonly floatingRelics: { mesh: THREE.Object3D; baseY: number; speed: number; phase: number }[] = [];
  private hoveredId: Exclude<GameModeId, 'hub'> | null = null;
  private readonly pickables: THREE.Object3D[] = [];

  constructor() {
    // 1. Central Sanctuary Island
    const centerBase = createFloatingIslandBase(3.1, 3.6, PALETTE.grassTop, PALETTE.islandStone);
    this.root.add(centerBase);

    // Decorative ceramic compass plaza disc at center
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.85, 0.12, 28),
      createClayMaterial(PALETTE.creamClay, { roughness: 0.52 })
    );
    plaza.position.y = 0.24;
    plaza.receiveShadow = true;
    this.root.add(plaza);

    const compassRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.42, 0.06, 10, 32),
      createClayMaterial(PALETTE.gold, { roughness: 0.4 })
    );
    compassRing.rotation.x = Math.PI / 2;
    compassRing.position.y = 0.31;
    this.root.add(compassRing);

    // Math Explorer Mascot standing happily in center
    this.explorer = createExplorerMascot();
    this.explorer.root.position.set(0, 0.3, 0);
    this.explorer.root.scale.setScalar(1.18);
    this.root.add(this.explorer.root);

    // 2. Instanced Stylized Clay Trees on Central & Satellite Islands (low draw calls!)
    const treePositions: [number, number, number, number][] = [
      [-1.95, 0.22, -1.2, 0.9],
      [2.05, 0.22, -1.0, 0.84],
      [-1.65, 0.22, 1.5, 0.7],
      [1.75, 0.22, 1.45, 0.75],
      // Trees around 7 satellites
      [-7.4, 0.72, 0.2, 0.62],
      [7.4, 0.72, 0.2, 0.62],
      [-6.2, 0.62, -4.8, 0.64],
      [6.2, 0.62, -4.8, 0.64],
      [0, 0.78, -7.6, 0.68],
      [-4.2, 0.4, 6.4, 0.62],
      [4.2, 0.4, 6.4, 0.62],
    ];
    this.buildInstancedTrees(treePositions);

    // 3. Seven Distinct Themed Satellite Islands + Stepping-Stone Sky Bridges
    const steppingPositions: THREE.Vector3[] = [];

    HUB_ISLANDS.forEach((meta, idx) => {
      const group = new THREE.Group();
      group.position.set(...meta.position);
      this.root.add(group);

      const base = createFloatingIslandBase(1.85, 2.25, 0x62cf93, PALETTE.islandStone);
      group.add(base);

      // Glowing beacon selection ring
      const beaconRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.96, 0.075, 10, 36),
        new THREE.MeshStandardMaterial({
          color: meta.colorNum,
          emissive: meta.colorNum,
          emissiveIntensity: 0.35,
          roughness: 0.3,
        })
      );
      beaconRing.rotation.x = Math.PI / 2;
      beaconRing.position.y = 0.22;
      group.add(beaconRing);

      // Authored unique architectural monument per island!
      const propGroup = this.buildStationMonument(meta.id, meta.colorNum);
      propGroup.position.y = 0.22;
      group.add(propGroup);

      // Crisp floating billboard sign positioned cleanly with zero overlap across all 7 stations
      const signTex = createBadgeTexture({
        title: meta.titleVi,
        subtitle: meta.subtitleEn,
        borderColor: meta.colorHex,
        accentDotColor: meta.colorHex,
        width: 480,
        height: 170,
      });
      const signMat = new THREE.SpriteMaterial({ map: signTex, transparent: true, depthTest: false });
      const sign = new THREE.Sprite(signMat);
      const isFrontPair = meta.id === 'fill-blank' || meta.id === 'sentence-builder';
      sign.position.set(0, isFrontPair ? 2.25 : 2.48, isFrontPair ? 0.35 : 0);
      sign.scale.set(2.58, 0.91, 1);
      sign.renderOrder = 10;
      group.add(sign);

      // Invisible generous raycast hit proxy cylinder
      const hitMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(2.15, 1.95, 3.6, 12),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.y = 1.1;
      hitMesh.userData = { islandId: meta.id };
      group.add(hitMesh);
      this.pickables.push(hitMesh);

      this.stations.push({
        meta,
        group,
        hitMesh,
        beaconRing,
        propGroup,
        baseY: meta.position[1],
        hoverAmount: 0,
      });

      // Collect stepping-stone points from central island to satellite
      const start = new THREE.Vector3(0, 0.2, 0);
      const end = new THREE.Vector3(...meta.position);
      for (let s = 1; s <= 4; s++) {
        const t = 0.34 + (s / 5) * 0.42;
        const pt = new THREE.Vector3().lerpVectors(start, end, t);
        pt.y += Math.sin(t * Math.PI) * 0.32 - 0.1;
        steppingPositions.push(pt);
      }

      // Orbiting mini geometric relic near each bridge
      const relic = createMathVisualMesh(
        (['star', 'cube', 'triangle', 'quadrilateral', 'sphere', 'clock', 'beaker'] as const)[idx],
        meta.colorNum
      );
      relic.scale.setScalar(0.32);
      const mid = new THREE.Vector3().lerpVectors(start, end, 0.56);
      relic.position.set(mid.x, mid.y + 1.4, mid.z);
      this.root.add(relic);
      this.floatingRelics.push({
        mesh: relic,
        baseY: mid.y + 1.4,
        speed: 1.15 + idx * 0.14,
        phase: idx * 1.1,
      });
    });

    // Instanced stepping stones (1 draw call for all 20 sky stones!)
    const stoneGeo = new THREE.CylinderGeometry(0.36, 0.3, 0.16, 10);
    const stoneMat = createClayMaterial(PALETTE.creamClay, { roughness: 0.6 });
    const stones = new THREE.InstancedMesh(stoneGeo, stoneMat, steppingPositions.length);
    const dummy = new THREE.Object3D();
    steppingPositions.forEach((pt, i) => {
      dummy.position.copy(pt);
      dummy.rotation.set(0, i * 0.6, 0);
      dummy.scale.setScalar(0.85 + (i % 2) * 0.18);
      dummy.updateMatrix();
      stones.setMatrixAt(i, dummy.matrix);
    });
    stones.receiveShadow = true;
    stones.castShadow = true;
    this.root.add(stones);
  }

  private buildInstancedTrees(trees: [number, number, number, number][]) {
    const trunkGeo = new THREE.CylinderGeometry(0.11, 0.17, 0.85, 8);
    const trunkMat = createClayMaterial(PALETTE.woodDark, { roughness: 0.78 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);

    const crownGeo = new THREE.DodecahedronGeometry(0.55, 1);
    const crownMat = createClayMaterial(0x36b575, { roughness: 0.66 });
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, trees.length * 2);

    const dummy = new THREE.Object3D();
    const cColor = new THREE.Color();

    trees.forEach(([x, y, z, s], i) => {
      dummy.position.set(x, y + 0.42 * s, z);
      dummy.scale.setScalar(s);
      dummy.rotation.set(0, i * 0.7, 0);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      // Lower foliage puff
      dummy.position.set(x, y + 0.96 * s, z);
      dummy.scale.set(1.05 * s, 0.9 * s, 1.05 * s);
      dummy.updateMatrix();
      crowns.setMatrixAt(i * 2, dummy.matrix);
      crowns.setColorAt(i * 2, cColor.setHex(i % 2 === 0 ? 0x38b978 : 0x58cf85));

      // Upper crown puff
      dummy.position.set(x + 0.14 * s, y + 1.38 * s, z - 0.1 * s);
      dummy.scale.set(0.72 * s, 0.68 * s, 0.72 * s);
      dummy.updateMatrix();
      crowns.setMatrixAt(i * 2 + 1, dummy.matrix);
      crowns.setColorAt(i * 2 + 1, cColor.setHex(i % 2 === 0 ? 0x6cd88d : 0x45c27f));
    });

    trunks.castShadow = true;
    crowns.castShadow = true;
    crowns.receiveShadow = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    this.root.add(trunks, crowns);
  }

  private buildStationMonument(id: Exclude<GameModeId, 'hub'>, colorNum: number): THREE.Group {
    const g = new THREE.Group();
    const accentMat = createClayMaterial(colorNum, { roughness: 0.46 });
    const crystalMat = createCrystalMaterial(colorNum, 0.35);
    const creamMat = createClayMaterial(PALETTE.creamClay, { roughness: 0.55 });

    switch (id) {
      case 'fill-blank': {
        // Crystal Arch Bridge Monument
        const arch = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.18, 10, 22, Math.PI), accentMat);
        arch.position.y = 0.25;
        arch.castShadow = true;
        g.add(arch);
        [-0.92, 0.92].forEach((x) => {
          const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.55, 10), creamMat);
          pillar.position.set(x, 0.27, 0);
          pillar.castShadow = true;
          g.add(pillar);
        });
        const keystone = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), createCrystalMaterial(PALETTE.gold, 0.45));
        keystone.position.set(0, 1.38, 0);
        g.add(keystone);
        break;
      }
      case 'falling-words': {
        // Cloud Observatory Spire & Ring
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.75, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), creamMat);
        dome.position.y = 0.22;
        dome.castShadow = true;
        g.add(dome);
        const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.05, 12), accentMat);
        scope.position.set(0.38, 0.92, 0.2);
        scope.rotation.z = -0.62;
        scope.castShadow = true;
        g.add(scope);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.06, 8, 28), crystalMat);
        ring.rotation.x = Math.PI / 2.4;
        ring.position.y = 1.15;
        g.add(ring);
        break;
      }
      case 'visual-match': {
        // Mini Geometry Museum Pedestals
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.98, 0.34, 14), creamMat);
        ped.position.y = 0.17;
        g.add(ped);
        const cube = createMathVisualMesh('cube', PALETTE.coral);
        cube.scale.setScalar(0.55);
        cube.position.set(-0.5, 0.85, 0.2);
        const star = createMathVisualMesh('star', PALETTE.gold);
        star.scale.setScalar(0.58);
        star.position.set(0.45, 1.15, -0.1);
        const clock = createMathVisualMesh('clock', PALETTE.teal);
        clock.scale.setScalar(0.48);
        clock.position.set(0.12, 0.72, 0.55);
        g.add(cube, star, clock);
        break;
      }
      case 'category-sorter': {
        // Four Mini Color-Coded Portals
        const gateColors = [PALETTE.teal, PALETTE.coral, PALETTE.meadow, PALETTE.gold];
        gateColors.forEach((c, i) => {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
          const gate = new THREE.Mesh(
            new THREE.TorusGeometry(0.36, 0.09, 8, 16, Math.PI),
            createClayMaterial(c, { roughness: 0.45 })
          );
          gate.position.set(Math.cos(a) * 0.88, 0.24, Math.sin(a) * 0.88);
          gate.rotation.y = -a + Math.PI / 2;
          gate.castShadow = true;
          g.add(gate);
        });
        const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 0), crystalMat);
        orb.position.y = 0.88;
        g.add(orb);
        break;
      }
      case 'chart-prob-tf': {
        // Mini 3D Bar Chart + Translucent Marble Jar
        [
          { x: -0.78, h: 0.55, c: PALETTE.coral },
          { x: -0.42, h: 1.05, c: PALETTE.teal },
          { x: -0.06, h: 0.78, c: PALETTE.gold },
        ].forEach((b) => {
          const col = new THREE.Mesh(new THREE.BoxGeometry(0.28, b.h, 0.28), createClayMaterial(b.c));
          col.position.set(b.x, b.h / 2, 0);
          col.castShadow = true;
          g.add(col);
        });
        const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.92, 18), createGlassJarMaterial());
        jar.position.set(0.65, 0.48, 0.1);
        g.add(jar);
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.14, 14), createClayMaterial(PALETTE.woodWarm));
        lid.position.set(0.65, 0.98, 0.1);
        g.add(lid);
        [
          [0.54, 0.26, 0.12, PALETTE.coral],
          [0.74, 0.32, 0.04, PALETTE.gold],
          [0.64, 0.56, 0.15, PALETTE.teal],
        ].forEach(([mx, my, mz, mc]) => {
          const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), createClayMaterial(mc));
          m.position.set(mx, my, mz);
          g.add(m);
        });
        break;
      }
      case 'listen-lab': {
        // Station 6 Monument: Mini 3D Clock + Translucent Measuring Beaker with blue water!
        const bench = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.22, 0.85), creamMat);
        bench.position.y = 0.12;
        bench.castShadow = true;
        g.add(bench);
        const miniClock = createMathVisualMesh('clock', PALETTE.teal);
        miniClock.scale.setScalar(0.62);
        miniClock.position.set(-0.46, 0.72, 0.05);
        const miniBeaker = createMathVisualMesh('beaker', PALETTE.skyBlue);
        miniBeaker.scale.setScalar(0.68);
        miniBeaker.position.set(0.46, 0.68, 0.05);
        g.add(miniClock, miniBeaker);
        break;
      }
      case 'sentence-builder': {
        // Station 7 Monument: Stone Pedestal + Glowing Raised Word Blocks!
        const dais = new THREE.Mesh(
          new THREE.BoxGeometry(1.75, 0.26, 0.82),
          createClayMaterial(PALETTE.islandStone)
        );
        dais.position.y = 0.14;
        dais.castShadow = true;
        g.add(dais);
        const blockCols = [PALETTE.coral, PALETTE.gold, PALETTE.teal];
        blockCols.forEach((bc, bi) => {
          const blk = new THREE.Mesh(
            new THREE.BoxGeometry(0.44, 0.44, 0.36),
            createCrystalMaterial(bc, 0.38)
          );
          blk.position.set((bi - 1) * 0.54, 0.58 + (bi === 1 ? 0.18 : 0), 0);
          blk.rotation.y = (bi - 1) * 0.15;
          blk.castShadow = true;
          g.add(blk);
        });
        break;
      }
    }

    return g;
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
    const m = reducedMotion ? 0.15 : 1.0;

    // Gentle friendly breathing & wave of Mascot
    this.explorer.body.position.y = Math.sin(elapsed * 2.4 * m) * 0.06;
    this.explorer.leftWing.rotation.z = Math.sin(elapsed * 3.1 * m) * 0.18;
    this.explorer.rightWing.rotation.z = -Math.sin(elapsed * 3.1 * m) * 0.18;
    this.explorer.crest.rotation.y = elapsed * 1.4 * m;

    // Floating relics gentle spin
    for (const r of this.floatingRelics) {
      r.mesh.position.y = r.baseY + Math.sin(elapsed * r.speed * m + r.phase) * 0.18;
      r.mesh.rotation.y = elapsed * 0.85 * m + r.phase;
    }

    // Satellite islands gentle float + smooth hover elevation
    this.stations.forEach((st, idx) => {
      const targetHover = st.meta.id === this.hoveredId ? 1 : 0;
      st.hoverAmount += (targetHover - st.hoverAmount) * Math.min(1, dt * 10);

      const bob = Math.sin(elapsed * 1.15 * m + idx * 1.25) * 0.14;
      st.group.position.y = st.baseY + bob + st.hoverAmount * 0.55;
      st.propGroup.rotation.y = elapsed * 0.35 * m + st.hoverAmount * 0.45;

      const ringMat = st.beaconRing.material as THREE.MeshStandardMaterial;
      ringMat.emissiveIntensity = 0.3 + st.hoverAmount * 0.9;
      st.beaconRing.scale.setScalar(1 + st.hoverAmount * 0.08);
    });
  }
}
