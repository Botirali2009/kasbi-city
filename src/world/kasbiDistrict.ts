import * as THREE from 'three';
import type { CollisionBox } from '../engine/geometryBuilder';
import type { QualityPreset } from '../types/scene';

export interface KasbiDistrictHandle {
  group: THREE.Group;
  setNightLevel: (level: number) => void;
  setQuality: (quality: QualityPreset) => void;
  dispose: () => void;
}

function makeShopSignTexture(title: string, subtitle: string, bgHex: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 14, 128);
    ctx.fillRect(498, 0, 14, 128);
    ctx.fillRect(0, 114, 512, 14);
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 52px sans-serif';
    ctx.fillText(title, 256, 48);
    ctx.fillStyle = 'rgba(241,245,249,0.86)';
    ctx.font = '600 22px sans-serif';
    ctx.fillText(subtitle, 256, 90);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Stage 11: Surrounding Kasbi Neighborhood District (Butun tuman kengayishi)
 * - Cross-streets at x = -72 and x = +72 connecting south to the new boulevard (z = 104)
 * - Central "Kasbi bog'i" mini-park square with fountain, paths, benches, trees, and lanterns
 * - 4 brand-free neighborhood shops (Nonvoyxona, Oziq-ovqat, Dorixona, Kitoblar)
 * - 2-3 story mahalla residential blocks with solid colliders
 * All repeated meshes are batched via InstancedMesh for silky 30+ FPS on Low quality.
 */
