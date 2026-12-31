"""Packs the real Mug'lon (centre of Kasbi district) into public/world/kasbi.bin for src/world/kasbi.

Input: parquet extracts of the Overture Maps release (OpenStreetMap + Microsoft buildings, ODbL), made by kasbi-fetch.py.
  python3 docs/tools/kasbi-map.py <folder with *.parquet> public/world/kasbi.bin [preview.png [x0,z0,x1,z1]]
Streets, squares and houses missing in the open data are in kasbi-hand.py (read off satellite pictures).
Needs pyarrow, shapely, numpy, pillow (preview only).

World frame: metres, x east, z south, origin beside the main junction. File: gzip of a uint32 header length, a JSON header
{layer: [offset, count] in int16 units} and int16 data; lengths are decimetres.
"""
import gzip, json, math, random, struct, sys, collections
import numpy as np, pyarrow.parquet as pq, shapely
from shapely.geometry import Polygon, LineString, Point, MultiPolygon, box
from shapely.ops import unary_union, linemerge, substring
from shapely.strtree import STRtree
from shapely import affinity

sys.path.insert(0, __file__.rsplit('/', 1)[0])
from importlib import import_module
hand = import_module('kasbi-hand')

LON0, LAT0 = 65.4030, 38.9231
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 110990
X0, X1, Z0, Z1 = -1270, 2620, -1500, 1680
AREA = box(X0, Z0, X1, Z1)
src, out = sys.argv[1], sys.argv[2]
rnd = random.Random(7)

def world(g):
    return shapely.transform(g, lambda p: np.column_stack([(p[:, 0] - LON0) * KX, -(p[:, 1] - LAT0) * KZ]))

def rows(name):
    for r in pq.read_table(f'{src}/{name}.parquet').to_pylist():
        b = r['bbox']
        if (b['xmin'] - LON0) * KX > X1 + 60 or (b['xmax'] - LON0) * KX < X0 - 60: continue
        if -(b['ymin'] - LAT0) * KZ < Z0 - 60 or -(b['ymax'] - LAT0) * KZ > Z1 + 60: continue
        g = world(shapely.from_wkb(r['geometry']))
        yield r, g

def polys(g):
    if g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    return [p for q in getattr(g, 'geoms', []) for p in polys(q)]

def lines(g):
    if g.is_empty: return []
    if g.geom_type == 'LineString': return [g]
    if g.geom_type == 'MultiLineString': g = linemerge(g)
    if g.geom_type == 'LineString': return [g]
    return [l for q in getattr(g, 'geoms', []) for l in lines(q)] if g.geom_type != 'MultiLineString' else list(g.geoms)

# ---------------------------------------------------------------- roads
# class: code, width of the road surface, speed (km/h)
ROAD = {'primary': (0, 14.0, 60), 'secondary': (1, 8.0, 60), 'tertiary': (2, 8.0, 50), 'residential': (3, 5.4, 30),
        'unclassified': (3, 5.4, 40), 'living_street': (4, 4.6, 20), 'service': (4, 4.4, 20), 'track': (5, 3.4, 20)}
MAJOR = 2
edges = []  # (class code, width, speed, oneway, LineString)
for r, g in rows('segment'):
    if r['subtype'] != 'road' or r['class'] not in ROAD or g.geom_type != 'LineString': continue
    code, width, speed = ROAD[r['class']]
    link = r.get('subclass') == 'link'
    if link: width = 5.0
    one = any((a.get('when') or {}).get('heading') == 'backward' and a.get('access_type') == 'denied' for a in r['access_restrictions'] or [])
    if r['class'] == 'tertiary' and one: width = 5.5
    g = g.simplify(0.25)
    cuts = sorted({round(c['at'], 6) for c in r['connectors']} | {0.0, 1.0})
    for a, b in zip(cuts, cuts[1:]):
        s = substring(g, a, b, normalized=True)
        if s.geom_type == 'LineString' and s.length > 0.5: edges.append([code, width, speed, one, s])

# Keep what lies inside, cut at the border.
inside = []
for e in edges:
    for l in lines(e[4].intersection(AREA)):
        if l.length > 1: inside.append(e[:4] + [l])
edges = inside

# Lanes drawn by hand: their ends snap to the nearest street, and every crossing becomes a junction.
code, width, speed = ROAD['residential']
osm = [e[4] for e in edges]
drawn = [LineString(l) for l in hand.LANES]
def snap(l, i):
    c = list(l.coords)
    for k in (0, -1):
        p = Point(c[k]); others = osm + drawn[:i] + drawn[i + 1:]
        t = min(others, key=lambda o: o.distance(p)); d = t.distance(p)
        if d > 26: continue
        q = t.interpolate(t.project(p)); q = (q.x, q.y)
        for end in (t.coords[0], t.coords[-1]):
            if math.dist(end, q) < 5: q = end
        if d < 7: c[k] = q
        elif k == 0: c.insert(0, q)
        else: c.append(q)
    return LineString([p for j, p in enumerate(c) if j == 0 or math.dist(p, c[j - 1]) > .3])
for i in range(len(drawn)): drawn[i] = snap(drawn[i], i)
edges += [[code, width, speed, False, l] for l in drawn]
cuts = collections.defaultdict(list)
for i in range(len(osm), len(edges)):
    a = edges[i][4]
    for j, e in enumerate(edges):
        b = e[4]
        if j == i or a.distance(b) > .6: continue
        x = a.intersection(b)
        pts = [q for q in getattr(x, 'geoms', [x]) if q.geom_type == 'Point'] if not x.is_empty else []
        pts += [Point(c) for c in (a.coords[0], a.coords[-1]) if b.distance(Point(c)) < .6] + [Point(c) for c in (b.coords[0], b.coords[-1]) if a.distance(Point(c)) < .6]
        for q in pts:
            q = (q.x, q.y)
            for end in (a.coords[0], a.coords[-1], b.coords[0], b.coords[-1]):
                if math.dist(end, q) < 4: q = end; break
            cuts[i].append(q); cuts[j].append(q)
