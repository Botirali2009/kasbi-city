import * as THREE from 'three';

/*
 * Night light of the school. Real lights are expensive on a phone, so the corridor tubes and the stair lamps are
 * worked out inside the material shader: every tube of the corridor can be dimmed, coloured or switched off on its
 * own, light does not pass through walls, and the whole 65 m corridor costs the same as four lamps.
 */
export const LAMPS = 11;
export const lampX = (i: number) => -30 + 6 * i;
/** Night duty: every other tube is on. */
export const NIGHT_LAMPS: number[] = Array.from({ length: LAMPS }, (_, i) => (i % 2 === 0 ? 1 : 0));

/**
 * Lamps of the left block, 2nd floor: the bridge, the way to the library, then the library itself.
 * Position, colour, strength.
 */
const WAY = 5;
const LIB = 10;
const HALL_END = 15;
const ROOM_LAMPS: [number, number, number, number, number][] = [
  [-38.1, 7.35, 0, 0xffe9c4, 1],
  [-43.2, 8.1, 0, 0xffe9c4, 1.1],
  [-47.8, 8.1, -5.5, 0xffe9c4, 1.1],
  [-47.8, 8.1, -16.5, 0xffe9c4, 1.1],
  [-47.8, 8.1, -28.5, 0xffe9c4, 0],
  [-52.5, 8.1, -16.8, 0xffdfb0, 1.25],
  [-61.8, 8.1, -16.8, 0xffdfb0, 0.55],
  [-53.7, 5.42, -19.5, 0xffc27a, 0.13],
  [-50.6, 5.42, -19.5, 0xffc27a, 0.13],
  [-50.55, 5.5, -15.2, 0xd8f0b0, 0],
  [-57.4, 8.1, -4.3, 0xffe9c4, 1.25],
  [-51.8, 8.1, 0.9, 0xffe9c4, 0.8],
  [-57.4, 8.1, 6.1, 0xffe0b0, 1.05],
  [-58.9, 7.3, 6.35, 0xffe2b0, 0],
  [-57.4, 7.0, 7.0, 0x6f93ff, 0],
  [-43.0, 8.1, -32.8, 0xffe2b8, 0.9],
  [-45.1, 3.85, -21.5, 0xffe9c4, 0.62],
  [-45.1, 3.85, -2.0, 0xffe9c4, 0.75],
  [-56.7, 3.85, -8.5, 0xffe9c4, 0.34],
  [-50.9, 3.85, -28.0, 0xffe2b8, 0.8],
  [-38.1, 3.85, 0, 0xffe9c4, 0.85],
  [-55.5, 3.7, -32.4, 0xdfeaff, 0],
  [-40.9, 1.9, -25.0, 0xbfe0ff, 0.16],
  // the right block: the way to the sports hall, the chess room, the hall
  [38.1, 3.85, 0, 0xffe9c4, 0.8],
  [42.5, 3.85, 0, 0xffe9c4, 0.55],
  [49.5, 3.85, 0, 0xffe9c4, 0.85],
  [49, 3.85, 3.8, 0xffe9c4, 0.9],
  [53, 8.4, -2, 0xfff1d6, 1.9],
  [61.5, 8.4, 4.5, 0xfff1d6, 1.5],
  [61.5, 8.4, -8.5, 0xfff1d6, 2],
  [53, 8.4, -21.5, 0xfff1d6, 0.55],
  [44.5, 8.4, -21.5, 0xfff1d6, 0.45],
];
const GYM_WAY = 23;
const CHESS = 26;
const GYM_HALL = 27;
/** The spotlight over the stage. */
export const SPOT = 13;
/** The light of the big screen on the stage and the first rows. */
export const SCREEN = 14;
/** The ceiling lamps of the hall. */
export const HALL_LAMPS = [10, 11, 12];
export const BANKER = 9;
/** At the end of the way to the rear stairs: on only when the way leads there. */
export const REAR = 4;
/** The light in the kitchen behind the counter. */
export const KITCHEN = 21;
/** The glow of the drinks fridge. */
export const FRIDGE = 22;

