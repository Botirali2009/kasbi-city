/**
 * The game's school was built first, with its front door near 0,0 and its walls along the axes. The real one stands turned
 * in the map, so the map is moved and turned to it: every point of the town below is given in the frame of the school.
 */
const AT = { x: 2189, z: -588, turn: -0.22, u: 2, v: -10.7 };
const c = Math.cos(AT.turn);
const s = Math.sin(AT.turn);

/** Angles measured from x to z in the map lose this much, yaws (from z to x) gain it. */
export const TURN = AT.turn;

export function toGame(x: number, z: number): [number, number] {
  const dx = x - AT.x;
  const dz = z - AT.z;
  return [dx * c + dz * s + AT.u, -dx * s + dz * c + AT.v];
}

export function toMap(x: number, z: number): [number, number] {
  const u = x - AT.u;
  const v = z - AT.v;
  return [AT.x + u * c - v * s, AT.z + u * s + v * c];
}

/** A direction on the ground. */
export const turnDir = (x: number, z: number): [number, number] => [x * c + z * s, -x * s + z * c];