split = []
for i, e in enumerate(edges):
    l = e[4]; at = [(0, l.coords[0]), (l.length, l.coords[-1])]
    for q in cuts[i]:
        t = l.project(Point(q))
        if all(abs(t - u) > 3 for u, _ in at): at.append((t, q))
    at.sort()
    for (a, p), (b, q) in zip(at, at[1:]):
        m = substring(l, a, b)
        if m.length > .5: split.append(e[:4] + [LineString([p, *m.coords[1:-1], q])] + [i >= len(osm)])
print('hand lanes', len(drawn), 'pieces', sum(e[5] for e in split))
ends = collections.Counter(tuple(round(v) for v in e[4].coords[k]) for e in split for k in (0, -1))
edges = [e[:5] for e in split if not (e[5] and e[4].length < 14 and min(ends[tuple(round(v) for v in e[4].coords[k])] for k in (0, -1)) < 2)]

nodes, node_pt = {}, []
def node(p):
    k = (round(p[0]), round(p[1]))
    for i in (0, -1, 1):
        for j in (0, -1, 1):
            n = nodes.get((k[0] + i, k[1] + j))
            if n is not None and math.dist(node_pt[n], p) < .8: return n
    nodes[k] = len(node_pt); node_pt.append((p[0], p[1]))
    return nodes[k]
graph = [(node(e[4].coords[0]), node(e[4].coords[-1]), e) for e in edges]
# Drop the pieces that do not hang together with the town.
adj = collections.defaultdict(list)
for i, (a, b, e) in enumerate(graph): adj[a].append(i); adj[b].append(i)
seen, best = set(), set()
for n0 in list(adj):
    if n0 in seen: continue
    comp, stack = {n0}, [n0]
    while stack:
        n = stack.pop()
        for i in adj[n]:
            for m in graph[i][:2]:
                if m not in comp: comp.add(m); stack.append(m)
    seen |= comp
    if len(comp) > len(best): best = comp
graph = [g for g in graph if g[0] in best]
adj = collections.defaultdict(list)
for i, (a, b, e) in enumerate(graph): adj[a].append(i); adj[b].append(i)
print('edges', len(graph), 'nodes', len(best), 'km', round(sum(e[4].length for _, _, e in graph) / 1000, 1))

corridor = lambda pred, grow=0.0: unary_union([e[4].buffer(e[1] / 2 + grow, cap_style='round', quad_segs=4) for _, _, e in graph if pred(e)])
def fillet(g, r):  # rounds the inner corners of junctions like real kerbs
    return g.buffer(r, quad_segs=4).buffer(-r, quad_segs=4)
def with_corners(g, pred, r, grow=0.0):
    # Only the arms that meet at a node are rounded together, so parallel carriageways never melt into one.
    parts = [g]
    for n, ids_ in adj.items():
        es = [graph[i][2] for i in ids_ if pred(graph[i][2])]
        if len(es) < 2: continue
        reach = Point(node_pt[n]).buffer(max(e[1] for e in es) + r * 2.2)
        parts.append(fillet(unary_union([e[4].buffer(e[1] / 2 + grow, quad_segs=4) for e in es]).intersection(reach), r))
    return unary_union(parts)
paved = with_corners(corridor(lambda e: e[0] <= 4), lambda e: e[0] <= 4, 5.0)
dirt = corridor(lambda e: e[0] == 5).difference(paved)
all_road = unary_union([paved, dirt])
road_tree_g = [e[4] for _, _, e in graph]; road_tree = STRtree(road_tree_g)

# ---------------------------------------------------------------- places set by hand (not in the open data): x, z, yaw, half sizes
HAND = hand.SITES
sites = unary_union([shapely.transform(box(-w, -d, w, d), lambda p, x=x, z=z, t=t: np.column_stack([x + p[:, 0] * math.cos(t) - p[:, 1] * math.sin(t), z + p[:, 0] * math.sin(t) + p[:, 1] * math.cos(t)])) for x, z, t, w, d in HAND.values()]).buffer(2)
yard_cut = Polygon(hand.YARD); sites = sites.union(yard_cut.buffer(2.5)); shapely.prepare(sites)
lawns, paths, ponds, grounds = ([Polygon(p) for p in v] for v in (hand.LAWNS, hand.PATHS, hand.PONDS, hand.PITCHES))
parks = unary_union(lawns + paths + ponds + grounds); shapely.prepare(parks)

# ---------------------------------------------------------------- land use and water
fields, orchards, pitches, schools, homes = [], [], [], [], []
special = {}
for r, g in rows('land_use'):
    g = g.intersection(AREA)
    for p in polys(g):
        c = r['class']
        if c == 'farmland': fields.append(p)
        elif c == 'orchard': orchards.append(p)
        elif c == 'pitch': pitches.append(p)
        elif c in ('school', 'college'): schools.append((p, c))
        elif c == 'residential': homes.append(p)
        elif c in ('stadium', 'religious'): special[c] = p
water = []
for r, g in rows('water'):
    for l in lines(g.intersection(AREA)):
        if l.length > 8: water.append((l.simplify(0.3), 5.0 if r['class'] == 'canal' else 1.6))
water += [(LineString(l), w) for l, w in hand.CANALS]
pond = unary_union(ponds)
canal = unary_union([l.buffer(w / 2) for l, w in water] + ponds)
pitches += grounds

