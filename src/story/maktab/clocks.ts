import * as THREE from 'three';
import type { Loose } from './loose';
import { F2 } from './levels';

/** The two wall clocks of the corridor. They show the time of the story; some nights they don't. */
export class Clocks {
  readonly east: THREE.Group;
  readonly west: THREE.Group;
  /** One clock too many. */
  readonly second: THREE.Group;
  /** Seconds the hands move in a second. */
  rate = 1;
  /** Seconds the clocks are ahead of the time. */
  ahead = 0;
  private t = 0;
  private base: THREE.Matrix4;
  private m = new THREE.Matrix4();
  private r = new THREE.Matrix4();

  constructor(loose: Loose, scene: THREE.Scene) {
    this.east = loose.take('clockE');
    this.west = loose.take('clockW');
    this.base = new THREE.Matrix4();
    (this.east.children[0] as THREE.InstancedMesh).getMatrixAt(0, this.base);
    this.second = this.east.clone();
    scene.add(this.second);
    this.reset();
  }

  reset(): void {
    this.rate = 1;
    this.ahead = 0;
    for (const [g, x] of [[this.east, 15.6], [this.west, -15.6], [this.second, 14.86]] as const) {
      g.position.set(x, F2 + 2.4, -1.475);
      g.rotation.z = 0;
      g.visible = g !== this.second;
    }
  }

  /** `now`: seconds since midnight. */
  update(dt: number, now: number): void {
    if (this.rate === 1) this.t = now;
    else this.t += dt * this.rate;
    const t = this.t + this.ahead;
    const turn = [t / 43200, t / 3600, Math.floor(t) / 60];
    for (const g of [this.east, this.west, this.second]) {
      if (!g.visible) continue;
      // rim, back, dial, pin, then the three hands
      turn.forEach((k, i) => {
        const hand = g.children[4 + i] as THREE.InstancedMesh;
        hand.setMatrixAt(0, this.m.copy(this.base).multiply(this.r.makeRotationZ(-k * Math.PI * 2)));
        hand.instanceMatrix.needsUpdate = true;
      });
    }
  }
}
