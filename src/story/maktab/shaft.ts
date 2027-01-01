import { addFramedWallBoard } from '../../engine/corridorDetails';
import { L1 } from '../../engine/constants';
import type { GeometryBuilder } from '../../engine/geometryBuilder';
import { buildStair } from '../../engine/interiorBuilder';

/*
 * The loop of chapter 1: the west and the east side stairs of the school are the same stairwell, and every
 * storey of it looks the same. On a half-landing, while the player faces the blank north wall, the game moves
 * them to another landing. Everything here makes those landings identical to the last tile.
 */
export const WEST = { x0: -32.7, x1: -27.1, xm: -29.9 };
export const EAST = { x0: 27.1, x1: 32.7, xm: 29.9 };
export const SHAFT_DX = EAST.xm - WEST.xm;
export const STOREY = 3.5;

type Quad = GeometryBuilder['quad'];

/** Textures are laid out in world metres; inside the side stairwells measure them from the same corner on every storey. */
export function alignStairTextures(gb: GeometryBuilder): void {
  const quad: Quad = gb.quad.bind(gb);
  // the west stair window stands 20 cm off its east twin
  const wall = gb.wall.bind(gb);
  gb.wall = (o) => {
    if (o.ax === 'x' && o.c === -7.35 && o.a0 === -33 && o.ops)
      return wall({ ...o, ops: o.ops.map((w) => ({ ...w, a: w.a + 0.2, b: w.b + 0.2 })) });
    return wall(o);
  };
  const inShaft = (x: number, z: number) => Math.abs(x) > 26.95 && Math.abs(x) < 32.95 && z > -7.6 && z < -1.45;
  gb.quad = (m, a, b, c, d, nx, ny, nz, ua, ub, uc, ud) => {
    const pts = [a, b, c, d];
    // pictures (0..1 coordinates) keep theirs
    const pic = Math.max(...ua, ...ub, ...uc, ...ud) <= 1 && Math.min(...ua, ...ub, ...uc, ...ud) >= 0;
    if (!pic && pts.every((p) => inShaft(p[0], p[2]))) {
      const east = a[0] > 0;
      const dx = east ? SHAFT_DX : 0;
      const dy = Math.floor((Math.min(...pts.map((p) => p[1])) - L1 + 0.45) / STOREY) * STOREY;
      const du = Math.abs(ny) > 0.5 ? -dx : nz > 0.5 ? -dx : nz < -0.5 ? dx : 0;
      const dv = Math.abs(ny) > 0.5 ? 0 : -dy;
      const move = (uv: number[]) => [uv[0] + du, uv[1] + dv];
      quad(m, a, b, c, d, nx, ny, nz, move(ua), move(ub), move(uc), move(ud));
      return;
    }
    quad(m, a, b, c, d, nx, ny, nz, ua, ub, uc, ud);
  };
}

/** One more storey above the top flights, the same safety plan on both landings, and night-black stair windows. */
export function equalizeStairs(gb: GeometryBuilder): void {
  for (const s of [WEST, EAST]) {
    buildStair(gb, s.x0, s.x1, false, 3);
    addFramedWallBoard(gb, 'evacPlan', s.xm - 0.55, s.xm + 0.55, -7.18, L1 + STOREY + 2.75, L1 + STOREY + 3.55, 1);
    const inner = s === WEST ? s.x1 : s.x0;
    for (let f = 0; f < 3; f++) {
      const y = L1 + STOREY * f;
      // the inner wall shows the edge of the slab between storeys, the outer one doesn't
      if (f < 2) gb.box(inner - 0.003, y + 3.25, -7.2, inner + 0.003, y + 3.5, -3.05, 'corWall');
      gb.box(s.xm - 1.25, y + 2.2, -7.47, s.xm + 1.25, y + 3.15, -7.44, 'screen');
    }
  }
}

/**
 * Parts of the main building, by what can be seen from where: MR rooms behind doors, MA the open lobby and the
 * central stairs, MW / ME the ends with the side stairs, MC the corridor between them.
 */
export function mainPart(cx: number, cz: number): 'MR' | 'MA' | 'MW' | 'ME' | 'MC' {
  const ax = Math.abs(cx);
  if (ax > 32.75) return cx < 0 ? 'MW' : 'ME';
  if (cz > 1.72 && cz < 7.25 && ax > 6.05) return 'MR';
  if (cz < -1.72 && cz > -7.25 && ax < 27 && !(cx > 1.55 && cx < 6.45)) return 'MR';
  if (ax < 7) return 'MA';
  if (ax > 26) return cx < 0 ? 'MW' : 'ME';
  return 'MC';
}

/** The 2nd floor of the left block: LH the bridge and the way along the rooms, LL the library, LZ the hall, LX rooms that stay shut. */
export function leftPart(x0: number, x1: number, z0: number, z1: number): 'LH' | 'LL' | 'LZ' | 'LX' {
  // the rear stairs
  if (z1 < -30.6 && x0 > -46.8) return 'LH';
  if (z1 - z0 > 20 || x1 - x0 > 20) return 'LH';
  if ((x0 + x1) / 2 < -49.01) return z0 < -11.95 && z1 > -21.55 ? 'LL' : z0 >= -11.96 ? 'LZ' : 'LX';
  if ((x0 + x1) / 2 > -40.5) return 'LH';
  return (z0 + z1) / 2 > -1.81 && (z0 + z1) / 2 < 1.81 ? 'LH' : (x0 + x1) / 2 < -46.55 ? 'LH' : 'LX';
}

/** The ground floor of the right block: RW the way to the sports hall, RC the chess room, RR rooms that stay shut, RH the hall. */
export function rightPart(cx: number, cz: number): 'RW' | 'RC' | 'RR' | 'RH' {
  if (cx > 51.95 || cz < -9.95) return 'RH';
  if (Math.abs(cz) < 1.72 || cx < 40.35) return 'RW';
  return cz > 0 && cx > 46.05 ? 'RC' : 'RR';
}

/** The building in more pieces than the open game needs, so that from the corridor only the corridor is drawn. */
export function splitMainBuilding(gb: GeometryBuilder): void {
  const g = gb as unknown as { chunkKeyForQuad: (m: string, a: number[], b: number[], c: number[], d: number[]) => string };
  const key = g.chunkKeyForQuad.bind(gb);
  g.chunkKeyForQuad = (m, a, b, c, d) => {
    const k = key(m, a, b, c, d);
    if (k.endsWith('|L|2')) {
      const x = [a[0], b[0], c[0], d[0]];
      const z = [a[2], b[2], c[2], d[2]];
      return k.replace('|L|', `|${leftPart(Math.min(...x), Math.max(...x), Math.min(...z), Math.max(...z))}|`);
    }
    if (k.endsWith('|R|1')) return k.replace('|R|', `|${rightPart((a[0] + b[0] + c[0] + d[0]) / 4, (a[2] + b[2] + c[2] + d[2]) / 4)}|`);
    if (!k.includes('|M|')) return k;
    return k.replace('|M|', `|${mainPart((a[0] + b[0] + c[0] + d[0]) / 4, (a[2] + b[2] + c[2] + d[2]) / 4)}|`);
  };
}
