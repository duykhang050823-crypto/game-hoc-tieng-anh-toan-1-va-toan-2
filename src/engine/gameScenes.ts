import * as THREE from 'three';
import type { Mode5Question, VisualCueType } from '../types/game';
import {
  createBadgeTexture,
  createClayMaterial,
  createCrystalMaterial,
  createGlassJarMaterial,
  createMathVisualCardTexture,
  disposeObjectTree,
  PALETTE,
} from './materialKit';
import {
  createExplorerMascot,
  createFloatingIslandBase,
  createMathVisualMesh,
  type ExplorerRig,
} from './proceduralShapes';
import type { VfxSystem } from './vfxSystem';

// ============================================================================
// MODE 1: FILL-IN-THE-BLANK — 3D CRYSTAL SKY-BRIDGE SCENE
// ============================================================================
export class FillBlankSceneController {
  public readonly root = new THREE.Group();
  private readonly explorer: ExplorerRig;
  private readonly planks: THREE.Group[] = [];
  private readonly plankCount: number;
  private builtCount = 0;
  private hopAnim = { active: false, t: 0, from: new THREE.Vector3(), to: new THREE.Vector3() };
  private shakeTimer = 0;
  private readonly vfx: VfxSystem;

  constructor(vfx: VfxSystem, totalSteps = 8) {
    this.vfx = vfx;
    this.plankCount = Math.max(4, Math.min(12, totalSteps));

    // Left Start Island
    const startX = -7.2;
    const endX = 7.2;
    const startIsland = createFloatingIslandBase(2.6, 2.9, PALETTE.grassTop, PALETTE.islandStone);
    startIsland.position.set(startX, -0.4, 0);
    this.root.add(startIsland);

    // Right Victory Lighthouse Island
    const endIsland = createFloatingIslandBase(2.8, 3.2, 0x5fd194, PALETTE.islandStone);
    endIsland.position.set(endX, -0.4, 0);
    this.root.add(endIsland);

    // Lighthouse Trophy on destination island
    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.78, 2.6, 14),
      createClayMaterial(PALETTE.creamClay)
    );
    tower.position.set(endX + 0.4, 1.0, -0.3);
    tower.castShadow = true;
    this.root.add(tower);

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(0.76, 0.9, 14),
      createClayMaterial(PALETTE.coral)
    );
    roof.position.set(endX + 0.4, 2.68, -0.3);
    this.root.add(roof);

    const beacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      createCrystalMaterial(PALETTE.gold, 0.65)
    );
    beacon.position.set(endX + 0.4, 3.45, -0.3);
    beacon.name = 'victoryBeacon';
    this.root.add(beacon);

    // Create bridge slots & hidden unbuilt planks
    const spanStart = startX + 2.35;
    const spanEnd = endX - 2.35;
    const step = (spanEnd - spanStart) / this.plankCount;

    for (let i = 0; i < this.plankCount; i++) {
      const px = spanStart + (i + 0.5) * step;

      // Subtle translucent guide ghost slot
      const ghost = new THREE.Mesh(
        new THREE.BoxGeometry(step * 0.86, 0.14, 1.9),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.22,
          roughness: 0.8,
        })
      );
      ghost.position.set(px, -0.18, 0);
      this.root.add(ghost);

      // Actual sculpted wood + crystal bridge slab (scales up & illuminates when built!)
      const plankGroup = new THREE.Group();
      plankGroup.position.set(px, -0.16, 0);
      plankGroup.scale.set(0.01, 0.01, 0.01);
      plankGroup.visible = false;

      const wood = new THREE.Mesh(
        new THREE.BoxGeometry(step * 0.88, 0.24, 2.05),
        createClayMaterial(i % 2 === 0 ? PALETTE.woodWarm : 0xe3ad78, { roughness: 0.55 })
      );
      wood.castShadow = true;
      wood.receiveShadow = true;
      plankGroup.add(wood);

      // Glowing crystal rail posts on front & back
      [-0.95, 0.95].forEach((rz) => {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.07, 0.09, 0.52, 8),
          createCrystalMaterial(i % 2 === 0 ? PALETTE.gold : PALETTE.skyBlue, 0.45)
        );
        post.position.set(0, 0.34, rz);
        plankGroup.add(post);
      });

      this.root.add(plankGroup);
      this.planks.push(plankGroup);
    }

    // Explorer Mascot starts on left island
    this.explorer = createExplorerMascot();
    this.explorer.root.position.set(startX + 0.8, -0.05, 0);
    this.explorer.root.rotation.y = Math.PI / 2;
    this.root.add(this.explorer.root);
  }

  public advanceBridge(newBuiltCount: number) {
    const clamped = Math.min(this.plankCount, Math.max(0, newBuiltCount));
    if (clamped > this.builtCount) {
      const idx = clamped - 1;
      const plank = this.planks[idx];
      if (plank) {
        plank.visible = true;
        plank.scale.set(1, 1, 1);
        this.vfx.spawnBurst(
          new THREE.Vector3(plank.position.x, 0.45, 0),
          [PALETTE.gold, PALETTE.meadow, PALETTE.coral],
          38,
          5.6
        );
        const dest =
          clamped >= this.plankCount
            ? new THREE.Vector3(5.8, -0.05, 0)
            : new THREE.Vector3(plank.position.x, -0.02, 0);
        this.hopAnim = {
          active: true,
          t: 0,
          from: this.explorer.root.position.clone(),
          to: dest,
        };
      }
    }
    this.builtCount = clamped;
  }

  public triggerMistake() {
    this.shakeTimer = 0.45;
  }

  public update(dt: number, elapsed: number, reducedMotion: boolean) {
    const m = reducedMotion ? 0.15 : 1;
    const beacon = this.root.getObjectByName('victoryBeacon');
    if (beacon) {
      beacon.rotation.y = elapsed * 1.4 * m;
      beacon.position.y = 3.45 + Math.sin(elapsed * 2.2 * m) * 0.12;
    }

    if (this.hopAnim.active) {
      this.hopAnim.t += dt * 2.3;
      if (this.hopAnim.t >= 1) {
        this.explorer.root.position.copy(this.hopAnim.to);
        this.hopAnim.active = false;
      } else {
        const t = this.hopAnim.t;
        this.explorer.root.position.lerpVectors(this.hopAnim.from, this.hopAnim.to, t);
        this.explorer.root.position.y += Math.sin(t * Math.PI) * 1.35;
        this.explorer.leftWing.rotation.z = Math.sin(t * Math.PI * 3) * 0.85;
        this.explorer.rightWing.rotation.z = -Math.sin(t * Math.PI * 3) * 0.85;
      }
    } else {
      this.explorer.body.position.y = Math.sin(elapsed * 2.6 * m) * 0.05;
      this.explorer.leftWing.rotation.z = Math.sin(elapsed * 3 * m) * 0.16;
      this.explorer.rightWing.rotation.z = -Math.sin(elapsed * 3 * m) * 0.16;
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      this.explorer.head.rotation.z = Math.sin(this.shakeTimer * 28) * 0.22;
    } else {
      this.explorer.head.rotation.z *= 0.85;
    }
  }
}

