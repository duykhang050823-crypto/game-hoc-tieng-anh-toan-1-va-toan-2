import * as THREE from 'three';
import type { VisualCueType } from '../types/game';
import {
  createClayMaterial,
  createCrystalMaterial,
  createGlassJarMaterial,
  createMathVisualCardTexture,
  PALETTE,
} from './materialKit';

/**
 * Authored Procedural 3D Models:
 * - Stylized Floating Island Bases (faceted tapered clay cliffs + beveled lush grass caps)
 * - Friendly Math Explorer Mascot (articulated Owl-Bot with scholar cap & animated wings)
 * - Complete 3D Dual-Coding Library for Primary Math Shapes, Solids, Tools & Symbols
 */

export function createFloatingIslandBase(
  radius: number,
  depth: number,
  topColor = PALETTE.grassTop,
  cliffColor = PALETTE.islandStone
): THREE.Group {
  const group = new THREE.Group();

  // Sculpted faceted rocky underside
  const undersideGeo = new THREE.ConeGeometry(radius * 0.96, depth, 9, 3);
  const pos = undersideGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const angle = Math.atan2(z, x);
    const wobble = 1 + 0.08 * Math.sin(angle * 3 + y * 1.4) + 0.05 * Math.cos(angle * 5);
    if (y < depth * 0.45) {
      pos.setX(i, x * wobble);
      pos.setZ(i, z * wobble);
    }
  }
  undersideGeo.computeVertexNormals();

  const cliffMat = createClayMaterial(cliffColor, { roughness: 0.78 });
  const cliff = new THREE.Mesh(undersideGeo, cliffMat);
  cliff.rotation.x = Math.PI;
  cliff.position.y = -depth * 0.5 - 0.16;
  cliff.castShadow = true;
  cliff.receiveShadow = true;
  group.add(cliff);

  // Mid clay stratum rim
  const rimGeo = new THREE.CylinderGeometry(radius * 1.02, radius * 0.93, 0.36, 18);
  const rimMat = createClayMaterial(PALETTE.islandClayDark, { roughness: 0.74 });
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.position.y = -0.18;
  rim.receiveShadow = true;
  rim.castShadow = true;
  group.add(rim);

  // Plush beveled grass plateau top
  const capGeo = new THREE.CylinderGeometry(radius * 0.98, radius * 1.04, 0.28, 22);
  const capMat = createClayMaterial(topColor, { roughness: 0.68 });
  const cap = new THREE.Mesh(capGeo, capMat);
  cap.position.y = 0.08;
  cap.receiveShadow = true;
  cap.castShadow = true;
  group.add(cap);

  return group;
}

/**
 * Stylized Clay Math Explorer Mascot (named pivots for lively animation!)
 */
export interface ExplorerRig {
  root: THREE.Group;
  body: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  head: THREE.Group;
  crest: THREE.Mesh;
}

