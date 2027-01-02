import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cushion } from './schoolKit';
import type { GeometryBuilder } from '../engine/geometryBuilder';
import type { QualityPreset } from '../types/scene';
import type { Stage2ModuleHandle } from './classroomFurniture';
import { buildRoomChunkRecord, finalizeInstancedMesh } from './roomPartition';
import type { InteractionRegistry } from '../engine/interaction';

export interface LibraryInteractCallbacks {
  onOpenShelf: (shelfIndex: number) => void;
  onSitReadingChair: (seatPos: THREE.Vector3, lookYaw: number, eyeOffset?: number) => void;
}

export interface LibraryHandle extends Stage2ModuleHandle {
  registerInteractables: (registry: InteractionRegistry, callbacks: LibraryInteractCallbacks) => void;
  isInsideLibrary: (x: number, y: number, z: number) => boolean;
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function normalizeGeo(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIdx = g.index ? g.toNonIndexed() : g.clone();
  if (!nonIdx.getAttribute('normal')) nonIdx.computeVertexNormals();
  const posCount = nonIdx.getAttribute('position').count;
  if (!nonIdx.getAttribute('uv')) {
    nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(posCount * 2), 2));
  }
  for (const key of Object.keys(nonIdx.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      nonIdx.deleteAttribute(key);
    }
  }
  g.dispose();
  return nonIdx;
}

function safeMerge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const norm = geos.map(normalizeGeo);
  const merged = mergeGeometries(norm, false);
  norm.forEach((g) => g.dispose());
  return merged ?? new THREE.BoxGeometry(0.1, 0.1, 0.1);
}

/**
 * Procedural book-spine decorative pattern texture (gilded ribs, bands, ornamental borders — NO text!).
 * Combined with per-instance color on a single InstancedMesh for 3,000+ distinct books in 1 draw call.
 */
function createBookSpineAtlasTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;

  // Soft linen-cloth neutral white base so instanceColor tints cleanly
  g.fillStyle = '#f3f1ec';
  g.fillRect(0, 0, 256, 256);

  // Subtle vertical cloth weave grain
  for (let x = 0; x < 256; x += 3) {
    g.fillStyle = x % 6 === 0 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.04)';
    g.fillRect(x, 0, 1, 256);
  }

  // Spine rib edges (left & right shadow folds)
  const edgeL = g.createLinearGradient(0, 0, 28, 0);
  edgeL.addColorStop(0, 'rgba(0,0,0,0.28)');
  edgeL.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = edgeL;
  g.fillRect(0, 0, 28, 256);

  const edgeR = g.createLinearGradient(228, 0, 256, 0);
  edgeR.addColorStop(0, 'rgba(0,0,0,0)');
  edgeR.addColorStop(1, 'rgba(0,0,0,0.26)');
  g.fillStyle = edgeR;
  g.fillRect(228, 0, 28, 256);

  // Classic library binding horizontal bands & subtle gold/cream label patch (no text!)
  g.fillStyle = 'rgba(255, 240, 195, 0.42)';
  g.fillRect(14, 24, 228, 8);
  g.fillRect(14, 38, 228, 4);
  g.fillRect(14, 212, 228, 4);
  g.fillRect(14, 222, 228, 9);

  // Spine decorative center label block (clean geometric stripe, no letters)
  g.fillStyle = 'rgba(255, 252, 242, 0.24)';
  g.fillRect(28, 72, 200, 54);
  g.strokeStyle = 'rgba(255, 236, 179, 0.48)';
  g.lineWidth = 3;
  g.strokeRect(32, 76, 192, 46);

  // Lower Dewey-style library sticker band (cream blank tag)
  g.fillStyle = 'rgba(248, 246, 238, 0.72)';
  g.fillRect(42, 174, 172, 24);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/**
 * Low/Medium distant bookshelf impostor texture: crisp painted rows of varied books with gaps & shadows.
 */
function createShelfImpostorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d')!;

  // Dark recessed wooden shelf cavity
  g.fillStyle = '#33251a';
  g.fillRect(0, 0, 512, 512);

  const palette = [
    '#8b2635', '#1d3557', '#2d5a43', '#b57f2a', '#4a5568',
    '#d6cfc2', '#9c4a2b', '#264653', '#5c3c6b', '#386641',
    '#7c2d12', '#1e40af', '#6b705c', '#a44a3f', '#3d405b',
  ];

  const rows = 5;
  const rowH = 512 / rows;
  let s = 17;

  for (let r = 0; r < rows; r++) {
    const baseY = (r + 1) * rowH - 12;
    // Wooden shelf ledge
    g.fillStyle = '#b48a5a';
    g.fillRect(0, baseY, 512, 12);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(0, baseY - 4, 512, 4);

    let x = 8;
    while (x < 498) {
      s += 1;
      if (seededRand(s * 3.1) < 0.14) {
        x += 12 + seededRand(s * 7.3) * 26;
        continue;
      }
      const bw = 7 + seededRand(s * 5.7) * 16;
      const bh = rowH * (0.56 + seededRand(s * 9.1) * 0.28);
      const col = palette[Math.floor(seededRand(s * 11.3) * palette.length)];
      g.fillStyle = col;
      g.fillRect(x, baseY - bh, bw - 1.2, bh);
      // Spine highlight band
      g.fillStyle = 'rgba(255,244,210,0.36)';
      g.fillRect(x + 1, baseY - bh + 8, bw - 3.2, 3);
      g.fillRect(x + 1, baseY - 14, bw - 3.2, 4);
      x += bw;
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

/**
 * Generates crisp minimal vector category icons (NO text!) for library bookshelf aisle end-panels.
 */
function createSectionIconTexture(icon: 'book' | 'globe' | 'atom' | 'leaf' | 'gear'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;

  const bgMap: Record<typeof icon, string> = {
    book: '#1e3a5f',
    globe: '#155e75',
    atom: '#312e81',
    leaf: '#14532d',
    gear: '#7c2d12',
  };
  g.fillStyle = bgMap[icon];
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(255,255,255,0.45)';
  g.lineWidth = 4;
  g.strokeRect(8, 8, 112, 112);

  g.strokeStyle = '#f8fafc';
  g.fillStyle = '#f8fafc';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.lineJoin = 'round';

  if (icon === 'book') {
    g.beginPath();
    g.moveTo(64, 38);
    g.quadraticCurveTo(44, 30, 26, 38);
    g.lineTo(26, 88);
    g.quadraticCurveTo(44, 80, 64, 88);
    g.quadraticCurveTo(84, 80, 102, 88);
    g.lineTo(102, 38);
    g.quadraticCurveTo(84, 30, 64, 38);
    g.moveTo(64, 38);
    g.lineTo(64, 88);
    g.stroke();
  } else if (icon === 'globe') {
    g.beginPath();
    g.arc(64, 64, 34, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.ellipse(64, 64, 16, 34, 0, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(31, 64);
    g.lineTo(97, 64);
    g.moveTo(36, 46);
    g.lineTo(92, 46);
    g.moveTo(36, 82);
    g.lineTo(92, 82);
    g.stroke();
  } else if (icon === 'atom') {
    g.beginPath();
    g.arc(64, 64, 7, 0, Math.PI * 2);
    g.fill();
    for (let i = 0; i < 3; i++) {
      g.save();
      g.translate(64, 64);
      g.rotate((i * Math.PI) / 3);
      g.beginPath();
      g.ellipse(0, 0, 36, 13, 0, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }
  } else if (icon === 'leaf') {
    g.beginPath();
    g.moveTo(34, 94);
    g.quadraticCurveTo(32, 36, 94, 30);
    g.quadraticCurveTo(92, 88, 34, 94);
    g.stroke();
    g.beginPath();
    g.moveTo(34, 94);
    g.lineTo(78, 48);
    g.stroke();
  } else {
    g.beginPath();
    g.arc(64, 64, 15, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(64, 64, 28, 0, Math.PI * 2);
    g.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      g.beginPath();
      g.moveTo(64 + Math.cos(a) * 28, 64 + Math.sin(a) * 28);
      g.lineTo(64 + Math.cos(a) * 38, 64 + Math.sin(a) * 38);
      g.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural equirectangular world map for the 3D library globe. */
function createGlobeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;

  // Classic warm antique-modern ocean blue
  const ocean = g.createLinearGradient(0, 0, 0, 256);
  ocean.addColorStop(0, '#4688b4');
  ocean.addColorStop(0.5, '#2b709e');
  ocean.addColorStop(1, '#3e7da8');
  g.fillStyle = ocean;
  g.fillRect(0, 0, 512, 256);

  // Subtle lat/lon graticule
  g.strokeStyle = 'rgba(255,255,255,0.16)';
  g.lineWidth = 1;
  for (let x = 0; x < 512; x += 32) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 256);
    g.stroke();
  }
  for (let y = 32; y < 256; y += 32) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(512, y);
    g.stroke();
  }

  // Stylized landmass continents
  g.fillStyle = '#c8b27c';
  const blobs: Array<[number, number, number, number, number]> = [
    // North America
    [115, 76, 54, 34, -0.2],
    [92, 62, 34, 24, 0.1],
    // South America
    [152, 162, 28, 46, 0.18],
    // Europe & Asia
    [290, 68, 38, 24, 0.1],
    [365, 78, 74, 38, -0.05],
    [392, 118, 34, 22, 0.2],
    // Africa
    [282, 138, 34, 42, -0.08],
    // Australia
    [422, 182, 30, 20, 0.1],
    // Antarctica
    [256, 246, 230, 14, 0],
  ];
  blobs.forEach(([x, y, rx, ry, rot]) => {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.beginPath();
    g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  });

  // Green forest tint accents on landmasses
  g.fillStyle = 'rgba(74, 136, 78, 0.42)';
  [
    [110, 70, 32, 18],
    [154, 152, 18, 22],
    [358, 74, 52, 22],
    [286, 132, 20, 18],
  ].forEach(([x, y, rx, ry]) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Woven warm carpet texture for the soft reading lounge. */
function createLoungeRugTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#334e68';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#d9b98b';
  g.lineWidth = 8;
  g.strokeRect(14, 14, 228, 228);
  g.strokeStyle = 'rgba(240, 232, 214, 0.35)';
  g.lineWidth = 2;
  g.strokeRect(26, 26, 204, 204);
  for (let y = 34; y < 224; y += 22) {
    for (let x = 34; x < 224; x += 22) {
      g.strokeStyle = 'rgba(217, 185, 139, 0.2)';
      g.beginPath();
      g.moveTo(x, y - 6);
      g.lineTo(x + 6, y);
      g.lineTo(x, y + 6);
      g.lineTo(x - 6, y);
      g.closePath();
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface BookTransform {
  distSq: number;
  mat: THREE.Matrix4;
  colorHex: number;
}

const BOOK_PALETTE = [
  0x8b2635, // deep burgundy
  0x1d3557, // classic navy
  0x2d5a43, // library emerald
  0xb57f2a, // warm ochre
  0x4a5568, // slate grey
  0xd6cfc2, // linen cream
  0x9c4a2b, // terracotta
  0x264653, // deep teal
  0x5c3c6b, // muted plum
  0x386641, // forest green
  0x7c2d12, // chestnut leather
  0x1e40af, // royal cobalt
  0x6b705c, // sage olive
  0xa44a3f, // brick red
  0x3d405b, // indigo slate
];

/**
 * Builds the Stage 3 Library (Kutubxona C2):
 * - Perimeter & freestanding double-sided oak/laminate bookshelves (2.05m tall, 5-6 shelves) with category icon badges
 * - 3,000+ instanced books (1 draw call!) with organic heights/thicknesses, leaning books, gaps, horizontal stacks,
 *   plus quality scaling (High: 3200+, Medium: 1500, Low: 600) with distant-shelf impostors on Low/Medium!
 * - L-shaped Librarian desk accessories (barcode scanner, book return box, banker's desk lamp)
 * - Reading tables with warm brass study lamps
 * - Soft reading lounge (woven area rug, sofa, pouf ottomans, coffee table with books)
 * - 3 standing catalog PC kiosks (pedestals aligned to gb.pcs)
 * - 3D World Globe, slanted magazine display rack, and newspaper stand.
 */
export function buildLibraryInterior(
  gb: GeometryBuilder,
  mats: Record<string, THREE.Material>,
  initialQuality: QualityPreset,
): LibraryHandle {
  const group = new THREE.Group();
  group.name = 'stage3_library';
  const disposables: Array<{ dispose: () => void }> = [];

  const zone = gb.libraryZone;
  if (!zone) {
    return {
      group,
      setQuality: () => {},
      registerInteractables: () => {},
      isInsideLibrary: () => false,
      dispose: () => {},
    };
  }

  const y = zone.floorY;
  const doorX = -50.5;
  const doorZ = -16.8;

  // Shared materials
  const woodShelfMat = new THREE.MeshStandardMaterial({ color: 0xb88b5a, roughness: 0.56, metalness: 0.04 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x4b3626, roughness: 0.62, metalness: 0.05 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a24b, roughness: 0.26, metalness: 0.84 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x3b434f, roughness: 0.36, metalness: 0.72 });
  const sofaMat = new THREE.MeshStandardMaterial({ color: 0x264b6e, roughness: 0.86, metalness: 0.02 });
  const poufTerracottaMat = new THREE.MeshStandardMaterial({ color: 0xb4532a, roughness: 0.85, metalness: 0.02 });
  const poufTealMat = new THREE.MeshStandardMaterial({ color: 0x1d6a62, roughness: 0.85, metalness: 0.02 });
  const bankerShadeMat = new THREE.MeshStandardMaterial({
    color: 0x166534,
    emissive: 0x4ade80,
    emissiveIntensity: 0.35,
    roughness: 0.28,
    metalness: 0.08,
  });
  const warmLampMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xffd28a,
    emissiveIntensity: 0.95,
    roughness: 0.35,
  });
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xf4f1e6, roughness: 0.9, metalness: 0.0 });
  const scannerRedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  const spineTex = createBookSpineAtlasTexture();
  const bookMat = new THREE.MeshStandardMaterial({
    map: spineTex,
    color: 0xffffff,
    roughness: 0.74,
    metalness: 0.03,
  });

  const impostorTex = createShelfImpostorTexture();
  const impostorMat = new THREE.MeshStandardMaterial({
    map: impostorTex,
    roughness: 0.82,
    metalness: 0.02,
  });

  const rugTex = createLoungeRugTexture();
  const rugMat = new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.94, metalness: 0.0 });

  const globeTex = createGlobeTexture();
  const globeMat = new THREE.MeshStandardMaterial({ map: globeTex, roughness: 0.38, metalness: 0.05 });

  disposables.push(
    woodShelfMat,
    darkWoodMat,
    brassMat,
    steelMat,
    sofaMat,
    poufTerracottaMat,
    poufTealMat,
    bankerShadeMat,
    warmLampMat,
    paperMat,
    scannerRedMat,
    spineTex,
    bookMat,
    impostorTex,
    impostorMat,
    rugTex,
    rugMat,
    globeTex,
    globeMat,
  );

  // --- 1. Build Bookshelf Carcasses + Collect Book Placement Transforms & Impostor Planes ---
  const shelfWoodGeos: THREE.BufferGeometry[] = [];
  const shelfBackGeos: THREE.BufferGeometry[] = [];
  const books: BookTransform[] = [];
  const lowImpostors: THREE.Mesh[] = [];
  const medImpostors: THREE.Mesh[] = [];

  const pushBox = (arr: THREE.BufferGeometry[], x: number, py: number, z: number, w: number, h: number, d: number) => {
    const b = new THREE.BoxGeometry(w, h, d);
    b.translate(x, py, z);
    arr.push(b);
  };

  let bookSeed = 401;
  const dummy = new THREE.Object3D();

  /**
   * Populates a single linear shelf bay with realistic varied books:
   * upright varied-height books, organic gaps, leaning books next to gaps, and horizontal book stacks!
   * Runs along either 'z' or 'x' axis.
   */
  const fillShelfRow = (
    axis: 'x' | 'z',
    startCoord: number,
    endCoord: number,
    fixedCoord: number,
    shelfTopY: number,
    faceDir: number, // outward direction (+1 or -1) toward reader
    bayDepth: number,
  ) => {
    let cursor = startCoord + 0.04;
    const limit = endCoord - 0.04;

    while (cursor < limit - 0.05) {
      bookSeed += 1;
      const rGap = seededRand(bookSeed * 1.7);

      // ~14% chance of an organic empty gap (8–24cm)
      if (rGap < 0.14) {
        cursor += 0.08 + seededRand(bookSeed * 2.9) * 0.16;
        continue;
      }

      // ~8% chance of a horizontal stack of 2–3 lying books
      if (rGap < 0.22 && cursor + 0.24 < limit) {
        const stackN = 2 + Math.floor(seededRand(bookSeed * 4.3) * 2);
        const flatLen = 0.19 + seededRand(bookSeed * 5.1) * 0.05;
        const flatDep = Math.min(bayDepth - 0.03, 0.14 + seededRand(bookSeed * 6.7) * 0.04);
        let sy = shelfTopY;
        for (let k = 0; k < stackN; k++) {
          bookSeed += 1;
          const th = 0.022 + seededRand(bookSeed * 3.3) * 0.024;
          const bx = axis === 'x' ? cursor + flatLen * 0.5 : fixedCoord + faceDir * (bayDepth * 0.5 - flatDep * 0.52);
          const bz = axis === 'z' ? cursor + flatLen * 0.5 : fixedCoord + faceDir * (bayDepth * 0.5 - flatDep * 0.52);
          dummy.position.set(bx, sy + th * 0.5, bz);
          const yawJitter = (seededRand(bookSeed * 8.9) - 0.5) * 0.14;
          dummy.rotation.set(0, (axis === 'x' ? 0 : Math.PI * 0.5) + yawJitter, 0);
          dummy.scale.set(flatLen, th, flatDep);
          dummy.updateMatrix();
          const dx = bx - doorX;
          const dz = bz - doorZ;
          books.push({
            distSq: dx * dx + dz * dz,
            mat: dummy.matrix.clone(),
            colorHex: BOOK_PALETTE[Math.floor(seededRand(bookSeed * 13.7) * BOOK_PALETTE.length)],
          });
          sy += th + 0.001;
        }
        cursor += flatLen + 0.025;
        continue;
      }

      // Standard upright book: height 18–30cm, thickness 1.6–5.6cm, depth 14–21cm
      const thick = 0.016 + seededRand(bookSeed * 3.7) * 0.04;
      if (cursor + thick > limit) break;
      const height = 0.18 + seededRand(bookSeed * 5.3) * 0.12;
      const depth = Math.min(bayDepth - 0.025, 0.14 + seededRand(bookSeed * 7.1) * 0.07);
      const inset = seededRand(bookSeed * 11.1) * 0.02;

      // Occasional gently tilted book (~9%) when there's breathing room ahead
      const tilt = seededRand(bookSeed * 15.3) < 0.09 && cursor + thick + 0.06 < limit
        ? (seededRand(bookSeed * 17.9) > 0.5 ? 1 : -1) * (0.14 + seededRand(bookSeed * 19.1) * 0.14)
        : 0;

      const centerAlong = cursor + thick * 0.5 + Math.abs(tilt) * 0.04;
      const pushOut = faceDir * (bayDepth * 0.5 - depth * 0.5 - inset);
      const bx = axis === 'x' ? centerAlong : fixedCoord + pushOut;
      const bz = axis === 'z' ? centerAlong : fixedCoord + pushOut;

      dummy.position.set(bx, shelfTopY + height * 0.5, bz);
      if (axis === 'z') {
        // Spine faces +/-X (faceDir)
        dummy.rotation.set(tilt, faceDir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 0);
        dummy.scale.set(thick, height, depth);
      } else {
        // Spine faces +/-Z (faceDir)
        dummy.rotation.set(0, faceDir > 0 ? 0 : Math.PI, tilt);
        dummy.scale.set(thick, height, depth);
      }
      dummy.updateMatrix();
      const dx = bx - doorX;
      const dz = bz - doorZ;
      books.push({
        distSq: dx * dx + dz * dz,
        mat: dummy.matrix.clone(),
        colorHex: BOOK_PALETTE[Math.floor(seededRand(bookSeed * 23.1) * BOOK_PALETTE.length)],
      });

      cursor += thick + 0.003 + Math.abs(tilt) * 0.11;
    }
  };

  // Helper to build a double-sided freestanding library stack along Z
  const stackXs = [-64.0, -62.2, -60.4, -58.6, -56.8];
  const stackIcons: Array<'book' | 'globe' | 'atom' | 'leaf' | 'gear'> = ['book', 'globe', 'atom', 'leaf', 'gear'];
  const stackZ0 = -20.1;
  const stackZ1 = -13.7;
  const stackLen = stackZ1 - stackZ0;
  const stackZMid = (stackZ0 + stackZ1) * 0.5;
  const stackH = 2.04;
  const stackW = 0.52;
  const tierYs = [0.12, 0.48, 0.85, 1.22, 1.59]; // 5 book shelves + top cap at 2.02

  const impPlaneGeo = new THREE.PlaneGeometry(stackLen - 0.14, 1.82);
  disposables.push(impPlaneGeo);
  const badgeGeo = new THREE.PlaneGeometry(0.32, 0.32);
  disposables.push(badgeGeo);

  stackXs.forEach((sx, idx) => {
    // Plinth base & top overhanging crown cornice
    pushBox(shelfWoodGeos, sx, y + 0.055, stackZMid, stackW + 0.02, 0.11, stackLen + 0.04);
    pushBox(shelfWoodGeos, sx, y + stackH - 0.025, stackZMid, stackW + 0.06, 0.05, stackLen + 0.08);
    // Solid end panels (south & north) + 2 intermediate vertical bay dividers
    [stackZ0 + 0.02, stackZ0 + stackLen / 3, stackZ0 + (stackLen * 2) / 3, stackZ1 - 0.02].forEach((pz) => {
      pushBox(shelfWoodGeos, sx, y + stackH * 0.5, pz, stackW, stackH - 0.06, 0.036);
    });
    // Center spine partition wall inside double-sided stack
    pushBox(shelfBackGeos, sx, y + stackH * 0.5, stackZMid, 0.028, stackH - 0.1, stackLen - 0.04);

    // 5 horizontal shelf boards + fill both sides with instanced 3D books
    tierYs.forEach((ty) => {
      pushBox(shelfWoodGeos, sx, y + ty, stackZMid, stackW - 0.01, 0.026, stackLen - 0.04);
      // Fill 3 bays along Z on BOTH East (+1) and West (-1) faces
      const bayLen = (stackLen - 0.08) / 3;
      for (let b = 0; b < 3; b++) {
        const bz0 = stackZ0 + 0.04 + b * bayLen;
        const bz1 = bz0 + bayLen - 0.04;
        fillShelfRow('z', bz0, bz1, sx + 0.135, y + ty + 0.013, 1, 0.23);
        fillShelfRow('z', bz0, bz1, sx - 0.135, y + ty + 0.013, -1, 0.23);
      }
    });

    // Category section icon plaque on BOTH aisle end-panels (south z1 & north z0)
    const iconTex = createSectionIconTexture(stackIcons[idx % stackIcons.length]);
    const iconMat = new THREE.MeshStandardMaterial({ map: iconTex, roughness: 0.42, metalness: 0.08 });
    disposables.push(iconTex, iconMat);

    const southBadge = new THREE.Mesh(badgeGeo, iconMat);
    southBadge.position.set(sx, y + 1.58, stackZ1 + 0.022);
    group.add(southBadge);

    const northBadge = new THREE.Mesh(badgeGeo, iconMat);
    northBadge.position.set(sx, y + 1.58, stackZ0 - 0.022);
    northBadge.rotation.y = Math.PI;
    group.add(northBadge);

    // Impostor planes for distant stacks (used on Low & Medium so far shelves always look full!)
    const isFar = idx <= 1; // x = -64.0, -62.2
    const isMid = idx <= 3; // x = -64.0 .. -58.6
    if (isMid) {
      [-1, 1].forEach((side) => {
        const imp = new THREE.Mesh(impPlaneGeo, impostorMat);
        imp.position.set(sx + side * 0.225, y + 1.06, stackZMid);
        imp.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        group.add(imp);
        lowImpostors.push(imp);
        if (isFar) medImpostors.push(imp);
      });
    }
  });

  // Perimeter wall bookshelves along North wall (z = -21.35, facing +Z) & South wall (z = -12.15, facing -Z)
  const addWallShelfUnit = (x0: number, x1: number, wallZ: number, faceDir: number, withImpostor: boolean) => {
    const len = x1 - x0;
    const xm = (x0 + x1) * 0.5;
    const depth = 0.34;
    const cz = wallZ + faceDir * (depth * 0.5 + 0.02);
    const h = 2.08;

    // Back panel, plinth, crown, end cheeks + intermediate dividers
    pushBox(shelfBackGeos, xm, y + h * 0.5, wallZ + faceDir * 0.03, len, h - 0.06, 0.024);
    pushBox(shelfWoodGeos, xm, y + 0.055, cz, len, 0.11, depth);
    pushBox(shelfWoodGeos, xm, y + h - 0.025, cz, len + 0.04, 0.05, depth + 0.04);

    const bays = Math.max(1, Math.round(len / 1.45));
    const bayW = len / bays;
    for (let i = 0; i <= bays; i++) {
      pushBox(shelfWoodGeos, x0 + i * bayW, y + h * 0.5, cz, 0.034, h - 0.06, depth);
    }

    tierYs.forEach((ty) => {
      pushBox(shelfWoodGeos, xm, y + ty, cz, len - 0.04, 0.026, depth - 0.02);
      for (let b = 0; b < bays; b++) {
        fillShelfRow('x', x0 + b * bayW + 0.03, x0 + (b + 1) * bayW - 0.03, cz, y + ty + 0.013, faceDir, depth - 0.05);
      }
    });

    if (withImpostor) {
      const wImpGeo = new THREE.PlaneGeometry(len - 0.12, 1.82);
      disposables.push(wImpGeo);
      const imp = new THREE.Mesh(wImpGeo, impostorMat);
      imp.position.set(xm, y + 1.06, cz + faceDir * 0.115);
      imp.rotation.y = faceDir > 0 ? 0 : Math.PI;
      group.add(imp);
      lowImpostors.push(imp);
    }
  };

  // North wall tall library shelving (x = -64.8 .. -51.4, leaving room for magazine rack on far east)
  addWallShelfUnit(-64.8, -56.4, zone.z0 + 0.02, 1, true);
  addWallShelfUnit(-55.8, -50.2, zone.z0 + 0.02, 1, false);
  // South wall tall shelving behind the west stacks (x = -64.8 .. -56.4)
  addWallShelfUnit(-64.8, -56.4, zone.z1 - 0.02, -1, true);

  // Merge all shelf woodwork into just 2 static meshes (oak carcass + dark back panels)
  const shelfWoodMesh = new THREE.Mesh(safeMerge(shelfWoodGeos), woodShelfMat);
  shelfWoodMesh.castShadow = true;
  shelfWoodMesh.receiveShadow = true;
  const shelfBackMesh = new THREE.Mesh(safeMerge(shelfBackGeos), darkWoodMat);
  shelfBackMesh.receiveShadow = true;
  group.add(shelfWoodMesh, shelfBackMesh);
  disposables.push(shelfWoodMesh.geometry, shelfBackMesh.geometry);

  // --- 2. SINGLE InstancedMesh FOR ALL 3,000+ LIBRARY BOOKS (Sorted near -> far for LOD!) ---
  books.sort((a, b) => a.distSq - b.distSq);
  const totalBooks = books.length;
  const bookGeo = new THREE.BoxGeometry(1, 1, 1);
  disposables.push(bookGeo);

  const booksInst = new THREE.InstancedMesh(bookGeo, bookMat, Math.max(1, totalBooks));
  booksInst.castShadow = false; // huge shadow-pass perf win for 3000+ micro objects
  booksInst.receiveShadow = true;
  const tmpColor = new THREE.Color();
  for (let i = 0; i < totalBooks; i++) {
    booksInst.setMatrixAt(i, books[i].mat);
    tmpColor.setHex(books[i].colorHex);
    booksInst.setColorAt(i, tmpColor);
  }
  finalizeInstancedMesh(booksInst);
  group.add(booksInst);

  // --- 3. L-Shaped Librarian Desk Accessories (Scanner, Book Return Drop Box, Green Banker's Lamp) ---
  {
    const deskY = y + 0.98;
    // Handheld barcode scanner resting in angled charging cradle at (-51.02, deskY, -13.95)
    const scanGrp = new THREE.Group();
    scanGrp.position.set(-51.02, deskY, -13.95);
    scanGrp.rotation.y = -0.35;
    const baseGeo = new THREE.CylinderGeometry(0.055, 0.068, 0.018, 14);
    const armGeo = new THREE.CylinderGeometry(0.01, 0.012, 0.14, 10);
    const headGeo = new THREE.BoxGeometry(0.065, 0.055, 0.11);
    const laserGeo = new THREE.PlaneGeometry(0.045, 0.008);
    disposables.push(baseGeo, armGeo, headGeo, laserGeo);
    const sBase = new THREE.Mesh(baseGeo, steelMat);
    sBase.position.y = 0.009;
    const sArm = new THREE.Mesh(armGeo, steelMat);
    sArm.position.set(0, 0.075, -0.02);
    sArm.rotation.x = 0.25;
    const sHead = new THREE.Mesh(headGeo, steelMat);
    sHead.position.set(0, 0.145, 0.015);
    sHead.rotation.x = 0.32;
    const sLaser = new THREE.Mesh(laserGeo, scannerRedMat);
    sLaser.position.set(0, 0.132, 0.072);
    scanGrp.add(sBase, sArm, sHead, sLaser);
    group.add(scanGrp);

    // Wooden Book Return Drop Box cleanly beside the west edge of the L-counter (-51.25) with zero clipping
    const retGrp = new THREE.Group();
    retGrp.position.set(-51.65, y, -12.92);
    const boxGeos: THREE.BufferGeometry[] = [];
    pushBox(boxGeos, 0, 0.42, 0, 0.56, 0.84, 0.52);
    pushBox(boxGeos, 0, 0.86, 0, 0.6, 0.04, 0.56);
    const retMesh = new THREE.Mesh(safeMerge(boxGeos), woodShelfMat);
    retMesh.castShadow = true;
    retMesh.receiveShadow = true;
    disposables.push(retMesh.geometry);
    const slotGeo = new THREE.BoxGeometry(0.38, 0.055, 0.06);
    const bookPeekGeo = new THREE.BoxGeometry(0.22, 0.03, 0.14);
    disposables.push(slotGeo, bookPeekGeo);
    const slotMesh = new THREE.Mesh(slotGeo, darkWoodMat);
    slotMesh.position.set(0, 0.72, -0.25);
    const peekBook = new THREE.Mesh(bookPeekGeo, sofaMat);
    peekBook.position.set(0.03, 0.72, -0.26);
    peekBook.rotation.y = 0.12;
    retGrp.add(retMesh, slotMesh, peekBook);
    group.add(retGrp);

    // Classic Green-Shade Brass Banker's Lamp on Librarian Desk (-50.55, deskY, -15.22)
    const bLamp = new THREE.Group();
    bLamp.position.set(-50.55, deskY, -15.22);
    bLamp.rotation.y = -Math.PI * 0.5;
    const lbGeo = new THREE.CylinderGeometry(0.07, 0.085, 0.025, 16);
    const lsGeo = new THREE.CylinderGeometry(0.012, 0.015, 0.28, 12);
    const lshGeo = new THREE.CylinderGeometry(0.065, 0.085, 0.22, 14, 1, false, 0, Math.PI);
    lshGeo.rotateZ(Math.PI * 0.5);
    const lbulbGeo = new THREE.SphereGeometry(0.026, 10, 8);
    disposables.push(lbGeo, lsGeo, lshGeo, lbulbGeo);
    const lb = new THREE.Mesh(lbGeo, brassMat);
    lb.position.y = 0.0125;
    const ls = new THREE.Mesh(lsGeo, brassMat);
    ls.position.y = 0.15;
    const lsh = new THREE.Mesh(lshGeo, bankerShadeMat);
    lsh.position.set(0, 0.3, 0.03);
    const lbulb = new THREE.Mesh(lbulbGeo, warmLampMat);
    lbulb.position.set(0, 0.275, 0.03);
    bLamp.add(lb, ls, lsh, lbulb);
    group.add(bLamp);
  }

  // --- 4. Reading Table Study Lamps (Instanced Brass & Warm Shade Lamps on the Study Tables) ---
  {
    const lampCoords: Array<[number, number]> = [
      [-53.65, -19.55],
      [-52.75, -19.55],
      [-50.65, -19.55],
    ];
    const stemGeos: THREE.BufferGeometry[] = [];
    const baseG = new THREE.CylinderGeometry(0.068, 0.082, 0.024, 14);
    baseG.translate(0, 0.012, 0);
    stemGeos.push(baseG);
    const postG = new THREE.CylinderGeometry(0.011, 0.014, 0.3, 10);
    postG.translate(0, 0.16, 0);
    stemGeos.push(postG);
    const topCapG = new THREE.CylinderGeometry(0.02, 0.02, 0.02, 10);
    topCapG.translate(0, 0.32, 0);
    stemGeos.push(topCapG);
    const stemGeo = safeMerge(stemGeos);
    const shadeGeo = new THREE.CylinderGeometry(0.065, 0.125, 0.14, 16, 1, true);
    shadeGeo.translate(0, 0.31, 0);
    disposables.push(stemGeo, shadeGeo);

    const stemInst = new THREE.InstancedMesh(stemGeo, brassMat, lampCoords.length);
    const shadeInst = new THREE.InstancedMesh(shadeGeo, warmLampMat, lampCoords.length);
    const tableTopY = y + 0.78;
    lampCoords.forEach(([lx, lz], idx) => {
      dummy.position.set(lx, tableTopY, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      stemInst.setMatrixAt(idx, dummy.matrix);
      shadeInst.setMatrixAt(idx, dummy.matrix);
    });
    finalizeInstancedMesh(stemInst);
    finalizeInstancedMesh(shadeInst);
    group.add(stemInst, shadeInst);
  }

  // --- 5. Cozy Soft Reading Lounge (Rug, Upholstered Sofa, 2 Poufs, Low Coffee Table + Open Books) ---
  {
    const rx = -53.6;
    const rz = -13.65;
    // Woven area rug cleanly raised above floor
    const rugGeo = new THREE.BoxGeometry(3.2, 0.016, 2.35);
    disposables.push(rugGeo);
    const rugMesh = new THREE.Mesh(rugGeo, rugMat);
    rugMesh.position.set(rx, y + 0.008, rz);
    rugMesh.receiveShadow = true;
    group.add(rugMesh);

    // 3-Seat Modern Library Sofa facing North (-z) at z = -12.78
    const sofaGeos: THREE.BufferGeometry[] = [];
    const sofaLegGeos: THREE.BufferGeometry[] = [];
    const sx = rx;
    const sz = -12.78;
    const pad = (w: number, h: number, d: number, x: number, py: number, z: number, tilt = 0, puff = 0.02, r?: number) =>
      sofaGeos.push(cushion(w, h, d, { puff, r, n: 9 }).rotateX(tilt).translate(x, y + py, z));
    // frame, arms and back shell
    pad(2.2, 0.2, 0.8, sx, 0.25, sz, 0, 0, 0.03);
    pad(2.2, 0.66, 0.14, sx, 0.56, sz + 0.37, 0.07, 0, 0.05);
    for (const s of [-1, 1]) pad(0.17, 0.46, 0.86, sx + s * 1.06, 0.42, sz, 0, 0.006, 0.07);
    // three seat and three back cushions
    for (const i of [-1, 0, 1]) {
      pad(0.645, 0.17, 0.66, sx + i * 0.65, 0.425, sz - 0.07, 0, 0.022, 0.05);
      pad(0.635, 0.42, 0.18, sx + i * 0.65, 0.69, sz + 0.23, 0.16, 0.035, 0.07);
    }
    // 4 tapered wooden sofa legs grounded to rug
    [
      [sx - 1.02, sz - 0.34],
      [sx + 1.02, sz - 0.34],
      [sx - 1.02, sz + 0.34],
      [sx + 1.02, sz + 0.34],
    ].forEach(([lx, lz]) => {
      pushBox(sofaLegGeos, lx, y + 0.08, lz, 0.055, 0.16, 0.055);
    });
    const sofaMesh = new THREE.Mesh(safeMerge(sofaGeos), sofaMat);
    sofaMesh.castShadow = true;
    sofaMesh.receiveShadow = true;
    const sofaLegsMesh = new THREE.Mesh(safeMerge(sofaLegGeos), darkWoodMat);
    group.add(sofaMesh, sofaLegsMesh);
    disposables.push(sofaMesh.geometry, sofaLegsMesh.geometry);

    // 2 Round Upholstered Reading Pouf Ottomans
    const poufGeo = new THREE.LatheGeometry(
      ([[0, -0.19], [0.225, -0.19], [0.24, -0.18], [0.262, -0.09], [0.268, 0.03], [0.264, 0.09], [0.272, 0.1], [0.272, 0.108], [0.264, 0.116], [0.255, 0.155], [0.215, 0.185], [0.12, 0.2], [0.02, 0.196], [0.016, 0.204], [0, 0.206]] as [number, number][]).map(([r, h]) => new THREE.Vector2(r, h)),
      32,
    );
    disposables.push(poufGeo);
    const p1 = new THREE.Mesh(poufGeo, poufTerracottaMat);
    p1.position.set(rx - 1.15, y + 0.205, rz - 0.48);
    p1.castShadow = true;
    const p2 = new THREE.Mesh(poufGeo, poufTealMat);
    p2.position.set(rx + 1.12, y + 0.205, rz - 0.52);
    p2.castShadow = true;
    group.add(p1, p2);

    // Low Wooden Coffee Table in front of sofa + 2 stacked art books
    const ctGeos: THREE.BufferGeometry[] = [];
    const ctx = rx;
    const ctz = -13.95;
    pushBox(ctGeos, ctx, y + 0.42, ctz, 1.12, 0.04, 0.62);
    [
      [ctx - 0.48, ctz - 0.24],
      [ctx + 0.48, ctz - 0.24],
      [ctx - 0.48, ctz + 0.24],
      [ctx + 0.48, ctz + 0.24],
    ].forEach(([lx, lz]) => {
      pushBox(ctGeos, lx, y + 0.21, lz, 0.042, 0.4, 0.042);
    });
    const ctMesh = new THREE.Mesh(safeMerge(ctGeos), woodShelfMat);
    ctMesh.castShadow = true;
    ctMesh.receiveShadow = true;
    disposables.push(ctMesh.geometry);
    group.add(ctMesh);

    const artBookGeo = new THREE.BoxGeometry(0.28, 0.028, 0.21);
    const openPageGeo = new THREE.BoxGeometry(0.32, 0.016, 0.22);
    disposables.push(artBookGeo, openPageGeo);
    const b1 = new THREE.Mesh(artBookGeo, poufTerracottaMat);
    b1.position.set(ctx - 0.22, y + 0.454, ctz + 0.04);
    b1.rotation.y = 0.24;
    const b2 = new THREE.Mesh(openPageGeo, paperMat);
    b2.position.set(ctx + 0.22, y + 0.448, ctz - 0.03);
    b2.rotation.y = -0.18;
    group.add(b1, b2);
  }

  // --- 6. Three Standing Catalog PC Kiosks (Pedestal stands matching c2-catalog-pc-1..3) ---
  {
    const kioskZs = [-15.0, -16.4, -17.8];
    const kx = -55.4;
    const postGeos: THREE.BufferGeometry[] = [];
    const topGeos: THREE.BufferGeometry[] = [];
    kioskZs.forEach((kz) => {
      // Heavy grounded steel base plate + upright pedestal column
      pushBox(postGeos, kx, y + 0.02, kz, 0.48, 0.04, 0.48);
      pushBox(postGeos, kx - 0.08, y + 0.52, kz, 0.11, 1.0, 0.14);
      // Standing oak counter desk at y + 1.02 (matching addPcWorkstation deskTopY = y + 1.04)
      pushBox(topGeos, kx + 0.04, y + 1.02, kz, 0.62, 0.04, 0.72);
    });
    const kPostMesh = new THREE.Mesh(safeMerge(postGeos), steelMat);
    const kTopMesh = new THREE.Mesh(safeMerge(topGeos), woodShelfMat);
    kPostMesh.castShadow = true;
    kTopMesh.castShadow = true;
    group.add(kPostMesh, kTopMesh);
    disposables.push(kPostMesh.geometry, kTopMesh.geometry);
  }

  // --- 7. Sculpted 3D World Globe on Turned Pedestal (-55.4, y, -19.8) ---
  {
    const gGrp = new THREE.Group();
    gGrp.position.set(-55.4, y, -19.8);
    const pedGeo = new THREE.BoxGeometry(0.42, 0.88, 0.42);
    const pedCapGeo = new THREE.BoxGeometry(0.48, 0.04, 0.48);
    const gFootGeo = new THREE.CylinderGeometry(0.06, 0.11, 0.05, 16);
    const gNeckGeo = new THREE.CylinderGeometry(0.016, 0.022, 0.1, 12);
    const arcGeo = new THREE.TorusGeometry(0.245, 0.011, 8, 28, Math.PI * 1.15);
    const sphereGeo = new THREE.SphereGeometry(0.215, 24, 18);
    disposables.push(pedGeo, pedCapGeo, gFootGeo, gNeckGeo, arcGeo, sphereGeo);

    const ped = new THREE.Mesh(pedGeo, darkWoodMat);
    ped.position.y = 0.44;
    ped.castShadow = true;
    const pedCap = new THREE.Mesh(pedCapGeo, woodShelfMat);
    pedCap.position.y = 0.9;
    const foot = new THREE.Mesh(gFootGeo, brassMat);
    foot.position.y = 0.945;
    const neck = new THREE.Mesh(gNeckGeo, brassMat);
    neck.position.y = 1.01;
    const arc = new THREE.Mesh(arcGeo, brassMat);
    arc.position.y = 1.24;
    arc.rotation.z = -Math.PI * 0.68;
    const sphere = new THREE.Mesh(sphereGeo, globeMat);
    sphere.position.y = 1.24;
    sphere.rotation.z = THREE.MathUtils.degToRad(23.5);
    sphere.castShadow = true;
    gGrp.add(ped, pedCap, foot, neck, arc, sphere);
    group.add(gGrp);
  }

  // --- 8. Slanted Magazine Display Rack (East wall north of door: x = -49.45, z = -18.5 .. -20.5) ---
  {
    const mGrp = new THREE.Group();
    mGrp.position.set(-49.42, y, -19.5);
    mGrp.rotation.y = -Math.PI * 0.5; // faces West (-x) into room
    const rackGeos: THREE.BufferGeometry[] = [];
    // Side panels & back frame
    pushBox(rackGeos, -0.78, 0.72, 0, 0.036, 1.44, 0.42);
    pushBox(rackGeos, 0.78, 0.72, 0, 0.036, 1.44, 0.42);
    pushBox(rackGeos, 0, 0.72, -0.18, 1.54, 1.4, 0.025);
    // 3 slanted magazine tiers with front lips
    [0.36, 0.76, 1.16].forEach((ty) => {
      const shelf = new THREE.BoxGeometry(1.52, 0.022, 0.3);
      shelf.rotateX(0.52);
      shelf.translate(0, ty, 0.02);
      rackGeos.push(shelf);
      pushBox(rackGeos, 0, ty - 0.06, 0.15, 1.52, 0.045, 0.018);
    });
    const rackMesh = new THREE.Mesh(safeMerge(rackGeos), woodShelfMat);
    rackMesh.castShadow = true;
    disposables.push(rackMesh.geometry);
    mGrp.add(rackMesh);

    // Colorful upright magazines displayed on the 3 slanted tiers (InstancedMesh)
    const magGeo = new THREE.BoxGeometry(0.21, 0.28, 0.012);
    disposables.push(magGeo);
    const magInst = new THREE.InstancedMesh(magGeo, mats.white, 15);
    const magCols = [0xe11d48, 0x2563eb, 0xd97706, 0x059669, 0x7c3aed, 0x0284c7, 0xdc2626, 0x0d9488];
    let mi = 0;
    [0.44, 0.84, 1.24].forEach((ty) => {
      for (let k = 0; k < 5; k++) {
        dummy.position.set(-0.56 + k * 0.28, ty, 0.05);
        dummy.rotation.set(-0.34, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        magInst.setMatrixAt(mi, dummy.matrix);
        tmpColor.setHex(magCols[(mi * 3 + 1) % magCols.length]);
        magInst.setColorAt(mi, tmpColor);
        mi++;
      }
    });
    finalizeInstancedMesh(magInst);
    mGrp.add(magInst);
    group.add(mGrp);
  }

  // --- 9. Classic Library Newspaper Stand (South-Center: x = -55.8, z = -12.68) ---
  {
    const nGrp = new THREE.Group();
    nGrp.position.set(-55.85, y, -12.68);
    const frameGeos: THREE.BufferGeometry[] = [];
    // Stepped A-frame steel side stands + base feet
    [-0.36, 0.36].forEach((sx) => {
      pushBox(frameGeos, sx, 0.02, 0, 0.04, 0.04, 0.46);
      pushBox(frameGeos, sx, 0.56, 0.06, 0.032, 1.1, 0.032);
      pushBox(frameGeos, sx, 0.46, -0.08, 0.032, 0.88, 0.032);
    });
    const fMesh = new THREE.Mesh(safeMerge(frameGeos), steelMat);
    fMesh.castShadow = true;
    disposables.push(fMesh.geometry);
    nGrp.add(fMesh);

    // 4 horizontal wooden newspaper rods + draped folded newspapers
    const rodGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.78, 8);
    rodGeo.rotateZ(Math.PI * 0.5);
    const paperSheetGeo = new THREE.BoxGeometry(0.52, 0.36, 0.016);
    disposables.push(rodGeo, paperSheetGeo);
    for (let i = 0; i < 4; i++) {
      const ry = 0.68 + i * 0.12;
      const rz = -0.09 + i * 0.055;
      const rod = new THREE.Mesh(rodGeo, woodShelfMat);
      rod.position.set(0, ry, rz);
      const sheet = new THREE.Mesh(paperSheetGeo, paperMat);
      sheet.position.set(0, ry - 0.18, rz);
      nGrp.add(rod, sheet);
    }
    group.add(nGrp);
  }

  // Quality preset scaling: High 3,200+ books | Medium 1,500 books | Low 600 books + distant shelf impostors
  const setQuality = (q: QualityPreset) => {
    if (q === 'high') {
      booksInst.count = totalBooks;
      lowImpostors.forEach((m) => {
        m.visible = false;
      });
    } else if (q === 'medium') {
      // every book: one instanced draw either way, and the cut left whole stacks empty with no impostor over them
      booksInst.count = totalBooks;
      lowImpostors.forEach((m) => {
        m.visible = false;
      });
    } else {
      booksInst.count = Math.min(600, totalBooks);
      lowImpostors.forEach((m) => {
        m.visible = true;
      });
    }
  };
  setQuality(initialQuality);

  const cullChunks = [buildRoomChunkRecord('library-c2', 2, false, group)];
  const registeredIds: string[] = [];
  let savedRegistry: InteractionRegistry | null = null;

  const isInsideLibrary = (px: number, py: number, pz: number): boolean =>
    Math.abs(py - y) < 2.2 &&
    px >= zone.x0 - 0.3 &&
    px <= zone.x1 + 0.3 &&
    pz >= zone.z0 - 0.3 &&
    pz <= zone.z1 + 0.3;

  const registerInteractables = (
    registry: InteractionRegistry,
    callbacks: LibraryInteractCallbacks,
  ) => {
    savedRegistry = registry;
    const shelfLabels = [
      'Mumtoz nasr javoni',
      'Tarix va memuar javoni',
      'Badiiy adabiyot javoni',
      "She'riyat javoni",
      'Barcha kitoblar javoni',
    ];
    stackXs.forEach((sx, idx) => {
      const shelfLabel = shelfLabels[idx] ?? 'Kitob javoni';
      [-15.35, -18.25].forEach((sz, bayIdx) => {
        const id = `lib-shelf-${idx}-${bayIdx}`;
        registeredIds.push(id);
        registry.register(
          {
            id,
            kind: 'libraryShelf',
            position: new THREE.Vector3(sx, y + 1.32, sz),
            radius: 2.15,
            icon: 'book-open',
            minDot: 0.32,
            action: 'Kitob tanlash',
            label: shelfLabel,
            canUse: (ctx) => !ctx.isFly && !ctx.isBusy && !ctx.inElevator,
            use: () => callbacks.onOpenShelf(idx === 4 ? -1 : idx),
          },
          ['left-library-2'],
        );
      });
    });

    // North perimeter wall shelf right beside the study tables so books are reachable near the entrance too
    [
      { id: 'lib-wall-shelf-e', x: -52.8, z: -20.95, idx: -1, label: 'Kutubxona javoni' },
      { id: 'lib-wall-shelf-w', x: -55.2, z: -20.95, idx: 0, label: 'Mumtoz nasr javoni' },
    ].forEach((ws) => {
      registeredIds.push(ws.id);
      registry.register(
        {
          id: ws.id,
          kind: 'libraryShelf',
          position: new THREE.Vector3(ws.x, y + 1.32, ws.z),
          radius: 1.9,
          icon: 'book-open',
          minDot: 0.38,
          action: 'Kitob tanlash',
          label: ws.label,
          canUse: (ctx) => !ctx.isFly && !ctx.isBusy && !ctx.inElevator,
          use: () => callbacks.onOpenShelf(ws.idx),
        },
        ['left-library-2'],
      );
    });

    // Interactive study table chairs (EXACT coordinates matching interiorBuilder.ts) + blue reading lounge sofa
    const seats: Array<{ id: string; x: number; z: number; yaw: number; eyeOffset: number; label: string; radius: number }> = [
      { id: 'lib-seat-1', x: -53.9, z: -18.74, yaw: 0, eyeOffset: 1.08, label: "O'qish stuli", radius: 1.15 },
      { id: 'lib-seat-2', x: -53.2, z: -18.74, yaw: 0, eyeOffset: 1.08, label: "O'qish stuli", radius: 1.15 },
      { id: 'lib-seat-3', x: -52.5, z: -18.74, yaw: 0, eyeOffset: 1.08, label: "O'qish stuli", radius: 1.15 },
      { id: 'lib-seat-4', x: -51.02, z: -18.74, yaw: 0, eyeOffset: 1.08, label: "O'qish stuli", radius: 1.15 },
      { id: 'lib-seat-5', x: -50.28, z: -18.74, yaw: 0, eyeOffset: 1.08, label: "O'qish stuli", radius: 1.1 },
      { id: 'lib-sofa-1', x: -53.6, z: -12.82, yaw: 0, eyeOffset: 1.02, label: "O'qish divani", radius: 1.45 },
    ];
    seats.forEach((s) => {
      registeredIds.push(s.id);
      const seatPos = new THREE.Vector3(s.x, y, s.z);
      registry.register(
        {
          id: s.id,
          kind: 'readingSeat',
          position: new THREE.Vector3(s.x, y + 0.52, s.z),
          radius: s.radius,
          icon: 'armchair',
          minDot: 0.58,
          action: "O'tirib o'qish / dam olish",
          label: s.label,
          canUse: (ctx) => !ctx.isFly && !ctx.isBusy && !ctx.inElevator,
          use: () => callbacks.onSitReadingChair(seatPos, s.yaw, s.eyeOffset),
        },
        ['left-library-2'],
      );
    });
  };

  return {
    group,
    cullChunks,
    setQuality,
    registerInteractables,
    isInsideLibrary,
    dispose: () => {
      if (savedRegistry) {
        registeredIds.forEach((id) => savedRegistry?.unregister(id));
      }
      disposables.forEach((d) => d.dispose());
    },
  };
}
