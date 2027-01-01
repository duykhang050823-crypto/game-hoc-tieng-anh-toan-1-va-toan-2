import * as THREE from 'three';
import type { LabObjectOption, ListenLabTask } from '../types/game';
import {
  createBadgeTexture,
  createClayMaterial,
  createCrystalMaterial,
  createGlassJarMaterial,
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
// MODE 6: LISTEN & ACT 3D LAB SCENE (CLOCK 3D, LIQUID JUG 3D, SHAPE/COMPARE 3D)
// ============================================================================
function createClockDialTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.fillStyle = '#fffdf7';
  ctx.beginPath();
  ctx.arc(c, c, c - 4, 0, Math.PI * 2);
  ctx.fill();

  // Subtle concentric guide ring
  ctx.strokeStyle = '#e5dac6';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(c, c, c - 26, 0, Math.PI * 2);
  ctx.stroke();

  // 60 minute ticks + 12 bold hour ticks & numbers
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const isHour = i % 5 === 0;
    const rOuter = c - 22;
    const rInner = isHour ? c - 46 : c - 34;
    ctx.strokeStyle = isHour ? '#17304f' : '#9bb0c4';
    ctx.lineWidth = isHour ? 6 : 2.5;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * rInner, c + Math.sin(a) * rInner);
    ctx.lineTo(c + Math.cos(a) * rOuter, c + Math.sin(a) * rOuter);
    ctx.stroke();
  }

  ctx.fillStyle = '#17304f';
  ctx.font = '800 42px "Space Grotesk", "Be Vietnam Pro", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let h = 1; h <= 12; h++) {
    const a = (h / 12) * Math.PI * 2 - Math.PI / 2;
    const r = c - 82;
    ctx.fillText(String(h), c + Math.cos(a) * r, c + Math.sin(a) * r + 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createLiquidScaleTexture(): THREE.CanvasTexture {
  const w = 180;
  const h = 380;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const marks = [
    { ml: 1000, label: '1 L / 1000' },
    { ml: 750, label: '750 ml' },
    { ml: 500, label: '500 ml' },
    { ml: 250, label: '250 ml' },
    { ml: 0, label: '0 ml' },
  ];

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (const m of marks) {
    const y = h - 32 - (m.ml / 1000) * (h - 64);
    ctx.strokeStyle = '#0d8291';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(8, y);
    ctx.lineTo(36, y);
    ctx.stroke();

    ctx.fillStyle = '#17304f';
    ctx.font = '800 22px "Space Grotesk", sans-serif';
    ctx.fillText(m.label, 44, y);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createComparePropMesh(prop: NonNullable<LabObjectOption['compareProp']>): THREE.Group {
  const g = new THREE.Group();
  const colorNum = new THREE.Color(prop.colorHex).getHex();
  const mainMat = createClayMaterial(colorNum, { roughness: 0.44 });

  if (prop.kind === 'pencil') {
    const h = 1.55 * prop.lengthScale;
    // Wooden pencil body (vertical for unmistakable side-by-side comparison)
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, h, 6), mainMat);
    body.position.y = h / 2 + 0.18;
    body.castShadow = true;
    g.add(body);

    // Pink eraser + silver ferrule at bottom
    const eraser = new THREE.Mesh(
      new THREE.CylinderGeometry(0.155, 0.155, 0.18, 12),
      createClayMaterial(0xf28b9c)
    );
    eraser.position.y = 0.09;
    g.add(eraser);

    // Sharpened wood cone + graphite tip on top
    const woodTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.36, 6),
      createClayMaterial(0xe8c49a)
    );
    woodTip.position.y = h + 0.36;
    g.add(woodTip);

    const lead = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.13, 6),
      createClayMaterial(PALETTE.slateInk)
    );
    lead.position.y = h + 0.51;
    g.add(lead);
  } else if (prop.kind === 'crayon') {
    const h = 1.45 * prop.lengthScale;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, h, 16), mainMat);
    body.position.y = h / 2;
    body.castShadow = true;
    g.add(body);

    // Paper wrapper band
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.21, h * 0.48, 16),
      createClayMaterial(PALETTE.creamClay)
    );
    band.position.y = h * 0.48;
    g.add(band);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.32, 16), mainMat);
    tip.position.y = h + 0.16;
    g.add(tip);
  } else {
    // Cylinder height comparison
    const h = 1.55 * prop.lengthScale;
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, h, 24), mainMat);
    cyl.position.y = h / 2;
    cyl.castShadow = true;
    cyl.receiveShadow = true;
    g.add(cyl);

    const capRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.04, 8, 24),
      createClayMaterial(PALETTE.creamClay)
    );
    capRing.rotation.x = Math.PI / 2;
    capRing.position.y = h;
    g.add(capRing);
  }

  return g;
}

