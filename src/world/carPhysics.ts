import * as CANNON from 'cannon-es';
import type { CollisionBox } from '../engine/geometryBuilder';
import { CAR_CATALOG, type CarModelId } from './carCatalog';
import { buildDrivetrain, CAR_TUNING, DRIVELINE, powerShare, ROLLING, type CarTuning, type Drivetrain } from './carTuning';

const G = 9.81;
const STEP = 1 / 120;
const MAX_STEPS = 8;
const NEAR = 26;
const REFRESH = 7;
/** Slip angle (rad) at which a tyre gives its best grip. */
const PEAK_SLIP = 0.13;

const GROUP_ROAD = 1;
const GROUP_WALL = 2;
const GROUP_CAR = 4;
const GROUP_OTHER = 8;

export interface DriveInput {
  /** 0..1 */
  gas: number;
  /** 0..1 */
  brake: number;
  /** -1..1, + is left */
  steer: number;
  handbrake: boolean;
  /** Gas and brake pressed together: spins the driven wheels on the spot. */
  burnout: boolean;
}

export interface WheelState {
  front: boolean;
  left: boolean;
  grounded: boolean;
  /** How far the wheel has moved up into the body from its resting place (m). */
  lift: number;
  /** Rolling speed of the tyre surface (m/s); 0 when locked, above road speed when spinning. */
  surface: number;
  /** 0 gripping .. 1 fully sliding. */
  slide: number;
  x: number;
  z: number;
}

/** Another car the driven one can hit. */
export interface OtherCar {
  key: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  mass: number;
  halfL: number;
  halfW: number;
}

export interface CrashInfo {
  /** Closing speed in m/s. */
  speed: number;
  car: boolean;
  /** -1 (or any other car key) when `car` is true. */
  key: number;
  /** Where it was hit and which way it was pushed in, in the car's own frame (origin on the road, +Z forward). */
  at: [number, number, number];
  push: [number, number, number];
  /** The same for the struck car. */
  otherAt: [number, number, number];
  otherPush: [number, number, number];
}

export interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface OtherBody {
  body: CANNON.Body;
  hit: boolean;
  still: number;
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const approach = (v: number, to: number, by: number) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));

/**
 * One drivable car on cannon-es: RaycastVehicle carries the springs and wheel contacts, and the tyres, gearbox
 * and brakes are worked out here each step, because the built-in friction only knows "grips" and "slips".
 */
export class CarPhysics {
  public readonly wheels: WheelState[] = [];
  /** Pose of the car's reference point (middle, on the road), smoothed between physics steps. */
  public readonly position = new CANNON.Vec3();
  public readonly quaternion = new CANNON.Quaternion();
  public yaw = 0;
  /** Forward speed in m/s, negative when reversing. */
  public speed = 0;
  /** Angle between where the car points and where it is going (rad). */
  public drift = 0;
  public steerAngle = 0;
  public rpm = 0;
  public gear = 1;
  public throttle = 0;
  public braking = false;
  public handbrake = false;
  /** 0..1, how hard the driven wheels are being spun on the spot. */
  public burn = 0;
  /** 0..1, loudest tyre slide of the four wheels. */
  public squeal = 0;

  private readonly world: CANNON.World;
  private readonly chassis: CANNON.Body;
  private readonly vehicle: CANNON.RaycastVehicle;
  private readonly t: CarTuning;
  private readonly dt: Drivetrain;
  private readonly others = new Map<number, OtherBody>();
  private readonly wallMat = new CANNON.Material('wall');
  private readonly walls: CANNON.Body[] = [];
  private wallsAt = { x: Infinity, z: Infinity };
  private colliders: CollisionBox[] = [];
  private readonly prevPos = new CANNON.Vec3();
  private readonly prevQuat = new CANNON.Quaternion();
  private acc = 0;
  private shift = 0;
  private flipped = 0;
  /** How long the driven wheels have been spinning; the electronics catch them after a chirp. */
  private spinning = 0;
  private crash: CrashInfo | null = null;
  private readonly restLen: number;
  private readonly inertiaLat: number;

