import * as THREE from 'three';
import type { CollisionBox } from '../engine/geometryBuilder';
import type { QualityPreset } from '../types/scene';

export interface HighwayCityHandle {
  group: THREE.Group;
  colliders: CollisionBox[];
  setNightLevel: (level: number) => void;
  setQuality: (quality: QualityPreset) => void;
  checkPoleImpact: (carX: number, carZ: number, carYaw: number, speedKmh: number) => boolean;
  update: (dt: number) => void;
  dispose: () => void;
}

interface FacadePair {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

function makeSeededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Generate paired diffuse + night-emissive CanvasTexture for realistic architectural facades */
function createFacadeTextures(
  kind: 'glass' | 'residential' | 'limestone' | 'modern',
  seed: number,
): FacadePair {
  const W = 256;
  const H = 512;
  const rand = makeSeededRand(seed);

  const cMap = document.createElement('canvas');
  cMap.width = W;
  cMap.height = H;
  const ctx = cMap.getContext('2d')!;

  const cEm = document.createElement('canvas');
  cEm.width = W;
  cEm.height = H;
  const em = cEm.getContext('2d')!;
  em.fillStyle = '#000000';
  em.fillRect(0, 0, W, H);

  if (kind === 'glass') {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#2c3d52');
    grad.addColorStop(1, '#1d2938');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const cols = 8;
    const rows = 20;
    const cw = W / cols;
    const rh = H / rows;
    for (let r = 0; r < rows; r++) {
      // Floor slab spandrel
      ctx.fillStyle = '#182230';
      ctx.fillRect(0, r * rh, W, 6);
      for (let c = 0; c < cols; c++) {
        const px = c * cw + 3;
        const py = r * rh + 6;
        const pw = cw - 6;
        const ph = rh - 8;
        const shade = rand();
        ctx.fillStyle = shade > 0.65 ? '#4e6f91' : shade > 0.3 ? '#36506b' : '#283d54';
        ctx.fillRect(px, py, pw, ph);
        // Subtle sky reflection diagonal
        ctx.fillStyle = 'rgba(220,238,255,0.08)';
        ctx.fillRect(px, py, pw * 0.45, ph * 0.55);

        if (rand() > 0.52) {
          em.fillStyle = rand() > 0.35 ? '#ffdca3' : '#cfe8ff';
          em.globalAlpha = 0.45 + rand() * 0.45;
          em.fillRect(px + 1, py + 1, pw - 2, ph - 2);
          em.globalAlpha = 1;
        }
      }
    }
  } else if (kind === 'residential') {
    ctx.fillStyle = '#c8b8a2';
    ctx.fillRect(0, 0, W, H);
    // Subtle plaster noise bands
    for (let y = 0; y < H; y += 8) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(90,72,54,0.06)' : 'rgba(255,250,240,0.06)';
      ctx.fillRect(0, y, W, 8);
    }
    const cols = 4;
    const rows = 12;
    const cw = W / cols;
    const rh = H / rows;
    for (let r = 0; r < rows; r++) {
      // Concrete floor ledge
      ctx.fillStyle = '#b4a38c';
      ctx.fillRect(0, r * rh, W, 5);
      for (let c = 0; c < cols; c++) {
        const px = c * cw + 12;
        const py = r * rh + 10;
        const pw = cw - 24;
        const ph = rh - 18;
        // Recessed balcony shadow
        ctx.fillStyle = '#4f463d';
        ctx.fillRect(px, py, pw, ph);
        // Window pane
        ctx.fillStyle = rand() > 0.5 ? '#3e5368' : '#2d3b48';
        ctx.fillRect(px + 3, py + 3, pw - 6, ph * 0.65);
        // Balcony rail
        ctx.fillStyle = '#e2d7c6';
        ctx.fillRect(px - 2, py + ph - 7, pw + 4, 7);
        ctx.fillStyle = '#6b5e50';
        ctx.fillRect(px, py + ph - 8, pw, 2);
        if (rand() > 0.6) {
          em.fillStyle = '#ffcf87';
          em.globalAlpha = 0.5 + rand() * 0.4;
          em.fillRect(px + 4, py + 4, pw - 8, ph * 0.58);
          em.globalAlpha = 1;
        }
      }
    }
    // Ground floor dark retail base
    ctx.fillStyle = '#6c5a4a';
    ctx.fillRect(0, H - 46, W, 46);
    ctx.fillStyle = '#2d3a45';
    for (let c = 0; c < 3; c++) {
      ctx.fillRect(14 + c * 80, H - 38, 66, 30);
    }
  } else if (kind === 'limestone') {
    ctx.fillStyle = '#d3cec4';
    ctx.fillRect(0, 0, W, H);
    const cols = 6;
    const rows = 14;
    const cw = W / cols;
    const rh = H / rows;
    for (let r = 0; r < rows; r++) {
      ctx.fillStyle = '#bab4a9';
      ctx.fillRect(0, r * rh, W, 4);
      for (let c = 0; c < cols; c++) {
        const px = c * cw + 6;
        const py = r * rh + 8;
        const pw = cw - 12;
        const ph = rh - 14;
        ctx.fillStyle = '#33414e';
        ctx.fillRect(px, py, pw, ph);
        ctx.fillStyle = '#55697b';
        ctx.fillRect(px + 2, py + 2, pw * 0.42, ph - 4);
        if (rand() > 0.58) {
          em.fillStyle = '#ffe2ad';
          em.globalAlpha = 0.48 + rand() * 0.35;
          em.fillRect(px + 2, py + 2, pw - 4, ph - 4);
          em.globalAlpha = 1;
        }
      }
    }
    ctx.fillStyle = '#48443f';
    ctx.fillRect(0, H - 44, W, 44);
    for (let c = 0; c < 4; c++) {
      ctx.fillStyle = '#2c3d4b';
      ctx.fillRect(10 + c * 62, H - 36, 48, 30);
      em.fillStyle = '#ffe8bd';
      em.globalAlpha = 0.72;
      em.fillRect(12 + c * 62, H - 34, 44, 26);
      em.globalAlpha = 1;
    }
  } else {
    // Modern charcoal-slate ribbon-window office
    ctx.fillStyle = '#393e46';
    ctx.fillRect(0, 0, W, H);
    const rows = 16;
    const rh = H / rows;
    for (let r = 0; r < rows; r++) {
      ctx.fillStyle = r % 4 === 0 ? '#5b636e' : '#32373f';
      ctx.fillRect(0, r * rh, W, 11);
      // Continuous ribbon glazing
      ctx.fillStyle = '#223140';
      ctx.fillRect(0, r * rh + 11, W, rh - 14);
      for (let c = 0; c < 8; c++) {
        const px = c * 32 + 2;
        ctx.fillStyle = rand() > 0.5 ? 'rgba(130,175,215,0.22)' : 'rgba(90,120,150,0.14)';
        ctx.fillRect(px, r * rh + 12, 26, rh - 16);
        if (rand() > 0.55) {
          em.fillStyle = rand() > 0.4 ? '#ffe4b5' : '#9ad1ff';
          em.globalAlpha = 0.52;
          em.fillRect(px + 1, r * rh + 13, 24, rh - 18);
          em.globalAlpha = 1;
        }
      }
      ctx.fillStyle = '#252930';
      for (let c = 0; c < 8; c++) ctx.fillRect(c * 32, r * rh + 11, 3, rh - 14);
    }
  }

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(cEm);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;