// ============================================================================
// MODE 2: FALLING MATH WORDS — 3D CLOUD OBSERVATORY & LASER SHATTER SCENE
// ============================================================================
export interface FallingOrbDescriptor {
  uid: string;
  laneX: number; // -1 .. 1
  progress: number; // 0 (top) .. 1 (bottom)
  labelPrimary: string;
  labelHint?: string;
  colorHex: string;
}

interface OrbMeshSlot {
  group: THREE.Group;
  sprite: THREE.Sprite;
  lastKey: string;
}

export class FallingWordsSceneController {
  public readonly root = new THREE.Group();
  private readonly vfx: VfxSystem;
  private readonly emitterPos = new THREE.Vector3(0, -3.55, 2.2);
  private readonly cannonCore: THREE.Mesh;
  private readonly orbMap = new Map<string, OrbMeshSlot>();

  constructor(vfx: VfxSystem) {
    this.vfx = vfx;

    // Observatory Deck at foreground bottom
    const deck = createFloatingIslandBase(3.6, 2.1, 0x56c78c, PALETTE.islandStone);
    deck.position.set(0, -4.45, 2.2);
    this.root.add(deck);

    // Crystal Emitter Cannon
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.92, 0.72, 16),
      createClayMaterial(PALETTE.creamClay)
    );
    pedestal.position.set(0, -3.95, 2.2);
    this.root.add(pedestal);

    this.cannonCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.46, 0),
      createCrystalMaterial(PALETTE.gold, 0.55)
    );
    this.cannonCore.position.copy(this.emitterPos);
    this.root.add(this.cannonCore);

    // Horizon safety line bar (bottom threshold)
    const horizonBar = new THREE.Mesh(
      new THREE.BoxGeometry(11.6, 0.12, 0.2),
      createCrystalMaterial(PALETTE.coral, 0.35)
    );
    horizonBar.position.set(0, -2.95, 0);
    this.root.add(horizonBar);

    // Decorative sky portal arches framing the falling field
    [-6.1, 6.1].forEach((x) => {
      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.3, 8.6, 10),
        createClayMaterial(PALETTE.creamClay, { roughness: 0.65 })
      );
      col.position.set(x, 1.3, -0.6);
      this.root.add(col);
      const topOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 14, 12),
        createCrystalMaterial(PALETTE.skyBlue, 0.35)
      );
      topOrb.position.set(x, 5.7, -0.6);
      this.root.add(topOrb);
    });
  }

  public syncOrbs(descriptors: FallingOrbDescriptor[]) {
    const aliveIds = new Set(descriptors.map((d) => d.uid));

    // Remove departed orbs & dispose cleanly
    for (const [uid, slot] of this.orbMap.entries()) {
      if (!aliveIds.has(uid)) {
        this.root.remove(slot.group);
        disposeObjectTree(slot.group);
        this.orbMap.delete(uid);
      }
    }

    for (const d of descriptors) {
      const worldX = d.laneX * 4.0;
      // Keep falling corridor cleanly below Top HUD and above bottom typing console
      const worldY = 3.55 - d.progress * 5.65; // 3.55 (top safe) -> -2.10 (horizon)
      const worldZ = -1.4 + d.progress * 1.5;

      let slot = this.orbMap.get(d.uid);
      const texKey = `${d.labelPrimary}|${d.labelHint ?? ''}|${d.colorHex}`;

      if (!slot) {
        const group = new THREE.Group();

        // Sculpted pastel cloud pillow cradled BELOW and BEHIND the badge (never occludes text!)
        const cloudMat = createClayMaterial(0xffffff, { roughness: 0.72 });
        [
          [-0.85, -0.86, -0.35, 0.4],
          [0, -0.92, -0.38, 0.5],
          [0.85, -0.86, -0.35, 0.4],
        ].forEach(([cx, cy, cz, r]) => {
          const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cloudMat);
          puff.position.set(cx, cy, cz);
          group.add(puff);
        });

        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(1.06, 0.055, 8, 28),
          createCrystalMaterial(d.colorHex, 0.38)
        );
        halo.position.set(0, -0.05, -0.38);
        group.add(halo);

        const tex = createBadgeTexture({
          title: d.labelPrimary,
          subtitle: d.labelHint,
          borderColor: d.colorHex,
          accentDotColor: d.colorHex,
          width: 520,
          height: 224,
        });
        const sprite = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
        );
        sprite.scale.set(3.2, 1.38, 1);
        sprite.position.set(0, 0.05, 0.25);
        sprite.renderOrder = 8;
        group.add(sprite);

        this.root.add(group);
        slot = { group, sprite, lastKey: texKey };
        this.orbMap.set(d.uid, slot);
      } else if (slot.lastKey !== texKey) {
        const oldMap = slot.sprite.material.map;
        const newTex = createBadgeTexture({
          title: d.labelPrimary,
          subtitle: d.labelHint,
          borderColor: d.colorHex,
          accentDotColor: d.colorHex,
          width: 520,
          height: 224,
        });
        slot.sprite.material.map = newTex;
        slot.sprite.material.needsUpdate = true;
        oldMap?.dispose();
        slot.lastKey = texKey;
      }

      slot.group.position.set(worldX, worldY, worldZ);
    }
  }

  public shatterOrb(uid: string) {
    const slot = this.orbMap.get(uid);
    const targetPos = slot ? slot.group.position.clone() : new THREE.Vector3(0, 1.4, 0);
    this.vfx.spawnBeam(this.emitterPos, targetPos, 0xffe47a);
    this.vfx.spawnBurst(targetPos, [PALETTE.gold, PALETTE.meadow, PALETTE.skyBlue, PALETTE.coral], 44, 6.2);
  }

  public update(dt: number, elapsed: number, reducedMotion: boolean) {
    const m = reducedMotion ? 0.15 : 1;
    this.cannonCore.rotation.y += dt * 1.8 * m;
    this.cannonCore.position.y = this.emitterPos.y + Math.sin(elapsed * 2.8 * m) * 0.1;

    let i = 0;
    for (const slot of this.orbMap.values()) {
      slot.group.rotation.z = Math.sin(elapsed * 2.0 * m + i) * 0.04;
      i++;
    }
  }
}

