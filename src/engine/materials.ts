import * as THREE from 'three';
import { isTouchDevice } from './deviceTier';
import { createTextureBundle, type PbrMapSet, type TextureBundle } from './pbrTextures';
import { PbrTextureManager } from './textures';
import type { QualityPreset } from '../types/scene';

export interface MaterialLibrary {
  mats: Record<string, THREE.Material>;
  textures: TextureBundle;
  setAnisotropy: (level: number) => void;
  setQuality: (quality: QualityPreset, anisotropy: number, isIndoors?: boolean) => void;
  setLocationHint: (isIndoors: boolean) => void;
  tickTextureUploads: (renderer: THREE.WebGLRenderer, maxPerFrame?: number) => void;
  preloadAll: (
    renderer: THREE.WebGLRenderer,
    onProgress?: (loaded: number, total: number) => void,
  ) => Promise<void>;
  dispose: () => void;
}

/**
 * Adds a subtle, realistic 1.20m washable lower dado panel + chair-rail trim
 * aligned to every school floor (L1 = 0.75m, FH = 3.50m) without extra geometry.
 */
function applyWashableDado(
  mat: THREE.MeshStandardMaterial,
  panelTintHex: number,
  trimHex: number,
  cacheKey: string,
): void {
  const dadoTint = new THREE.Color(panelTintHex);
  const dadoTrim = new THREE.Color(trimHex);
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDadoTint = { value: dadoTint };
    shader.uniforms.uDadoTrim = { value: dadoTrim };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vDadoWorldY;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvDadoWorldY = (modelMatrix * vec4(transformed, 1.0)).y;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vDadoWorldY;\nuniform vec3 uDadoTint;\nuniform vec3 uDadoTrim;',
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float dadoH = mod(max(0.0, vDadoWorldY - 0.75), 3.5);
        float inDado = 1.0 - smoothstep(1.185, 1.198, dadoH);
        float inTrim = smoothstep(1.182, 1.190, dadoH) * (1.0 - smoothstep(1.212, 1.222, dadoH));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uDadoTint, inDado);
        diffuseColor.rgb = mix(diffuseColor.rgb, uDadoTrim, inTrim * 0.8);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.76, inDado);`,
      );
  };
}

export function createMaterialLibrary(
  anisotropy: number,
  isSoftwareGl: boolean,
  quality: QualityPreset = 'low',
): MaterialLibrary {
  const tb = performance.now();
  const textures = createTextureBundle(anisotropy, isTouchDevice() ? 0.5 : 1);
  performance.measure('kt:drawn', { start: tb, end: performance.now() });
  const { sets } = textures;
  const externalPbr = new PbrTextureManager(quality, anisotropy);

  function pbr(
    key: string,
    opts: {
      roughness?: number;
      metalness?: number;
      normalScale?: number;
      envMapIntensity?: number;
      side?: THREE.Side;
      transparent?: boolean;
      alphaTest?: number;
      polygonOffset?: boolean;
      polygonOffsetFactor?: number;
    } = {},
  ): THREE.MeshStandardMaterial {
    const set: PbrMapSet | undefined = sets[key];
    const mat = new THREE.MeshStandardMaterial({
      map: set?.map ?? null,
      normalMap: set?.normalMap ?? null,
      normalScale: new THREE.Vector2(opts.normalScale ?? 0.65, opts.normalScale ?? 0.65),
      roughnessMap: set?.roughnessMap ?? null,
      roughness: set?.roughnessMap ? 1.0 : (opts.roughness ?? 0.8),
      metalness: opts.metalness ?? 0.02,
      envMapIntensity: opts.envMapIntensity ?? 0.75,
      side: opts.side ?? THREE.FrontSide,
      transparent: opts.transparent ?? false,
      alphaTest: opts.alphaTest ?? 0,
    });
    if (opts.polygonOffset) {
      const f = opts.polygonOffsetFactor ?? -1;
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = f;
      mat.polygonOffsetUnits = f;
    }
    return mat;
  }

  const mats: Record<string, THREE.Material> = {
    plaster: pbr('plaster', { normalScale: 0.52, envMapIntensity: 0.45 }),
    terracotta: pbr('terracotta', { normalScale: 0.58, envMapIntensity: 0.5 }),
    facadeGrey: pbr('facadeGrey', { normalScale: 0.58, envMapIntensity: 0.48 }),
    facadeTile: pbr('facadeTile', { metalness: 0.14, normalScale: 0.85, envMapIntensity: 0.9 }),
    cladding: pbr('cladding', { metalness: 0.18, normalScale: 0.7, envMapIntensity: 0.55 }),
    plinth: pbr('plinth', { metalness: 0.08, normalScale: 0.75, envMapIntensity: 0.65 }),
    paving: pbr('paving', { normalScale: 0.85, envMapIntensity: 0.4 }),
    pavingRed: pbr('pavingRed', { normalScale: 0.85, envMapIntensity: 0.45, polygonOffset: true }),
    marbleSteps: pbr('marbleSteps', { metalness: 0.05, normalScale: 0.45, envMapIntensity: 0.95 }),
    solar: pbr('solar', { metalness: 0.35, normalScale: 0.6, envMapIntensity: 1.4 }),
    roof: pbr('roof', { metalness: 0.42, normalScale: 0.85, envMapIntensity: 0.95 }),
    grass: pbr('grass', { normalScale: 0.7, envMapIntensity: 0.32 }),
    asphalt: pbr('asphalt', { normalScale: 0.85, envMapIntensity: 0.35 }),
    field: pbr('field', { normalScale: 0.55, envMapIntensity: 0.38, polygonOffset: true, polygonOffsetFactor: -2 }),
    pitchMesh: pbr('pitchMesh', {
      roughness: 0.55,
      metalness: 0.4,
      transparent: true,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
    }),
    concrete: pbr('concrete', { normalScale: 0.65, envMapIntensity: 0.4 }),
    wood: pbr('wood', { normalScale: 0.55, envMapIntensity: 0.55 }),
    hedge: pbr('hedge', { normalScale: 0.9, envMapIntensity: 0.3 }),
    flowers: pbr('flowers', { normalScale: 0.8, envMapIntensity: 0.35 }),
    winFake: pbr('winFake', { roughness: 0.18, metalness: 0.12, envMapIntensity: 1.1 }),

    corTile: pbr('corTile', { normalScale: 0.35, envMapIntensity: 0.95 }),
    atriumFloor: pbr('atriumFloor', { normalScale: 0.35, envMapIntensity: 1.05, polygonOffset: true }),
    canteenFloor: pbr('canteenFloor', { normalScale: 0.3, envMapIntensity: 1.1 }),
    floorRoom: pbr('floorRoom', { normalScale: 0.4, envMapIntensity: 0.65 }),
    corWall: pbr('corWall', { normalScale: 0.25, envMapIntensity: 0.45 }),
    intWall: pbr('intWall', { normalScale: 0.25, envMapIntensity: 0.42 }),
    ceiling: pbr('ceiling', { envMapIntensity: 0.35 }),
    desk: pbr('desk', { normalScale: 0.35, envMapIntensity: 0.5 }),
    board: pbr('board', { envMapIntensity: 0.7 }),
    gymFloor: pbr('gymFloor', { normalScale: 0.35, envMapIntensity: 0.85 }),
    court: pbr('court', { envMapIntensity: 0.85, polygonOffset: true }),
    hoopBoard: pbr('hoopBoard', { roughness: 0.25, envMapIntensity: 0.8 }),
    curtain: pbr('curtain', { envMapIntensity: 0.3 }),
    certs: pbr('certs', { roughness: 0.38, metalness: 0.15, envMapIntensity: 0.75 }),
    atriumFascia: pbr('atriumFascia', { roughness: 0.48, metalness: 0.18, envMapIntensity: 0.7 }),
    atriumFasciaR: pbr('atriumFasciaR', { roughness: 0.48, metalness: 0.18, envMapIntensity: 0.7 }),
    atriumSignL: pbr('atriumSignL', { roughness: 0.35, transparent: true, alphaTest: 0.35 }),
    atriumSignR: pbr('atriumSignR', { roughness: 0.35, transparent: true, alphaTest: 0.35 }),
    facadeBannerL: pbr('facadeBannerL', { roughness: 0.48, envMapIntensity: 0.55 }),
    facadeBannerR: pbr('facadeBannerR', { roughness: 0.48, envMapIntensity: 0.55 }),
    cameraWarn: pbr('cameraWarn', { roughness: 0.35, envMapIntensity: 0.65, side: THREE.DoubleSide }),
    posters: pbr('posters', { roughness: 0.6, transparent: true, alphaTest: 0.4 }),
    clock: pbr('clock', { roughness: 0.4, transparent: true, alphaTest: 0.4 }),
    ikatM: pbr('ikatM', { roughness: 0.66, envMapIntensity: 0.4 }),
    ikatB: pbr('ikatB', { roughness: 0.66, envMapIntensity: 0.4 }),
    ikatG: pbr('ikatG', { roughness: 0.66, envMapIntensity: 0.4 }),
    flagUz: pbr('flagUz', { roughness: 0.7, side: THREE.DoubleSide }),
    flagUzH: pbr('flagUzH', { roughness: 0.68, side: THREE.DoubleSide }),
    flagSch: pbr('flagSch', { roughness: 0.7, side: THREE.DoubleSide }),
    emblem: pbr('emblem', { roughness: 0.3, metalness: 0.25, transparent: true, alphaTest: 0.35 }),
    plaqueUz: pbr('plaqueUz', { roughness: 0.26, metalness: 0.35, envMapIntensity: 0.9 }),
    plaqueEn: pbr('plaqueEn', { roughness: 0.26, metalness: 0.35, envMapIntensity: 0.9 }),
    gateSign: pbr('gateSign', { roughness: 0.32, metalness: 0.12, envMapIntensity: 0.85 }),
    stadiumBanner: pbr('stadiumBanner', { roughness: 0.55, side: THREE.DoubleSide }),
    doorWood: pbr('doorWood', { normalScale: 0.55, envMapIntensity: 0.55 }),
    stairTread: pbr('stairTread', { normalScale: 0.5, envMapIntensity: 0.85 }),
    evacPlan: pbr('evacPlan', { roughness: 0.25, metalness: 0.05, envMapIntensity: 0.8 }),
    noticeBoard: pbr('noticeBoard', { roughness: 0.62, metalness: 0.04, envMapIntensity: 0.45 }),
    periodicTable: pbr('periodicTable', { roughness: 0.35, metalness: 0.02, envMapIntensity: 0.5 }),
    physicsChart: pbr('physicsChart', { roughness: 0.35, metalness: 0.02, envMapIntensity: 0.5 }),
    biologyChart: pbr('biologyChart', { roughness: 0.35, metalness: 0.02, envMapIntensity: 0.5 }),
    roboticsChart: pbr('roboticsChart', { roughness: 0.35, metalness: 0.02, envMapIntensity: 0.5 }),
    ieltsChart: pbr('ieltsChart', { roughness: 0.35, metalness: 0.02, envMapIntensity: 0.5 }),
    bookshelf: pbr('bookshelf', { normalScale: 0.6, envMapIntensity: 0.45 }),
    restroomTile: pbr('restroomTile', { normalScale: 0.45, envMapIntensity: 0.95 }),
    medCross: pbr('medCross', { roughness: 0.3, envMapIntensity: 0.5 }),
    serverRack: new THREE.MeshStandardMaterial({
      map: sets.serverRack.map,
      emissiveMap: sets.serverRack.map,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.35,
      roughness: 0.35,
      metalness: 0.6,
    }),

    // Solid calibrated PBR materials (albedo capped below pure white to prevent sunlit bloom halos)
    white: new THREE.MeshStandardMaterial({ color: 0xe2e4e0, roughness: 0.64, metalness: 0.03, envMapIntensity: 0.36 }),
    whiteLine: new THREE.MeshStandardMaterial({
      color: 0xd6dadf,
      roughness: 0.86,
      metalness: 0.0,
      envMapIntensity: 0.25,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
    gymWall: new THREE.MeshStandardMaterial({ color: 0xf2f1ea, roughness: 0.82, metalness: 0.0, envMapIntensity: 0.4 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x262c32, roughness: 0.38, metalness: 0.82, envMapIntensity: 1.0 }),
    greenMetal: new THREE.MeshStandardMaterial({ color: 0x1a5c38, roughness: 0.44, metalness: 0.62, envMapIntensity: 0.8 }),
    rail: new THREE.MeshStandardMaterial({
      color: 0xc2c8ce,
      roughness: 0.22,
      metalness: 0.88,
      envMapIntensity: 1.25,
      side: THREE.DoubleSide,
    }),
    elevatorSteel: new THREE.MeshStandardMaterial({
      color: 0xb0b8c2,
      roughness: 0.26,
      metalness: 0.86,
      envMapIntensity: 1.35,
    }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd4aa48, roughness: 0.24, metalness: 0.88, envMapIntensity: 1.25 }),
    fireRed: new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.24, metalness: 0.45, envMapIntensity: 0.9 }),
    binBlue: new THREE.MeshStandardMaterial({ color: 0x1674d1, roughness: 0.38, metalness: 0.08, envMapIntensity: 0.7 }),
    lockerBlue: new THREE.MeshStandardMaterial({ color: 0x234c91, roughness: 0.42, metalness: 0.35, envMapIntensity: 0.75 }),
    lockerGrey: new THREE.MeshStandardMaterial({ color: 0xd5dce4, roughness: 0.4, metalness: 0.3, envMapIntensity: 0.7 }),
    benchWood: new THREE.MeshStandardMaterial({ color: 0xb67a42, roughness: 0.45, metalness: 0.04, envMapIntensity: 0.55 }),
    labTop: new THREE.MeshStandardMaterial({ color: 0x242a30, roughness: 0.28, metalness: 0.14, envMapIntensity: 0.85 }),
    cctvDark: new THREE.MeshStandardMaterial({ color: 0x141922, roughness: 0.08, metalness: 0.25, envMapIntensity: 1.3 }),
    blind: new THREE.MeshStandardMaterial({ color: 0xe9e6dc, roughness: 0.85, metalness: 0.0 }),
    // Distinct classroom accent wall colors
    accentBlue: new THREE.MeshStandardMaterial({ color: 0x3b6ea5, roughness: 0.84, metalness: 0.0 }),
    accentMint: new THREE.MeshStandardMaterial({ color: 0x458b74, roughness: 0.84, metalness: 0.0 }),
    accentWarm: new THREE.MeshStandardMaterial({ color: 0xc47b4e, roughness: 0.84, metalness: 0.0 }),
    accentSage: new THREE.MeshStandardMaterial({ color: 0x5c7c66, roughness: 0.84, metalness: 0.0 }),
    accentSlate: new THREE.MeshStandardMaterial({ color: 0x4b5c73, roughness: 0.84, metalness: 0.0 }),
    // Ergonomic classroom chair color variety
    chairOrange: new THREE.MeshStandardMaterial({ color: 0xd96b2b, roughness: 0.58, metalness: 0.04 }),
    chairYellow: new THREE.MeshStandardMaterial({ color: 0xd9a426, roughness: 0.58, metalness: 0.04 }),
    chairNavy: new THREE.MeshStandardMaterial({ color: 0x1d438a, roughness: 0.58, metalness: 0.04 }),
    waterBlue: new THREE.MeshPhysicalMaterial({
      color: 0x6ec3f0,
      roughness: 0.1,
      metalness: 0.02,
      clearcoat: isSoftwareGl ? 0.3 : 0.9,
      transparent: true,
      opacity: 0.66,
      envMapIntensity: 1.2,
    }),
    chairB: new THREE.MeshStandardMaterial({ color: 0x16806c, roughness: 0.68, metalness: 0.04 }), // emerald-teal chairs matching real assembly hall
    chairG: new THREE.MeshStandardMaterial({ color: 0x2d6bc4, roughness: 0.64, metalness: 0.04 }),
    lamp: new THREE.MeshStandardMaterial({
      color: 0xf8f6f0,
      emissive: 0xfff8ea,
      emissiveIntensity: 1.05,
      roughness: 0.24,
    }),
    lampWarm: new THREE.MeshStandardMaterial({
      color: 0xf8f1e0,
      emissive: 0xffe6b3,
      emissiveIntensity: 1.1,
      roughness: 0.22,
    }),
    exitSign: new THREE.MeshStandardMaterial({
      map: sets.exitSign.map,
      emissiveMap: sets.exitSign.map,
      emissive: 0x4ade80,
      emissiveIntensity: 0.95,
      roughness: 0.22,
      side: THREE.DoubleSide,
    }),
    infoScreen: new THREE.MeshStandardMaterial({
      map: sets.infoScreen.map,
      emissiveMap: sets.infoScreen.map,
      emissive: 0xffffff,
      emissiveIntensity: 0.58,
      roughness: 0.18,
    }),
    screen: new THREE.MeshStandardMaterial({
      map: sets.screen.map,
      roughness: 0.14,
      metalness: 0.12,
      envMapIntensity: 1.15,
    }),
    smartBoard: new THREE.MeshStandardMaterial({
      map: sets.smartBoard.map,
      emissiveMap: sets.smartBoard.map,
      emissive: 0xffffff,
      emissiveIntensity: 0.42,
      roughness: 0.22,
    }),
    keyboard: pbr('keyboard', { roughness: 0.52, metalness: 0.08, normalScale: 0.75, envMapIntensity: 0.58 }),
    pcFront: pbr('pcFront', { roughness: 0.36, metalness: 0.42, normalScale: 0.7, envMapIntensity: 0.85 }),
    mousePad: new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.88, metalness: 0.02, envMapIntensity: 0.25 }),
    chairPlastic: new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.46, metalness: 0.2, envMapIntensity: 0.65 }),
    amberLed: new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.95,
      roughness: 0.2,
    }),
    bigScreen: new THREE.MeshStandardMaterial({
      map: sets.bigScreen.map,
      emissiveMap: sets.bigScreen.map,
      emissive: 0xffffff,
      emissiveIntensity: 0.55,
      roughness: 0.2,
    }),
    menu: new THREE.MeshStandardMaterial({
      map: sets.menu.map,
      emissiveMap: sets.menu.map,
      emissive: 0xffffff,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    }),
    net: new THREE.MeshStandardMaterial({
      map: sets.net.map,
      transparent: true,
      alphaTest: 0.3,
      roughness: 0.8,
      side: THREE.DoubleSide,
    }),

    // Reflective blue-tinted architectural curtain-wall glass (center atrium facade)
    blueGlass: new THREE.MeshPhysicalMaterial({
      color: 0x1c65b8,
      roughness: 0.08,
      metalness: 0.12,
      clearcoat: isSoftwareGl ? 0.4 : 1.0,
      clearcoatRoughness: 0.06,
      reflectivity: 0.9,
      envMapIntensity: 0.95,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),

    // Clear architectural window glass with subtle sky reflection
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x7cb4e2,
      roughness: 0.06,
      metalness: 0.08,
      clearcoat: isSoftwareGl ? 0.35 : 0.9,
      clearcoatRoughness: 0.05,
      envMapIntensity: 0.85,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),

    chessBoard: pbr('chessBoard', { normalScale: 0.25, envMapIntensity: 0.6 }),
    naturalField: pbr('naturalField', { normalScale: 0.65, envMapIntensity: 0.35, polygonOffset: true, polygonOffsetFactor: -3 }),
    trackRed: pbr('trackRed', { normalScale: 0.75, envMapIntensity: 0.32, polygonOffset: true, polygonOffsetFactor: -1 }),
    receptionWall: pbr('receptionWall', { roughness: 0.28, metalness: 0.08, envMapIntensity: 0.85 }),
    ringCanvas: new THREE.MeshStandardMaterial({ color: 0xebeef2, roughness: 0.82, metalness: 0.02, envMapIntensity: 0.4 }),
    rubberMat: new THREE.MeshStandardMaterial({ color: 0x1e2329, roughness: 0.86, metalness: 0.04, envMapIntensity: 0.3 }),
    pingPongBlue: new THREE.MeshStandardMaterial({ color: 0x1652a8, roughness: 0.32, metalness: 0.05, envMapIntensity: 0.7 }),
    mirror: new THREE.MeshPhysicalMaterial({
      color: 0xe6f0fa,
      roughness: 0.03,
      metalness: 0.96,
      clearcoat: isSoftwareGl ? 0.2 : 1.0,
      envMapIntensity: 2.2,
    }),

    // Tempered architectural balustrade glass for 2nd-floor atrium balcony & open central stairs
    glassBalustrade: new THREE.MeshPhysicalMaterial({
      color: 0xdcf0ff,
      roughness: 0.05,
      metalness: 0.06,
      clearcoat: isSoftwareGl ? 0.3 : 0.95,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.4,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  };

  // Replace procedural logos with the user's real official Agency emblem & banner assets
  const dynamicTextures: THREE.Texture[] = [];
  if (typeof Image !== 'undefined') {
    const emblemImg = new Image();
    emblemImg.crossOrigin = 'anonymous';
    emblemImg.onload = () => {
      // 1. Clean alpha-cutout white/silver emblem for the blue glass facade & dark walls
      const cWhite = document.createElement('canvas');
      cWhite.width = 512;
      cWhite.height = 512;
      const gw = cWhite.getContext('2d');
      if (gw) {
        gw.drawImage(emblemImg, 16, 16, 480, 480);
        const imgData = gw.getImageData(0, 0, 512, 512);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          if (lum > 225) {
            d[i + 3] = 0;
          } else {
            // Crisp metallic light-blue/white relief so it stands out sharply on dark blue glass
            const strength = Math.min(1, (225 - lum) / 140);
            d[i] = 242;
            d[i + 1] = 246;
            d[i + 2] = 255;
            d[i + 3] = Math.round(strength * 255);
          }
        }
        gw.putImageData(imgData, 0, 0);
        const texW = new THREE.CanvasTexture(cWhite);
        texW.colorSpace = THREE.SRGBColorSpace;
        texW.anisotropy = anisotropy;
        dynamicTextures.push(texW);
        const emMat = mats.emblem as THREE.MeshStandardMaterial;
        emMat.map = texW;
        emMat.alphaTest = 0.15;
        emMat.needsUpdate = true;
      }

      // 2. Reception marble wall with crisp golden-bronze embossed official emblem (matching user photo)
      const cRec = document.createElement('canvas');
      cRec.width = 512;
      cRec.height = 512;
      const gr = cRec.getContext('2d');
      const baseRec = sets.receptionWall.map.image as HTMLCanvasElement | undefined;
      if (gr && baseRec) {
        gr.drawImage(baseRec, 0, 0, 512, 512);
        const cGold = document.createElement('canvas');
        cGold.width = 256;
        cGold.height = 256;
        const gg = cGold.getContext('2d');
        if (gg) {
          gg.drawImage(emblemImg, 8, 8, 240, 240);
          const id = gg.getImageData(0, 0, 256, 256);
          const p = id.data;
          for (let i = 0; i < p.length; i += 4) {
            const lum = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
            if (lum > 225) {
              p[i + 3] = 0;
            } else {
              const s = Math.min(1, (225 - lum) / 135);
              p[i] = 166;
              p[i + 1] = 136;
              p[i + 2] = 74;
              p[i + 3] = Math.round(s * 255);
            }
          }
          gg.putImageData(id, 0, 0);
          // Subtle drop shadow under gold relief emblem
          gr.shadowColor = 'rgba(20, 25, 35, 0.28)';
          gr.shadowBlur = 8;
          gr.shadowOffsetY = 4;
          gr.drawImage(cGold, 136, 46, 240, 240);
        }
        const texR = new THREE.CanvasTexture(cRec);
        texR.colorSpace = THREE.SRGBColorSpace;
        texR.anisotropy = anisotropy;
        dynamicTextures.push(texR);
        const recMat = mats.receptionWall as THREE.MeshStandardMaterial;
        recMat.map = texR;
        recMat.needsUpdate = true;
      }
    };
    emblemImg.src = '/assets/aistudio/image_62a1cd91.png';

    const bannerImg = new Image();
    bannerImg.crossOrigin = 'anonymous';
    bannerImg.onload = () => {
      // 3. Official navy Agency vertical school flag (512x1024 preserving true 1:1 logo aspect ratio — zero stretching!)
      const cFlag = document.createElement('canvas');
      cFlag.width = 512;
      cFlag.height = 1024;
      const gf = cFlag.getContext('2d');
      if (gf) {
        gf.fillStyle = '#2d377c';
        gf.fillRect(0, 0, 512, 1024);
        // Subtle woven fabric sheen
        const sheen = gf.createLinearGradient(0, 0, 512, 1024);
        sheen.addColorStop(0, 'rgba(255,255,255,0.06)');
        sheen.addColorStop(0.5, 'rgba(0,0,0,0.04)');
        sheen.addColorStop(1, 'rgba(255,255,255,0.05)');
        gf.fillStyle = sheen;
        gf.fillRect(0, 0, 512, 1024);
        // Subtle gold decorative trim bars near top & bottom
        gf.fillStyle = 'rgba(220,192,118,0.55)';
        gf.fillRect(36, 48, 440, 5);
        gf.fillRect(36, 971, 440, 5);
        // Draw square official Agency emblem + text at strict 1:1 aspect ratio
        gf.drawImage(bannerImg, 16, 256, 480, 480);
        const texB = new THREE.CanvasTexture(cFlag);
        texB.colorSpace = THREE.SRGBColorSpace;
        texB.anisotropy = anisotropy;
        dynamicTextures.push(texB);
        const fsMat = mats.flagSch as THREE.MeshStandardMaterial;
        fsMat.map = texB;
        fsMat.needsUpdate = true;
      }

      // Wide banner composition using the official logo at true 1:1 aspect ratio
      const cBan = document.createElement('canvas');
      cBan.width = 512;
      cBan.height = 256;
      const gb = cBan.getContext('2d');
      if (gb) {
        gb.fillStyle = '#2d377c';
        gb.fillRect(0, 0, 512, 256);
        gb.drawImage(bannerImg, 128, 0, 256, 256);
        const texBan = new THREE.CanvasTexture(cBan);
        texBan.colorSpace = THREE.SRGBColorSpace;
        texBan.anisotropy = anisotropy;
        dynamicTextures.push(texBan);
        const sbMat = mats.stadiumBanner as THREE.MeshStandardMaterial;
        sbMat.map = texBan;
        sbMat.needsUpdate = true;
      }
    };
    bannerImg.src = '/assets/aistudio/image_21f5601b.png';
  }

  // --- Stage 1: Bind real CC0 Poly Haven PBR texture sets (with procedural canvas fallbacks) ---
  // Interior painted plaster walls with 1.20m washable lower panel
  const corWallMat = mats.corWall as THREE.MeshStandardMaterial;
  const intWallMat = mats.intWall as THREE.MeshStandardMaterial;
  applyWashableDado(corWallMat, 0xd8e0e8, 0xb8c2cc, 'kasbi-dado-corridor');
  applyWashableDado(intWallMat, 0xe4e2d8, 0xc7c3b6, 'kasbi-dado-classroom');
  externalPbr.bindMaterial('plaster', corWallMat, {
    tileMeters: 1.8,
    tintHex: 0xf6f4ee,
    roughness: 0.9,
    normalScale: 0.32,
    aoMapIntensity: 0.5,
    envMapIntensity: 0.28,
  });
  externalPbr.bindMaterial('plaster', intWallMat, {
    tileMeters: 1.8,
    tintHex: 0xf8f6f0,
    roughness: 0.9,
    normalScale: 0.3,
    aoMapIntensity: 0.48,
    envMapIntensity: 0.26,
  });

  // Corridor, atrium & canteen polished terrazzo floor (60x60cm tiles, subtle sheen roughness ~0.35)
  externalPbr.bindMaterial('terrazzo', mats.corTile as THREE.MeshStandardMaterial, {
    tileMeters: 1.8,
    tintHex: 0xebeae4,
    roughness: 0.42,
    normalScale: 0.32,
    aoMapIntensity: 0.6,
    envMapIntensity: 0.78,
  });
  externalPbr.bindMaterial('terrazzo', mats.atriumFloor as THREE.MeshStandardMaterial, {
    tileMeters: 1.8,
    tintHex: 0xf0eee8,
    roughness: 0.38,
    normalScale: 0.28,
    aoMapIntensity: 0.55,
    envMapIntensity: 0.85,
  });
  externalPbr.bindMaterial('terrazzo', mats.canteenFloor as THREE.MeshStandardMaterial, {
    tileMeters: 1.8,
    tintHex: 0xeae8e0,
    roughness: 0.44,
    normalScale: 0.32,
    aoMapIntensity: 0.6,
    envMapIntensity: 0.72,
  });

  // Classroom wood laminate flooring
  externalPbr.bindMaterial('laminate', mats.floorRoom as THREE.MeshStandardMaterial, {
    tileMeters: 1.6,
    tintHex: 0xf4ede0,
    roughness: 0.68,
    normalScale: 0.42,
    aoMapIntensity: 0.6,
    envMapIntensity: 0.42,
  });

  // Restroom 20x20cm ceramic wall & floor tiles
  externalPbr.bindMaterial('restroom', mats.restroomTile as THREE.MeshStandardMaterial, {
    tileMeters: 1.0,
    tintHex: 0xf2f5f7,
    roughness: 0.48,
    normalScale: 0.52,
    aoMapIntensity: 0.72,
    envMapIntensity: 0.68,
  });

  // Armstrong 60x60cm acoustic ceiling panels
  externalPbr.bindMaterial('ceiling', mats.ceiling as THREE.MeshStandardMaterial, {
    tileMeters: 1.8,
    tintHex: 0xf8f8f5,
    roughness: 0.9,
    normalScale: 0.5,
    aoMapIntensity: 0.65,
    envMapIntensity: 0.22,
  });

  // Exterior facade architectural plaster (warm ivory, terracotta inner bays, cool grey outer bays)
  externalPbr.bindMaterial('facade', mats.plaster as THREE.MeshStandardMaterial, {
    tileMeters: 2.0,
    tint: [2.7, 2.9, 3.35], // cream white
    roughness: 0.92,
    normalScale: 0.52,
    aoMapIntensity: 0.58,
    envMapIntensity: 0.28,
  });
  externalPbr.bindMaterial('facade', mats.terracotta as THREE.MeshStandardMaterial, {
    tileMeters: 2.0,
    tint: [2.0, 0.98, 0.5], // orange panels
    roughness: 0.9,
    normalScale: 0.55,
    aoMapIntensity: 0.6,
    envMapIntensity: 0.3,
  });
  externalPbr.bindMaterial('facade', mats.facadeGrey as THREE.MeshStandardMaterial, {
    tileMeters: 2.0,
    tint: [1.45, 1.6, 2.0],
    roughness: 0.9,
    normalScale: 0.55,
    aoMapIntensity: 0.6,
    envMapIntensity: 0.3,
  });

  // Staircases, plinths, concrete & granite treads (preserving non-slip edge stripe albedo on stairTread)
  externalPbr.bindMaterial('concrete', mats.concrete as THREE.MeshStandardMaterial, {
    tileMeters: 2.0,
    tintHex: 0xc9cdd1,
    roughness: 0.86,
    normalScale: 0.58,
    aoMapIntensity: 0.62,
    envMapIntensity: 0.3,
  });
  externalPbr.bindMaterial('concrete', mats.plinth as THREE.MeshStandardMaterial, {
    tileMeters: 2.0,
    tintHex: 0x62676d,
    roughness: 0.88,
    normalScale: 0.62,
    aoMapIntensity: 0.68,
    envMapIntensity: 0.32,
  });
  externalPbr.bindMaterial('concrete', mats.stairTread as THREE.MeshStandardMaterial, {
    tileMeters: 1.5,
    keepProceduralAlbedo: true,
    roughness: 0.72,
    normalScale: 0.45,
    aoMapIntensity: 0.55,
    envMapIntensity: 0.45,
  });
  externalPbr.bindMaterial('terrazzo', mats.marbleSteps as THREE.MeshStandardMaterial, {
    tileMeters: 1.6,
    tintHex: 0xe8e4dc,
    roughness: 0.48,
    normalScale: 0.36,
    aoMapIntensity: 0.58,
    envMapIntensity: 0.68,
  });

  // Courtyard ground surfaces: asphalt, interlocking bruschatka pavers & leafy lawn grass
  externalPbr.bindMaterial('asphalt', mats.asphalt as THREE.MeshStandardMaterial, {
    tileMeters: 2.6,
    tintHex: 0xb6bbc2,
    roughness: 0.94,
    normalScale: 0.72,
    aoMapIntensity: 0.65,
    envMapIntensity: 0.2,
  });
  externalPbr.bindMaterial('paving', mats.paving as THREE.MeshStandardMaterial, {
    tileMeters: 1.6,
    tint: [2.4, 4.0, 7.0], // grey blocks
    roughness: 0.88,
    normalScale: 0.75,
    aoMapIntensity: 0.75,
    envMapIntensity: 0.25,
  });
  externalPbr.bindMaterial('paving', mats.pavingRed as THREE.MeshStandardMaterial, {
    tileMeters: 1.6,
    tintHex: 0xc27a63,
    roughness: 0.88,
    normalScale: 0.75,
    aoMapIntensity: 0.75,
    envMapIntensity: 0.25,
  });
  externalPbr.bindMaterial('grass', mats.grass as THREE.MeshStandardMaterial, {
    tileMeters: 2.4,
    tint: [0.44, 0.84, 0.8], // green lawn, like the ones in town
    roughness: 0.95,
    normalScale: 0.65,
    aoMapIntensity: 0.65,
    envMapIntensity: 0.18,
  });

  return {
    mats,
    textures,
    setAnisotropy(level: number) {
      textures.setAnisotropy(level);
      externalPbr.setAnisotropy(level);
      dynamicTextures.forEach((t) => {
        t.anisotropy = level;
        t.needsUpdate = true;
      });
    },
    setQuality(nextQuality: QualityPreset, level: number, isIndoors?: boolean) {
      textures.setAnisotropy(level);
      externalPbr.setQuality(nextQuality, level, isIndoors);
      dynamicTextures.forEach((t) => {
        t.anisotropy = level;
        t.needsUpdate = true;
      });
    },
    setLocationHint(isIndoors: boolean) {
      externalPbr.setLocationHint(isIndoors);
    },
    tickTextureUploads(renderer: THREE.WebGLRenderer, maxPerFrame = 2) {
      externalPbr.tickUploads(renderer, maxPerFrame);
    },
    preloadAll(renderer: THREE.WebGLRenderer, onProgress?: (loaded: number, total: number) => void) {
      return externalPbr.preloadAll(renderer, onProgress);
    },
    dispose() {
      externalPbr.dispose();
      Object.values(mats).forEach((m) => m.dispose());
      dynamicTextures.forEach((t) => t.dispose());
      textures.dispose();
    },
  };
}