/** Lamps of the front yard: the posts, the canopy over the porch, the gate, the side door. */
const YARD_LAMPS: [number, number, number, number, number][] = [
  [-5.5, 3.9, 25.5, 0xffd49a, 0.9],
  [5.5, 3.9, 25.5, 0xffd49a, 0.9],
  [-5.5, 3.9, 36.5, 0xffd49a, 0.7],
  [5.5, 3.9, 36.5, 0xffd49a, 0.7],
  [-5.5, 3.9, 47, 0xffd49a, 0.8],
  [5.5, 3.9, 47, 0xffd49a, 0.8],
  [-14.5, 3.9, 23.6, 0xffd49a, 1],
  [14.5, 3.9, 23.6, 0xffd49a, 0.8],
  [-28, 3.9, 23.6, 0xffd49a, 0.9],
  [28, 3.9, 23.6, 0xffd49a, 0.7],
  [0, 8.3, 11, 0xfff0d8, 1.5],
  [-6.25, 2.9, 51.4, 0xffd49a, 0.6],
  [6.25, 2.9, 51.4, 0xffd49a, 0.6],
  [-36.5, 2.8, 2.5, 0xffe2ae, 0.75],
];
export const CANOPY = 10;

const PARS = /* glsl */ `
varying vec3 vNightW;
uniform float uLamp[${LAMPS}];
uniform vec3 uTint[${LAMPS}];
uniform float uFloor[3];
uniform float uSconce;
uniform float uAtrium;
uniform float uPower;
uniform vec3 uMoon;
uniform vec3 uRoomP[${ROOM_LAMPS.length}];
uniform vec3 uRoomC[${ROOM_LAMPS.length}];
uniform vec3 uYardP[${YARD_LAMPS.length}];
uniform vec3 uYardC[${YARD_LAMPS.length}];
uniform float uPanes;
bool nYard(vec3 q) {
  // the rooms of the side blocks reach further out than the front
  if (q.x > 40.3 && q.x < 65.75 && q.z < 8.75 && q.y < 8.65) return false;
  return q.z > 7.45 || (q.x < -33.0 && q.x > -40.36 && q.z > 1.95);
}
float nLib(vec3 q) { return q.x < -49.0 && q.z < -11.95 && q.z > -21.55 ? 1.0 : 0.0; }
float nStair(vec3 q) {
  float ax = abs(q.x);
  return q.z < -1.5 && q.z > -7.6 && ((ax > 26.95 && ax < 32.8) || (q.x > 1.55 && q.x < 6.45)) ? 1.0 : 0.0;
}
float nAtrium(vec3 q) { return abs(q.x) < 6.05 && q.z > 1.45 && q.z < 7.3 ? 1.0 : 0.0; }
// the guard's room off the lobby, ground floor: his desk lamp and the camera screen
float nGuard(vec3 q) { return q.x > -12.75 && q.x < -6.0 && q.z > 1.6 && q.z < 7.3 && q.y < 4.0 ? 1.0 : 0.0; }
float nCorridor(vec3 q) {
  if (abs(q.z) < 1.64) return 1.0 - smoothstep(33.0, 41.0, abs(q.x));
  return max(nStair(q) * smoothstep(3.5, 1.6, -q.z), nAtrium(q));
}
float nStairLampX(vec3 q) { return q.x < -20.0 ? -29.9 : q.x < 10.0 ? 4.05 : 29.9; }
float nGlow(vec3 q) {
  if (abs(q.z) < 1.64 && abs(q.x) < 33.0) {
    int i = int(clamp(floor((q.x + 33.0) / 6.0), 0.0, ${LAMPS - 1}.0));
    int f = int(clamp(floor((q.y - 0.5) / 3.5), 0.0, 2.0));
    return uLamp[i] * uFloor[f] * uPower;
  }
  if (nYard(q)) {
    if (abs(q.y - 8.41) < 0.15 && length(q.xz - vec2(0.0, 8.5)) < 3.6) return step(0.01, uYardC[${10}].r + uYardC[${10}].g + uYardC[${10}].b);
    for (int i = 0; i < ${YARD_LAMPS.length}; i++) {
      vec3 d = abs(q - uYardP[i]);
      if (max(d.x, d.z) < 0.6 && d.y < 0.6) return step(0.01, uYardC[i].r);
    }
    return 0.0;
  }
  if (nStair(q) > 0.5) return uSconce * uPower;
  if (nGuard(q) > 0.5) return distance(q, vec3(-10.2, 1.93, 6.08)) < 0.2 ? uAtrium * uPower : 0.0;
  if (nAtrium(q) > 0.5) return 0.0;
  if ((q.x < -33.0 && q.z < 7.4) || (q.x > 33.0 && q.x < 66.0 && q.z < 8.8)) {
    for (int i = 0; i < ${ROOM_LAMPS.length}; i++) {
      vec3 d = abs(q - uRoomP[i]);
      if (max(d.x, d.z) < 0.8 && d.y < 0.6) return step(0.01, uRoomC[i].r) * uPower;
    }
    return 0.0;
  }
  return q.z > 7.45 || abs(q.x) > 72.0 ? 1.0 : 0.0;
}
// the tube itself takes the colour of its light
vec3 nTube(vec3 q) {
  if (q.y > 8.2 && q.y < 8.6 && q.z > 7.5) {
    vec3 k = uYardC[10] / max(0.05, max(uYardC[10].r, max(uYardC[10].g, uYardC[10].b)));
    return k * k;
  }
  if (abs(q.z) > 1.64 || abs(q.x) > 33.0) return vec3(1.0);
  vec3 c = uTint[int(clamp(floor((q.x + 33.0) / 6.0), 0.0, ${LAMPS - 1}.0))];
  return mix(c, c * c, step(0.02, distance(c, vec3(1.0))));
}
`;

