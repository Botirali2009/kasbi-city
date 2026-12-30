import { gunzipSync } from 'three/addons/libs/fflate.module.js';
import { asset } from './kasbiFiles';
import { TURN, toGame } from './place';

/**
 * The real town of Mug'lon packed by docs/tools/kasbi-map.py from open map data. Metres, x east, z south.
 * The layout of every layer is described at the top of that script.
 */
export const TILE = 200;

export const GROUND = { paved: 0, dirt: 1, walk: 2, field: 3, orchard: 4, pitch: 5, soil: 6, water: 7, apron: 8, lawn: 9 } as const;
export const BUILDING = { house: 0, shed: 1, shop: 2, public: 3, hall: 4, mosque: 5 } as const;
export const WALL = { wall: 0, gate: 1, fence: 2, canal: 3 } as const;

export interface GroundPiece {
  kind: number;
  rings: Array<Array<[number, number]>>;
  /** Sides that are only cuts between two squares of the map, not edges of the thing itself. */
  cuts: boolean[][];
}
export interface Building {
  x: number;
  z: number;
  /** Half sizes along its own axes. */
  w: number;
  d: number;
  /** World = (u cos - v sin, u sin + v cos). */
  angle: number;
  h: number;
  kind: number;
  /** Side facing the street: 0 +u, 1 -u, 2 +v, 3 -v. */
  front: number;
  redRoof: boolean;
  seed: number;
  /** Drawn by its own code; its walls still count. */
  handmade?: boolean;
}
export interface Wall {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  h: number;
  kind: number;
  style: number;
}
export interface RoadSign {
  x: number;
  z: number;
  yaw: number;
  /** 0 signal, 1 give way, 2 main road, 3 crossing, 4 children, 5 limit 40, 6 stop. */
  kind: number;
  group: number;
}
export interface RoadEdge {
  a: number;
  b: number;
  /** 0 primary, 1 secondary, 2 tertiary, 3 residential, 4 lane, 5 track. */
  cls: number;
  width: number;
  /** m/s */
  speed: number;
  oneway: boolean;
  points: Array<[number, number]>;
}
export interface TownTile {
  ground: GroundPiece[];
  buildings: Building[];
  walls: Wall[];
  trees: Array<{ x: number; z: number; kind: number; size: number }>;
  lamps: Array<{ x: number; z: number; yaw: number }>;
  poles: Array<Array<[number, number]>>;
  signs: RoadSign[];
  marks: Array<{ kind: number; points: Array<[number, number]> }>;
}
export interface TownData {
  tiles: Map<string, TownTile>;
  nodes: Array<{ x: number; z: number; signal: number }>;
  edges: RoadEdge[];
  signals: RoadSign[];
  /** Still in the frame of the map. */
  place: {
    mosque: Array<[number, number, number]>;
    school: Array<[number, number, number, number]>;
    area: [number, number, number, number];
    hand: Record<string, [number, number, number, number, number]>;
  };
}

export const tileKey = (x: number, z: number) => `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`;

