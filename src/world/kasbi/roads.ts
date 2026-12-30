import type { RoadEdge, TownData } from './kasbiData';

export interface RoadSpot {
  edge: number;
  /** +1 along the points of the edge, -1 against them. */
  dir: 1 | -1;
  /** Metres driven on this edge. */
  s: number;
  lane: number;
}
export interface LanePoint {
  x: number;
  z: number;
  yaw: number;
}

/** The road net of the town: lanes keep right, cars pick a way at every junction. */
export class RoadNet {
  private readonly out = new Map<number, Array<{ edge: number; dir: 1 | -1 }>>();
  private readonly length: number[];
  private time = 0;

  constructor(private readonly data: TownData) {
    this.length = data.edges.map((e) => e.points.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - e.points[i - 1][0], p[1] - e.points[i - 1][1]) : 0), 0));
    const leave = (node: number, edge: number, dir: 1 | -1) => this.out.set(node, [...(this.out.get(node) ?? []), { edge, dir }]);
    data.edges.forEach((e, i) => {
      if (e.cls > 4) return; // field tracks are for the player
      leave(e.a, i, 1);
      if (!e.oneway) leave(e.b, i, -1);
    });
  }

  tick(dt: number): void {
    this.time += dt;
  }

  /** Lamp of a signal group: two phases per junction, 14 s green, 3 s yellow. */
  light(group: number): 'green' | 'yellow' | 'red' {
    const t = (this.time + (group >> 1) * 7) % 36;
    const mine = group & 1 ? (t + 18) % 36 : t;
    return mine < 14 ? 'green' : mine < 17 ? 'yellow' : 'red';
  }

  private laneOffset(e: RoadEdge, lane: number): number {
    if (e.cls === 0) return lane ? 5.2 : 1.8;
    if (e.oneway) return e.width > 6 ? (lane ? 1 : -1) * e.width * 0.22 : 0;
    return e.width / 4;
  }

  /** Point of the lane `ahead` metres further than the spot, turning into `next` at the end of the edge. */
  point(spot: RoadSpot, ahead: number, next: RoadSpot | null): LanePoint {
    let { edge, dir } = spot;
    let s = spot.s + ahead;
    let lane = spot.lane;
    if (s > this.length[edge] && next) {
      s -= this.length[edge];
      ({ edge, dir, lane } = next);
    }
    const e = this.data.edges[edge];
    const L = this.length[edge];
    let at = dir === 1 ? s : L - s;
    at = Math.min(L, Math.max(0, at));
    const p = e.points;
    let i = 0;
    let l = 0;
    for (; i < p.length - 1; i++) {
      l = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]);
      if (at <= l || i === p.length - 2) break;
      at -= l;
    }
    const ux = ((p[i + 1][0] - p[i][0]) / l) * dir;
    const uz = ((p[i + 1][1] - p[i][1]) / l) * dir;
    const o = this.laneOffset(e, lane);
    return { x: p[i][0] + ((p[i + 1][0] - p[i][0]) / l) * at - uz * o, z: p[i][1] + ((p[i + 1][1] - p[i][1]) / l) * at + ux * o, yaw: Math.atan2(ux, uz) };
  }

  edgeLength(i: number): number {
    return this.length[i];
  }

  hasTwoLanes(i: number): boolean {
    const e = this.data.edges[i];
    return e.cls === 0 || (e.oneway && e.width > 6);
  }

  speed(i: number): number {
    return this.data.edges[i].speed;
  }

  /** Where to go after this edge. Prefers straight on and bigger roads, turns back only in a dead end. */
  choose(spot: RoadSpot): RoadSpot {
    const e = this.data.edges[spot.edge];
    const node = spot.dir === 1 ? e.b : e.a;
    const here = this.point(spot, this.length[spot.edge] - spot.s, null);
    const ways = (this.out.get(node) ?? []).filter((w) => w.edge !== spot.edge);
    if (!ways.length) return { edge: spot.edge, dir: (spot.dir * -1) as 1 | -1, s: 0, lane: spot.lane };
    let total = 0;
    const weights = ways.map((w) => {
      const p = this.point({ ...w, s: 0, lane: spot.lane }, 1, null);
      const straight = Math.cos(p.yaw - here.yaw);
      const weight = (straight > 0.75 ? 3 : straight < -0.7 ? 0.05 : 1) * [3, 3, 2.4, 1, 0.25][this.data.edges[w.edge].cls];
      total += weight;
      return weight;
    });
    let r = Math.random() * total;
    let k = 0;
    while (k < ways.length - 1 && (r -= weights[k]) > 0) k++;
    return { ...ways[k], s: 0, lane: spot.lane };
  }

  /** Metres to a red or yellow stop line ahead, or null. */
  stopAhead(spot: RoadSpot): number | null {
    const e = this.data.edges[spot.edge];
    if (e.cls > 2) return null;
    const node = this.data.nodes[spot.dir === 1 ? e.b : e.a];
    if (node.signal < 0) return null;
    const from = this.data.nodes[spot.dir === 1 ? e.a : e.b];
    if (from.signal === node.signal) return null; // already inside the junction
    const left = this.length[spot.edge] - spot.s - 16;
    if (left < -1.5 || left > 60) return null;
    const p = this.point(spot, this.length[spot.edge] - spot.s, null);
    const group = node.signal * 2 + (Math.abs(Math.cos(p.yaw)) > 0.7 ? 0 : 1);
    return this.light(group) === 'green' ? null : left;
  }

  /** A side street meets a bigger road at its end: slow down there. */
  givesWay(spot: RoadSpot): boolean {
    const e = this.data.edges[spot.edge];
    if (e.cls < 3) return false;
    return (this.out.get(spot.dir === 1 ? e.b : e.a) ?? []).some((w) => this.data.edges[w.edge].cls < 3);
  }

  /** Lane place next to a point, optionally heading a given way. */
  nearest(x: number, z: number, yaw?: number, maxCls = 4): RoadSpot {
    let best: { spot: RoadSpot; d: number } | null = null;
    this.data.edges.forEach((e, edge) => {
      if (e.cls > maxCls) return;
      let run = 0;
      for (let i = 0; i + 1 < e.points.length; i++) {
        const [ax, az] = e.points[i];
        const [bx, bz] = e.points[i + 1];
        const l = Math.hypot(bx - ax, bz - az) || 1;
        const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (l * l)));
        const d = Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z);
        if (!best || d < best.d) {
          const along = Math.atan2(bx - ax, bz - az);
          const dir = e.oneway || yaw === undefined || Math.cos(along - yaw) >= 0 ? 1 : -1;
          best = { d, spot: { edge, dir, s: dir === 1 ? run + l * t : this.length[edge] - run - l * t, lane: 1 } };
        }
        run += l;
      }
    });
    return best!.spot;
  }

  /** A random spot between two distances from a point, on the bigger streets. */
  around(x: number, z: number, min: number, max: number): RoadSpot | null {
    for (let k = 0; k < 40; k++) {
      const t = Math.random() * Math.PI * 2;
      const r = min + Math.random() * (max - min);
      const spot = this.nearest(x + Math.sin(t) * r, z + Math.cos(t) * r, Math.random() * Math.PI * 2, 3);
      spot.lane = Math.random() < 0.6 ? 1 : 0;
      const p = this.point(spot, 0, null);
      const d = Math.hypot(p.x - x, p.z - z);
      if (d > min * 0.9 && d < max * 1.1) return spot;
    }
    return null;
  }
}
