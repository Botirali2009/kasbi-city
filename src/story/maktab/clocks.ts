import * as THREE from 'three';
import type { Loose } from './loose';
import { F1, F2 } from './levels';

/** The two wall clocks of the corridor. They show the time of the story; some nights they don't. */
const STILL = [10.75 / 12, 0.75, 0.2];

export class Clocks {
  readonly east: THREE.Group;
  readonly west: THREE.Group;
  /** One clock too many. */
  readonly second: THREE.Group;
  readonly library: THREE.Group;
  readonly hall: THREE.Group;
  readonly canteen: THREE.Group;
  /** Since when the clock of the canteen runs backwards. */
  private back: number | null = null;
  /** The clock of the hall stands at a quarter to eleven. */
  hallStopped = false;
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
    this.library = this.east.clone();
    this.library.position.set(-49.1, F2 + 2.4, -14.9);
    this.library.rotation.set(0, -Math.PI / 2, 0);
    this.hall = this.library.clone();
    this.hall.position.set(-49.1, F2 + 3.3, 0);
    this.canteen = this.library.clone();
    this.canteen.position.set(-40.39, F1 + 2.72, 0);
    scene.add(this.second, this.library, this.hall, this.canteen);
    this.reset();
  }

  reset(): void {
    this.library.visible = true;
    this.hallStopped = false;
    this.rate = 1;
    this.ahead = 0;
    for (const [g, x] of [[this.east, 15.6], [this.west, -15.6], [this.second, 14.86]] as const) {
      g.position.set(x, F2 + 2.4, -1.475);
      g.rotation.z = 0;
      g.visible = g !== this.second;
    }
  }

  turnBack(on: boolean): void {
    this.back = on ? this.t : null;
  }

  /** `now`: seconds since midnight. */
  update(dt: number, now: number): void {
    if (this.rate === 1) this.t = now;
    else this.t += dt * this.rate;
    const t = this.t + this.ahead;
    const dial = (s: number) => [s / 43200, s / 3600, Math.floor(s) / 60];
    const turn = dial(t);
    // backwards, and in a hurry
    const undone = this.back === null ? turn : dial(this.back - (this.t - this.back) * 4);
    for (const g of [this.east, this.west, this.second, this.library, this.hall, this.canteen]) {
      if (!g.visible) continue;
      // rim, back, dial, pin, then the three hands
      (g === this.hall && this.hallStopped ? STILL : g === this.canteen ? undone : turn).forEach((k, i) => {
        const hand = g.children[4 + i] as THREE.InstancedMesh;
        hand.setMatrixAt(0, this.m.copy(this.base).multiply(this.r.makeRotationZ(-k * Math.PI * 2)));
        hand.instanceMatrix.needsUpdate = true;
      });
    }
  }
}