interface LabShapeSlot {
  id: string;
  group: THREE.Group;
  ring: THREE.Mesh;
  baseY: number;
  hoverAmt: number;
}

export class ListenLabSceneController {
  public readonly root = new THREE.Group();
  private readonly vfx: VfxSystem;
  private readonly explorer: ExplorerRig;
  private readonly stageGroup = new THREE.Group();
  private pickables: THREE.Object3D[] = [];

  // Clock animation handles
  private hourHandPivot: THREE.Group | null = null;
  private minuteHandPivot: THREE.Group | null = null;
  private targetHourAngle = 0;
  private targetMinAngle = 0;
  private currentHourAngle = 0;
  private currentMinAngle = 0;

  // Liquid animation handles
  private liquidMesh: THREE.Mesh | null = null;
  private liquidTopDisc: THREE.Mesh | null = null;
  private targetLiquidFrac = 0;
  private currentLiquidFrac = 0;

  // Shape / Compare selection handles
  private shapeSlots: LabShapeSlot[] = [];
  private hoveredObjectId: string | null = null;
  private selectedObjectId: string | null = null;

  // Mascot reaction timers
  private speakBounceTimer = 0;
  private celebrateTimer = 0;
  private mistakeTimer = 0;

  constructor(vfx: VfxSystem) {
    this.vfx = vfx;

    // Laboratory Floating Island
    const island = createFloatingIslandBase(5.6, 2.9, 0x57c98d, PALETTE.islandStone);
    island.position.set(0, -1.65, 0);
    this.root.add(island);

    // Sculpted Lab Bench Table
    const tableTop = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.28, 2.7),
      createClayMaterial(PALETTE.creamClay, { roughness: 0.48 })
    );
    tableTop.position.set(0.45, -1.12, 0);
    tableTop.receiveShadow = true;
    tableTop.castShadow = true;
    this.root.add(tableTop);

    const tableTrim = new THREE.Mesh(
      new THREE.BoxGeometry(6.95, 0.14, 2.85),
      createClayMaterial(PALETTE.woodWarm, { roughness: 0.62 })
    );
    tableTrim.position.set(0.45, -1.28, 0);
    this.root.add(tableTrim);

    // Friendly Mascot standing right next to the 3D Lab Table!
    this.explorer = createExplorerMascot();
    this.explorer.root.position.set(-3.85, -1.42, 0.55);
    this.explorer.root.rotation.y = 0.58;
    this.explorer.root.scale.setScalar(1.22);
    this.root.add(this.explorer.root);

    this.root.add(this.stageGroup);
  }

  public setTask(task: ListenLabTask) {
    this.clearStage();
    this.speakBounceTimer = 0.9;

    if (task.kind === 'clock') {
      this.buildClockStage();
    } else if (task.kind === 'liquid') {
      this.buildLiquidStage();
    } else {
      this.buildShapeCompareStage(task.objects);
    }
  }

  private buildClockStage() {
    const cx = 0.45;
    // Wooden stand base
    const stand = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.26, 1.15),
      createClayMaterial(PALETTE.woodWarm)
    );
    stand.position.set(cx, -0.86, 0);
    stand.castShadow = true;
    this.stageGroup.add(stand);

    const clockGroup = new THREE.Group();
    clockGroup.position.set(cx, 1.12, 0);
    this.stageGroup.add(clockGroup);

    // Outer pastel teal clock casing
    const casing = new THREE.Mesh(
      new THREE.CylinderGeometry(1.88, 1.88, 0.34, 36),
      createClayMaterial(PALETTE.teal, { roughness: 0.42 })
    );
    casing.rotation.x = Math.PI / 2;
    casing.castShadow = true;
    clockGroup.add(casing);

    // Clock face with crisp 1..12 numbers
    const dialTex = createClockDialTexture();
    const dialFace = new THREE.Mesh(
      new THREE.CircleGeometry(1.66, 36),
      new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.45 })
    );
    dialFace.position.z = 0.18;
    dialFace.userData = { labClockDial: true };
    clockGroup.add(dialFace);
    this.pickables.push(dialFace);

    // Hour Hand Pivot (shorter, bold coral)
    const hrPivot = new THREE.Group();
    hrPivot.position.z = 0.24;
    const hrHand = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.92, 0.08),
      createClayMaterial(PALETTE.coral, { roughness: 0.38 })
    );
    hrHand.position.y = 0.4;
    hrHand.castShadow = true;
    hrPivot.add(hrHand);
    clockGroup.add(hrPivot);
    this.hourHandPivot = hrPivot;

    // Minute Hand Pivot (longer, crisp navy)
    const minPivot = new THREE.Group();
    minPivot.position.z = 0.3;
    const minHand = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 1.32, 0.07),
      createClayMaterial(PALETTE.slateInk, { roughness: 0.35 })
    );
    minHand.position.y = 0.58;
    minHand.castShadow = true;
    minPivot.add(minHand);
    clockGroup.add(minPivot);
    this.minuteHandPivot = minPivot;

    // Golden center pin
    const pin = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 14, 12),
      createCrystalMaterial(PALETTE.gold, 0.4)
    );
    pin.position.z = 0.35;
    clockGroup.add(pin);

    this.setClockTime(12, 0, true);
  }

  public setClockTime(hour: number, minute: number, immediate = false) {
    const hNorm = (hour % 12) + minute / 60;
    this.targetHourAngle = -(hNorm / 12) * Math.PI * 2;
    this.targetMinAngle = -(minute / 60) * Math.PI * 2;
    if (immediate) {
      this.currentHourAngle = this.targetHourAngle;
      this.currentMinAngle = this.targetMinAngle;
      if (this.hourHandPivot) this.hourHandPivot.rotation.z = this.currentHourAngle;
      if (this.minuteHandPivot) this.minuteHandPivot.rotation.z = this.currentMinAngle;
    }
  }

  private buildLiquidStage() {
    const cx = 0.35;
    const jugH = 3.15;

    // Coaster mat
    const mat = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.68, 0.16, 28),
      createClayMaterial(PALETTE.teal, { roughness: 0.5 })
    );
    mat.position.set(cx, -0.9, 0);
    mat.receiveShadow = true;
    this.stageGroup.add(mat);

    // Translucent Glass Measuring Jug body
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.08, jugH, 32, 1, true),
      createGlassJarMaterial()
    );
    glass.position.set(cx, -0.82 + jugH / 2, 0);
    this.stageGroup.add(glass);

    const glassFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(1.06, 1.06, 0.1, 24),
      createGlassJarMaterial()
    );
    glassFloor.position.set(cx, -0.78, 0);
    this.stageGroup.add(glassFloor);

    // Upper rim ring + ergonomic side handle
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.08, 10, 32),
      createClayMaterial(PALETTE.creamClay)
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(cx, -0.82 + jugH, 0);
    this.stageGroup.add(rim);

    const handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.75, 0.11, 10, 22, Math.PI),
      createClayMaterial(PALETTE.creamClay)
    );
    handle.rotation.z = -Math.PI / 2;
    handle.position.set(cx + 1.15, 0.72, 0);
    this.stageGroup.add(handle);

    // Animated 3D Water Column inside Jug (unit height scaled smoothly 0..1)
    const waterMat = createCrystalMaterial(0x3cb8f5, 0.28);
    const liquid = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 0.98, 1, 26), waterMat);
    liquid.position.set(cx, -0.74, 0);
    liquid.scale.y = 0.001;
    liquid.visible = false;
    this.stageGroup.add(liquid);
    this.liquidMesh = liquid;

    const topDisc = new THREE.Mesh(
      new THREE.CircleGeometry(1.03, 26),
      new THREE.MeshBasicMaterial({ color: 0x9ce3ff, transparent: true, opacity: 0.75 })
    );
    topDisc.rotation.x = -Math.PI / 2;
    topDisc.position.set(cx, -0.74, 0);
    topDisc.visible = false;
    this.stageGroup.add(topDisc);
    this.liquidTopDisc = topDisc;

    // Crisp Graduated ml Scale beside the jug
    const scaleTex = createLiquidScaleTexture();
    const scaleSp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: scaleTex, transparent: true, depthTest: false })
    );
    scaleSp.position.set(cx - 1.95, 0.76, 0.25);
    scaleSp.scale.set(1.65, 3.45, 1);
    this.stageGroup.add(scaleSp);

    this.targetLiquidFrac = 0;
    this.currentLiquidFrac = 0;
  }

  public setLiquidMl(ml: number) {
    this.targetLiquidFrac = Math.max(0, Math.min(1, ml / 1000));
  }

  private buildShapeCompareStage(objects: LabObjectOption[]) {
    const count = objects.length;
    const span = count <= 2 ? 3.2 : count === 3 ? 4.3 : 5.1;
    const centerX = 0.55;

    objects.forEach((obj, idx) => {
      const x =
        count === 1
          ? centerX
          : centerX + (idx / (count - 1) - 0.5) * span;

      const slotGroup = new THREE.Group();
      slotGroup.position.set(x, -0.92, 0.1);
      this.stageGroup.add(slotGroup);

      // Individual pastel coaster pedestal
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(0.66, 0.76, 0.18, 20),
        createClayMaterial(PALETTE.creamClay)
      );
      pad.receiveShadow = true;
      slotGroup.add(pad);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.72, 0.055, 8, 24),
        new THREE.MeshStandardMaterial({
          color: PALETTE.teal,
          emissive: PALETTE.teal,
          emissiveIntensity: 0.2,
          roughness: 0.35,
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.08;
      slotGroup.add(ring);

      // Authentic concrete 3D object (NO generic polyhedron!)
      const visual = obj.compareProp
        ? createComparePropMesh(obj.compareProp)
        : createMathVisualMesh(obj.visualCue ?? 'cube');

      if (!obj.compareProp) {
        visual.scale.setScalar(0.86);
        visual.position.y = 0.92;
      } else {
        visual.position.y = 0.12;
      }
      slotGroup.add(visual);

      // Number badge (1, 2, 3, 4) right on front rim of coaster
      const numTex = createBadgeTexture({
        title: String(idx + 1),
        borderColor: '#0d8291',
        width: 140,
        height: 120,
      });
      const numSp = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: numTex, transparent: true, depthTest: false })
      );
      numSp.position.set(0, -0.02, 0.78);
      numSp.scale.set(0.55, 0.48, 1);
      slotGroup.add(numSp);

      // Generous raycast hit proxy
      const hit = new THREE.Mesh(
        new THREE.CylinderGeometry(0.78, 0.78, 2.5, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.y = 1.1;
      hit.userData = { labObjectId: obj.id };
      slotGroup.add(hit);
      this.pickables.push(hit);

      this.shapeSlots.push({
        id: obj.id,
        group: slotGroup,
        ring,
        baseY: -0.92,
        hoverAmt: 0,
      });
    });
  }

  public setHoveredObject(id: string | null) {
    this.hoveredObjectId = id;
  }

  public setSelectedObject(id: string | null) {
    this.selectedObjectId = id;
  }

  public triggerSpeakPulse() {
    this.speakBounceTimer = 0.85;
  }

  public celebrate(isCorrect: boolean) {
    if (isCorrect) {
      this.celebrateTimer = 1.1;
      this.vfx.spawnBurst(
        new THREE.Vector3(0.45, 1.3, 0.3),
        [PALETTE.meadow, PALETTE.gold, PALETTE.skyBlue, PALETTE.coral],
        42,
        5.8
      );
    } else {
      this.mistakeTimer = 0.55;
      this.vfx.spawnBurst(new THREE.Vector3(0.45, 1.1, 0.3), [PALETTE.crimson, PALETTE.coral], 16, 3.0);
    }
  }

  public getPickables(): THREE.Object3D[] {
    return this.pickables;
  }

  private clearStage() {
    this.pickables = [];
    this.hourHandPivot = null;
    this.minuteHandPivot = null;
    this.liquidMesh = null;
    this.liquidTopDisc = null;
    this.shapeSlots = [];
    this.hoveredObjectId = null;
    this.selectedObjectId = null;
    while (this.stageGroup.children.length > 0) {
      const c = this.stageGroup.children[0];
      this.stageGroup.remove(c);
      disposeObjectTree(c);
    }
  }

  public update(dt: number, elapsed: number, reducedMotion: boolean) {
    const m = reducedMotion ? 0.15 : 1;

    // Mascot lively reactions
    if (this.celebrateTimer > 0) {
      this.celebrateTimer = Math.max(0, this.celebrateTimer - dt);
      const hop = Math.abs(Math.sin(this.celebrateTimer * Math.PI * 3)) * 0.55;
      this.explorer.body.position.y = hop;
      this.explorer.leftWing.rotation.z = Math.sin(this.celebrateTimer * 24) * 0.85;
      this.explorer.rightWing.rotation.z = -Math.sin(this.celebrateTimer * 24) * 0.85;
    } else if (this.speakBounceTimer > 0) {
      this.speakBounceTimer = Math.max(0, this.speakBounceTimer - dt);
      this.explorer.body.position.y = Math.abs(Math.sin(this.speakBounceTimer * 14)) * 0.16;
      this.explorer.leftWing.rotation.z = Math.sin(this.speakBounceTimer * 18) * 0.45;
      this.explorer.rightWing.rotation.z = -Math.sin(this.speakBounceTimer * 18) * 0.45;
    } else {
      this.explorer.body.position.y = Math.sin(elapsed * 2.4 * m) * 0.05;
      this.explorer.leftWing.rotation.z = Math.sin(elapsed * 3 * m) * 0.16;
      this.explorer.rightWing.rotation.z = -Math.sin(elapsed * 3 * m) * 0.16;
    }

    if (this.mistakeTimer > 0) {
      this.mistakeTimer = Math.max(0, this.mistakeTimer - dt);
      this.explorer.head.rotation.z = Math.sin(this.mistakeTimer * 26) * 0.22;
    } else {
      this.explorer.head.rotation.z *= 0.86;
    }
    this.explorer.crest.rotation.y = elapsed * 1.4 * m;

    // Smooth 3D Clock hand interpolation
    if (this.hourHandPivot && this.minuteHandPivot) {
      const k = Math.min(1, dt * 11);
      this.currentHourAngle += (this.targetHourAngle - this.currentHourAngle) * k;
      this.currentMinAngle += (this.targetMinAngle - this.currentMinAngle) * k;
      this.hourHandPivot.rotation.z = this.currentHourAngle;
      this.minuteHandPivot.rotation.z = this.currentMinAngle;
    }

    // Smooth 3D Water column rise/fall inside Measuring Jug
    if (this.liquidMesh && this.liquidTopDisc) {
      this.currentLiquidFrac += (this.targetLiquidFrac - this.currentLiquidFrac) * Math.min(1, dt * 8);
      const maxWaterH = 2.82;
      const h = this.currentLiquidFrac * maxWaterH;
      if (h > 0.02) {
        this.liquidMesh.visible = true;
        this.liquidTopDisc.visible = true;
        this.liquidMesh.scale.y = h;
        this.liquidMesh.position.y = -0.74 + h / 2;
        this.liquidTopDisc.position.y = -0.74 + h + Math.sin(elapsed * 3.4 * m) * 0.015;
      } else {
        this.liquidMesh.visible = false;
        this.liquidTopDisc.visible = false;
      }
    }

    // Shape / Compare slots hover + gentle spin
    for (const s of this.shapeSlots) {
      const active = s.id === this.hoveredObjectId || s.id === this.selectedObjectId;
      s.hoverAmt += ((active ? 1 : 0) - s.hoverAmt) * Math.min(1, dt * 12);
      s.group.position.y = s.baseY + s.hoverAmt * 0.28;
      const rMat = s.ring.material as THREE.MeshStandardMaterial;
      rMat.color.setHex(s.id === this.selectedObjectId ? PALETTE.coral : active ? PALETTE.gold : PALETTE.teal);
      rMat.emissive.setHex(s.id === this.selectedObjectId ? PALETTE.coral : active ? PALETTE.gold : PALETTE.teal);
      rMat.emissiveIntensity = 0.2 + s.hoverAmt * 0.75;
      const objChild = s.group.children[2];
      if (objChild) {
        objChild.rotation.y += dt * (active ? 1.5 : 0.45) * m;
      }
    }
  }
}

