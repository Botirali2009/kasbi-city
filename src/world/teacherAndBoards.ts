import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GeometryBuilder } from '../engine/geometryBuilder';
import type { QualityPreset } from '../types/scene';

export interface TeacherBoardsHandle {
  group: THREE.Group;
  update: () => void;
  setQuality: (quality: QualityPreset) => void;
  dispose: () => void;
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

function makeRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.min(r, hw * 0.45, hh * 0.45);
  const s = new THREE.Shape();
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}

/** Creates a crisp clean analog clock dial texture (without static hands so live 3D hands shine). */
function createClockFaceTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  const cx = 128;
  const cy = 128;

  g.fillStyle = '#f8f9fb';
  g.beginPath();
  g.arc(cx, cy, 124, 0, Math.PI * 2);
  g.fill();

  // Subtle recessed inner ring
  g.strokeStyle = '#d6dce5';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(cx, cy, 114, 0, Math.PI * 2);
  g.stroke();

  // 60 minute ticks & 12 bold hour ticks
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 - Math.PI * 0.5;
    const isHour = i % 5 === 0;
    const r0 = isHour ? 92 : 102;
    const r1 = 110;
    g.strokeStyle = isHour ? '#1e293b' : '#94a3b8';
    g.lineWidth = isHour ? (i % 15 === 0 ? 5 : 3.5) : 1.5;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    g.stroke();
  }

  // Subtle geometric quarter markers (clean minimalist dial without text clutter)
  g.fillStyle = '#1e293b';
  for (let q = 0; q < 4; q++) {
    const a = (q / 4) * Math.PI * 2 - Math.PI * 0.5;
    g.beginPath();
    g.arc(cx + Math.cos(a) * 80, cy + Math.sin(a) * 80, 4.5, 0, Math.PI * 2);
    g.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Builds a clean teacher desk tabletop (beveled 1.48m × 0.72m) with local +X facing students. */
function createTeacherTopGeo(): THREE.BufferGeometry {
  const shape = makeRoundedRectShape(0.72, 1.48, 0.028);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.rotateX(Math.PI * 0.5);
  geo.translate(0, 0.752, 0);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getZ(i) * 0.75, pos.getX(i) * 0.75);
  }
  return normalizeGeo(geo);
}

/** Builds the teacher desk pedestal (3-drawer tumba on right side + side panel + front modesty panel). */
function createTeacherBodyGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Left leg gable panel
  const leftLeg = new THREE.BoxGeometry(0.64, 0.725, 0.036);
  leftLeg.translate(0, 0.3625, -0.68);
  parts.push(leftLeg);

  // Front modesty panel (facing students at +X)
  const mod = new THREE.BoxGeometry(0.028, 0.52, 1.36);
  mod.translate(0.31, 0.46, 0);
  parts.push(mod);

  // Right-side 3-drawer cabinet pedestal (tumba)
  const tumba = new THREE.BoxGeometry(0.62, 0.71, 0.42);
  tumba.translate(0, 0.365, 0.49);
  parts.push(tumba);

  // 3 protruding drawer faces on teacher side (-X)
  for (let d = 0; d < 3; d++) {
    const face = new THREE.BoxGeometry(0.018, 0.2, 0.39);
    face.translate(-0.315, 0.16 + d * 0.22, 0.49);
    parts.push(face);
  }

  return safeMerge(parts);
}

