import * as THREE from 'three';
import type { QualityPreset } from '../types/scene';
import type { StreetYardHandle } from './streetAndYard';

export interface DayNightContext {
  minutes: number;
  quality: QualityPreset;
  isLowPolish: boolean;
  isHdrActive: boolean;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  ambLight: THREE.AmbientLight;
  fillLight: THREE.DirectionalLight;
  fog: THREE.Fog;
  scene: THREE.Scene;
  skyMesh: THREE.Mesh;
  mats: Record<string, THREE.Material>;
  streetYard: StreetYardHandle | null;
}

export interface DayNightResult {
  envBase: number;
  hemiBase: number;
  ambBase: number;
  fillBase: number;
  sunBase: number;
  nightFactor: number;
  sunDir: THREE.Vector3;
}

interface LightKeyframe {
  min: number;
  bg: number;
  fog: number;
  skyTint: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  ambColor: number;
  ambIntensity: number;
  fillColor: number;
  fillIntensity: number;
  envIntensity: number;
  hdrBgIntensity: number;
  nightFactor: number;
}

const KEYFRAMES: LightKeyframe[] = [
  {
    min: 0, // 00:00 Midnight
    bg: 0x070d1a,
    fog: 0x091120,
    skyTint: 0x10182b,
    sunColor: 0x6282b8,
    sunIntensity: 0.24,
    hemiSky: 0x1b2b48,
    hemiGround: 0x0d131d,
    hemiIntensity: 0.16,
    ambColor: 0x9db4dc,
    ambIntensity: 0.08,
    fillColor: 0x2f4368,
    fillIntensity: 0.12,
    envIntensity: 0.18,
    hdrBgIntensity: 0.09,
    nightFactor: 1.0,
  },
  {
    min: 330, // 05:30 Pre-dawn
    bg: 0x1b2644,
    fog: 0x232f4d,
    skyTint: 0x3b4870,
    sunColor: 0xe68b5a,
    sunIntensity: 0.28,
    hemiSky: 0x3d4d75,
    hemiGround: 0x232833,
    hemiIntensity: 0.22,
    ambColor: 0xbcc8e8,
    ambIntensity: 0.08,
    fillColor: 0x5c6f9c,
    fillIntensity: 0.14,
    envIntensity: 0.24,
    hdrBgIntensity: 0.22,
    nightFactor: 0.78,
  },
  {
    min: 405, // 06:45 Dawn / Sunrise
    bg: 0xd4b69e,
    fog: 0xdfc1a8,
    skyTint: 0xffd7b8,
    sunColor: 0xffc688,
    sunIntensity: 1.0,
    hemiSky: 0xbcd4f0,
    hemiGround: 0x7b7162,
    hemiIntensity: 0.34,
    ambColor: 0xfff0dc,
    ambIntensity: 0.09,
    fillColor: 0xbad0f0,
    fillIntensity: 0.18,
    envIntensity: 0.38,
    hdrBgIntensity: 0.62,
    nightFactor: 0.12,
  },
  {
    min: 510, // 08:30 Morning
    bg: 0xc8dcf0,
    fog: 0xd4e3f0,
    skyTint: 0xfffaf2,
    sunColor: 0xffeed0,
    sunIntensity: 1.38,
    hemiSky: 0xc9e0ff,
    hemiGround: 0x877f6b,
    hemiIntensity: 0.4,
    ambColor: 0xffffff,
    ambIntensity: 0.09,
    fillColor: 0xcfe2ff,
    fillIntensity: 0.22,
    envIntensity: 0.48,
    hdrBgIntensity: 0.86,
    nightFactor: 0.0,
  },
  {
    min: 750, // 12:30 Midday (Crisp white)
    bg: 0xd3e6f7,
    fog: 0xdceaf6,
    skyTint: 0xffffff,
    sunColor: 0xfff7ea,
    sunIntensity: 1.52,
    hemiSky: 0xd3e6ff,
    hemiGround: 0x8d8572,
    hemiIntensity: 0.43,
    ambColor: 0xffffff,
    ambIntensity: 0.09,
    fillColor: 0xd7e7ff,
    fillIntensity: 0.24,
    envIntensity: 0.5,
    hdrBgIntensity: 0.9,
    nightFactor: 0.0,
  },
  {
    min: 990, // 16:30 Afternoon
    bg: 0xcbdcf0,
    fog: 0xd6e1ee,
    skyTint: 0xfff4e6,
    sunColor: 0xffebd0,
    sunIntensity: 1.34,
    hemiSky: 0xc7dcf7,
    hemiGround: 0x847a68,
    hemiIntensity: 0.39,
    ambColor: 0xffffff,
    ambIntensity: 0.09,
    fillColor: 0xc7daf8,
    fillIntensity: 0.21,
    envIntensity: 0.46,
    hdrBgIntensity: 0.82,
    nightFactor: 0.0,
  },
  {
    min: 1095, // 18:15 Sunset orange (>18:00)
    bg: 0xd47d4e,
    fog: 0xc8744a,
    skyTint: 0xff9b62,
    sunColor: 0xff7a36,
    sunIntensity: 0.82,
    hemiSky: 0xd68964,
    hemiGround: 0x524036,
    hemiIntensity: 0.3,
    ambColor: 0xffc8a4,
    ambIntensity: 0.085,
    fillColor: 0x8f90b8,
    fillIntensity: 0.17,
    envIntensity: 0.33,
    hdrBgIntensity: 0.44,
    nightFactor: 0.28,
  },
  {
    min: 1185, // 19:45 Dusk twilight
    bg: 0x1d2744,
    fog: 0x1e2844,
    skyTint: 0x3b486e,
    sunColor: 0x7a8ec2,
    sunIntensity: 0.3,
    hemiSky: 0x364468,
    hemiGround: 0x1b202b,
    hemiIntensity: 0.21,
    ambColor: 0xaabbe0,
    ambIntensity: 0.08,
    fillColor: 0x485b86,
    fillIntensity: 0.14,
    envIntensity: 0.22,
    hdrBgIntensity: 0.16,
    nightFactor: 0.82,
  },
  {
    min: 1230, // 20:30 Night (>20:00)
    bg: 0x070d1a,
    fog: 0x091120,
    skyTint: 0x10182b,
    sunColor: 0x6282b8,
    sunIntensity: 0.24,
    hemiSky: 0x1b2b48,
    hemiGround: 0x0d131d,
    hemiIntensity: 0.16,
    ambColor: 0x9db4dc,
    ambIntensity: 0.08,
    fillColor: 0x2f4368,
    fillIntensity: 0.12,
    envIntensity: 0.18,
    hdrBgIntensity: 0.09,
    nightFactor: 1.0,
  },
  {
    min: 1440, // 24:00 Wrap
    bg: 0x070d1a,
    fog: 0x091120,
    skyTint: 0x10182b,
    sunColor: 0x6282b8,
    sunIntensity: 0.24,
    hemiSky: 0x1b2b48,
    hemiGround: 0x0d131d,
    hemiIntensity: 0.16,
    ambColor: 0x9db4dc,
    ambIntensity: 0.08,
    fillColor: 0x2f4368,
    fillIntensity: 0.12,
    envIntensity: 0.18,
    hdrBgIntensity: 0.09,
    nightFactor: 1.0,
  },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function createRadialGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0.0, 'rgba(255, 250, 228, 0.92)');
  grad.addColorStop(0.18, 'rgba(255, 224, 152, 0.56)');
  grad.addColorStop(0.45, 'rgba(255, 185, 102, 0.18)');
  grad.addColorStop(1.0, 'rgba(255, 160, 80, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMoonTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d')!;
  g.clearRect(0, 0, 128, 128);
  g.save();
  g.beginPath();
  g.arc(64, 64, 52, 0, Math.PI * 2);
  g.clip();
  const base = g.createRadialGradient(48, 48, 6, 64, 64, 54);
  base.addColorStop(0, '#f8fbff');
  base.addColorStop(0.65, '#dfe8f7');
  base.addColorStop(1, '#b6c6de');
  g.fillStyle = base;
  g.fillRect(0, 0, 128, 128);
  // Subtle lunar maria craters
  g.fillStyle = 'rgba(130, 150, 182, 0.28)';
  g.beginPath();
  g.arc(46, 54, 14, 0, Math.PI * 2);
  g.arc(76, 44, 9, 0, Math.PI * 2);
  g.arc(68, 78, 12, 0, Math.PI * 2);
  g.fill();
  g.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class DayNightController {
  private lastShadowSlot = -1;
  private lastNightEmissive = -1;
  private colorA = new THREE.Color();
  private colorB = new THREE.Color();
  private sunDir = new THREE.Vector3(70, 96, 41).normalize();
  private visualSunDir = new THREE.Vector3(70, 96, 41).normalize();
  private moonDir = new THREE.Vector3(-0.34, 0.82, 0.46).normalize();

  private celestialGroup: THREE.Group | null = null;
  private sunDisc: THREE.Mesh | null = null;
  private sunDiscMat: THREE.MeshBasicMaterial | null = null;
  private sunHalo: THREE.Mesh | null = null;
  private sunHaloMat: THREE.MeshBasicMaterial | null = null;
  private moonDisc: THREE.Mesh | null = null;
  private moonDiscMat: THREE.MeshBasicMaterial | null = null;
  private starsPoints: THREE.Points | null = null;
  private starsMat: THREE.PointsMaterial | null = null;
  private celestialDisposables: Array<{ dispose: () => void }> = [];

  public resetShadowSchedule(): void {
    this.lastShadowSlot = -1;
  }

  private ensureCelestial(scene: THREE.Scene): void {
    if (this.celestialGroup) return;
    const grp = new THREE.Group();
    grp.name = 'daynight_celestial_sky';

    const glowTex = createRadialGlowTexture();
    const moonTex = createMoonTexture();

    const sunCoreGeo = new THREE.CircleGeometry(1, 24);
    const sunCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfff6dc,
      transparent: true,
      opacity: 1,
      fog: false,
      depthWrite: false,
    });
    const sunCore = new THREE.Mesh(sunCoreGeo, sunCoreMat);
    sunCore.frustumCulled = false;
    sunCore.renderOrder = -1;

    const haloGeo = new THREE.PlaneGeometry(1, 1);
    const haloMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xffdf9e,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      fog: false,
      depthWrite: false,
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.frustumCulled = false;
    halo.renderOrder = -1;

    const moonGeo = new THREE.PlaneGeometry(1, 1);
    const moonMat = new THREE.MeshBasicMaterial({
      map: moonTex,
      color: 0xedf4ff,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    const moon = new THREE.Mesh(moonGeo, moonMat);
    moon.frustumCulled = false;
    moon.renderOrder = -1;

    // Lightweight unit-sphere star dome (150 subtle stars, zero texture/shadow cost)
    const starCount = 150;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      // Deterministic Fibonacci-like distribution over upper hemisphere
      const u = (i + 0.5) / starCount;
      const y = 0.08 + u * 0.9;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = i * 2.39996323;
      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(theta) * r;
    }
    const starsGeo = new THREE.BufferGeometry();
    starsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const starsMat = new THREE.PointsMaterial({
      color: 0xdbeafe,
      size: 1.7,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    const stars = new THREE.Points(starsGeo, starsMat);
    stars.frustumCulled = false;
    stars.renderOrder = -1;

    grp.add(stars, halo, sunCore, moon);
    scene.add(grp);

    this.celestialGroup = grp;
    this.sunDisc = sunCore;
    this.sunDiscMat = sunCoreMat;
    this.sunHalo = halo;
    this.sunHaloMat = haloMat;
    this.moonDisc = moon;
    this.moonDiscMat = moonMat;
    this.starsPoints = stars;
    this.starsMat = starsMat;
    this.celestialDisposables.push(glowTex, moonTex, sunCoreGeo, sunCoreMat, haloGeo, haloMat, moonGeo, moonMat, starsGeo, starsMat);
  }

  public update(ctx: DayNightContext, forceShadow = false): DayNightResult {
    const minutes = ((ctx.minutes % 1440) + 1440) % 1440;
    this.ensureCelestial(ctx.scene);

    let idx = 0;
    while (idx < KEYFRAMES.length - 2 && minutes > KEYFRAMES[idx + 1].min) {
      idx++;
    }
    const k0 = KEYFRAMES[idx];
    const k1 = KEYFRAMES[idx + 1];
    const span = Math.max(1, k1.min - k0.min);
    const t = Math.max(0, Math.min(1, (minutes - k0.min) / span));

    const lerpColorInto = (target: THREE.Color, hexA: number, hexB: number) => {
      this.colorA.setHex(hexA);
      this.colorB.setHex(hexB);
      target.copy(this.colorA).lerp(this.colorB, t);
    };

    // Sky / background / fog
    lerpColorInto(ctx.fog.color, k0.fog, k1.fog);
    if (!ctx.isHdrActive) {
      if (!(ctx.scene.background instanceof THREE.Color)) {
        ctx.scene.background = new THREE.Color();
      }
      lerpColorInto(ctx.scene.background, k0.bg, k1.bg);
      const skyMat = ctx.skyMesh.material as THREE.MeshBasicMaterial;
      lerpColorInto(skyMat.color, k0.skyTint, k1.skyTint);
    } else {
      ctx.scene.backgroundIntensity = lerp(k0.hdrBgIntensity, k1.hdrBgIntensity, t);
    }

    // Light colors
    lerpColorInto(ctx.sunLight.color, k0.sunColor, k1.sunColor);
    lerpColorInto(ctx.hemiLight.color, k0.hemiSky, k1.hemiSky);
    lerpColorInto(ctx.hemiLight.groundColor, k0.hemiGround, k1.hemiGround);
    lerpColorInto(ctx.ambLight.color, k0.ambColor, k1.ambColor);
    lerpColorInto(ctx.fillLight.color, k0.fillColor, k1.fillColor);

    const sunBase = lerp(k0.sunIntensity, k1.sunIntensity, t);
    const hemiBase = lerp(k0.hemiIntensity, k1.hemiIntensity, t);
    const ambBase = lerp(k0.ambIntensity, k1.ambIntensity, t);
    const fillBase = lerp(k0.fillIntensity, k1.fillIntensity, t);
    const envBase = lerp(k0.envIntensity, k1.envIntensity, t);
    const nightFactor = lerp(k0.nightFactor, k1.nightFactor, t);

    // Sun azimuth/elevation arc (05:45..19:45)
    let sunVisibility = 0;
    if (minutes >= 345 && minutes <= 1185) {
      const dayT = (minutes - 345) / (1185 - 345); // 0..1 across dawn..dusk
      const arc = Math.sin(dayT * Math.PI);
      const lightElevRad = THREE.MathUtils.degToRad(14 + arc * 50);
      const visualElevRad = THREE.MathUtils.degToRad(1.5 + arc * 62.5);
      const azimRad = THREE.MathUtils.degToRad(LerpAngleDeg(68, -68, dayT));

      const cosLight = Math.cos(lightElevRad);
      this.sunDir.set(Math.sin(azimRad) * cosLight, Math.sin(lightElevRad), Math.cos(azimRad) * cosLight).normalize();

      const cosVis = Math.cos(visualElevRad);
      this.visualSunDir
        .set(Math.sin(azimRad) * cosVis, Math.sin(visualElevRad), Math.cos(azimRad) * cosVis)
        .normalize();
      sunVisibility = Math.min(1, Math.min(dayT / 0.08, (1 - dayT) / 0.08));
    } else {
      // Steady moonlight vector
      this.sunDir.set(-0.34, 0.82, 0.46).normalize();
    }

    // Update visible Sun, Halo, Moon & Stars centered at sky dome XZ inside camera.far
    if (this.celestialGroup && this.sunDisc && this.sunHalo && this.moonDisc && this.starsPoints) {
      const skyRadius = Math.max(120, ctx.fog.far * 0.78);
      this.celestialGroup.position.set(ctx.skyMesh.position.x, 0, ctx.skyMesh.position.z);

      const showSun = sunVisibility > 0.01;
      this.sunDisc.visible = showSun;
      this.sunHalo.visible = showSun;
      if (showSun) {
        const sx = this.visualSunDir.x * skyRadius;
        const sy = this.visualSunDir.y * skyRadius;
        const sz = this.visualSunDir.z * skyRadius;
        const sunRadius = skyRadius * 0.042;
        const haloSize = skyRadius * 0.24;

        this.sunDisc.position.set(sx, sy, sz);
        this.sunDisc.scale.setScalar(sunRadius);
        this.sunDisc.lookAt(ctx.skyMesh.position.x, 1.5, ctx.skyMesh.position.z);

        this.sunHalo.position.set(sx * 1.005, sy * 1.005, sz * 1.005);
        this.sunHalo.scale.setScalar(haloSize);
        this.sunHalo.lookAt(ctx.skyMesh.position.x, 1.5, ctx.skyMesh.position.z);

        // Warm golden tint near sunrise/sunset, crisp warm-white at midday
        const warmth = THREE.MathUtils.clamp(1 - this.visualSunDir.y * 1.55, 0, 1);
        this.colorA.setHex(0xfff7e2);
        this.colorB.setHex(0xff9444);
        this.sunDiscMat!.color.copy(this.colorA).lerp(this.colorB, warmth);
        this.sunDiscMat!.opacity = sunVisibility;

        this.colorA.setHex(0xffe19e);
        this.colorB.setHex(0xff7d3a);
        this.sunHaloMat!.color.copy(this.colorA).lerp(this.colorB, warmth);
        this.sunHaloMat!.opacity = (ctx.isHdrActive ? 0.45 : 0.72) * sunVisibility;
      }

      // Night Moon arc (19:30..06:00)
      const nightMin = minutes >= 1170 ? minutes - 1170 : minutes <= 360 ? minutes + (1440 - 1170) : -1;
      const nightSpan = 1440 - 1170 + 360; // 630 mins
      const showMoon = nightMin >= 0 && nightFactor > 0.12;
      this.moonDisc.visible = showMoon;
      if (showMoon) {
        const mT = Math.max(0, Math.min(1, nightMin / nightSpan));
        const mElev = THREE.MathUtils.degToRad(10 + Math.sin(mT * Math.PI) * 46);
        const mAzim = THREE.MathUtils.degToRad(LerpAngleDeg(-52, 52, mT));
        const cosM = Math.cos(mElev);
        this.moonDir.set(Math.sin(mAzim) * cosM, Math.sin(mElev), Math.cos(mAzim) * cosM).normalize();
        this.moonDisc.position.set(this.moonDir.x * skyRadius, this.moonDir.y * skyRadius, this.moonDir.z * skyRadius);
        this.moonDisc.scale.setScalar(skyRadius * 0.068);
        this.moonDisc.lookAt(ctx.skyMesh.position.x, 1.5, ctx.skyMesh.position.z);
        this.moonDiscMat!.opacity = Math.min(1, nightFactor * 1.15);
      }

      const showStars = nightFactor > 0.25 && !ctx.isHdrActive;
      this.starsPoints.visible = showStars;
      if (showStars) {
        this.starsPoints.scale.setScalar(skyRadius * 1.04);
        this.starsMat!.opacity = Math.min(0.85, (nightFactor - 0.25) / 0.65);
      }
    }

    // Low quality rule: do NOT update shadow map direction from clock progression
    // Medium/High rule: update sun shadow direction only once every 10 game minutes
    if (ctx.quality !== 'low') {
      const shadowSlot = Math.floor(minutes / 10);
      if (forceShadow || shadowSlot !== this.lastShadowSlot) {
        this.lastShadowSlot = shadowSlot;
        ctx.sunLight.position.copy(this.sunDir).multiplyScalar(125);
        ctx.sunLight.target.position.set(0, 0, 0);
        ctx.sunLight.target.updateMatrixWorld();
      }
    }

    // Night streetlamps & glowing windows (throttled on material dirty changes)
    if (Math.abs(nightFactor - this.lastNightEmissive) > 0.025 || forceShadow) {
      this.lastNightEmissive = nightFactor;
      ctx.streetYard?.setNightLevel?.(nightFactor);

      const lampWarm = ctx.mats.lampWarm as THREE.MeshStandardMaterial | undefined;
      if (lampWarm) {
        lampWarm.emissiveIntensity = 0.7 + nightFactor * 1.45;
      }
      const glassMat = ctx.mats.glass as THREE.MeshPhysicalMaterial | undefined;
      if (glassMat) {
        glassMat.emissive.setHex(0xffd28a);
        glassMat.emissiveIntensity = nightFactor * 0.42;
      }
      const blueGlassMat = ctx.mats.blueGlass as THREE.MeshPhysicalMaterial | undefined;
      if (blueGlassMat) {
        blueGlassMat.emissive.setHex(0xffcf80);
        blueGlassMat.emissiveIntensity = nightFactor * 0.34;
      }
    }

    return {
      envBase,
      hemiBase,
      ambBase,
      fillBase,
      sunBase,
      nightFactor,
      sunDir: this.sunDir,
    };
  }

  public dispose(): void {
    if (this.celestialGroup) {
      this.celestialGroup.removeFromParent();
      this.celestialGroup = null;
    }
    this.celestialDisposables.forEach((d) => d.dispose());
    this.celestialDisposables = [];
    this.sunDisc = null;
    this.sunDiscMat = null;
    this.sunHalo = null;
    this.sunHaloMat = null;
    this.moonDisc = null;
    this.moonDiscMat = null;
    this.starsPoints = null;
    this.starsMat = null;
  }
}

function LerpAngleDeg(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
