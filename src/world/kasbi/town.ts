import * as THREE from 'three';
import type { CollisionBox } from '../../engine/geometryBuilder';
import { getGltfLoader, getKtx2Loader } from '../../engine/assetLoaders';
import type { QualityPreset } from '../../types/scene';
import { BUILDING, TILE, WALL, loadTown, type TownData, type TownTile } from './kasbiData';
import { asset } from './kasbiFiles';
import { TURN, toGame, toMap } from './place';
import { busStop, landmarks } from './landmarks';
import { MeshBuffer, TEX, WHITE, townMaterial, type Prop } from './meshBuffer';
import { RoadNet, type LanePoint } from './roads';
import { adStand, createAds, type AdSpot } from './ads';
import { FAROVON_SOLIDS, farovon, farovonFront, farovonShow } from './farovon';
import { createGrass } from './grass';
import { createGoods } from './goods';
import { createNightLight, lampLit } from './nightLight';
import { GROUND_Y, buildTile, lampsOf, type PoleLamp } from './tileBuilder';

export interface KasbiTown {
  group: THREE.Group;
  roads: RoadNet;
  /** Where the player and the car start. */
  start: LanePoint;
  /** Walls along the end of the map, and a point brought back inside them. */
  edge: CollisionBox[];
  inside: (x: number, z: number) => [number, number];
  setNightLevel: (level: number) => void;
  setQuality: (quality: QualityPreset) => void;
  /** Builds the neighbourhood, moves trees and signals. Returns the walls around the player when they changed. */
  update: (dt: number, x: number, z: number) => CollisionBox[] | null;
  /** Name of the place for the HUD. */
  placeName: (x: number, z: number) => string;
  surfaceAt: (x: number, z: number) => 'concrete' | 'grass';
  /** Everything within reach is built (used while the loading screen is up). */
  fill: (x: number, z: number, reach: number) => void;
  data: TownData;
  /** Places for advertisements. */
  ads: readonly AdSpot[];
  /** Leaving the map: the next update hands out the walls again. */
  sleep: () => void;
  dispose: () => void;
}

interface LiveTile {
  group: THREE.Group;
  detail: THREE.Object3D[];
  props: Prop[];
  trees: THREE.InstancedMesh | null;
  x: number;
  z: number;
}

const FAR_FRAME = [
  [9, 8.6],
  [5, 13.4],
  [7, 5.4],
];
const RANGE: Record<QualityPreset, { far: number; detail: number; trees: number; treeCap: number }> = {
  low: { far: 330, detail: 95, trees: 32, treeCap: 30 },
  medium: { far: 450, detail: 140, trees: 48, treeCap: 64 },
  high: { far: 570, detail: 240, trees: 95, treeCap: 190 },
};