const LIGHT = /* glsl */ `
#ifdef RE_Direct
{
  vec3 nN = inverseTransformDirection(geometryNormal, viewMatrix);
  vec3 q = vNightW + nN * 0.07;
  vec3 warm = vec3(1.0, 0.93, 0.78);
  vec3 bounce = vec3(0.0);
  float cor = nCorridor(q);
  if (cor > 0.0) {
    float fk = clamp(floor((q.y - 0.5) / 3.5), 0.0, 2.0);
    float fy = 0.75 + 3.5 * fk;
    float level = uFloor[int(fk)] * uPower * cor;
    float i0 = floor((q.x + 30.0) / 6.0);
    for (int k = -1; k <= 2; k++) {
      float fi = i0 + float(k);
      if (fi < 0.0 || fi > ${LAMPS - 1}.0) continue;
      int i = int(fi);
      float on = uLamp[i] * level;
      if (on <= 0.001) continue;
      vec3 to = vec3(-30.0 + 6.0 * fi, fy + 3.12, 0.0) - q;
      float d2 = dot(to, to);
      float w = clamp(1.0 - pow(abs(to.x) / 11.0, 4.0), 0.0, 1.0);
      w *= w;
      vec3 L = to / sqrt(d2);
      vec3 col = warm * uTint[i] * on * w;
      IncidentLight nl;
      nl.color = col * 6.2 * pow(max(L.y, 0.0), 0.6) / (d2 + 0.7);
      nl.direction = (viewMatrix * vec4(L, 0.0)).xyz;
      nl.visible = true;
      RE_Direct(nl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
      bounce += col * 0.62 / (1.0 + to.x * to.x * 0.3);
    }
  }
  if (nStair(q) > 0.5) {
    float base = floor((q.y - 0.75 - 1.6) / 3.5);
    for (int k = -1; k <= 1; k++) {
      vec3 to = vec3(nStairLampX(q), 0.75 + 3.5 * (base + float(k)) + 3.9, -6.85) - q;
      float low = -to.y;
      if (q.z < -5.95 && (low > 1.25 || low < -2.4)) continue;
      float w = 1.0 - smoothstep(2.3, 3.6, abs(low));
      if (w <= 0.0) continue;
      float d2 = dot(to, to);
      vec3 L = to / sqrt(d2);
      vec3 col = vec3(1.0, 0.84, 0.6) * uSconce * uPower * w;
      IncidentLight nl;
      nl.color = col * 3.4 / (d2 + 0.6);
      nl.direction = (viewMatrix * vec4(L, 0.0)).xyz;
      nl.visible = true;
      RE_Direct(nl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
      bounce += col * 0.35 / (1.0 + d2 * 0.12);
    }
  }
  if ((abs(q.x) > 33.0) && q.y < 8.7 && !nYard(q)) {
    int from = 0;
    int to = ${WAY};
    if (q.x > 0.0) {
      bool hall = q.x > 52.0 || q.z < -10.0;
      bool way = abs(q.z) < 1.75;
      bool chess = q.z > 1.7 && q.x > 46.1;
      from = hall ? ${GYM_HALL} : way ? ${GYM_WAY} : ${CHESS};
      to = hall ? ${ROOM_LAMPS.length} : way ? ${CHESS} : chess ? ${GYM_HALL} : ${CHESS};
    } else if (q.y < 4.1 || (q.x > -46.65 && q.z < -30.75)) {
      from = ${HALL_END};
      to = ${GYM_WAY};
    } else if (nLib(q) > 0.5) {
      from = ${WAY};
      to = ${LIB};
    } else if (q.x < -49.0 && q.z > -11.95) {
      from = ${LIB};
      to = ${HALL_END};
    }
    for (int i = from; i < to; i++) {
      vec3 c = uRoomC[i] * uPower;
      if (c.r <= 0.001) continue;
      vec3 up = uRoomP[i] - q;
      float d2 = dot(up, up);
      vec3 L = up / sqrt(d2);
      IncidentLight nl;
      nl.color = c * 7.4 * pow(clamp(L.y * 0.85 + 0.15, 0.0, 1.0), 0.6) / (d2 + 0.7);
      nl.direction = (viewMatrix * vec4(L, 0.0)).xyz;
      nl.visible = true;
      RE_Direct(nl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
      bounce += c * 0.5 / (1.0 + (up.x * up.x + up.z * up.z) * 0.16);
    }
  }
  if (nGuard(q) > 0.5) {
    // the desk lamp, low and warm, and the cold glow of the camera screen by the door
    vec3 to = vec3(-10.2, 1.9, 6.08) - q;
    float d2 = dot(to, to);
    vec3 L = to / sqrt(d2);
    IncidentLight nl;
    nl.color = vec3(1.0, 0.78, 0.5) * uAtrium * uPower * 1.1 / (d2 + 0.2);
    nl.direction = (viewMatrix * vec4(L, 0.0)).xyz;
    nl.visible = true;
    RE_Direct(nl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    bounce += vec3(1.0, 0.8, 0.56) * uAtrium * uPower * (0.012 + 0.06 / (1.0 + d2 * 0.35));
    vec3 ts = vec3(-6.3, 2.62, 4.75) - q;
    float s2 = dot(ts, ts);
    vec3 S = ts / sqrt(s2);
    nl.color = vec3(0.55, 0.72, 1.0) * uAtrium * uPower * 0.22 / (s2 + 0.3);
    nl.direction = (viewMatrix * vec4(S, 0.0)).xyz;
    RE_Direct(nl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
  if (nAtrium(q) > 0.5 && q.y < 10.8) {
    // one lamp left on over the desk, the rest of the lobby is dark
    vec3 to = vec3(-4.4, 3.55, 5.0) - q;
    float d2 = dot(to, to);
    vec3 L = to / sqrt(d2);
    IncidentLight nl;
    nl.color = vec3(1.0, 0.86, 0.64) * uAtrium * uPower * 1.5 / (d2 + 0.9);
    nl.direction = (viewMatrix * vec4(L, 0.0)).xyz;
    nl.visible = true;
    RE_Direct(nl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    bounce += vec3(1.0, 0.86, 0.66) * uAtrium * uPower * (0.006 + 0.07 / (1.0 + d2 * 0.25));
  }
  if (nYard(q)) {
    for (int i = 0; i < ${YARD_LAMPS.length}; i++) {
      vec3 up = uYardP[i] - q;
      float d2 = dot(up, up);
      if (d2 > 360.0) continue;
      vec3 c = uYardC[i] * (1.0 - smoothstep(120.0, 360.0, d2));
      vec3 L = up / sqrt(d2);
      IncidentLight nl;
      nl.color = c * 15.0 / (d2 + 1.2);
      nl.direction = (viewMatrix * vec4(L, 0.0)).xyz;
      nl.visible = true;
      RE_Direct(nl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
      bounce += c * 0.22 / (1.0 + d2 * 0.12);
    }
    IncidentLight nl;
    nl.color = uMoon;
    nl.direction = normalize((viewMatrix * vec4(0.45, 0.8, 0.4, 0.0)).xyz);
    nl.visible = true;
    RE_Direct(nl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
  // corners where floor, walls and ceiling meet are darker
  float ao = 1.0;
  if (abs(q.z) < 1.64 && q.x > -49.0 && q.x < 52.0) {
    float h = mod(q.y - 0.75, 3.5);
    if (abs(nN.y) > 0.7) ao = 1.0 - 0.5 * exp(-(1.5 - min(abs(q.z), 1.5)) * 6.0);
    else ao = 1.0 - 0.45 * exp(-h * 5.0) - 0.3 * exp(-max(3.25 - h, 0.0) * 6.0);
  }
  RE_IndirectDiffuse(bounce * ao, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  reflectedLight.directDiffuse *= ao;
  reflectedLight.indirectSpecular *= 0.35 + 0.65 * clamp(dot(bounce, vec3(0.5)), 0.0, 1.0);
}
#endif
`;