// ============================================================================
// MODE 3: VISUAL MATCHING & 3D MEMORY FLIP SCENE
// ============================================================================
export interface MemoryCard3DState {
  uid: string;
  kind: 'word' | 'visual';
  label: string;
  subLabel?: string;
  visualCue?: VisualCueType;
  flipped: boolean;
  matched: boolean;
}

interface Card3DRig {
  uid: string;
  pivot: THREE.Group;
  hitMesh: THREE.Mesh;
  visualObj?: THREE.Object3D;
  currentRotY: number;
  targetRotY: number;
  matched: boolean;
  basePos: THREE.Vector3;
}

/**
 * Only concrete 3D geometric shapes & physical math objects mount a miniature 3D mesh on
 * 3D Memory Flip cards. Numbers, place-value, fractions, and arithmetic/comparison operators
 * render as ultra-crisp, non-overlapping high-DPI math diagram faces (true Dual Coding!).
 */
const CONCRETE_3D_CARD_CUES = new Set<VisualCueType>([
  'cube',
  'rectangular_prism',
  'sphere',
  'circle',
  'semicircle',
  'triangle',
  'square',
  'rectangle',
  'quadrilateral',
  'trapezoid',
  'oval',
  'crescent',
  'kite',
  'star',
  'heart',
  'arrow',
  'cross',
  'pie',
  'line_segment',
  'broken_lines',
  'line',
  'point',
  'clock',
  'ruler',
  'beaker',
  'scale',
  'bar_chart',
  'tally',
  'prob_jar',
]);

export class VisualMatchSceneController {
  public readonly root = new THREE.Group();
  private readonly vfx: VfxSystem;
  private mode: 'open' | 'memory-3d' = 'memory-3d';
  private stageGroup = new THREE.Group();
  private cards: Card3DRig[] = [];
  private pickables: THREE.Object3D[] = [];
  private hoveredUid: string | null = null;
  private showcaseModel: THREE.Object3D | null = null;