/** Drawer metallic handles + laptop keyboard/bezel accents + mouse + pen cup for teacher desk. */
function createTeacherHardwareGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // 3 brushed drawer handles on tumba
  for (let d = 0; d < 3; d++) {
    const h = new THREE.BoxGeometry(0.018, 0.014, 0.11);
    h.translate(-0.33, 0.17 + d * 0.22, 0.49);
    parts.push(h);
  }
  // Recessed dark chiclet keyboard block & trackpad on laptop deck
  const kbDeck = new THREE.BoxGeometry(0.115, 0.004, 0.285);
  kbDeck.translate(-0.008, 0.771, -0.1);
  parts.push(kbDeck);

  // Subtle individual key rows for crisp close-up detail
  for (let r = 0; r < 5; r++) {
    const row = new THREE.BoxGeometry(0.014, 0.003, 0.265);
    row.translate(-0.05 + r * 0.021, 0.774, -0.1);
    parts.push(row);
  }

  const trackpad = new THREE.BoxGeometry(0.068, 0.003, 0.105);
  trackpad.translate(-0.108, 0.771, -0.1);
  parts.push(trackpad);

  // Cylindrical hinge bar connecting aluminum deck and slim display lid
  const hinge = new THREE.CylinderGeometry(0.0065, 0.0065, 0.24, 10);
  hinge.rotateX(Math.PI * 0.5);
  hinge.translate(0.068, 0.772, -0.1);
  parts.push(hinge);

  // Slim matte-black display bezel frame (facing teacher -X)
  const bezel = new THREE.BoxGeometry(0.004, 0.214, 0.342);
  bezel.translate(-0.004, 0.114, 0);
  bezel.rotateZ(-0.22);
  bezel.translate(0.072, 0.772, -0.1);
  parts.push(bezel);

  // Mousepad + sculpted ergonomic wireless mouse
  const pad = new THREE.BoxGeometry(0.2, 0.004, 0.22);
  pad.translate(-0.04, 0.759, 0.22);
  parts.push(pad);

  const mouse = new THREE.SphereGeometry(0.036, 10, 8);
  mouse.scale(1.35, 0.55, 0.85);
  mouse.translate(-0.04, 0.77, 0.22);
  parts.push(mouse);

  // Cylindrical pen cup with 4 angled pens/pencils
  const cup = new THREE.CylinderGeometry(0.036, 0.031, 0.095, 12);
  cup.translate(0.18, 0.804, 0.48);
  parts.push(cup);
  for (let p = 0; p < 4; p++) {
    const pen = new THREE.CylinderGeometry(0.0045, 0.004, 0.145, 6);
    pen.rotateZ((p - 1.5) * 0.14);
    pen.rotateX((p % 2 === 0 ? 1 : -1) * 0.12);
    pen.translate(0.18 + (p - 1.5) * 0.008, 0.84, 0.48 + (p % 2 === 0 ? 0.01 : -0.01));
    parts.push(pen);
  }

  return safeMerge(parts);
}

/** Sleek brushed-aluminum ultrabook unibody chassis & slim lid resting on teacher desk. */
function createTeacherLaptopBodyGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Tapered aluminum lower deck
  const base = new THREE.BoxGeometry(0.235, 0.012, 0.348);
  base.translate(-0.045, 0.764, -0.1);
  parts.push(base);

  // Slim aluminum display back-cover angled comfortably toward seated teacher (-X)
  const lid = new THREE.BoxGeometry(0.007, 0.222, 0.348);
  lid.translate(0.002, 0.114, 0);
  lid.rotateZ(-0.22);
  lid.translate(0.072, 0.772, -0.1);
  parts.push(lid);

  return safeMerge(parts);
}

/** Illuminated laptop LCD panel inset cleanly inside the angled display bezel facing teacher (-X). */
function createTeacherLaptopScreenGeo(): THREE.BufferGeometry {
  const plane = new THREE.PlaneGeometry(0.32, 0.194);
  // Default PlaneGeometry faces +Z; rotate so it faces -X (toward teacher chair)
  plane.rotateY(-Math.PI * 0.5);
  plane.translate(-0.0072, 0.116, 0);
  plane.rotateZ(-0.22);
  plane.translate(0.072, 0.772, -0.1);
  return plane;
}

/** Crisp procedural lesson-planner UI texture for teacher ultrabook screens. */
function createTeacherLaptopScreenTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 256, 160);
  grad.addColorStop(0, '#0f2342');
  grad.addColorStop(1, '#1b3b6f');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 160);

  // Clean classroom dashboard window
  g.fillStyle = 'rgba(248,250,252,0.95)';
  g.fillRect(14, 14, 228, 122);
  g.fillStyle = '#1e3a8a';
  g.fillRect(14, 14, 228, 22);
  g.fillStyle = '#ffffff';
  g.font = 'bold 10px sans-serif';
  g.fillText('E-JURNAL · DARS REJASI', 22, 28);

  // Sidebar + structured schedule cards
  g.fillStyle = '#e2e8f0';
  g.fillRect(14, 36, 54, 100);
  g.fillStyle = '#3b82f6';
  g.fillRect(20, 44, 42, 10);
  g.fillStyle = '#94a3b8';
  g.fillRect(20, 60, 38, 7);
  g.fillRect(20, 73, 40, 7);
  g.fillRect(20, 86, 34, 7);

  // Attendance & chart bars
  const barCols = ['#2563eb', '#10b981', '#f59e0b', '#38bdf8', '#6366f1'];
  for (let i = 0; i < 5; i++) {
    const bh = 22 + ((i * 17) % 34);
    g.fillStyle = barCols[i];
    g.fillRect(82 + i * 28, 122 - bh, 18, bh);
  }
  g.fillStyle = '#334155';
  g.fillRect(80, 46, 148, 8);
  g.fillStyle = '#cbd5e1';
  g.fillRect(80, 60, 118, 6);

  // Bottom taskbar
  g.fillStyle = 'rgba(15,23,42,0.92)';
  g.fillRect(0, 142, 256, 18);
  g.fillStyle = '#38bdf8';
  g.fillRect(8, 146, 12, 10);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Stacked paper sheets & open gradebook resting on teacher desk. */
function createTeacherPapersGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const stack1 = new THREE.BoxGeometry(0.22, 0.016, 0.3);
  stack1.rotateY(0.12);
  stack1.translate(0.12, 0.765, -0.45);
  parts.push(stack1);

  const stack2 = new THREE.BoxGeometry(0.21, 0.01, 0.29);
  stack2.rotateY(-0.18);
  stack2.translate(-0.08, 0.762, -0.48);
  parts.push(stack2);

  return safeMerge(parts);
}

/** Rolling soft executive office swivel chair (centered at teacher seat behind desk, facing +X). */
function createTeacherSwivelFrameGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // 5-star base spokes + casters
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const arm = new THREE.BoxGeometry(0.27, 0.026, 0.032);
    arm.translate(0.135, 0.056, 0);
    arm.rotateY(a);
    parts.push(arm);

    const wheel = new THREE.CylinderGeometry(0.024, 0.024, 0.028, 10);
    wheel.rotateX(Math.PI * 0.5);
    wheel.translate(dx * 0.255, 0.024, dz * 0.255);
    parts.push(wheel);
  }
  // Gas lift cylinder
  const cyl = new THREE.CylinderGeometry(0.024, 0.028, 0.36, 10);
  cyl.translate(0, 0.24, 0);
  parts.push(cyl);

  // Armrest loops on both sides
  for (const side of [-1, 1]) {
    const post = new THREE.BoxGeometry(0.032, 0.22, 0.026);
    post.translate(0, 0.55, side * 0.265);
    parts.push(post);
    const pad = new THREE.BoxGeometry(0.28, 0.028, 0.052);
    pad.translate(0.02, 0.67, side * 0.265);
    parts.push(pad);
  }
  return safeMerge(parts);
}

function createTeacherSwivelCushionGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Soft upholstered seat cushion (rounded)
  const seatShape = makeRoundedRectShape(0.46, 0.48, 0.08);
  const seat = new THREE.ExtrudeGeometry(seatShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 2,
    curveSegments: 8,
  });
  seat.rotateX(Math.PI * 0.5);
  seat.translate(0, 0.49, 0);
  parts.push(seat);

  // High-back ergonomic lumbar backrest
  const backShape = makeRoundedRectShape(0.46, 0.56, 0.09);
  const back = new THREE.ExtrudeGeometry(backShape, {
    depth: 0.042,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 2,
    curveSegments: 8,
  });
  back.rotateY(Math.PI * 0.5);
  back.rotateZ(0.1);
  back.translate(-0.23, 0.8, 0);
  parts.push(back);

  return safeMerge(parts);
}

/**
 * Builds Stage 2 Part 2:
 * - Instanced modern Teacher Stations (desk with 3-drawer tumba, laptop, papers, pen cup, rolling office chair)
 * - Smartboard wall hardware (slim dark aluminum bezel, top webcam bar, flanking speakers, marker tray & markers)
 * - Real-time working 3D wall clocks updating hour/minute/second hands to live `new Date()`!
 */