export function buildKasbiDistrict(
  colliders: CollisionBox[],
  initialQuality: QualityPreset = 'medium',
): KasbiDistrictHandle {
  const group = new THREE.Group();
  group.name = 'stage11_kasbi_district';

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const shadowMeshes: THREE.Object3D[] = [];

  const registerGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const registerMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // Shared PBR Materials
  const asphaltMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x383e46, roughness: 0.92, metalness: 0.04 }));
  const stripeMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xe9eef4, roughness: 0.85, metalness: 0.02 }));
  const sidewalkMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xc2bcb2, roughness: 0.9, metalness: 0.02 }));
  const parkGrassMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x5c8b47, roughness: 0.95, metalness: 0.0 }));
  const plazaStoneMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xd4ccbd, roughness: 0.84, metalness: 0.04 }));
  const waterMat = registerMat(new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.14,
    metalness: 0.25,
    transparent: true,
    opacity: 0.86,
  }));
  const darkMetalMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x202731, roughness: 0.42, metalness: 0.72 }));
  const woodBenchMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.76, metalness: 0.04 }));
  const trunkMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x5b412e, roughness: 0.92, metalness: 0.0 }));
  const leafDarkMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x3f7036, roughness: 0.85, metalness: 0.0 }));
  const leafLightMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x5e9444, roughness: 0.82, metalness: 0.0 }));
  const roofTerracottaMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x8a4836, roughness: 0.82, metalness: 0.06 }));
  const roofSlateMat = registerMat(new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.78, metalness: 0.14 }));
  const stuccoWarmMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xe7dfd1, roughness: 0.88, metalness: 0.02 }));
  const stuccoSandMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xdfd0ba, roughness: 0.88, metalness: 0.02 }));
  const stuccoCoolMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xd6dce2, roughness: 0.86, metalness: 0.02 }));
  const windowGlowMat = registerMat(new THREE.MeshStandardMaterial({
    color: 0x23384f,
    emissive: 0xffd28a,
    emissiveIntensity: 0.08,
    roughness: 0.16,
    metalness: 0.72,
  }));
  const lanternGlobeMat = registerMat(new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xffcf75,
    emissiveIntensity: 0.25,
    roughness: 0.22,
  }));

  const addSolidCol = (cx: number, cz: number, w: number, d: number, h: number) => {
    colliders.push([cx - w * 0.5, cz - d * 0.5, cx + w * 0.5, cz + d * 0.5, 0, h]);
  };

  // --- 1. Cross-Streets (x = ±72) & Southern Boulevard (z = 104) ---
  const roadPlaneGeo = registerGeo(new THREE.PlaneGeometry(1, 1));
  roadPlaneGeo.rotateX(-Math.PI * 0.5);

  const addRoadRect = (cx: number, cz: number, w: number, d: number, y = 0.073) => {
    const m = new THREE.Mesh(roadPlaneGeo, asphaltMat);
    m.scale.set(w, 1, d);
    m.position.set(cx, y, cz);
    m.receiveShadow = true;
    group.add(m);
  };

  // Two North-South intersecting streets connecting south from the main road
  addRoadRect(-72, 86.5, 7.6, 51.0, 0.074);
  addRoadRect(72, 86.5, 7.6, 51.0, 0.074);
  // Southern East-West boulevard ("Kasbi shoh ko'chasi")
  addRoadRect(0, 104, 236, 7.8, 0.073);

  // Sidewalks along cross-streets and south boulevard
  const swGeo = registerGeo(new THREE.BoxGeometry(1, 0.12, 1));
  const addWalk = (cx: number, cz: number, w: number, d: number) => {
    const m = new THREE.Mesh(swGeo, sidewalkMat);
    m.scale.set(w, 1, d);
    m.position.set(cx, 0.06, cz);
    m.receiveShadow = true;
    group.add(m);
  };
  addWalk(-77.1, 81.8, 2.6, 36.2);
  addWalk(-66.9, 81.8, 2.6, 36.2);
  addWalk(66.9, 81.8, 2.6, 36.2);
  addWalk(77.1, 81.8, 2.6, 36.2);
  addWalk(0, 98.8, 128, 2.6);
  addWalk(0, 109.2, 236, 2.6);

  // Dashed lane markings (single InstancedMesh)
  const dashMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();
  for (let z = 67; z <= 97; z += 5.2) {
    for (const cx of [-72, 72]) {
      dummy.position.set(cx, 0.082, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(0.18, 1, 2.4);
      dummy.updateMatrix();
      dashMatrices.push(dummy.matrix.clone());
    }
  }
  for (let x = -108; x <= 108; x += 6.2) {
    if (Math.abs(x + 72) < 5.5 || Math.abs(x - 72) < 5.5) continue;
    dummy.position.set(x, 0.082, 104);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(2.9, 1, 0.18);
    dummy.updateMatrix();
    dashMatrices.push(dummy.matrix.clone());
  }
  // Crosswalk stripes at main intersection south edges & boulevard
  for (const cx of [-72, 72]) {
    for (let dx = -2.8; dx <= 2.8; dx += 0.92) {
      dummy.position.set(cx + dx, 0.083, 62.6);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(0.46, 1, 2.2);
      dummy.updateMatrix();
      dashMatrices.push(dummy.matrix.clone());

      dummy.position.set(cx + dx, 0.083, 98.6);
      dummy.updateMatrix();
      dashMatrices.push(dummy.matrix.clone());
    }
  }
  const dashInst = new THREE.InstancedMesh(roadPlaneGeo, stripeMat, dashMatrices.length);
  dashMatrices.forEach((mtx, i) => dashInst.setMatrixAt(i, mtx));
  dashInst.instanceMatrix.needsUpdate = true;
  dashInst.receiveShadow = true;
  group.add(dashInst);

  // --- 2. Central "Kasbi bog'i" Mini-Park Square (x: -28..28, z: 65..97) ---
  const lawn = new THREE.Mesh(roadPlaneGeo, parkGrassMat);
  lawn.scale.set(56, 1, 32);
  lawn.position.set(0, 0.045, 81.2);
  lawn.receiveShadow = true;
  group.add(lawn);

  // Paved cross-paths
  const pathNS = new THREE.Mesh(swGeo, plazaStoneMat);
  pathNS.scale.set(4.4, 0.72, 33.4);
  pathNS.position.set(0, 0.055, 81.2);
  pathNS.receiveShadow = true;
  const pathEW = new THREE.Mesh(swGeo, plazaStoneMat);
  pathEW.scale.set(56.0, 0.72, 4.2);
  pathEW.position.set(0, 0.055, 81.5);
  pathEW.receiveShadow = true;
  group.add(pathNS, pathEW);

  // Central Circular Plaza & Fountain at (0, 0, 81.5)
  const plazaRingGeo = registerGeo(new THREE.CylinderGeometry(7.4, 7.6, 0.11, 28));
  const plazaRing = new THREE.Mesh(plazaRingGeo, plazaStoneMat);
  plazaRing.position.set(0, 0.055, 81.5);
  plazaRing.receiveShadow = true;
  group.add(plazaRing);

  const basinRimGeo = registerGeo(new THREE.CylinderGeometry(2.75, 2.9, 0.62, 20));
  const basinRim = new THREE.Mesh(basinRimGeo, stuccoWarmMat);
  basinRim.position.set(0, 0.34, 81.5);
  basinRim.receiveShadow = true;
  group.add(basinRim);
  shadowMeshes.push(basinRim);

  const waterGeo = registerGeo(new THREE.CircleGeometry(2.42, 20));
  waterGeo.rotateX(-Math.PI * 0.5);
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(0, 0.66, 81.5);
  group.add(waterMesh);

  const spoutGeo = registerGeo(new THREE.CylinderGeometry(0.28, 0.44, 1.35, 12));
  const spout = new THREE.Mesh(spoutGeo, stuccoCoolMat);
  spout.position.set(0, 0.92, 81.5);
  const bowlGeo = registerGeo(new THREE.CylinderGeometry(0.95, 0.45, 0.22, 14));
  const bowl = new THREE.Mesh(bowlGeo, stuccoWarmMat);
  bowl.position.set(0, 1.52, 81.5);
  const jetGeo = registerGeo(new THREE.CylinderGeometry(0.06, 0.16, 0.72, 8));
  const jet = new THREE.Mesh(jetGeo, waterMat);
  jet.position.set(0, 1.9, 81.5);
  group.add(spout, bowl, jet);
  addSolidCol(0, 81.5, 5.4, 5.4, 1.8);

  // 8 Instanced Park Benches circling the fountain plaza
  const benchSeatGeo = registerGeo(new THREE.BoxGeometry(1.9, 0.08, 0.52));
  const benchBackGeo = registerGeo(new THREE.BoxGeometry(1.9, 0.42, 0.07));
  const benchLegGeo = registerGeo(new THREE.BoxGeometry(0.10, 0.44, 0.48));
  const benchCount = 8;
  const seatInst = new THREE.InstancedMesh(benchSeatGeo, woodBenchMat, benchCount);
  const backInst = new THREE.InstancedMesh(benchBackGeo, woodBenchMat, benchCount);
  const legInst = new THREE.InstancedMesh(benchLegGeo, darkMetalMat, benchCount * 2);
  let li = 0;
  for (let i = 0; i < benchCount; i++) {
    const ang = (i / benchCount) * Math.PI * 2 + Math.PI / 8;
    const bx = Math.sin(ang) * 5.65;
    const bz = 81.5 + Math.cos(ang) * 5.65;
    const yaw = ang + Math.PI;
    dummy.position.set(bx, 0.46, bz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    seatInst.setMatrixAt(i, dummy.matrix);

    const backOffX = -Math.sin(yaw) * 0.22;
    const backOffZ = -Math.cos(yaw) * 0.22;
    dummy.position.set(bx + backOffX, 0.72, bz + backOffZ);
    dummy.updateMatrix();
    backInst.setMatrixAt(i, dummy.matrix);

    for (const s of [-0.72, 0.72]) {
      const lx = bx + Math.cos(yaw) * s;
      const lz = bz - Math.sin(yaw) * s;
      dummy.position.set(lx, 0.23, lz);
      dummy.updateMatrix();
      legInst.setMatrixAt(li++, dummy.matrix);
    }
  }
  seatInst.instanceMatrix.needsUpdate = true;
  backInst.instanceMatrix.needsUpdate = true;
  legInst.instanceMatrix.needsUpdate = true;
  group.add(seatInst, backInst, legInst);

  // Low-poly Shade Trees (Instanced trunks + dual foliage crowns)
  const treeCoords: Array<[number, number, number]> = [
    [-21, 71, 1.05], [-12, 71, 0.92], [12, 71, 1.0], [21, 71, 1.1],
    [-22, 91, 1.12], [-12, 91, 0.95], [12, 91, 1.02], [22, 91, 1.08],
    [-23, 81.5, 0.9], [23, 81.5, 0.94],
    [-62, 78, 1.0], [62, 78, 0.98],
    [-62, 94, 1.05], [62, 94, 1.02],
  ];
  const trunkGeo = registerGeo(new THREE.CylinderGeometry(0.16, 0.26, 2.8, 7));
  const crownGeoA = registerGeo(new THREE.IcosahedronGeometry(1.65, 0));
  const crownGeoB = registerGeo(new THREE.IcosahedronGeometry(1.22, 0));
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
  const crownsA = new THREE.InstancedMesh(crownGeoA, leafDarkMat, treeCoords.length);
  const crownsB = new THREE.InstancedMesh(crownGeoB, leafLightMat, treeCoords.length);
  treeCoords.forEach(([tx, tz, s], idx) => {
    dummy.position.set(tx, 1.4 * s, tz);
    dummy.rotation.set(0, idx * 0.8, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(tx, 3.25 * s, tz);
    dummy.scale.set(s, s * 0.88, s);
    dummy.updateMatrix();
    crownsA.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(tx + 0.45 * s, 4.15 * s, tz - 0.3 * s);
    dummy.scale.set(s, s * 0.82, s);
    dummy.updateMatrix();
    crownsB.setMatrixAt(idx, dummy.matrix);
    addSolidCol(tx, tz, 0.3, 0.3, 2.6);
  });
  trunks.instanceMatrix.needsUpdate = true;
  crownsA.instanceMatrix.needsUpdate = true;
  crownsB.instanceMatrix.needsUpdate = true;
  group.add(trunks, crownsA, crownsB);
  shadowMeshes.push(crownsA);

  // Park & Boulevard Lantern Poles (Instanced poles + glowing globes)
  const poleCoords: Array<[number, number]> = [
    [-8.5, 73.5], [8.5, 73.5], [-8.5, 89.5], [8.5, 89.5],
    [-25, 67.5], [25, 67.5],
    [-58, 99.0], [-32, 99.0], [32, 99.0], [58, 99.0],
  ];
  const poleGeo = registerGeo(new THREE.CylinderGeometry(0.06, 0.10, 4.2, 7));
  const globeGeo = registerGeo(new THREE.SphereGeometry(0.22, 8, 8));
  const poleInst = new THREE.InstancedMesh(poleGeo, darkMetalMat, poleCoords.length);
  const globeInst = new THREE.InstancedMesh(globeGeo, lanternGlobeMat, poleCoords.length);
  poleCoords.forEach(([px, pz], i) => {
    dummy.position.set(px, 2.1, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px, 4.32, pz);
    dummy.updateMatrix();
    globeInst.setMatrixAt(i, dummy.matrix);
  });
  poleInst.instanceMatrix.needsUpdate = true;
  globeInst.instanceMatrix.needsUpdate = true;
  group.add(poleInst, globeInst);

  // --- 3. Brand-Free Neighborhood Shops (facing north toward the school & main road) ---
  const shopSpecs: Array<{
    cx: number;
    cz: number;
    w: number;
    d: number;
    h: number;
    title: string;
    subtitle: string;
    wallMat: THREE.Material;
    awningHex: number;
    signBg: string;
    signAccent: string;
  }> = [
    {
      cx: -51.5,
      cz: 71.5,
      w: 11.2,
      d: 9.0,
      h: 4.9,
      title: 'NONVOYXONA',
      subtitle: 'Issiq tandir nonlari',
      wallMat: stuccoSandMat,
      awningHex: 0xb45309,
      signBg: '#451a03',
      signAccent: '#f59e0b',
    },
    {
      cx: -39.2,
      cz: 71.5,
      w: 11.2,
      d: 9.0,
      h: 4.9,
      title: 'OZIQ-OVQAT',
      subtitle: 'Mahalla do‘koni',
      wallMat: stuccoWarmMat,
      awningHex: 0x047857,
      signBg: '#064e3b',
      signAccent: '#34d399',
    },
    {
      cx: 39.2,
      cz: 71.5,
      w: 11.2,
      d: 9.0,
      h: 4.9,
      title: 'DORIXONA',
      subtitle: 'Salomatlik markazi',
      wallMat: stuccoCoolMat,
      awningHex: 0x0e7490,
      signBg: '#083344',
      signAccent: '#22d3ee',
    },
    {
      cx: 51.5,
      cz: 71.5,
      w: 11.2,
      d: 9.0,
      h: 4.9,
      title: 'KITOBLAR',
      subtitle: 'O‘quv qurollari',
      wallMat: stuccoWarmMat,
      awningHex: 0x3730a3,
      signBg: '#1e1b4b',
      signAccent: '#818cf8',
    },
  ];

  const unitBox = registerGeo(new THREE.BoxGeometry(1, 1, 1));
  const signGeo = registerGeo(new THREE.PlaneGeometry(6.8, 1.45));

  shopSpecs.forEach((s) => {
    const body = new THREE.Mesh(unitBox, s.wallMat);
    body.scale.set(s.w, s.h, s.d);
    body.position.set(s.cx, s.h * 0.5, s.cz);
    body.receiveShadow = true;
    group.add(body);
    shadowMeshes.push(body);

    const roof = new THREE.Mesh(unitBox, roofSlateMat);
    roof.scale.set(s.w + 0.5, 0.45, s.d + 0.5);
    roof.position.set(s.cx, s.h + 0.22, s.cz);
    group.add(roof);

    const awningMat = registerMat(new THREE.MeshStandardMaterial({ color: s.awningHex, roughness: 0.72, metalness: 0.08 }));
    const awning = new THREE.Mesh(unitBox, awningMat);
    awning.scale.set(s.w - 0.8, 0.22, 1.75);
    awning.position.set(s.cx, 2.95, s.cz - s.d * 0.5 - 0.72);
    awning.rotation.x = 0.22;
    group.add(awning);

    // Recessed storefront glass (faces north = -Z)
    const win = new THREE.Mesh(unitBox, windowGlowMat);
    win.scale.set(s.w - 2.4, 2.15, 0.14);
    win.position.set(s.cx, 1.38, s.cz - s.d * 0.5 - 0.04);
    group.add(win);

    // Entrance door frame
    const door = new THREE.Mesh(unitBox, darkMetalMat);
    door.scale.set(1.25, 2.35, 0.18);
    door.position.set(s.cx, 1.2, s.cz - s.d * 0.5 - 0.06);
    group.add(door);

    // Fascia sign board facing north (-Z -> rotation.y = Math.PI)
    const signTex = makeShopSignTexture(s.title, s.subtitle, s.signBg, s.signAccent);
    texs.push(signTex);
    const signMat = registerMat(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45, metalness: 0.05 }));
    const sign = new THREE.Mesh(signGeo, signMat);
    sign.position.set(s.cx, s.h - 0.88, s.cz - s.d * 0.5 - 0.09);
    sign.rotation.y = Math.PI;
    group.add(sign);

    // Front concrete apron sidewalk
    addWalk(s.cx, s.cz - s.d * 0.5 - 1.5, s.w + 0.6, 3.0);
    addSolidCol(s.cx, s.cz, s.w, s.d, s.h);
  });

  // --- 4. Mahalla & 3-Story Residential Blocks ---
  const bldgSpecs: Array<{
    cx: number;
    cz: number;
    w: number;
    d: number;
    h: number;
    wallMat: THREE.Material;
    roofMat: THREE.Material;
  }> = [
    // South-mid courtyard homes behind shops
    { cx: -45.5, cz: 88.5, w: 21.5, d: 10.5, h: 7.4, wallMat: stuccoWarmMat, roofMat: roofTerracottaMat },
    { cx: 45.5, cz: 88.5, w: 21.5, d: 10.5, h: 7.4, wallMat: stuccoSandMat, roofMat: roofTerracottaMat },
    // West outer mahalla block across x = -72 cross-street
    { cx: -92.0, cz: 76.0, w: 20.0, d: 12.0, h: 10.6, wallMat: stuccoCoolMat, roofMat: roofSlateMat },
    { cx: -92.0, cz: 91.5, w: 18.0, d: 10.0, h: 7.2, wallMat: stuccoWarmMat, roofMat: roofTerracottaMat },
    // East outer mahalla block across x = +72 cross-street
    { cx: 92.0, cz: 76.0, w: 20.0, d: 12.0, h: 10.6, wallMat: stuccoSandMat, roofMat: roofSlateMat },
    { cx: 92.0, cz: 91.5, w: 18.0, d: 10.0, h: 7.2, wallMat: stuccoCoolMat, roofMat: roofTerracottaMat },
    // Southern boulevard skyline row
    { cx: -56.0, cz: 117.5, w: 24.0, d: 11.0, h: 10.8, wallMat: stuccoWarmMat, roofMat: roofSlateMat },
    { cx: -22.0, cz: 117.5, w: 22.0, d: 11.0, h: 7.6, wallMat: stuccoSandMat, roofMat: roofTerracottaMat },
    { cx: 22.0, cz: 117.5, w: 22.0, d: 11.0, h: 7.6, wallMat: stuccoWarmMat, roofMat: roofTerracottaMat },
    { cx: 56.0, cz: 117.5, w: 24.0, d: 11.0, h: 10.8, wallMat: stuccoCoolMat, roofMat: roofSlateMat },
  ];

  const winMatrices: THREE.Matrix4[] = [];
  bldgSpecs.forEach((b) => {
    const body = new THREE.Mesh(unitBox, b.wallMat);
    body.scale.set(b.w, b.h, b.d);
    body.position.set(b.cx, b.h * 0.5, b.cz);
    body.receiveShadow = true;
    group.add(body);
    shadowMeshes.push(body);

    const roof = new THREE.Mesh(unitBox, b.roofMat);
    roof.scale.set(b.w + 0.8, 0.58, b.d + 0.8);
    roof.position.set(b.cx, b.h + 0.29, b.cz);
    group.add(roof);

    // Repeating window matrices on north & south facades
    const floors = Math.max(2, Math.round(b.h / 3.4));
    const cols = Math.max(3, Math.floor((b.w - 3) / 3.8));
    for (let fl = 0; fl < floors; fl++) {
      const wy = 2.0 + fl * 3.1;
      for (let c = 0; c < cols; c++) {
        const wx = b.cx - ((cols - 1) * 3.6) * 0.5 + c * 3.6;
        for (const side of [-1, 1]) {
          dummy.position.set(wx, wy, b.cz + side * (b.d * 0.5 + 0.04));
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1.35, 1.45, 0.08);
          dummy.updateMatrix();
          winMatrices.push(dummy.matrix.clone());
        }
      }
    }
    addSolidCol(b.cx, b.cz, b.w, b.d, b.h);
  });

  const winInst = new THREE.InstancedMesh(unitBox, windowGlowMat, winMatrices.length);
  winMatrices.forEach((m, i) => winInst.setMatrixAt(i, m));
  winInst.instanceMatrix.needsUpdate = true;
  group.add(winInst);

  const setQuality = (q: QualityPreset) => {
    const cast = q !== 'low';
    shadowMeshes.forEach((obj) => {
      obj.castShadow = cast;
    });
  };
  setQuality(initialQuality);

  const setNightLevel = (level: number) => {
    const n = Math.max(0, Math.min(1, level));
    windowGlowMat.emissiveIntensity = 0.06 + n * 1.15;
    lanternGlobeMat.emissiveIntensity = 0.2 + n * 2.2;
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    texs.forEach((t) => t.dispose());
  };

  return { group, setNightLevel, setQuality, dispose };
}