export async function loadTown(): Promise<TownData> {
  const res = await fetch(asset('kasbi.bin'));
  if (!res.ok) throw new Error(`kasbi.bin ${res.status}`);
  let bytes: Uint8Array = new Uint8Array(await res.arrayBuffer());
  // Some servers unpack gzip by themselves.
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = gunzipSync(bytes);
  const raw = bytes.slice().buffer;
  const headLength = new DataView(raw).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, headLength))) as {
    layers: Record<string, [number, number]>;
    place: TownData['place'];
  };
  const v = new Int16Array(raw, 4 + headLength);

  const tiles = new Map<string, TownTile>();
  const tile = (x: number, z: number) => {
    const k = tileKey(x, z);
    let t = tiles.get(k);
    if (!t) tiles.set(k, (t = { ground: [], buildings: [], walls: [], trees: [], lamps: [], poles: [], signs: [], marks: [] }));
    return t;
  };
  let i = 0;
  const points = (n: number) => {
    const out: Array<[number, number]> = [];
    for (let k = 0; k < n; k++, i += 2) out.push(toGame(v[i] / 10, v[i + 1] / 10));
    return out;
  };
  const each = (name: string, read: () => void) => {
    const [at, count] = head.layers[name];
    i = at;
    for (let k = 0; k < count; k++) read();
  };

  each('ground', () => {
    const kind = v[i++];
    const lengths = Array.from(v.subarray(i + 1, i + 1 + v[i]));
    i += 1 + lengths.length;
    let from = i;
    const cuts = lengths.map((n) => {
      const at = (k: number) => from + (k % n) * 2;
      const ring = Array.from({ length: n }, (_, k) => [0, 1].some((o) => v[at(k) + o] === v[at(k + 1) + o] && v[at(k) + o] % (TILE * 10) === 0));
      from += n * 2;
      return ring;
    });
    const rings = lengths.map(points);
    let x = Infinity;
    let z = Infinity;
    let x1 = -Infinity;
    let z1 = -Infinity;
    for (const [px, pz] of rings[0]) {
      x = Math.min(x, px);
      z = Math.min(z, pz);
      x1 = Math.max(x1, px);
      z1 = Math.max(z1, pz);
    }
    tile((x + x1) / 2, (z + z1) / 2).ground.push({ kind, rings, cuts });
  });
  each('box', () => {
    const [x, z] = toGame(v[i] / 10, v[i + 1] / 10);
    const b: Building = { x, z, w: v[i + 2] / 100, d: v[i + 3] / 100, angle: v[i + 4] / 10000 - TURN, h: v[i + 5] / 10, kind: v[i + 6] >> 3, front: v[i + 6] & 3, redRoof: (v[i + 6] & 4) !== 0, seed: v[i + 7] };
    i += 8;
    tile(b.x, b.z).buildings.push(b);
  });
  each('wall', () => {
    const [x0, z0] = toGame(v[i] / 10, v[i + 1] / 10);
    const [x1, z1] = toGame(v[i + 2] / 10, v[i + 3] / 10);
    const w: Wall = { x0, z0, x1, z1, h: v[i + 4] / 10, kind: v[i + 5] >> 8, style: v[i + 5] & 255 };
    i += 6;
    tile((w.x0 + w.x1) / 2, (w.z0 + w.z1) / 2).walls.push(w);
  });
  each('tree', () => {
    const [x, z] = toGame(v[i] / 10, v[i + 1] / 10);
    const t = { x, z, kind: v[i + 2] >> 8, size: (v[i + 2] & 255) / 100 };
    i += 3;
    tile(t.x, t.z).trees.push(t);
  });
  each('lamp', () => {
    const [x, z] = toGame(v[i] / 10, v[i + 1] / 10);
    const l = { x, z, yaw: v[i + 2] / 10000 + TURN };
    i += 3;
    tile(l.x, l.z).lamps.push(l);
  });
  each('pole', () => {
    const chain = points(v[i++]);
    // A line of poles belongs to the tiles it passes: each span goes to the tile of its first pole.
    for (let k = 0; k + 1 < chain.length; k++) tile(chain[k][0], chain[k][1]).poles.push(k + 2 === chain.length ? [chain[k], chain[k + 1], chain[k + 1]] : [chain[k], chain[k + 1]]);
  });
  const signals: RoadSign[] = [];
  each('sign', () => {
    const [x, z] = toGame(v[i] / 10, v[i + 1] / 10);
    const s: RoadSign = { x, z, yaw: v[i + 2] / 10000 + TURN, kind: v[i + 3], group: v[i + 4] };
    i += 5;
    if (s.kind === 0) signals.push(s);
    else tile(s.x, s.z).signs.push(s);
  });
  each('mark', () => {
    const kind = v[i];
    const n = v[i + 1];
    i += 2;
    const p = points(n);
    // Long lines are cut so that every part lives in its own tile.
    let run: Array<[number, number]> = [p[0]];
    for (let k = 1; k < p.length; k++) {
      const [ax, az] = p[k - 1];
      const [bx, bz] = p[k];
      const parts = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 90));
      for (let q = 1; q <= parts; q++) {
        run.push([ax + ((bx - ax) * q) / parts, az + ((bz - az) * q) / parts]);
        if (q < parts || k === p.length - 1 || run.length > 8) {
          const mid = run[run.length >> 1];
          tile(mid[0], mid[1]).marks.push({ kind, points: run });
          run = [run[run.length - 1]];
        }
      }
    }
  });
  const nodes: TownData['nodes'] = [];
  each('node', () => {
    const [x, z] = toGame(v[i] / 10, v[i + 1] / 10);
    nodes.push({ x, z, signal: v[i + 2] });
    i += 3;
  });
  const edges: RoadEdge[] = [];
  each('edge', () => {
    const e = { a: v[i], b: v[i + 1], cls: v[i + 2], width: v[i + 3] / 10, speed: v[i + 4] / 3.6, oneway: v[i + 5] === 1 };
    const n = v[i + 6];
    i += 7;
    edges.push({ ...e, points: points(n) });
  });
  return { tiles, nodes, edges, signals, place: head.place };
}
