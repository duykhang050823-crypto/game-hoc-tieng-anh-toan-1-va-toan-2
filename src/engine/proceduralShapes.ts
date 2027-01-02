import * as THREE from 'three';
import type { VisualCueType } from '../types/game';
import {
  createClayMaterial,
  createCrystalMaterial,
  createGlassJarMaterial,
  createMathVisualCardTexture,
  getContactShadowTexture,
  mergeColoredGeometries,
  PALETTE,
  tintGeometry,
} from './materialKit';
import { createNatlanTerrainMaterial } from './terrainShader';

/**
 * Authored Procedural 3D Models (Studio Stylized Clay-Diorama):
 * - Sculpted Beveled Floating Islands with 3-4 tiered organic faceted cliffs & roots (1 merged draw call!)
 * - Friendly Clay-Satin Math Explorer Mascot (articulated with soft contact shadow)
 * - Complete 3D Dual-Coding Library for Primary Math Shapes, Solids, Tools & Symbols
 */

/**
 * Encodes vertex splat weights (R = sandy dirt footpath weight, G = crevice/overhang AO,
 * B = top grass-plateau eligibility mask) so createNatlanTerrainMaterial blends emerald-gold
 * meadow grass, sandy trails, and triplanar terracotta mesa cliffs seamlessly in 1 draw call!
 */
function encodeTerrainSplat(
  geo: THREE.BufferGeometry,
  fn: (x: number, y: number, z: number) => [number, number, number]
): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo.clone();
  const pos = nonIndexed.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const [r, g, b] = fn(pos.getX(i), pos.getY(i), pos.getZ(i));
    colors[i * 3] = r;
    colors[i * 3 + 1] = g;
    colors[i * 3 + 2] = b;
  }
  nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  if (!nonIndexed.attributes.uv) {
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.28;
      uvs[i * 2 + 1] = pos.getZ(i) * 0.28 + pos.getY(i) * 0.28;
    }
    nonIndexed.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  geo.dispose();
  return nonIndexed;
}

/**
 * threejs-terrain-blending: Genshin Impact Natlan Layered Terracotta Mesa Floating Island
 * - Flat sunlit meadow top with angular cliff rim (bottom-to-top Lathe winding = outward +Y normals!)
 * - Subtle sandy footpath splat channel (R) leading toward bridges & central courtyard
 * - 4 bold stepped canyon rock strata + angular buttress spires underneath (zero smooth ice-cream cone!)
 * - Single merged draw call per island with Triplanar Natlan Terrain Shader!
 */
