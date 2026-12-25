import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LC, W } from './layout';
import { makeFacade, makeLightPool, makeSky, makeUzFlag } from './canvasArt';

/**
 * Night school yard seen through the live module's south windows (world = M0 coordinates).
 * The corridor floor is on the 2nd storey, so the ground sits at GROUND_Y.
 * Kept within x > 0 / z < -W/2, plus a west wing that hides the neighbouring loop modules.
 */
export const GROUND_Y = -3.6;

function m(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  return mesh;
}

export function buildExterior(asphalt: THREE.MeshStandardMaterial, grass: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  g.name = 'navbatchi-exterior';
  const hw = W / 2;
  const cx = LC / 2;

  // sky
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(140, 32, 16),
    new THREE.MeshBasicMaterial({ map: makeSky(), side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  sky.position.set(cx, 0, -30);
  sky.renderOrder = -1;
  g.add(sky);

  // ground: grass strip by the wall, asphalt yard, street
  const tile = (w: number, d: number, t: number) => {
    const geo = new THREE.PlaneGeometry(w, d);
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / t), uv.getY(i) * (d / t));
    geo.rotateX(-Math.PI / 2);
    return geo;
  };
  g.add(m(tile(90, 5, 3), grass, cx + 10, GROUND_Y, -hw - 2.5));
  g.add(m(tile(90, 26, 4), asphalt, cx + 10, GROUND_Y - 0.01, -hw - 18));
  const street = new THREE.MeshStandardMaterial({ color: 0x3a3a3c, map: asphalt.map, roughness: 0.9 });
  g.add(m(tile(120, 10, 4), street, cx + 10, GROUND_Y - 0.02, -hw - 37));
  // court lines in the yard
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xbfbfb5 });
  const lines: THREE.BufferGeometry[] = [];
  const rectLine = (x0: number, z0: number, w: number, d: number) => {
    for (const [lx, lz, lw, ld] of [
      [x0 + w / 2, z0, w, 0.08],
      [x0 + w / 2, z0 - d, w, 0.08],
      [x0, z0 - d / 2, 0.08, d],
      [x0 + w, z0 - d / 2, 0.08, d],
      [x0 + w / 2, z0 - d / 2, 0.08, d],
    ] as const) {
      const p = new THREE.PlaneGeometry(lw, ld);
      p.rotateX(-Math.PI / 2);
      p.translate(lx, GROUND_Y + 0.005, lz);
      lines.push(p);
    }
  };
  rectLine(8, -10, 18, 11);
  g.add(new THREE.Mesh(mergeGeometries(lines)!, lineMat));

  // basketball hoops at both ends of the court
  const pole = new THREE.MeshStandardMaterial({ color: 0x2f3a44, roughness: 0.5, metalness: 0.6 });
  const board = new THREE.MeshStandardMaterial({ color: 0xe9e9e4, roughness: 0.4 });
  const rim = new THREE.MeshStandardMaterial({ color: 0xd2501a, roughness: 0.4, metalness: 0.5 });
  for (const [x, dir] of [
    [8.6, 1],
    [25.4, -1],
  ] as const) {
    g.add(m(new THREE.CylinderGeometry(0.06, 0.07, 3.4, 10), pole, x - dir * 0.6, GROUND_Y + 1.7, -15.5));
    g.add(m(new THREE.BoxGeometry(0.05, 1.05, 1.8), board, x, GROUND_Y + 3.3, -15.5));
    const r = m(new THREE.TorusGeometry(0.23, 0.015, 6, 20), rim, x + dir * 0.3, GROUND_Y + 3.05, -15.5);
    r.rotation.x = Math.PI / 2;
    g.add(r);
  }

  // flag pole with the Uzbek flag
  g.add(m(new THREE.CylinderGeometry(0.05, 0.07, 9, 10), pole, 30, GROUND_Y + 4.5, -6));
  const flag = m(new THREE.PlaneGeometry(1.6, 0.8, 8, 1), new THREE.MeshStandardMaterial({ map: makeUzFlag(), side: THREE.DoubleSide, roughness: 0.8 }), 30.85, GROUND_Y + 8.4, -6);
  const fp = flag.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < fp.count; i++) fp.setZ(i, Math.sin((fp.getX(i) + 0.8) * 3) * 0.06 * (fp.getX(i) + 0.8));
  flag.geometry.computeVertexNormals();
  g.add(flag);

  // trees: trunks + layered crowns, merged
  const trunks: THREE.BufferGeometry[] = [];
  const crowns: THREE.BufferGeometry[] = [];
  let s = 11;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const treeAt = (x: number, z: number, sc: number) => {
    const t = new THREE.CylinderGeometry(0.12 * sc, 0.18 * sc, 3 * sc, 8);
    t.translate(x, GROUND_Y + 1.5 * sc, z);
    trunks.push(t);
    for (let k = 0; k < 5; k++) {
      const c = new THREE.IcosahedronGeometry((1.0 + rnd() * 0.6) * sc, 1);
      c.translate(x + (rnd() - 0.5) * 1.4 * sc, GROUND_Y + (3.2 + rnd() * 1.6) * sc, z + (rnd() - 0.5) * 1.4 * sc);
      crowns.push(c);
    }
  };
  for (const [x, z, sc] of [
    [3, -4.5, 1.1],
    [2.5, -20, 1.3],
    [34, -9, 1.2],
    [38, -20, 1.4],
    [-1, -27, 1.5],
    [14, -27, 1.2],
    [22, -27.5, 1.3],
    [44, -27, 1.4],
    [52, -12, 1.6],
  ] as const)
    treeAt(x, z, sc);
  g.add(new THREE.Mesh(mergeGeometries(trunks)!, new THREE.MeshStandardMaterial({ color: 0x2a1f17, roughness: 1 })));
  g.add(new THREE.Mesh(mergeGeometries(crowns)!, new THREE.MeshStandardMaterial({ color: 0x1b2d18, roughness: 1, flatShading: true })));

  // school fence along the street
  const bars: THREE.BufferGeometry[] = [];
  for (let x = -2; x < 70; x += 0.18) {
    const b = new THREE.BoxGeometry(0.025, 1.8, 0.025);
    b.translate(x, GROUND_Y + 0.9, -31);
    bars.push(b);
  }
  for (const y of [0.15, 1.6]) {
    const r = new THREE.BoxGeometry(72, 0.05, 0.04);
    r.translate(34, GROUND_Y + y, -31);
    bars.push(r);
  }
  for (let x = -2; x < 70; x += 3) {
    const p = new THREE.BoxGeometry(0.1, 2.1, 0.1);
    p.translate(x, GROUND_Y + 1.05, -31);
    bars.push(p);
  }
  g.add(new THREE.Mesh(mergeGeometries(bars)!, new THREE.MeshStandardMaterial({ color: 0x1c2a22, roughness: 0.6, metalness: 0.5 })));

  // street lamps (emissive heads + fake light pools on the ground)
  const lampHead = new THREE.MeshStandardMaterial({ color: 0x332211, emissive: 0xffa040, emissiveIntensity: 3 });
  const poolMat = new THREE.MeshBasicMaterial({ map: makeLightPool(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  for (const x of [2, 16, 30, 44, 58]) {
    g.add(m(new THREE.CylinderGeometry(0.06, 0.09, 6, 8), pole, x, GROUND_Y + 3, -33));
    g.add(m(new THREE.BoxGeometry(0.06, 0.06, 1.2), pole, x, GROUND_Y + 6, -32.5));
    g.add(m(new THREE.BoxGeometry(0.28, 0.1, 0.5), lampHead, x, GROUND_Y + 5.93, -32));
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x, GROUND_Y + 0.02, -32);
    g.add(pool);
  }

  // houses across the street
  for (let i = 0; i < 6; i++) {
    const w = 10 + (i % 3) * 3;
    const h = 6 + (i % 2) * 6;
    const x = -4 + i * 13;
    const f = makeFacade(Math.round(w / 2.6), Math.round(h / 3), 31 + i * 7, i % 2 ? '#a89a86' : '#c2b49c');
    const mat = new THREE.MeshStandardMaterial({ map: f.map, emissive: 0xffffff, emissiveMap: f.lit, emissiveIntensity: 1.2, roughness: 0.9 });
    const front = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    front.position.set(x, GROUND_Y + h / 2, -43);
    g.add(front);
    const roof = m(new THREE.BoxGeometry(w + 0.4, 0.3, 8), new THREE.MeshStandardMaterial({ color: 0x2a2624, roughness: 1 }), x, GROUND_Y + h + 0.15, -47);
    g.add(roof);
  }

  // west wing of the school: hides the neighbouring loop modules
  const wing = makeFacade(10, 3, 5, '#cbbfa6');
  wing.map.wrapS = wing.lit.wrapS = THREE.RepeatWrapping;
  const wingMat = new THREE.MeshStandardMaterial({ map: wing.map, emissive: 0xffffff, emissiveMap: wing.lit, emissiveIntensity: 0.9, roughness: 0.9 });
  const wingH = 11;
  const east = new THREE.Mesh(new THREE.PlaneGeometry(30, wingH), wingMat);
  east.rotation.y = Math.PI / 2; // faces +x
  east.position.set(0.05, GROUND_Y + wingH / 2, -hw - 15);
  g.add(east);
  const wingRoof = m(new THREE.BoxGeometry(14, 0.4, 30.4), new THREE.MeshStandardMaterial({ color: 0x3a3532, roughness: 1 }), -6.9, GROUND_Y + wingH + 0.2, -hw - 15);
  g.add(wingRoof);

  return g;
}
