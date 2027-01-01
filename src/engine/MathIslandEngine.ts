import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { GameModeId, ListenLabTask, Mode5Question, VisualCueType } from '../types/game';
import { disposeObjectTree } from './materialKit';
import { SkyWorld } from './skyWorld';
import { VfxSystem } from './vfxSystem';
import { HubSceneController } from './hubScene';
import {
  CategorySorterSceneController,
  ChartProbSceneController,
  FallingWordsSceneController,
  FillBlankSceneController,
  type FallingOrbDescriptor,
  type MemoryCard3DState,
  VisualMatchSceneController,
} from './gameScenes';
import {
  ListenLabSceneController,
  type SentenceBlock3DState,
  SentenceBuilderSceneController,
} from './extraScenes';

export interface EngineCallbacks {
  onSelectHubIsland?: (mode: Exclude<GameModeId, 'hub'>) => void;
  onHoverHubIsland?: (mode: Exclude<GameModeId, 'hub'> | null) => void;
  onClickMemoryCard?: (cardUid: string) => void;
  onClickSorterGate?: (gateIndex: number) => void;
  onClickLabObject?: (objectId: string) => void;
  onDialClockMinute?: (minute: number) => void;
  onClickSentenceBlock?: (blockUid: string) => void;
}

export interface EngineDiagnostics {
  mode: GameModeId;
  fps: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  pixelRatio: number;
  reducedMotion: boolean;
}

