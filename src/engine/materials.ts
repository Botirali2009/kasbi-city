import * as THREE from 'three';
import { createTextureBundle, type PbrMapSet, type TextureBundle } from './pbrTextures';

export interface MaterialLibrary {
  mats: Record<string, THREE.Material>;
  textures: TextureBundle;
  setAnisotropy: (level: number) => void;
  dispose: () => void;
}

export function createMaterialLibrary(anisotropy: number, isSoftwareGl: boolean): MaterialLibrary {
  const textures = createTextureBundle(anisotropy);
  const { sets } = textures;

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
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = -1;
      mat.polygonOffsetUnits = -1;
    }
    return mat;
  }

  const mats: Record<string, THREE.Material> = {
    plaster: pbr('plaster', { normalScale: 0.52, envMapIntensity: 0.45 }),
    terracotta: pbr('terracotta', { normalScale: 0.58, envMapIntensity: 0.5 }),
    facadeGrey: pbr('facadeGrey', { normalScale: 0.58, envMapIntensity: 0.48 }),
    facadeTile: pbr('facadeTile', { metalness: 0.14, normalScale: 0.85, envMapIntensity: 0.9 }),
    cladding: pbr('cladding', { metalness: 0.22, normalScale: 0.7, envMapIntensity: 1.05 }),
    plinth: pbr('plinth', { metalness: 0.08, normalScale: 0.75, envMapIntensity: 0.65 }),
    paving: pbr('paving', { normalScale: 0.85, envMapIntensity: 0.4 }),
    pavingRed: pbr('pavingRed', { normalScale: 0.85, envMapIntensity: 0.45, polygonOffset: true }),
    marbleSteps: pbr('marbleSteps', { metalness: 0.05, normalScale: 0.45, envMapIntensity: 0.95 }),
    solar: pbr('solar', { metalness: 0.35, normalScale: 0.6, envMapIntensity: 1.4 }),
    roof: pbr('roof', { metalness: 0.42, normalScale: 0.85, envMapIntensity: 0.95 }),
    grass: pbr('grass', { normalScale: 0.7, envMapIntensity: 0.32 }),
    asphalt: pbr('asphalt', { normalScale: 0.85, envMapIntensity: 0.35 }),
    field: pbr('field', { normalScale: 0.55, envMapIntensity: 0.38, polygonOffset: true }),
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

    // Solid calibrated PBR materials
    white: new THREE.MeshStandardMaterial({ color: 0xf4f4f1, roughness: 0.52, metalness: 0.04, envMapIntensity: 0.6 }),
    whiteLine: new THREE.MeshStandardMaterial({
      color: 0xf9fafb,
      roughness: 0.75,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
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
      color: 0xffffff,
      emissive: 0xfff8ea,
      emissiveIntensity: 1.45,
      roughness: 0.2,
    }),
    lampWarm: new THREE.MeshStandardMaterial({
      color: 0xfff6e0,
      emissive: 0xffe6b3,
      emissiveIntensity: 1.6,
      roughness: 0.18,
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
      reflectivity: 0.95,
      envMapIntensity: 1.85,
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
      envMapIntensity: 1.5,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),

    chessBoard: pbr('chessBoard', { normalScale: 0.25, envMapIntensity: 0.6 }),
    naturalField: pbr('naturalField', { normalScale: 0.65, envMapIntensity: 0.35, polygonOffset: true }),
    trackRed: pbr('trackRed', { normalScale: 0.75, envMapIntensity: 0.32, polygonOffset: true }),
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

  return {
    mats,
    textures,
    setAnisotropy(level: number) {
      textures.setAnisotropy(level);
      dynamicTextures.forEach((t) => {
        t.anisotropy = level;
        t.needsUpdate = true;
      });
    },
    dispose() {
      Object.values(mats).forEach((m) => m.dispose());
      dynamicTextures.forEach((t) => t.dispose());
      textures.dispose();
    },
  };
}