  constructor(vfx: VfxSystem) {
    this.vfx = vfx;
    this.root.add(this.stageGroup);
  }

  public setOpenMatchModel(cue: VisualCueType, title?: string, subLabel?: string) {
    this.mode = 'open';
    this.clearStage();

    // Sculpted Museum Turntable Pedestal (shifted slightly up so DOM cards below stay unobstructed)
    const island = createFloatingIslandBase(2.7, 2.2, 0x56c78c, PALETTE.islandStone);
    island.position.set(0, -0.45, 0);
    this.stageGroup.add(island);

    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.75, 0.28, 28),
      createClayMaterial(PALETTE.creamClay)
    );
    disc.position.set(0, -0.15, 0);
    disc.receiveShadow = true;
    this.stageGroup.add(disc);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.55, 0.06, 10, 32),
      createCrystalMaterial(PALETTE.gold, 0.4)
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.0, 0);
    this.stageGroup.add(ring);

    const model = createMathVisualMesh(cue, undefined, subLabel);
    model.scale.setScalar(1.48);
    model.position.set(0, 1.15, 0);
    this.stageGroup.add(model);
    this.showcaseModel = model;

    if (title) {
      const tex = createBadgeTexture({
        title,
        borderColor: '#0d8291',
        width: 440,
        height: 140,
      });
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
      );
      sp.position.set(0, 2.62, 0);
      sp.scale.set(2.4, 0.76, 1);
      sp.renderOrder = 8;
      this.stageGroup.add(sp);
    }
  }

  public setMemoryCards(cardStates: MemoryCard3DState[]) {
    this.mode = 'memory-3d';
    const sameSet =
      this.cards.length === cardStates.length &&
      this.cards.every((c, idx) => c.uid === cardStates[idx].uid);

    if (sameSet) {
      // Fast state update without rebuilding geometries
      cardStates.forEach((st, idx) => {
        const rig = this.cards[idx];
        rig.targetRotY = st.flipped || st.matched ? Math.PI : 0;
        if (st.matched && !rig.matched) {
          rig.matched = true;
          this.vfx.spawnBurst(rig.pivot.position.clone(), [PALETTE.meadow, PALETTE.gold], 24, 4.4);
        }
      });
      return;
    }

    this.clearStage();
    const count = cardStates.length;
    const cols = count <= 8 ? 4 : count <= 12 ? 4 : 4;
    const rows = Math.ceil(count / cols);
    const gapX = 2.38;
    const gapY = 2.15;

    const cardW = 2.05;
    const cardH = 1.82;
    const cardD = 0.16;

    const backTex = createBadgeTexture({
      title: '?',
      subtitle: 'Math 3D',
      bgColor: '#0d8291',
      borderColor: '#095f6b',
      textColor: '#fffdf7',
      subtitleColor: '#cdeff4',
      opaqueFill: '#fff8ec',
      width: 320,
      height: 280,
    });
    const backMat = new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.45 });
    const edgeMat = createClayMaterial(PALETTE.creamClay, { roughness: 0.52 });

    cardStates.forEach((st, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = (col - (cols - 1) / 2) * gapX;
      // Lift card grid cleanly above bottom HUD + feedback banner
      const y = ((rows - 1) / 2 - row) * gapY + 0.92;

      const pivot = new THREE.Group();
      pivot.position.set(x, y, 0);

      const mount3DShape =
        st.kind === 'visual' && Boolean(st.visualCue) && CONCRETE_3D_CARD_CUES.has(st.visualCue!);

      // Front revealed face texture: word cards vs true Dual-Coding visual cards (ZERO overlap!)
      const frontTex =
        st.kind === 'word'
          ? createBadgeTexture({
              title: st.label,
              subtitle: 'English',
              bgColor: '#fffdf7',
              borderColor: '#f2643d',
              textColor: '#17304f',
              opaqueFill: '#fff8ec',
              width: 380,
              height: 320,
            })
          : createMathVisualCardTexture({
              cue: st.visualCue ?? 'number',
              subLabel: st.subLabel,
              has3DMeshOnCard: mount3DShape,
              width: 380,
              height: 320,
            });
      const frontMat = new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.46 });

      // Box with face 4 (+Z) = back (?), face 5 (-Z) = front (revealed after 180° Y flip!)
      const materials = [edgeMat, edgeMat, edgeMat, edgeMat, backMat, frontMat];
      const slab = new THREE.Mesh(new THREE.BoxGeometry(cardW, cardH, cardD), materials);
      slab.castShadow = true;
      slab.receiveShadow = true;
      slab.userData = { cardUid: st.uid };
      pivot.add(slab);
      this.pickables.push(slab);

      let visualObj: THREE.Object3D | undefined;
      if (mount3DShape && st.visualCue) {
        const mini = createMathVisualMesh(st.visualCue);
        // Bounded cleanly inside the upper circular spotlight mat, strictly above any bottom unit label
        mini.scale.setScalar(st.subLabel ? 0.48 : 0.56);
        mini.position.set(0, st.subLabel ? 0.22 : 0.02, -0.34);
        mini.rotation.y = Math.PI;
        mini.visible = st.flipped || st.matched;
        pivot.add(mini);
        visualObj = mini;
      }

      const startRot = st.flipped || st.matched ? Math.PI : 0;
      pivot.rotation.y = startRot;
      this.stageGroup.add(pivot);

      this.cards.push({
        uid: st.uid,
        pivot,
        hitMesh: slab,
        visualObj,
        currentRotY: startRot,
        targetRotY: startRot,
        matched: st.matched,
        basePos: new THREE.Vector3(x, y, 0),
      });
    });
  }

  public triggerCelebration() {
    this.vfx.spawnBurst(new THREE.Vector3(0, 1.5, 0), [PALETTE.gold, PALETTE.meadow, PALETTE.coral], 40, 5.4);
  }

  public getPickables(): THREE.Object3D[] {
    return this.pickables;
  }

  public setHoveredCard(uid: string | null) {
    this.hoveredUid = uid;
  }

  private clearStage() {
    this.cards = [];
    this.pickables = [];
    this.showcaseModel = null;
    while (this.stageGroup.children.length > 0) {
      const child = this.stageGroup.children[0];
      this.stageGroup.remove(child);
      disposeObjectTree(child);
    }
  }

  public update(dt: number, elapsed: number, reducedMotion: boolean) {
    const m = reducedMotion ? 0.15 : 1;
    if (this.mode === 'open' && this.showcaseModel) {
      this.showcaseModel.rotation.y += dt * 0.85 * m;
      this.showcaseModel.position.y = 1.45 + Math.sin(elapsed * 2.2 * m) * 0.14;
      return;
    }

    for (const c of this.cards) {
      c.currentRotY += (c.targetRotY - c.currentRotY) * Math.min(1, dt * 11);
      c.pivot.rotation.y = c.currentRotY;

      const isHover = c.uid === this.hoveredUid && !c.matched;
      const targetZ = isHover ? 0.35 : c.matched ? -0.25 : 0;
      c.pivot.position.z += (targetZ - c.pivot.position.z) * Math.min(1, dt * 12);

      if (c.visualObj) {
        c.visualObj.visible = c.currentRotY > Math.PI * 0.42;
        c.visualObj.rotation.y = Math.PI + elapsed * 0.9 * m;
      }
    }
  }
}