  constructor(
    public readonly model: CarModelId,
    private readonly roadY: number,
    x: number,
    z: number,
    yaw: number,
    private readonly bounds: Bounds | readonly CollisionBox[],
  ) {
    const spec = CAR_CATALOG[model];
    const t = (this.t = CAR_TUNING[model]);
    this.dt = buildDrivetrain(model);

    this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -G, 0) });
    this.world.allowSleep = false;
    (this.world.solver as CANNON.GSSolver).iterations = 12;
    this.world.defaultContactMaterial.friction = 0.12;
    this.world.defaultContactMaterial.restitution = 0.12;

    const road = new CANNON.Body({ mass: 0, collisionFilterGroup: GROUP_ROAD, collisionFilterMask: GROUP_CAR });
    road.addShape(new CANNON.Plane());
    road.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    road.position.y = roadY;
    this.world.addBody(road);

    const bottom = 0.24;
    const half = new CANNON.Vec3(spec.defaultWidth * 0.5, (spec.defaultHeight - bottom) * 0.5, spec.defaultLength * 0.5);
    this.chassis = new CANNON.Body({
      mass: t.mass,
      linearDamping: 0,
      angularDamping: 0.05,
      collisionFilterGroup: GROUP_CAR,
      collisionFilterMask: GROUP_ROAD | GROUP_WALL | GROUP_OTHER,
    });
    this.chassis.addShape(new CANNON.Box(half), new CANNON.Vec3(0, bottom + half.y - t.comHeight, 0));
    this.chassis.position.set(x, roadY + t.comHeight, z);
    this.chassis.quaternion.setFromEuler(0, yaw, 0);
    this.inertiaLat = (t.mass * (spec.defaultLength ** 2 + spec.defaultWidth ** 2)) / 12;

    this.vehicle = new CANNON.RaycastVehicle({
      chassisBody: this.chassis,
      indexRightAxis: 0,
      indexUpAxis: 1,
      indexForwardAxis: 2,
    });
    const omega = 2 * Math.PI * t.suspensionHz;
    const stiffness = (omega * omega) / 4;
    const damper = (2 * t.damping * omega) / 4;
    this.restLen = 0.34;
    const base = -t.rearAxle + t.frontAxle;
    for (const front of [true, false]) {
      // Each axle's spring is set for the weight it carries, so the car stands level.
      const load = (front ? -t.rearAxle : t.frontAxle) / base;
      const k = stiffness * load * 2;
      const sag = (G * load) / (2 * k);
      for (const left of [true, false]) {
        this.vehicle.addWheel({
          chassisConnectionPointLocal: new CANNON.Vec3(
            (left ? 1 : -1) * t.halfTrack,
            t.wheelRadius + (this.restLen - sag) - t.comHeight,
            front ? t.frontAxle : t.rearAxle,
          ),
          directionLocal: new CANNON.Vec3(0, -1, 0),
          axleLocal: new CANNON.Vec3(-1, 0, 0),
          radius: t.wheelRadius,
          suspensionRestLength: this.restLen,
          suspensionStiffness: k,
          dampingCompression: damper * load * 2,
          dampingRelaxation: damper * load * 2 * 1.25,
          maxSuspensionForce: t.mass * G * 3,
          maxSuspensionTravel: 0.22,
          frictionSlip: 0,
          rollInfluence: 0,
        });
        this.wheels.push({ front, left, grounded: true, lift: 0, surface: 0, slide: 0, x, z });
      }
    }
    this.vehicle.addToWorld(this.world);

    const wall = (cx: number, cz: number, hx: number, hz: number) => this.addWall(cx, cz, hx, hz);
    if ('minX' in bounds) {
      const w = bounds.maxX - bounds.minX;
      const d = bounds.maxZ - bounds.minZ;
      const mx = (bounds.maxX + bounds.minX) / 2;
      const mz = (bounds.maxZ + bounds.minZ) / 2;
      wall(bounds.minX - 5, mz, 5, d / 2 + 10);
      wall(bounds.maxX + 5, mz, 5, d / 2 + 10);
      wall(mx, bounds.minZ - 5, w / 2 + 10, 5);
      wall(mx, bounds.maxZ + 5, w / 2 + 10, 5);
    } else for (const [x0, z0, x1, z1, , , angle] of bounds) this.addWall((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, angle);

    this.chassis.addEventListener('collide', (e: { body: CANNON.Body; contact: CANNON.ContactEquation }) => {
      if (e.body === road) return;
      const speed = Math.abs(e.contact.getImpactVelocityAlongNormal());
      let key = -1;
      let car = false;
      for (const [k, o] of this.others) {
        if (o.body === e.body) {
          key = k;
          car = true;
          o.hit = true;
          o.still = 0;
        }
      }
      if (!this.crash || speed > this.crash.speed) {
        const c = e.contact;
        const first = c.bi === this.chassis;
        const local = (body: CANNON.Body, arm: CANNON.Vec3, sign: number, drop: number) => {
          const inv = body.quaternion.inverse();
          const at = inv.vmult(arm);
          const push = inv.vmult(c.ni);
          return { at: [at.x, at.y + drop, at.z] as [number, number, number], push: [push.x * sign, push.y * sign, push.z * sign] as [number, number, number] };
        };
        // ni points from bi to bj, so each body is pushed away from the other one.
        const me = local(this.chassis, first ? c.ri : c.rj, first ? -1 : 1, t.comHeight);
        const it = local(e.body, first ? c.rj : c.ri, first ? 1 : -1, 0.85);
        this.crash = { speed, car, key, at: me.at, push: me.push, otherAt: it.at, otherPush: it.push };
      }
    });

    this.prevPos.copy(this.chassis.position);
    this.prevQuat.copy(this.chassis.quaternion);
    this.publish(1);
  }

  private addWall(cx: number, cz: number, hx: number, hz: number, angle = 0): CANNON.Body {
    const b = new CANNON.Body({ mass: 0, material: this.wallMat, collisionFilterGroup: GROUP_WALL, collisionFilterMask: GROUP_CAR | GROUP_OTHER });
    // Walls run deep and high so a car is always pushed sideways and never climbs them.
    b.addShape(new CANNON.Box(new CANNON.Vec3(hx, 6, hz)));
    b.position.set(cx, 0, cz);
    if (angle) b.quaternion.setFromEuler(0, -angle, 0);
    this.world.addBody(b);
    return b;
  }

  /** Keeps only the walls around the car in the physics world. */
  private refreshWalls(colliders: CollisionBox[]): void {
    const { x, z } = this.chassis.position;
    if (colliders === this.colliders && Math.hypot(x - this.wallsAt.x, z - this.wallsAt.z) < REFRESH) return;
    this.colliders = colliders;
    this.wallsAt = { x, z };
    for (const b of this.walls) this.world.removeBody(b);
    this.walls.length = 0;
    for (const [x0, z0, x1, z1, y0, y1, angle] of colliders) {
      if (y1 < 0.25 || y0 > 2.2) continue;
      // A turned box can reach further than its straight outline.
      const more = angle ? NEAR + Math.hypot(x1 - x0, z1 - z0) / 2 : NEAR;
      if (x0 > x + more || x1 < x - more || z0 > z + more || z1 < z - more) continue;
      this.walls.push(this.addWall((x0 + x1) / 2, (z0 + z1) / 2, Math.max(0.04, (x1 - x0) / 2), Math.max(0.04, (z1 - z0) / 2), angle));
    }
  }

  /** Places the other cars for this frame. Cars that were hit keep moving on their own until they stop. */
  public setOthers(list: OtherCar[]): void {
    const seen = new Set<number>();
    for (const o of list) {
      seen.add(o.key);
      let rec = this.others.get(o.key);
      if (!rec) {
        const body = new CANNON.Body({
          mass: o.mass,
          linearDamping: 0.05,
          angularDamping: 0.3,
          collisionFilterGroup: GROUP_OTHER,
          collisionFilterMask: GROUP_CAR | GROUP_OTHER | GROUP_WALL,
        });
        body.addShape(new CANNON.Box(new CANNON.Vec3(o.halfW, 0.62, o.halfL)));
        body.linearFactor.set(1, 0, 1);
        body.angularFactor.set(0, 1, 0);
        this.world.addBody(body);
        rec = { body, hit: false, still: 0 };
        this.others.set(o.key, rec);
      }
      if (rec.hit) continue;
      rec.body.position.set(o.x, this.roadY + 0.85, o.z);
      rec.body.quaternion.setFromEuler(0, o.yaw, 0);
      rec.body.velocity.set(Math.sin(o.yaw) * o.speed, 0, Math.cos(o.yaw) * o.speed);
      rec.body.angularVelocity.set(0, 0, 0);
    }
    for (const [k, rec] of this.others) {
      if (seen.has(k)) continue;
      this.world.removeBody(rec.body);
      this.others.delete(k);
    }
  }

  /** Where a struck car has been pushed to, or null if nothing touched it. */
  public struck(key: number): { x: number; z: number; yaw: number; speed: number } | null {
    const rec = this.others.get(key);
    if (!rec?.hit) return null;
    const { position: p, quaternion: q, velocity: v } = rec.body;
    return { x: p.x, z: p.z, yaw: Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.x * q.x + q.y * q.y)), speed: Math.hypot(v.x, v.z) };
  }

  /** Hands a struck car back to whoever drives it. */
  public release(key: number): void {
    const rec = this.others.get(key);
    if (rec) rec.hit = false;
  }

  public takeCrash(): CrashInfo | null {
    const c = this.crash;
    this.crash = null;
    return c;
  }

  /** Something light gave way (a lamp post): costs some speed. */
  public slow(share: number): void {
    this.chassis.velocity.scale(1 - share, this.chassis.velocity);
  }

  public update(dt: number, input: DriveInput, colliders: CollisionBox[]): void {
    this.refreshWalls(colliders);
    this.acc = Math.min(this.acc + dt, STEP * MAX_STEPS);
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.prevPos.copy(this.chassis.position);
      this.prevQuat.copy(this.chassis.quaternion);
      this.drive(input);
      this.settleOthers();
      this.world.step(STEP);
    }
    this.publish(this.acc / STEP);
  }

  private settleOthers(): void {
    for (const { body, hit } of this.others.values()) {
      if (!hit) continue;
      // Struck cars slide on braked tyres.
      const v = Math.hypot(body.velocity.x, body.velocity.z);
      const drop = 6.5 * STEP;
      if (v <= drop) body.velocity.set(0, 0, 0);
      else body.velocity.scale((v - drop) / v, body.velocity);
      body.angularVelocity.y = approach(body.angularVelocity.y, 0, 3.2 * STEP);
    }
  }

  private readonly tmpA = new CANNON.Vec3();
  private readonly tmpB = new CANNON.Vec3();
  private readonly tmpF = new CANNON.Vec3();
  private readonly fwd = new CANNON.Vec3();

  private drive(input: DriveInput): void {
    const { chassis, t, dt: gearbox } = this;
    const q = chassis.quaternion;
    q.vmult(CANNON.Vec3.UNIT_Z, this.fwd);
    const yaw = Math.atan2(this.fwd.x, this.fwd.z);
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    const v = chassis.velocity;
    const vLong = v.x * sinY + v.z * cosY;
    const vSide = v.x * cosY - v.z * sinY; // + is towards the car's left
    const ground = Math.hypot(v.x, v.z);
    this.speed = vLong;
    this.drift = ground > 2.5 ? Math.atan2(vSide, Math.abs(vLong)) : 0;
    this.handbrake = input.handbrake;

    // Pedals: the brake pedal turns into reverse once the car has stopped, and gas stops a reversing car first.
    let gas = input.gas;
    let brake = input.brake;
    const reversing = this.gear === -1;
    if (reversing) {
      if (gas > 0.02) {
        if (vLong > -0.6) this.gear = 1;
        else {
          brake = gas;
          gas = 0;
        }
      } else if (brake > 0.02 || Math.abs(vLong) > 0.4) {
        gas = brake;
        brake = 0;
      } else this.gear = 1;
    } else if (brake > 0.02 && gas < 0.02 && vLong < 0.5) {
      this.gear = -1;
      gas = brake;
      brake = 0;
    }
    const burning = ground < 2.2 && (input.burnout || (input.handbrake && input.gas > 0.6));
    if (burning) {
      gas = 1;
      brake = 1;
      this.gear = 1;
    } else if (input.burnout) {
      gas = 0;
      brake = 1;
    } else if (input.handbrake && t.drive === 'rear') gas = 0;
    this.burn = approach(this.burn, burning ? this.throttle : 0, STEP * (burning ? 1.6 : 3));
    this.throttle = approach(this.throttle, gas, STEP * (gas > this.throttle ? 5 : 9));
    this.braking = brake > 0.02;

    // Steering: the faster the car, the less lock is useful; in a slide the wheels turn into it by themselves a little.
    const v2 = Math.max(1, vLong * vLong);
    const base = t.frontAxle - t.rearAxle;
    const useful = Math.min(t.steerLock, (base * t.gripFront * G) / v2 + PEAK_SLIP * 1.05);
    const help = vLong > 4 ? clamp(this.drift * 0.7, -0.45, 0.45) : 0;
    const want = clamp(input.steer * useful + help, -t.steerLock, t.steerLock);
    const returning = Math.abs(want) < Math.abs(this.steerAngle) || want * this.steerAngle < 0;
    const rate = t.steerSpeed * (returning ? 1.7 : 1) / (1 + Math.abs(vLong) * 0.035);
    this.steerAngle = approach(this.steerAngle, want, rate * STEP);

    // Gearbox and engine.
    const wheelRpm = (Math.abs(vLong) * 60) / (2 * Math.PI * t.wheelRadius);
    if (this.shift > 0) this.shift -= STEP;
    if (this.gear > 0 && this.shift <= 0) {
      const r = gearbox.ratios;
      const now = wheelRpm * r[this.gear - 1];
      const up = t.redlineRpm * (0.42 + 0.55 * this.throttle);
      if (now > up && this.gear < r.length) {
        this.gear++;
        this.shift = t.shiftTime;
      } else if (this.gear > 1) {
        const lower = wheelRpm * r[this.gear - 2];
        if (lower < up * (this.throttle > 0.9 ? 0.82 : 0.62)) {
          this.gear--;
          this.shift = t.shiftTime * 0.6;
        }
      }
    }
    const ratio = this.gear === -1 ? gearbox.ratios[0] * 0.95 : gearbox.ratios[this.gear - 1];
    let engineRpm = Math.max(t.idleRpm, wheelRpm * ratio);
    // Pulling away, the clutch or converter lets the engine turn faster than the wheels.
    const launch = t.idleRpm + this.throttle * t.redlineRpm * 0.42;
    if (engineRpm < launch) engineRpm = launch;
    if (burning) engineRpm = Math.max(engineRpm, t.redlineRpm * (0.5 + 0.38 * this.burn));
    let driveForce = 0;
    if (this.throttle > 0.01) {
      const power = gearbox.peakPower * DRIVELINE * powerShare(engineRpm, gearbox.peakRpm) * this.throttle * (this.shift > 0 ? 0.45 : 1);
      const wheelSpeed = (engineRpm / ratio) * ((2 * Math.PI * t.wheelRadius) / 60);
      driveForce = power / Math.max(0.5, wheelSpeed);
      if (wheelRpm * ratio > t.redlineRpm) driveForce = 0;
      if (this.gear === -1 && vLong < -7.5) driveForce = 0;
      if (this.gear === -1) driveForce = -driveForce;
    }
    const engineBrake = this.throttle < 0.05 && ground > 0.3 ? 0.055 * t.mass * G * Math.min(1, ratio / gearbox.ratios[1]) : 0;

    // Air and rolling resistance.
    if (ground > 0.05) {
      const resist = gearbox.drag * ground + (ROLLING * t.mass * G) / Math.max(1, ground);
      this.tmpF.set(-v.x * resist, 0, -v.z * resist);
      chassis.applyForce(this.tmpF);
    }

    // Tyres.
    let squeal = 0;
    let spin = 0;
    const grounded = this.vehicle.wheelInfos.filter((w) => w.isInContact).length;
    this.vehicle.wheelInfos.forEach((info, i) => {
      const w = this.wheels[i];
      w.grounded = info.isInContact;
      if (!info.isInContact || info.suspensionForce < 20) {
        w.slide = 0;
        return;
      }
      const load = Math.min(info.suspensionForce, t.mass * G);
      const hit = info.raycastResult.hitPointWorld;
      w.x = hit.x;
      w.z = hit.z;
      hit.vsub(chassis.position, this.tmpA);
      chassis.angularVelocity.cross(this.tmpA, this.tmpB);
      const vx = v.x + this.tmpB.x;
      const vz = v.z + this.tmpB.z;
      const dir = yaw + (w.front ? this.steerAngle : 0);
      const s = Math.sin(dir);
      const c = Math.cos(dir);
      const along = vx * s + vz * c;
      const across = vx * c - vz * s;
      const slip = Math.hypot(along, across);
      const limit = (w.front ? t.gripFront : t.gripRear) * load;
      const share = load / G; // mass this tyre is carrying
      const stop = share / STEP; // force that would cancel 1 m/s in one step

      const driven = w.front === (t.drive === 'front');
      let fAlong = driven ? driveForce / 2 : 0;
      const wantBrake = brake * t.brakeG * load + (driven ? engineBrake / 2 : 0);
      let fAcross: number;
      let slide = 0;
      w.surface = along;

      if (burning) {
        // The wheels that do not drive hold the car while the driven ones spin.
        const f = driven ? 0 : Math.min(limit, slip * stop * 0.5);
        fAlong = slip > 1e-4 ? (-along / slip) * f : 0;
        fAcross = slip > 1e-4 ? (-across / slip) * f : 0;
        w.surface = driven ? 3 + this.burn * 15 : 0;
        slide = driven ? this.burn : 0;
      } else if (input.handbrake && !w.front) {
        // Locked wheel: drags straight against wherever it is sliding.
        const f = Math.min(limit * 0.72, slip * stop * 0.5);
        fAlong = slip > 1e-4 ? (-along / slip) * f : 0;
        fAcross = slip > 1e-4 ? (-across / slip) * f : 0;
        w.surface = 0;
        slide = clamp((slip - 1.5) / 5, 0, 1);
      } else {
        fAlong -= Math.sign(along) * Math.min(wantBrake, Math.abs(along) * stop * 0.4);
        if (Math.abs(fAlong) > limit * 0.96) {
          // Traction control and ABS on a road car are gentle: some wheelspin and chirp gets through.
          const over = Math.abs(fAlong) / limit;
          fAlong = Math.sign(fAlong) * limit * 0.93;
          const caught = driven && driveForce !== 0 ? Math.max(0.1, Math.exp(-this.spinning * 2.2)) : 0.5;
          slide = clamp((over - 1) * 1.6, 0, 0.9) * caught;
          if (driven && driveForce !== 0) {
            w.surface = along + Math.sign(driveForce) * slide * 6;
            spin = Math.max(spin, slide);
          }
        }
        const room = Math.sqrt(Math.max(0.08, 1 - (fAlong / limit) ** 2)) * limit;
        const angle = Math.atan2(Math.abs(across), Math.abs(along) + 0.6);
        // Rises to the peak, then falls off gently: that drop is what a slide feels like.
        const x = angle / PEAK_SLIP;
        const curve = x < 1 ? Math.sin((Math.PI / 2) * Math.min(1, x * (1.25 - 0.25 * x))) : 1 - 0.2 * Math.min(1, (x - 1) / 3.5);
        fAcross = -Math.sign(across) * Math.min(room * curve, Math.abs(across) * stop * 0.45);
        slide = Math.max(slide, clamp((angle - PEAK_SLIP * 1.15) / 0.3, 0, 1) * clamp((slip - 3) / 4, 0, 1));
      }
      w.slide += (slide - w.slide) * (burning ? 0.05 : 0.2);
      squeal = Math.max(squeal, w.slide * clamp(load / (t.mass * G * 0.2), 0.3, 1));

      this.tmpF.set(fAlong * s + fAcross * c, 0, fAlong * c - fAcross * s);
      // Raising the point where the force acts makes the body lean less than a real one would.
      this.tmpA.y *= t.bodyRoll;
      chassis.applyForce(this.tmpF, this.tmpA);
    });
    this.squeal = squeal;
    this.spinning = spin > 0 ? this.spinning + STEP : Math.max(0, this.spinning - STEP * 0.5);
    engineRpm += spin * 1400;
    this.rpm += (Math.min(engineRpm, t.redlineRpm * 1.02) - this.rpm) * (this.shift > 0 ? 0.035 : 0.12);

    // Stability aid: calms the spin unless the driver asked for one.
    if (grounded > 1) {
      const wy = chassis.angularVelocity.y;
      const wanted = (vLong * Math.tan(this.steerAngle)) / base;
      const excess = Math.abs(wy) > Math.abs(wanted) || wy * wanted < 0 ? wy - wanted : 0;
      const gain = input.handbrake ? 0.35 : ground > 3 ? 1.7 : 0;
      chassis.torque.y -= excess * gain * this.inertiaLat;
    }

    // Anti-roll bar.
    if (t.antiRoll > 0) {
      q.vmult(CANNON.Vec3.UNIT_X, this.tmpA);
      const rate = chassis.angularVelocity.dot(this.fwd);
      const push = -t.mass * (t.antiRoll * this.tmpA.y + t.antiRoll * 0.08 * rate);
      chassis.torque.x += this.fwd.x * push;
      chassis.torque.z += this.fwd.z * push;
    }

    // Standing still on the pedals or with nobody pushing: hold the car.
    if (ground < 0.25 && this.throttle < 0.02) {
      v.x *= 0.8;
      v.z *= 0.8;
      chassis.angularVelocity.y *= 0.8;
    }

    // Upside down or on its side: put it back on its wheels.
    q.vmult(CANNON.Vec3.UNIT_Y, this.tmpA);
    this.flipped = this.tmpA.y < 0.45 && ground < 3 ? this.flipped + STEP : 0;
    if (this.flipped > 1.2 || chassis.position.y < this.roadY - 1 || !Number.isFinite(chassis.position.x)) this.upright(yaw);
  }

  private upright(yaw: number): void {
    const c = this.chassis;
    this.flipped = 0;
    c.position.y = this.roadY + this.t.comHeight + 0.15;
    c.quaternion.setFromEuler(0, yaw, 0);
    c.velocity.set(0, 0, 0);
    c.angularVelocity.set(0, 0, 0);
  }

  private publish(alpha: number): void {
    const { chassis, t } = this;
    this.prevQuat.slerp(chassis.quaternion, alpha, this.quaternion);
    this.prevPos.lerp(chassis.position, alpha, this.position);
    this.tmpA.set(0, -t.comHeight, 0);
    this.quaternion.vmult(this.tmpA, this.tmpB);
    this.position.vadd(this.tmpB, this.position);
    this.quaternion.vmult(CANNON.Vec3.UNIT_Z, this.fwd);
    this.yaw = Math.atan2(this.fwd.x, this.fwd.z);
    this.vehicle.wheelInfos.forEach((info, i) => {
      const len = info.isInContact ? info.suspensionLength : this.restLen;
      this.wheels[i].lift = clamp(info.chassisConnectionPointLocal.y - len - (t.wheelRadius - t.comHeight), -0.12, 0.14);
    });
  }
}