/** Loads the map files and prepares the town. Called on the first visit only. */
export async function createKasbiTown(initial: QualityPreset): Promise<KasbiTown> {
  const [data, picture, farTrees, grassPicture, treeFile, goodsFile] = await Promise.all([
    loadTown(),
    getKtx2Loader().loadAsync(asset('kasbi.ktx2')),
    getKtx2Loader().loadAsync(asset('trees-far.ktx2')),
    getKtx2Loader().loadAsync(asset('grass.ktx2')),
    getGltfLoader().loadAsync(asset('trees.glb')),
    getGltfLoader().loadAsync(asset('market.glb')),
  ]);
  const group = new THREE.Group();
  group.name = 'kasbi_town';
  let quality = initial;
  const roads = new RoadNet(data);
  const special = landmarks(data);

  const drawIn = (x: number, z: number, f: (b: MeshBuffer, d: MeshBuffer) => void) => {
    const key = `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`;
    special.draw.set(key, [...(special.draw.get(key) ?? []), f]);
    const [b, d] = [new MeshBuffer(), new MeshBuffer()];
    f(b, d);
    special.lamps.push(...b.lamps, ...d.lamps);
  };

  // The shopping centre: the biggest public building next to its place on the map.
  const [fx, fz] = toGame(126, 45);
  const centre = [...data.tiles.values()]
    .flatMap((t) => t.buildings)
    .filter((b) => b.kind === BUILDING.public && Math.hypot(b.x - fx, b.z - fz) < 40)
    .sort((a, b) => b.w * b.d - a.w * a.d)[0];
  centre.handmade = true;
  drawIn(centre.x, centre.z, (b, d) => farovon(b, d, centre));
  const show = farovonShow(centre);
  group.add(show.group);
  const front = farovonFront(centre);
  for (const [l, o, hl, ho, h] of FAROVON_SOLIDS) {
    const [p, q] = [front(l, 0, o), front(l + 1, 0, o)];
    special.solids.push([p[0] - hl, p[2] - ho, p[0] + hl, p[2] + ho, 0, h, Math.atan2(q[2] - p[2], q[0] - p[0])]);
  }
  // No trees in the pool or on the path.
  for (const t of data.tiles.values())
    t.trees = t.trees.filter((tr) => {
      const [p, q, r] = [front(0, 0, 0), front(1, 0, 0), front(0, 0, 1)];
      const [dx, dz] = [tr.x - p[0], tr.z - p[2]];
      const l = dx * (q[0] - p[0]) + dz * (q[2] - p[2]);
      const o = dx * (r[0] - p[0]) + dz * (r[2] - p[2]);
      return !(o > -2 && o < 14 && l > -22 && l < 6) && !(Math.abs(l) < 4.5 && o >= 14 && o < 19);
    });

  // ---- lamps: on the main streets, on the power poles of the lanes, over gates, in shops and in the bazaar
  const poleLamps = new Map<string, PoleLamp[]>();
  for (const [key, t] of data.tiles) {
    const list: PoleLamp[] = [];
    t.poles.forEach((span) => {
      const [x, z] = span[0];
      if (t.lamps.some((l) => Math.hypot(l.x - x, l.z - z) < 24)) return;
      const p = roads.point(roads.nearest(x, z), 0, null);
      if (Math.hypot(p.x - x, p.z - z) < 9) list.push({ x, z, yaw: Math.atan2(p.x - x, p.z - z) });
    });
    poleLamps.set(key, list);
  }
  const uNight = { value: 0 };
  picture.wrapS = picture.wrapT = THREE.RepeatWrapping;
  picture.anisotropy = 8;
  const wireMat = new THREE.LineBasicMaterial({ color: 0x23262b, transparent: true, opacity: 0.75 });
  const owned: Array<{ dispose: () => void }> = [wireMat, picture, farTrees];

  const shadows = () => quality !== 'low';

  // Under everything, in case two pieces of ground leave a hair's gap.
  const [ax0, az0, ax1, az1] = data.place.area;
  const under = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x9a8767 }));
  const [midMapX, midMapZ, spanX, spanZ] = [(ax0 + ax1) / 2, (az0 + az1) / 2, (ax1 - ax0) / 2, (az1 - az0) / 2];
  const [midX, midZ] = toGame(midMapX, midMapZ);
  under.position.set(midX, GROUND_Y - 0.7, midZ);
  group.add(under);
  owned.push(under.geometry, under.material as THREE.Material);

  // Dust haze on the horizon: hides the line where the ground ends and the sky begins.
  const hazeGeo = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0);
  const hazeMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color() } },
    vertexShader: 'varying float vUp; void main() { vUp = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uColor; varying float vUp; void main() { gl_FragColor = vec4(uColor, pow(1.0 - vUp, 2.4));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
  });
  const haze = new THREE.Mesh(hazeGeo, hazeMat);
  haze.frustumCulled = false;
  haze.renderOrder = -5;
  haze.onBeforeRender = (_r, scene, camera) => {
    const fog = (scene as THREE.Scene).fog;
    if (fog) hazeMat.uniforms.uColor.value.copy(fog.color);
    const r = (camera as THREE.PerspectiveCamera).far * 0.84;
    haze.scale.set(r, r * 0.2, r);
    haze.position.set(camera.position.x, -2, camera.position.z);
    haze.updateMatrixWorld();
    haze.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, haze.matrixWorld);
  };
  group.add(haze);
  owned.push(hazeGeo, hazeMat);

  // Boards on the public buildings.
  const board = (mapX: number, mapZ: number, row: number, layer: number = TEX.boards) => {
    const [x, z] = toGame(mapX, mapZ);
    let best: { b: TownTile['buildings'][number]; d: number } | null = null;
    for (const t of data.tiles.values()) for (const b of t.buildings) if (b.kind === BUILDING.public) {
      const d = Math.hypot(b.x - x, b.z - z);
      if (!best || d < best.d) best = { b, d };
    }
    if (!best) return;
    const { b } = best as { b: TownTile['buildings'][number] };
    const c = Math.cos(b.angle);
    const s = Math.sin(b.angle);
    const [nu, nv] = [[1, 0], [-1, 0], [0, 1], [0, -1]][b.front];
    const reach = (b.front < 2 ? b.w : b.d) + 0.3;
    const half = Math.min(6, (b.front < 2 ? b.d : b.w) * 0.8);
    const at = (t: number, y: number): [number, number, number] => {
      const u = nu * reach + nv * t;
      const v = nv * reach - nu * t;
      return [b.x + u * c - v * s, y, b.z + u * s + v * c];
    };
    const y0 = b.h - 0.6;
    const y1 = y0 + half / 4;
    const key = `${Math.floor(b.x / TILE)},${Math.floor(b.z / TILE)}`;
    special.draw.set(key, [...(special.draw.get(key) ?? []), (_, d) => d.quad(at(-half, y0), at(half, y0), at(half, y1), at(-half, y1), [0, 1, (7 - row) / 8, (8 - row) / 8], WHITE, layer, 1)]);
  };
  board(660, -291, 6);
  board(1710, 220, 3, TEX.front);
  board(202, -117, 3);
  board(505, -590, 7);
  board(1532, 230, 3, TEX.boards2);
  board(1100, 700, 7);

  // Bus stops on both sides of the main road, a little after the junction.
  const stops = [
    { x: 40, z: -105, yaw: 0 },
    { x: 8, z: 150, yaw: Math.PI },
  ].map((s) => {
    const p = roads.point(roads.nearest(...toGame(s.x, s.z), s.yaw + TURN, 0), 0, null);
    // To the right of the lane, looking at the road.
    const off = 5.2;
    return { x: p.x - Math.cos(p.yaw) * off, z: p.z + Math.sin(p.yaw) * off, angle: -p.yaw - Math.PI / 2 };
  });
  for (const s of stops) {
    const key = `${Math.floor(s.x / TILE)},${Math.floor(s.z / TILE)}`;
    busStop(new Proxy({} as MeshBuffer, { get: () => () => 0 }), new Proxy({} as MeshBuffer, { get: () => () => 0 }), s.x, s.z, s.angle, (x, z, hx, hz, h, a) => special.solids.push([x - hx, z - hz, x + hx, z + hz, 0, h, a]));
    special.draw.set(key, [...(special.draw.get(key) ?? []), (b, d) => busStop(b, d, s.x, s.z, s.angle, () => undefined)]);
  }

  // ---- walls to bump into, sorted into 40 m squares
  const CELL = 40;
  const cells = new Map<string, CollisionBox[]>();
  const solid = (c: CollisionBox) => {
    const k = `${Math.floor((c[0] + c[2]) / 2 / CELL)},${Math.floor((c[1] + c[3]) / 2 / CELL)}`;
    const list = cells.get(k);
    if (list) list.push(c);
    else cells.set(k, [c]);
  };
  const line = (x0: number, z0: number, x1: number, z1: number, half: number, h: number) => {
    // Long pieces are cut, so that each part is found from its own square.
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 30));
    const angle = Math.atan2(z1 - z0, x1 - x0);
    const hl = Math.hypot(x1 - x0, z1 - z0) / n / 2;
    for (let k = 0; k < n; k++) {
      const cx = x0 + ((x1 - x0) * (k + 0.5)) / n;
      const cz = z0 + ((z1 - z0) * (k + 0.5)) / n;
      solid([cx - hl, cz - half, cx + hl, cz + half, 0, h, angle]);
    }
  };
  for (const t of data.tiles.values()) {
    for (const b of t.buildings) if (b.kind !== BUILDING.mosque) solid([b.x - b.w, b.z - b.d, b.x + b.w, b.z + b.d, 0, b.h, b.angle]);
    for (const w of t.walls) line(w.x0, w.z0, w.x1, w.z1, w.kind === WALL.canal ? w.h / 2 : 0.13, w.kind === WALL.canal ? 1 : w.h);
    for (const l of t.lamps) solid([l.x - 0.12, l.z - 0.12, l.x + 0.12, l.z + 0.12, 0, 8]);
    for (const s of t.poles) solid([s[0][0] - 0.15, s[0][1] - 0.15, s[0][0] + 0.15, s[0][1] + 0.15, 0, 8]);
  }
  special.solids.forEach(solid);
  for (const s of data.signals) solid([s.x - 0.12, s.z - 0.12, s.x + 0.12, s.z + 0.12, 0, 4]);
  const near = (x: number, z: number): CollisionBox[] => {
    const out: CollisionBox[] = [];
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) out.push(...(cells.get(`${cx + i},${cz + j}`) ?? []));
    return out;
  };

  // ---- places for advertisements: beside the road where nothing is in the way
  const spots: AdSpot[] = [];
  const free = (x: number, z: number, r: number) =>
    near(x, z).every((c) => {
      const [cx, cz] = [(c[0] + c[2]) / 2, (c[1] + c[3]) / 2];
      const a = c[6] ?? 0;
      const u = (x - cx) * Math.cos(a) + (z - cz) * Math.sin(a);
      const v = -(x - cx) * Math.sin(a) + (z - cz) * Math.cos(a);
      return Math.hypot(Math.max(0, Math.abs(u) - (c[2] - c[0]) / 2), Math.max(0, Math.abs(v) - (c[3] - c[1]) / 2)) > r;
    });
  const offRoad = (x: number, z: number) => {
    const s = roads.nearest(x, z);
    const p = roads.point({ ...s, lane: 0 }, 0, null);
    return Math.hypot(p.x - x, p.z - z) - data.edges[s.edge].width / 2;
  };
  const [st, park] = [data.place.hand.stadium, [1160, 60]];
  ([[1, 51, -75, 0], [2, 51, 120, Math.PI], [3, 170, 5, -Math.PI / 2], [4, 586, -125, Math.PI / 2], [5, 660, -190, null], [6, 1710, 100, null], [7, st[0], st[1], null], [8, park[0], park[1], null]] as Array<[number, number, number, number | null]>).forEach(([id, mx, mz, yaw]) => {
    // Look near the place first, then in growing rings around it.
    for (let ring = 0; ring < (yaw === null ? 33 : 1); ring++) {
      const far = Math.ceil(ring / 8) * 45;
      const [tx, tz] = toGame(mx + Math.cos(ring * 0.785) * far, mz + Math.sin(ring * 0.785) * far);
      const spot = yaw === null ? roads.nearest(tx, tz) : roads.nearest(tx, tz, yaw + TURN, 1);
      for (let k = 0; k < 40; k++)
        for (const side of [5.5, 6.5, 7.5, 8.5, 10]) {
          const p = roads.point(spot, (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 3, null);
          const x = p.x - Math.cos(p.yaw) * side;
          const z = p.z + Math.sin(p.yaw) * side;
          const look = p.yaw + Math.PI - 0.22;
          const wing = (e: number) => free(x + Math.cos(look) * 2.2 * e, z - Math.sin(look) * 2.2 * e, 1.5);
          if (offRoad(x, z) < 1.4 || !free(x, z, 1.5) || !wing(1) || !wing(-1)) continue;
          spots.push({ id, x, z, yaw: look, big: true });
          return;
        }
    }
  });
  const small = (id: number, p: readonly number[], q: readonly number[]) => spots.push({ id, x: p[0], z: p[2], yaw: Math.atan2(q[0] - p[0], q[2] - p[2]), big: false });
  stops.forEach((s, i) => {
    const at = (u: number, v: number) => [s.x + u * Math.cos(s.angle) - v * Math.sin(s.angle), 0, s.z + u * Math.sin(s.angle) + v * Math.cos(s.angle)];
    small(9 + i, at(i ? 5.2 : -5.2, 0), at(i ? 6.2 : -6.2, 0));
  });
  small(11, front(6.5, 0, 17), front(6.5, 0, 18));
  small(12, [...toGame(586 + 8, -100)].flatMap((v, i) => (i ? [0, v] : [v])), [...toGame(586 + 8, -101)].flatMap((v, i) => (i ? [0, v] : [v])));
  for (const s of spots) {
    drawIn(s.x, s.z, (b, d) => adStand(b, d, s));
    solid(s.big ? [s.x - 0.5, s.z - 0.5, s.x + 0.5, s.z + 0.5, 0, 5] : [s.x - 0.7, s.z - 0.1, s.x + 0.7, s.z + 0.1, 0, 2.4, -s.yaw]);
  }
  // Nothing grows between a driver and the picture.
  for (const t of data.tiles.values())
    t.trees = t.trees.filter((tr) =>
      !spots.some((s) => {
        const [dx, dz] = [tr.x - s.x, tr.z - s.z];
        const ahead = dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw);
        const aside = Math.abs(dx * Math.cos(s.yaw) - dz * Math.sin(s.yaw));
        return s.big ? ahead > -4 && ahead < 38 && aside < 6.5 : ahead > -1 && ahead < 8 && aside < 4;
      }));
  for (const t of data.tiles.values()) for (const l of t.trees) solid([l.x - 0.2, l.z - 0.2, l.x + 0.2, l.z + 0.2, 0, 3]);
  const ads = await createAds(spots);
  group.add(ads.group);
  const night = createNightLight([...[...data.tiles].flatMap(([k, t]) => lampsOf(t, poleLamps.get(k) ?? [])), ...special.lamps], uNight);
  group.add(night.halos);
  const uniforms = { ...night.uniforms, uTown: { value: picture as THREE.Texture | null }, uGrass: { value: new THREE.Vector3(0.33, 0.47, 0.09) } };
  const grass = createGrass(grassPicture, data, near, night.uniforms, quality);
  group.add(grass.mesh);
  const mainMat = townMaterial(uniforms);
  const groundMat = townMaterial(uniforms, { roughness: 0.96, side: THREE.FrontSide, envMapIntensity: 0.4 });
  const markMat = townMaterial(uniforms, { roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, side: THREE.FrontSide });
  owned.push(mainMat, groundMat, markMat);

  // ---- trees: a picture on two crossed cards far away, a real model close by
  const card = new THREE.BufferGeometry();
  {
    const pos: number[] = [];
    const nor: number[] = [];
    const uv: number[] = [];
    for (const [cx, cz] of [
      [1, 0],
      [0, 1],
    ])
      for (const [u, v] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 0],
        [1, 1],
        [0, 1],
      ]) {
        pos.push((u - 0.5) * cx, v, (u - 0.5) * cz);
        nor.push((u - 0.5) * cx, 1.1, (u - 0.5) * cz);
        uv.push(u, v);
      }
    card.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    card.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    card.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  }
  farTrees.anisotropy = 4;
  const treeCut = { value: RANGE[quality].trees };
  const cardMat = new THREE.MeshLambertMaterial({ map: farTrees, alphaTest: 0.42, side: THREE.DoubleSide });
  cardMat.onBeforeCompile = (s) => {
    s.uniforms.uCut = treeCut;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float kind;\nuniform float uCut;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2((uv.x * 0.98 + 0.01 + kind) * 0.25, uv.y);')
      // Where the model stands, its picture folds away.
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nif (distance(instanceMatrix[3].xz, cameraPosition.xz) < uCut) transformed *= 0.0;')
      // Lit from above on both sides, like a crown.
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  lampLit(cardMat, night.uniforms, 'kasbi-tree-cards');
  owned.push(card, cardMat);

  const allTrees = [...data.tiles.values()].flatMap((t) => t.trees);
  const treeCells = new Map<string, typeof allTrees>();
  for (const t of allTrees) {
    const k = `${Math.floor(t.x / CELL)},${Math.floor(t.z / CELL)}`;
    const list = treeCells.get(k);
    if (list) list.push(t);
    else treeCells.set(k, [t]);
  }
  const turn = (t: { x: number; z: number }) => (Math.abs(Math.sin(t.x * 12.9898 + t.z * 78.233) * 43758.5453) % 1) * Math.PI * 2;
  const models = [0, 1, 2].map((k) => {
    const parts: THREE.InstancedMesh[] = [];
    treeFile.scene.getObjectByName(`tree${k}`)?.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const src = m.material as THREE.MeshStandardMaterial;
      const leaf = src.name.startsWith('leaf');
      const mat = new THREE.MeshLambertMaterial({ map: src.map, alphaTest: leaf ? 0.45 : 0, side: leaf ? THREE.DoubleSide : THREE.FrontSide });
      if (leaf) {
        mat.color.setRGB(0.86, 0.84, 0.82);
        mat.onBeforeCompile = (s) => {
          s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(normal + vec3(0.0, 0.9, 0.0));');
          s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
        };
      }
      lampLit(mat, night.uniforms, leaf ? 'kasbi-leaf' : 'kasbi-trunk');
      const inst = new THREE.InstancedMesh(m.geometry, mat, RANGE.high.treeCap);
      // Compressed models keep their real size in the node.
      m.updateWorldMatrix(true, false);
      inst.userData.local = m.matrixWorld.clone();
      inst.frustumCulled = false;
      inst.castShadow = shadows();
      inst.userData.cast = true;
      inst.receiveShadow = !leaf;
      inst.count = 0;
      group.add(inst);
      parts.push(inst);
      owned.push(m.geometry, mat, src);
      if (src.map) owned.push(src.map);
    });
    return parts;
  });
  const M = new THREE.Matrix4();
  const P = new THREE.Matrix4();
  const S = new THREE.Vector3();
  const Q = new THREE.Quaternion();
  const V = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  const treesAt = { x: Infinity, z: Infinity };
  const placeTrees = (x: number, z: number) => {
    const { trees: reach, treeCap } = RANGE[quality];
    if (Math.hypot(x - treesAt.x, z - treesAt.z) < 5) return;
    treesAt.x = x;
    treesAt.z = z;
    const found: Array<{ t: (typeof allTrees)[number]; d: number }> = [];
    const r = Math.ceil((reach + 6) / CELL);
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    for (let i = -r; i <= r; i++)
      for (let j = -r; j <= r; j++)
        for (const t of treeCells.get(`${cx + i},${cz + j}`) ?? []) {
          const d = Math.hypot(t.x - x, t.z - z);
          if (d < reach + 6) found.push({ t, d });
        }
    found.sort((a, b) => a.d - b.d);
    const use = found.slice(0, treeCap);
    // Too many trees for the budget: the pictures begin a little closer.
    treeCut.value = found.length > treeCap ? Math.max(8, use[use.length - 1].d - 6) : reach;
    const count = [0, 0, 0];
    for (const { t } of use) {
      const k = Math.min(2, t.kind);
      const n = count[k]++;
      M.compose(V.set(t.x, GROUND_Y - 0.05, t.z), Q.setFromAxisAngle(UP, turn(t)), S.setScalar(t.size));
      for (const part of models[k]) part.setMatrixAt(n, P.multiplyMatrices(M, part.userData.local as THREE.Matrix4));
    }
    models.forEach((parts, k) =>
      parts.forEach((p) => {
        p.count = count[k];
        p.visible = count[k] > 0;
        p.instanceMatrix.needsUpdate = true;
      }),
    );
  };

  // ---- traffic signals: all posts in one mesh, all lamps in another
  const lampColors = { red: new THREE.Color(0xff2a1c), yellow: new THREE.Color(0xffb21c), green: new THREE.Color(0x2dff7a) };
  const lampOff = new THREE.Color(0x15181a);
  const lampGeo = new THREE.CircleGeometry(0.105, 14);
  const lampMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const lamps = new THREE.InstancedMesh(lampGeo, lampMat, Math.max(1, data.signals.length * 6));
  const postGeo = new THREE.CylinderGeometry(0.055, 0.07, 3.4, 8);
  const headGeo = new THREE.BoxGeometry(0.32, 0.98, 0.2);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x9aa1a8, roughness: 0.5, metalness: 0.4 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0x1b1e21, roughness: 0.6 });
  const posts = new THREE.InstancedMesh(postGeo, postMat, Math.max(1, data.signals.length * 2));
  const heads = new THREE.InstancedMesh(headGeo, headMat, Math.max(1, data.signals.length * 2));
  owned.push(lampGeo, lampMat, postGeo, headGeo, postMat, headMat);
  const heads2: Array<{ x: number; z: number; yaw: number; group: number }> = data.signals.map((s) => ({ x: s.x, z: s.z, yaw: s.yaw, group: s.group }));
  heads2.forEach((s, i) => {
    // The face looks at the drivers: away from the junction.
    Q.setFromAxisAngle(UP, s.yaw);
    S.set(1, 1, 1);
    posts.setMatrixAt(i, M.compose(V.set(s.x, 1.7, s.z), Q, S));
    heads.setMatrixAt(i, M.compose(V.set(s.x, 3.2, s.z), Q, S));
    for (let k = 0; k < 3; k++) {
      lamps.setMatrixAt(i * 3 + k, M.compose(V.set(s.x + Math.sin(s.yaw) * 0.105, 3.5 - k * 0.3, s.z + Math.cos(s.yaw) * 0.105), Q, S));
      lamps.setColorAt(i * 3 + k, lampOff);
    }
  });
  posts.count = heads.count = heads2.length;
  lamps.count = heads2.length * 3;
  posts.frustumCulled = heads.frustumCulled = lamps.frustumCulled = false;
  group.add(posts, heads, lamps);
  let shown = '';
  const showLights = () => {
    const now = heads2.map((s) => roads.light(s.group)[0]).join('');
    if (now === shown) return;
    shown = now;
    heads2.forEach((s, i) => {
      const l = roads.light(s.group);
      (['red', 'yellow', 'green'] as const).forEach((c, k) => lamps.setColorAt(i * 3 + k, l === c ? lampColors[c] : lampOff));
    });
    if (lamps.instanceColor) lamps.instanceColor.needsUpdate = true;
  };

  // ---- tiles
  const live = new Map<string, LiveTile>();
  let built = 0;
  let shownNight = -1;
  const build = (key: string, t: TownTile) => {
    const [i, j] = key.split(',').map(Number);
    const g = new THREE.Group();
    const extra = special.draw.get(key);
    const parts = buildTile(t, poleLamps.get(key) ?? [], extra && ((b, d) => extra.forEach((f) => f(b, d))));
    const detail: THREE.Object3D[] = [];
    const put = (geo: THREE.BufferGeometry | null, mat: THREE.Material, cast: boolean, small: boolean) => {
      if (!geo) return;
      const m = new THREE.Mesh(geo, mat);
      m.receiveShadow = true;
      m.castShadow = cast && shadows();
      m.userData.cast = cast;
      m.matrixAutoUpdate = false;
      g.add(m);
      if (small) detail.push(m);
    };
    put(parts.ground, groundMat, false, false);
    put(parts.marks, markMat, false, true);
    put(parts.base, mainMat, true, false);
    put(parts.detail, mainMat, false, true);
    if (parts.wires) {
      const w = new THREE.LineSegments(parts.wires, wireMat);
      w.matrixAutoUpdate = false;
      g.add(w);
      detail.push(w);
    }
    let trees: THREE.InstancedMesh | null = null;
    if (t.trees.length) {
      const geo = card.clone();
      trees = new THREE.InstancedMesh(geo, cardMat, t.trees.length);
      const kinds = new Float32Array(t.trees.length);
      t.trees.forEach((tr, n) => {
        const k = Math.min(2, tr.kind);
        kinds[n] = k;
        const [w, h] = FAR_FRAME[k];
        trees!.setMatrixAt(n, M.compose(V.set(tr.x, GROUND_Y - 0.05, tr.z), Q.setFromAxisAngle(UP, turn(tr)), S.set(w * tr.size, h * tr.size, w * tr.size)));
      });
      geo.setAttribute('kind', new THREE.InstancedBufferAttribute(kinds, 1));
      trees.computeBoundingSphere();
      g.add(trees);
    }
    group.add(g);
    built++;
    live.set(key, { group: g, detail, props: parts.props, trees, x: (i + 0.5) * TILE, z: (j + 0.5) * TILE });
  };
  const drop = (key: string) => {
    const t = live.get(key);
    if (!t) return;
    group.remove(t.group);
    t.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      (m as THREE.InstancedMesh).isInstancedMesh && (m as THREE.InstancedMesh).dispose();
    });
    live.delete(key);
  };
  const gap = (cx: number, cz: number, x: number, z: number) => Math.hypot(Math.max(0, Math.abs(cx - x) - TILE / 2), Math.max(0, Math.abs(cz - z) - TILE / 2));
  const keys = [...data.tiles.keys()].map((k) => {
    const [i, j] = k.split(',').map(Number);
    return { k, x: (i + 0.5) * TILE, z: (j + 0.5) * TILE };
  });
  const goods = createGoods(goodsFile.scene, night.uniforms, function* () {
    for (const t of live.values()) if (t.props.length) yield t.props;
  });
  group.add(goods.mesh);
  let tilesSeen = 0;
  const placeGoods = (x: number, z: number) => {
    const n = built;
    goods.update(x, z, quality, n !== tilesSeen);
    tilesSeen = n;
  };
  const stream = (x: number, z: number, budget: number, reach: number) => {
    const { far, detail } = RANGE[quality];
    const want = keys.map((t) => ({ ...t, d: gap(t.x, t.z, x, z) })).filter((t) => t.d < reach && !live.has(t.k));
    want.sort((a, b) => a.d - b.d);
    for (const t of want.slice(0, budget)) build(t.k, data.tiles.get(t.k)!);
    for (const [k, t] of live) {
      const d = gap(t.x, t.z, x, z);
      if (d > far + 160) drop(k);
      else {
        t.group.visible = d < far;
        for (const o of t.detail) o.visible = d < detail;
      }
    }
  };

  const lane = roads.point(roads.nearest(...toGame(47, -46), TURN, 0), 0, null);
  // Parked at the kerb, not in the way.
  const start = { x: lane.x - Math.cos(lane.yaw) * 1.5, z: lane.z + Math.sin(lane.yaw) * 1.5, yaw: lane.yaw };
  const wallsAt = { x: Infinity, z: Infinity };
  let wait = 0;

  // Which surface is under the feet: a coarse look at the roads is enough for footsteps.
  const surfaceAt = (x: number, z: number): 'concrete' | 'grass' => {
    const spot = roads.nearest(x, z);
    const p = roads.point(spot, 0, null);
    return Math.hypot(p.x - x, p.z - z) < data.edges[spot.edge].width * 0.5 + 3.5 ? 'concrete' : 'grass';
  };

  const edge = ([[ax0 + 7, midMapZ, 5, spanZ], [ax1 - 7, midMapZ, 5, spanZ], [midMapX, az0 + 7, spanX, 5], [midMapX, az1 - 7, spanX, 5]] as const).map(([x, z, hx, hz]): CollisionBox => {
    const [gx, gz] = toGame(x, z);
    return [gx - hx, gz - hz, gx + hx, gz + hz, 0, 6, -TURN];
  });

  const names = ([
    [data.place.hand.bazaar[0], data.place.hand.bazaar[1], 70, 'Bozor'],
    [1710, 190, 120, 'Markaziy shifoxona'],
    [660, -245, 62, 'Hokimlik maydoni'],
    [data.place.hand.stadium[0], data.place.hand.stadium[1], 105, 'Stadion'],
    [data.place.hand.stadium2[0], data.place.hand.stadium2[1], 68, 'Sport majmuasi'],
    [data.place.hand.teahouse[0], data.place.hand.teahouse[1], 16, 'Choyxona'],
    [data.place.mosque[0][0], data.place.mosque[0][1], 60, "Jome masjidi"],
    [data.place.mosque[1][0], data.place.mosque[1][1], 45, 'Mulla Nur masjidi'],
    [51, 13, 60, 'Markaziy chorraha'],
    [110, 410, 50, '1-maktab'],
    [490, -575, 60, '2-maktab'],
    [126, 45, 34, 'Farovon savdo majmuasi'],
    [1160, 60, 170, "Istirohat bog'i"],
    ...data.place.school.map(([x0, z0, x1, z1], i): [number, number, number, string] => [(x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2, i === 0 ? 'Ixtisoslashtirilgan maktab' : '13-maktab']),
  ] as Array<[number, number, number, string]>).map(([x, z, r, name]) => ({ at: toGame(x, z), r, name }));

  return {
    group,
    roads,
    start,
    data,
    ads: spots,
    edge,
    inside: (x, z) => {
      const [mx, mz] = toMap(x, z);
      const [ix, iz] = [Math.min(ax1 - 12, Math.max(ax0 + 12, mx)), Math.min(az1 - 12, Math.max(az0 + 12, mz))];
      return ix === mx && iz === mz ? [x, z] : toGame(ix, iz);
    },
    setNightLevel: (level) => {
      uniforms.uNight.value = level;
      night.halos.visible = level > 0.02;
      if (level === shownNight) return;
      shownNight = level;
      ads.setNight(level);
      show.setNight(level);
    },
    setQuality: (q) => {
      if (q === quality) return;
      quality = q;
      grass.setQuality(q);
      treesAt.x = Infinity;
      built++;
      group.traverse((o) => {
        if (o.userData.cast) o.castShadow = shadows();
      });
    },
    fill: (x, z, reach) => {
      stream(x, z, 999, reach);
      placeTrees(x, z);
      placeGoods(x, z);
      night.update(x, z);
    },
    update: (dt, x, z) => {
      roads.tick(dt);
      showLights();
      show.tick(dt);
      grass.update(dt, x, z);
      placeTrees(x, z);
      placeGoods(x, z);
      night.update(x, z);
      if ((wait -= dt) <= 0) {
        wait = 0.12;
        stream(x, z, 1, RANGE[quality].far);
      }
      if (Math.hypot(x - wallsAt.x, z - wallsAt.z) < 14) return null;
      wallsAt.x = x;
      wallsAt.z = z;
      return near(x, z);
    },
    placeName: (x, z) => {
      const place = names.find(({ at, r }) => Math.hypot(x - at[0], z - at[1]) < r)?.name;
      if (place) return place;
      const spot = roads.nearest(x, z);
      const { cls } = data.edges[spot.edge];
      const p = roads.point(spot, 0, null);
      if (cls < 2 && Math.hypot(p.x - x, p.z - z) < 16) return cls === 0 ? "Mustaqillik shoh ko'chasi" : Math.abs(toMap(x, z)[0]) < 170 ? "Amir Temur ko'chasi" : "Mug'lon shaharchasi";
      return "Mug'lon shaharchasi";
    },
    surfaceAt,
    sleep: () => {
      wallsAt.x = Infinity;
    },
    dispose: () => {
      [...live.keys()].forEach(drop);
      models.flat().forEach((m) => m.dispose());
      [lamps, posts, heads].forEach((m) => m.dispose());
      goods.dispose();
      night.dispose();
      ads.dispose();
      grass.dispose();
      show.dispose();
      owned.forEach((o) => o.dispose());
      group.removeFromParent();
    },
  };
}