// ============================================================================
// MODE 4: MATH CATEGORY SORTER — 3D FOUR-GATE PLAZA SCENE
// ============================================================================
interface SorterGateRig {
  index: number;
  group: THREE.Group;
  ring: THREE.Mesh;
  hitMesh: THREE.Mesh;
  signSprite: THREE.Sprite;
  pos: THREE.Vector3;
  pulse: number;
}

export class CategorySorterSceneController {
  public readonly root = new THREE.Group();
  private readonly vfx: VfxSystem;
  private readonly gates: SorterGateRig[] = [];
  private readonly pickables: THREE.Object3D[] = [];
  private readonly activeBlockGroup = new THREE.Group();
  private activeCardSprite: THREE.Sprite | null = null;
  private launchAnim: {
    active: boolean;
    t: number;
    target: THREE.Vector3;
    isCorrect: boolean;
  } = { active: false, t: 0, target: new THREE.Vector3(), isCorrect: true };

  constructor(vfx: VfxSystem) {
    this.vfx = vfx;

    // Plaza floating island
    const base = createFloatingIslandBase(6.2, 3.2, 0x57c98d, PALETTE.islandStone);
    base.position.set(0, -1.65, -0.5);
    this.root.add(base);

    // Center glowing turntable pedestal
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(1.35, 1.55, 0.34, 24),
      createClayMaterial(PALETTE.creamClay)
    );
    ped.position.set(0, -1.3, 2.15);
    ped.receiveShadow = true;
    this.root.add(ped);

    // 4 Archway Portals in a scenic semicircle (framed cleanly inside 1280px & tablet)
    const gatePositions: [number, number, number][] = [
      [-3.85, -1.35, -1.4],
      [-1.35, -1.35, -2.55],
      [1.35, -1.35, -2.55],
      [3.85, -1.35, -1.4],
    ];
    const gateColors = [PALETTE.teal, PALETTE.coral, PALETTE.meadow, PALETTE.gold];
    const gateHexes = ['#0d8291', '#f2643d', '#2ca86e', '#e89b14'];

    gatePositions.forEach((pos, idx) => {
      const group = new THREE.Group();
      group.position.set(...pos);
      group.lookAt(0, -1.35, 2.5);
      this.root.add(group);

      // Pillars + Archway
      const mat = createClayMaterial(gateColors[idx], { roughness: 0.48 });
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.18, 10, 24, Math.PI), mat);
      arch.position.y = 0.85;
      arch.castShadow = true;
      group.add(arch);