export function createExplorerMascot(): ExplorerRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Soft contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.52, 20),
    new THREE.MeshBasicMaterial({
      color: 0x17304f,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  // Feet
  const footMat = createClayMaterial(PALETTE.gold, { roughness: 0.5 });
  const footGeo = new THREE.CapsuleGeometry(0.11, 0.12, 6, 10);
  [-0.18, 0.18].forEach((x) => {
    const foot = new THREE.Mesh(footGeo, footMat);
    foot.rotation.z = Math.PI / 2;
    foot.position.set(x, 0.12, 0.05);
    foot.castShadow = true;
    body.add(foot);
  });

  // Rounded clay torso (teal explorer tunic)
  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.38, 0.34, 10, 18),
    createClayMaterial(PALETTE.teal, { roughness: 0.52 })
  );
  torso.position.y = 0.58;
  torso.castShadow = true;
  body.add(torso);

  // Cream belly apron
  const belly = new THREE.Mesh(
    new THREE.SphereGeometry(0.31, 16, 14),
    createClayMaterial(PALETTE.creamClay, { roughness: 0.55 })
  );
  belly.scale.set(0.95, 0.95, 0.52);
  belly.position.set(0, 0.54, 0.25);
  body.add(belly);

  // Coral backpack scarf
  const scarf = new THREE.Mesh(
    new THREE.TorusGeometry(0.34, 0.085, 10, 20),
    createClayMaterial(PALETTE.coral, { roughness: 0.55 })
  );
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.85;
  scarf.castShadow = true;
  body.add(scarf);

  // Articulated Wings
  const wingGeo = new THREE.CapsuleGeometry(0.12, 0.26, 8, 12);
  const wingMat = createClayMaterial(0x169aa8, { roughness: 0.52 });

  const leftWing = new THREE.Group();
  leftWing.position.set(-0.42, 0.72, 0);
  const lwMesh = new THREE.Mesh(wingGeo, wingMat);
  lwMesh.position.set(-0.08, -0.1, 0);
  lwMesh.rotation.z = 0.38;
  lwMesh.castShadow = true;
  leftWing.add(lwMesh);
  body.add(leftWing);

  const rightWing = new THREE.Group();
  rightWing.position.set(0.42, 0.72, 0);
  const rwMesh = new THREE.Mesh(wingGeo, wingMat);
  rwMesh.position.set(0.08, -0.1, 0);
  rwMesh.rotation.z = -0.38;
  rwMesh.castShadow = true;
  rightWing.add(rwMesh);
  body.add(rightWing);

  // Head group
  const head = new THREE.Group();
  head.position.set(0, 1.12, 0);
  body.add(head);

  const headMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 20, 16),
    createClayMaterial(PALETTE.creamClay, { roughness: 0.48 })
  );
  headMesh.castShadow = true;
  head.add(headMesh);

  // Friendly eyes + blush cheeks + beak
  const eyeMat = createClayMaterial(PALETTE.slateInk, { roughness: 0.2 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  [-0.14, 0.14].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), eyeMat);
    eye.position.set(ex, 0.04, 0.31);
    head.add(eye);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), glintMat);
    glint.position.set(ex + 0.022, 0.065, 0.365);
    head.add(glint);

    const cheek = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 10, 8),
      createClayMaterial(0xff9b85, { roughness: 0.6 })
    );
    cheek.scale.set(1.2, 0.7, 0.4);
    cheek.position.set(ex * 1.55, -0.05, 0.29);
    head.add(cheek);
  });

  const beak = new THREE.Mesh(
    new THREE.ConeGeometry(0.07, 0.15, 8),
    createClayMaterial(PALETTE.gold, { roughness: 0.45 })
  );
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, -0.02, 0.38);
  head.add(beak);

  // Explorer Scholar Beret + Golden Star Crest
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.39, 0.11, 18),
    createClayMaterial(PALETTE.coral, { roughness: 0.55 })
  );
  cap.position.set(0, 0.32, -0.02);
  cap.rotation.x = -0.12;
  cap.castShadow = true;
  head.add(cap);

  const crest = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.11, 0),
    createCrystalMaterial(PALETTE.gold, 0.45)
  );
  crest.position.set(0, 0.5, -0.04);
  head.add(crest);

  return { root, body, leftWing, rightWing, head, crest };
}

/**
 * Creates a sculpted 3D Dual-Coding visual model for any primary math concept.
 * All models fit comfortably inside a ~1.5-unit sphere centered at (0,0,0).
 */