# ---------------------------------------------------------------- buildings: every footprint becomes a few boxes
def boxes_of(p):
    """Splits a mostly right-angled footprint into rectangles, in its own rotated frame."""
    acc = collections.defaultdict(float)
    c = list(p.exterior.coords)
    for a, b in zip(c, c[1:]):
        l = math.dist(a, b)
        acc[round(math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])) % 90 / 3) % 30] += l
    ang = max(acc, key=acc.get) * 3
    near = [(a, b) for a, b in zip(c, c[1:]) if min(abs((math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])) - ang) % 90), 90 - abs((math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])) - ang) % 90)) < 4]
    if near:
        a, b = max(near, key=lambda s: math.dist(*s)); ang = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])) % 90
    cx, cz = p.centroid.x, p.centroid.y
    q = affinity.rotate(p, -ang, origin=(cx, cz))
    def ticks(v):
        out = []
        for x in sorted(v):
            if not out or x - out[-1] > 0.9: out.append(x)
        return out
    rim = [c for r in (q.exterior, *q.interiors) for c in r.coords]; xs, zs = ticks([x for x, _ in rim]), ticks([z for _, z in rim])
    free = {(i, j) for i in range(len(xs) - 1) for j in range(len(zs) - 1) if q.contains(Point((xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2))}
    res = []
    while free and len(res) < (9 if q.interiors else 4):
        top = None
        for i, j in free:
            i1 = i
            jmax = len(zs)
            while (i1, j) in free:
                j1 = j
                while (i1, j1) in free and j1 < jmax: j1 += 1
                jmax = min(jmax, j1)
                area = (xs[i1 + 1] - xs[i]) * (zs[jmax] - zs[j])
                if top is None or area > top[0]: top = (area, i, i1, j, jmax)
                i1 += 1
        _, i, i1, j, j1 = top
        free -= {(a, b) for a in range(i, i1 + 1) for b in range(j, j1)}
        w, d = xs[i1 + 1] - xs[i], zs[j1] - zs[j]
        if min(w, d) < 1.9 or w * d < 6: continue
        x, z = (xs[i1 + 1] + xs[i]) / 2 - cx, (zs[j1] + zs[j]) / 2 - cz
        t = math.radians(ang)
        res.append([cx + x * math.cos(t) - z * math.sin(t), cz + x * math.sin(t) + z * math.cos(t), w / 2, d / 2, t])
    return res

def rect(b, grow=0.0):
    x, z, w, d, t = b[:5]; w += grow; d += grow; c, s = math.cos(t), math.sin(t)
    return Polygon([(x + u * c - v * s, z + u * s + v * c) for u, v in ((-w, -d), (w, -d), (w, d), (-w, d))])

# 0 house, 1 shed, 2 shop, 3 public (school, office), 4 hall/warehouse, 5 mosque
B = []
keep_g = all_road.buffer(0.7)
shapely.prepare(keep_g)
mosques = []
raw = 0
no_house = unary_union(lawns[:2] + ponds + grounds)  # marks that the open data takes for houses
known = unary_union([Point(b[0], b[1]).buffer(3) for b in hand.BUILDINGS])
extra = [rect([*b[:5]]) for b in hand.BUILDINGS]
for r, g in [*rows('building'), *(({}, p) for p in extra)]:
    for p in polys(g):
        if r and (p.intersects(known) or p.intersection(no_house).area > p.area * .3): continue
        if p.area < 7 or not AREA.contains(p) or p.intersects(sites): continue
        raw += 1
        sub = r.get('class')
        cen = p.centroid
        in_school = next((c for q, c in schools if q.contains(cen)), None)
        parts = boxes_of(p)
        for k, b in enumerate(parts):
            for _ in range(24):  # move out of the road by trimming the side that sticks into it
                q = rect(b)
                if not keep_g.intersects(q): break
                cut = keep_g.intersection(q).centroid
                dx, dz = cut.x - b[0], cut.y - b[1]; c, s = math.cos(b[4]), math.sin(b[4])
                u, v = dx * c + dz * s, -dx * s + dz * c
                if abs(u) / b[2] > abs(v) / b[3]:
                    b[2] -= 0.25; sg = -math.copysign(0.25, u); b[0] += sg * c; b[1] += sg * s
                else:
                    b[3] -= 0.25; sg = -math.copysign(0.25, v); b[0] -= sg * s; b[1] += sg * c
                if min(b[2], b[3]) < 1: break
            else: continue
            if min(b[2], b[3]) < 1.05 or keep_g.intersects(rect(b)) or canal.intersects(rect(b, -0.4)): continue
            area = 4 * b[2] * b[3]
            i = road_tree.nearest(Point(b[0], b[1])); line = road_tree_g[i]; code = graph[i][2][0]
            at = line.interpolate(line.project(Point(b[0], b[1])))
            dist = math.dist((at.x, at.y), (b[0], b[1]))
            c, s = math.cos(b[4]), math.sin(b[4])
            u, v = (at.x - b[0]) * c + (at.y - b[1]) * s, -(at.x - b[0]) * s + (at.y - b[1]) * c
            front = (0 if u > 0 else 1) if abs(u) / b[2] > abs(v) / b[3] else (2 if v > 0 else 3)  # +x, -x, +z, -z
            gap = dist - (b[2] if front < 2 else b[3])
            if sub == 'mosque': kind = 5
            elif in_school: kind = 3 if area > 60 else 1
            elif p.area > 480 and min(b[2], b[3]) > 5: kind = 4 if cen.y > 1000 or min(b[2], b[3]) > 11 else 3
            elif code <= MAJOR and gap < 22 and 18 < area < 420 and min(b[2], b[3]) > 2: kind = 2
            elif area < 24: kind = 1
            else: kind = 0
            tall = next(((f, red) for x, z, w, d, _, f, red in hand.BUILDINGS if abs(x - b[0]) < w and abs(z - b[1]) < d and not r), None) or next(((f, red) for x, z, f, red in hand.FLOORS if p.distance(Point(x, z)) < 1.5), None)
            if tall is None and area > 90 and any(x0 < cen.x < x1 and z0 < cen.y < z1 for x0, z0, x1, z1 in hand.FLATS): tall = (2, 0)
            if tall: kind = 3 if tall[0] else 2
            h = {0: 3.3 + rnd.random() * 0.6, 1: 2.3 + rnd.random() * 0.4, 2: 3.7 + rnd.random() * 0.8, 3: 7.2, 4: 6.0 + rnd.random() * 1.5, 5: 6.5}[kind]
            if kind == 0 and area > 90 and rnd.random() < 0.1: h = 6.6
            if tall and tall[0]: h = tall[0] * 3.6
            if any(p.distance(Point(q)) < 1.5 for q in hand.SOUTH): front = max(range(4), key=lambda i: (s, -s, c, -c)[i])
            if tall and tall[1]: front += 4  # red roof
            B.append(b + [h, kind, front, rnd.randrange(256)])
        if sub == 'mosque': mosques.append((cen.x, cen.y, p.area))
print('footprints', raw, 'boxes', len(B), collections.Counter(b[6] for b in B), 'mosques', mosques)
b_poly = [rect(b) for b in B]; b_tree = STRtree(b_poly)
house_zone = unary_union([rect(b, 9) for b in B if b[6] in (0, 1)]).buffer(6)
built = unary_union(b_poly)

# ---------------------------------------------------------------- pavements beside the main streets
town = unary_union([rect(b, 25) for b in B]).buffer(20).buffer(-20)
walk_out = {0: 4.6, 1: 3.6, 2: 3.0}
kerb_zone = unary_union([e[4].buffer(e[1] / 2 + walk_out[e[0]], cap_style='flat', quad_segs=4) for _, _, e in graph if e[0] <= MAJOR])
walk = fillet(kerb_zone, 3).difference(fillet(corridor(lambda e: e[0] <= MAJOR, 1.0), 4)).difference(all_road.buffer(0.15)).difference(canal).intersection(town)
walk = unary_union([p for p in polys(walk.buffer(-0.5).buffer(0.5)) if p.area > 12])

# ---------------------------------------------------------------- mahalla walls with gates
VERGE = {0: 6.2, 1: 5.2, 2: 4.2, 3: 1.7, 4: 1.0}
W, gates = [], []  # x0,z0,x1,z1, height, kind(0 wall, 1 gate, 2 school fence, 3 canal: height is its width), style
shapely.prepare(house_zone)
block = unary_union([sites, all_road.buffer(1.0), built.buffer(0.25), canal.buffer(0.8), walk.buffer(0.2)])
blocked_zone = unary_union([q.buffer(2) for q, _ in schools] + list(special.values()) + fields + orchards + [parks.buffer(3)])
def lots(l, style_seed):
    """Cuts one stretch of street front into yards, each with its own wall and a gate."""
    r = random.Random(style_seed); at = 0
    while at < l.length - 0.4:
        left = l.length - at
        size = min(left, r.uniform(15, 27))
        if left - size < 7: size = left
        style = 128 + r.randrange(128); h = r.choice([1.9,  # 128 and up: a street front, with the gas pipe
            2.1, 2.1, 2.3, 2.5])
        gate = size > 9 and r.random() < 0.93
        g0 = at + (r.uniform(2, size - 6) if gate else size)
        def put(a, b, kind, hh):
            if b - a < 0.3: return
            s = substring(l, a, b)
            for p, q in zip(s.coords, s.coords[1:]):
                if math.dist(p, q) > 0.25: W.append((*p, *q, hh, kind, style))
        put(at, g0, 0, h)
        if gate:
            p, q = l.interpolate(g0), l.interpolate(g0 + 3.5)
            W.append((p.x, p.y, q.x, q.y, 2.3 if h < 2.4 else 2.5, 1, style)); gates.append(((p.x + q.x) / 2, (p.y + q.y) / 2))
            put(g0 + 3.5, at + size, 0, h)
        at += size
taken = []
for a, b, e in graph:
    if e[0] > 4: continue
    for side in (1, -1):
        o = e[4].offset_curve(side * (e[1] / 2 + VERGE[e[0]]), join_style='mitre')
        o = o.intersection(house_zone).difference(block).difference(blocked_zone)
        for l in lines(o):
            if l.length < 2.5: continue
            l = l.simplify(0.15)
            if any(l.distance(t) < 2.2 for t in taken[-60:]): 
                l = l.difference(unary_union([t.buffer(2.2) for t in taken[-60:]]))
            for m in lines(l):
                if m.length < 2.5: continue
                taken.append(m); lots(m, hash((round(m.coords[0][0]), round(m.coords[0][1]))) & 0xffff)
# The other sides of the yards: walls round every group of houses, gardens inside.
near_front = unary_union([t.buffer(3.4) for t in taken])
homes = unary_union([rect(b, 5) for b in B if b[6] in (0, 1)]).buffer(2.5, join_style='mitre').buffer(-2.5, join_style='mitre')
homes = homes.difference(unary_union([all_road.buffer(2.6), walk.buffer(.6), canal.buffer(1.6), sites.buffer(1), blocked_zone, unary_union([rect(b, 4) for b in B if b[6] > 1])]))
hovli = [q for q in polys(homes.buffer(-1.2, join_style='mitre').buffer(1.2, join_style='mitre').simplify(2.4)) if q.area > 160]
keep_open = unary_union([near_front, unary_union([rect(b, .35) for b in B])]); shapely.prepare(keep_open)
open_parts = polys(keep_open); open_tree = STRtree(open_parts); gate_pts = STRtree([Point(g) for g in gates])
for q in hovli:
    ring = LineString(q.exterior.coords)
    hit = [open_parts[i] for i in open_tree.query(ring, 'intersects')]
    if hit: ring = ring.difference(unary_union(hit))
    ls = [l for l in lines(ring) if l.length > 1.2]
    has_gate = len(gate_pts.query(q, 'dwithin', 4)) > 0
    for l in sorted(ls, key=lambda l: l.distance(road_tree_g[road_tree.nearest(l)])):
        r = random.Random(hash((round(l.centroid.x), round(l.centroid.y))) & 0xffff); style = r.randrange(128); h = r.choice([1.8, 2.0, 2.0, 2.2])
        for p, t in zip(l.coords, l.coords[1:]):
            d = math.dist(p, t)
            if d < .8: continue
            if not has_gate and d > 8:
                has_gate = True; a, b_ = (d / 2 - 1.75) / d, (d / 2 + 1.75) / d
                f = lambda k: (p[0] + (t[0] - p[0]) * k, p[1] + (t[1] - p[1]) * k)
                W.append((*p, *f(a), h, 0, style)); W.append((*f(a), *f(b_), 2.3, 1, style)); W.append((*f(b_), *t, h, 0, style)); gates.append(f(.5))
            else: W.append((*p, *t, h, 0, style))
gardens = unary_union(hovli)
# Paved ground round shops and public buildings, and from the shop doors to the street.
def forecourt(b):
    i = road_tree.nearest(Point(b[0], b[1])); l = road_tree_g[i]; gap = l.distance(Point(b[0], b[1])) + 1
    if b[6] != 2 or gap > 40: return rect(b, 3)
    c, s_ = math.cos(b[4]), math.sin(b[4]); u, v = [(1, 0), (-1, 0), (0, 1), (0, -1)][b[7] & 3]; k = gap / 2
    return rect(b, 1.5).union(rect([b[0] + (u * c - v * s_) * k, b[1] + (u * s_ + v * c) * k, k if b[7] & 3 < 2 else b[2], b[3] if b[7] & 3 < 2 else k, b[4]], .5))
apron = unary_union([forecourt(b) for b in B if b[6] in (2, 3, 4)])
print('yards', len(hovli))
for q, _ in schools:
    if q.intersects(yard_cut): continue  # the game's school brings its own fence
    ring = LineString(q.buffer(-0.5).exterior.coords).difference(unary_union([all_road.buffer(1.2), built.buffer(0.2)]))
    for l in lines(ring):
        n = max(1, round(l.length / 12))
        for i in range(n):
            s = substring(l, i * l.length / n, (i + 1) * l.length / n)
            for p, r_ in zip(s.coords, s.coords[1:]):
                if math.dist(p, r_) > 0.3: W.append((*p, *r_, 1.8, 2, 0))
for l, w in water:  # cars and people do not fall into the big canal; roads bridge it
    if w > 3:
        for m in lines(l.difference(all_road.buffer(0.6))):
            for p, q in zip(m.coords, m.coords[1:]):
                if math.dist(p, q) > .5: W.append((*p, *q, w, 3, 0))
for q in ponds:
    c = list(q.buffer(-.4).exterior.coords); W += [(*a, *b, .8, 3, 0) for a, b in zip(c, c[1:])]
for l in hand.FENCES:
    l = LineString(l).difference(all_road.buffer(.6)); n = max(1, round(l.length / 12))
    for m in lines(l):
        n = max(1, round(m.length / 12)); c = [m.interpolate(i / n, normalized=True) for i in range(n + 1)]
        W += [(a.x, a.y, b.x, b.y, 1.8, 2, 0) for a, b in zip(c, c[1:])]
print('wall pieces', len(W), 'gates', len(gates))

# ---------------------------------------------------------------- junctions: signals, crossings, signs
S = []  # x, z, yaw, kind, group: 0 signal, 1 give way, 2 main road, 3 crossing, 4 children, 5 limit 40, 6 stop
M = []  # markings: kind, points. 0 dashed centre, 1 solid edge, 2 zebra (centre line across the road), 3 stop line, 4 solid centre
def heading(e, at_start):
    c = e[4].coords; p, q = (c[0], c[1]) if at_start else (c[-1], c[-2])
    far = e[4].interpolate(min(12, e[4].length) if at_start else e[4].length - min(12, e[4].length))
    return math.atan2(far.x - p[0], far.y - p[1])
# Where signals make sense: the main junction, the northern crossroads and the eastern interchange.
SIGNALS = [(51, 13), (144, -996), (2035, -430)]
majors = [n for n in adj if any(math.dist(node_pt[n], s) < 40 for s in SIGNALS) and sum(graph[i][2][0] <= MAJOR for i in adj[n]) >= 3 and any(graph[i][2][0] <= 1 for i in adj[n])]
clusters = []
for n in majors:
    for c in clusters:
        if any(math.dist(node_pt[n], node_pt[m]) < 62 for m in c): c.append(n); break
    else: clusters.append([n])
signal_nodes = {}
for ci, c in enumerate(clusters):
    kinds = [node_pt[n] for n in c]
    cx, cz = np.mean([p[0] for p in kinds]), np.mean([p[1] for p in kinds])
    print('junction', ci, round(cx), round(cz), len(c))
    for n in c: signal_nodes[n] = ci
zebra_at = []
for a, b, e in graph:
    if e[0] > MAJOR: continue
    for n, start in ((a, True), (b, False)):
        if n not in signal_nodes: continue
        other = b if start else a
        if other in signal_nodes and signal_nodes[other] == signal_nodes[n]: continue
        if e[4].length < 26: continue
        yaw = heading(e, start)  # pointing away from the junction
        off = 13 if e[0] == 0 else 11
        P = e[4].interpolate(off if start else e[4].length - off)
        w = e[1] / 2; c_, s_ = math.cos(yaw), math.sin(yaw)
        across = lambda t: (P.x + c_ * t, P.y - s_ * t)
        link = e[1] == 5.0
        if not link and all(math.dist((P.x, P.y), z) > 16 for z in zebra_at):
            M.append((2, [across(-w + .3), across(w - .3)])); zebra_at.append((P.x, P.y))
        incoming = not e[3] or not start
        if incoming:  # traffic towards the junction keeps right: on its right-hand side, seen from the car
            Q = e[4].interpolate((off + 4) if start else e[4].length - off - 4)
            r0, r1 = (-w + .3, -.15) if not e[3] else (-w + .3, w - .3)
            M.append((3, [(Q.x + c_ * r0, Q.y - s_ * r0), (Q.x + c_ * r1, Q.y - s_ * r1)]))
            S.append((Q.x - c_ * (w + 1.0), Q.y + s_ * (w + 1.0), yaw, 0, signal_nodes[n] * 2 + (0 if abs(math.cos(yaw)) > 0.7 else 1)))
# Side streets give way to the main ones.
for n in adj:
    es = [graph[i] for i in adj[n]]
    if n in signal_nodes or len(es) < 3: continue
    top = min(e[0] for _, _, e in es)
    if top > MAJOR: continue
    wide = max(e[1] for _, _, e in es if e[0] <= MAJOR)
    for a, b, e in es:
        start = a == n; yaw = heading(e, start)
        w = e[1] / 2; c_, s_ = math.cos(yaw), math.sin(yaw)
        if e[0] > MAJOR:
            d = wide / 2 + 3.5
            if e[4].length < d + 4: continue
            Q = e[4].interpolate(d if start else e[4].length - d)
            S.append((Q.x - c_ * (w + .7), Q.y + s_ * (w + .7), yaw, 1, 0))
            M.append((3, [(Q.x - c_ * (w - .2), Q.y + s_ * (w - .2)), (Q.x - c_ * .2, Q.y + s_ * .2)]))
        elif e[4].length > 40 and not (e[3] and start) and rnd.random() < 0.6:
            d = wide / 2 + 16
            Q = e[4].interpolate(d if start else e[4].length - d)
            S.append((Q.x - c_ * (w + 1.2), Q.y + s_ * (w + 1.2), yaw, 2, 0))
# Crossings along the main streets, and beside schools with the children sign.
def crossing(e, at, kind):
    P = e[4].interpolate(at); Q = e[4].interpolate(min(e[4].length, at + 1)); R0 = e[4].interpolate(max(0, at - 1))
    yaw = math.atan2(Q.x - R0.x, Q.y - R0.y); w = e[1] / 2; c_, s_ = math.cos(yaw), math.sin(yaw)
    if any(math.dist((P.x, P.y), z) < 60 for z in zebra_at): return
    zebra_at.append((P.x, P.y))
    M.append((2, [(P.x - c_ * (w - .3), P.y + s_ * (w - .3)), (P.x + c_ * (w - .3), P.y - s_ * (w - .3))]))
    for sg in ((1, -1) if not e[3] else (1,)):
        # cars going along +yaw keep right, which is -c,+s
        S.append((P.x - sg * c_ * (w + 1.1) - sg * s_ * 3, P.y + sg * s_ * (w + 1.1) - sg * c_ * 3, yaw + (math.pi if sg > 0 else 0), kind, 0))
for a, b, e in graph:
    if e[0] > MAJOR or e[4].length < 90: continue
    for at in np.arange(45, e[4].length - 40, 260): crossing(e, float(at), 3)
for q, _ in schools:
    if math.dist((q.centroid.x, q.centroid.y), (2189, -588)) < 150: continue  # only its own drive passes the gate
    i = road_tree.nearest(q); e = graph[i][2]
    if e[4].length > 30: 
        crossing(e, e[4].project(q.centroid), 4)
S = [s for s in S if not all_road.contains(Point(s[0], s[1]))]  # none in the middle of another street
for a, b, e in graph:
    if e[0] > MAJOR: continue
    c = list(e[4].coords)
    def trim(l, a_, b_): return substring(l, a_, l.length - b_) if l.length > a_ + b_ + 3 else None
    ta, tb = (18 if n in signal_nodes else (6 if len(adj[n]) > 2 else 0) for n in (a, b))
    l = trim(e[4], ta, tb)
    if l is None: continue
    if e[0] == 0:
        M.append((4, list(l.coords)))
        for s in (3.5, -3.5): M.append((0, list(l.offset_curve(s).coords)))
    else: M.append((0, list(l.coords)))
    for s in (1, -1): M.append((1, list(l.offset_curve(s * (e[1] / 2 - .35)).coords)))

# ---------------------------------------------------------------- poles, lamps, trees
Q = []  # chains of power poles
gate_tree = STRtree([Point(g) for g in gates])
wall_geo = [LineString([(w[0], w[1]), (w[2], w[3])]) for w in W]; wall_tree = STRtree(wall_geo)
def free(x, z, r, gate=2.6):
    p = Point(x, z)
    if sites.contains(p): return False
    if shapely.intersects(road_core, p.buffer(r)): return False
    if len(b_tree.query(p, 'dwithin', r)): return False
    if len(wall_tree.query(p, 'dwithin', r * 0.5)): return False
    if gate and len(gate_tree.query(p, 'dwithin', gate)): return False
    return not canal.intersects(p.buffer(r * .6))
road_core = all_road; shapely.prepare(road_core); shapely.prepare(canal)
lamps = []
for a, b, e in graph:
    if e[4].length < 24 or e[0] > 4: continue
    side = 1 if rnd.random() < .5 else -1
    if e[0] in (3, 4):
        o = e[4].offset_curve(side * (e[1] / 2 + VERGE[e[0]] - .45)); chain = []
        if o.geom_type != 'LineString': continue
        n = max(1, round(o.length / 34))
        for i in range(n + 1):
            for sh in (0, 3, -3, 6, -6):
                at = min(max(i * o.length / n + sh, 1), o.length - 1); p = o.interpolate(at)
                if free(p.x, p.y, .25, 2.2): chain.append((p.x, p.y)); break
        if len(chain) > 1: Q.append(chain)
    else:
        for sd in ((1, -1) if e[0] == 0 else (1,)):
            for at in np.arange(14 if sd > 0 else 30, e[4].length - 8, 32):
                p = e[4].offset_curve(sd * (e[1] / 2 + .7)).interpolate(float(at)); c0 = e[4].interpolate(e[4].project(p))
                if free(p.x, p.y, .2, 0): lamps.append((p.x, p.y, math.atan2(c0.x - p.x, c0.y - p.y)))
walk_paths = unary_union(paths + grounds).buffer(1.5); shapely.prepare(walk_paths)
T = []  # x, z, kind (0 round, 1 poplar, 2 fruit), size
grid = collections.defaultdict(list)
def tree(x, z, kind, size, gap):
    k = (int(x // 8), int(z // 8))
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            for p in grid[(k[0] + i, k[1] + j)]:
                if math.dist(p, (x, z)) < gap: return
    grid[k].append((x, z)); T.append((x, z, kind, size))
for a, b, e in graph:
    if e[0] > 4: continue
    for sd in (1, -1):
        off = {0: 5.4, 1: 4.4, 2: 3.7, 3: 1.0, 4: .75}[e[0]] + e[1] / 2
        o = e[4].offset_curve(sd * off)
        if o.geom_type != 'LineString': continue
        at = rnd.uniform(3, 9)
        while at < o.length - 3:
            p = o.interpolate(at)
            if free(p.x, p.y, .55, 2.8) and not walk.contains(p): tree(p.x, p.y, 0 if rnd.random() < .8 else 1, rnd.uniform(.75, 1.2), 5)
            at += rnd.uniform(6, 13) if e[0] <= 2 else rnd.uniform(9, 24)
shapely.prepare(gardens)
yard = house_zone.difference(unary_union([all_road.buffer(3), built.buffer(1.4), canal.buffer(1)])); shapely.prepare(yard)
for bx in B:
    if bx[6] != 0: continue
    for _ in range(3):
        an, d = rnd.uniform(0, 6.28), rnd.uniform(7, 15); x, z = bx[0] + math.sin(an) * d, bx[1] + math.cos(an) * d
        if yard.contains(Point(x, z)) and not sites.contains(Point(x, z)) and rnd.random() < (.95 if gardens.contains(Point(x, z)) else .3) and not len(wall_tree.query(Point(x, z), 'dwithin', .8)): tree(x, z, 2 if rnd.random() < .8 else 1, rnd.uniform(.7, 1.1), 5.5)
for o in orchards:
    x0, z0, x1, z1 = o.bounds
    for x in np.arange(x0, x1, 6):
        for z in np.arange(z0, z1, 6):
            if o.contains(Point(x, z)) and free(x, z, 1, 0): tree(x, z, 2, rnd.uniform(.7, .95), 4)
for l, w in water:
    for sd in (1, -1):
        o = l.offset_curve(sd * (w / 2 + 2))
        for m in lines(o):
            at = 4
            while at < m.length:
                p = m.interpolate(at)
                if free(p.x, p.y, .6, 2.5): tree(p.x, p.y, 1 if rnd.random() < .7 else 0, rnd.uniform(.8, 1.25), 4)
                at += rnd.uniform(5, 16)
for zone, step, poplar in hand.TREES:
    x0, z0, x1, z1 = zone
    for x in np.arange(x0, x1, step):
        for z in np.arange(z0, z1, step):
            x_, z_ = x + rnd.uniform(-.4, .4) * step, z + rnd.uniform(-.4, .4) * step
            if rnd.random() < .72 and free(x_, z_, 1.2, 0) and not walk_paths.contains(Point(x_, z_)): tree(x_, z_, 1 if rnd.random() < poplar else 0, rnd.uniform(.75, 1.2), 5)
for l, step, kd in hand.ALLEYS:
    l = LineString(l)
    for at in np.arange(step / 2, l.length, step):
        q = l.interpolate(float(at))
        if free(q.x, q.y, .8, 0): tree(q.x, q.y, kd, rnd.uniform(.8, 1.05), 3.5)
# Yards, wall lines and empty plots: fruit trees and poplars, thicker here and thinner there
rnd2 = random.Random(23)
no_tree = unary_union([walk.buffer(1.2), unary_union(pitches).buffer(3), unary_union(fields), apron.buffer(1)]); shapely.prepare(no_tree)
def thick(x, z):
    return .5 + .25 * math.sin(x * .021 + 1.3 * math.sin(z * .013)) + .25 * math.sin(z * .027 + 1.7 * math.sin(x * .011 + 2))
def more(x, z, kinds, size, gap, r):
    if X0 + 4 < x < X1 - 4 and Z0 + 4 < z < Z1 - 4 and not no_tree.contains(Point(x, z)) and free(x, z, r, 3.2) and not yard_cut.contains(Point(x, z)):
        q = rnd2.random(); tree(x, z, 2 if q < kinds[0] else 1 if q < kinds[1] else 0, rnd2.uniform(*size), gap)
for w in W:
    if w[5] == 1: continue
    l = math.dist(w[:2], w[2:4])
    for sd in (1, -1):
        at = rnd2.uniform(2, 9)
        while at < l - 1.5:
            nx, nz = -(w[3] - w[1]) / l * sd, (w[2] - w[0]) / l * sd; x, z = w[0] + (w[2] - w[0]) * at / l + nx * 2, w[1] + (w[3] - w[1]) * at / l + nz * 2
            if rnd2.random() < .15 + .4 * thick(x, z): more(x, z, (.6, .85), (.7, 1.1), 5, 1.6)
            at += rnd2.uniform(5, 10)
for x in np.arange(X0, X1, 13):
    for z in np.arange(Z0, Z1, 13):
        x_, z_ = float(x) + rnd2.uniform(-5, 5), float(z) + rnd2.uniform(-5, 5)
        if rnd2.random() < .04 + .5 * thick(x_, z_) ** 2: more(x_, z_, (.35, .55), (.75, 1.2), 6, 2.2)
print('trees', len(T), 'lamps', len(lamps), 'pole chains', len(Q), sum(map(len, Q)), 'signs', collections.Counter(s[3] for s in S), 'marks', collections.Counter(m[0] for m in M))

# ---------------------------------------------------------------- write
layers = {}
dm = lambda v: int(round(v * 10))
data = []
def layer(name, vals, count):
    layers[name] = [len(data), count]; data.extend(vals)
def poly_layer(name, items, tile=200):
    """Polygons cut into tiles: kind, number of rings, ring lengths, points."""
    v, n = [], 0
    for kind, g in items:
        for p in polys(g):
            x0, z0, x1, z1 = p.bounds
            for i in range(math.floor(x0 / tile), math.floor(x1 / tile) + 1):
                for j in range(math.floor(z0 / tile), math.floor(z1 / tile) + 1):
                    for q in polys(p.intersection(box(i * tile, j * tile, (i + 1) * tile, (j + 1) * tile))):
                        if q.area < 0.4: continue
                        rings = [q.exterior, *q.interiors]; pts = [[(dm(x), dm(z)) for x, z in r.coords[:-1]] for r in rings]
                        pts = [[p_ for k, p_ in enumerate(r) if p_ != r[k - 1]] for r in pts]; pts = [r for r in pts if len(r) > 2]
                        if not pts: continue
                        v += [kind, len(pts), *map(len, pts)]
                        for r in pts:
                            for x, z in r: v += [x, z]
                        n += 1
    layer(name, v, n)
# The ground is one flat jigsaw: every spot belongs to one surface, so nothing flickers.
rest, parts = AREA.difference(yard_cut), []
for kind, g in ((0, paved), (1, dirt), (2, walk), (7, canal), (8, unary_union(paths)), (5, unary_union(pitches)), (8, apron), (9, unary_union(lawns)), (4, gardens), (3, unary_union(fields)), (4, unary_union(orchards))):
    parts.append((kind, g.simplify(0.05).intersection(rest))); rest = rest.difference(parts[-1][1])
parts.append((6, rest))
poly_layer('ground', parts)
layer('box', [v for b in B for v in (dm(b[0]), dm(b[1]), dm(b[2] * 10), dm(b[3] * 10), int(round(math.atan2(math.sin(b[4]), math.cos(b[4])) * 10000)), dm(b[5]), b[6] * 8 + b[7], b[8])], len(B))
layer('wall', [v for w in W for v in (dm(w[0]), dm(w[1]), dm(w[2]), dm(w[3]), dm(w[4]), w[5] * 256 + w[6])], len(W))
layer('tree', [v for t in T for v in (dm(t[0]), dm(t[1]), t[2] * 256 + int(t[3] * 100))], len(T))
layer('lamp', [v for t in lamps for v in (dm(t[0]), dm(t[1]), int(t[2] * 10000))], len(lamps))
layer('pole', [v for c in Q for v in (len(c), *[k for p in c for k in (dm(p[0]), dm(p[1]))])], len(Q))
layer('sign', [v for s in S for v in (dm(s[0]), dm(s[1]), int(math.atan2(math.sin(s[2]), math.cos(s[2])) * 10000), s[3], s[4])], len(S))
layer('mark', [v for k, c in M for v in (k, len(c), *[i for p in c for i in (dm(p[0]), dm(p[1]))])], len(M))
layer('water', [v for l, w in water for v in (dm(w), len(l.coords), *[i for p in l.coords for i in (dm(p[0]), dm(p[1]))])], len(water))
ids = {n: i for i, n in enumerate(sorted(adj))}
layer('node', [v for n in sorted(adj) for v in (dm(node_pt[n][0]), dm(node_pt[n][1]), signal_nodes.get(n, -1))], len(ids))
layer('edge', [v for a, b, e in graph for v in (ids[a], ids[b], e[0], dm(e[1]), e[2], int(e[3]), len(e[4].coords), *[i for p in e[4].coords for i in (dm(p[0]), dm(p[1]))])], len(graph))
place = {'junction': [[round(float(np.mean([node_pt[n][k] for n in c])), 1) for k in (0, 1)] for c in clusters],
         'school': [[round(v, 1) for v in q.bounds] for q, _ in schools], 'mosque': [[round(v, 1) for v in m] for m in mosques],
         **{k: [round(v, 1) for v in g.bounds] for k, g in special.items()}, 'area': [X0, Z0, X1, Z1], 'hand': HAND}
head = json.dumps({'layers': layers, 'place': place}, separators=(',', ':')).encode()
head += b' ' * (-(len(head)) % 4)
blob = gzip.compress(struct.pack('<I', len(head)) + head + np.array(data, '<i2').tobytes(), 9, mtime=0)
open(out, 'wb').write(blob); print('bytes', len(blob), 'raw', len(data) * 2, {k: v[1] for k, v in layers.items()})

if len(sys.argv) > 3:
    from PIL import Image, ImageDraw
    vx0, vz0, vx1, vz1 = map(float, sys.argv[4].split(',')) if len(sys.argv) > 4 else (X0, Z0, X1, Z1)
    k = 1700 / (vx1 - vx0); im = Image.new('RGB', (1700, int((vz1 - vz0) * k)), (196, 178, 140)); d = ImageDraw.Draw(im)
    t = lambda p: ((p[0] - vx0) * k, (p[1] - vz0) * k)
    def fill(g, c):
        for p in polys(g):
            d.polygon([t(q) for q in p.exterior.coords], fill=c)
    for f in fields: fill(f, (150, 180, 100))
    for f in orchards: fill(f, (110, 150, 80))
    fill(canal, (90, 140, 200))
    for q, i in [(p, None) for p in polys(paved)]:
        d.polygon([t(c) for c in q.exterior.coords], fill=(80, 82, 88))
        for r in q.interiors: 
            d.polygon([t(c) for c in r.coords], fill=(196, 178, 140))
    fill(dirt, (150, 125, 90)); fill(walk, (190, 190, 195))
    col = [(150, 90, 70), (120, 100, 90), (230, 150, 40), (60, 100, 190), (110, 110, 130), (0, 170, 160)]
    for b, p in zip(B, b_poly): d.polygon([t(q) for q in p.exterior.coords], fill=col[b[6]])
    for w in W: d.line([t(w[:2]), t(w[2:4])], fill=[(250, 245, 230), (40, 120, 60), (40, 60, 160), (60, 90, 200)][w[5]], width=2)
    for x, z, kd, s in T: a = t((x, z)); r = 1.6 * s * k; d.ellipse([a[0] - r, a[1] - r, a[0] + r, a[1] + r], outline=(20, 110, 30))
    for kd, c in M: d.line([t(p) for p in c], fill=(255, 255, 255) if kd != 2 else (255, 230, 0), width=1 if kd != 2 else max(2, int(3 * k)))
    for s in S: a = t(s); d.ellipse([a[0] - 3, a[1] - 3, a[0] + 3, a[1] + 3], fill=(255, 0, 0) if s[3] == 0 else (255, 120, 220))
    for c in Q: d.line([t(p) for p in c], fill=(60, 60, 60))
    im.save(sys.argv[3])