      [-0.95, 0.95].forEach((px) => {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.92, 10), createClayMaterial(PALETTE.creamClay));
        p.position.set(px, 0.46, 0);
        p.castShadow = true;
        group.add(p);
      });

      const ring = new THREE.Mesh(
        new THREE.CircleGeometry(0.86, 22),
        new THREE.MeshBasicMaterial({
          color: gateColors[idx],
          transparent: true,
          opacity: 0.28,
          side: THREE.DoubleSide,
        })
      );
      ring.position.y = 0.85;
      group.add(ring);

      const signTex = createBadgeTexture({
        title: `Cổng ${idx + 1}`,
        borderColor: gateHexes[idx],
        width: 440,
        height: 170,
      });
      const signSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTex, transparent: true }));
      signSprite.position.set(0, 2.48, 0);
      signSprite.scale.set(2.55, 0.98, 1);
      group.add(signSprite);

      const hitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(2.3, 2.8, 0.9),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.y = 1.25;
      hitMesh.userData = { gateIndex: idx };
      group.add(hitMesh);
      this.pickables.push(hitMesh);

      this.gates.push({
        index: idx,
        group,
        ring,
        hitMesh,
        signSprite,
        pos: new THREE.Vector3(...pos).add(new THREE.Vector3(0, 0.95, 0)),
        pulse: 0,
      });
    });

    // Foreground active Word Emblem pedestal group (lifted clearly above bottom HUD dock!)
    this.activeBlockGroup.position.set(0, 0.88, 1.85);
    const backing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.12, 0.16, 20),
      createCrystalMaterial(PALETTE.gold, 0.35)
    );
    backing.position.y = -0.82;
    this.activeBlockGroup.add(backing);
    this.root.add(this.activeBlockGroup);
  }

  public setGateLabels(labels: { title: string; subtitle: string; colorHex: string }[]) {
    labels.forEach((lbl, idx) => {
      const gate = this.gates[idx];
      if (!gate) return;
      const oldMap = gate.signSprite.material.map;
      gate.signSprite.material.map = createBadgeTexture({
        title: `${idx + 1}. ${lbl.title}`,
        subtitle: lbl.subtitle,
        borderColor: lbl.colorHex,
        accentDotColor: lbl.colorHex,
        width: 480,
        height: 196,
      });
      gate.signSprite.material.needsUpdate = true;
      oldMap?.dispose();
    });
  }

  public setActiveWord(word: string, subtitle?: string) {
    if (this.activeCardSprite) {
      this.activeBlockGroup.remove(this.activeCardSprite);
      this.activeCardSprite.material.map?.dispose();
      this.activeCardSprite.material.dispose();
    }
    const tex = createBadgeTexture({
      title: word,
      subtitle,
      borderColor: '#f2643d',
      width: 540,
      height: 224,
    });
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
    );
    sp.scale.set(2.9, 1.2, 1);
    sp.position.set(0, 0, 0.3);
    sp.renderOrder = 10;
    this.activeBlockGroup.add(sp);
    this.activeCardSprite = sp;
    this.activeBlockGroup.position.set(0, 0.88, 1.85);
    this.activeBlockGroup.scale.setScalar(1);
    this.launchAnim.active = false;
  }

  public launchToGate(gateIndex: number, isCorrect: boolean) {
    const gate = this.gates[gateIndex];
    if (!gate) return;
    this.launchAnim = {
      active: true,
      t: 0,
      target: gate.pos.clone(),
      isCorrect,
    };
    gate.pulse = 1.0;
    if (isCorrect) {
      this.vfx.spawnBurst(gate.pos, [PALETTE.meadow, PALETTE.gold, PALETTE.skyBlue], 34, 5.2);
    } else {
      this.vfx.spawnBurst(gate.pos, [PALETTE.crimson, PALETTE.coral], 16, 3.2);
    }
  }

  public getPickables(): THREE.Object3D[] {
    return this.pickables;
  }

  public update(dt: number, elapsed: number, reducedMotion: boolean) {
    const m = reducedMotion ? 0.15 : 1;

    if (this.launchAnim.active) {
      this.launchAnim.t += dt * 3.1;
      const t = Math.min(1, this.launchAnim.t);
      const start = new THREE.Vector3(0, 0.88, 1.85);
      if (this.launchAnim.isCorrect) {
        this.activeBlockGroup.position.lerpVectors(start, this.launchAnim.target, t);
        this.activeBlockGroup.position.y += Math.sin(t * Math.PI) * 1.4;
        this.activeBlockGroup.scale.setScalar(Math.max(0.15, 1 - t * 0.78));
      } else {
        // Gentle bounce back on mistake
        const bounce = t < 0.5 ? t * 2 : (1 - t) * 2;
        this.activeBlockGroup.position.lerpVectors(start, this.launchAnim.target, bounce * 0.65);
        this.activeBlockGroup.position.y += Math.sin(bounce * Math.PI) * 0.8;
      }
      if (t >= 1) this.launchAnim.active = false;
    } else {
      this.activeBlockGroup.position.y = 0.88 + Math.sin(elapsed * 2.5 * m) * 0.1;
      this.activeBlockGroup.rotation.y = Math.sin(elapsed * 1.3 * m) * 0.08;
    }

    for (const g of this.gates) {
      if (g.pulse > 0) {
        g.pulse = Math.max(0, g.pulse - dt * 2.2);
      }
      const mat = g.ring.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.25 + g.pulse * 0.55;
      g.group.scale.setScalar(1 + g.pulse * 0.1);
    }
  }
}