export function createMathVisualMesh(
  cue: VisualCueType,
  accentColor?: number,
  subLabel?: string
): THREE.Group {
  const g = new THREE.Group();
  const extrudeOpts: THREE.ExtrudeGeometryOptions = {
    depth: 0.26,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 4,
  };

  const primaryColor =
    accentColor ??
    ({
      cube: PALETTE.coral,
      rectangular_prism: PALETTE.teal,
      sphere: PALETTE.skyBlue,
      circle: PALETTE.coral,
      semicircle: PALETTE.gold,
      triangle: PALETTE.meadow,
      square: PALETTE.teal,
      rectangle: PALETTE.skyBlue,
      quadrilateral: PALETTE.coral,
      trapezoid: PALETTE.gold,
      oval: PALETTE.berry,
      crescent: PALETTE.gold,
      kite: PALETTE.coral,
      star: PALETTE.gold,
      heart: PALETTE.crimson,
      arrow: PALETTE.teal,
      cross: PALETTE.meadow,
      pie: PALETTE.coral,
      clock: PALETTE.teal,
      ruler: PALETTE.gold,
      beaker: PALETTE.skyBlue,
      scale: PALETTE.woodWarm,
      bar_chart: PALETTE.teal,
      prob_jar: PALETTE.skyBlue,
      plus: PALETTE.meadow,
      minus: PALETTE.coral,
      times: PALETTE.teal,
      divide: PALETTE.gold,
      equals: PALETTE.slateInk,
      greater: PALETTE.coral,
      less: PALETTE.teal,
      fraction_half: PALETTE.coral,
      fraction_third: PALETTE.teal,
      fraction_fourth: PALETTE.meadow,
      line_segment: PALETTE.teal,
      broken_lines: PALETTE.coral,
      line: PALETTE.skyBlue,
      point: PALETTE.coral,
      tally: PALETTE.woodDark,
      number: PALETTE.teal,
    }[cue] ?? PALETTE.teal);

  const mainMat = createClayMaterial(primaryColor, { roughness: 0.48 });
  const trimMat = createClayMaterial(PALETTE.creamClay, { roughness: 0.52 });
  const goldMat = createCrystalMaterial(PALETTE.gold, 0.3);

  const centerExtruded = (shape: THREE.Shape, mat: THREE.Material = mainMat) => {
    const geo = new THREE.ExtrudeGeometry(shape, extrudeOpts);
    geo.center();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };

  switch (cue) {
    case 'cube': {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 1.05), mainMat);
      box.castShadow = true;
      g.add(box);
      // Recessed crisp edge frame for tactile wooden-block look
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(1.07, 1.07, 1.07)),
        new THREE.LineBasicMaterial({ color: 0xfff8ec })
      );
      g.add(edges);
      break;
    }
    case 'rectangular_prism': {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.78, 0.88), mainMat);
      box.castShadow = true;
      g.add(box);
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(1.5, 0.8, 0.9)),
        new THREE.LineBasicMaterial({ color: 0xfff8ec })
      );
      g.add(edges);
      break;
    }
    case 'sphere': {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.66, 28, 20), mainMat);
      ball.castShadow = true;
      g.add(ball);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.67, 0.035, 10, 32), trimMat);
      ring.rotation.x = Math.PI / 2.6;
      g.add(ring);
      break;
    }
    case 'circle': {
      const s = new THREE.Shape();
      s.absarc(0, 0, 0.64, 0, Math.PI * 2, false);
      centerExtruded(s);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.035, 10, 28), trimMat);
      inner.position.z = 0.19;
      g.add(inner);
      break;
    }
    case 'semicircle': {
      const s = new THREE.Shape();
      s.absarc(0, -0.15, 0.68, 0, Math.PI, false);
      s.closePath();
      centerExtruded(s);
      break;
    }
    case 'triangle': {
      const s = new THREE.Shape();
      s.moveTo(0, 0.68);
      s.lineTo(-0.68, -0.52);
      s.lineTo(0.68, -0.52);
      s.closePath();
      centerExtruded(s);
      // 3 vertex pearls for pedagogical clarity
      [
        [0, 0.62],
        [-0.62, -0.46],
        [0.62, -0.46],
      ].forEach(([vx, vy]) => {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), goldMat);
        dot.position.set(vx, vy, 0.18);
        g.add(dot);
      });
      break;
    }
    case 'square': {
      const s = new THREE.Shape();
      s.moveTo(-0.56, -0.56);
      s.lineTo(0.56, -0.56);
      s.lineTo(0.56, 0.56);
      s.lineTo(-0.56, 0.56);
      s.closePath();
      centerExtruded(s);
      break;
    }
    case 'rectangle': {
      const s = new THREE.Shape();
      s.moveTo(-0.76, -0.44);
      s.lineTo(0.76, -0.44);
      s.lineTo(0.76, 0.44);
      s.lineTo(-0.76, 0.44);
      s.closePath();
      centerExtruded(s);
      break;
    }
    case 'quadrilateral': {
      const s = new THREE.Shape();
      s.moveTo(-0.66, -0.48);
      s.lineTo(0.68, -0.36);
      s.lineTo(0.46, 0.56);
      s.lineTo(-0.48, 0.42);
      s.closePath();
      centerExtruded(s);
      [
        [-0.66, -0.48],
        [0.68, -0.36],
        [0.46, 0.56],
        [-0.48, 0.42],
      ].forEach(([vx, vy]) => {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), goldMat);
        p.position.set(vx * 0.92, vy * 0.92, 0.18);
        g.add(p);
      });
      break;
    }
    case 'trapezoid': {
      const s = new THREE.Shape();
      s.moveTo(-0.72, -0.45);
      s.lineTo(0.72, -0.45);
      s.lineTo(0.42, 0.45);
      s.lineTo(-0.42, 0.45);
      s.closePath();
      centerExtruded(s);
      break;
    }
    case 'oval': {
      const s = new THREE.Shape();
      s.absellipse(0, 0, 0.76, 0.48, 0, Math.PI * 2, false, 0);
      centerExtruded(s);
      break;
    }
    case 'crescent': {
      const s = new THREE.Shape();
      s.absarc(0, 0, 0.68, 0.55, Math.PI * 2 - 0.55, false);
      s.absarc(0.32, 0, 0.54, Math.PI * 2 - 0.72, 0.72, true);
      s.closePath();
      centerExtruded(s);
      break;
    }
    case 'kite': {
      const s = new THREE.Shape();
      s.moveTo(0, 0.74);
      s.lineTo(0.5, 0.12);
      s.lineTo(0, -0.74);
      s.lineTo(-0.5, 0.12);
      s.closePath();
      centerExtruded(s);
      break;
    }
    case 'star': {
      const s = new THREE.Shape();
      const spikes = 5;
      for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? 0.72 : 0.32;
        const a = (i * Math.PI) / spikes + Math.PI / 2;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) s.moveTo(x, y);
        else s.lineTo(x, y);
      }
      s.closePath();
      centerExtruded(s, createCrystalMaterial(PALETTE.gold, 0.25));
      break;
    }
    case 'heart': {
      const s = new THREE.Shape();
      s.moveTo(0, -0.56);
      s.bezierCurveTo(-0.78, -0.1, -0.78, 0.64, -0.32, 0.64);
      s.bezierCurveTo(-0.1, 0.64, 0, 0.44, 0, 0.34);
      s.bezierCurveTo(0, 0.44, 0.1, 0.64, 0.32, 0.64);
      s.bezierCurveTo(0.78, 0.64, 0.78, -0.1, 0, -0.56);
      centerExtruded(s);
      break;
    }
    case 'arrow': {
      const s = new THREE.Shape();
      s.moveTo(-0.72, -0.22);
      s.lineTo(0.08, -0.22);
      s.lineTo(0.08, -0.54);
      s.lineTo(0.74, 0);
      s.lineTo(0.08, 0.54);
      s.lineTo(0.08, 0.22);
      s.lineTo(-0.72, 0.22);
      s.closePath();
      centerExtruded(s);
      break;
    }
    case 'cross': {
      const s = new THREE.Shape();
      const a = 0.22;
      const b = 0.66;
      s.moveTo(-a, b);
      s.lineTo(a, b);
      s.lineTo(a, a);
      s.lineTo(b, a);
      s.lineTo(b, -a);
      s.lineTo(a, -a);
      s.lineTo(a, -b);
      s.lineTo(-a, -b);
      s.lineTo(-a, -a);
      s.lineTo(-b, -a);
      s.lineTo(-b, a);
      s.lineTo(-a, a);
      s.closePath();
      centerExtruded(s);
      break;
    }
    case 'pie': {
      const s = new THREE.Shape();
      s.moveTo(0, 0);
      s.absarc(0, 0, 0.68, 0.35, Math.PI * 1.85, false);
      s.closePath();
      centerExtruded(s);
      break;
    }
    case 'fraction_half':
    case 'fraction_third':
    case 'fraction_fourth': {
      const parts = cue === 'fraction_half' ? 2 : cue === 'fraction_third' ? 3 : 4;
      const sliceAngle = (Math.PI * 2) / parts;
      for (let i = 0; i < parts; i++) {
        const s = new THREE.Shape();
        s.moveTo(0, 0);
        s.absarc(0, 0, 0.62, i * sliceAngle + 0.05, (i + 1) * sliceAngle - 0.05, false);
        s.closePath();
        const geo = new THREE.ExtrudeGeometry(s, { ...extrudeOpts, depth: 0.2 });
        const m = new THREE.Mesh(geo, i === 0 ? mainMat : trimMat);
        m.position.z = i === 0 ? 0.06 : -0.06;
        if (i === 0) {
          const mid = sliceAngle * 0.5;
          m.position.x = Math.cos(mid) * 0.1;
          m.position.y = Math.sin(mid) * 0.1;
        }
        m.castShadow = true;
        g.add(m);
      }
      break;
    }
    case 'clock': {
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.2, 28), mainMat);
      rim.rotation.x = Math.PI / 2;
      rim.castShadow = true;
      g.add(rim);
      const face = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.22, 28), trimMat);
      face.rotation.x = Math.PI / 2;
      g.add(face);
      // Hour hand (3 o'clock) & Minute hand (12 o'clock)
      const handMat = createClayMaterial(PALETTE.slateInk, { roughness: 0.35 });
      const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.06), handMat);
      minHand.position.set(0, 0.18, 0.14);
      g.add(minHand);
      const hrHand = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.075, 0.06),
        createClayMaterial(PALETTE.coral, { roughness: 0.4 })
      );
      hrHand.position.set(0.13, 0, 0.16);
      g.add(hrHand);
      const pin = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), goldMat);
      pin.position.z = 0.18;
      g.add(pin);
      break;
    }
    case 'ruler': {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.42, 0.14), mainMat);
      bar.castShadow = true;
      g.add(bar);
      const tickMat = createClayMaterial(PALETTE.slateInk, { roughness: 0.4 });
      for (let i = -3; i <= 3; i++) {
        const tick = new THREE.Mesh(
          new THREE.BoxGeometry(0.035, i % 2 === 0 ? 0.18 : 0.11, 0.16),
          tickMat
        );
        tick.position.set(i * 0.2, 0.11, 0);
        g.add(tick);
      }
      break;
    }
    case 'beaker': {
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 1.05, 22), createGlassJarMaterial());
      g.add(glass);
      const liquid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.33, 0.62, 20),
        createCrystalMaterial(PALETTE.skyBlue, 0.25)
      );
      liquid.position.y = -0.18;
      g.add(liquid);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 10, 24), trimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.52;
      g.add(rim);
      break;
    }
    case 'scale': {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.14, 0.9, 12), mainMat);
      post.position.y = -0.05;
      g.add(post);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.08, 0.1), goldMat);
      beam.position.y = 0.36;
      beam.rotation.z = 0.12;
      g.add(beam);
      [-0.54, 0.54].forEach((x, idx) => {
        const pan = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.16, 0.08, 16),
          idx === 0 ? createClayMaterial(PALETTE.coral) : createClayMaterial(PALETTE.teal)
        );
        pan.position.set(x, idx === 0 ? 0.08 : 0.2, 0);
        g.add(pan);
      });
      break;
    }
    case 'line_segment': {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.35, 14), mainMat);
      rod.rotation.z = Math.PI / 2;
      g.add(rod);
      [-0.68, 0.68].forEach((x) => {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), createClayMaterial(PALETTE.coral));
        p.position.x = x;
        g.add(p);
      });
      break;
    }
    case 'line': {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1.3, 14), mainMat);
      rod.rotation.z = Math.PI / 2;
      g.add(rod);
      [-0.72, 0.72].forEach((x, idx) => {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.26, 12), goldMat);
        cone.rotation.z = idx === 0 ? Math.PI / 2 : -Math.PI / 2;
        cone.position.x = x;
        g.add(cone);
      });
      break;
    }
    case 'broken_lines': {
      const pts = [
        new THREE.Vector3(-0.7, -0.35, 0),
        new THREE.Vector3(-0.2, 0.38, 0),
        new THREE.Vector3(0.26, -0.25, 0),
        new THREE.Vector3(0.72, 0.35, 0),
      ];
      for (let i = 0; i < pts.length - 1; i++) {
        const dir = new THREE.Vector3().subVectors(pts[i + 1], pts[i]);
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, dir.length(), 10), mainMat);
        seg.position.copy(pts[i]).add(pts[i + 1]).multiplyScalar(0.5);
        seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
        g.add(seg);
      }
      pts.forEach((pt) => {
        const joint = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), goldMat);
        joint.position.copy(pt);
        g.add(joint);
      });
      break;
    }
    case 'point': {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 16), mainMat);
      g.add(dot);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.04, 10, 28), goldMat);
      g.add(halo);
      break;
    }
    case 'bar_chart': {
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 0.52), trimMat);
      base.position.y = -0.5;
      g.add(base);
      [
        { x: -0.4, h: 0.55, c: PALETTE.coral },
        { x: 0, h: 0.96, c: PALETTE.teal },
        { x: 0.4, h: 0.72, c: PALETTE.gold },
      ].forEach((b) => {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.26, b.h, 0.26), createClayMaterial(b.c));
        bar.position.set(b.x, -0.44 + b.h / 2, 0);
        bar.castShadow = true;
        g.add(bar);
      });
      break;
    }
    case 'prob_jar': {
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.92, 22), createGlassJarMaterial());
      g.add(jar);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.16, 18), createClayMaterial(PALETTE.woodWarm));
      lid.position.y = 0.52;
      g.add(lid);
      [
        [-0.14, -0.22, 0.06, PALETTE.coral],
        [0.14, -0.22, -0.05, PALETTE.gold],
        [0, 0.02, 0.1, PALETTE.teal],
        [-0.12, 0.15, -0.1, PALETTE.coral],
      ].forEach(([x, y, z, c]) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), createClayMaterial(c));
        m.position.set(x, y, z);
        g.add(m);
      });
      break;
    }
    case 'plus': {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.26, 0.26), mainMat);
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.1, 0.26), mainMat);
      g.add(hBar, vBar);
      break;
    }
    case 'minus': {
      g.add(new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.26, 0.26), mainMat));
      break;
    }
    case 'times': {
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.24, 0.24), mainMat);
      b1.rotation.z = Math.PI / 4;
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.24, 0.24), mainMat);
      b2.rotation.z = -Math.PI / 4;
      g.add(b1, b2);
      break;
    }
    case 'divide': {
      g.add(new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.22, 0.24), mainMat));
      [-0.38, 0.38].forEach((y) => {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), mainMat);
        dot.position.y = y;
        g.add(dot);
      });
      break;
    }
    case 'equals': {
      [-0.22, 0.22].forEach((y) => {
        const b = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.22, 0.24), mainMat);
        b.position.y = y;
        g.add(b);
      });
      break;
    }
    case 'greater':
    case 'less': {
      const dir = cue === 'greater' ? 1 : -1;
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.22, 0.24), mainMat);
      top.position.set(0, 0.22, 0);
      top.rotation.z = -0.52 * dir;
      const bot = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.22, 0.24), mainMat);
      bot.position.set(0, -0.22, 0);
      bot.rotation.z = 0.52 * dir;
      g.add(top, bot);
      break;
    }
    case 'tally': {
      for (let i = 0; i < 4; i++) {
        const stick = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.14), mainMat);
        stick.position.x = -0.36 + i * 0.24;
        g.add(stick);
      }
      const slash = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.11, 0.16), createClayMaterial(PALETTE.coral));
      slash.rotation.z = 0.58;
      slash.position.z = 0.08;
      g.add(slash);
      break;
    }
    default: {
      // Sculpted 3D Clay Arithmetic Plaque (replaces meaningless polyhedron for number concepts!)
      const tex = createMathVisualCardTexture({
        cue,
        subLabel: subLabel ?? '123',
        has3DMeshOnCard: false,
        width: 380,
        height: 320,
      });
      const faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.44 });
      const sideMat = createClayMaterial(PALETTE.creamClay, { roughness: 0.55 });
      const plaque = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 1.24, 0.18),
        [sideMat, sideMat, sideMat, sideMat, faceMat, faceMat]
      );
      plaque.castShadow = true;
      plaque.receiveShadow = true;
      g.add(plaque);
      break;
    }
  }

  return g;
}