  return { map, emissiveMap };
}

function createHighwaySignTexture(topText: string, subText: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f5c3e';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 38px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(topText, 256, 58);
  ctx.font = '600 24px sans-serif';
  ctx.fillStyle = '#bbf7d0';
  ctx.fillText(subText, 256, 98);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Lightweight High-FPS Highway City Map ("Magistral shahar")
 * - Wide 4-lane east-west highway (x: -240..240, z: -11..11) + central median with turn gaps
 * - Intersecting city avenues (x: -120, 0, +120) + outer ring roads (z: ±68)
 * - 4 distinct realistic procedural architectural facades (glass, residential, limestone, modern)
 *   with stepped setbacks, rooftop penthouses, steel overhead highway gantries & Uzbek road signs
 * - Tight, accurate colliders (zero invisible walls, tiny tree trunk cores)
 */
export function buildHighwayCityMap(initialQuality: QualityPreset = 'medium'): HighwayCityHandle {
  const group = new THREE.Group();
  group.name = 'highway_city_test_map';
  group.visible = false;

  const colliders: CollisionBox[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const shadowObjs: THREE.Object3D[] = [];

  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const regMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const regTex = <T extends THREE.Texture>(t: T): T => {
    texs.push(t);
    return t;
  };

  const addCol = (cx: number, cz: number, w: number, d: number, h: number) => {
    colliders.push([cx - w * 0.5, cz - d * 0.5, cx + w * 0.5, cz + d * 0.5, 0, h]);
  };

  // Materials
  const groundMat = regMat(new THREE.MeshStandardMaterial({ color: 0x3b5940, roughness: 0.96, metalness: 0.0 }));
  const plazaMat = regMat(new THREE.MeshStandardMaterial({ color: 0x9aa2ab, roughness: 0.92, metalness: 0.02 }));
  const asphaltMat = regMat(new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.88, metalness: 0.04 }));
  const stripeMat = regMat(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.82, metalness: 0.02 }));
  const yellowMat = regMat(new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.82, metalness: 0.02 }));
  const concreteMat = regMat(new THREE.MeshStandardMaterial({ color: 0xbcc1c8, roughness: 0.86, metalness: 0.04 }));
  const roofDarkMat = regMat(new THREE.MeshStandardMaterial({ color: 0x454b54, roughness: 0.85, metalness: 0.12 }));
  const steelMat = regMat(new THREE.MeshStandardMaterial({ color: 0x2c3440, roughness: 0.42, metalness: 0.72 }));
  const ledMat = regMat(new THREE.MeshStandardMaterial({
    color: 0xfff8e7,
    emissive: 0xffd580,
    emissiveIntensity: 0.2,
    roughness: 0.2,
  }));
  const trunkMat = regMat(new THREE.MeshStandardMaterial({ color: 0x5c4030, roughness: 0.92 }));
  const leafMatA = regMat(new THREE.MeshStandardMaterial({ color: 0x3e7437, roughness: 0.85 }));
  const leafMatB = regMat(new THREE.MeshStandardMaterial({ color: 0x538641, roughness: 0.85 }));

  // 4 distinct realistic facade materials
  const facadeSpecs: Array<{ kind: 'glass' | 'residential' | 'limestone' | 'modern'; seed: number; rough: number; metal: number }> = [
    { kind: 'glass', seed: 101, rough: 0.24, metal: 0.62 },
    { kind: 'residential', seed: 202, rough: 0.86, metal: 0.04 },
    { kind: 'limestone', seed: 303, rough: 0.8, metal: 0.08 },
    { kind: 'modern', seed: 404, rough: 0.42, metal: 0.45 },
  ];
  const facadeMats = facadeSpecs.map((fs) => {
    const pair = createFacadeTextures(fs.kind, fs.seed);
    regTex(pair.map);
    regTex(pair.emissiveMap);
    return regMat(
      new THREE.MeshStandardMaterial({
        map: pair.map,
        emissiveMap: pair.emissiveMap,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.05,
        roughness: fs.rough,
        metalness: fs.metal,
      }),
    );
  });

  // 1) Vast ground base + urban concrete aprons behind sidewalks
  const planeGeo = regGeo(new THREE.PlaneGeometry(1, 1));
  planeGeo.rotateX(-Math.PI * 0.5);
  const ground = new THREE.Mesh(planeGeo, groundMat);
  ground.scale.set(620, 1, 380);
  ground.position.set(0, 0.0, 0);
  ground.receiveShadow = true;
  group.add(ground);

  const boxGeo = regGeo(new THREE.BoxGeometry(1, 1, 1));
  for (const pz of [-34, 34, -92, 92]) {
    const plaza = new THREE.Mesh(planeGeo, plazaMat);
    plaza.scale.set(450, 1, 34);
    plaza.position.set(0, 0.025, pz);
    plaza.receiveShadow = true;
    group.add(plaza);
  }

  const addRoad = (cx: number, cz: number, w: number, d: number, y = 0.06) => {
    const m = new THREE.Mesh(planeGeo, asphaltMat);
    m.scale.set(w, 1, d);
    m.position.set(cx, y, cz);
    m.receiveShadow = true;
    group.add(m);
  };

  // Main 4-lane East-West Highway (width 22m -> z: -11..+11)
  addRoad(0, 0, 480, 22.0, 0.06);
  // North & South city ring roads
  addRoad(0, -68, 380, 10.5, 0.058);
  addRoad(0, 68, 380, 10.5, 0.058);
  // Cross-avenues connecting highway to ring roads
  addRoad(-120, 0, 12.0, 146.5, 0.059);
  addRoad(0, 0, 12.0, 146.5, 0.059);
  addRoad(120, 0, 12.0, 146.5, 0.059);

  // Raised concrete sidewalks flanking the main highway
  for (const sz of [-13.4, 13.4]) {
    const sw = new THREE.Mesh(boxGeo, concreteMat);
    sw.scale.set(480, 0.14, 4.8);
    sw.position.set(0, 0.07, sz);
    sw.receiveShadow = true;
    group.add(sw);
  }

  // Central concrete jersey median divider (open turn gaps at x = -120, 0, +120)
  const medianSegments: Array<[number, number]> = [
    [-228, -132],
    [-108, -12],
    [12, 108],
    [132, 228],
  ];
  medianSegments.forEach(([x0, x1]) => {
    const len = x1 - x0;
    const cx = (x0 + x1) * 0.5;
    const m = new THREE.Mesh(boxGeo, concreteMat);
    m.scale.set(len, 0.68, 0.62);
    m.position.set(cx, 0.4, 0);
    m.receiveShadow = true;
    group.add(m);
    shadowObjs.push(m);
    addCol(cx, 0, len, 0.62, 1.0);
  });

  // Lane markings & crosswalks (batched)
  const dummy = new THREE.Object3D();
  const whiteMarks: THREE.Matrix4[] = [];
  const yellowMarks: THREE.Matrix4[] = [];
  for (let x = -225; x <= 225; x += 8.0) {
    if (Math.abs(x) < 9 || Math.abs(x + 120) < 9 || Math.abs(x - 120) < 9) continue;
    for (const lz of [-5.5, 5.5]) {
      dummy.position.set(x, 0.072, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(3.8, 1, 0.2);
      dummy.updateMatrix();
      whiteMarks.push(dummy.matrix.clone());
    }
    for (const lz of [-10.4, 10.4]) {
      dummy.position.set(x, 0.072, lz);
      dummy.scale.set(8.0, 1, 0.16);
      dummy.updateMatrix();
      yellowMarks.push(dummy.matrix.clone());
    }
  }
  for (const ix of [-120, 0, 120]) {
    for (let z = -9.6; z <= 9.6; z += 1.4) {
      if (Math.abs(z) < 0.9) continue;
      for (const ox of [-7.5, 7.5]) {
        dummy.position.set(ix + ox, 0.074, z);
        dummy.scale.set(2.4, 1, 0.62);
        dummy.updateMatrix();
        whiteMarks.push(dummy.matrix.clone());
      }
    }
  }
  const whiteInst = new THREE.InstancedMesh(planeGeo, stripeMat, whiteMarks.length);
  whiteMarks.forEach((m, i) => whiteInst.setMatrixAt(i, m));
  whiteInst.instanceMatrix.needsUpdate = true;
  const yellowInst = new THREE.InstancedMesh(planeGeo, yellowMat, yellowMarks.length);
  yellowMarks.forEach((m, i) => yellowInst.setMatrixAt(i, m));
  yellowInst.instanceMatrix.needsUpdate = true;
  group.add(whiteInst, yellowInst);

  // 2) Highway LED Lamp Posts along median + breakaway sidewalk lamp posts
  const lampXs: number[] = [];
  for (let x = -210; x <= 210; x += 28) {
    if (Math.abs(x) < 12 || Math.abs(x + 120) < 12 || Math.abs(x - 120) < 12) continue;
    lampXs.push(x);
  }
  const poleGeo = regGeo(new THREE.CylinderGeometry(0.1, 0.15, 7.8, 7));
  const armGeo = regGeo(new THREE.BoxGeometry(0.16, 0.16, 5.2));
  const bulbGeo = regGeo(new THREE.BoxGeometry(0.55, 0.12, 0.25));
  const poles = new THREE.InstancedMesh(poleGeo, steelMat, lampXs.length);
  const arms = new THREE.InstancedMesh(armGeo, steelMat, lampXs.length);
  const bulbs = new THREE.InstancedMesh(bulbGeo, ledMat, lampXs.length * 2);
  let bi = 0;
  lampXs.forEach((lx, idx) => {
    dummy.position.set(lx, 3.9, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poles.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(lx, 7.75, 0);
    dummy.updateMatrix();
    arms.setMatrixAt(idx, dummy.matrix);

    for (const side of [-2.35, 2.35]) {
      dummy.position.set(lx, 7.62, side);
      dummy.updateMatrix();
      bulbs.setMatrixAt(bi++, dummy.matrix);
    }
  });
  poles.instanceMatrix.needsUpdate = true;
  arms.instanceMatrix.needsUpdate = true;
  bulbs.instanceMatrix.needsUpdate = true;
  group.add(poles, arms, bulbs);

  // Destructible sidewalk breakaway street poles (topple over realistically when struck by a car!)
  interface BreakawayPole {
    pivot: THREE.Group;
    x: number;
    z: number;
    fallen: boolean;
    fallAngle: number;
    fallSpeed: number;
    axisX: number;
    axisZ: number;
  }
  const breakawayPoles: BreakawayPole[] = [];
  const sidePoleGeo = regGeo(new THREE.CylinderGeometry(0.08, 0.12, 5.6, 6));
  const sideArmGeo = regGeo(new THREE.BoxGeometry(0.12, 0.12, 1.5));
  const sideBulbGeo = regGeo(new THREE.BoxGeometry(0.45, 0.1, 0.24));
  for (let x = -196; x <= 196; x += 28) {
    if (Math.abs(x) < 14 || Math.abs(x + 120) < 14 || Math.abs(x - 120) < 14) continue;
    for (const sideSign of [-1, 1]) {
      const pz = sideSign * 11.45;
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.08, pz);
      const shaft = new THREE.Mesh(sidePoleGeo, steelMat);
      shaft.position.y = 2.8;
      const arm = new THREE.Mesh(sideArmGeo, steelMat);
      arm.position.set(0, 5.55, -sideSign * 0.72);
      const bulb = new THREE.Mesh(sideBulbGeo, ledMat);
      bulb.position.set(0, 5.45, -sideSign * 1.28);
      pivot.add(shaft, arm, bulb);
      group.add(pivot);
      breakawayPoles.push({
        pivot,
        x,
        z: pz,
        fallen: false,
        fallAngle: 0,
        fallSpeed: 0,
        axisX: 1,
        axisZ: 0,
      });
    }
  }

  // 2b) Overhead Steel Highway Gantries with crisp Uzbek directional signage
  const gantryConfigs = [
    { x: 64, top: 'SHARQIY MAGISTRAL →', sub: 'Kasbi markazi · 2 km' },
    { x: -64, top: '← G‘ARBIY SHAHAR', sub: 'Yangi mahalla · 1.5 km' },
  ];
  gantryConfigs.forEach((gc) => {
    const signTex = regTex(createHighwaySignTexture(gc.top, gc.sub));
    const signMat = regMat(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45, metalness: 0.15 }));
    for (const sideZ of [-12.2, 12.2]) {
      const leg = new THREE.Mesh(boxGeo, steelMat);
      leg.scale.set(0.55, 8.6, 0.55);
      leg.position.set(gc.x, 4.3, sideZ);
      group.add(leg);
      addCol(gc.x, sideZ, 0.6, 0.6, 8.6);
    }
    const truss = new THREE.Mesh(boxGeo, steelMat);
    truss.scale.set(0.5, 0.6, 25.0);
    truss.position.set(gc.x, 8.3, 0);
    group.add(truss);

    const board = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.18, 2.1, 8.6)), signMat);
    board.position.set(gc.x, 7.6, 5.2);
    board.rotation.y = Math.PI * 0.5;
    group.add(board);

    const board2 = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.18, 2.1, 8.6)), signMat);
    board2.position.set(gc.x, 7.6, -5.2);
    board2.rotation.y = Math.PI * 0.5;
    group.add(board2);
  });

  // 3) Varied Realistic City Skyline & Mid-Rise Blocks (4 distinct facades + setbacks + rooftops!)
  const rand = makeSeededRand(909);
  const buckets: Array<Array<{ x: number; z: number; w: number; h: number; d: number; setback: boolean }>> = [
    [],
    [],
    [],
    [],
  ];
  const xBlocks = [-192, -158, -94, -62, -30, 30, 62, 94, 158, 192];
  xBlocks.forEach((bx, idx) => {
    // Inner avenues flanking main highway
    [-34, 34].forEach((bz, zi) => {
      const facadeIdx = (idx + zi * 2) % 4;
      const isTall = facadeIdx === 0 || facadeIdx === 3;
      const h = isTall ? 24 + Math.floor(rand() * 28) : 13 + Math.floor(rand() * 14);
      const w = 16 + Math.floor(rand() * 10);
      const d = 14 + Math.floor(rand() * 8);
      buckets[facadeIdx].push({ x: bx, z: bz, w, h, d, setback: rand() > 0.35 });
      addCol(bx, bz, w, d, h);
    });
    // Taller skyline backdrop behind ring roads
    [-92, 92].forEach((bz, zi) => {
      const facadeIdx = (idx * 3 + zi + 1) % 4;
      const h = 30 + Math.floor(rand() * 38);
      const w = 20 + Math.floor(rand() * 8);
      const d = 16 + Math.floor(rand() * 8);
      buckets[facadeIdx].push({ x: bx, z: bz, w, h, d, setback: rand() > 0.28 });
      addCol(bx, bz, w, d, h);
    });
  });

  buckets.forEach((list, fIdx) => {
    if (!list.length) return;
    const mat = facadeMats[fIdx];
    const sideMats = [mat, mat, roofDarkMat, roofDarkMat, mat, mat];
    list.forEach((t) => {
      const b = new THREE.Mesh(boxGeo, sideMats);
      b.position.set(t.x, t.h * 0.5, t.z);
      b.scale.set(t.w, t.h, t.d);
      b.receiveShadow = true;
      group.add(b);
      shadowObjs.push(b);

      // Rooftop parapet trim
      const cap = new THREE.Mesh(boxGeo, concreteMat);
      cap.position.set(t.x, t.h + 0.45, t.z);
      cap.scale.set(t.w + 0.6, 0.9, t.d + 0.6);
      group.add(cap);

      // Stepped penthouse / mechanical rooftop tier for architectural realism
      if (t.setback) {
        const phH = 3.2 + (t.h > 28 ? 4.2 : 0);
        const ph = new THREE.Mesh(boxGeo, t.h > 28 ? sideMats : roofDarkMat);
        ph.position.set(t.x, t.h + 0.9 + phH * 0.5, t.z);
        ph.scale.set(t.w * 0.58, phH, t.d * 0.58);
        group.add(ph);
      } else {
        const hvac = new THREE.Mesh(boxGeo, roofDarkMat);
        hvac.position.set(t.x - t.w * 0.18, t.h + 1.5, t.z + t.d * 0.15);
        hvac.scale.set(3.4, 1.4, 2.6);
        group.add(hvac);
      }
    });
  });

  // 4) Boulevard Shade Trees (tight 0.28m trunk collider so never snagging!)
  const treePts: Array<[number, number]> = [];
  for (let x = -200; x <= 200; x += 22) {
    if (Math.abs(x) < 12 || Math.abs(x + 120) < 12 || Math.abs(x - 120) < 12) continue;
    treePts.push([x, -17.2], [x, 17.2]);
  }
  const tTrunkGeo = regGeo(new THREE.CylinderGeometry(0.14, 0.22, 3.0, 6));
  const tCrownGeo = regGeo(new THREE.IcosahedronGeometry(1.9, 1));
  const tTrunks = new THREE.InstancedMesh(tTrunkGeo, trunkMat, treePts.length);
  const tCrownsA = new THREE.InstancedMesh(tCrownGeo, leafMatA, Math.ceil(treePts.length / 2));
  const tCrownsB = new THREE.InstancedMesh(tCrownGeo, leafMatB, Math.floor(treePts.length / 2));
  let ai = 0;
  let bi2 = 0;
  treePts.forEach(([tx, tz], i) => {
    dummy.position.set(tx, 1.5, tz);
    dummy.rotation.set(0, i * 0.7, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    tTrunks.setMatrixAt(i, dummy.matrix);

    const sc = 0.92 + (i % 3) * 0.12;
    dummy.position.set(tx, 3.9, tz);
    dummy.scale.set(sc * 1.05, sc * 0.94, sc * 1.05);
    dummy.updateMatrix();
    if (i % 2 === 0) tCrownsA.setMatrixAt(ai++, dummy.matrix);
    else tCrownsB.setMatrixAt(bi2++, dummy.matrix);
    addCol(tx, tz, 0.28, 0.28, 2.6);
  });
  tTrunks.instanceMatrix.needsUpdate = true;
  tCrownsA.instanceMatrix.needsUpdate = true;
  tCrownsB.instanceMatrix.needsUpdate = true;
  group.add(tTrunks, tCrownsA, tCrownsB);

  const setQuality = (q: QualityPreset) => {
    const cast = q !== 'low';
    shadowObjs.forEach((o) => {
      o.castShadow = cast;
    });
  };
  setQuality(initialQuality);

  const setNightLevel = (level: number) => {
    const n = Math.max(0, Math.min(1, level));
    ledMat.emissiveIntensity = 0.2 + n * 2.4;
    facadeMats.forEach((fm, idx) => {
      fm.emissiveIntensity = (idx === 0 ? 0.06 : 0.03) + n * (idx === 0 ? 0.85 : 0.65);
    });
  };

  const fallAxisVec = new THREE.Vector3();
  const checkPoleImpact = (carX: number, carZ: number, carYaw: number, speedKmh: number): boolean => {
    if (speedKmh < 6) return false;
    let knocked = false;
    for (let i = 0; i < breakawayPoles.length; i++) {
      const p = breakawayPoles[i];
      if (p.fallen) continue;
      const dx = p.x - carX;
      const dz = p.z - carZ;
      if (dx * dx + dz * dz < 2.25) {
        p.fallen = true;
        p.fallSpeed = 1.6 + Math.min(4.2, speedKmh * 0.06);
        // Topple perpendicularly away from car travel vector (sin(yaw), 0, cos(yaw))
        const fx = Math.sin(carYaw);
        const fz = Math.cos(carYaw);
        p.axisX = fz;
        p.axisZ = -fx;
        knocked = true;
      }
    }
    return knocked;
  };

  const update = (dt: number) => {
    const cdt = Math.min(0.05, Math.max(0.001, dt));
    for (let i = 0; i < breakawayPoles.length; i++) {
      const p = breakawayPoles[i];
      if (!p.fallen || p.fallAngle >= Math.PI * 0.49) continue;
      p.fallSpeed += 7.5 * cdt;
      p.fallAngle = Math.min(Math.PI * 0.49, p.fallAngle + p.fallSpeed * cdt);
      fallAxisVec.set(p.axisX, 0, p.axisZ).normalize();
      p.pivot.quaternion.setFromAxisAngle(fallAxisVec, p.fallAngle);
    }
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    texs.forEach((t) => t.dispose());
  };

  return { group, colliders, setNightLevel, setQuality, checkPoleImpact, update, dispose };
}