export function buildTeacherAndBoards(
  gb: GeometryBuilder,
  mats: Record<string, THREE.Material>,
  initialQuality: QualityPreset,
): TeacherBoardsHandle {
  const group = new THREE.Group();
  group.name = 'stage2-teacher-and-boards';

  const disposables: Array<{ dispose: () => void }> = [];
  const detailMeshes: THREE.Object3D[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe8eaed, roughness: 0.58, metalness: 0.05 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.34, metalness: 0.52 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: 0x222935, roughness: 0.72, metalness: 0.04 });
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f0, roughness: 0.9, metalness: 0.0 });
  const bezelMat = new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.28, metalness: 0.72 });
  const speakerMat = new THREE.MeshStandardMaterial({ color: 0x242b35, roughness: 0.52, metalness: 0.45 });
  const markerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.38, metalness: 0.08 });
  const laptopBodyMat = new THREE.MeshStandardMaterial({
    color: 0xd4dce6,
    roughness: 0.24,
    metalness: 0.78,
    envMapIntensity: 1.1,
  });
  const laptopScreenTex = createTeacherLaptopScreenTexture();
  const laptopScreenMat = new THREE.MeshStandardMaterial({
    map: laptopScreenTex,
    emissiveMap: laptopScreenTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.58,
    roughness: 0.18,
    metalness: 0.06,
  });
  disposables.push(bodyMat, darkMetalMat, cushionMat, paperMat, bezelMat, speakerMat, markerMat, laptopBodyMat, laptopScreenTex, laptopScreenMat);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // --- 1. Instanced Teacher Workstations ---
  const teachers = gb.teacherStations;
  if (teachers.length > 0) {
    const topGeo = createTeacherTopGeo();
    const bodyGeo = createTeacherBodyGeo();
    const hwGeo = createTeacherHardwareGeo();
    const laptopBodyGeo = createTeacherLaptopBodyGeo();
    const laptopScreenGeo = createTeacherLaptopScreenGeo();
    const paperGeo = createTeacherPapersGeo();
    const chairFrameGeo = createTeacherSwivelFrameGeo();
    const chairCushGeo = createTeacherSwivelCushionGeo();
    disposables.push(topGeo, bodyGeo, hwGeo, laptopBodyGeo, laptopScreenGeo, paperGeo, chairFrameGeo, chairCushGeo);

    const topInst = new THREE.InstancedMesh(topGeo, mats.desk, teachers.length);
    const bodyInst = new THREE.InstancedMesh(bodyGeo, bodyMat, teachers.length);
    const hwInst = new THREE.InstancedMesh(hwGeo, darkMetalMat, teachers.length);
    const lapBodyInst = new THREE.InstancedMesh(laptopBodyGeo, laptopBodyMat, teachers.length);
    const lapScrInst = new THREE.InstancedMesh(laptopScreenGeo, laptopScreenMat, teachers.length);
    const paperInst = new THREE.InstancedMesh(paperGeo, paperMat, teachers.length);
    const cfInst = new THREE.InstancedMesh(chairFrameGeo, darkMetalMat, teachers.length);
    const ccInst = new THREE.InstancedMesh(chairCushGeo, cushionMat, teachers.length);

    topInst.castShadow = true;
    topInst.receiveShadow = true;
    bodyInst.castShadow = true;
    bodyInst.receiveShadow = true;
    lapBodyInst.castShadow = true;
    ccInst.castShadow = true;

    for (let i = 0; i < teachers.length; i++) {
      const t = teachers[i];
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0, t.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      topInst.setMatrixAt(i, dummy.matrix);
      bodyInst.setMatrixAt(i, dummy.matrix);
      hwInst.setMatrixAt(i, dummy.matrix);
      lapBodyInst.setMatrixAt(i, dummy.matrix);
      lapScrInst.setMatrixAt(i, dummy.matrix);
      paperInst.setMatrixAt(i, dummy.matrix);

      // Position executive swivel chair neatly behind the teacher desk (-X in local coords)
      const cos = Math.cos(t.yaw);
      const sin = Math.sin(t.yaw);
      const cx = t.x - 0.64 * cos;
      const cz = t.z + 0.64 * sin;
      dummy.position.set(cx, t.y, cz);
      dummy.rotation.set(0, t.yaw + ((t.seed % 5) - 2) * 0.05, 0);
      dummy.updateMatrix();
      cfInst.setMatrixAt(i, dummy.matrix);
      ccInst.setMatrixAt(i, dummy.matrix);
    }

    [topInst, bodyInst, hwInst, lapBodyInst, lapScrInst, paperInst, cfInst, ccInst].forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      m.frustumCulled = false;
    });
    detailMeshes.push(paperInst);
    group.add(topInst, bodyInst, hwInst, lapBodyInst, lapScrInst, paperInst, cfInst, ccInst);
  }

  // --- 2. Interactive Smartboard Wall Hardware (Frame, Top Camera, Flanking Speakers, Marker Tray + Markers) ---
  const boards = gb.smartBoards;
  if (boards.length > 0) {
    const frameGeo = new THREE.BoxGeometry(1, 1, 0.055);
    const camGeo = new THREE.BoxGeometry(0.19, 0.045, 0.055);
    const spkGeo = new THREE.BoxGeometry(0.085, 0.34, 0.075);
    const trayGeo = new THREE.BoxGeometry(1, 0.032, 0.085);
    const penGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 0.135, 8);
    penGeo.rotateZ(Math.PI * 0.5);
    disposables.push(frameGeo, camGeo, spkGeo, trayGeo, penGeo);

    const frameInst = new THREE.InstancedMesh(frameGeo, bezelMat, boards.length);
    const camInst = new THREE.InstancedMesh(camGeo, bezelMat, boards.length);
    const spkInst = new THREE.InstancedMesh(spkGeo, speakerMat, boards.length * 2);
    const trayInst = new THREE.InstancedMesh(trayGeo, mats.rail, boards.length);
    const markerInst = new THREE.InstancedMesh(penGeo, markerMat, boards.length * 3);

    const markerColors = [0x111827, 0x2563eb, 0xdc2626];

    for (let i = 0; i < boards.length; i++) {
      const b = boards[i];
      const yaw = Math.atan2(b.nx, b.nz);
      const rx = b.nz;
      const rz = -b.nx;

      // Slim aluminum outer bezel housing
      dummy.position.set(b.x + b.nx * 0.028, b.y, b.z + b.nz * 0.028);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(b.w + 0.08, b.h + 0.08, 1);
      dummy.updateMatrix();
      frameInst.setMatrixAt(i, dummy.matrix);

      // Small conference webcam centered on top bezel
      dummy.position.set(b.x + b.nx * 0.04, b.y + b.h * 0.5 + 0.062, b.z + b.nz * 0.04);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      camInst.setMatrixAt(i, dummy.matrix);

      // Flanking acoustic speakers on left & right sides
      for (let s = 0; s < 2; s++) {
        const side = s === 0 ? -1 : 1;
        const off = side * (b.w * 0.5 + 0.11);
        dummy.position.set(b.x + b.nx * 0.038 + rx * off, b.y, b.z + b.nz * 0.038 + rz * off);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        spkInst.setMatrixAt(i * 2 + s, dummy.matrix);
      }

      // Bottom stylus / marker tray
      dummy.position.set(b.x + b.nx * 0.068, b.y - b.h * 0.5 - 0.05, b.z + b.nz * 0.068);
      dummy.scale.set(b.w * 0.65, 1, 1);
      dummy.updateMatrix();
      trayInst.setMatrixAt(i, dummy.matrix);

      // 3 colored markers resting on tray
      for (let m = 0; m < 3; m++) {
        const mOff = (m - 1) * 0.17;
        dummy.position.set(b.x + b.nx * 0.075 + rx * mOff, b.y - b.h * 0.5 - 0.028, b.z + b.nz * 0.075 + rz * mOff);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        markerInst.setMatrixAt(i * 3 + m, dummy.matrix);
        color.setHex(markerColors[m]);
        markerInst.setColorAt(i * 3 + m, color);
      }
    }

    [frameInst, camInst, spkInst, trayInst, markerInst].forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      m.frustumCulled = false;
    });
    if (markerInst.instanceColor) markerInst.instanceColor.needsUpdate = true;
    detailMeshes.push(camInst, spkInst, markerInst);
    group.add(frameInst, camInst, spkInst, trayInst, markerInst);
  }

  // --- 3. Real-Time Working 3D Wall Clocks ---
  const clocks = gb.liveClocks;
  let hourInst: THREE.InstancedMesh | null = null;
  let minInst: THREE.InstancedMesh | null = null;
  let secInst: THREE.InstancedMesh | null = null;
  let lastSecond = -1;

  if (clocks.length > 0) {
    const faceTex = createClockFaceTexture();
    const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.35, metalness: 0.02 });
    const clockBezelMat = new THREE.MeshStandardMaterial({ color: 0x262c36, roughness: 0.32, metalness: 0.65 });
    const handDarkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4, metalness: 0.3 });
    const handRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3, metalness: 0.2 });

    // Unit-radius clock parts (scaled by clock.radius, local +Z faces outward along (nx, nz))
    const rimGeo = new THREE.TorusGeometry(1.0, 0.075, 10, 28);
    const backGeo = new THREE.CylinderGeometry(1.0, 1.0, 0.14, 24);
    backGeo.rotateX(Math.PI * 0.5);
    backGeo.translate(0, 0, -0.04);
    const dialGeo = new THREE.CircleGeometry(0.95, 24);
    dialGeo.translate(0, 0, 0.036);
    const pinGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.05, 10);
    pinGeo.rotateX(Math.PI * 0.5);
    pinGeo.translate(0, 0, 0.055);

    // Hands pivoted at (0, 0) pointing straight UP (+Y = 12 o'clock)
    const hourGeo = new THREE.BoxGeometry(0.085, 0.54, 0.016);
    hourGeo.translate(0, 0.22, 0.048);
    const minGeo = new THREE.BoxGeometry(0.056, 0.78, 0.014);
    minGeo.translate(0, 0.33, 0.058);
    const secGeo = new THREE.BoxGeometry(0.026, 0.88, 0.01);
    secGeo.translate(0, 0.34, 0.068);

    disposables.push(faceTex, faceMat, clockBezelMat, handDarkMat, handRedMat, rimGeo, backGeo, dialGeo, pinGeo, hourGeo, minGeo, secGeo);

    const rimInst = new THREE.InstancedMesh(rimGeo, clockBezelMat, clocks.length);
    const backInst = new THREE.InstancedMesh(backGeo, clockBezelMat, clocks.length);
    const dialInst = new THREE.InstancedMesh(dialGeo, faceMat, clocks.length);
    const pinInst = new THREE.InstancedMesh(pinGeo, handDarkMat, clocks.length);
    hourInst = new THREE.InstancedMesh(hourGeo, handDarkMat, clocks.length);
    minInst = new THREE.InstancedMesh(minGeo, handDarkMat, clocks.length);
    secInst = new THREE.InstancedMesh(secGeo, handRedMat, clocks.length);

    for (let i = 0; i < clocks.length; i++) {
      const c = clocks[i];
      const yaw = Math.atan2(c.nx, c.nz);
      dummy.position.set(c.x + c.nx * 0.022, c.y, c.z + c.nz * 0.022);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(c.radius);
      dummy.updateMatrix();
      rimInst.setMatrixAt(i, dummy.matrix);
      backInst.setMatrixAt(i, dummy.matrix);
      dialInst.setMatrixAt(i, dummy.matrix);
      pinInst.setMatrixAt(i, dummy.matrix);
    }

    [rimInst, backInst, dialInst, pinInst, hourInst, minInst, secInst].forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      m.frustumCulled = false;
    });
    group.add(rimInst, backInst, dialInst, pinInst, hourInst, minInst, secInst);
  }

  const updateClocks = () => {
    if (!hourInst || !minInst || !secInst || clocks.length === 0) return;
    const now = new Date();
    const s = now.getSeconds();
    if (s === lastSecond) return;
    lastSecond = s;

    const m = now.getMinutes() + s / 60;
    const h = (now.getHours() % 12) + m / 60;

    // Clockwise rotation around local +Z is NEGATIVE Z rotation
    const secAng = -(s / 60) * Math.PI * 2;
    const minAng = -(m / 60) * Math.PI * 2;
    const hourAng = -(h / 12) * Math.PI * 2;

    for (let i = 0; i < clocks.length; i++) {
      const c = clocks[i];
      const yaw = Math.atan2(c.nx, c.nz);
      dummy.position.set(c.x + c.nx * 0.022, c.y, c.z + c.nz * 0.022);
      dummy.scale.setScalar(c.radius);

      dummy.rotation.order = 'YXZ';
      dummy.rotation.set(0, yaw, hourAng);
      dummy.updateMatrix();
      hourInst.setMatrixAt(i, dummy.matrix);

      dummy.rotation.set(0, yaw, minAng);
      dummy.updateMatrix();
      minInst.setMatrixAt(i, dummy.matrix);

      dummy.rotation.set(0, yaw, secAng);
      dummy.updateMatrix();
      secInst.setMatrixAt(i, dummy.matrix);
    }
    hourInst.instanceMatrix.needsUpdate = true;
    minInst.instanceMatrix.needsUpdate = true;
    secInst.instanceMatrix.needsUpdate = true;
  };
  updateClocks();

  const applyQuality = (q: QualityPreset) => {
    const showDetails = q !== 'low';
    for (let i = 0; i < detailMeshes.length; i++) {
      detailMeshes[i].visible = showDetails;
    }
  };
  applyQuality(initialQuality);

  return {
    group,
    update: updateClocks,
    setQuality: applyQuality,
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