// ============================================================================
// MODE 7: 3D MATH SENTENCE BUILDER SCENE (GLOWING STONE DAIS + FLYING 3D WORD BLOCKS)
// ============================================================================
export interface SentenceBlock3DState {
  uid: string;
  text: string;
  isOpener?: boolean;
  placedSlotIndex: number | null; // null = sitting in tray; 0..N-1 = placed on stone dais
}

interface Block3DRig {
  uid: string;
  mesh: THREE.Mesh;
  targetPos: THREE.Vector3;
  isPlaced: boolean;
}

export class SentenceBuilderSceneController {
  public readonly root = new THREE.Group();
  private readonly vfx: VfxSystem;
  private readonly explorer: ExplorerRig;
  private readonly dynamicGroup = new THREE.Group();
  private pickables: THREE.Object3D[] = [];
  private slotPositions: THREE.Vector3[] = [];
  private slotSockets: THREE.Mesh[] = [];
  private trayPositions: THREE.Vector3[] = [];
  private blocks = new Map<string, Block3DRig>();
  private hoveredUid: string | null = null;
  private celebrateTimer = 0;
  private mistakeTimer = 0;
  private currentSignature = '';

  constructor(vfx: VfxSystem) {
    this.vfx = vfx;

    // Amphitheater Floating Island
    const island = createFloatingIslandBase(6.1, 3.0, 0x57c98d, PALETTE.islandStone);
    island.position.set(0, -1.8, 0);
    this.root.add(island);

    // Sculpted Stone Sentence Dais behind slots
    const dais = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 0.36, 3.2),
      createClayMaterial(PALETTE.islandStone, { roughness: 0.7 })
    );
    dais.position.set(0.35, -1.36, -0.8);
    dais.receiveShadow = true;
    this.root.add(dais);

    // Mascot cheering on the left flank
    this.explorer = createExplorerMascot();
    this.explorer.root.position.set(-4.55, -1.45, 0.35);
    this.explorer.root.rotation.y = 0.65;
    this.explorer.root.scale.setScalar(1.18);
    this.root.add(this.explorer.root);

    this.root.add(this.dynamicGroup);
  }

  public syncState(
    slotCount: number,
    blockStates: SentenceBlock3DState[],
    highlightOpener: boolean
  ) {
    const sig = `${slotCount}|${blockStates.map((b) => `${b.uid}:${b.text}`).join(',')}|${highlightOpener}`;
    if (sig !== this.currentSignature) {
      this.rebuildLayout(slotCount, blockStates, highlightOpener);
      this.currentSignature = sig;
    }

    // Update target positions smoothly for flying block animations
    blockStates.forEach((st, idx) => {
      const rig = this.blocks.get(st.uid);
      if (!rig) return;
      if (st.placedSlotIndex !== null && this.slotPositions[st.placedSlotIndex]) {
        rig.targetPos.copy(this.slotPositions[st.placedSlotIndex]).add(new THREE.Vector3(0, 0.42, 0.1));
        rig.isPlaced = true;
      } else if (this.trayPositions[idx]) {
        rig.targetPos.copy(this.trayPositions[idx]);
        rig.isPlaced = false;
      }
    });

    // Update socket glow based on occupancy
    const occupied = new Set(
      blockStates.map((b) => b.placedSlotIndex).filter((x): x is number => x !== null)
    );
    this.slotSockets.forEach((sock, i) => {
      const mat = sock.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = occupied.has(i) ? 0.65 : i === 0 && highlightOpener ? 0.48 : 0.18;
    });
  }

  private rebuildLayout(
    slotCount: number,
    blockStates: SentenceBlock3DState[],
    highlightOpener: boolean
  ) {
    this.pickables = [];
    this.slotPositions = [];
    this.slotSockets = [];
    this.trayPositions = [];
    this.blocks.clear();

    while (this.dynamicGroup.children.length > 0) {
      const c = this.dynamicGroup.children[0];
      this.dynamicGroup.remove(c);
      disposeObjectTree(c);
    }

    const centerX = 0.4;
    // Arrange stone target sockets in 1 row (<= 6 slots) or 2 tidy rows (7..12 slots)
    const maxPerRow = slotCount <= 6 ? slotCount : Math.ceil(slotCount / 2);
    const rows = Math.ceil(slotCount / maxPerRow);
    const spacingX = Math.min(1.62, 8.8 / Math.max(1, maxPerRow));

    for (let i = 0; i < slotCount; i++) {
      const row = Math.floor(i / maxPerRow);
      const col = i % maxPerRow;
      const itemsInRow = row === rows - 1 ? slotCount - row * maxPerRow : maxPerRow;
      const x = centerX + (col - (itemsInRow - 1) / 2) * spacingX;
      const y = rows === 1 ? 1.45 : row === 0 ? 2.18 : 0.96;
      const z = rows === 1 ? -0.9 : row === 0 ? -1.3 : -0.65;

      const pos = new THREE.Vector3(x, y, z);
      this.slotPositions.push(pos);

      // Glowing Stone Socket Tile
      const isOpenerSlot = i === 0 && highlightOpener;
      const socket = new THREE.Mesh(
        new THREE.BoxGeometry(spacingX * 0.88, 0.22, 0.85),
        createClayMaterial(isOpenerSlot ? PALETTE.coral : PALETTE.teal, {
          roughness: 0.4,
          emissive: isOpenerSlot ? PALETTE.coral : PALETTE.skyBlue,
          emissiveIntensity: isOpenerSlot ? 0.45 : 0.2,
        })
      );
      socket.position.copy(pos);
      socket.receiveShadow = true;
      this.dynamicGroup.add(socket);
      this.slotSockets.push(socket);
    }

    // Tray positions along foreground shelf (2 neat rows if > 6 blocks)
    const totalBlocks = blockStates.length;
    const trayCols = totalBlocks <= 6 ? totalBlocks : Math.ceil(totalBlocks / 2);
    const trayRows = Math.ceil(totalBlocks / trayCols);
    const trayStepX = Math.min(1.62, 9.0 / Math.max(1, trayCols));

    const edgeMat = createClayMaterial(PALETTE.creamClay, { roughness: 0.5 });

    blockStates.forEach((st, idx) => {
      const row = Math.floor(idx / trayCols);
      const col = idx % trayCols;
      const itemsInRow = row === trayRows - 1 ? totalBlocks - row * trayCols : trayCols;
      const tx = centerX + (col - (itemsInRow - 1) / 2) * trayStepX;
      const ty = trayRows === 1 ? -0.35 : row === 0 ? -0.05 : -0.95;
      const tz = trayRows === 1 ? 1.1 : row === 0 ? 0.9 : 1.55;
      const trayPos = new THREE.Vector3(tx, ty, tz);
      this.trayPositions.push(trayPos);

      // Sculpted 3D Clay Word Block with crisp high-DPI text face
      const isOpener = Boolean(st.isOpener && highlightOpener);
      const faceTex = createBadgeTexture({
        title: st.text,
        bgColor: isOpener ? '#fff2eb' : '#fffdf7',
        borderColor: isOpener ? '#f2643d' : '#0d8291',
        textColor: '#17304f',
        opaqueFill: '#fff8ec',
        width: 320,
        height: 180,
      });
      const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.44 });
      const blockW = Math.min(1.46, spacingX * 0.86);
      const blockH = 0.72;
      const blockMesh = new THREE.Mesh(
        new THREE.BoxGeometry(blockW, blockH, 0.34),
        [edgeMat, edgeMat, edgeMat, edgeMat, faceMat, faceMat]
      );
      blockMesh.position.copy(trayPos);
      blockMesh.castShadow = true;
      blockMesh.receiveShadow = true;
      blockMesh.userData = { sentenceBlockUid: st.uid };
      this.dynamicGroup.add(blockMesh);
      this.pickables.push(blockMesh);

      this.blocks.set(st.uid, {
        uid: st.uid,
        mesh: blockMesh,
        targetPos: trayPos.clone(),
        isPlaced: false,
      });
    });
  }

  public setHoveredBlock(uid: string | null) {
    this.hoveredUid = uid;
  }

  public celebrate(isCorrect: boolean) {
    if (isCorrect) {
      this.celebrateTimer = 1.2;
      // Burst sparks along the completed stone dais!
      this.slotPositions.forEach((p, idx) => {
        if (idx % 2 === 0 || idx === this.slotPositions.length - 1) {
          this.vfx.spawnBurst(
            p.clone().add(new THREE.Vector3(0, 0.55, 0.2)),
            [PALETTE.gold, PALETTE.meadow, PALETTE.coral],
            18,
            4.8
          );
        }
      });
    } else {
      this.mistakeTimer = 0.5;
      this.vfx.spawnBurst(new THREE.Vector3(0.4, 1.4, 0), [PALETTE.crimson, PALETTE.coral], 18, 3.2);
    }
  }

  public getPickables(): THREE.Object3D[] {
    return this.pickables;
  }

  public update(dt: number, elapsed: number, reducedMotion: boolean) {
    const m = reducedMotion ? 0.15 : 1;

    // Smooth flight of every 3D word block toward its slot or tray spot
    const k = Math.min(1, dt * 12);
    for (const rig of this.blocks.values()) {
      const hoverLift = rig.uid === this.hoveredUid ? 0.16 : 0;
      const goalY = rig.targetPos.y + hoverLift;
      rig.mesh.position.x += (rig.targetPos.x - rig.mesh.position.x) * k;
      rig.mesh.position.y += (goalY - rig.mesh.position.y) * k;
      rig.mesh.position.z += (rig.targetPos.z - rig.mesh.position.z) * k;
      const targetScale = rig.uid === this.hoveredUid ? 1.07 : 1.0;
      rig.mesh.scale.setScalar(
        rig.mesh.scale.x + (targetScale - rig.mesh.scale.x) * k
      );
    }

    // Mascot animations
    if (this.celebrateTimer > 0) {
      this.celebrateTimer = Math.max(0, this.celebrateTimer - dt);
      this.explorer.body.position.y = Math.abs(Math.sin(this.celebrateTimer * Math.PI * 3)) * 0.58;
      this.explorer.leftWing.rotation.z = Math.sin(this.celebrateTimer * 24) * 0.85;
      this.explorer.rightWing.rotation.z = -Math.sin(this.celebrateTimer * 24) * 0.85;
    } else {
      this.explorer.body.position.y = Math.sin(elapsed * 2.5 * m) * 0.05;
      this.explorer.leftWing.rotation.z = Math.sin(elapsed * 3.0 * m) * 0.16;
      this.explorer.rightWing.rotation.z = -Math.sin(elapsed * 3.0 * m) * 0.16;
    }

    if (this.mistakeTimer > 0) {
      this.mistakeTimer = Math.max(0, this.mistakeTimer - dt);
      this.explorer.head.rotation.z = Math.sin(this.mistakeTimer * 28) * 0.22;
    } else {
      this.explorer.head.rotation.z *= 0.86;
    }
    this.explorer.crest.rotation.y = elapsed * 1.4 * m;
  }
}