export class MathIslandEngine {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly timer: THREE.Timer;
  private readonly skyWorld: SkyWorld;
  private readonly vfx: VfxSystem;
  private readonly pmremTarget: THREE.WebGLRenderTarget;
  private readonly modeRoot = new THREE.Group();

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };

  private activeMode: GameModeId = 'hub';
  private reducedMotion = false;
  private interactionPaused = false;
  private callbacks: EngineCallbacks = {};

  // Active mode controllers (only 1 mounted at a time -> minimal memory!)
  private hubCtrl: HubSceneController | null = null;
  private fillCtrl: FillBlankSceneController | null = null;
  private fallingCtrl: FallingWordsSceneController | null = null;
  private matchCtrl: VisualMatchSceneController | null = null;
  private sorterCtrl: CategorySorterSceneController | null = null;
  private chartCtrl: ChartProbSceneController | null = null;
  private listenCtrl: ListenLabSceneController | null = null;
  private builderCtrl: SentenceBuilderSceneController | null = null;

  // Smooth camera glide target
  private camGoalPos = new THREE.Vector3(0, 9.2, 14.8);
  private camGoalTarget = new THREE.Vector3(0, 0.5, 0);
  private camLerpRemaining = 0;

  // FPS measurement
  private frameAccum = 0;
  private timeAccum = 0;
  private measuredFps = 60;

  constructor(container: HTMLElement, callbacks: EngineCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    const isMobile = window.innerWidth < 768;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // Soft studio IBL via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmremTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.pmremTarget.texture;
    this.scene.environmentIntensity = 0.42;
    pmrem.dispose();

    const aspect =
      (container.clientWidth || window.innerWidth) /
      Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(46, aspect, 0.1, 180);
    this.camera.position.copy(this.camGoalPos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 24;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.minPolarAngle = Math.PI * 0.15;
    this.controls.target.copy(this.camGoalTarget);

    this.skyWorld = new SkyWorld(this.scene);
    this.vfx = new VfxSystem();
    this.scene.add(this.vfx.group);
    this.scene.add(this.modeRoot);

    this.timer = new THREE.Timer();
    this.timer.connect(document);

    this.bindEvents();
    this.setMode('hub');
    this.renderer.setAnimationLoop(this.tick);
  }

  public updateCallbacks(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
  }

  public setReducedMotion(on: boolean) {
    this.reducedMotion = on;
    this.vfx.setReducedMotion(on);
  }

  public setInteractionPaused(paused: boolean) {
    this.interactionPaused = paused;
    if (paused) {
      this.controls.enabled = false;
      this.renderer.domElement.style.cursor = 'default';
    } else {
      this.controls.enabled =
        this.activeMode === 'hub' || this.activeMode === 'chart-prob-tf';
    }
  }

  public setMode(mode: GameModeId, opts?: { bridgeSteps?: number }) {
    this.activeMode = mode;
    this.clearCurrentMode();

    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const aspect = w / h;
    const isNarrow = aspect < 1.15;

    switch (mode) {
      case 'hub': {
        this.hubCtrl = new HubSceneController();
        this.modeRoot.add(this.hubCtrl.root);
        this.controls.enabled = !this.interactionPaused;
        this.controls.minDistance = 10;
        this.controls.maxDistance = 30;
        this.flyCamera(
          new THREE.Vector3(0, isNarrow ? 14.5 : 10.6, isNarrow ? 26.2 : 18.0),
          new THREE.Vector3(0, 0.25, 0)
        );
        break;
      }
      case 'fill-blank': {
        this.fillCtrl = new FillBlankSceneController(this.vfx, opts?.bridgeSteps ?? 8);
        this.modeRoot.add(this.fillCtrl.root);
        this.controls.enabled = false;
        this.flyCamera(
          new THREE.Vector3(0, 3.8, isNarrow ? 16.5 : 13.0),
          new THREE.Vector3(0, -1.2, 0)
        );
        break;
      }
      case 'falling-words': {
        this.fallingCtrl = new FallingWordsSceneController(this.vfx);
        this.modeRoot.add(this.fallingCtrl.root);
        this.controls.enabled = false;
        this.flyCamera(new THREE.Vector3(0, 0.8, isNarrow ? 14.5 : 11.8), new THREE.Vector3(0, 0.4, 0));
        break;
      }
      case 'visual-match': {
        this.matchCtrl = new VisualMatchSceneController(this.vfx);
        this.modeRoot.add(this.matchCtrl.root);
        this.controls.enabled = false;
        this.flyCamera(new THREE.Vector3(0, 0.4, isNarrow ? 14.2 : 11.2), new THREE.Vector3(0, 0.1, 0));
        break;
      }
      case 'category-sorter': {
        this.sorterCtrl = new CategorySorterSceneController(this.vfx);
        this.modeRoot.add(this.sorterCtrl.root);
        this.controls.enabled = false;
        this.flyCamera(new THREE.Vector3(0, 3.4, isNarrow ? 13.4 : 10.6), new THREE.Vector3(0, -0.4, -0.4));
        break;
      }
      case 'chart-prob-tf': {
        this.chartCtrl = new ChartProbSceneController(this.vfx);
        this.modeRoot.add(this.chartCtrl.root);
        this.controls.enabled = true;
        this.controls.minDistance = 6;
        this.controls.maxDistance = 14;
        this.flyCamera(new THREE.Vector3(0, 2.5, isNarrow ? 11.8 : 9.4), new THREE.Vector3(0, -0.4, 0));
        break;
      }
      case 'listen-lab': {
        this.listenCtrl = new ListenLabSceneController(this.vfx);
        this.modeRoot.add(this.listenCtrl.root);
        this.controls.enabled = false;
        this.flyCamera(new THREE.Vector3(0, 2.0, isNarrow ? 13.6 : 10.9), new THREE.Vector3(0, -0.65, 0));
        break;
      }
      case 'sentence-builder': {
        this.builderCtrl = new SentenceBuilderSceneController(this.vfx);
        this.modeRoot.add(this.builderCtrl.root);
        this.controls.enabled = false;
        this.flyCamera(new THREE.Vector3(0, 2.5, isNarrow ? 14.5 : 11.4), new THREE.Vector3(0.2, -0.2, 0));
        break;
      }
    }
  }

  private flyCamera(pos: THREE.Vector3, target: THREE.Vector3) {
    this.camGoalPos.copy(pos);
    this.camGoalTarget.copy(target);
    this.camLerpRemaining = this.reducedMotion ? 0.01 : 0.75;
    if (this.reducedMotion) {
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this.camera.lookAt(target);
    }
  }

  // --- Mode-specific API hooks for React gameplay controllers ---

  public advanceFillBridge(builtCount: number) {
    this.fillCtrl?.advanceBridge(builtCount);
  }

  public triggerFillMistake() {
    this.fillCtrl?.triggerMistake();
  }

  public syncFallingOrbs(orbs: FallingOrbDescriptor[]) {
    this.fallingCtrl?.syncOrbs(orbs);
  }

  public shatterFallingOrb(uid: string) {
    this.fallingCtrl?.shatterOrb(uid);
  }

  public setVisualMatchOpenModel(cue: VisualCueType, title?: string, subLabel?: string) {
    if (!this.matchCtrl) return;
    this.controls.enabled = true;
    this.controls.minDistance = 5;
    this.controls.maxDistance = 12;
    this.flyCamera(new THREE.Vector3(0, 2.1, 7.8), new THREE.Vector3(0, 0.25, 0));
    this.matchCtrl.setOpenMatchModel(cue, title, subLabel);
  }

  public setVisualMatchMemoryCards(cards: MemoryCard3DState[]) {
    if (!this.matchCtrl) return;
    this.controls.enabled = false;
    const isNarrow = window.innerWidth < 820;
    const dist = cards.length > 12 ? (isNarrow ? 17.2 : 13.8) : isNarrow ? 15.2 : 12.5;
    this.flyCamera(new THREE.Vector3(0, 0.45, dist), new THREE.Vector3(0, 0.25, 0));
    this.matchCtrl.setMemoryCards(cards);
  }

  public celebrateVisualMatch() {
    this.matchCtrl?.triggerCelebration();
  }

  public setSorterGates(labels: { title: string; subtitle: string; colorHex: string }[]) {
    this.sorterCtrl?.setGateLabels(labels);
  }

  public setSorterWord(word: string, subtitle?: string) {
    this.sorterCtrl?.setActiveWord(word, subtitle);
  }

  public launchSorterCard(gateIndex: number, isCorrect: boolean) {
    this.sorterCtrl?.launchToGate(gateIndex, isCorrect);
  }

  public setChartProbQuestion(q: Mode5Question) {
    this.chartCtrl?.setQuestion(q);
  }

  public celebrateChartProb(isCorrect: boolean) {
    this.chartCtrl?.celebrate(isCorrect);
  }

  // --- Mode 6: Listen & Act 3D Lab Hooks ---
  public setListenLabTask(task: ListenLabTask) {
    this.listenCtrl?.setTask(task);
  }

  public setListenLabClock(hour: number, minute: number) {
    this.listenCtrl?.setClockTime(hour, minute);
  }

  public setListenLabLiquid(ml: number) {
    this.listenCtrl?.setLiquidMl(ml);
  }

  public setListenLabSelectedObject(id: string | null) {
    this.listenCtrl?.setSelectedObject(id);
  }

  public pulseListenLabSpeak() {
    this.listenCtrl?.triggerSpeakPulse();
  }

  public celebrateListenLab(isCorrect: boolean) {
    this.listenCtrl?.celebrate(isCorrect);
  }

  // --- Mode 7: 3D Math Sentence Builder Hooks ---
  public syncSentenceBuilder(
    slotCount: number,
    blocks: SentenceBlock3DState[],
    highlightOpener: boolean
  ) {
    this.builderCtrl?.syncState(slotCount, blocks, highlightOpener);
  }

  public celebrateSentenceBuilder(isCorrect: boolean) {
    this.builderCtrl?.celebrate(isCorrect);
  }

  private clearCurrentMode() {
    this.hubCtrl = null;
    this.fillCtrl = null;
    this.fallingCtrl = null;
    this.matchCtrl = null;
    this.sorterCtrl = null;
    this.chartCtrl = null;
    this.listenCtrl = null;
    this.builderCtrl = null;

    while (this.modeRoot.children.length > 0) {
      const child = this.modeRoot.children[0];
      this.modeRoot.remove(child);
      disposeObjectTree(child);
    }
  }

  private updatePointerNDC(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(
      ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
    );
  }

  private handlePointerMove = (e: PointerEvent) => {
    if (this.interactionPaused) return;
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    if (this.hubCtrl) {
      const hits = this.raycaster.intersectObjects(this.hubCtrl.getPickables(), false);
      const id = (hits[0]?.object.userData?.islandId as Exclude<GameModeId, 'hub'> | undefined) ?? null;
      if (id !== this.hubCtrl.getHovered()) {
        this.hubCtrl.setHovered(id);
        this.renderer.domElement.style.cursor = id ? 'pointer' : 'grab';
        this.callbacks.onHoverHubIsland?.(id);
      }
      return;
    }

    if (this.matchCtrl) {
      const pickables = this.matchCtrl.getPickables();
      if (pickables.length > 0) {
        const hits = this.raycaster.intersectObjects(pickables, false);
        const uid = (hits[0]?.object.userData?.cardUid as string | undefined) ?? null;
        this.matchCtrl.setHoveredCard(uid);
        this.renderer.domElement.style.cursor = uid ? 'pointer' : 'default';
      }
      return;
    }

    if (this.sorterCtrl) {
      const hits = this.raycaster.intersectObjects(this.sorterCtrl.getPickables(), false);
      this.renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'default';
      return;
    }

    if (this.listenCtrl) {
      const hits = this.raycaster.intersectObjects(this.listenCtrl.getPickables(), false);
      const objId = (hits[0]?.object.userData?.labObjectId as string | undefined) ?? null;
      const isDial = Boolean(hits[0]?.object.userData?.labClockDial);
      this.listenCtrl.setHoveredObject(objId);
      this.renderer.domElement.style.cursor = objId || isDial ? 'pointer' : 'default';
      return;
    }

    if (this.builderCtrl) {
      const hits = this.raycaster.intersectObjects(this.builderCtrl.getPickables(), false);
      const uid = (hits[0]?.object.userData?.sentenceBlockUid as string | undefined) ?? null;
      this.builderCtrl.setHoveredBlock(uid);
      this.renderer.domElement.style.cursor = uid ? 'pointer' : 'default';
      return;
    }

    this.renderer.domElement.style.cursor = this.controls.enabled ? 'grab' : 'default';
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (this.interactionPaused) return;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 8) return; // Was an orbit drag, not a tap/click

    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    if (this.hubCtrl) {
      const hits = this.raycaster.intersectObjects(this.hubCtrl.getPickables(), false);
      const id = hits[0]?.object.userData?.islandId as Exclude<GameModeId, 'hub'> | undefined;
      if (id) {
        this.callbacks.onSelectHubIsland?.(id);
      }
      return;
    }

    if (this.matchCtrl) {
      const pickables = this.matchCtrl.getPickables();
      if (pickables.length > 0) {
        const hits = this.raycaster.intersectObjects(pickables, false);
        const uid = hits[0]?.object.userData?.cardUid as string | undefined;
        if (uid) {
          this.callbacks.onClickMemoryCard?.(uid);
        }
      }
      return;
    }

    if (this.sorterCtrl) {
      const hits = this.raycaster.intersectObjects(this.sorterCtrl.getPickables(), false);
      const gateIdx = hits[0]?.object.userData?.gateIndex as number | undefined;
      if (typeof gateIdx === 'number') {
        this.callbacks.onClickSorterGate?.(gateIdx);
      }
      return;
    }

    if (this.listenCtrl) {
      const hits = this.raycaster.intersectObjects(this.listenCtrl.getPickables(), false);
      const hit = hits[0];
      if (!hit) return;
      const objId = hit.object.userData?.labObjectId as string | undefined;
      if (objId) {
        this.callbacks.onClickLabObject?.(objId);
        return;
      }
      if (hit.object.userData?.labClockDial) {
        // Convert local click on 3D clock face into nearest 15-minute increment (0, 15, 30, 45)
        const localPt = hit.object.worldToLocal(hit.point.clone());
        let angle = Math.atan2(localPt.x, localPt.y); // 0 at 12 o'clock, clockwise positive
        if (angle < 0) angle += Math.PI * 2;
        const quarter = Math.round((angle / (Math.PI * 2)) * 4) % 4;
        this.callbacks.onDialClockMinute?.(quarter * 15);
      }
      return;
    }

    if (this.builderCtrl) {
      const hits = this.raycaster.intersectObjects(this.builderCtrl.getPickables(), false);
      const uid = hits[0]?.object.userData?.sentenceBlockUid as string | undefined;
      if (uid) {
        this.callbacks.onClickSentenceBlock?.(uid);
      }
    }
  };

  private handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const isMobile = w < 768;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    this.renderer.setSize(w, h);
    if (this.activeMode === 'hub') {
      const isNarrow = w / h < 1.15;
      this.flyCamera(
        new THREE.Vector3(0, isNarrow ? 14.5 : 10.6, isNarrow ? 26.2 : 18.0),
        new THREE.Vector3(0, 0.25, 0)
      );
    }
  };

  private bindEvents() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('resize', this.handleResize);
  }

  private tick = () => {
    this.timer.update();
    const dt = Math.min(0.05, this.timer.getDelta());
    const elapsed = this.timer.getElapsed();

    // Smooth camera transition
    if (this.camLerpRemaining > 0) {
      this.camLerpRemaining = Math.max(0, this.camLerpRemaining - dt);
      const alpha = Math.min(1, dt * 6.5);
      this.camera.position.lerp(this.camGoalPos, alpha);
      this.controls.target.lerp(this.camGoalTarget, alpha);
      if (!this.controls.enabled) {
        this.camera.lookAt(this.controls.target);
      }
    }

    if (this.controls.enabled) {
      this.controls.update(dt);
    }

    this.skyWorld.update(elapsed, this.reducedMotion);
    this.vfx.update(dt);

    this.hubCtrl?.update(dt, elapsed, this.reducedMotion);
    this.fillCtrl?.update(dt, elapsed, this.reducedMotion);
    this.fallingCtrl?.update(dt, elapsed, this.reducedMotion);
    this.matchCtrl?.update(dt, elapsed, this.reducedMotion);
    this.sorterCtrl?.update(dt, elapsed, this.reducedMotion);
    this.chartCtrl?.update(dt, elapsed, this.reducedMotion);
    this.listenCtrl?.update(dt, elapsed, this.reducedMotion);
    this.builderCtrl?.update(dt, elapsed, this.reducedMotion);

    this.renderer.render(this.scene, this.camera);

    // Update lightweight diagnostics once per second
    this.frameAccum++;
    this.timeAccum += dt;
    if (this.timeAccum >= 0.75) {
      this.measuredFps = Math.round(this.frameAccum / this.timeAccum);
      this.frameAccum = 0;
      this.timeAccum = 0;
      const diag: EngineDiagnostics = {
        mode: this.activeMode,
        fps: this.measuredFps,
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        geometries: this.renderer.info.memory.geometries,
        textures: this.renderer.info.memory.textures,
        pixelRatio: this.renderer.getPixelRatio(),
        reducedMotion: this.reducedMotion,
      };
      (window as unknown as { __MATH_ISLAND_DIAGNOSTICS__?: EngineDiagnostics }).__MATH_ISLAND_DIAGNOSTICS__ =
        diag;
      this.container.dataset.diagnostics = JSON.stringify(diag);
    }
  };

  public dispose() {
    this.renderer.setAnimationLoop(null);
    this.timer.dispose();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('resize', this.handleResize);

    this.clearCurrentMode();
    this.skyWorld.dispose();
    this.vfx.dispose();
    this.pmremTarget.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
