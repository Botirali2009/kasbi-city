import * as THREE from 'three';
import type { QualityPreset } from '../../types/scene';
import type { CollisionBox } from '../../engine/geometryBuilder';
import { GROUND, type TownData } from './kasbiData';
import { lampLit, type NightLight } from './nightLight';

/** How far tufts stand around the player and how close to each other, metres. */
const LOOK: Record<QualityPreset, { far: number; step: number }> = {
  low: { far: 16, step: 0.95 },
  medium: { far: 26, step: 0.72 },
  high: { far: 38, step: 0.62 },
};
const CELL = 12;
const Y = 0.05;
/** Values per tuft: x, z, size, turn, picture. */
const N = 5;

type Ring = ReadonlyArray<readonly [number, number]>;

const inside = (r: Ring, x: number, z: number) => {
  let hit = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, az] = r[i];
    const [bx, bz] = r[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit;
  }
  return hit;
};

const random = (a: number, b: number, c: number) => {
  const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return n - Math.floor(n);
};

export interface Grass {
  mesh: THREE.InstancedMesh;
  update: (dt: number, x: number, z: number) => void;
  setQuality: (q: QualityPreset) => void;
  dispose: () => void;
}

/** Tufts of grass around the player on earth, gardens and lawns: one draw call, places worked out square by square. */
export function createGrass(map: THREE.Texture, data: TownData, near: (x: number, z: number) => CollisionBox[], uniforms: NightLight['uniforms'], quality: QualityPreset): Grass {
  // The pieces of ground that carry grass, by the squares they touch.
  const pieces = new Map<string, Array<{ kind: number; rings: readonly Ring[] }>>();
  const BIG = 48;
  for (const t of data.tiles.values())
    for (const g of t.ground) {
      if (g.kind !== GROUND.soil && g.kind !== GROUND.orchard && g.kind !== GROUND.lawn) continue;
      let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const [x, z] of g.rings[0]) [x0, z0, x1, z1] = [Math.min(x0, x), Math.min(z0, z), Math.max(x1, x), Math.max(z1, z)];
      for (let i = Math.floor(x0 / BIG); i <= Math.floor(x1 / BIG); i++)
        for (let j = Math.floor(z0 / BIG); j <= Math.floor(z1 / BIG); j++) {
          const k = `${i},${j}`;
          const list = pieces.get(k);
          if (list) list.push(g);
          else pieces.set(k, [g]);
        }
    }

  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (const a of [0, Math.PI / 2]) {
    const n = pos.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      pos.push((u - 0.5) * 1.1 * Math.cos(a), v * 0.55, (u - 0.5) * 1.1 * Math.sin(a));
      uv.push(u, v);
    }
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const cap = Math.ceil((Math.PI * (LOOK.high.far + CELL) ** 2) / LOOK.high.step ** 2);
  const kinds = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
  kinds.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('kind', kinds);

  const wind = { value: 0 };
  const reach = { value: LOOK[quality].far };
  const mat = new THREE.MeshLambertMaterial({ map, alphaTest: 0.4, side: THREE.DoubleSide, color: new THREE.Color(1.45, 1.85, 1.05) });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uWind = wind;
    s.uniforms.uReach = reach;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float kind;\nuniform float uWind;\nuniform float uReach;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2((uv.x * 0.98 + 0.01 + kind) * 0.25, uv.y * 0.985);')
      // Sinks into the ground towards the edge of the circle, tops lean in the wind.
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec2 foot = instanceMatrix[3].xz;
        transformed *= 1.0 - smoothstep(uReach * 0.6, uReach, distance(foot, cameraPosition.xz));
        transformed.x += position.y * position.y * 0.35 * sin(uWind * 1.7 + foot.x * 0.35 + foot.y * 0.22);`,
      );
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  lampLit(mat, uniforms, 'kasbi-grass');
  const mesh = new THREE.InstancedMesh(geo, mat, cap);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.name = 'kasbi_grass';

  let step = LOOK[quality].step;
  const cells = new Map<string, Float32Array>();
  const grow = (i: number, j: number): Float32Array => {
    const out: number[] = [];
    const [cx, cz] = [(i + 0.5) * CELL, (j + 0.5) * CELL];
    const walls = near(cx, cz).filter((c) => Math.hypot((c[0] + c[2]) / 2 - cx, (c[1] + c[3]) / 2 - cz) < Math.hypot(c[2] - c[0], c[3] - c[1]) / 2 + CELL);
    const blocked = (x: number, z: number) =>
      walls.some((c) => {
        const a = c[6] ?? 0;
        const [dx, dz] = [x - (c[0] + c[2]) / 2, z - (c[1] + c[3]) / 2];
        return Math.abs(dx * Math.cos(a) + dz * Math.sin(a)) < (c[2] - c[0]) / 2 + 0.25 && Math.abs(-dx * Math.sin(a) + dz * Math.cos(a)) < (c[3] - c[1]) / 2 + 0.25;
      });
    const n = Math.floor(CELL / step);
    for (let a = 0; a < n; a++)
      for (let b = 0; b < n; b++) {
        const x = (i + (a + random(i + a, j + b, 1)) / n) * CELL;
        const z = (j + (b + random(i + a, j + b, 2)) / n) * CELL;
        // Thick meadows and nearly bare places take turns.
        const thick = 0.72 + 0.3 * Math.sin(x * 0.11 + 1.7 * Math.sin(z * 0.07)) + 0.2 * Math.sin(z * 0.17 + x * 0.05);
        if (random(x, z, 3) > thick) continue;
        const g = pieces.get(`${Math.floor(x / BIG)},${Math.floor(z / BIG)}`)?.find((q) => inside(q.rings[0], x, z) && !q.rings.some((r, k) => k > 0 && inside(r, x, z)));
        if (!g || blocked(x, z)) continue;
        const q = random(x, z, 4);
        const lawn = g.kind === GROUND.lawn;
        out.push(x, z, (lawn ? 0.3 : 0.45) + random(x, z, 5) * (lawn ? 0.2 : 0.5), random(x, z, 6) * Math.PI, lawn ? (q < 0.85 ? 0 : 2) : q < 0.6 ? 0 : q < 0.65 ? 1 : q < 0.95 ? 2 : 3);
      }
    return new Float32Array(out);
  };

  const at = { x: Infinity, z: Infinity };
  let waiting = false;
  const place = (x: number, z: number) => {
    const far = reach.value;
    const m = mesh.instanceMatrix.array as Float32Array;
    const c = Math.ceil(far / CELL);
    const [ci, cj] = [Math.floor(x / CELL), Math.floor(z / CELL)];
    let count = 0;
    let fresh = 0;
    waiting = false;
    for (let i = ci - c; i <= ci + c; i++)
      for (let j = cj - c; j <= cj + c; j++) {
        if (Math.hypot((i + 0.5) * CELL - x, (j + 0.5) * CELL - z) > far + CELL * 0.71) continue;
        const k = `${i},${j}`;
        let list = cells.get(k);
        if (!list) {
          if (fresh >= 4) {
            waiting = true;
            continue;
          }
          fresh++;
          cells.set(k, (list = grow(i, j)));
        }
        for (let p = 0; p < list.length && count < cap; p += N) {
          if (Math.hypot(list[p] - x, list[p + 1] - z) > far + 4) continue;
          const s = list[p + 2];
          const cos = Math.cos(list[p + 3]) * s;
          const sin = Math.sin(list[p + 3]) * s;
          m.set([cos, 0, -sin, 0, 0, s, 0, 0, sin, 0, cos, 0, list[p], Y, list[p + 1], 1], count * 16);
          kinds.array[count++] = list[p + 4];
        }
      }
    if (cells.size > 600) cells.clear();
    mesh.count = count;
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0, count * 16);
    mesh.instanceMatrix.needsUpdate = true;
    kinds.clearUpdateRanges();
    kinds.addUpdateRange(0, count);
    kinds.needsUpdate = true;
    at.x = x;
    at.z = z;
  };
  return {
    mesh,
    update: (dt, x, z) => {
      wind.value = (wind.value + dt) % 1000;
      if (waiting || Math.hypot(x - at.x, z - at.z) > 3) place(x, z);
    },
    setQuality: (q) => {
      reach.value = LOOK[q].far;
      step = LOOK[q].step;
      cells.clear();
      at.x = Infinity;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
      mesh.dispose();
      map.dispose();
    },
  };
}