export class NightLight {
  readonly lamp = { value: NIGHT_LAMPS.slice() };
  readonly tint = { value: Array.from({ length: LAMPS }, () => new THREE.Vector3(1, 1, 1)) };
  readonly floor = { value: [0.3, 0.85, 0.4] };
  readonly roomAt = { value: ROOM_LAMPS.map(([x, y, z]) => new THREE.Vector3(x, y, z)) };
  readonly room = { value: ROOM_LAMPS.map(() => new THREE.Vector3()) };
  readonly sconce = { value: 1 };
  readonly atrium = { value: 1 };
  readonly power = { value: 1 };
  readonly yardAt = { value: YARD_LAMPS.map(([x, y, z]) => new THREE.Vector3(x, y, z)) };
  readonly yard = { value: YARD_LAMPS.map(() => new THREE.Vector3()) };
  /** 1: light behind every window of the 2nd floor, seen from the yard. */
  readonly panes = { value: 0 };
  readonly moon = { value: new THREE.Vector3(0.16, 0.2, 0.3) };
  private done = new WeakSet<THREE.Material>();

  /** Teach every lit material under `root` the night light. `lampMats` glow only where their own lamp is on. */
  patch(root: THREE.Object3D, lampMats?: Set<THREE.Material>, glass?: Set<THREE.Material>): void {
    root.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (!m) return;
      for (const mat of Array.isArray(m) ? m : [m]) this.patchMaterial(mat, lampMats?.has(mat) ?? false, glass?.has(mat) ?? false);
    });
  }

  private patchMaterial(mat: THREE.Material, lamp: boolean, glass: boolean): void {
    if (this.done.has(mat)) return;
    this.done.add(mat);
    const lit = mat as THREE.MeshStandardMaterial;
    if (!(lit.isMeshStandardMaterial || (mat as THREE.MeshLambertMaterial).isMeshLambertMaterial || (mat as THREE.MeshPhongMaterial).isMeshPhongMaterial)) return;
    const before = mat.onBeforeCompile;
    const key = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => `${key}|night${lamp ? 'L' : glass ? 'G' : ''}`;
    mat.onBeforeCompile = (shader, renderer) => {
      before.call(mat, shader, renderer);
      Object.assign(shader.uniforms, {
        uLamp: this.lamp,
        uTint: this.tint,
        uFloor: this.floor,
        uSconce: this.sconce,
        uAtrium: this.atrium,
        uPower: this.power,
        uMoon: this.moon,
        uYardP: this.yardAt,
        uYardC: this.yard,
        uPanes: this.panes,
        uRoomP: this.roomAt,
        uRoomC: this.room,
      });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vNightW;')
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          vec4 nightW = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            nightW = instanceMatrix * nightW;
          #endif
          vNightW = (modelMatrix * nightW).xyz;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${PARS}`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${LIGHT}`);
      if (lamp)
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= nGlow(vNightW + vec3(0.0, -0.05, 0.0)) * 1.6 * nTube(vNightW);',
        );
      if (glass)
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          if (uPanes > 0.0 && vNightW.z > 7.2 && vNightW.y > 4.6 && vNightW.y < 7.4) {
            float room = floor((vNightW.x + 40.0) / 3.35);
            float k = fract(sin(room * 12.9898) * 43758.5453);
            totalEmissiveRadiance += uPanes * vec3(1.0, 0.74, 0.42) * (0.5 + 0.5 * k) * mix(0.75, 1.15, (vNightW.y - 4.6) / 2.8);
          }`,
        );
    };
    mat.needsUpdate = true;
  }

  /** Lamp `i` of the left block; its usual strength when `level` is left out. */
  setRoom(i: number, level = ROOM_LAMPS[i][4]): void {
    const c = new THREE.Color(ROOM_LAMPS[i][3]);
    this.room.value[i].set(c.r, c.g, c.b).multiplyScalar(level);
  }

  /** Lamp `i` of the yard; its usual light when nothing else is given. */
  setYard(i: number, level = YARD_LAMPS[i][4], hex = YARD_LAMPS[i][3]): void {
    const c = new THREE.Color(hex);
    this.yard.value[i].set(c.r, c.g, c.b).multiplyScalar(level);
  }

  reset(): void {
    YARD_LAMPS.forEach((_, i) => this.setYard(i));
    this.panes.value = 0;
    ROOM_LAMPS.forEach((_, i) => this.setRoom(i));
    this.lamp.value.splice(0, LAMPS, ...NIGHT_LAMPS);
    this.tint.value.forEach((v) => v.set(1, 1, 1));
    this.sconce.value = 1;
    this.power.value = 1;
  }
}