export function createFloatingIslandBase(
  radius: number,
  depth: number,
  _topColor = PALETTE.grassTop,
  _cliffColor = PALETTE.islandStone,
  trailAngles: number[] = []
): THREE.Group {
  const group = new THREE.Group();
  const parts: THREE.BufferGeometry[] = [];

  // 1. Crisp Angular Mesa Plateau Top Cap (bottom-to-top profile guarantees outward +Y normals!)
  const profile = [
    new THREE.Vector2(radius * 0.87, -0.22),
    new THREE.Vector2(radius * 0.96, -0.1),
    new THREE.Vector2(radius * 1.03, 0.04),
    new THREE.Vector2(radius * 1.02, 0.16),
    new THREE.Vector2(radius * 0.93, 0.23),
    new THREE.Vector2(radius * 0.68, 0.245),
    new THREE.Vector2(0.001, 0.25),
  ];
  // 20 angular facets give stylized Natlan sculpted cliff rims instead of overly smooth circles
  const capGeo = new THREE.LatheGeometry(profile, 22);
  const cPos = capGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    const z = cPos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.12) {
      const a = Math.atan2(z, x);
      const angular = 1 + 0.042 * Math.sin(a * 5 + radius * 1.2) + 0.026 * Math.cos(a * 8 - 0.5);
      cPos.setX(i, x * angular);
      cPos.setZ(i, z * angular);
      if (y < 0.06) {
        cPos.setY(i, y + Math.sin(a * 6 + radius) * 0.038);
      } else if (y > 0.21) {
        // Gentle sunlit meadow contour
        cPos.setY(i, y + Math.sin(x * 1.5 + z * 1.2) * 0.022);
      }
    }
  }
  capGeo.computeVertexNormals();
  parts.push(
    encodeTerrainSplat(capGeo, (x, y, z) => {
      const r = Math.hypot(x, z);
      const ang = Math.atan2(z, x);
      // Compute sandy dirt footpath weight along bridge directions & near center rim
      let trail = 0;
      if (trailAngles.length > 0 && r > radius * 0.42 && r < radius * 0.98) {
        for (const ta of trailAngles) {
          let diff = Math.abs(ang - ta);
          if (diff > Math.PI) diff = Math.PI * 2 - diff;
          if (diff < 0.24) {
            trail = Math.max(trail, 1 - diff / 0.24);
          }
        }
      } else if (r < radius * 0.42) {
        // Subtle worn sunlit earth patch near monument base
        trail = 0.22 * (1 - r / (radius * 0.42));
      }
      const ao = y < 0.0 ? 0.72 : 1.0;
      const grassEligible = y > 0.02 ? 1.0 : 0.0;
      return [trail * 0.88, ao, grassEligible];
    })
  );

  // 2. Stepped Natlan Sedimentary Canyon Strata (4 crisp terraced angular rock tiers!)
  const strata = [
    { rTop: radius * 0.92, rBot: radius * 0.82, h: depth * 0.26, y: -0.14 - depth * 0.13, segs: 11, ao: 0.92 },
    { rTop: radius * 0.86, rBot: radius * 0.66, h: depth * 0.28, y: -0.14 - depth * 0.37, segs: 10, ao: 0.86 },
    { rTop: radius * 0.69, rBot: radius * 0.42, h: depth * 0.28, y: -0.14 - depth * 0.62, segs: 8, ao: 0.78 },
    { rTop: radius * 0.44, rBot: radius * 0.12, h: depth * 0.26, y: -0.14 - depth * 0.86, segs: 7, ao: 0.68 },
  ];

  strata.forEach((st, sIdx) => {
    const rockGeo = new THREE.CylinderGeometry(st.rTop, st.rBot, st.h, st.segs, 1);
    const rp = rockGeo.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const x = rp.getX(i);
      const y = rp.getY(i);
      const z = rp.getZ(i);
      const a = Math.atan2(z, x);
      // Angular canyon facet displacement
      const crag =
        1 +
        0.15 * Math.sin(a * 3 + sIdx * 2.1 + y * 1.4) +
        0.09 * Math.cos(a * 5 - sIdx * 1.4);
      rp.setX(i, x * crag);
      rp.setZ(i, z * crag);
    }
    rockGeo.translate(0, st.y, 0);
    // Flat-faceted canyon ledges look far sharper and more Genshin Natlan than blurred normals!
    const faceted = rockGeo.toNonIndexed();
    rockGeo.dispose();
    faceted.computeVertexNormals();
    parts.push(encodeTerrainSplat(faceted, () => [0, st.ao, 0]));
  });

  // 3. Angular Side Mesa Buttresses & Stepping Ledges jutting out from the cliff walls
  const buttressCount = 6;
  for (let i = 0; i < buttressCount; i++) {
    const a = (i / buttressCount) * Math.PI * 2 + radius * 0.45;
    const h = depth * (0.28 + (i % 3) * 0.09);
    const bGeo = new THREE.CylinderGeometry(radius * 0.24, radius * 0.14, h, 5, 1);
    bGeo.scale(1.15, 1, 0.82);
    bGeo.rotateY(a + 0.3);
    bGeo.translate(
      Math.cos(a) * radius * 0.68,
      -0.28 - (i % 3) * (depth * 0.16),
      Math.sin(a) * radius * 0.68
    );
    const faceted = bGeo.toNonIndexed();
    bGeo.dispose();
    faceted.computeVertexNormals();
    parts.push(encodeTerrainSplat(faceted, () => [0, 0.84, 0]));
  }

  const mergedGeo = mergeColoredGeometries(parts);
  const islandMat = createNatlanTerrainMaterial();
  const islandMesh = new THREE.Mesh(mergedGeo, islandMat);
  islandMesh.castShadow = true;
  islandMesh.receiveShadow = true;
  group.add(islandMesh);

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

  // Soft radial AO contact shadow disc underneath mascot
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 1.18),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  // Merged static body (feet + teal tunic + cream belly + coral scarf = 1 draw call!)
  const bodyParts: THREE.BufferGeometry[] = [];
  [-0.18, 0.18].forEach((x) => {
    const foot = new THREE.CapsuleGeometry(0.11, 0.12, 6, 10);
    foot.rotateZ(Math.PI / 2);
    foot.translate(x, 0.12, 0.05);
    bodyParts.push(tintGeometry(foot, PALETTE.gold));
  });

  const torsoGeo = new THREE.CapsuleGeometry(0.38, 0.34, 10, 18);
  torsoGeo.translate(0, 0.58, 0);
  bodyParts.push(tintGeometry(torsoGeo, PALETTE.teal));

  const bellyGeo = new THREE.SphereGeometry(0.31, 16, 14);
  bellyGeo.scale(0.95, 0.95, 0.52);
  bellyGeo.translate(0, 0.54, 0.25);
  bodyParts.push(tintGeometry(bellyGeo, PALETTE.creamClay));

  const scarfGeo = new THREE.TorusGeometry(0.34, 0.085, 10, 20);
  scarfGeo.rotateX(Math.PI / 2);
  scarfGeo.translate(0, 0.85, 0);
  bodyParts.push(tintGeometry(scarfGeo, PALETTE.coral));

  const bodyMesh = new THREE.Mesh(
    mergeColoredGeometries(bodyParts),
    createClayMaterial(0xffffff, { vertexColors: true, roughness: 0.52 })
  );
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  body.add(bodyMesh);

  // Articulated Wings (2 calls for lively waving & flapping)
  const wingGeo = new THREE.CapsuleGeometry(0.12, 0.26, 8, 12);
  const wingMat = createClayMaterial(0x1da5b5, { roughness: 0.5 });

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

  // Merged Head group (head + eyes + glints + rosy cheeks + beak + coral beret = 1 draw call!)
  const head = new THREE.Group();
  head.position.set(0, 1.12, 0);
  body.add(head);

  const headParts: THREE.BufferGeometry[] = [];
  headParts.push(tintGeometry(new THREE.SphereGeometry(0.36, 20, 16), PALETTE.creamClay));

  [-0.14, 0.14].forEach((ex) => {
    const eye = new THREE.SphereGeometry(0.068, 12, 10);
    eye.translate(ex, 0.04, 0.31);
    headParts.push(tintGeometry(eye, PALETTE.slateInk));

    const glint = new THREE.SphereGeometry(0.022, 8, 8);
    glint.translate(ex + 0.022, 0.065, 0.365);
    headParts.push(tintGeometry(glint, 0xffffff));

    const cheek = new THREE.SphereGeometry(0.055, 10, 8);
    cheek.scale(1.2, 0.7, 0.4);
    cheek.translate(ex * 1.55, -0.05, 0.29);
    headParts.push(tintGeometry(cheek, 0xff9b85));
  });

  const beak = new THREE.ConeGeometry(0.07, 0.15, 8);
  beak.rotateX(Math.PI / 2);
  beak.translate(0, -0.02, 0.38);
  headParts.push(tintGeometry(beak, PALETTE.gold));

  const cap = new THREE.CylinderGeometry(0.35, 0.39, 0.11, 18);
  cap.rotateX(-0.12);
  cap.translate(0, 0.32, -0.02);
  headParts.push(tintGeometry(cap, PALETTE.coral));

  const headMesh = new THREE.Mesh(
    mergeColoredGeometries(headParts),
    createClayMaterial(0xffffff, { vertexColors: true, roughness: 0.48 })
  );
  headMesh.castShadow = true;
  head.add(headMesh);

  const crest = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.11, 0),
    createCrystalMaterial(PALETTE.gold, 1.15)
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