// ============================================================================
// MODE 5: MINI CHART, PROBABILITY JAR & TRUE/FALSE BLITZ SCENE
// ============================================================================
export class ChartProbSceneController {
  public readonly root = new THREE.Group();
  private readonly vfx: VfxSystem;
  private readonly propGroup = new THREE.Group();
  private barMeshes: { mesh: THREE.Mesh; targetH: number; curH: number; baseY: number }[] = [];
  private jarItems: { mesh: THREE.Object3D; basePos: THREE.Vector3; phase: number; speed: number }[] = [];
  private showcaseSpin: THREE.Object3D | null = null;

  constructor(vfx: VfxSystem) {
    this.vfx = vfx;

    const island = createFloatingIslandBase(4.8, 2.8, 0x57c98d, PALETTE.islandStone);
    island.position.set(0, -1.55, 0);
    this.root.add(island);
    this.root.add(this.propGroup);
  }

  public setQuestion(q: Mode5Question) {
    this.clearProps();

    if (q.kind === 'bar_chart') {
      this.buildBarChart(q.bars);
    } else if (q.kind === 'probability_jar') {
      this.buildProbabilityJar(q.jarContents);
    } else {
      this.buildTrueFalseStage(q.visualCue, q.visualFormula);
    }
  }

  private buildBarChart(bars: { label: string; value: number; color: string }[]) {
    // Tactile wooden plinth + backdrop grid
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 0.3, 2.2),
      createClayMaterial(PALETTE.creamClay)
    );
    plinth.position.set(0, -1.18, 0);
    plinth.receiveShadow = true;
    this.propGroup.add(plinth);

    const maxVal = Math.max(8, ...bars.map((b) => b.value));
    const maxHeight = 2.6;

    // Horizontal grid lines behind bars
    for (let v = 2; v <= maxVal; v += 2) {
      const y = -1.03 + (v / maxVal) * maxHeight;
      const line = new THREE.Mesh(
        new THREE.BoxGeometry(6.2, 0.035, 0.04),
        new THREE.MeshBasicMaterial({ color: 0xbfd4e8 })
      );
      line.position.set(0, y, -0.75);
      this.propGroup.add(line);
    }

    bars.forEach((b, idx) => {
      const x = (idx - (bars.length - 1) / 2) * 1.48;
      const targetH = Math.max(0.35, (b.value / maxVal) * maxHeight);

      const barMat = createClayMaterial(b.color, { roughness: 0.44 });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1, 0.92), barMat);
      bar.position.set(x, -1.03 + 0.05, 0);
      bar.scale.y = 0.05;
      bar.castShadow = true;
      bar.receiveShadow = true;
      this.propGroup.add(bar);
      this.barMeshes.push({ mesh: bar, targetH, curH: 0.05, baseY: -1.03 });

      // Crisp count badge floating directly above column
      const badgeTex = createBadgeTexture({
        title: String(b.value),
        subtitle: b.label,
        borderColor: b.color,
        width: 300,
        height: 170,
      });
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTex, transparent: true }));
      sp.position.set(x, -1.03 + targetH + 0.62, 0.1);
      sp.scale.set(1.52, 0.86, 1);
      this.propGroup.add(sp);
    });
  }

  private buildProbabilityJar(
    contents: { shape: 'sphere' | 'star' | 'cube' | 'triangle'; color: string; count: number }[]
  ) {
    // Wooden coaster base
    const coaster = new THREE.Mesh(
      new THREE.CylinderGeometry(1.72, 1.85, 0.28, 28),
      createClayMaterial(PALETTE.woodWarm)
    );
    coaster.position.set(0, -1.16, 0);
    coaster.receiveShadow = true;
    this.propGroup.add(coaster);

    // Translucent Glass Jar body + cork lid
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.48, 1.48, 3.1, 32, 1, true),
      createGlassJarMaterial()
    );
    jar.position.set(0, 0.54, 0);
    this.propGroup.add(jar);

    const glassBottom = new THREE.Mesh(
      new THREE.CylinderGeometry(1.46, 1.46, 0.12, 28),
      createGlassJarMaterial()
    );
    glassBottom.position.set(0, -0.96, 0);
    this.propGroup.add(glassBottom);

    const neck = new THREE.Mesh(
      new THREE.TorusGeometry(1.38, 0.1, 10, 32),
      createClayMaterial(PALETTE.creamClay)
    );
    neck.rotation.x = Math.PI / 2;
    neck.position.set(0, 2.08, 0);
    this.propGroup.add(neck);

    const lid = new THREE.Mesh(
      new THREE.CylinderGeometry(1.22, 1.15, 0.42, 24),
      createClayMaterial(PALETTE.woodWarm, { roughness: 0.62 })
    );
    lid.position.set(0, 2.34, 0);
    lid.castShadow = true;
    this.propGroup.add(lid);

    // Populate exact number of 3D marbles / geometric shapes inside the glass jar!
    const allItems: { shape: 'sphere' | 'star' | 'cube' | 'triangle'; color: string }[] = [];
    for (const c of contents) {
      for (let i = 0; i < c.count; i++) {
        allItems.push({ shape: c.shape, color: c.color });
      }
    }

    allItems.forEach((item, idx) => {
      const layer = Math.floor(idx / 5);
      const slot = idx % 5;
      const angle = (slot / 5) * Math.PI * 2 + layer * 0.65;
      const radius = slot === 4 && layer === 0 ? 0.12 : 0.72;
      const bx = Math.cos(angle) * radius;
      const bz = Math.sin(angle) * radius;
      const by = -0.45 + layer * 0.95 + (slot % 2) * 0.25;

      const colorNum = new THREE.Color(item.color).getHex();
      let mesh: THREE.Object3D;
      if (item.shape === 'sphere') {
        mesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 16, 14),
          createClayMaterial(colorNum, { roughness: 0.35 })
        );
      } else if (item.shape === 'cube') {
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.5, 0.5, 0.5),
          createClayMaterial(colorNum, { roughness: 0.38 })
        );
      } else {
        mesh = createMathVisualMesh(item.shape === 'star' ? 'star' : 'triangle', colorNum);
        mesh.scale.setScalar(0.5);
      }
      mesh.position.set(bx, by, bz);
      this.propGroup.add(mesh);
      this.jarItems.push({
        mesh,
        basePos: new THREE.Vector3(bx, by, bz),
        phase: idx * 0.9,
        speed: 1.4 + (idx % 3) * 0.35,
      });
    });
  }

  private buildTrueFalseStage(cue?: VisualCueType, formula?: string) {
    // True & False Sculpted Side Plaques
    const makePlaque = (text: string, x: number, colHex: string, colNum: number) => {
      const stand = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 1.8, 0.26),
        createClayMaterial(colNum, { roughness: 0.45 })
      );
      stand.position.set(x, 0.2, -0.5);
      stand.rotation.y = x < 0 ? 0.28 : -0.28;
      stand.castShadow = true;
      this.propGroup.add(stand);

      const tex = createBadgeTexture({
        title: text,
        borderColor: colHex,
        bgColor: '#fffdf7',
        textColor: colHex,
        width: 300,
        height: 220,
      });
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
      sp.position.set(x, 1.62, -0.4);
      sp.scale.set(1.5, 1.1, 1);
      this.propGroup.add(sp);
    };

    makePlaque('T', -2.9, '#2ca86e', PALETTE.meadow);
    makePlaque('F', 2.9, '#d93f4b', PALETTE.crimson);

    // Center Visual Subject
    if (cue) {
      const model = createMathVisualMesh(cue);
      model.scale.setScalar(1.55);
      model.position.set(0, 0.85, 0.25);
      this.propGroup.add(model);
      this.showcaseSpin = model;
    } else if (formula) {
      const tex = createBadgeTexture({
        title: formula,
        borderColor: '#0d8291',
        width: 560,
        height: 220,
      });
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
      sp.position.set(0, 0.95, 0.25);
      sp.scale.set(3.8, 1.5, 1);
      this.propGroup.add(sp);
      this.showcaseSpin = sp;
    }
  }

  public celebrate(isCorrect: boolean) {
    this.vfx.spawnBurst(
      new THREE.Vector3(0, 1.4, 0.4),
      isCorrect ? [PALETTE.meadow, PALETTE.gold, PALETTE.skyBlue] : [PALETTE.crimson, PALETTE.coral],
      isCorrect ? 38 : 16,
      isCorrect ? 5.5 : 3.2
    );
  }

  private clearProps() {
    this.barMeshes = [];
    this.jarItems = [];
    this.showcaseSpin = null;
    while (this.propGroup.children.length > 0) {
      const c = this.propGroup.children[0];
      this.propGroup.remove(c);
      disposeObjectTree(c);
    }
  }

  public update(dt: number, elapsed: number, reducedMotion: boolean) {
    const m = reducedMotion ? 0.15 : 1;

    // Smooth bar rise animation
    for (const b of this.barMeshes) {
      b.curH += (b.targetH - b.curH) * Math.min(1, dt * 8);
      b.mesh.scale.y = b.curH;
      b.mesh.position.y = b.baseY + b.curH / 2;
    }

    // Gentle floating marbles / shapes inside glass jar
    for (const it of this.jarItems) {
      it.mesh.position.y = it.basePos.y + Math.sin(elapsed * it.speed * m + it.phase) * 0.14;
      it.mesh.rotation.y = elapsed * 0.9 * m + it.phase;
      it.mesh.rotation.x = Math.cos(elapsed * 0.7 * m + it.phase) * 0.35;
    }

    if (this.showcaseSpin) {
      if (!(this.showcaseSpin instanceof THREE.Sprite)) {
        this.showcaseSpin.rotation.y += dt * 0.95 * m;
      }
      this.showcaseSpin.position.y = 0.9 + Math.sin(elapsed * 2.1 * m) * 0.12;
    }
  }
}
