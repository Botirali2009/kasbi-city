import { intoBox, outOfBox, type CollisionBox, type SurfaceEntry } from '../../engine/geometryBuilder';

export const RADIUS = 0.28;
export const EYE = 1.62;
const STEP = 0.5;

/** Extra blockers that come and go (barriers): x0, z0, x1, z1, y0, y1. */
export type Blocker = [number, number, number, number, number, number];

/** Walking in the school: walls, furniture, closed doors, stairs. */
export class Walker {
  blockers: Blocker[] = [];
  /** Boxes of furniture that is not in its place just now. */
  readonly off = new Set<CollisionBox>();
  private near: CollisionBox[] = [];
  private nearX = Infinity;
  private nearZ = Infinity;

  constructor(
    private col: CollisionBox[],
    private sur: SurfaceEntry[],
    private doors: (x: number, z: number, y: number) => [number, number],
  ) {}

  refreshSoon(): void {
    this.nearX = Infinity;
  }

  /** Only boxes within a few metres are tested; the short list is rebuilt as you walk. */
  private refresh(x: number, z: number) {
    if (Math.abs(x - this.nearX) < 2 && Math.abs(z - this.nearZ) < 2) return;
    this.nearX = x;
    this.nearZ = z;
    const R = 3.2;
    this.near = this.col.filter((c) => !this.off.has(c) && (c[6] || (c[0] < x + R && c[2] > x - R && c[1] < z + R && c[3] > z - R)));
  }

  move(nx: number, nz: number, y: number): [number, number] {
    let x = nx;
    let z = nz;
    this.refresh(x, z);
    const foot = y + 0.48;
    const head = y + EYE;
    for (let pass = 0; pass < 2; pass++) {
      for (const c of this.near) {
        if (head <= c[4] || foot >= c[5]) continue;
        if (c[6]) [x, z] = intoBox(c, x, z);
        [x, z] = push(c, x, z);
        if (c[6]) [x, z] = outOfBox(c, x, z);
      }
      for (const c of this.blockers) if (head > c[4] && foot < c[5]) [x, z] = push(c, x, z);
    }
    return this.doors(x, z, y);
  }

  ground(x: number, z: number, y: number): number {
    let best = -Infinity;
    for (const s of this.sur) {
      const x0 = Math.min(s[0], s[2]);
      const x1 = Math.max(s[0], s[2]);
      const z0 = Math.min(s[1], s[3]);
      const z1 = Math.max(s[1], s[3]);
      if (x < x0 || x > x1 || z < z0 || z > z1) continue;
      let h = s[4];
      if (s.length === 7) h += (s[5]! - s[4]) * ((x - s[0]) / (s[2] - s[0] || 1));
      else if (s.length === 6) h += (s[5]! - s[4]) * ((z - s[1]) / (s[3] - s[1] || 1));
      if (h <= y + STEP && h > best) best = h;
    }
    return best === -Infinity ? y : best;
  }
}

function push(c: CollisionBox | Blocker, x: number, z: number): [number, number] {
  const cx = Math.max(c[0], Math.min(x, c[2]));
  const cz = Math.max(c[1], Math.min(z, c[3]));
  const dx = x - cx;
  const dz = z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= RADIUS * RADIUS) return [x, z];
  if (d2 > 1e-6) {
    const d = Math.sqrt(d2);
    return [x + (dx / d) * (RADIUS - d), z + (dz / d) * (RADIUS - d)];
  }
  const l = x + RADIUS - c[0];
  const r = c[2] - x + RADIUS;
  const n = z + RADIUS - c[1];
  const s = c[3] - z + RADIUS;
  const m = Math.min(l, r, n, s);
  if (m === l) return [c[0] - RADIUS, z];
  if (m === r) return [c[2] + RADIUS, z];
  if (m === n) return [x, c[1] - RADIUS];
  return [x, c[3] + RADIUS];
}
