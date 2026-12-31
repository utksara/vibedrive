// Unified Static Open-World Pune 3D World Builder:
// - Builds ONE permanent 2.7km x 2.7km static Pune city with all 6 landmarks simultaneously!
// - Sculpted Western Sahyadri ridge + central Vetal Tekdi + NW Waterfall Ghat canyon
// - Interconnected 4-lane Pune boulevards, smooth intersection pads, medians, streetlights
// - Hundreds of 10–24 floor Pune towers with glowing windows & aviation beacons + AABB colliders
// - Live 3D glowing GPS route guide ribbon on the road & glowing beacon pillar at active target!

import * as THREE from 'three';
import { WORLD_BOUNDS } from './map.js';
import { TIMINGS, getCityLightDistribution } from './config.js';
import { NativePuneTreeSystem } from './trees.js';
import { NativePuneBuildingSystem } from './buildings.js';
import { disposeThreeObject } from './loaders/multiResLoader.js';

function markShared(obj) {
  if (obj) {
    obj.userData = obj.userData || {};
    obj.userData.shared = true;
  }
  return obj;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createRoadTexture(hasMedian = true) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#252830';
  ctx.fillRect(0, 0, 512, 512);

  const rand = mulberry32(9001 + (hasMedian ? 1 : 2));
  for (let i = 0; i < 12000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const v = 28 + Math.floor(rand() * 22);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Pune yellow-black outer kerb markers
  for (let y = 0; y < 512; y += 64) {
    ctx.fillStyle = (y / 64) % 2 === 0 ? '#d9a42a' : '#1b1d22';
    ctx.fillRect(0, y, 12, 64);
    ctx.fillRect(500, y, 12, 64);
  }

  // Outer solid white edge stripes
  ctx.fillStyle = '#d8dce3';
  ctx.fillRect(20, 0, 6, 512);
  ctx.fillRect(486, 0, 6, 512);

  if (hasMedian) {
    ctx.fillStyle = '#d7a53e';
    ctx.fillRect(228, 0, 6, 512);
    ctx.fillRect(278, 0, 6, 512);
    ctx.fillStyle = '#3b4048';
    ctx.fillRect(234, 0, 44, 512);
    ctx.fillStyle = '#e5e9f0';
    for (let y = 24; y < 512; y += 128) {
      ctx.fillRect(132, y, 6, 68);
      ctx.fillRect(374, y, 6, 68);
    }
  } else {
    // Center double dashed yellow line (easy to turn & U-turn cleanly!)
    ctx.fillStyle = '#e0b044';
    for (let y = 20; y < 512; y += 96) {
      ctx.fillRect(249, y, 5, 52);
      ctx.fillRect(258, y, 5, 52);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 6-Lane Indian National Highway Texture (3 lanes per carriageway + shoulder lines + concrete median zone)
function createHighwayTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Rich dark fresh expressway asphalt
  ctx.fillStyle = '#20242c';
  ctx.fillRect(0, 0, 512, 512);

  const rand = mulberry32(9055);
  for (let i = 0; i < 14000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const v = 24 + Math.floor(rand() * 20);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Outer shoulder tarmac edge strips + solid white highway edge lines
  ctx.fillStyle = '#2d323c';
  ctx.fillRect(0, 0, 22, 512);
  ctx.fillRect(490, 0, 22, 512);
  ctx.fillStyle = '#e8edf5';
  ctx.fillRect(22, 0, 6, 512);
  ctx.fillRect(484, 0, 6, 512);

  // Central concrete divider median zone + crisp golden-yellow inner shoulder stripes
  ctx.fillStyle = '#d9a62e';
  ctx.fillRect(232, 0, 5, 512);
  ctx.fillRect(275, 0, 5, 512);
  ctx.fillStyle = '#484d57';
  ctx.fillRect(237, 0, 38, 512);

  // Cat's-eye reflector dots along central median edges
  ctx.fillStyle = '#ffcb47';
  for (let y = 32; y < 512; y += 128) {
    ctx.fillRect(233, y, 4, 8);
    ctx.fillRect(275, y, 4, 8);
  }

  // 3 lanes per side (2 dashed white lane dividers on LEFT carriageway + 2 on RIGHT carriageway!)
  ctx.fillStyle = '#eceff5';
  for (let y = 20; y < 512; y += 128) {
    // Left carriageway (x: 28..232 -> dividers at 96 & 164)
    ctx.fillRect(94, y, 5, 64);
    ctx.fillRect(162, y, 5, 64);
    // Right carriageway (x: 280..484 -> dividers at 348 & 416)
    ctx.fillRect(346, y, 5, 64);
    ctx.fillRect(414, y, 5, 64);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHighwayGantryTexture(marathiTitle, englishTitle, nhCode, directionLine) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Authentic Indian NHAI emerald highway overhead gantry green!
  ctx.fillStyle = '#0d5e3c';
  ctx.fillRect(0, 0, 1024, 256);
  ctx.strokeStyle = '#f2f6f4';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 1004, 236);

  // Yellow-and-white Indian National Highway Shield on left side
  ctx.fillStyle = '#f4c430';
  ctx.fillRect(30, 42, 140, 172);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(30, 126, 140, 88);
  ctx.strokeStyle = '#14171d';
  ctx.lineWidth = 5;
  ctx.strokeRect(30, 42, 140, 172);
  ctx.fillStyle = '#14171d';
  ctx.textAlign = 'center';
  ctx.font = `800 32px ${DEV_FONT}`;
  ctx.fillText('NH', 100, 96);
  ctx.font = `800 40px ${DEV_FONT}`;
  ctx.fillText(nhCode, 100, 184, 128);

  // Bilingual Marathi + English Expressway Name + Directional Arrows
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffecad';
  ctx.font = `700 46px ${DEV_FONT}`;
  ctx.fillText(marathiTitle, 585, 84, 790);

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 34px ${DEV_FONT}`;
  ctx.fillText(englishTitle.toUpperCase(), 585, 148, 790);

  ctx.fillStyle = '#c8f5df';
  ctx.font = `700 28px ${DEV_FONT}`;
  ctx.fillText(directionLine, 585, 206, 790);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const DEV_FONT = "'Noto Sans Devanagari', 'Nirmala UI', 'FreeSans', 'Mangal', system-ui, sans-serif";

function createParkingSignTexture(label, marathiName = '') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 352;
  const ctx = canvas.getContext('2d');

  // Classic Indian traffic-blue P parking board with Marathi Devanagari + English!
  ctx.fillStyle = '#114e96';
  ctx.fillRect(0, 0, 256, 352);
  ctx.strokeStyle = '#f4f7fb';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 236, 332);

  // Crisp bold P symbol
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = `800 132px ${DEV_FONT}`;
  ctx.fillText('P', 128, 146);

  // Divider bar
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillRect(26, 170, 204, 3);

  ctx.fillStyle = '#ffeb99';
  ctx.font = `700 28px ${DEV_FONT}`;
  ctx.fillText('पार्किंग', 128, 212, 214);

  if (marathiName) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `600 22px ${DEV_FONT}`;
    ctx.fillText(marathiName, 128, 252, 216);
  }

  ctx.fillStyle = '#d4ecff';
  ctx.font = `700 20px ${DEV_FONT}`;
  ctx.fillText((label || 'PARKING').toUpperCase(), 128, marathiName ? 294 : 262, 214);

  ctx.fillStyle = '#a8d5ff';
  ctx.font = `600 15px ${DEV_FONT}`;
  ctx.fillText('PARK IN OPEN BAY', 128, 326, 214);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createTurnWarningSignTexture(turnDir = 'right') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');

  // Top Indian IRC Cautionary Red-Bordered Triangle + Bottom Bilingual Marathi/English Auxiliary Plate
  ctx.fillStyle = '#1b2029';
  ctx.fillRect(0, 0, 256, 320);

  // White panel behind triangle
  ctx.fillStyle = '#f4f6f9';
  ctx.fillRect(6, 6, 244, 224);

  // Classic Indian red-bordered equilateral warning triangle
  ctx.beginPath();
  ctx.moveTo(128, 20);
  ctx.lineTo(234, 214);
  ctx.lineTo(22, 214);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 18;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#d62828';
  ctx.stroke();

  // Bold black curved turn arrow inside triangle (Left or Right)
  ctx.save();
  ctx.translate(128, 148);
  if (turnDir === 'left') ctx.scale(-1, 1);
  ctx.strokeStyle = '#14171d';
  ctx.fillStyle = '#14171d';
  ctx.lineWidth = 15;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-16, 42);
  ctx.lineTo(-16, -2);
  ctx.quadraticCurveTo(-16, -24, 10, -24);
  ctx.lineTo(26, -24);
  ctx.stroke();
  // Arrowhead pointing right (mirrored for left)
  ctx.beginPath();
  ctx.moveTo(44, -24);
  ctx.lineTo(14, -44);
  ctx.lineTo(14, -4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Bilingual Marathi + English auxiliary plate at bottom
  ctx.fillStyle = '#f6c333';
  ctx.fillRect(8, 236, 240, 76);
  ctx.strokeStyle = '#14171d';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 238, 236, 72);

  ctx.fillStyle = '#11141a';
  ctx.textAlign = 'center';
  ctx.font = `700 28px ${DEV_FONT}`;
  ctx.fillText(turnDir === 'left' ? 'पुढे डावे वळण' : 'पुढे उजवे वळण', 128, 272, 224);
  ctx.font = `800 18px ${DEV_FONT}`;
  ctx.fillText(turnDir === 'left' ? 'LEFT TURN AHEAD' : 'RIGHT TURN AHEAD', 128, 300, 224);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createChevronCurveTexture(turnDir = 'right') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f5bf24';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#16191f';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 120);

  // Two crisp black highway chevrons indicating curve direction
  ctx.save();
  if (turnDir === 'left') {
    ctx.translate(256, 0);
    ctx.scale(-1, 1);
  }
  ctx.fillStyle = '#16191f';
  for (const ox of [36, 134]) {
    ctx.beginPath();
    ctx.moveTo(ox, 16);
    ctx.lineTo(ox + 44, 16);
    ctx.lineTo(ox + 88, 64);
    ctx.lineTo(ox + 44, 112);
    ctx.lineTo(ox, 112);
    ctx.lineTo(ox + 44, 64);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createBayPStencilTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(235, 242, 250, 0.85)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(64, 64, 48, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(235, 242, 250, 0.9)';
  ctx.textAlign = 'center';
  ctx.font = '800 66px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText('P', 64, 87);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSignTexture(topLine, bottomLine, bgColor = '#14583c', marathiLine = '') {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 200;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 640, 200);
  ctx.strokeStyle = '#f2f5f0';
  ctx.lineWidth = 7;
  ctx.strokeRect(10, 10, 620, 180);

  ctx.textAlign = 'center';
  if (marathiLine) {
    ctx.fillStyle = '#ffebaa';
    ctx.font = `700 40px ${DEV_FONT}`;
    ctx.fillText(marathiLine, 320, 74, 588);

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 29px ${DEV_FONT}`;
    ctx.fillText(topLine, 320, 126, 588);

    ctx.fillStyle = '#d9f0df';
    ctx.font = `600 19px ${DEV_FONT}`;
    ctx.fillText(bottomLine, 320, 166, 588);
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 38px ${DEV_FONT}`;
    ctx.fillText(topLine, 320, 88, 588);

    ctx.fillStyle = '#d9f0df';
    ctx.font = `600 23px ${DEV_FONT}`;
    ctx.fillText(bottomLine, 320, 142, 588);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createMistTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(235, 248, 255, 0.72)');
  g.addColorStop(0.5, 'rgba(210, 238, 252, 0.28)');
  g.addColorStop(1, 'rgba(210, 238, 252, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGlowDiscTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(255, 184, 96, 0.62)');
  g.addColorStop(0.45, 'rgba(255, 168, 76, 0.2)');
  g.addColorStop(1, 'rgba(255, 150, 50, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Rich procedural grass & natural earth turf texture tiled seamlessly across Pune & Sahyadri terrain
function createTerrainGrassTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(77312);

  // Neutral-bright warm grass base so vertexColors multiply cleanly without darkening terrain
  ctx.fillStyle = '#c8d0bc';
  ctx.fillRect(0, 0, 512, 512);

  // Soft natural soil/moss mottled patches (tiled cleanly with wrap-around drawing!)
  for (let i = 0; i < 160; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 14 + rand() * 34;
    const shade = rand() < 0.5 ? 'rgba(165, 185, 145, 0.22)' : 'rgba(142, 148, 122, 0.18)';
    ctx.fillStyle = shade;
    for (const ox of [-512, 0, 512]) {
      for (const oy of [-512, 0, 512]) {
        if (x + ox + r < 0 || x + ox - r > 512 || y + oy + r < 0 || y + oy - r > 512) continue;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Thousands of fine multi-tone grass blades & tufts!
  for (let i = 0; i < 6500; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const len = 4 + rand() * 9;
    const ang = -Math.PI * 0.5 + (rand() - 0.5) * 0.9;
    const tone = rand();
    if (tone < 0.35) ctx.strokeStyle = 'rgba(135, 166, 112, 0.45)';
    else if (tone < 0.72) ctx.strokeStyle = 'rgba(196, 214, 164, 0.48)';
    else ctx.strokeStyle = 'rgba(158, 148, 118, 0.32)';
    ctx.lineWidth = 1.0 + rand() * 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Tiny wild meadow & dry grass micro-specks
  for (let i = 0; i < 900; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    ctx.fillStyle = rand() < 0.5 ? 'rgba(225, 232, 202, 0.38)' : 'rgba(116, 134, 98, 0.35)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Typical Indian Footpath / Sidewalk Interlocking Grey & Terracotta Paver Block Texture
function createIndianSidewalkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(411022);

  // Sandy cement mortar joints
  ctx.fillStyle = '#85817a';
  ctx.fillRect(0, 0, 256, 512);

  const cols = 4;
  const rows = 12;
  const cw = 256 / cols;
  const rh = 512 / rows;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const px = c * cw + offset;
      const py = r * rh;
      // Authentic Pune municipal alternating cement-grey & muted terracotta-red paver blocks!
      const isTerracotta = (r + c) % 3 === 0;
      const v = Math.floor((rand() - 0.5) * 14);
      if (isTerracotta) {
        ctx.fillStyle = `rgb(${154 + v}, ${112 + v}, ${96 + v})`;
      } else {
        ctx.fillStyle = `rgb(${158 + v}, ${156 + v}, ${150 + v})`;
      }
      // Subtle zig-zag notched interlocking paver block silhouette
      ctx.beginPath();
      ctx.moveTo(px + 2, py + 2);
      ctx.lineTo(px + cw - 2, py + 2);
      ctx.lineTo(px + cw - 4, py + rh * 0.5);
      ctx.lineTo(px + cw - 2, py + rh - 2);
      ctx.lineTo(px + 2, py + rh - 2);
      ctx.lineTo(px + 4, py + rh * 0.5);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Tactile yellow pedestrian strip near the curb edge (common on modern Pune Smart City sidewalks!)
  ctx.fillStyle = 'rgba(208, 174, 86, 0.52)';
  ctx.fillRect(14, 0, 12, 512);
  for (let y = 8; y < 512; y += 20) {
    ctx.fillStyle = 'rgba(130, 108, 48, 0.32)';
    ctx.fillRect(16, y, 8, 6);
  }

  // Subtle pedestrian dust & grime speckling
  for (let i = 0; i < 2200; i++) {
    const x = rand() * 256;
    const y = rand() * 512;
    ctx.fillStyle = rand() < 0.5 ? 'rgba(60,55,48,0.09)' : 'rgba(220,214,200,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createIndianKerbTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const blocks = 8;
  const bw = 512 / blocks;
  for (let i = 0; i < blocks; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#f0ece1' : '#1b1e24';
    ctx.fillRect(i * bw, 0, bw, 64);
    // Subtle concrete joint seam
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fillRect(i * bw, 0, 2, 64);
  }
  // Top concrete bevel highlight & bottom street weathering
  const topGrad = ctx.createLinearGradient(0, 0, 0, 14);
  topGrad.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
  topGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, 512, 14);

  const botGrad = ctx.createLinearGradient(0, 44, 0, 64);
  botGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  botGrad.addColorStop(1, 'rgba(0, 0, 0, 0.35)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, 44, 512, 20);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(6, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createRoundaboutGlowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 6, 128, 128, 124);
  g.addColorStop(0, 'rgba(255, 236, 178, 0.94)');
  g.addColorStop(0.28, 'rgba(255, 212, 128, 0.56)');
  g.addColorStop(0.62, 'rgba(255, 184, 92, 0.18)');
  g.addColorStop(1, 'rgba(255, 165, 65, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChowkPlaqueTexture(chowkName, era = '', marathiName = '') {
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 188;
  const ctx = canvas.getContext('2d');

  // Rich Maharashtra heritage maroon-bronze memorial nameplate (Bilingual Marathi Devanagari + English!)
  ctx.fillStyle = '#291713';
  ctx.fillRect(0, 0, 720, 188);
  ctx.strokeStyle = '#e5b863';
  ctx.lineWidth = 7;
  ctx.strokeRect(8, 8, 704, 172);
  ctx.strokeStyle = 'rgba(229, 184, 99, 0.42)';
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, 688, 156);

  ctx.textAlign = 'center';
  if (marathiName) {
    ctx.fillStyle = '#ffebad';
    ctx.font = `700 40px ${DEV_FONT}`;
    ctx.fillText(marathiName, 360, 72, 668);

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 25px ${DEV_FONT}`;
    ctx.fillText((chowkName || 'PUNE CHOWK').toUpperCase(), 360, 120, 668);

    ctx.fillStyle = '#e8be6b';
    ctx.font = `600 18px ${DEV_FONT}`;
    const sub = era ? `${era}  ·  महाराष्ट्र गौरव चौक · PUNE` : 'महाराष्ट्र गौरव चौक · PUNE';
    ctx.fillText(sub, 360, 156, 660);
  } else {
    ctx.fillStyle = '#fff5df';
    ctx.font = `700 32px ${DEV_FONT}`;
    ctx.fillText((chowkName || 'PUNE CHOWK').toUpperCase(), 360, 92, 660);

    ctx.fillStyle = '#f0c878';
    ctx.font = `600 20px ${DEV_FONT}`;
    const sub = era ? `${era}  ·  MAHARASHTRA HERITAGE CHOWK` : 'MAHARASHTRA HERITAGE CHOWK · PUNE';
    ctx.fillText(sub, 360, 138, 650);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const WATERFALL_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const WATERFALL_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform vec3 uWaterTint;
  uniform vec3 uFoamTint;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    float edgeMask = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
    vec2 flow1 = vec2(vUv.x * 9.0, vUv.y * 5.0 + uTime * 1.45);
    vec2 flow2 = vec2(vUv.x * 18.0 + 3.1, vUv.y * 9.0 + uTime * 2.2);
    float n1 = noise(flow1);
    float n2 = noise(flow2);
    float streaks = smoothstep(0.28, 0.78, n1 * 0.62 + n2 * 0.38);
    float baseFoam = smoothstep(0.25, 0.0, vUv.y) * 0.85;
    float lipFoam = smoothstep(0.86, 1.0, vUv.y) * 0.45;
    float foam = clamp(streaks * 0.8 + baseFoam + lipFoam, 0.0, 1.0);
    vec3 col = mix(uWaterTint, uFoamTint, foam);
    float alpha = edgeMask * (0.62 + 0.35 * foam);
    if (alpha < 0.04) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

export class PuneWorld {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);

    this.roadTexBoulevard = markShared(createRoadTexture(true));
    this.roadTexTwoWay = markShared(createRoadTexture(false));
    this.roadTexHighway = markShared(createHighwayTexture());
    this.glowDiscTexture = markShared(createGlowDiscTexture());
    this.roundaboutGlowTexture = markShared(createRoundaboutGlowTexture());
    this.indianKerbTexture = markShared(createIndianKerbTexture());
    this.mistTexture = markShared(createMistTexture());

    this.lampBulbMat = markShared(new THREE.MeshBasicMaterial({ color: '#ffefc2' }));
    this.lampPoolMat = markShared(new THREE.MeshBasicMaterial({
      map: this.roundaboutGlowTexture,
      color: '#ffcf7d',
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1
    }));
    this.lampHaloMat = markShared(new THREE.PointsMaterial({
      map: this.roundaboutGlowTexture,
      color: '#ffd68a',
      size: 6.8,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.46,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }));
    // Wide ultra-soft atmospheric scatter haze hovering gently around highways & boulevards at night!
    this.highwayScatterMat = markShared(new THREE.PointsMaterial({
      map: this.roundaboutGlowTexture,
      color: '#ffba62',
      size: 24.0,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }));
    this.terrainShaderUniforms = {
      uNightScatterStrength: { value: 0.0 },
      uRidgeLiftColor: { value: new THREE.Color('#1d2c4a') },
      uRidgeLiftStrength: { value: 0.0 }
    };
    this.terrainGeo = null;
    this.terrainHydratedFromBinary = false;
    this.multiRes = null;
    this.streetlightsVisibleNow = false;
    this.activeLampPoolMeshes = new Set();
    this.activeLampHaloPoints = new Set();
    this.activeRoundaboutPools = new Set();
    this.activeRoundaboutHalos = new Set();
    this.roundaboutPortraitCache = new Map();
    this.roundaboutPlaqueCache = new Map();
    this.lastPortraitTone = '#ebe6dc';
    this.lastPlaqueTone = '#ece6da';
    this.highwayLightEmitters = [];
    this.streetBulbPositions = [];
    this.streetPointLights = [];
    this.streetLightIntensity = 0;
    this.roundaboutLampMat = markShared(new THREE.MeshBasicMaterial({ color: '#fff3cf' }));
    this.roundaboutPoolMat = markShared(new THREE.MeshBasicMaterial({
      map: this.roundaboutGlowTexture,
      transparent: true,
      opacity: 0.64,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2
    }));
    this.roundaboutHaloMat = markShared(new THREE.SpriteMaterial({
      map: this.roundaboutGlowTexture,
      color: '#ffe2a6',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }));
    this.roundaboutPools = [];
    this.roundaboutHalos = [];
    this.roundaboutLights = [];
    this.roundaboutPortraitMats = [];
    this.roundaboutPlaqueMats = [];
    this.roundaboutPortraitLoaded = {};
    this.roundaboutLightIntensity = 0;
    this.parkingSignMats = [];
    this.parkingPoolMeshes = [];
    this.parkingOpenBayMeshes = {};
    this.parkingBayHighlightMat = markShared(new THREE.MeshBasicMaterial({
      color: '#5cf5d8',
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5
    }));
    this.parkingPoolMat = markShared(new THREE.MeshBasicMaterial({
      map: this.roundaboutGlowTexture,
      color: '#ffdf9e',
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2
    }));
    this.textureLoader = new THREE.TextureLoader();
    this.warmLightMat = markShared(new THREE.MeshBasicMaterial({ color: '#ffd58a' }));
    this.landmarkGlassMat = markShared(new THREE.MeshBasicMaterial({ color: '#ffcf7a' }));
    this.lonavalaWindowMat = markShared(new THREE.MeshBasicMaterial({ color: '#ffc870' }));
    this.lakeWaterMat = markShared(new THREE.MeshStandardMaterial({
      color: '#2d6e7e',
      roughness: 0.78,
      metalness: 0.02,
      transparent: true,
      opacity: 0.9
    }));
    this.tunnelLampMat = markShared(new THREE.MeshBasicMaterial({ color: '#ffbd68' }));
    this.tunnelPointLights = [];
    this.lonavalaStats = { houseCount: 0, lakeCount: 0, tunnelLengthM: 0 };
    this.lastCityLightStats = { litCount: 0, totalCount: 0, actualLitFraction: 0 };

    this.animatedWaterfalls = [];
    this.mistParticles = null;
    this.parvatiShrine = null;
    this.parvatiBellPivot = null;
    this.parvatiFlagMesh = null;
    this.parvatiPrayerLight = null;
    this.parvatiPrayerParticles = null;
    this.parvatiPrayerBasePos = null;
    this.parvatiPrayerTimer = 0;
    this.sahyadriLift = null;
    this.sahyadriLiftDoors = { ground: null, sixth: null };
    this.sahyadriFlatLights = [];
    this.sahyadriLightById = {};
    this.sahyadriCeilingFans = [];
    this.flatMainDoor = null;
    this.flatBedroomWindow = null;
    this.flat601Mounted = false;
    this.flat601Node = null;
    this.flat601Colliders = [];
    this.flat601Interactables = [];
    this.flat601SavedLights = { living: true, bedroom: true, kitchen: true, bathroom: true, table_lamp: true };
    this.flat601SavedDoorOpen = true;
    this.flat601SavedWindowOpen = true;
    this.allInteractables = [];
    this.interactables = [];
    this.interactablePickMeshes = [];
    this._sharedPickMat = markShared(new THREE.MeshBasicMaterial({ visible: false }));
    this._sharedPickUnitBox = markShared(new THREE.BoxGeometry(1, 1, 1));
    this.interactHighlightGroup = null;
    this.interactHighlightBox = null;
    this.interactHighlightMat = null;
    this.lastLandmarkLightsOn = false;
    this.targetRings = {}; // landmarkId -> { ring, pillar }
    this.gpsLineMesh = null;
    this.distantRidgeMat = null;
    this.buildingSystem = new NativePuneBuildingSystem();
    this.treeSystem = new NativePuneTreeSystem();
  }

  buildStaticWorld(map, timingId, { multiRes = null, terrainScatterBuf = null } = {}) {
    this.map = map;
    this.multiRes = multiRes;
    map.buildingColliders = [];
    map.climbableSurfaces = [];
    this.allInteractables = [];
    this.interactables = [];
    this.interactablePickMeshes = [];
    this.sahyadriFlatLights = [];
    this.sahyadriLightById = {};
    this.sahyadriCeilingFans = [];
    this.flatMainDoor = null;
    this.flatBedroomWindow = null;
    this.flat601Mounted = false;
    this.flat601Colliders = [];
    this.flat601Interactables = [];
    const rand = mulberry32(20261227);

    this._buildTerrainMesh(map, terrainScatterBuf);
    this._buildDistantSahyadriRing();
    this._buildRoadNetwork(map);
    this._buildHighwayTunnels(map);
    this.buildingSystem.buildIntoWorld(map, this.root, rand, multiRes);
    this._buildLonavalaVillage(map, rand);
    if (!this.terrainHydratedFromBinary) {
      this._bakeTerrainLightScatter(map);
    }
    this.treeSystem.buildIntoWorld(map, this.root, rand, multiRes);
    this._buildAllSixPermanentLandmarks(map, rand);
    this._buildInteractablePickSystem();
    this._init3DGpsRibbon();

    this.applyTiming(timingId);
  }

  // 1. Continuous 5.45km x 6.30km Sculpted Static Pune + Old City + Lonavala Terrain Mesh (hydrated from terrain_scatter.bin in ~6ms!)
  _buildTerrainMesh(map, terrainScatterBuf = null) {
    const segsX = 240;
    const segsZ = 270;
    const spanX = WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX;
    const spanZ = WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ;
    const centerX = (WORLD_BOUNDS.minX + WORLD_BOUNDS.maxX) * 0.5;
    const centerZ = (WORLD_BOUNDS.minZ + WORLD_BOUNDS.maxZ) * 0.5;

    const geo = new THREE.PlaneGeometry(spanX, spanZ, segsX, segsZ);
    geo.rotateX(-Math.PI / 2);
    geo.translate(centerX, 0, centerZ);

    // Tile grass & natural turf texture seamlessly at ~14m real-world repeat across the entire terrain!
    const uvAttr = geo.attributes.uv;
    const tileX = spanX / 14.0;
    const tileZ = spanZ / 14.0;
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setXY(i, uvAttr.getX(i) * tileX, uvAttr.getY(i) * tileZ);
    }
    uvAttr.needsUpdate = true;

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const scatterArr = new Float32Array(pos.count * 3);
    this.terrainHydratedFromBinary = false;

    // Fast path: hydrate vertex Y, biome RGB & pre-baked night highway/city light scatter directly from terrain_scatter.bin!
    if (terrainScatterBuf && terrainScatterBuf.byteLength >= 20) {
      try {
        const hdr = new Float32Array(terrainScatterBuf, 0, 5);
        const bSegsX = Math.round(hdr[0]);
        const bSegsZ = Math.round(hdr[1]);
        const hMin = hdr[2];
        const hScale = hdr[3];
        const scatterScale = hdr[4] || 0.25;
        const expectedVerts = (bSegsX + 1) * (bSegsZ + 1);
        const expectedBytes = 20 + expectedVerts * 2 + expectedVerts * 6;
        const originAligned =
          Math.abs(pos.getX(0) - WORLD_BOUNDS.minX) < 1.0 &&
          Math.abs(pos.getZ(0) - WORLD_BOUNDS.minZ) < 1.0;

        if (
          bSegsX === segsX &&
          bSegsZ === segsZ &&
          expectedVerts === pos.count &&
          terrainScatterBuf.byteLength >= expectedBytes &&
          originAligned
        ) {
          const vyQuant = new Uint16Array(terrainScatterBuf, 20, expectedVerts);
          const colorU8 = new Uint8Array(terrainScatterBuf, 20 + expectedVerts * 2, expectedVerts * 3);
          const scatterU8 = new Uint8Array(terrainScatterBuf, 20 + expectedVerts * 5, expectedVerts * 3);
          const invU16 = hScale / 65535;
          const invU8 = 1 / 255;
          const invScatter = scatterScale / 255;

          for (let i = 0; i < expectedVerts; i++) {
            pos.setY(i, hMin + vyQuant[i] * invU16);
            const c3 = i * 3;
            colors[c3] = colorU8[c3] * invU8;
            colors[c3 + 1] = colorU8[c3 + 1] * invU8;
            colors[c3 + 2] = colorU8[c3 + 2] * invU8;
            scatterArr[c3] = scatterU8[c3] * invScatter;
            scatterArr[c3 + 1] = scatterU8[c3 + 1] * invScatter;
            scatterArr[c3 + 2] = scatterU8[c3 + 2] * invScatter;
          }
          pos.needsUpdate = true;
          this.terrainHydratedFromBinary = true;
        }
      } catch {
        this.terrainHydratedFromBinary = false;
      }
    }

    if (!this.terrainHydratedFromBinary) {
      const colBasalt = new THREE.Color('#423d3a');
      const colGrassOlive = new THREE.Color('#5c7244');
      const colLushGreen = new THREE.Color('#396b3c');
      const colLonavalaLush = new THREE.Color('#326638');
      const colLakeShore = new THREE.Color('#6b6352');
      const colWarmEarth = new THREE.Color('#6c614c');
      const colUrban = new THREE.Color('#4f574b');
      const colOldCity = new THREE.Color('#5c5548');
      const c = new THREE.Color();

      const cafe1 = map.nodes.cafe_nearby || { x: 1280, z: 680 };
      const cafe2 = map.nodes.cafe_opposite || { x: 1320, z: -1340 };
      const wf = map.nodes.waterfall || { x: -1740, z: -1580 };

      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const h = map.getHeightAt(x, z);
        const roadD = map.getRoadDistanceAt(x, z);
        // Slight -0.18m offset directly under asphalt to prevent any z-fighting
        pos.setY(i, roadD < 14 ? h - 0.18 : h);

        const inLonavala = z < -2100;
        const inOldCity = map.isInsideOldCity ? map.isInsideOldCity(x, z) : false;
        const inLake = map.isInsideLake ? map.isInsideLake(x, z, 14) : null;
        const inGreenZone =
          inLonavala ||
          Math.hypot(x - cafe1.x, z - cafe1.z) < 320 ||
          Math.hypot(x - cafe2.x, z - cafe2.z) < 340 ||
          Math.hypot(x - wf.x, z - wf.z) < 420;

        if (inLake) {
          c.copy(colLakeShore).lerp(colBasalt, 0.35);
        } else if (inLonavala) {
          const rockBand = (h % 20) / 20;
          c.copy(colLonavalaLush).lerp(colGrassOlive, h > 52 ? 0.3 : 0.18);
          if (h > 46 && rockBand > 0.56) c.lerp(colBasalt, 0.52);
        } else if (h > 10) {
          const rockBand = (h % 18) / 18;
          c.copy(inGreenZone ? colLushGreen : colGrassOlive);
          if (rockBand > 0.52) c.lerp(colBasalt, 0.54);
        } else if (inGreenZone) {
          c.copy(colLushGreen).lerp(colGrassOlive, 0.25);
        } else if (inOldCity) {
          c.copy(colOldCity).lerp(colGrassOlive, 0.22);
        } else if (x > -1280 && x < 1680 && z > -1480 && z < 1560) {
          c.copy(colUrban).lerp(colGrassOlive, 0.38);
        } else {
          c.copy(colGrassOlive).lerp(colWarmEarth, 0.28);
        }
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
      }
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aScatterLight', new THREE.BufferAttribute(scatterArr, 3));
    geo.computeVertexNormals();
    this.terrainGeo = geo;

    // Textured matte grass/earth/basalt terrain material + night highway/city light scatter & ridge separation!
    const grassTex = createTerrainGrassTexture();
    const terrainMat = new THREE.MeshStandardMaterial({
      map: grassTex,
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.0
    });
    const scatterUniforms = this.terrainShaderUniforms;
    terrainMat.onBeforeCompile = (shader) => {
      shader.uniforms.uNightScatterStrength = scatterUniforms.uNightScatterStrength;
      shader.uniforms.uRidgeLiftColor = scatterUniforms.uRidgeLiftColor;
      shader.uniforms.uRidgeLiftStrength = scatterUniforms.uRidgeLiftStrength;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute vec3 aScatterLight;
          varying vec3 vScatterLight;
          varying vec3 vTerrainPos;
          varying vec3 vTerrainNormal;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vScatterLight = aScatterLight;
          vTerrainPos = position;
          vTerrainNormal = normal;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uNightScatterStrength;
          uniform vec3 uRidgeLiftColor;
          uniform float uRidgeLiftStrength;
          varying vec3 vScatterLight;
          varying vec3 vTerrainPos;
          varying vec3 vTerrainNormal;`
        )
        .replace(
          '#include <opaque_fragment>',
          `vec3 scatteredGlow = vScatterLight * uNightScatterStrength;
          float elevMask = smoothstep(8.0, 68.0, vTerrainPos.y);
          float slopeMask = clamp(1.12 - vTerrainNormal.y * 0.72, 0.22, 1.0);
          vec3 ridgeLift = uRidgeLiftColor * uRidgeLiftStrength * elevMask * slopeMask;
          outgoingLight += scatteredGlow * (0.22 + diffuseColor.rgb * 1.45) + ridgeLift * (0.38 + diffuseColor.rgb * 0.9);
          #include <opaque_fragment>`
        );
    };

    const terrain = new THREE.Mesh(geo, terrainMat);
    this.root.add(terrain);

    // Wide horizon skirt below terrain (covers expanded Pune + Old City + Lonavala!)
    const skirt = new THREE.Mesh(
      new THREE.PlaneGeometry(18000, 18000),
      new THREE.MeshStandardMaterial({ color: '#262b28', roughness: 0.99, metalness: 0.0 })
    );
    skirt.rotation.x = -Math.PI / 2;
    skirt.position.set(-400, -18, -950);
    this.root.add(skirt);
  }

  // Bake real physical highway, boulevard, roundabout & city light scattering across the 2.7km terrain
  // so hills opposite highways & distant ridges visibly catch warm scattered road light at night!
  _bakeTerrainLightScatter(map) {
    if (!this.terrainGeo) return;
    const pos = this.terrainGeo.attributes.position;
    const norm = this.terrainGeo.attributes.normal;
    const scatterAttr = this.terrainGeo.attributes.aScatterLight;
    const arr = scatterAttr.array;

    // Collect representative highway, boulevard, roundabout & landmark scatter emitters
    const emitters = [];
    for (let i = 0; i < this.highwayLightEmitters.length; i++) {
      const e = this.highwayLightEmitters[i];
      emitters.push(e);
    }
    for (const rb of map.roundabouts || []) {
      emitters.push({
        x: rb.x,
        y: rb.y + 18,
        z: rb.z,
        radius: 135,
        maxR: 310,
        weight: 0.92,
        r: 1.0,
        g: 0.72,
        b: 0.36
      });
    }
    for (const nd of Object.values(map.nodes)) {
      if (!nd.landmark) continue;
      emitters.push({
        x: nd.x,
        y: nd.y + 14,
        z: nd.z,
        radius: 82,
        maxR: 195,
        weight: 0.52,
        r: 1.0,
        g: 0.7,
        b: 0.36
      });
    }

    const nVerts = pos.count;
    const nEmit = emitters.length;

    for (let i = 0; i < nVerts; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const nx = norm.getX(i);
      const ny = norm.getY(i);
      const nz = norm.getZ(i);

      let sr = 0;
      let sg = 0;
      let sb = 0;

      // 1. Directional highway, boulevard & roundabout light scattering onto road shoulders AND opposite hills!
      const slopeSteepness = Math.max(0, 1.0 - ny);
      for (let e = 0; e < nEmit; e++) {
        const em = emitters[e];
        const dx = em.x - vx;
        if (dx > em.maxR || dx < -em.maxR) continue;
        const dz = em.z - vz;
        if (dz > em.maxR || dz < -em.maxR) continue;
        const dy = em.y - vy;
        const dSq = dx * dx + dy * dy + dz * dz;
        const maxRSq = em.maxR * em.maxR;
        if (dSq >= maxRSq) continue;

        const dist = Math.sqrt(dSq) + 0.001;
        const tEdge = Math.max(0, Math.min(1, (dist - em.maxR * 0.65) / (em.maxR * 0.35)));
        const edgeFade = 1.0 - tEdge * tEdge * (3.0 - 2.0 * tEdge);
        const atten = edgeFade / (1.0 + (dist * dist) / (em.radius * em.radius));

        // Sloped hills facing a highway/boulevard across the road catch strong warm scattered glow;
        // back slopes stay shadowed in deep midnight blue, creating dramatic realistic 3D hill separation!
        const facing = (nx * dx + ny * dy + nz * dz) / dist;
        const directFacing = Math.max(0, facing);
        const hillCatch = 1.0 + directFacing * slopeSteepness * 3.1;
        const wrap = 0.08 + 0.92 * Math.pow(directFacing, 1.15);
        const contrib = em.weight * atten * wrap * hillCatch;

        sr += em.r * contrib;
        sg += em.g * contrib;
        sb += em.b * contrib;
      }

      // 2. Subtle Pune urban skyline dome bounce onto city-facing flanks of Vetal Tekdi & Sahyadri hills!
      if (vy > 5 || slopeSteepness > 0.05) {
        const cdx = 90 - vx;
        const cdz = -30 - vz;
        const cdy = 45 - vy;
        const cDist = Math.hypot(cdx, cdy, cdz) + 0.001;
        if (cDist < 1250) {
          const cityAtten = (1.0 - cDist / 1250) * (1.0 - cDist / 1250);
          const cityFace = Math.max(0, (nx * cdx + ny * cdy + nz * cdz) / cDist);
          const cityBounce = cityAtten * (0.04 + 0.22 * cityFace) * (0.28 + slopeSteepness * 1.6);
          sr += 1.0 * cityBounce;
          sg += 0.56 * cityBounce;
          sb += 0.22 * cityBounce;
        }
      }

      // Linear-space calibrated warm sodium/LED scatter:
      // Peak ~0.13 linear beside highway, ~0.04-0.08 linear on facing opposite hills (vivid moody night glow, never daytime-bright!)
      arr[i * 3] = (sr / (1.0 + sr * 1.6)) * 0.19;
      arr[i * 3 + 1] = (sg / (1.0 + sg * 1.6)) * 0.165;
      arr[i * 3 + 2] = (sb / (1.0 + sb * 1.6)) * 0.115;
    }

    scatterAttr.needsUpdate = true;
  }

  // 2. Distant 360° Sahyadri Mountain Silhouette Ring surrounding expanded Pune + Old City + Lonavala!
  _buildDistantSahyadriRing() {
    const segs = 128;
    const radius = 4700;
    const cx = -420;
    const cz = -920;
    const positions = [];
    const indices = [];
    for (let i = 0; i <= segs; i++) {
      const ang = (i / segs) * Math.PI * 2;
      const x = cx + Math.cos(ang) * radius;
      const z = cz + Math.sin(ang) * radius;
      const ridge = 95 + Math.sin(ang * 5 + 0.6) * 58 + Math.cos(ang * 11 - 1.2) * 34 + Math.sin(ang * 23) * 18;
      const h = Math.min(235, Math.max(55, ridge));
      positions.push(x, -30, z, x, h, z);
      if (i < segs) {
        const idx = i * 2;
        indices.push(idx, idx + 2, idx + 1, idx + 1, idx + 2, idx + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    this.distantRidgeMat = new THREE.MeshBasicMaterial({ color: '#2a334a', side: THREE.DoubleSide });
    this.root.add(new THREE.Mesh(geo, this.distantRidgeMat));
  }

  // 3. Multi-Resolution Spatial Road, Indian Sidewalk & Fixed Streetlight Cells (350m x 350m Loadables!)
  //   Tier 2 (<= 180m): Full asphalt ribbons + junction pads + Indian paver sidewalks + kerbs + bollards + full fixed poles/arms/hoods/bulbs/pools/halos
  //   Tier 3 (180–680m): Reduced M_approx — road ribbons + junction pads + streetlight halo points ONLY
  //   Tier 4 (680–1,650m): Ultra-light M_impostor — road ribbons ONLY (terrain_scatter.bin provides night road glow!)
  //   Tier 0 (> 1,650m / OOV): Unloaded & GPU resources cleanly disposed!
  _buildRoadNetwork(map) {
    // Build Old City Gate Signs, Highway Guardrails/Gantries (populates highwayGantryPositions!), Roundabouts & Turn Signs first
    this._buildOldCityGateSigns(map);
    this._buildHighwayInfrastructure(map);
    this._buildIndianRoundabouts(map);
    this._buildTurningRoadsigns(map);

    // Partition ALL roads, Indian sidewalks, bollards & fixed streetlights into 350m x 350m spatial cells!
    this._buildRoadSidewalkStreetlightCells(map);
  }

  _buildRoadSidewalkStreetlightCells(map) {
    const CELL_SIZE = 350;
    const cells = new Map();
    const emptyGeoBuf = () => ({ pos: [], norm: [], uv: [], idx: [] });
    const ensureCell = (x, z) => {
      const cx = Math.floor(x / CELL_SIZE);
      const cz = Math.floor(z / CELL_SIZE);
      const key = `${cx}_${cz}`;
      if (!cells.has(key)) {
        cells.set(key, {
          id: `road_cell_${key}`,
          centerX: (cx + 0.5) * CELL_SIZE,
          centerZ: (cz + 0.5) * CELL_SIZE,
          radius: CELL_SIZE * 0.75,
          roads: {
            boulevard: emptyGeoBuf(),
            twoWay: emptyGeoBuf(),
            highway: emptyGeoBuf()
          },
          pads: [],
          sidewalkTop: emptyGeoBuf(),
          sidewalkKerb: emptyGeoBuf(),
          bollards: [],
          poles: [],
          bulbs: [],
          pools: []
        });
      }
      return cells.get(key);
    };

    // 1. Partition road asphalt segments into spatial cells (exact shared boundary vertices -> 0 cracks!)
    for (const edge of map.edges) {
      const samples = edge.samples;
      const halfW = edge.width * 0.5;
      const bucket =
        edge.style === 'highway' || edge.style === 'tunnel'
          ? 'highway'
          : edge.median
            ? 'boulevard'
            : 'twoWay';
      const vDiv = edge.style === 'highway' ? 22.0 : 18.0;

      for (let i = 0; i < samples.length - 1; i++) {
        const a = samples[i];
        const b = samples[i + 1];
        const mx = (a.pos.x + b.pos.x) * 0.5;
        const mz = (a.pos.z + b.pos.z) * 0.5;
        const buf = ensureCell(mx, mz).roads[bucket];

        const aLx = a.pos.x - a.right.x * halfW, aLz = a.pos.z - a.right.z * halfW;
        const aRx = a.pos.x + a.right.x * halfW, aRz = a.pos.z + a.right.z * halfW;
        const bLx = b.pos.x - b.right.x * halfW, bLz = b.pos.z - b.right.z * halfW;
        const bRx = b.pos.x + b.right.x * halfW, bRz = b.pos.z + b.right.z * halfW;

        const base = buf.pos.length / 3;
        buf.pos.push(
          aLx, a.pos.y + 0.16, aLz,
          aRx, a.pos.y + 0.16, aRz,
          bLx, b.pos.y + 0.16, bLz,
          bRx, b.pos.y + 0.16, bRz
        );
        buf.norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
        const vA = a.s / vDiv;
        const vB = b.s / vDiv;
        buf.uv.push(0, vA, 1, vA, 0, vB, 1, vB);
        buf.idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
    }

    // 2. Partition smooth circular intersection pads
    for (const id of Object.keys(map.nodes)) {
      const nd = map.nodes[id];
      const rad = nd.landmark ? 26 : nd.isHighwayNode ? 24 : map.roundaboutById?.[id] ? 23.0 : nd.isOldCity ? 10.5 : 16;
      ensureCell(nd.x, nd.z).pads.push({ x: nd.x, y: nd.y + 0.18, z: nd.z, rad });
    }

    // 3. Partition Typical Indian Interlocking-Paver Sidewalks + Painted Kerbs + Corner Bollards!
    const sidewalkStyles = new Set([
      'pune_corridor',
      'city_boulevard',
      'hill_west_city_east',
      'green_lane',
      'old_city_lane',
      'tekdi_climb'
    ]);

    for (const edge of map.edges) {
      if (!sidewalkStyles.has(edge.style)) continue;
      const samples = edge.samples;
      const halfW = edge.width * 0.5;
      const swW = edge.style === 'old_city_lane' ? 1.15 : 2.45;
      const swH = 0.34;
      const endTrim = edge.style === 'old_city_lane' ? 11.5 : 25.0;

      for (const side of [-1, 1]) {
        let prev = null;
        for (let i = 0; i < samples.length; i++) {
          const s = samples[i];
          const nearEnd = s.s < endTrim || edge.length - s.s < endTrim;
          const innerX = s.pos.x + s.right.x * side * halfW;
          const innerZ = s.pos.z + s.right.z * side * halfW;
          const outerX = s.pos.x + s.right.x * side * (halfW + swW);
          const outerZ = s.pos.z + s.right.z * side * (halfW + swW);
          const nearParking = map.isInsideParkingLot && map.isInsideParkingLot(outerX, outerZ, null, 2.2);

          if (nearEnd || nearParking) {
            prev = null;
            continue;
          }

          const yBot = s.pos.y + 0.10;
          const yTop = s.pos.y + swH;
          const vCoord = s.s / 3.4;
          const kv = s.s / 6.0;
          const knx = -s.right.x * side;
          const knz = -s.right.z * side;
          const curr = { innerX, innerZ, outerX, outerZ, yBot, yTop, vCoord, kv, knx, knz };

          if (prev) {
            const cell = ensureCell((prev.innerX + curr.innerX) * 0.5, (prev.innerZ + curr.innerZ) * 0.5);
            const tb = cell.sidewalkTop;
            const tBase = tb.pos.length / 3;
            if (side > 0) {
              tb.pos.push(
                prev.innerX, prev.yTop, prev.innerZ,
                prev.outerX, prev.yTop, prev.outerZ,
                curr.innerX, curr.yTop, curr.innerZ,
                curr.outerX, curr.yTop, curr.outerZ
              );
              tb.uv.push(0, prev.vCoord, 1, prev.vCoord, 0, curr.vCoord, 1, curr.vCoord);
            } else {
              tb.pos.push(
                prev.outerX, prev.yTop, prev.outerZ,
                prev.innerX, prev.yTop, prev.innerZ,
                curr.outerX, curr.yTop, curr.outerZ,
                curr.innerX, curr.yTop, curr.innerZ
              );
              tb.uv.push(1, prev.vCoord, 0, prev.vCoord, 1, curr.vCoord, 0, curr.vCoord);
            }
            tb.norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
            tb.idx.push(tBase, tBase + 1, tBase + 2, tBase + 1, tBase + 3, tBase + 2);

            const kb = cell.sidewalkKerb;
            const kBase = kb.pos.length / 3;
            kb.pos.push(
              prev.innerX, prev.yBot, prev.innerZ,
              prev.innerX, prev.yTop, prev.innerZ,
              curr.innerX, curr.yBot, curr.innerZ,
              curr.innerX, curr.yTop, curr.innerZ
            );
            kb.norm.push(
              prev.knx, 0, prev.knz, prev.knx, 0, prev.knz,
              curr.knx, 0, curr.knz, curr.knx, 0, curr.knz
            );
            kb.uv.push(prev.kv, 0, prev.kv, 1, curr.kv, 0, curr.kv, 1);
            if (side > 0) {
              kb.idx.push(kBase, kBase + 2, kBase + 1, kBase + 1, kBase + 2, kBase + 3);
            } else {
              kb.idx.push(kBase, kBase + 1, kBase + 2, kBase + 1, kBase + 3, kBase + 2);
            }
          } else {
            const bx = innerX + s.right.x * side * 0.42;
            const bz = innerZ + s.right.z * side * 0.42;
            ensureCell(bx, bz).bollards.push({ x: bx, y: yTop, z: bz });
          }

          prev = curr;
        }
      }
    }

    // 4. Partition Fixed Roadside Streetlights into cells (keeping global streetBulbPositions for the 6 pooled PointLights!)
    const scatterHazePts = [];
    this.streetBulbPositions = [];
    this.highwayLightEmitters = [];

    for (const edge of map.edges) {
      if (edge.style === 'tunnel') continue;
      const isHw = edge.style === 'highway';
      const isVillageHw = edge.style === 'village_highway';
      const isVillageLane = edge.style === 'village_lane';
      const isLonavalaRoad = isVillageHw || isVillageLane;
      const spacing = isVillageLane
        ? 18
        : isVillageHw
          ? 14
          : isHw
            ? 5
            : edge.style === 'ghat_road'
              ? 5
              : 3;
      let emitStep = 0;

      for (let i = 2; i < edge.samples.length - 2; i += spacing) {
        const s = edge.samples[i];
        if (isHw && (s.s < 28 || edge.length - s.s < 28)) continue;
        const yaw = Math.atan2(s.flatTan.x, s.flatTan.z);

        if (isHw) {
          const nearGantry = (this.highwayGantryPositions || []).some(
            (gp) => Math.hypot(s.pos.x - gp.x, s.pos.z - gp.z) < 22
          );
          if (nearGantry) continue;
          const cell = ensureCell(s.pos.x, s.pos.z);
          const hwArmYaw = Math.atan2(-s.right.z, s.right.x);
          cell.poles.push({ pos: s.pos.clone(), yaw, armYaw: hwArmYaw, side: 0, isHighwayDual: true, right: s.right.clone(), armLen: 4.5 });
          for (const armSide of [-1, 1]) {
            const bulbPos = s.pos.clone().addScaledVector(s.right, armSide * 2.1).add(new THREE.Vector3(0, 9.22, 0));
            cell.bulbs.push({ pos: bulbPos, yaw: hwArmYaw, hoodPos: bulbPos.clone().add(new THREE.Vector3(0, 0.14, 0)) });
            this.streetBulbPositions.push(bulbPos);
            cell.pools.push({
              pos: s.pos.clone().addScaledVector(s.right, armSide * 6.0).add(new THREE.Vector3(0, 0.21, 0)),
              scale: 1.35
            });
          }
          if (emitStep % 2 === 0) {
            this.highwayLightEmitters.push({
              x: s.pos.x, y: s.pos.y + 18, z: s.pos.z,
              radius: 132, maxR: 320, weight: 0.62, r: 1.0, g: 0.66, b: 0.28
            });
            scatterHazePts.push(s.pos.x, s.pos.y + 8.5, s.pos.z);
          }
          emitStep++;
          continue;
        }

        const side = i % 2 === 0 ? 1 : -1;
        const isOldCityRoad = edge.style === 'old_city_lane';
        const sidewalkOffset = isOldCityRoad ? 0.95 : isLonavalaRoad ? 1.45 : 2.1;
        const lat = side * (edge.width * 0.5 + sidewalkOffset);
        const base = s.pos.clone().addScaledVector(s.right, lat);
        const nearRb = (map.roundabouts || []).some(
          (rb) => Math.hypot(base.x - rb.x, base.z - rb.z) < rb.outerRadius + 3.5
        );
        if (nearRb) continue;

        const cell = ensureCell(base.x, base.z);
        const inward = s.right.clone().multiplyScalar(-side).normalize();
        const armLen = isOldCityRoad ? 2.4 : 3.0;
        const armYaw = Math.atan2(-inward.z, inward.x);
        cell.poles.push({ pos: base, yaw, armYaw, side, inward, armLen, isHighwayDual: false });

        const armTip = base.clone().addScaledVector(inward, armLen - 0.16);
        const hoodPos = new THREE.Vector3(armTip.x, base.y + 8.72, armTip.z);
        const bulbPos = new THREE.Vector3(armTip.x, base.y + 8.58, armTip.z);
        cell.bulbs.push({ pos: bulbPos, yaw: armYaw, hoodPos });
        this.streetBulbPositions.push(bulbPos);
        cell.pools.push({
          pos: s.pos.clone().addScaledVector(s.right, side * (edge.width * 0.24)).add(new THREE.Vector3(0, 0.21, 0)),
          scale: isLonavalaRoad ? 0.82 : isOldCityRoad ? 0.95 : 1.18
        });

        if (isLonavalaRoad) {
          this.highwayLightEmitters.push({
            x: bulbPos.x, y: bulbPos.y + 8, z: bulbPos.z,
            radius: isVillageLane ? 36 : 48, maxR: isVillageLane ? 85 : 115,
            weight: isVillageLane ? 0.16 : 0.24, r: 1.0, g: 0.64, b: 0.28
          });
        } else if (emitStep % 3 === 0) {
          this.highwayLightEmitters.push({
            x: bulbPos.x, y: bulbPos.y + 12, z: bulbPos.z,
            radius: 86, maxR: 220, weight: 0.4, r: 1.0, g: 0.68, b: 0.32
          });
          scatterHazePts.push(bulbPos.x, bulbPos.y + 1.2, bulbPos.z);
        }
        emitStep++;
      }
    }

    if (scatterHazePts.length) {
      const hazeGeo = new THREE.BufferGeometry();
      hazeGeo.setAttribute('position', new THREE.Float32BufferAttribute(scatterHazePts, 3));
      this.highwayScatterPoints = new THREE.Points(hazeGeo, this.highwayScatterMat);
      this.root.add(this.highwayScatterPoints);
    }

    // Dynamic pool of 6 real-time PointLights following the 6 nearest streetlamps
    for (let i = 0; i < Math.min(6, this.streetBulbPositions.length); i++) {
      const pl = new THREE.PointLight('#ffd07d', 0, 88, 1.4);
      const bp = this.streetBulbPositions[i];
      pl.position.set(bp.x, bp.y - 0.35, bp.z);
      this.root.add(pl);
      this.streetPointLights.push(pl);
    }

    // Shared Materials & Geometries for ALL road_cells (never disposed on cell unload!)
    const matBoulevard = markShared(new THREE.MeshStandardMaterial({
      map: this.roadTexBoulevard, roughness: 0.95, metalness: 0.0, polygonOffset: true, polygonOffsetFactor: -1
    }));
    const matTwoWay = markShared(new THREE.MeshStandardMaterial({
      map: this.roadTexTwoWay, roughness: 0.96, metalness: 0.0, polygonOffset: true, polygonOffsetFactor: -1
    }));
    const matHighway = markShared(new THREE.MeshStandardMaterial({
      map: this.roadTexHighway, roughness: 0.94, metalness: 0.0, polygonOffset: true, polygonOffsetFactor: -1
    }));
    const junctionMat = markShared(new THREE.MeshStandardMaterial({
      color: '#252830', roughness: 0.96, metalness: 0.0, polygonOffset: true, polygonOffsetFactor: -2
    }));
    const sidewalkTex = markShared(createIndianSidewalkTexture());
    const swTopMat = markShared(new THREE.MeshStandardMaterial({
      map: sidewalkTex, roughness: 0.94, metalness: 0.0, polygonOffset: true, polygonOffsetFactor: -1
    }));
    const swKerbMat = markShared(new THREE.MeshStandardMaterial({
      map: this.indianKerbTexture, roughness: 0.9, metalness: 0.0
    }));
    const bolMat = markShared(new THREE.MeshStandardMaterial({ color: '#d4a62c', roughness: 0.76, metalness: 0.08 }));
    const bolCapMat = markShared(new THREE.MeshStandardMaterial({ color: '#1d2026', roughness: 0.85 }));
    const poleMat = markShared(new THREE.MeshStandardMaterial({ color: '#49505c', metalness: 0.18, roughness: 0.78 }));
    const hoodMat = markShared(new THREE.MeshStandardMaterial({ color: '#353b45', metalness: 0.25, roughness: 0.65 }));

    const padUnitGeo = markShared(new THREE.CircleGeometry(1, 32));
    padUnitGeo.rotateX(-Math.PI / 2);
    const bolGeo = markShared(new THREE.CylinderGeometry(0.11, 0.13, 0.78, 8));
    const bolCapGeo = markShared(new THREE.CylinderGeometry(0.115, 0.115, 0.18, 8));
    const shaftGeo = markShared(new THREE.CylinderGeometry(0.11, 0.16, 8.8, 7));
    const armGeo = markShared(new THREE.BoxGeometry(1.0, 0.14, 0.14));
    const braceGeo = markShared(new THREE.BoxGeometry(0.9, 0.08, 0.08));
    const hoodGeo = markShared(new THREE.BoxGeometry(1.16, 0.16, 0.52));
    const bulbGeo = markShared(new THREE.BoxGeometry(1.02, 0.14, 0.42));
    const poolPlaneGeo = markShared(new THREE.PlaneGeometry(23.0, 23.0));
    const dummy = new THREE.Object3D();

    const makeIndexedMesh = (buf, mat) => {
      if (!buf.pos.length) return null;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(buf.norm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
      geo.setIndex(buf.idx);
      return new THREE.Mesh(geo, mat);
    };

    const buildRoadCellTier = (cell, dataTier) => {
      const grp = new THREE.Group();
      grp.userData.pools = [];
      grp.userData.halos = [];

      // Road ribbons (rendered in Tier 2, Tier 3 & Tier 4!)
      const mB = makeIndexedMesh(cell.roads.boulevard, matBoulevard);
      const mT = makeIndexedMesh(cell.roads.twoWay, matTwoWay);
      const mH = makeIndexedMesh(cell.roads.highway, matHighway);
      if (mB) grp.add(mB);
      if (mT) grp.add(mT);
      if (mH) grp.add(mH);

      if (dataTier <= 3 && cell.pads.length) {
        for (const p of cell.pads) {
          const pad = new THREE.Mesh(padUnitGeo, junctionMat);
          pad.position.set(p.x, p.y, p.z);
          pad.scale.set(p.rad, 1, p.rad);
          grp.add(pad);
        }
      }

      // Streetlight halo points in Tier 2 & Tier 3 (distant light ribbon cue!)
      if (dataTier <= 3 && cell.bulbs.length) {
        const haloPositions = new Float32Array(cell.bulbs.length * 3);
        for (let i = 0; i < cell.bulbs.length; i++) {
          const bp = cell.bulbs[i].pos;
          haloPositions[i * 3] = bp.x;
          haloPositions[i * 3 + 1] = bp.y - 0.12;
          haloPositions[i * 3 + 2] = bp.z;
        }
        const haloGeo = new THREE.BufferGeometry();
        haloGeo.setAttribute('position', new THREE.BufferAttribute(haloPositions, 3));
        const haloPts = new THREE.Points(haloGeo, this.lampHaloMat);
        haloPts.visible = this.streetlightsVisibleNow;
        grp.add(haloPts);
        grp.userData.halos.push(haloPts);
        this.activeLampHaloPoints.add(haloPts);
      }

      // Tier 2 ONLY: Full Indian Sidewalks, Kerbs, Bollards & Complete Fixed Streetlight Poles + Asphalt Light Pools!
      if (dataTier === 2) {
        const swTop = makeIndexedMesh(cell.sidewalkTop, swTopMat);
        const swKerb = makeIndexedMesh(cell.sidewalkKerb, swKerbMat);
        if (swTop) grp.add(swTop);
        if (swKerb) grp.add(swKerb);

        if (cell.bollards.length) {
          const bInst = new THREE.InstancedMesh(bolGeo, bolMat, cell.bollards.length);
          const cInst = new THREE.InstancedMesh(bolCapGeo, bolCapMat, cell.bollards.length);
          cell.bollards.forEach((b, idx) => {
            dummy.position.set(b.x, b.y + 0.39, b.z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            bInst.setMatrixAt(idx, dummy.matrix);
            dummy.position.set(b.x, b.y + 0.56, b.z);
            dummy.updateMatrix();
            cInst.setMatrixAt(idx, dummy.matrix);
          });
          bInst.instanceMatrix.needsUpdate = true;
          cInst.instanceMatrix.needsUpdate = true;
          grp.add(bInst, cInst);
        }

        if (cell.poles.length) {
          const shaftInst = new THREE.InstancedMesh(shaftGeo, poleMat, cell.poles.length);
          const armInst = new THREE.InstancedMesh(armGeo, poleMat, cell.poles.length);
          const braceInst = new THREE.InstancedMesh(braceGeo, poleMat, cell.poles.length);
          cell.poles.forEach((p, idx) => {
            const poleHScale = p.isHighwayDual ? 1.08 : 1.0;
            dummy.position.set(p.pos.x, p.pos.y + 4.4 * poleHScale, p.pos.z);
            dummy.rotation.set(0, p.yaw, 0);
            dummy.scale.set(1, poleHScale, 1);
            dummy.updateMatrix();
            shaftInst.setMatrixAt(idx, dummy.matrix);

            if (p.isHighwayDual) {
              dummy.position.set(p.pos.x, p.pos.y + 9.38, p.pos.z);
              dummy.rotation.set(0, p.armYaw, 0);
              dummy.scale.set(p.armLen, 1, 1);
              dummy.updateMatrix();
              armInst.setMatrixAt(idx, dummy.matrix);

              dummy.position.set(p.pos.x, p.pos.y + 9.05, p.pos.z);
              dummy.rotation.set(0, p.armYaw, 0);
              dummy.scale.set(1.2, 1, 1);
              dummy.updateMatrix();
              braceInst.setMatrixAt(idx, dummy.matrix);
            } else {
              const halfArm = p.armLen * 0.5;
              dummy.position.set(p.pos.x + p.inward.x * halfArm, p.pos.y + 8.76, p.pos.z + p.inward.z * halfArm);
              dummy.rotation.set(0, p.armYaw, 0);
              dummy.scale.set(p.armLen, 1, 1);
              dummy.updateMatrix();
              armInst.setMatrixAt(idx, dummy.matrix);

              dummy.position.set(p.pos.x + p.inward.x * 0.42, p.pos.y + 8.42, p.pos.z + p.inward.z * 0.42);
              dummy.rotation.set(0, p.armYaw, 0.52);
              dummy.scale.set(1.0, 1, 1);
              dummy.updateMatrix();
              braceInst.setMatrixAt(idx, dummy.matrix);
            }
          });
          shaftInst.instanceMatrix.needsUpdate = true;
          armInst.instanceMatrix.needsUpdate = true;
          braceInst.instanceMatrix.needsUpdate = true;
          grp.add(shaftInst, armInst, braceInst);
        }

        if (cell.bulbs.length) {
          const hoodInst = new THREE.InstancedMesh(hoodGeo, hoodMat, cell.bulbs.length);
          const bInst = new THREE.InstancedMesh(bulbGeo, this.lampBulbMat, cell.bulbs.length);
          cell.bulbs.forEach((b, idx) => {
            dummy.position.copy(b.hoodPos || b.pos);
            dummy.rotation.set(0, b.yaw, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            hoodInst.setMatrixAt(idx, dummy.matrix);

            dummy.position.copy(b.pos);
            dummy.rotation.set(0, b.yaw, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            bInst.setMatrixAt(idx, dummy.matrix);
          });
          hoodInst.instanceMatrix.needsUpdate = true;
          bInst.instanceMatrix.needsUpdate = true;
          grp.add(hoodInst, bInst);
        }

        if (cell.pools.length) {
          const pInst = new THREE.InstancedMesh(poolPlaneGeo, this.lampPoolMat, cell.pools.length);
          cell.pools.forEach((p, idx) => {
            dummy.position.copy(p.pos);
            dummy.rotation.set(-Math.PI / 2, 0, 0);
            dummy.scale.set(p.scale, p.scale, 1);
            dummy.updateMatrix();
            pInst.setMatrixAt(idx, dummy.matrix);
          });
          pInst.instanceMatrix.needsUpdate = true;
          pInst.visible = this.streetlightsVisibleNow;
          grp.add(pInst);
          grp.userData.pools.push(pInst);
          this.activeLampPoolMeshes.add(pInst);
        }
      }

      return grp;
    };

    const roadGroupRoot = new THREE.Group();
    this.root.add(roadGroupRoot);

    for (const cell of cells.values()) {
      if (this.multiRes) {
        this.multiRes.register({
          id: cell.id,
          kind: 'road_cell',
          x: cell.centerX,
          y: 0,
          z: cell.centerZ,
          radius: cell.radius,
          hasInteraction: false,
          t2Radius: 180,
          t3Radius: 680,
          t4Radius: 1650,
          parentGroup: roadGroupRoot,
          onLoadData: (dataTier) => buildRoadCellTier(cell, dataTier),
          onUnloadData: (_oldTier, obj) => {
            if (!obj) return;
            for (const p of obj.userData.pools || []) this.activeLampPoolMeshes.delete(p);
            for (const h of obj.userData.halos || []) this.activeLampHaloPoints.delete(h);
            disposeThreeObject(obj);
          }
        });
      } else {
        roadGroupRoot.add(buildRoadCellTier(cell, 2));
      }
    }
  }

  // 3a2. Old City Heritage Zone Entry Signs ("NO PRIVATE CARS — CITY BUSES & WALKERS ONLY")
  _buildOldCityGateSigns(map) {
    const signTex = createSignTexture(
      'OLD CITY · NO PRIVATE CARS',
      'CITY BUSES & WALKERS ONLY',
      '#7a241c',
      'जुने पुणे · खाजगी वाहनांना प्रवेश बंद'
    );
    const signMat = new THREE.MeshBasicMaterial({ map: signTex, color: '#f0ece4' });
    this.parkingSignMats.push(signMat);
    const postMat = new THREE.MeshStandardMaterial({ color: '#4c525e', roughness: 0.82, metalness: 0.15 });
    const postGeo = new THREE.CylinderGeometry(0.08, 0.1, 3.6, 7);
    const boardBackGeo = new THREE.BoxGeometry(3.4, 1.12, 0.1);
    const boardFaceGeo = new THREE.PlaneGeometry(3.32, 1.04);

    for (const edge of map.edges) {
      if (!edge.oldCityRestricted) continue;
      const fromNd = map.nodes[edge.from];
      const toNd = map.nodes[edge.to];
      const gateways = [];
      if (!fromNd.isOldCity || edge.from === 'oc_s') gateways.push({ s: edge.samples[Math.min(3, edge.samples.length - 1)], dirSign: 1 });
      if (!toNd.isOldCity || edge.to === 'oc_s') gateways.push({ s: edge.samples[Math.max(0, edge.samples.length - 4)], dirSign: -1 });

      for (const gw of gateways) {
        const s = gw.s;
        const side = gw.dirSign > 0 ? -1 : 1; // Left sidewalk approaching the Old City gate!
        const sx = s.pos.x + s.right.x * side * (edge.width * 0.5 + 1.5);
        const sz = s.pos.z + s.right.z * side * (edge.width * 0.5 + 1.5);
        const yaw = Math.atan2(-s.flatTan.x * gw.dirSign, -s.flatTan.z * gw.dirSign);

        const sg = new THREE.Group();
        sg.position.set(sx, s.pos.y, sz);
        sg.rotation.y = yaw;
        const pL = new THREE.Mesh(postGeo, postMat);
        pL.position.set(-1.25, 1.8, 0);
        const pR = new THREE.Mesh(postGeo, postMat);
        pR.position.set(1.25, 1.8, 0);
        const back = new THREE.Mesh(boardBackGeo, postMat);
        back.position.set(0, 3.1, 0);
        const f1 = new THREE.Mesh(boardFaceGeo, signMat);
        f1.position.set(0, 3.1, 0.06);
        const f2 = new THREE.Mesh(boardFaceGeo, signMat);
        f2.position.set(0, 3.1, -0.06);
        f2.rotation.y = Math.PI;
        sg.add(pL, pR, back, f1, f2);
        this.root.add(sg);
      }
    }
  }

  // 3b. 3D Sahyadri Mountain Highway Tunnel (Vaulted Concrete Bore, Overhead Lights, Portals & Sculpted Mountain Ridge!)
  _buildHighwayTunnels(map) {
    const tunnelEdges = map.edges.filter((e) => e.style === 'tunnel');
    if (!tunnelEdges.length) return;

    const vaultMat = markShared(new THREE.MeshStandardMaterial({
      color: '#2d3139',
      roughness: 0.94,
      metalness: 0.0,
      side: THREE.DoubleSide
    }));
    const ribMat = markShared(new THREE.MeshStandardMaterial({ color: '#464b54', roughness: 0.92, metalness: 0.0 }));
    const wallTileMat = markShared(new THREE.MeshStandardMaterial({ color: '#b5b2a8', roughness: 0.88, metalness: 0.0 }));
    const portalConcreteMat = markShared(new THREE.MeshStandardMaterial({ color: '#8d8980', roughness: 0.92, metalness: 0.0 }));
    const kerbMat = markShared(new THREE.MeshStandardMaterial({ map: this.indianKerbTexture, roughness: 0.9, metalness: 0.0 }));

    for (const edge of tunnelEdges) {
      const pA = edge.samples[0].pos;
      const pB = edge.samples[edge.samples.length - 1].pos;
      const mid = new THREE.Vector3().lerpVectors(pA, pB, 0.5);
      const delta = new THREE.Vector3().subVectors(pB, pA);
      const horizLen = Math.hypot(delta.x, delta.z);
      const totalLen = delta.length();
      const yaw = Math.atan2(delta.x, delta.z);
      const pitch = -Math.atan2(delta.y, horizLen);
      this.lonavalaStats.tunnelLengthM = Math.round(totalLen);

      const buildTunnelGroup = () => {
        const tg = new THREE.Group();
        tg.rotation.order = 'YXZ';
        tg.position.copy(mid);
        tg.rotation.set(pitch, yaw, 0);

        const halfSpan = 12.7;
        const wallH = 3.2;
        const archRise = 7.9;
        const arcSegs = 22;
        const profile = [[-halfSpan, -0.5], [-halfSpan, wallH]];
        for (let k = 1; k < arcSegs; k++) {
          const th = Math.PI - (k / arcSegs) * Math.PI;
          profile.push([Math.cos(th) * halfSpan, wallH + Math.sin(th) * archRise]);
        }
        profile.push([halfSpan, wallH], [halfSpan, -0.5]);

        const halfL = totalLen * 0.5;
        const zRings = 24;
        const vPos = [];
        const vIdx = [];
        const pCount = profile.length;
        for (let iz = 0; iz <= zRings; iz++) {
          const z = -halfL + (iz / zRings) * totalLen;
          for (let ip = 0; ip < pCount; ip++) vPos.push(profile[ip][0], profile[ip][1], z);
        }
        for (let iz = 0; iz < zRings; iz++) {
          for (let ip = 0; ip < pCount - 1; ip++) {
            const a = iz * pCount + ip, b = a + 1, c = a + pCount, d = c + 1;
            vIdx.push(a, c, b, b, c, d);
          }
        }
        const vaultGeo = new THREE.BufferGeometry();
        vaultGeo.setAttribute('position', new THREE.Float32BufferAttribute(vPos, 3));
        vaultGeo.setIndex(vIdx);
        vaultGeo.computeVertexNormals();
        tg.add(new THREE.Mesh(vaultGeo, vaultMat));

        const sideWallGeo = new THREE.BoxGeometry(0.45, 2.7, totalLen);
        const sideKerbGeo = new THREE.BoxGeometry(0.7, 0.55, totalLen);
        for (const side of [-1, 1]) {
          const sw = new THREE.Mesh(sideWallGeo, wallTileMat);
          sw.position.set(side * (halfSpan - 0.25), 1.45, 0);
          const sk = new THREE.Mesh(sideKerbGeo, kerbMat);
          sk.position.set(side * (halfSpan - 0.65), 0.3, 0);
          tg.add(sw, sk);
        }

        const med = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.72, totalLen - 16), portalConcreteMat);
        med.position.set(0, 0.4, 0);
        tg.add(med);

        const ribGeo = new THREE.TorusGeometry(halfSpan - 0.35, 0.36, 6, 20, Math.PI);
        const lampGeo = new THREE.BoxGeometry(1.4, 0.2, 2.6);
        const ribStep = 20;
        const ribCount = Math.floor((totalLen - 24) / ribStep);
        for (let r = 0; r <= ribCount; r++) {
          const z = -halfL + 14 + r * ribStep;
          const rib = new THREE.Mesh(ribGeo, ribMat);
          rib.position.set(0, wallH, z);
          rib.scale.set(1, archRise / halfSpan, 1);
          tg.add(rib);
          for (const lx of [-6.0, 6.0]) {
            const lamp = new THREE.Mesh(lampGeo, this.tunnelLampMat);
            lamp.position.set(lx, wallH + archRise * 0.87, z);
            tg.add(lamp);
          }
        }

        for (const zFrac of [-0.34, 0, 0.34]) {
          const tpl = new THREE.PointLight('#ffba66', 95, 115, 1.45);
          tpl.position.set(0, 9.2, zFrac * totalLen);
          tg.add(tpl);
        }

        const portals = [
          { z: -halfL + 0.8, rotY: Math.PI, marathi: 'सह्याद्री बोगदा · लोणावळा', english: 'Sahyadri Tunnel (265 m)', dir: '↑ लोणावळा गाव / LONAVALA VILLAGE & LAKES' },
          { z: halfL - 0.8, rotY: 0, marathi: 'सह्याद्री बोगदा · पुणे', english: 'Sahyadri Tunnel (265 m)', dir: '↑ पुणे शहर / PUNE CITY EXPRESSWAY' }
        ];
        for (const pt of portals) {
          const pg = new THREE.Group();
          pg.position.set(0, 0, pt.z);
          pg.rotation.y = pt.rotY;
          const buttressGeo = new THREE.BoxGeometry(5.5, 14.2, 3.2);
          const bL = new THREE.Mesh(buttressGeo, portalConcreteMat);
          bL.position.set(-halfSpan - 2.4, 6.8, 0);
          const bR = bL.clone();
          bR.position.x = halfSpan + 2.4;
          const header = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2 + 10.2, 4.6, 3.4), portalConcreteMat);
          header.position.set(0, wallH + archRise + 1.8, 0);
          const tex = createHighwayGantryTexture(pt.marathi, pt.english, '48', pt.dir);
          const signMat = new THREE.MeshBasicMaterial({ map: tex, color: '#e6e8e4' });
          const signFace = new THREE.Mesh(new THREE.PlaneGeometry(17.5, 3.8), signMat);
          signFace.position.set(0, wallH + archRise + 1.8, 1.75);
          pg.add(bL, bR, header, signFace);
          tg.add(pg);
        }

        const mSegX = 28, mSegZ = 20, mSpanX = 270, mSpanZ = totalLen - 6;
        const mGeo = new THREE.PlaneGeometry(mSpanX, mSpanZ, mSegX, mSegZ);
        mGeo.rotateX(-Math.PI / 2);
        const mPos = mGeo.attributes.position;
        const mCol = new Float32Array(mPos.count * 3);
        const cGreen = new THREE.Color('#305a35'), cOlive = new THREE.Color('#4c5e3a'), cRock = new THREE.Color('#433e3a'), tmpC = new THREE.Color();
        for (let i = 0; i < mPos.count; i++) {
          const lx = mPos.getX(i), lz = mPos.getZ(i);
          const uX = lx / (mSpanX * 0.5), uZ = lz / (mSpanZ * 0.5);
          const domeX = Math.cos(Math.min(1, Math.abs(uX)) * Math.PI * 0.5);
          const domeZ = Math.cos(Math.min(1, Math.abs(uZ)) * Math.PI * 0.44);
          const noise = Math.sin(lx * 0.045 + lz * 0.032) * 5.2 + Math.cos(lx * 0.09 - lz * 0.07) * 2.8;
          const minClear = Math.abs(lx) < halfSpan + 12 ? wallH + archRise + 2.4 : -18;
          let my = -16 + Math.pow(domeX, 0.85) * domeZ * 78 + noise * domeX * domeZ;
          if (Math.abs(lx) < halfSpan + 11) my = Math.max(minClear, my);
          mPos.setY(i, my);
          const band = ((my + 30) % 18) / 18;
          tmpC.copy(cGreen).lerp(cOlive, Math.abs(uX) * 0.45);
          if (band > 0.52 || Math.abs(uZ) > 0.84) tmpC.lerp(cRock, 0.58);
          mCol[i * 3] = tmpC.r; mCol[i * 3 + 1] = tmpC.g; mCol[i * 3 + 2] = tmpC.b;
        }
        mGeo.setAttribute('color', new THREE.BufferAttribute(mCol, 3));
        mGeo.computeVertexNormals();
        tg.add(new THREE.Mesh(mGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.98, metalness: 0.0, side: THREE.DoubleSide })));
        return tg;
      };

      if (this.multiRes) {
        this.multiRes.register({
          id: `tunnel_${edge.id}`,
          kind: 'tunnel',
          x: mid.x,
          y: mid.y,
          z: mid.z,
          radius: totalLen * 0.6,
          hasInteraction: false,
          t2Radius: 950,
          t3Radius: 1650,
          t4Radius: 2050,
          parentGroup: this.root,
          onLoadData: () => buildTunnelGroup(),
          onUnloadData: (_t, obj) => disposeThreeObject(obj)
        });
      } else {
        this.root.add(buildTunnelGroup());
      }
    }
  }

  // 4b. Lonavala Hill-Station Village (Streamed On-Demand Loadable: unloads completely while driving in Pune!)
  _buildLonavalaVillage(map, rand) {
    const lonNode = map.nodes.lonavala;
    if (!lonNode) return;

    const lakes = map.lakes || [];
    this.lonavalaStats.lakeCount = lakes.length;

    // 1. Pre-compute deterministic lake shoreline boulders, jetty climbable surfaces & cottage placements (lightweight math!)
    const lakeRocks = [];
    for (const lk of lakes) {
      const rocks = [];
      for (let b = 0; b < 18; b++) {
        const ang = (b / 18) * Math.PI * 2 + rand() * 0.25;
        const bx = lk.x + Math.cos(ang) * (lk.rx + 4 + rand() * 12);
        const bz = lk.z + Math.sin(ang) * (lk.rz + 4 + rand() * 12);
        if (map.getRoadDistanceAt(bx, bz) < 12) continue;
        const by = map.getHeightAt(bx, bz);
        const r = 1.6 + rand() * 2.4;
        rocks.push({ bx, by, bz, r, rx: rand(), ry: rand() * 3, rz: rand() });
      }
      lakeRocks.push({ lk, rocks });
      if (lk.jetty) {
        const deckLen = 18.0, deckW = 4.2;
        const cosJ = Math.cos(lk.jetty.yaw), sinJ = Math.sin(lk.jetty.yaw);
        const localZ = deckLen * 0.5 - 3.0;
        map.addClimbableBox({
          x: lk.jetty.x + localZ * sinJ,
          z: lk.jetty.z + localZ * cosJ,
          yaw: lk.jetty.yaw,
          halfW: deckW * 0.5,
          halfL: deckLen * 0.5,
          baseY: lk.waterY - 0.5,
          topY: lk.waterY + 1.0,
          label: `${lk.name} Wooden Jetty`
        });
      }
    }

    const houses = [];
    const lonEdges = map.edges.filter((e) => e.style === 'village_highway' || e.style === 'village_lane');
    const tryAddHouse = (hx, hz, yaw, isLargerVilla) => {
      if (map.getRoadDistanceAt(hx, hz) < 15.5) return;
      if (map.isInsideLake && map.isInsideLake(hx, hz, 18)) return;
      if (map.isInsideParkingLot && map.isInsideParkingLot(hx, hz, null, 7.5)) return;
      if (hz > -1415) return;
      const w = isLargerVilla ? 10.5 + rand() * 4.5 : 7.5 + rand() * 3.5;
      const d = isLargerVilla ? 8.5 + rand() * 3.5 : 6.5 + rand() * 2.8;
      const wallH = isLargerVilla ? 4.4 + (rand() < 0.45 ? 2.8 : 0) : 3.6 + (rand() < 0.25 ? 2.4 : 0);
      const halfW = w * 0.5 + 0.8, halfL = d * 0.5 + 0.8;
      const minSpacing = Math.hypot(halfW, halfL) + 3.5;
      if (houses.some((o) => Math.hypot(o.x - hx, o.z - hz) < minSpacing + o.boundR * 0.7)) return;
      if (Math.hypot(hx - lonNode.x, hz - lonNode.z) < 28) return;
      const baseY = map.getHeightAt(hx, hz);
      if (baseY > 46) return;
      const hDx = Math.abs(map.getHeightAt(hx + 5, hz) - map.getHeightAt(hx - 5, hz));
      const hDz = Math.abs(map.getHeightAt(hx, hz + 5) - map.getHeightAt(hx, hz - 5));
      if (Math.max(hDx, hDz) > 5.2) return;

      const house = {
        x: hx, y: baseY, z: hz, w, d, wallH, yaw,
        wallPaletteIdx: Math.floor(rand() * 4),
        roofPaletteIdx: rand() < 0.74 ? 0 : 1,
        boundR: Math.hypot(halfW, halfL)
      };
      houses.push(house);
      const cosR = Math.abs(Math.cos(yaw)), sinR = Math.abs(Math.sin(yaw));
      const extX = halfW * cosR + halfL * sinR, extZ = halfW * sinR + halfL * cosR;
      map.buildingColliders.push({
        x: hx, z: hz, fx: Math.sin(yaw), fz: Math.cos(yaw), halfW, halfL, boundR: house.boundR,
        minX: hx - extX, maxX: hx + extX, minZ: hz - extZ, maxZ: hz + extZ
      });
    };

    for (const edge of lonEdges) {
      const isHw = edge.style === 'village_highway';
      const step = isHw ? 3 : 4;
      for (let i = 3; i < edge.samples.length - 3; i += step) {
        const s = edge.samples[i];
        const yawRoad = Math.atan2(s.flatTan.x, s.flatTan.z);
        for (const side of [-1, 1]) {
          if (rand() > (isHw ? 0.72 : 0.56)) continue;
          const distFromCenter = edge.width * 0.5 + (isHw ? 15 + rand() * 16 : 12 + rand() * 13);
          const hx = s.pos.x + s.right.x * side * distFromCenter;
          const hz = s.pos.z + s.right.z * side * distFromCenter;
          const faceYaw = yawRoad + (side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5);
          tryAddHouse(hx, hz, faceYaw + (rand() - 0.5) * 0.18, isHw && rand() < 0.55);
        }
      }
    }
    for (let k = 0; k < 48; k++) {
      const hx = lonNode.x - 460 + rand() * 940;
      const hz = lonNode.z - 460 + rand() * 1280;
      tryAddHouse(hx, hz, rand() * Math.PI * 2, rand() < 0.45);
    }
    this.lonavalaStats.houseCount = houses.length;

    const buildLonavalaTier = (dataTier) => {
      const vg = new THREE.Group();
      const timberMat = new THREE.MeshStandardMaterial({ color: '#6b472f', roughness: 0.88, metalness: 0.0 });
      const stoneMat = new THREE.MeshStandardMaterial({ color: '#686259', roughness: 0.94, metalness: 0.0 });
      const rockMat = new THREE.MeshStandardMaterial({ color: '#464542', roughness: 0.95, metalness: 0.0 });
      const boatMat = new THREE.MeshStandardMaterial({ color: '#8f5236', roughness: 0.84, metalness: 0.0 });
      const boatTrimMat = new THREE.MeshStandardMaterial({ color: '#e6ded0', roughness: 0.86, metalness: 0.0 });
      const wallMats = [
        new THREE.MeshStandardMaterial({ color: '#ece3d2', roughness: 0.92, metalness: 0.0 }),
        new THREE.MeshStandardMaterial({ color: '#e5cdb5', roughness: 0.92, metalness: 0.0 }),
        new THREE.MeshStandardMaterial({ color: '#d7dfd2', roughness: 0.92, metalness: 0.0 }),
        new THREE.MeshStandardMaterial({ color: '#d9b091', roughness: 0.92, metalness: 0.0 })
      ];
      const roofMats = [
        new THREE.MeshStandardMaterial({ color: '#9c4330', roughness: 0.9, metalness: 0.0 }),
        new THREE.MeshStandardMaterial({ color: '#46505c', roughness: 0.9, metalness: 0.0 })
      ];
      const boxGeo = new THREE.BoxGeometry(1, 1, 1);
      const roofGeo = new THREE.ConeGeometry(0.78, 1.0, 4);
      roofGeo.rotateY(Math.PI * 0.25);
      const rockGeo = new THREE.DodecahedronGeometry(1, 1);
      const dummy = new THREE.Object3D();

      // Lakes (rendered in all visible tiers)
      for (const { lk, rocks } of lakeRocks) {
        const waterGeo = new THREE.CircleGeometry(1, dataTier === 2 ? 48 : 20);
        waterGeo.rotateX(-Math.PI / 2);
        const water = new THREE.Mesh(waterGeo, this.lakeWaterMat);
        water.position.set(lk.x, lk.waterY, lk.z);
        water.scale.set(lk.rx + 18, 1, lk.rz + 18);
        vg.add(water);

        if (dataTier === 2) {
          for (const rk of rocks) {
            const rock = new THREE.Mesh(rockGeo, rockMat);
            rock.position.set(rk.bx, rk.by + rk.r * 0.35, rk.bz);
            rock.scale.set(rk.r * 1.3, rk.r * 0.72, rk.r * 1.1);
            rock.rotation.set(rk.rx, rk.ry, rk.rz);
            vg.add(rock);
          }
          if (lk.jetty) {
            const jg = new THREE.Group();
            jg.position.set(lk.jetty.x, lk.waterY, lk.jetty.z);
            jg.rotation.y = lk.jetty.yaw;
            const deckLen = 18.0, deckW = 4.2;
            const deck = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.28, deckLen), timberMat);
            deck.position.set(0, 0.85, deckLen * 0.5 - 3.0);
            jg.add(deck);
            for (let pz = -2; pz <= deckLen - 4; pz += 3.5) {
              for (const px of [-deckW * 0.44, deckW * 0.44]) {
                const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.6, 7), timberMat);
                piling.position.set(px, -0.45, pz);
                const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.05, 6), timberMat);
                bollard.position.set(px, 1.4, pz);
                jg.add(piling, bollard);
              }
            }
            const lanPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.8, 6), timberMat);
            lanPost.position.set(deckW * 0.42, 2.2, deckLen - 3.6);
            const lanBulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), this.warmLightMat);
            lanBulb.position.set(deckW * 0.42, 3.65, deckLen - 3.6);
            jg.add(lanPost, lanBulb);

            const boat = new THREE.Group();
            boat.position.set(deckW * 0.5 + 2.2, 0.08, deckLen - 6.5);
            boat.rotation.y = 0.28;
            boat.add(new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.48, 3.9), boatMat));
            const seat = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.1, 0.55), boatTrimMat);
            seat.position.y = 0.22;
            boat.add(seat);
            jg.add(boat);
            vg.add(jg);
          }
        }
      }

      if (houses.length) {
        if (dataTier === 2) {
          const plinthInst = new THREE.InstancedMesh(boxGeo, stoneMat, houses.length);
          houses.forEach((h, idx) => {
            dummy.position.set(h.x, h.y - 1.5, h.z);
            dummy.rotation.set(0, h.yaw, 0);
            dummy.scale.set(h.w + 0.9, 4.5, h.d + 0.9);
            dummy.updateMatrix();
            plinthInst.setMatrixAt(idx, dummy.matrix);
          });
          plinthInst.instanceMatrix.needsUpdate = true;
          vg.add(plinthInst);
        }

        for (let p = 0; p < wallMats.length; p++) {
          const subset = houses.filter((h) => h.wallPaletteIdx === p);
          if (!subset.length) continue;
          const wInst = new THREE.InstancedMesh(boxGeo, wallMats[p], subset.length);
          subset.forEach((h, idx) => {
            dummy.position.set(h.x, h.y + 0.72 + h.wallH * 0.5, h.z);
            dummy.rotation.set(0, h.yaw, 0);
            dummy.scale.set(h.w, h.wallH, h.d);
            dummy.updateMatrix();
            wInst.setMatrixAt(idx, dummy.matrix);
          });
          wInst.instanceMatrix.needsUpdate = true;
          vg.add(wInst);
        }

        for (let r = 0; r < roofMats.length; r++) {
          const subset = houses.filter((h) => h.roofPaletteIdx === r);
          if (!subset.length) continue;
          const rInst = new THREE.InstancedMesh(roofGeo, roofMats[r], subset.length);
          subset.forEach((h, idx) => {
            const roofH = Math.min(3.6, Math.max(2.1, Math.min(h.w, h.d) * 0.34));
            dummy.position.set(h.x, h.y + 0.72 + h.wallH + roofH * 0.5 - 0.12, h.z);
            dummy.rotation.set(0, h.yaw, 0);
            dummy.scale.set(h.w + 1.8, roofH, h.d + 1.8);
            dummy.updateMatrix();
            rInst.setMatrixAt(idx, dummy.matrix);
          });
          rInst.instanceMatrix.needsUpdate = true;
          vg.add(rInst);
        }

        if (dataTier === 2) {
          const winList = [];
          for (const h of houses) {
            const cos = Math.cos(h.yaw), sin = Math.sin(h.yaw);
            const floors = h.wallH > 5.5 ? 2 : 1;
            for (let f = 0; f < floors; f++) {
              const wy = h.y + 0.72 + 1.7 + f * 2.65;
              for (const sideZ of [-1, 1]) {
                for (const wxOff of [-h.w * 0.24, h.w * 0.24]) {
                  const lz = sideZ * (h.d * 0.5 + 0.06);
                  winList.push({ x: h.x + wxOff * cos + lz * sin, y: wy, z: h.z - wxOff * sin + lz * cos, yaw: h.yaw });
                }
              }
            }
          }
          if (winList.length) {
            const winInst = new THREE.InstancedMesh(boxGeo, this.lonavalaWindowMat, winList.length);
            winList.forEach((w, idx) => {
              dummy.position.set(w.x, w.y, w.z);
              dummy.rotation.set(0, w.yaw, 0);
              dummy.scale.set(1.5, 1.35, 0.12);
              dummy.updateMatrix();
              winInst.setMatrixAt(idx, dummy.matrix);
            });
            winInst.instanceMatrix.needsUpdate = true;
            vg.add(winInst);
          }

          const lg = new THREE.Group();
          lg.position.set(lonNode.x, lonNode.y, lonNode.z);
          const signTex = createSignTexture('LONAVALA HILL VILLAGE', 'SAHYADRI HILLS, COTTAGES & TWIN LAKES', '#1e4d3a', lonNode.marathiName || 'लोणावळा गाव');
          const signMat = new THREE.MeshBasicMaterial({ map: signTex, color: '#e6e8e4' });
          const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 6.5, 8), timberMat);
          postL.position.set(14.5, 3.25, -14);
          const postR = postL.clone();
          postR.position.set(24.5, 3.25, -14);
          const boardBack = new THREE.Mesh(new THREE.BoxGeometry(11.4, 3.0, 0.28), timberMat);
          boardBack.position.set(19.5, 5.4, -14);
          const boardF = new THREE.Mesh(new THREE.PlaneGeometry(11.0, 2.8), signMat);
          boardF.position.set(19.5, 5.4, -13.84);
          const boardB = new THREE.Mesh(new THREE.PlaneGeometry(11.0, 2.8), signMat);
          boardB.position.set(19.5, 5.4, -14.16);
          boardB.rotation.y = Math.PI;
          lg.add(postL, postR, boardBack, boardF, boardB);
          vg.add(lg);
        }
      }

      return vg;
    };

    if (this.multiRes) {
      this.multiRes.register({
        id: 'lonavala_village',
        kind: 'village',
        x: lonNode.x,
        y: lonNode.y,
        z: lonNode.z,
        radius: 650,
        hasInteraction: false,
        t2Radius: 1400,
        t3Radius: 1950,
        t4Radius: 2450,
        parentGroup: this.root,
        onLoadData: (dataTier) => buildLonavalaTier(dataTier),
        onUnloadData: (_t, obj) => disposeThreeObject(obj)
      });
    } else {
      this.root.add(buildLonavalaTier(2));
    }
  }

  _buildHighwayInfrastructure(map) {
    const hwEdges = map.edges.filter((e) => e.style === 'highway');
    if (!hwEdges.length) return;

    const medianPieces = [];
    const guardrailPieces = [];
    const postPieces = [];

    for (const edge of hwEdges) {
      const samples = edge.samples;
      const halfW = edge.width * 0.5;
      for (let i = 0; i < samples.length - 1; i++) {
        const a = samples[i];
        const b = samples[i + 1];
        // Leave clean open interchange aprons within 26m of every highway node!
        if (a.s < 26 || edge.length - b.s < 26) continue;

        const mid = new THREE.Vector3().lerpVectors(a.pos, b.pos, 0.5);
        const segVec = new THREE.Vector3().subVectors(b.pos, a.pos);
        const segHoriz = Math.max(0.5, Math.hypot(segVec.x, segVec.z));
        const segLen = Math.max(0.5, segVec.length());
        const yaw = Math.atan2(segVec.x, segVec.z);
        const pitch = -Math.atan2(segVec.y, segHoriz);
        const right = a.right;

        // Raised concrete New Jersey central median barrier (slope-aligned!)
        medianPieces.push({ x: mid.x, y: mid.y + 0.42, z: mid.z, len: segLen + 0.2, yaw, pitch });

        // Steel W-beam crash guardrails along BOTH outer highway shoulders (slope-aligned!)
        for (const side of [-1, 1]) {
          const lat = side * (halfW + 0.45);
          guardrailPieces.push({
            x: mid.x + right.x * lat,
            y: mid.y + 0.68,
            z: mid.z + right.z * lat,
            len: segLen + 0.2,
            yaw,
            pitch
          });
          if (i % 2 === 0) {
            postPieces.push({
              x: a.pos.x + right.x * (lat + side * 0.12),
              y: a.pos.y + 0.45,
              z: a.pos.z + right.z * (lat + side * 0.12),
              yaw
            });
          }
        }
      }
    }

    const dummy = new THREE.Object3D();
    dummy.rotation.order = 'YXZ';
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);

    if (medianPieces.length) {
      const medMat = new THREE.MeshStandardMaterial({ color: '#7d7a74', roughness: 0.95, metalness: 0.0 });
      const medInst = new THREE.InstancedMesh(boxGeo, medMat, medianPieces.length);
      medianPieces.forEach((p, idx) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.pitch, p.yaw, 0);
        dummy.scale.set(0.76, 0.72, p.len);
        dummy.updateMatrix();
        medInst.setMatrixAt(idx, dummy.matrix);
      });
      medInst.instanceMatrix.needsUpdate = true;
      this.root.add(medInst);
    }

    if (guardrailPieces.length) {
      const railMat = new THREE.MeshStandardMaterial({ color: '#9ca5b0', metalness: 0.12, roughness: 0.78 });
      const railInst = new THREE.InstancedMesh(boxGeo, railMat, guardrailPieces.length);
      guardrailPieces.forEach((p, idx) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.pitch, p.yaw, 0);
        dummy.scale.set(0.14, 0.34, p.len);
        dummy.updateMatrix();
        railInst.setMatrixAt(idx, dummy.matrix);
      });
      railInst.instanceMatrix.needsUpdate = true;
      this.root.add(railInst);
    }

    if (postPieces.length) {
      const postMat = new THREE.MeshStandardMaterial({ color: '#5f6772', metalness: 0.12, roughness: 0.82 });
      const postInst = new THREE.InstancedMesh(boxGeo, postMat, postPieces.length);
      postPieces.forEach((p, idx) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(0.12, 0.9, 0.12);
        dummy.updateMatrix();
        postInst.setMatrixAt(idx, dummy.matrix);
      });
      postInst.instanceMatrix.needsUpdate = true;
      this.root.add(postInst);
    }

    // Iconic Indian Green NHAI Overhead Highway Portal Gantries spanning each of the 3 Highways!
    const gantrySpecs = [
      {
        edgeId: 'hw_south_w_seg',
        u: 0.45,
        marathi: 'दक्षिण बाह्यवळण महामार्ग',
        english: 'South Bypass Highway',
        nh: '65',
        dir: '← पश्चिम / WEST   ·   पूर्व / EAST →'
      },
      {
        edgeId: 'hw_west_m_s',
        u: 0.5,
        marathi: 'पश्चिम किनारा महामार्ग',
        english: 'West Edge Expressway',
        nh: '48',
        dir: '↑ उत्तर / NORTH   ·   नैऋत्य / SOUTH-WEST ↓'
      },
      {
        edgeId: 'hw_east_m_se',
        u: 0.48,
        marathi: 'पूर्व किनारा महामार्ग',
        english: 'East Edge Expressway',
        nh: '753F',
        dir: '↗ ईशान्य / NORTH-EAST   ·   दक्षिण / SOUTH ↓'
      },
      {
        edgeId: 'hw_east_ne_m',
        u: 0.52,
        marathi: 'पूर्व किनारा महामार्ग',
        english: 'East Edge Expressway',
        nh: '753F',
        dir: '↗ ईशान्य / NORTH-EAST   ·   दक्षिण / SOUTH ↓'
      },
      {
        edgeId: 'hw_west_s_sw',
        u: 0.5,
        marathi: 'पश्चिम किनारा महामार्ग',
        english: 'West Edge Expressway',
        nh: '48',
        dir: '↑ उत्तर / NORTH   ·   नैऋत्य / SOUTH-WEST ↓'
      }
    ];

    const trussMat = new THREE.MeshStandardMaterial({ color: '#6e7784', metalness: 0.14, roughness: 0.78 });
    const legGeo = new THREE.CylinderGeometry(0.28, 0.34, 8.6, 8);
    const beamGeo = new THREE.BoxGeometry(27.0, 0.46, 0.38);
    const boardBackGeo = new THREE.BoxGeometry(15.2, 3.65, 0.5);
    const boardFaceGeo = new THREE.PlaneGeometry(14.9, 3.45);
    this.highwayGantryPositions = [];

    for (const gs of gantrySpecs) {
      const edge = map.edges.find((e) => e.id === gs.edgeId);
      if (!edge) continue;
      const sIdx = Math.min(edge.samples.length - 1, Math.max(0, Math.round(gs.u * (edge.samples.length - 1))));
      const s = edge.samples[sIdx];
      const yaw = Math.atan2(s.flatTan.x, s.flatTan.z);
      this.highwayGantryPositions.push(s.pos.clone());

      const g = new THREE.Group();
      g.position.set(s.pos.x, s.pos.y, s.pos.z);
      g.rotation.y = yaw;

      const legL = new THREE.Mesh(legGeo, trussMat);
      legL.position.set(-13.2, 4.3, 0);
      const legR = legL.clone();
      legR.position.x = 13.2;
      const topBeam = new THREE.Mesh(beamGeo, trussMat);
      topBeam.position.set(0, 8.4, 0);

      const tex = createHighwayGantryTexture(gs.marathi, gs.english, gs.nh, gs.dir);
      const faceMat = new THREE.MeshBasicMaterial({ map: tex, color: '#e6e8e4' });
      this.parkingSignMats.push(faceMat);

      // Sign housing wraps cleanly around topBeam so the gantry beam NEVER cuts across the Marathi/English text!
      const boardBack = new THREE.Mesh(boardBackGeo, trussMat);
      boardBack.position.set(0, 7.65, 0);
      const faceF = new THREE.Mesh(boardFaceGeo, faceMat);
      faceF.position.set(0, 7.65, 0.27);
      const faceB = new THREE.Mesh(boardFaceGeo, faceMat);
      faceB.position.set(0, 7.65, -0.27);
      faceB.rotation.y = Math.PI;

      g.add(legL, legR, topBeam, boardBack, faceF, faceB);
      this.root.add(g);
    }
  }

  _buildTurningRoadsigns(map) {
    const turns = map.turnJunctions || [];
    if (!turns.length) return;

    const poleMat = new THREE.MeshStandardMaterial({ color: '#58606e', metalness: 0.14, roughness: 0.78 });
    const leftTex = createTurnWarningSignTexture('left');
    const rightTex = createTurnWarningSignTexture('right');
    const chevronLeftTex = createChevronCurveTexture('left');
    const chevronRightTex = createChevronCurveTexture('right');

    const leftSignMat = new THREE.MeshBasicMaterial({ map: leftTex, color: '#eceae4' });
    const rightSignMat = new THREE.MeshBasicMaterial({ map: rightTex, color: '#eceae4' });
    const chevLeftMat = new THREE.MeshBasicMaterial({ map: chevronLeftTex, color: '#eceae4' });
    const chevRightMat = new THREE.MeshBasicMaterial({ map: chevronRightTex, color: '#eceae4' });
    this.parkingSignMats.push(leftSignMat, rightSignMat, chevLeftMat, chevRightMat);

    const postGeo = new THREE.CylinderGeometry(0.075, 0.095, 2.35, 8);
    const boardBackGeo = new THREE.BoxGeometry(1.52, 1.88, 0.08);
    const boardFaceGeo = new THREE.PlaneGeometry(1.46, 1.82);

    const chevPostGeo = new THREE.CylinderGeometry(0.06, 0.07, 1.35, 6);
    const chevBackGeo = new THREE.BoxGeometry(1.66, 0.84, 0.07);
    const chevFaceGeo = new THREE.PlaneGeometry(1.6, 0.78);

    for (const tj of turns) {
      // 1. Place Indian IRC Turning Roadsign on BOTH incoming approaches ~34m before the curve
      for (const ap of tj.approaches) {
        const signPos = ap.pos.clone().addScaledVector(ap.leftShoulder, ap.roadHalfW + 1.8);
        const signY = map.getHeightAt(signPos.x, signPos.z);
        const g = new THREE.Group();
        g.position.set(signPos.x, signY, signPos.z);
        // Face oncoming driver (opposite to travelDir)
        g.rotation.y = Math.atan2(-ap.travelDir.x, -ap.travelDir.z);

        const post = new THREE.Mesh(postGeo, poleMat);
        post.position.y = 1.18;
        const back = new THREE.Mesh(boardBackGeo, poleMat);
        back.position.y = 3.25;
        const face = new THREE.Mesh(boardFaceGeo, ap.turnDir === 'left' ? leftSignMat : rightSignMat);
        face.position.set(0, 3.25, 0.05);

        g.add(post, back, face);
        this.root.add(g);
      }

      // 2. Place 3 high-visibility yellow-black curve chevron boards around the outside apex of the turn!
      const baseAngle = Math.atan2(tj.outerDir.z, tj.outerDir.x);
      const primaryDir = tj.approaches[0]?.turnDir || 'right';
      for (const offsetAng of [-0.42, 0, 0.42]) {
        const ang = baseAngle + offsetAng;
        const cx = tj.x + Math.cos(ang) * 14.2;
        const cz = tj.z + Math.sin(ang) * 14.2;
        const cy = map.getHeightAt(cx, cz);

        const cg = new THREE.Group();
        cg.position.set(cx, cy, cz);
        // Face inward toward the curve center
        cg.rotation.y = Math.atan2(tj.x - cx, tj.z - cz);

        const cPost = new THREE.Mesh(chevPostGeo, poleMat);
        cPost.position.y = 0.68;
        const cBack = new THREE.Mesh(chevBackGeo, poleMat);
        cBack.position.y = 1.72;
        const cFace = new THREE.Mesh(chevFaceGeo, primaryDir === 'left' ? chevLeftMat : chevRightMat);
        cFace.position.set(0, 1.72, 0.045);

        cg.add(cPost, cBack, cFace);
        this.root.add(cg);
      }
    }
  }

  _buildIndianRoundabouts(map) {
    const roundabouts = map.roundabouts || [];
    if (!roundabouts.length) return;

    const kerbMat = markShared(new THREE.MeshStandardMaterial({ map: this.indianKerbTexture, roughness: 0.86, metalness: 0.04 }));
    const kerbTopMat = markShared(new THREE.MeshStandardMaterial({ color: '#c4beb3', roughness: 0.88 }));
    const planterMat = markShared(new THREE.MeshStandardMaterial({ color: '#b4694c', roughness: 0.84 }));
    const lawnMat = markShared(new THREE.MeshStandardMaterial({ color: '#3c733f', roughness: 0.92 }));
    const stonePedestalMat = markShared(new THREE.MeshStandardMaterial({ color: '#bda98f', roughness: 0.95, metalness: 0.0 }));
    const stoneTrimMat = markShared(new THREE.MeshStandardMaterial({ color: '#995b40', roughness: 0.9, metalness: 0.0 }));
    const bronzeFrameMat = markShared(new THREE.MeshStandardMaterial({ color: '#a87f3e', metalness: 0.25, roughness: 0.62 }));
    const accentBandMat = markShared(new THREE.MeshStandardMaterial({ color: '#d6a02c', roughness: 0.65 }));
    const steelPoleMat = markShared(new THREE.MeshStandardMaterial({ color: '#737c88', metalness: 0.16, roughness: 0.76 }));
    const housingMat = markShared(new THREE.MeshStandardMaterial({ color: '#343b46', metalness: 0.14, roughness: 0.8 }));
    const shrubMat = markShared(new THREE.MeshStandardMaterial({ color: '#2b5e32', roughness: 0.9 }));
    const flowerMagentaMat = markShared(new THREE.MeshStandardMaterial({ color: '#d94878', roughness: 0.8 }));
    const flowerMarigoldMat = markShared(new THREE.MeshStandardMaterial({ color: '#f0a62b', roughness: 0.8 }));
    const yellowLineMat = markShared(new THREE.MeshBasicMaterial({ color: '#e0af38', side: THREE.DoubleSide }));
    const whiteDashMat = markShared(new THREE.MeshBasicMaterial({ color: '#dce2eb', side: THREE.DoubleSide }));

    const kerbGeo = markShared(new THREE.CylinderGeometry(6.2, 6.36, 0.52, 40, 1, true));
    const kerbCapGeo = markShared(new THREE.RingGeometry(5.32, 6.22, 40));
    const planterGeo = markShared(new THREE.CylinderGeometry(5.35, 5.5, 0.72, 32));
    const lawnGeo = markShared(new THREE.CircleGeometry(5.24, 32));
    const basePedGeo = markShared(new THREE.CylinderGeometry(2.35, 2.55, 0.78, 8));
    const bandPedGeo = markShared(new THREE.CylinderGeometry(2.44, 2.48, 0.14, 8));
    const monumentCoreGeo = markShared(new THREE.BoxGeometry(2.72, 3.65, 2.72));
    const monumentCorniceGeo = markShared(new THREE.BoxGeometry(3.08, 0.34, 3.08));
    const monumentCrownGeo = markShared(new THREE.CylinderGeometry(0.95, 1.48, 0.55, 8));
    const frameGeo = markShared(new THREE.BoxGeometry(2.14, 2.48, 0.08));
    const portraitGeo = markShared(new THREE.PlaneGeometry(1.94, 2.28));
    const plaqueGeo = markShared(new THREE.PlaneGeometry(2.46, 0.56));
    const mastPoleGeo = markShared(new THREE.CylinderGeometry(0.18, 0.32, 10.6, 10));
    const collarGeo = markShared(new THREE.CylinderGeometry(0.46, 0.54, 0.42, 10));
    const crownRingGeo = markShared(new THREE.TorusGeometry(1.68, 0.1, 8, 20));
    const strutGeo = markShared(new THREE.BoxGeometry(1.7, 0.1, 0.1));
    const hoodGeo = markShared(new THREE.BoxGeometry(0.95, 0.24, 0.56));
    const diffuserGeo = markShared(new THREE.BoxGeometry(0.86, 0.1, 0.46));
    const shrubGeo = markShared(new THREE.DodecahedronGeometry(0.86, 1));
    const flowerGeo = markShared(new THREE.DodecahedronGeometry(0.28, 0));
    const innerGuideGeo = markShared(new THREE.RingGeometry(7.15, 7.45, 40));
    const dashGeo = markShared(new THREE.PlaneGeometry(0.36, 2.35));
    dashGeo.rotateX(-Math.PI / 2);
    const poolGeo = markShared(new THREE.PlaneGeometry(46, 46));
    const t4PlinthGeo = markShared(new THREE.CylinderGeometry(6.2, 6.4, 1.0, 12));

    const getPortraitMat = (rb) => {
      if (this.roundaboutPortraitCache.has(rb.id)) return this.roundaboutPortraitCache.get(rb.id);
      this.roundaboutPortraitLoaded[rb.id] = false;
      const portraitMat = markShared(new THREE.MeshBasicMaterial({ color: this.lastPortraitTone }));
      if (rb.imagePath) {
        const tex = markShared(
          this.textureLoader.load(rb.imagePath, (loaded) => {
            loaded.colorSpace = THREE.SRGBColorSpace;
            loaded.anisotropy = 4;
            portraitMat.map = loaded;
            portraitMat.needsUpdate = true;
            this.roundaboutPortraitLoaded[rb.id] = {
              ok: true,
              width: loaded.image?.naturalWidth || loaded.image?.width || 0,
              height: loaded.image?.naturalHeight || loaded.image?.height || 0
            };
          })
        );
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        portraitMat.map = tex;
      }
      this.roundaboutPortraitCache.set(rb.id, portraitMat);
      this.roundaboutPortraitMats.push(portraitMat);
      return portraitMat;
    };

    const getPlaqueMat = (rb) => {
      if (this.roundaboutPlaqueCache.has(rb.id)) return this.roundaboutPlaqueCache.get(rb.id);
      const plaqueTex = markShared(createChowkPlaqueTexture(rb.chowkName, rb.era, rb.marathiName));
      const plaqueMat = markShared(new THREE.MeshBasicMaterial({ map: plaqueTex, color: this.lastPlaqueTone }));
      this.roundaboutPlaqueCache.set(rb.id, plaqueMat);
      this.roundaboutPlaqueMats.push(plaqueMat);
      return plaqueMat;
    };

    const buildRoundaboutTier = (rb, dataTier) => {
      const g = new THREE.Group();
      g.position.set(rb.x, rb.y, rb.z);
      g.userData.pools = [];
      g.userData.halos = [];

      // Tier 4 ultra-light impostor: single island cylinder + night crown halo sprite
      if (dataTier === 4) {
        const pl = new THREE.Mesh(t4PlinthGeo, planterMat);
        pl.position.y = 0.5;
        const halo = new THREE.Sprite(this.roundaboutHaloMat);
        halo.position.set(0, 15.85, 0);
        halo.scale.set(8.5, 8.5, 1);
        halo.visible = this.streetlightsVisibleNow;
        g.add(pl, halo);
        g.userData.halos.push(halo);
        this.activeRoundaboutHalos.add(halo);
        return g;
      }

      // Tier 3 reduced approximation: island kerb + lawn + central pedestal + high-mast pole + halo + asphalt pool
      const kerb = new THREE.Mesh(kerbGeo, kerbMat);
      kerb.position.y = 0.28;
      const planter = new THREE.Mesh(planterGeo, planterMat);
      planter.position.y = 0.48;
      const lawn = new THREE.Mesh(lawnGeo, lawnMat);
      lawn.rotation.x = -Math.PI / 2;
      lawn.position.y = 0.85;
      const monumentCore = new THREE.Mesh(monumentCoreGeo, stonePedestalMat);
      monumentCore.position.y = 3.36;
      const pole = new THREE.Mesh(mastPoleGeo, steelPoleMat);
      pole.position.y = 10.95;
      const halo = new THREE.Sprite(this.roundaboutHaloMat);
      halo.position.set(0, 15.85, 0);
      halo.scale.set(8.5, 8.5, 1);
      halo.visible = this.streetlightsVisibleNow;
      const pool = new THREE.Mesh(poolGeo, this.roundaboutPoolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.y = 0.22;
      pool.visible = this.streetlightsVisibleNow;
      g.add(kerb, planter, lawn, monumentCore, pole, halo, pool);
      g.userData.halos.push(halo);
      g.userData.pools.push(pool);
      this.activeRoundaboutHalos.add(halo);
      this.activeRoundaboutPools.add(pool);

      if (dataTier === 3) return g;

      // Tier 2 FULL detail: lane dashes, kerb cap, shrubs, flowers, lazy portrait & Marathi plaque on all 4 faces, 6 floodlight arms!
      const innerGuide = new THREE.Mesh(innerGuideGeo, yellowLineMat);
      innerGuide.rotation.x = -Math.PI / 2;
      innerGuide.position.y = 0.205;
      g.add(innerGuide);
      for (let d = 0; d < 24; d++) {
        const ang = (d / 24) * Math.PI * 2;
        const dash = new THREE.Mesh(dashGeo, whiteDashMat);
        dash.rotation.y = -ang;
        dash.position.set(Math.cos(ang) * 14.5, 0.205, Math.sin(ang) * 14.5);
        g.add(dash);
      }
      const kerbCap = new THREE.Mesh(kerbCapGeo, kerbTopMat);
      kerbCap.rotation.x = -Math.PI / 2;
      kerbCap.position.y = 0.54;
      g.add(kerbCap);

      for (let s = 0; s < 6; s++) {
        const ang = (s / 6) * Math.PI * 2 + 0.25;
        const sx = Math.cos(ang) * 3.85, sz = Math.sin(ang) * 3.85;
        const shrub = new THREE.Mesh(shrubGeo, shrubMat);
        shrub.position.set(sx, 1.28, sz);
        shrub.scale.set(1.1, 0.68, 1.1);
        shrub.rotation.y = ang;
        g.add(shrub);
        const flMat = s % 2 === 0 ? flowerMagentaMat : flowerMarigoldMat;
        for (const [fx, fy, fz] of [[0.35, 0.44, 0.22], [-0.32, 0.4, -0.25], [0.05, 0.52, -0.32]]) {
          const fl = new THREE.Mesh(flowerGeo, flMat);
          fl.position.set(sx + fx, 1.28 + fy, sz + fz);
          g.add(fl);
        }
      }

      const basePed = new THREE.Mesh(basePedGeo, stonePedestalMat);
      basePed.position.y = 1.15;
      const bandPed = new THREE.Mesh(bandPedGeo, accentBandMat);
      bandPed.position.y = 1.38;
      const monumentCornice = new THREE.Mesh(monumentCorniceGeo, stoneTrimMat);
      monumentCornice.position.y = 5.32;
      const monumentCrown = new THREE.Mesh(monumentCrownGeo, stonePedestalMat);
      monumentCrown.position.y = 5.75;
      g.add(basePed, bandPed, monumentCornice, monumentCrown);

      const portraitMat = getPortraitMat(rb);
      const plaqueMat = getPlaqueMat(rb);
      const faceConfigs = [
        { pos: [0, 0, 1.38], rotY: 0 },
        { pos: [0, 0, -1.38], rotY: Math.PI },
        { pos: [1.38, 0, 0], rotY: Math.PI / 2 },
        { pos: [-1.38, 0, 0], rotY: -Math.PI / 2 }
      ];
      for (const fc of faceConfigs) {
        const faceGroup = new THREE.Group();
        faceGroup.position.set(fc.pos[0], 0, fc.pos[2]);
        faceGroup.rotation.y = fc.rotY;
        const frame = new THREE.Mesh(frameGeo, bronzeFrameMat);
        frame.position.set(0, 3.74, 0.01);
        const portrait = new THREE.Mesh(portraitGeo, portraitMat);
        portrait.position.set(0, 3.74, 0.06);
        const plaque = new THREE.Mesh(plaqueGeo, plaqueMat);
        plaque.position.set(0, 2.02, 0.04);
        faceGroup.add(frame, portrait, plaque);
        g.add(faceGroup);
      }

      const baseCollar = new THREE.Mesh(collarGeo, steelPoleMat);
      baseCollar.position.y = 6.1;
      const crownRing = new THREE.Mesh(crownRingGeo, steelPoleMat);
      crownRing.rotation.x = Math.PI / 2;
      crownRing.position.y = 15.95;
      g.add(baseCollar, crownRing);

      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2;
        const armGroup = new THREE.Group();
        armGroup.position.y = 15.95;
        armGroup.rotation.y = ang;
        const strut = new THREE.Mesh(strutGeo, steelPoleMat);
        strut.position.set(0.85, 0, 0);
        const headGroup = new THREE.Group();
        headGroup.position.set(1.78, -0.05, 0);
        headGroup.rotation.z = -0.34;
        const hood = new THREE.Mesh(hoodGeo, housingMat);
        const diffuser = new THREE.Mesh(diffuserGeo, this.roundaboutLampMat);
        diffuser.position.y = -0.14;
        headGroup.add(hood, diffuser);
        armGroup.add(strut, headGroup);
        g.add(armGroup);
      }
      return g;
    };

    for (const rb of roundabouts) {
      // Register stepped climbable surfaces permanently (lightweight math colliders)
      map.addClimbableCylinder({ x: rb.x, z: rb.z, radius: 6.32, baseY: rb.y, topY: rb.y + 0.54, label: `${rb.chowkName} Kerb` });
      map.addClimbableCylinder({ x: rb.x, z: rb.z, radius: 5.42, baseY: rb.y, topY: rb.y + 0.85, label: `${rb.chowkName} Garden` });
      map.addClimbableCylinder({ x: rb.x, z: rb.z, radius: 2.48, baseY: rb.y + 0.5, topY: rb.y + 1.54, label: `${rb.chowkName} Pedestal` });
      map.addClimbableBox({ x: rb.x, z: rb.z, yaw: 0, halfW: 1.46, halfL: 1.46, baseY: rb.y + 1.2, topY: rb.y + 16.5, label: `${rb.chowkName} Monument`, solidSides: true, climbable: false });

      if (this.multiRes) {
        this.multiRes.register({
          id: `roundabout_${rb.id}`,
          kind: 'roundabout',
          x: rb.x,
          y: rb.y,
          z: rb.z,
          radius: 18,
          hasInteraction: false,
          t2Radius: 240,
          t3Radius: 560,
          t4Radius: 1050,
          parentGroup: this.root,
          onLoadData: (dataTier) => buildRoundaboutTier(rb, dataTier),
          onUnloadData: (_oldTier, obj) => {
            if (!obj) return;
            for (const p of obj.userData.pools || []) this.activeRoundaboutPools.delete(p);
            for (const h of obj.userData.halos || []) this.activeRoundaboutHalos.delete(h);
            disposeThreeObject(obj);
          }
        });
      } else {
        this.root.add(buildRoundaboutTier(rb, 2));
      }
    }

    // Pool of 4 real-time dynamic PointLights tracking the 4 closest roundabouts
    for (let i = 0; i < Math.min(4, roundabouts.length); i++) {
      const pl = new THREE.PointLight('#ffd284', 0, 120, 1.42);
      pl.position.set(roundabouts[i].x, roundabouts[i].y + 15.0, roundabouts[i].z);
      this.root.add(pl);
      this.roundaboutLights.push(pl);
    }
  }

  // 6. Native Pune & Sahyadri Trees are now generated from real tree photos in src/trees.js
  // (using src/items_list.yaml + saved simplified 3D specs in src/tree_geometries.json)

  // 7. Build ALL 6 Permanent Static Landmarks & Their Dedicated 3D Parking Lots simultaneously!
  _buildAllSixPermanentLandmarks(map, rand) {
    this._buildHomeLandmark(map.nodes.home);
    this._buildHilltopRestaurant(map.nodes.hilltop_restaurant);
    this._buildSahyadriWaterfall(map.nodes.waterfall);
    this._buildGreenCafe(map.nodes.cafe_nearby, false, rand);
    this._buildGreenCafe(map.nodes.cafe_opposite, true, rand);
    this._buildLocalHillOverlook(map.nodes.local_hill);

    this._buildDestinationParkingLots(map);

    // Place glowing arrival ring + soft tall sky-beacon pillar right over each landmark's PARKING LOT!
    for (const id of ['home', 'hilltop_restaurant', 'waterfall', 'cafe_nearby', 'cafe_opposite', 'local_hill', 'lonavala']) {
      const nd = map.nodes[id];
      const lot = map.parkingLotById?.[id];
      const rx = lot ? lot.x : nd.x;
      const ry = lot ? lot.y : nd.y;
      const rz = lot ? lot.z : nd.z;

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(6.8, 7.9, 40),
        new THREE.MeshBasicMaterial({
          color: nd.color || '#72e0c8',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.78
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(rx, ry + 0.16, rz);

      // Subtle translucent vertical sky marker pillar visible from across Pune!
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 2.2, 130, 14, 1, true),
        new THREE.MeshBasicMaterial({
          color: nd.color || '#72e0c8',
          transparent: true,
          opacity: 0.14,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      pillar.position.set(rx, ry + 65, rz);

      this.root.add(ring, pillar);
      this.targetRings[id] = { ring, pillar };
    }
  }

  _buildDestinationParkingLots(map) {
    const lots = map.parkingLots || [];
    if (!lots.length) return;

    const apronMat = new THREE.MeshStandardMaterial({
      color: '#2b303a',
      roughness: 0.95,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -3
    });
    const curbMat = new THREE.MeshStandardMaterial({ color: '#9c968b', roughness: 0.92, metalness: 0.0 });
    const stopperMat = new THREE.MeshStandardMaterial({ color: '#d9a42a', roughness: 0.88, metalness: 0.0 });
    const lineMat = new THREE.MeshBasicMaterial({
      color: '#e8edf5',
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4
    });
    const poleMat = new THREE.MeshStandardMaterial({ color: '#58606e', metalness: 0.14, roughness: 0.78 });
    const bayPTex = createBayPStencilTexture();
    const bayPMat = new THREE.MeshBasicMaterial({
      map: bayPTex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4
    });

    const parkedCarColors = ['#9aa4b0', '#4f6d5f', '#7d3a42', '#3b5375', '#c8beb0', '#484f5c'];
    const glassMat = new THREE.MeshStandardMaterial({ color: '#1b2432', roughness: 0.54, metalness: 0.1 });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#1c1f24', roughness: 0.94 });
    const headlightParkedMat = new THREE.MeshBasicMaterial({ color: '#c4c8cf' });
    const taillightParkedMat = new THREE.MeshBasicMaterial({ color: '#8f1f2a' });

    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10);
    wheelGeo.rotateZ(Math.PI / 2);

    const buildStaticParkedCar = (colorHex) => {
      const car = new THREE.Group();
      const paint = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.68, metalness: 0.08 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.56, 4.12), paint);
      body.position.set(0, 0.58, 0);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.52, 1.98), glassMat);
      cabin.position.set(0, 1.08, -0.15);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 1.64), paint);
      roof.position.set(0, 1.35, -0.18);
      for (const [wx, wz] of [[-0.9, 1.24], [0.9, 1.24], [-0.9, -1.24], [0.9, -1.24]]) {
        const w = new THREE.Mesh(wheelGeo, tireMat);
        w.position.set(wx, 0.32, wz);
        car.add(w);
      }
      const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.14, 0.08), headlightParkedMat);
      hlL.position.set(-0.56, 0.64, 2.06);
      const hlR = hlL.clone();
      hlR.position.x = 0.56;
      const tl = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.14, 0.08), taillightParkedMat);
      tl.position.set(0, 0.66, -2.06);
      car.add(body, cabin, roof, hlL, hlR, tl);
      return car;
    };

    let colorIdx = 0;

    for (const lot of lots) {
      const g = new THREE.Group();
      g.position.set(lot.x, lot.y, lot.z);
      g.rotation.y = lot.yaw;

      // 1. Paved parking lot slab + wide seamless entry apron connecting onto the landmark plaza
      const apron = new THREE.Mesh(new THREE.PlaneGeometry(lot.width, lot.depth), apronMat);
      apron.rotation.x = -Math.PI / 2;
      apron.position.y = 0.11;
      g.add(apron);

      const entryApron = new THREE.Mesh(new THREE.PlaneGeometry(lot.width * 0.82, 9.0), apronMat);
      entryApron.rotation.x = -Math.PI / 2;
      entryApron.position.set(0, 0.105, -lot.halfD - 4.2);
      g.add(entryApron);

      // 2. Low concrete perimeter curbs along back (+Z) and sides (±X), leaving front (-Z) open!
      const backCurb = new THREE.Mesh(new THREE.BoxGeometry(lot.width + 0.5, 0.28, 0.36), curbMat);
      backCurb.position.set(0, 0.16, lot.halfD + 0.18);
      const leftCurb = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, lot.depth), curbMat);
      leftCurb.position.set(-lot.halfW - 0.18, 0.16, 0);
      const rightCurb = leftCurb.clone();
      rightCurb.position.x = lot.halfW + 0.18;
      g.add(backCurb, leftCurb, rightCurb);

      // 3. Crisp painted white stall divider lines + wheel stops + P stencils + glowing open-bay borders!
      const baySpacing = 3.7;
      const bayDepth = 5.6;
      const bayBackZ = lot.halfD - 1.1; // +5.65
      const bayFrontZ = bayBackZ - bayDepth; // +0.05
      const startDividerX = -(lot.bayCount * baySpacing) * 0.5;

      for (let d = 0; d <= lot.bayCount; d++) {
        const lx = startDividerX + d * baySpacing;
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.16, bayDepth), lineMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(lx, 0.145, (bayFrontZ + bayBackZ) * 0.5);
        g.add(stripe);
      }

      // Entry threshold guide line
      const entryGuide = new THREE.Mesh(new THREE.PlaneGeometry(lot.width - 2.4, 0.2), lineMat);
      entryGuide.rotation.x = -Math.PI / 2;
      entryGuide.position.set(0, 0.14, -lot.halfD + 0.45);
      g.add(entryGuide);

      const openBayHighlightGroup = new THREE.Group();
      for (const bay of lot.bays) {
        // Raised yellow concrete wheel-stopper at the back of each bay
        const stop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.2, 0.26), stopperMat);
        stop.position.set(bay.localX, 0.15, bayBackZ - 0.55);
        g.add(stop);

        if (bay.occupied) {
          // Realistic parked neighbor car in outer occupied bay + exact OBB collider!
          const parkedCar = buildStaticParkedCar(parkedCarColors[colorIdx++ % parkedCarColors.length]);
          parkedCar.position.set(bay.localX, 0.11, bay.localZ);
          g.add(parkedCar);

          const fx = Math.sin(bay.yaw);
          const fz = Math.cos(bay.yaw);
          const halfW = 0.94;
          const halfL = 2.12;
          const cosR = Math.abs(Math.cos(bay.yaw));
          const sinR = Math.abs(Math.sin(bay.yaw));
          const extX = halfW * cosR + halfL * sinR;
          const extZ = halfW * sinR + halfL * cosR;
          map.buildingColliders.push({
            x: bay.x,
            z: bay.z,
            fx,
            fz,
            halfW,
            halfL,
            boundR: Math.hypot(halfW, halfL),
            minX: bay.x - extX,
            maxX: bay.x + extX,
            minZ: bay.z - extZ,
            maxZ: bay.z + extZ,
            isClimbableCar: true,
            topY: bay.y + 1.5
          });

          // Register parked visitor car hood/trunk & roof as climbable 3D surfaces for on-foot explorer!
          map.addClimbableBox({
            x: bay.x,
            z: bay.z,
            yaw: bay.yaw,
            halfW: 0.91,
            halfL: 2.06,
            baseY: bay.y,
            topY: bay.y + 0.97,
            label: 'Parked Car Hood'
          });
          map.addClimbableBox({
            x: bay.x - fx * 0.18,
            z: bay.z - fz * 0.18,
            yaw: bay.yaw,
            halfW: 0.78,
            halfL: 0.98,
            baseY: bay.y + 0.8,
            topY: bay.y + 1.5,
            label: 'Parked Car Roof'
          });
        } else {
          // Painted white "P" stencil on open bays + glowing open-bay guide frame!
          const pMark = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.75), bayPMat);
          pMark.rotation.x = -Math.PI / 2;
          pMark.position.set(bay.localX, 0.148, bay.localZ - 0.15);
          g.add(pMark);

          const glowFrame = new THREE.Mesh(
            new THREE.RingGeometry(1.25, 1.48, 4),
            this.parkingBayHighlightMat
          );
          glowFrame.rotation.x = -Math.PI / 2;
          glowFrame.rotation.z = Math.PI / 4;
          glowFrame.scale.set(1.15, 1.85, 1);
          glowFrame.position.set(bay.localX, 0.155, bay.localZ);
          openBayHighlightGroup.add(glowFrame);
        }
      }
      g.add(openBayHighlightGroup);
      this.parkingOpenBayMeshes[lot.id] = openBayHighlightGroup;

      // 4. Iconic Blue-and-White Indian "P" Parking Signboard with Marathi + English at entrance corner!
      const signX = -lot.halfW - 0.45;
      const signZ = -lot.halfD + 0.6;
      const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.25, 8), poleMat);
      signPost.position.set(signX, 1.12, signZ);
      const signTex = createParkingSignTexture(lot.label, lot.marathiName);
      const signMat = new THREE.MeshBasicMaterial({ map: signTex, color: '#e6e4de' });
      this.parkingSignMats.push(signMat);
      const signBoardF = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 2.18), signMat);
      signBoardF.position.set(signX, 3.3, signZ - 0.06);
      signBoardF.rotation.y = Math.PI; // Faces incoming drivers at entry (-Z)
      const signBoardB = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 2.18), signMat);
      signBoardB.position.set(signX, 3.3, signZ + 0.06);
      const signBack = new THREE.Mesh(new THREE.BoxGeometry(1.68, 2.24, 0.09), poleMat);
      signBack.position.set(signX, 3.3, signZ);
      g.add(signPost, signBack, signBoardF, signBoardB);

      // 5. Two Warm Parking-Lot Overhead Lamps flanking the back corners + smooth ground light pool!
      for (const sx of [-lot.halfW + 1.4, lot.halfW - 1.4]) {
        const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 6.8, 8), poleMat);
        lampPost.position.set(sx, 3.4, lot.halfD - 0.4);
        const lampArm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.6), poleMat);
        lampArm.position.set(sx, 6.75, lot.halfD - 1.15);
        const lampHead = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.2, 0.46), this.lampBulbMat);
        lampHead.position.set(sx, 6.65, lot.halfD - 1.75);
        g.add(lampPost, lampArm, lampHead);
      }

      const parkPool = new THREE.Mesh(new THREE.PlaneGeometry(24, 18), this.parkingPoolMat);
      parkPool.rotation.x = -Math.PI / 2;
      parkPool.position.set(0, 0.13, 0.5);
      g.add(parkPool);
      this.parkingPoolMeshes.push(parkPool);

      this.root.add(g);
    }
  }

  _buildHomeLandmark(nd) {
    // Sahyadri Heights (घर · सह्याद्री हाईट्स): Complete Pune Gated Residential Society
    // - Clear perimeter boundary wall + wrought-iron fence + security cabin + main gate
    // - Dedicated terracotta society walking/jogging track + lush landscaped garden, gazebo, fountain & benches
    // - Wing A (12-floor residential tower right of entrance) with ground-floor stilt pillars & Lift Lobby
    // - Fully walkable 6th-Floor 1-BHK Home (Flat 601: Living Room, Kitchen, Bedroom & East-Facing Balcony!)
    const g = new THREE.Group();
    g.position.set(nd.x, nd.y, nd.z);

    // Anti-glare authentic Pune architecture & interior materials
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#d8cbb8', roughness: 0.85, metalness: 0.02 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#6b4938', roughness: 0.78, metalness: 0.04 });
    const wallCreamMat = new THREE.MeshStandardMaterial({ color: '#e6dccb', roughness: 0.88, metalness: 0.02 });
    const wallPillarMat = new THREE.MeshStandardMaterial({ color: '#b8a58e', roughness: 0.86, metalness: 0.03 });
    const ironMat = new THREE.MeshStandardMaterial({ color: '#272c33', roughness: 0.72, metalness: 0.24 });
    const paverMat = new THREE.MeshStandardMaterial({ color: '#45484f', roughness: 0.94, metalness: 0.0 });
    const trackMat = new THREE.MeshStandardMaterial({ color: '#9c5944', roughness: 0.9, metalness: 0.0 });
    const kerbMat = new THREE.MeshStandardMaterial({ color: '#b5afa4', roughness: 0.9, metalness: 0.0 });
    const lawnMat = new THREE.MeshStandardMaterial({ color: '#396b38', roughness: 0.94, metalness: 0.0 });
    const pathStoneMat = new THREE.MeshStandardMaterial({ color: '#c4b8a4', roughness: 0.88, metalness: 0.0 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#6e472d', roughness: 0.8, metalness: 0.04 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#472c1d', roughness: 0.76, metalness: 0.06 });
    const roofTileMat = new THREE.MeshStandardMaterial({ color: '#8f4734', roughness: 0.84, metalness: 0.02 });
    const waterMat = new THREE.MeshStandardMaterial({
      color: '#2e8d9e',
      emissive: '#123e47',
      emissiveIntensity: 0.35,
      roughness: 0.52,
      metalness: 0.08
    });
    const foliageMat1 = new THREE.MeshStandardMaterial({ color: '#356936', roughness: 0.88 });
    const foliageMat2 = new THREE.MeshStandardMaterial({ color: '#4a8042', roughness: 0.88 });
    const flowerPinkMat = new THREE.MeshStandardMaterial({ color: '#cf4872', roughness: 0.82 });
    const flowerMarigoldMat = new THREE.MeshStandardMaterial({ color: '#e68c28', roughness: 0.82 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#b6b0a6', roughness: 0.88 });
    const lobbyMarbleMat = new THREE.MeshStandardMaterial({ color: '#d9d1c5', roughness: 0.68, metalness: 0.04 });
    const liftSteelMat = new THREE.MeshStandardMaterial({ color: '#8d96a1', roughness: 0.48, metalness: 0.34 });
    const graniteMat = new THREE.MeshStandardMaterial({ color: '#262930', roughness: 0.64, metalness: 0.12 });
    const balconyGlassMat = new THREE.MeshStandardMaterial({
      color: '#6b8da8',
      roughness: 0.45,
      metalness: 0.12,
      transparent: true,
      opacity: 0.48
    });

    const addSolidWallBox = (cx, cy, cz, w, h, d, mat, registerBoth = false, label = 'Society Wall') => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(cx, cy, cz);
      g.add(m);
      if (this.map) {
        const wx = nd.x + cx;
        const wz = nd.z + cz;
        this.map.addClimbableBox({
          x: wx,
          z: wz,
          halfW: w * 0.5,
          halfL: d * 0.5,
          baseY: nd.y + cy - h * 0.5,
          topY: nd.y + cy + h * 0.5,
          label,
          climbable: false
        });
        if (registerBoth) {
          this.map.buildingColliders.push({
            x: wx,
            z: wz,
            fx: 0,
            fz: 1,
            halfW: w * 0.5,
            halfL: d * 0.5,
            boundR: Math.hypot(w * 0.5, d * 0.5),
            minX: wx - w * 0.5,
            maxX: wx + w * 0.5,
            minZ: wz - d * 0.5,
            maxZ: wz + d * 0.5
          });
        }
      }
      return m;
    };

    // === 1. GRAND SOCIETY MAIN GATE & SECURITY CABIN (lz = 14 -> worldZ = 674) ===
    const pL = new THREE.Mesh(new THREE.BoxGeometry(2.2, 7.5, 2.2), stoneMat);
    pL.position.set(-12.5, 3.75, 14);
    const pR = pL.clone();
    pR.position.x = 12.5;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(27.5, 1.8, 2.4), trimMat);
    lintel.position.set(0, 8.1, 14);

    const signTex = createSignTexture(
      'HOME · SAHYADRI HEIGHTS',
      'GATED PUNE SOCIETY · WING A FLAT 601',
      '#2f4552',
      nd.marathiName || 'घर · सह्याद्री हाईट्स'
    );
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: new THREE.Color('#ffe8c4'),
      emissiveIntensity: 0.34,
      roughness: 0.72
    });
    const signF = new THREE.Mesh(new THREE.BoxGeometry(10.8, 2.8, 0.3), signMat);
    signF.position.set(0, 8.3, 12.7);
    signF.rotation.y = Math.PI;
    const signB = signF.clone();
    signB.position.z = 15.3;
    signB.rotation.y = 0;

    const l1 = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10), this.warmLightMat);
    l1.position.set(-12.5, 8.0, 12.6);
    const l2 = l1.clone();
    l2.position.x = 12.5;

    // Open decorative wrought-iron gate leaves parked neatly beside the gate pillars
    for (const sx of [-11.2, 11.2]) {
      const gateLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.3, 3.8), ironMat);
      gateLeaf.position.set(sx, 1.25, 16.0);
      g.add(gateLeaf);
    }

    // Security Guard Cabin (सुरक्षा कक्ष) right inside the west gate pillar
    const cabinBody = addSolidWallBox(-15.8, 1.45, 18.2, 3.4, 2.9, 2.8, wallCreamMat, true, 'Security Cabin');
    const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.28, 3.5), trimMat);
    cabinRoof.position.set(-15.8, 3.02, 18.2);
    const cabinWin = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.15), this.landmarkGlassMat);
    cabinWin.position.set(-14.08, 1.75, 18.2);
    cabinWin.rotation.y = Math.PI / 2;
    const cabinWinN = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.15), this.landmarkGlassMat);
    cabinWinN.position.set(-15.8, 1.75, 16.78);
    cabinWinN.rotation.y = Math.PI;
    const secSignTex = createSignTexture('SECURITY', 'सुरक्षा कक्ष', '#1f3644');
    const secSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 0.6),
      new THREE.MeshBasicMaterial({ map: secSignTex })
    );
    secSign.position.set(-15.8, 2.62, 16.76);
    secSign.rotation.y = Math.PI;
    // Open raised boom barrier pole beside guard cabin
    const boomBase = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.05, 0.45), new THREE.MeshStandardMaterial({ color: '#d49a2a', roughness: 0.72 }));
    boomBase.position.set(-12.2, 0.52, 18.4);
    const boomArm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 4.2, 0.1), new THREE.MeshStandardMaterial({ color: '#d93d32', roughness: 0.72 }));
    boomArm.position.set(-12.2, 2.8, 18.4);
    boomArm.rotation.z = -0.14;
    g.add(pL, pR, lintel, signF, signB, l1, l2, cabinRoof, cabinWin, cabinWinN, secSign, boomBase, boomArm);
    void cabinBody;

    if (this.map) {
      for (const sx of [-12.5, 12.5]) {
        this.map.addClimbableBox({
          x: nd.x + sx,
          z: nd.z + 14,
          halfW: 1.12,
          halfL: 1.12,
          baseY: nd.y,
          topY: nd.y + 7.6,
          label: 'Home Gate Pillar',
          climbable: false
        });
      }
    }

    // === 2. SOCIETY COMPOUND PAVEMENT & CLEAR PERIMETER BOUNDARY WALL (x: -62..+62, lz: 14..108) ===
    const courtyardFloor = new THREE.Mesh(new THREE.PlaneGeometry(124, 94), paverMat);
    courtyardFloor.rotation.x = -Math.PI / 2;
    courtyardFloor.position.set(0, 0.04, 61);
    g.add(courtyardFloor);

    // 4-sided masonry boundary wall + iron security grill fence + illuminated boundary pilasters
    const buildBoundarySegment = (x1, z1, x2, z2) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const cx = (x1 + x2) * 0.5;
      const cz = (z1 + z2) * 0.5;
      const isHoriz = Math.abs(dx) >= Math.abs(dz);
      const w = isHoriz ? len : 0.58;
      const d = isHoriz ? 0.58 : len;

      addSolidWallBox(cx, 1.05, cz, w, 2.1, d, wallCreamMat, true, 'Sahyadri Heights Boundary Wall');
      const coping = new THREE.Mesh(
        new THREE.BoxGeometry(isHoriz ? len + 0.1 : 0.72, 0.16, isHoriz ? 0.72 : len + 0.1),
        trimMat
      );
      coping.position.set(cx, 2.16, cz);
      const topRail = new THREE.Mesh(
        new THREE.BoxGeometry(isHoriz ? len : 0.12, 0.08, isHoriz ? 0.12 : len),
        ironMat
      );
      topRail.position.set(cx, 2.86, cz);
      const midRail = topRail.clone();
      midRail.position.y = 2.52;
      g.add(coping, topRail, midRail);

      const postCount = Math.max(2, Math.round(len / 10));
      for (let i = 0; i <= postCount; i++) {
        const t = i / postCount;
        const px = x1 + dx * t;
        const pz = z1 + dz * t;
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.84, 2.35, 0.84), wallPillarMat);
        pil.position.set(px, 1.18, pz);
        g.add(pil);
        if (i % 2 === 0) {
          const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), this.warmLightMat);
          globe.position.set(px, 2.58, pz);
          g.add(globe);
        }
      }
    };

    buildBoundarySegment(-62, 14, -13.4, 14);
    buildBoundarySegment(13.4, 14, 62, 14);
    buildBoundarySegment(-62, 14, -62, 108);
    buildBoundarySegment(62, 14, 62, 108);
    buildBoundarySegment(-62, 108, 62, 108);

    // === 3. CONTINUOUS SOCIETY WALKING / JOGGING TRACK LOOP (2.6m wide terracotta loop!) ===
    const addTrackStrip = (cx, cz, w, d) => {
      const kerb = new THREE.Mesh(new THREE.BoxGeometry(w + 0.36, 0.07, d + 0.36), kerbMat);
      kerb.position.set(cx, 0.045, cz);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, d), trackMat);
      strip.position.set(cx, 0.055, cz);
      g.add(kerb, strip);
    };
    addTrackStrip(-56.5, 61, 2.6, 86);  // West track
    addTrackStrip(56.5, 61, 2.6, 86);   // East track (visible straight down from our East-facing 6th-floor balcony!)
    addTrackStrip(0, 102.5, 115.6, 2.6); // South track
    addTrackStrip(-36, 19.5, 43.6, 2.6); // North-West track
    addTrackStrip(36, 19.5, 43.6, 2.6);  // North-East track (front of Wing A!)

    // Warm pedestrian garden bollard lamps along the walking track
    const bollardPts = [
      [-54.5, 25], [-54.5, 48], [-54.5, 72], [-54.5, 95],
      [54.5, 25], [54.5, 48], [54.5, 72], [54.5, 95],
      [-32, 100.5], [0, 100.5], [32, 100.5], [-34, 21.5], [34, 21.5]
    ];
    for (const [bx, bz] of bollardPts) {
      const bp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.95, 8), ironMat);
      bp.position.set(bx, 0.48, bz);
      const bl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), this.warmLightMat);
      bl.position.set(bx, 1.04, bz);
      g.add(bp, bl);
    }

    // === 4. LUSH SOCIETY GARDEN (सह्याद्री उद्यान): LAWN, GAZEBO, FOUNTAIN, BENCHES & TREES ===
    const lawn = new THREE.Mesh(new THREE.BoxGeometry(36.5, 0.14, 71), lawnMat);
    lawn.position.set(-34, 0.07, 60.5);
    const lawnKerb = new THREE.Mesh(new THREE.BoxGeometry(37.2, 0.12, 71.7), kerbMat);
    lawnKerb.position.set(-34, 0.05, 60.5);
    g.add(lawnKerb, lawn);

    // East green landscaping strip along Wing A's East view side (visible from our 6th-floor balcony!)
    const eastGardenStrip = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 68), lawnMat);
    eastGardenStrip.position.set(51.4, 0.07, 61);
    g.add(eastGardenStrip);

    // Garden cross stone walkways meeting at the Central Garden Gazebo (-34, 58)
    const gPathNS = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 71.4), pathStoneMat);
    gPathNS.position.set(-34, 0.08, 60.5);
    const gPathEW = new THREE.Mesh(new THREE.BoxGeometry(37.0, 0.16, 2.4), pathStoneMat);
    gPathEW.position.set(-34, 0.08, 58);
    const gazeboPlaza = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.5, 0.18, 24), pathStoneMat);
    gazeboPlaza.position.set(-34, 0.09, 58);
    g.add(gPathNS, gPathEW, gazeboPlaza);

    // Central Octagonal Garden Gazebo (उद्यान मंडप — climbable shaded resting pavilion!)
    const gzX = -34;
    const gzZ = 58;
    const gzDeck = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.7, 0.44, 8), stoneMat);
    gzDeck.position.set(gzX, 0.22, gzZ);
    g.add(gzDeck);
    if (this.map) {
      this.map.addClimbableCylinder({
        x: nd.x + gzX,
        z: nd.z + gzZ,
        radius: 4.5,
        baseY: nd.y,
        topY: nd.y + 0.44,
        label: 'Society Garden Gazebo'
      });
    }
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const gp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.1, 8), woodMat);
      gp.position.set(gzX + Math.cos(ang) * 3.7, 1.98, gzZ + Math.sin(ang) * 3.7);
      g.add(gp);
    }
    const gzRoof = new THREE.Mesh(new THREE.ConeGeometry(5.1, 2.1, 8), roofTileMat);
    gzRoof.position.set(gzX, 4.55, gzZ);
    const gzLamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), this.warmLightMat);
    gzLamp.position.set(gzX, 3.25, gzZ);
    g.add(gzRoof, gzLamp);

    // Circular Ornamental Stone Garden Fountain (-22, 42)
    const ftX = -22;
    const ftZ = 42;
    const ftRim = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.3, 0.68, 20), stoneMat);
    ftRim.position.set(ftX, 0.34, ftZ);
    const ftWater = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.65, 0.14, 20), waterMat);
    ftWater.position.set(ftX, 0.64, ftZ);
    const ftTier1 = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.55, 0.9, 14), stoneMat);
    ftTier1.position.set(ftX, 1.08, ftZ);
    const ftTier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.22, 0.72, 12), stoneMat);
    ftTier2.position.set(ftX, 1.82, ftZ);
    const ftSpout = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), this.warmLightMat);
    ftSpout.position.set(ftX, 2.26, ftZ);
    g.add(ftRim, ftWater, ftTier1, ftTier2, ftSpout);
    if (this.map) {
      this.map.addClimbableCylinder({
        x: nd.x + ftX,
        z: nd.z + ftZ,
        radius: 3.2,
        baseY: nd.y,
        topY: nd.y + 0.72,
        label: 'Garden Fountain Rim'
      });
    }

    // Wooden Park Benches along the garden paths & walking track (climbable!)
    const benchSpecs = [
      { x: -24, z: 54, rotY: 0 },
      { x: -44, z: 54, rotY: 0 },
      { x: -24, z: 62, rotY: Math.PI },
      { x: -44, z: 62, rotY: Math.PI },
      { x: -34, z: 33, rotY: Math.PI / 2 },
      { x: -34, z: 82, rotY: -Math.PI / 2 },
      { x: 52.8, z: 44, rotY: Math.PI / 2 },
      { x: 52.8, z: 72, rotY: Math.PI / 2 }
    ];
    for (const bs of benchSpecs) {
      const bg = new THREE.Group();
      bg.position.set(bs.x, 0.08, bs.z);
      bg.rotation.y = bs.rotY;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.62), woodMat);
      seat.position.y = 0.46;
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.45, 0.1), woodMat);
      back.position.set(0, 0.78, -0.26);
      const legL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.46, 0.56), ironMat);
      legL.position.set(-0.85, 0.23, 0);
      const legR = legL.clone();
      legR.position.x = 0.85;
      bg.add(seat, back, legL, legR);
      g.add(bg);
      if (this.map) {
        this.map.addClimbableBox({
          x: nd.x + bs.x,
          z: nd.z + bs.z,
          yaw: bs.rotY,
          halfW: 1.05,
          halfL: 0.34,
          baseY: nd.y,
          topY: nd.y + 0.58,
          label: 'Garden Bench'
        });
      }
      // Register every Society Garden Bench as a Tier-1 interactable (sittable with Q!)
      const bFwdX = Math.sin(bs.rotY);
      const bFwdZ = Math.cos(bs.rotY);
      this.allInteractables.push({
        id: `garden_bench_${bs.x}_${bs.z}`,
        kind: 'sit_chair',
        mode: 'sit',
        label: 'Garden Bench',
        verb: 'sit on Garden Bench',
        buttonLabel: 'Sit on Bench (Q)',
        x: nd.x + bs.x,
        y: nd.y,
        z: nd.z + bs.z,
        radius: 2.3,
        seatX: nd.x + bs.x,
        seatY: nd.y + 0.58,
        seatZ: nd.z + bs.z,
        seatYaw: bs.rotY,
        standX: nd.x + bs.x + bFwdX * 1.1,
        standY: nd.y + 0.08,
        standZ: nd.z + bs.z + bFwdZ * 1.1
      });
    }

    // Lush Curated Society Garden Trees & Colorful Marigold/Bougainvillea Flowerbeds
    const addGardenTree = (tx, tz, scale = 1.0, hasFlowers = false) => {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * scale, 0.34 * scale, 3.2 * scale, 7), woodMat);
      trunk.position.set(tx, 1.6 * scale, tz);
      const c1 = new THREE.Mesh(new THREE.IcosahedronGeometry(2.1 * scale, 1), foliageMat1);
      c1.position.set(tx, 4.1 * scale, tz);
      const c2 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.55 * scale, 1), foliageMat2);
      c2.position.set(tx + 0.8 * scale, 4.7 * scale, tz - 0.5 * scale);
      g.add(trunk, c1, c2);
      if (hasFlowers) {
        const fl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9 * scale, 0), flowerPinkMat);
        fl.position.set(tx - 0.8 * scale, 4.5 * scale, tz + 0.7 * scale);
        g.add(fl);
      }
    };
    const gardenTreeCoords = [
      [-48, 30, 1.15, true], [-22, 30, 1.0, false], [-48, 46, 1.2, false],
      [-48, 72, 1.1, true], [-22, 74, 1.05, false], [-48, 88, 1.25, true],
      [-22, 90, 1.0, true], [51.2, 29, 0.95, true], [51.2, 43, 0.88, false],
      [51.2, 57, 0.95, true], [51.2, 73, 1.05, false], [51.2, 88, 1.0, true],
      [28, 92, 1.05, true], [40, 92, 0.95, false]
    ];
    for (const [tx, tz, sc, fl] of gardenTreeCoords) addGardenTree(tx, tz, sc, fl);

    const flowerBeds = [
      [-26, 48, 3.6, 1.4, flowerMarigoldMat], [-42, 48, 3.6, 1.4, flowerPinkMat],
      [-26, 68, 3.6, 1.4, flowerPinkMat], [-42, 68, 3.6, 1.4, flowerMarigoldMat],
      [-18, 28, 4.2, 1.5, flowerMarigoldMat], [18, 28, 4.2, 1.5, flowerPinkMat],
      [51.4, 36, 1.8, 5.2, flowerMarigoldMat], [51.4, 50, 1.8, 5.2, flowerPinkMat]
    ];
    for (const [fx, fz, fw, fd, fmat] of flowerBeds) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(fw + 0.26, 0.34, fd + 0.26), stoneMat);
      curb.position.set(fx, 0.22, fz);
      const bush = new THREE.Mesh(new THREE.BoxGeometry(fw - 0.1, 0.42, fd - 0.1), foliageMat2);
      bush.position.set(fx, 0.44, fz);
      const bloom = new THREE.Mesh(new THREE.BoxGeometry(fw - 0.28, 0.18, fd - 0.28), fmat);
      bloom.position.set(fx, 0.68, fz);
      g.add(curb, bush, bloom);
    }

    // Scale BoxGeometry UVs to exact 3.5m physical floor height matching buildings.js (TEX_FLOORS=8, TEX_BAYS=4)!
    const makeExactFloorBox = (bw, bh, bd, floorCount) => {
      const geo = new THREE.BoxGeometry(bw, bh, bd);
      const uv = geo.attributes.uv;
      const vScale = floorCount / 8;
      const uScaleW = Math.max(1, Math.round(bw / 4.6)) / 4;
      const uScaleD = Math.max(1, Math.round(bd / 4.6)) / 4;
      for (let i = 0; i < uv.count; i++) {
        const faceIdx = Math.floor(i / 4);
        const uMul = faceIdx === 0 || faceIdx === 1 ? uScaleD : uScaleW;
        uv.setXY(i, uv.getX(i) * uMul, uv.getY(i) * vScale);
      }
      uv.needsUpdate = true;
      return geo;
    };

    // Companion Society Residential Tower: Wing B (South courtyard behind parking, 10 floors!)
    const wingBX = 6;
    const wingBZ = 83;
    const wingBW = 24;
    const wingBD = 16;
    const wingBH = 4.6 + 10 * 3.5;
    const resTowerMat = this.buildingSystem?.materials?.[0] || wallCreamMat;
    const wingBBody = new THREE.Mesh(makeExactFloorBox(wingBW, 10 * 3.5, wingBD, 10), resTowerMat);
    wingBBody.position.set(wingBX, 4.6 + 5 * 3.5, wingBZ);
    const wingBPodium = new THREE.Mesh(new THREE.BoxGeometry(wingBW + 0.5, 0.46, wingBD + 0.5), concreteMat);
    wingBPodium.position.set(wingBX, 4.4, wingBZ);
    const wingBCore = new THREE.Mesh(new THREE.BoxGeometry(wingBW * 0.44, 4.6, wingBD * 0.44), wallPillarMat);
    wingBCore.position.set(wingBX, 2.3, wingBZ);
    const wingBRoof = new THREE.Mesh(new THREE.BoxGeometry(wingBW + 0.4, 0.7, wingBD + 0.4), concreteMat);
    wingBRoof.position.set(wingBX, wingBH + 0.35, wingBZ);
    g.add(wingBBody, wingBPodium, wingBCore, wingBRoof);
    for (const px of [-11, -4, 4, 11]) {
      for (const pz of [-7, 7]) {
        const bp = new THREE.Mesh(new THREE.BoxGeometry(0.76, 4.6, 0.76), concreteMat);
        bp.position.set(wingBX + px, 2.3, wingBZ + pz);
        g.add(bp);
      }
    }
    const wingBSignTex = createSignTexture('WING B', 'सह्याद्री हाईट्स · विंग B', '#3d4f5c');
    const wingBSign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 1.2),
      new THREE.MeshBasicMaterial({ map: wingBSignTex })
    );
    wingBSign.position.set(wingBX, 5.2, wingBZ - wingBD * 0.5 - 0.35);
    wingBSign.rotation.y = Math.PI;
    g.add(wingBSign);
    if (this.map) {
      const wbx = nd.x + wingBX;
      const wbz = nd.z + wingBZ;
      this.map.buildingColliders.push({
        x: wbx,
        z: wbz,
        fx: 0,
        fz: 1,
        halfW: wingBW * 0.5 + 0.4,
        halfL: wingBD * 0.5 + 0.4,
        boundR: Math.hypot(wingBW * 0.5 + 0.4, wingBD * 0.5 + 0.4),
        minX: wbx - wingBW * 0.5 - 0.4,
        maxX: wbx + wingBW * 0.5 + 0.4,
        minZ: wbz - wingBD * 0.5 - 0.4,
        maxZ: wbz + wingBD * 0.5 + 0.4
      });
    }

    // === 5. OUR BUILDING: WING A · SAHYADRI HEIGHTS (Right of entrance: x = +34, lz = 44 -> world (34, 0, 704)) ===
    // 12 residential floors (3.5m each) above 4.6m open stilt parking -> Floor 6 is at y = 22.10m!
    const waX = 34;
    const waZ = 44; // local Z -> worldZ = 704
    const waW = 24; // x = 22..46
    const waD = 20; // lz = 34..54 (worldZ = 694..714)
    const stiltH = 4.6;
    const floorH = 3.5;
    const floor6Y = stiltH + 5 * floorH; // 22.10m exact 6th floor!
    const floor7Y = floor6Y + floorH;    // 25.60m exact 7th floor slab!
    const topY = stiltH + 12 * floorH;   // 46.60m roof!

    // Car-only collider for Wing A so cars never drive inside the building, while walkers freely enter stilt & lift!
    if (this.map) {
      const wx = nd.x + waX;
      const wz = nd.z + waZ;
      this.map.buildingColliders.push({
        x: wx,
        z: wz,
        fx: 0,
        fz: 1,
        halfW: waW * 0.5 + 0.3,
        halfL: waD * 0.5 + 0.3,
        boundR: Math.hypot(waW * 0.5 + 0.3, waD * 0.5 + 0.3),
        minX: wx - waW * 0.5 - 0.3,
        maxX: wx + waW * 0.5 + 0.3,
        minZ: wz - waD * 0.5 - 0.3,
        maxZ: wz + waD * 0.5 + 0.3,
        skipWalker: true
      });
    }

    // 5A. Wing A Ground-Floor Open Stilt Parking + Welcoming West-Facing Lift Lobby!
    const stiltSlab = new THREE.Mesh(new THREE.BoxGeometry(waW + 0.6, 0.48, waD + 0.6), concreteMat);
    stiltSlab.position.set(waX, stiltH - 0.24, waZ);
    g.add(stiltSlab);

    // Perimeter RCC concrete pillars (leaving wide open front lobby entrance on West x=22, lz=40..48!)
    const waPillarCoords = [
      [22.6, 34.6], [28.4, 34.6], [34.0, 34.6], [39.6, 34.6], [45.4, 34.6],
      [22.6, 53.4], [28.4, 53.4], [34.0, 53.4], [39.6, 53.4], [45.4, 53.4],
      [45.4, 40.8], [45.4, 47.2],
      [22.6, 39.2], [22.6, 48.8]
    ];
    for (const [px, pz] of waPillarCoords) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.76, stiltH, 0.76), concreteMat);
      pil.position.set(px, stiltH * 0.5, pz);
      g.add(pil);
      if (this.map) {
        this.map.addClimbableBox({
          x: nd.x + px,
          z: nd.z + pz,
          halfW: 0.42,
          halfL: 0.42,
          baseY: nd.y,
          topY: nd.y + stiltH,
          label: 'Wing A Stilt Pillar',
          climbable: false
        });
      }
    }

    // Ground-Floor Lift Lobby Marble Walkway + Lift Core (x = 22..29, lz = 40.2..47.8)
    const gLobbyFloor = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.12, 8.0), lobbyMarbleMat);
    gLobbyFloor.position.set(25.2, 0.06, 44.0);
    g.add(gLobbyFloor);
    // Solid lift shaft core behind the Ground-Floor Lift Doors (x = 26.8..32.6, lz = 40.8..47.2)
    addSolidWallBox(29.7, stiltH * 0.5, 44.0, 5.8, stiltH, 6.4, wallPillarMat, false, 'Wing A Lift Core');

    // Ground-Floor Lift Portal & Animated Sliding Brushed-Steel Doors (clean non-overlapping Z-layers facing West!)
    const gLiftFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.74, 2.34), graniteMat);
    gLiftFrame.position.set(26.76, 1.38, 44.0);
    const gLiftInterior = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 2.46),
      new THREE.MeshBasicMaterial({ color: '#ffecd0' })
    );
    gLiftInterior.position.set(26.64, 1.24, 44.0);
    gLiftInterior.rotation.y = -Math.PI / 2;
    const gLiftDoorL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.44, 0.92), liftSteelMat);
    gLiftDoorL.position.set(26.56, 1.24, 43.52);
    const gLiftDoorR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.44, 0.92), liftSteelMat);
    gLiftDoorR.position.set(26.56, 1.24, 44.48);
    const gLiftIndTex = createSignTexture('LIFT · G', 'PRESS ENTER → 6TH FLOOR', '#192936', 'लिफ्ट · फ्लोर 6');
    const gLiftInd = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 0.62),
      new THREE.MeshBasicMaterial({ map: gLiftIndTex })
    );
    gLiftInd.position.set(26.54, 3.12, 44.0);
    gLiftInd.rotation.y = -Math.PI / 2;
    const wingAFacadeSignTex = createSignTexture(
      'WING A · OUR HOUSE',
      'FLAT 601 (6TH FLOOR · EAST BALCONY) · LIFT',
      '#284552',
      'सह्याद्री हाईट्स · विंग A · घर'
    );
    const wingASignBack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.95, 7.8), graniteMat);
    wingASignBack.position.set(21.92, 5.55, 44.0);
    const wingAFacadeSign = new THREE.Mesh(
      new THREE.PlaneGeometry(7.6, 1.85),
      new THREE.MeshStandardMaterial({
        map: wingAFacadeSignTex,
        emissiveMap: wingAFacadeSignTex,
        emissive: '#ffe6bd',
        emissiveIntensity: 0.34,
        roughness: 0.72
      })
    );
    wingAFacadeSign.position.set(21.79, 5.55, 44.0);
    wingAFacadeSign.rotation.y = -Math.PI / 2;
    g.add(gLiftFrame, gLiftInterior, gLiftDoorL, gLiftDoorR, gLiftInd, wingASignBack, wingAFacadeSign);
    this.sahyadriLiftDoors.ground = {
      left: gLiftDoorL,
      right: gLiftDoorR,
      baseL: 43.52,
      baseR: 44.48,
      axis: 'z',
      timer: 0
    };

    const gLobbyLight = new THREE.PointLight('#ffdfad', 1.8, 16, 1.4);
    gLobbyLight.position.set(24.5, 3.8, 44.0);
    g.add(gLobbyLight);
    this.flat601GroundLobbyLight = { light: gLobbyLight, dayIntensity: 1.0, nightIntensity: 2.6, isOn: true };
    this.sahyadriFlatLights.push(this.flat601GroundLobbyLight);

    // 5B. Wing A Exterior Tower Blocks Below Floor 6 (Floors 1–5) & Above Floor 6 (Floors 7–12)
    // Trim 0.26m from the Floor 6 floor/ceiling boundary so the exterior facade box NEVER Z-fights with Flat 601 tiles!
    const lowBlockH = 5 * floorH - 0.26; // y = 4.6..21.84 (cleanly below 22.10 flat floor!)
    const highBlockH = 6 * floorH - 0.26; // y = 25.86..46.60 (cleanly above 25.60 flat ceiling!)
    const lowBlock = new THREE.Mesh(makeExactFloorBox(waW, lowBlockH, waD, 5), resTowerMat);
    lowBlock.position.set(waX, stiltH + lowBlockH * 0.5, waZ);
    const highBlock = new THREE.Mesh(makeExactFloorBox(waW, highBlockH, waD, 6), resTowerMat);
    highBlock.position.set(waX, floor7Y + 0.26 + highBlockH * 0.5, waZ);
    const waRoofSlab = new THREE.Mesh(new THREE.BoxGeometry(waW + 0.5, 0.72, waD + 0.5), concreteMat);
    waRoofSlab.position.set(waX, topY + 0.36, waZ);
    const waWaterTank = new THREE.Mesh(new THREE.BoxGeometry(8.5, 3.8, 7.2), wallPillarMat);
    waWaterTank.position.set(waX, topY + 2.4, waZ);
    g.add(lowBlock, highBlock, waRoofSlab, waWaterTank);

    // Protruding 3D Balconies on Wing A Floors 1-5 & 7-12 (including the East facade matching our 6th-floor balcony!)
    for (let fl = 0; fl < 12; fl++) {
      if (fl === 5) continue; // 6th floor (index 5) has our real walkable East Balcony built below!
      const fy = stiltH + fl * floorH;
      // East facade balconies (+X)
      const eBalSlab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.24, 8.2), stoneMat);
      eBalSlab.position.set(waX + waW * 0.5 + 1.1, fy + 0.12, waZ);
      const eBalRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 8.2), balconyGlassMat);
      eBalRail.position.set(waX + waW * 0.5 + 2.12, fy + 0.74, waZ);
      // West facade balconies (-X)
      const wBalSlab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.24, 6.2), stoneMat);
      wBalSlab.position.set(waX - waW * 0.5 - 0.75, fy + 0.12, fl % 2 === 0 ? waZ - 4.5 : waZ + 4.5);
      const wBalRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 6.2), balconyGlassMat);
      wBalRail.position.set(waX - waW * 0.5 - 1.44, fy + 0.74, wBalSlab.position.z);
      // North & South accent balconies
      const nBalSlab = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.24, 1.5), stoneMat);
      nBalSlab.position.set(waX + (fl % 2 === 0 ? -4.5 : 4.5), fy + 0.12, waZ - waD * 0.5 - 0.75);
      const sBalSlab = nBalSlab.clone();
      sBalSlab.position.z = waZ + waD * 0.5 + 0.75;
      g.add(eBalSlab, eBalRail, wBalSlab, wBalRail, nBalSlab, sBalSlab);
    }

    // === 6. OUR 6TH-FLOOR 1-BHK HOUSE (FLAT 601 · EXACT 30×30 FT = 9.14×9.14m SQUARE · EAST-FACING BALCONY!) ===
    // Exact room dimensions keeping identical ratios (1 ft = 0.3048 m):
    // - Living Room: 30×15  ft (9.14 × 4.57 m)  -> x = 36.66..45.80, lz = 39.43..44.00 (opens onto East Balcony!)
    // - Bedroom:     15×15  ft (4.57 × 4.57 m)  -> x = 41.23..45.80, lz = 44.00..48.57 (East skyline window!)
    // - Kitchen:     15×7.5 ft (4.57 × 2.285 m) -> x = 36.66..41.23, lz = 44.00..46.285
    // - Bathroom:    15×7.5 ft (4.57 × 2.285 m) -> x = 36.66..41.23, lz = 46.285..48.57
    // - 6th-Floor Lift Lobby outside West entrance door: x = 32.60..36.66, lz = 39.43..48.57
    const fY = floor6Y; // 22.10 m exact walkable 6th floor!
    const roomH = 3.12; // ~10.2 ft realistic Pune apartment ceiling (y = 22.10..25.22 m)

    const fxMin = 36.66;
    const fxMid = 41.23; // +15 ft
    const fxMax = 45.80; // +30 ft (East facade!)
    const fzMin = 39.43;
    const fzMid = 44.00;  // +15 ft
    const fzKB = 46.285;  // +22.5 ft (Kitchen / Bathroom divider!)
    const fzMax = 48.57;  // +30 ft
    const lobXMin = 32.60;
    const balXMax = 47.85; // East-facing 6th-floor balcony (~6.7 ft deep × 15 ft wide!)

    // Neighbor-flat facade infill around Flat 601 on Floor 6 so Wing A looks solid & seamless from outside!
    const f6BandH = floorH - 0.16;
    const f6BandY = fY + floorH * 0.5;
    const f6WestFill = new THREE.Mesh(makeExactFloorBox(lobXMin - 22.0, f6BandH, waD, 1), resTowerMat);
    f6WestFill.position.set((22.0 + lobXMin) * 0.5, f6BandY, waZ);
    const f6NorthFill = new THREE.Mesh(makeExactFloorBox(46.0 - lobXMin, f6BandH, fzMin - 34.0, 1), resTowerMat);
    f6NorthFill.position.set((lobXMin + 46.0) * 0.5, f6BandY, (34.0 + fzMin) * 0.5);
    const f6SouthFill = new THREE.Mesh(makeExactFloorBox(46.0 - lobXMin, f6BandH, 54.0 - fzMax, 1), resTowerMat);
    f6SouthFill.position.set((lobXMin + 46.0) * 0.5, f6BandY, (fzMax + 54.0) * 0.5);
    g.add(f6WestFill, f6NorthFill, f6SouthFill);

    // 6A. Walkable 6th-Floor Slab Support + Exterior 6th-Floor East Balcony Shell (permanent exterior!)
    if (this.map) {
      this.map.addClimbableBox({
        x: nd.x + (lobXMin + balXMax) * 0.5,
        z: nd.z + (fzMin + fzMax) * 0.5,
        halfW: (balXMax - lobXMin) * 0.5 + 0.25,
        halfL: (fzMax - fzMin) * 0.5 + 0.15,
        baseY: nd.y + fY - 0.8,
        topY: nd.y + fY,
        label: 'Flat 601 (6th Floor · 30×30 ft)',
        solidSides: false,
        climbable: true
      });
    }
    const extBalSlab = new THREE.Mesh(new THREE.BoxGeometry(balXMax - fxMax + 0.12, 0.22, fzMid - fzMin), stoneMat);
    extBalSlab.position.set((fxMax + balXMax) * 0.5, fY - 0.11, (fzMin + fzMid) * 0.5);
    const extBalCeil = new THREE.Mesh(new THREE.BoxGeometry(balXMax - fxMax + 0.12, 0.2, fzMid - fzMin), stoneMat);
    extBalCeil.position.set((fxMax + balXMax) * 0.5, fY + roomH + 0.1, (fzMin + fzMid) * 0.5);
    const extBalRailE = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.1, fzMid - fzMin), balconyGlassMat);
    extBalRailE.position.set(balXMax, fY + 0.55, (fzMin + fzMid) * 0.5);
    g.add(extBalSlab, extBalCeil, extBalRailE);

    // Mark Wing A shared materials reused by on-demand Flat 601 interior so unmount NEVER disposes Wing A exterior mats!
    markShared(stoneMat);
    markShared(ironMat);
    markShared(woodMat);
    markShared(darkWoodMat);
    markShared(roofTileMat);
    markShared(foliageMat1);
    markShared(foliageMat2);
    markShared(flowerPinkMat);
    markShared(flowerMarigoldMat);
    markShared(lobbyMarbleMat);
    markShared(liftSteelMat);
    markShared(graniteMat);
    markShared(balconyGlassMat);

    const mountFlat601Interior = () => {
      const fg = new THREE.Group();
      fg.position.set(nd.x, nd.y, nd.z);
      this.flat601Colliders = [];
      this.flat601Interactables = [];
      this.sahyadriCeilingFans = [];
      this.sahyadriLightById = {};
      this.sahyadriFlatLights = this.flat601GroundLobbyLight ? [this.flat601GroundLobbyLight] : [];

      const intWallMat = new THREE.MeshStandardMaterial({ color: '#f7f8fa', roughness: 0.88, metalness: 0.0 });
      const accentWallMat = new THREE.MeshStandardMaterial({ color: '#f2f4f7', roughness: 0.88, metalness: 0.0 });
      const lobbyWallMat = new THREE.MeshStandardMaterial({ color: '#e8d5a8', roughness: 0.9, metalness: 0.0 });
      const bathTileMat = new THREE.MeshStandardMaterial({ color: '#c8d8dc', roughness: 0.72, metalness: 0.04 });
      const ceramicMat = new THREE.MeshStandardMaterial({ color: '#eceef0', roughness: 0.45, metalness: 0.08 });
      const ceilingMat = new THREE.MeshStandardMaterial({ color: '#fbfcfd', roughness: 0.9, metalness: 0.0 });
      const lobbyCeilingMat = new THREE.MeshStandardMaterial({ color: '#f0e2be', roughness: 0.9, metalness: 0.0 });
      const livingTileMat = new THREE.MeshStandardMaterial({ color: '#e5ddd0', roughness: 0.76, metalness: 0.03 });
      const kitchenTileMat = new THREE.MeshStandardMaterial({ color: '#c4bfb6', roughness: 0.82, metalness: 0.02 });
      const bedWoodFloorMat = new THREE.MeshStandardMaterial({ color: '#9c7350', roughness: 0.8, metalness: 0.04 });
      const balconyTileMat = new THREE.MeshStandardMaterial({ color: '#ad7a5e', roughness: 0.88, metalness: 0.02 });
      const sofaMat = new THREE.MeshStandardMaterial({ color: '#3f6368', roughness: 0.88, metalness: 0.02 });
      const cushionMat1 = new THREE.MeshStandardMaterial({ color: '#d9953b', roughness: 0.86 });
      const cushionMat2 = new THREE.MeshStandardMaterial({ color: '#bf5941', roughness: 0.86 });
      const rugMat = new THREE.MeshStandardMaterial({ color: '#b59d82', roughness: 0.94 });
      const bedSheetMat = new THREE.MeshStandardMaterial({ color: '#ede7dc', roughness: 0.9 });
      const duvetMat = new THREE.MeshStandardMaterial({ color: '#b5563c', roughness: 0.88 });
      const cabinetMat = new THREE.MeshStandardMaterial({ color: '#dfd6c5', roughness: 0.74, metalness: 0.04 });
      const fridgeMat = new THREE.MeshStandardMaterial({ color: '#a8b0b8', roughness: 0.45, metalness: 0.35 });
      const mirrorMat = new THREE.MeshStandardMaterial({ color: '#9ab4c4', roughness: 0.25, metalness: 0.45 });
      const screenMat = new THREE.MeshStandardMaterial({
        color: '#1b2633',
        emissive: '#3e6282',
        emissiveIntensity: 0.32,
        roughness: 0.42
      });

      const lobbyFloor6 = new THREE.Mesh(new THREE.BoxGeometry(fxMin - lobXMin, 0.22, fzMax - fzMin), lobbyMarbleMat);
      lobbyFloor6.position.set((lobXMin + fxMin) * 0.5, fY - 0.11, fzMid);
      const livingFloor = new THREE.Mesh(new THREE.BoxGeometry(fxMax - fxMin, 0.22, fzMid - fzMin), livingTileMat);
      livingFloor.position.set((fxMin + fxMax) * 0.5, fY - 0.11, (fzMin + fzMid) * 0.5);
      const bedroomFloor = new THREE.Mesh(new THREE.BoxGeometry(fxMax - fxMid, 0.22, fzMax - fzMid), bedWoodFloorMat);
      bedroomFloor.position.set((fxMid + fxMax) * 0.5, fY - 0.11, (fzMid + fzMax) * 0.5);
      const kitchenFloor = new THREE.Mesh(new THREE.BoxGeometry(fxMid - fxMin, 0.22, fzKB - fzMid), kitchenTileMat);
      kitchenFloor.position.set((fxMin + fxMid) * 0.5, fY - 0.11, (fzMid + fzKB) * 0.5);
      const bathFloor = new THREE.Mesh(new THREE.BoxGeometry(fxMid - fxMin, 0.22, fzMax - fzKB), bathTileMat);
      bathFloor.position.set((fxMin + fxMid) * 0.5, fY - 0.11, (fzKB + fzMax) * 0.5);
      const eastBalconyFloor = new THREE.Mesh(new THREE.BoxGeometry(balXMax - fxMax + 0.12, 0.22, fzMid - fzMin), balconyTileMat);
      eastBalconyFloor.position.set((fxMax + balXMax) * 0.5, fY - 0.10, (fzMin + fzMid) * 0.5);

      const flatCeiling = new THREE.Mesh(new THREE.BoxGeometry(fxMax - fxMin + 0.16, 0.28, fzMax - fzMin + 0.2), ceilingMat);
      flatCeiling.position.set((fxMin + fxMax) * 0.5, fY + roomH + 0.14, fzMid);
      const lobbyCeiling6 = new THREE.Mesh(new THREE.BoxGeometry(fxMin - lobXMin + 0.12, 0.28, fzMax - fzMin + 0.2), lobbyCeilingMat);
      lobbyCeiling6.position.set((lobXMin + fxMin) * 0.5, fY + roomH + 0.14, fzMid);
      fg.add(lobbyFloor6, livingFloor, bedroomFloor, kitchenFloor, bathFloor, eastBalconyFloor, flatCeiling, lobbyCeiling6);

      const addFlatWall = (cx, cz, w, d, mat = intWallMat, h = roomH, yBase = fY, label = 'Flat 601 Wall') => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(cx, yBase + h * 0.5, cz);
        fg.add(m);
        if (this.map) {
          const col = this.map.addClimbableBox({
            x: nd.x + cx,
            z: nd.z + cz,
            halfW: w * 0.5,
            halfL: d * 0.5,
            baseY: nd.y + yBase - 0.1,
            topY: nd.y + yBase + h + 0.2,
            label,
            climbable: false
          });
          if (col) this.flat601Colliders.push(col);
        }
        return m;
      };

      // Perimeter Walls: Warm Yellow in Outside Lift Lobby & Crisp White inside Flat 601!
      addFlatWall((lobXMin + fxMin) * 0.5, fzMin, fxMin - lobXMin, 0.18, lobbyWallMat);
      addFlatWall((lobXMin + fxMin) * 0.5, fzMax, fxMin - lobXMin, 0.18, lobbyWallMat);
      addFlatWall(lobXMin, fzMid, 0.18, fzMax - fzMin, lobbyWallMat);
      addFlatWall((fxMin + fxMax) * 0.5, fzMin, fxMax - fxMin, 0.18, intWallMat);
      addFlatWall((fxMin + fxMax) * 0.5, fzMax, fxMax - fxMin, 0.18, intWallMat);

      addFlatWall(fxMax, 39.79, 0.20, 0.72, intWallMat);
      addFlatWall(fxMax, 43.92, 0.20, 1.15, intWallMat);
      const balLintel = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.56, 3.25), intWallMat);
      balLintel.position.set(fxMax, fY + roomH - 0.28, 41.75);
      for (const sz of [40.42, 43.08]) {
        const sPane = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.54, 0.56), balconyGlassMat);
        sPane.position.set(fxMax, fY + 1.27, sz);
        const sFrame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.56, 0.06), ironMat);
        sFrame.position.set(fxMax, fY + 1.28, sz);
        fg.add(sPane, sFrame);
      }

      addFlatWall(fxMax, 44.72, 0.20, 0.46, intWallMat);
      addFlatWall(fxMax, 48.06, 0.20, 1.02, intWallMat);
      addFlatWall(fxMax, 46.25, 0.20, 2.62, intWallMat, 0.92, fY);
      addFlatWall(fxMax, 46.25, 0.20, 2.62, intWallMat, 0.64, fY + 2.48);

      const wFrameTop = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 2.62), ironMat);
      wFrameTop.position.set(fxMax, fY + 2.45, 46.25);
      const wFrameBot = wFrameTop.clone();
      wFrameBot.position.y = fY + 0.95;
      const wFrameN = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.54, 0.06), ironMat);
      wFrameN.position.set(fxMax, fY + 1.70, 44.97);
      const wFrameS = wFrameN.clone();
      wFrameS.position.z = 47.53;

      const buildWindowSash = (sashW, sashH, xOff) => {
        const sg = new THREE.Group();
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.025, sashH - 0.08, sashW - 0.08), balconyGlassMat);
        const topR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, sashW), ironMat);
        topR.position.y = sashH * 0.5 - 0.025;
        const botR = topR.clone();
        botR.position.y = -sashH * 0.5 + 0.025;
        const leftR = new THREE.Mesh(new THREE.BoxGeometry(0.05, sashH, 0.05), ironMat);
        leftR.position.z = -sashW * 0.5 + 0.025;
        const rightR = leftR.clone();
        rightR.position.z = sashW * 0.5 - 0.025;
        sg.add(pane, topR, botR, leftR, rightR);
        sg.position.set(fxMax + xOff, fY + 1.70, 0);
        return sg;
      };

      const bedWinFixed = buildWindowSash(1.30, 1.48, 0.03);
      bedWinFixed.position.z = 45.63;
      const bedWinSlide = buildWindowSash(1.30, 1.48, -0.03);
      const initWinOpen = this.flat601SavedWindowOpen !== false;
      bedWinSlide.position.z = initWinOpen ? 45.72 : 46.88;
      const winHandle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.03), liftSteelMat);
      winHandle.position.set(-0.04, 0, 0.52);
      bedWinSlide.add(winHandle);
      fg.add(balLintel, wFrameTop, wFrameBot, wFrameN, wFrameS, bedWinFixed, bedWinSlide);

      const winInteract = {
        id: 'flat601_bedroom_window',
        kind: 'toggle_window',
        label: 'Bedroom Sliding Window',
        verb: initWinOpen ? 'close Bedroom Window' : 'open Bedroom Window',
        buttonLabel: initWinOpen ? 'Close Window (Q)' : 'Open Window (Q)',
        x: nd.x + 45.52,
        y: nd.y + fY,
        z: nd.z + 46.48,
        radius: 1.55
      };
      this.flat601Interactables.push(winInteract);
      this.flatBedroomWindow = {
        mesh: bedWinSlide,
        openZ: 45.72,
        closedZ: 46.88,
        currentZ: initWinOpen ? 45.72 : 46.88,
        isOpen: initWinOpen,
        interactable: winInteract
      };

      addFlatWall(fxMin, 40.19, 0.16, 1.52, intWallMat);
      addFlatWall(fxMin, 45.51, 0.16, 6.12, intWallMat);
      const mainDoorLintel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.64, 1.54), intWallMat);
      mainDoorLintel.position.set(fxMin, fY + roomH - 0.32, 41.70);
      const lobFaceN = new THREE.Mesh(new THREE.PlaneGeometry(1.52, roomH), lobbyWallMat);
      lobFaceN.position.set(fxMin - 0.085, fY + roomH * 0.5, 40.19);
      lobFaceN.rotation.y = -Math.PI / 2;
      const lobFaceS = new THREE.Mesh(new THREE.PlaneGeometry(6.12, roomH), lobbyWallMat);
      lobFaceS.position.set(fxMin - 0.085, fY + roomH * 0.5, 45.51);
      lobFaceS.rotation.y = -Math.PI / 2;
      const lobFaceTop = new THREE.Mesh(new THREE.PlaneGeometry(1.54, 0.64), lobbyWallMat);
      lobFaceTop.position.set(fxMin - 0.085, fY + roomH - 0.32, 41.70);
      lobFaceTop.rotation.y = -Math.PI / 2;

      const doorFrameN = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.52, 0.08), darkWoodMat);
      doorFrameN.position.set(fxMin, fY + 1.26, 40.96);
      const doorFrameS = doorFrameN.clone();
      doorFrameS.position.z = 42.44;
      const doorFrameTop = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 1.56), darkWoodMat);
      doorFrameTop.position.set(fxMin, fY + 2.50, 41.70);

      const doorBrassMat = new THREE.MeshStandardMaterial({ color: '#cfa042', roughness: 0.45, metalness: 0.42 });
      const mainDoorPivot = new THREE.Group();
      mainDoorPivot.position.set(fxMin, fY, 40.98);
      const frontDoorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.46, 1.44), darkWoodMat);
      frontDoorLeaf.position.set(0, 1.23, 0.72);
      const doorTrimPanel = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.85, 0.98), woodMat);
      doorTrimPanel.position.set(0, 1.28, 0.72);
      const doorHandleIn = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.04), doorBrassMat);
      doorHandleIn.position.set(0.05, 1.12, 1.26);
      const doorHandleOut = doorHandleIn.clone();
      doorHandleOut.position.x = -0.05;
      mainDoorPivot.add(frontDoorLeaf, doorTrimPanel, doorHandleIn, doorHandleOut);
      const initDoorOpen = this.flat601SavedDoorOpen !== false;
      mainDoorPivot.rotation.y = initDoorOpen ? Math.PI * 0.48 : 0;

      const mainDoorCollider = this.map
        ? this.map.addClimbableBox({
            x: nd.x + fxMin,
            z: nd.z + 41.70,
            halfW: 0.12,
            halfL: 0.74,
            baseY: nd.y + fY - 0.1,
            topY: nd.y + fY + 2.55,
            label: 'Flat 601 Main Door',
            solidSides: !initDoorOpen,
            climbable: false
          })
        : null;
      if (mainDoorCollider) this.flat601Colliders.push(mainDoorCollider);

      const mainDoorInteract = {
        id: 'flat601_main_door',
        kind: 'toggle_door',
        label: 'Flat 601 Main Door',
        verb: initDoorOpen ? 'close House Door' : 'open House Door',
        buttonLabel: initDoorOpen ? 'Close Door (Q)' : 'Open Door (Q)',
        x: nd.x + fxMin,
        y: nd.y + fY,
        z: nd.z + 41.70,
        radius: 1.75
      };
      this.flat601Interactables.push(mainDoorInteract);
      this.flatMainDoor = {
        pivot: mainDoorPivot,
        openYaw: Math.PI * 0.48,
        closedYaw: 0,
        currentYaw: initDoorOpen ? Math.PI * 0.48 : 0,
        isOpen: initDoorOpen,
        collider: mainDoorCollider,
        interactable: mainDoorInteract
      };

      const flatPlaqueTex = createSignTexture('FLAT 601', '1-BHK · 30×30 FT', '#3d2417', 'घर · ६०१');
      const flatPlaque = new THREE.Mesh(
        new THREE.PlaneGeometry(1.15, 0.42),
        new THREE.MeshBasicMaterial({ map: flatPlaqueTex })
      );
      flatPlaque.position.set(fxMin - 0.105, fY + 2.74, 41.70);
      flatPlaque.rotation.y = -Math.PI / 2;
      fg.add(mainDoorLintel, lobFaceN, lobFaceS, lobFaceTop, doorFrameN, doorFrameS, doorFrameTop, mainDoorPivot, flatPlaque);

      const addNeighborDoor = (dx, dz, rotY, flatNo, marathiNo) => {
        const dg = new THREE.Group();
        dg.position.set(dx, fY, dz);
        dg.rotation.y = rotY;
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.52, 2.52, 0.12), darkWoodMat);
        frame.position.set(0, 1.26, 0);
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.36, 2.42, 0.14), woodMat);
        leaf.position.set(0, 1.21, 0.01);
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.08), doorBrassMat);
        handle.position.set(0.48, 1.12, 0.09);
        const peephole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 8), doorBrassMat);
        peephole.rotation.x = Math.PI / 2;
        peephole.position.set(0, 1.62, 0.08);
        const pTex = createSignTexture(`FLAT ${flatNo}`, 'SAHYADRI HEIGHTS', '#2e211b', `फ्लॅट ${marathiNo}`);
        const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.34), new THREE.MeshBasicMaterial({ map: pTex }));
        plaque.position.set(0, 2.74, 0.07);
        dg.add(frame, leaf, handle, peephole, plaque);
        fg.add(dg);
      };
      addNeighborDoor(34.65, fzMin + 0.11, 0, '602', '६०२');
      addNeighborDoor(34.65, fzMax - 0.11, Math.PI, '603', '६०३');
      addNeighborDoor(fxMin - 0.11, 46.55, -Math.PI / 2, '604', '६०४');

      addFlatWall(37.155, fzMid, 0.99, 0.14, accentWallMat);
      addFlatWall(41.525, fzMid, 4.15, 0.14, accentWallMat);
      addFlatWall(45.45, fzMid, 0.70, 0.14, accentWallMat);
      const kitLintel = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.64, 0.14), accentWallMat);
      kitLintel.position.set(38.55, fY + roomH - 0.32, fzMid);
      const bedLintel = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.64, 0.14), accentWallMat);
      bedLintel.position.set(44.35, fY + roomH - 0.32, fzMid);
      fg.add(kitLintel, bedLintel);

      addFlatWall((fxMin + fxMid) * 0.5, fzKB, fxMid - fxMin, 0.14, intWallMat);
      addFlatWall(fxMid, 45.30, 0.14, 2.60, intWallMat);
      addFlatWall(fxMid, 48.26, 0.14, 0.62, intWallMat);
      const bathDoorLintel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.66, 1.38), intWallMat);
      bathDoorLintel.position.set(fxMid, fY + roomH - 0.33, 47.275);
      fg.add(bathDoorLintel);

      const f6LiftFrame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.64, 2.2), graniteMat);
      f6LiftFrame.position.set(lobXMin + 0.11, fY + 1.32, fzMid);
      const f6LiftInterior = new THREE.Mesh(new THREE.PlaneGeometry(1.82, 2.40), new THREE.MeshBasicMaterial({ color: '#ffecd0' }));
      f6LiftInterior.position.set(lobXMin + 0.21, fY + 1.22, fzMid);
      f6LiftInterior.rotation.y = Math.PI / 2;
      const f6LiftDoorL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.38, 0.88), liftSteelMat);
      f6LiftDoorL.position.set(lobXMin + 0.27, fY + 1.22, fzMid - 0.46);
      const f6LiftDoorR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.38, 0.88), liftSteelMat);
      f6LiftDoorR.position.set(lobXMin + 0.27, fY + 1.22, fzMid + 0.46);
      const f6LiftIndTex = createSignTexture('FLOOR 6 · LIFT', 'PRESS ENTER → GROUND', '#192936', 'लिफ्ट · तळमजला');
      const f6LiftInd = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 0.56), new THREE.MeshBasicMaterial({ map: f6LiftIndTex }));
      f6LiftInd.position.set(lobXMin + 0.29, fY + 2.82, fzMid);
      f6LiftInd.rotation.y = Math.PI / 2;
      fg.add(f6LiftFrame, f6LiftInterior, f6LiftDoorL, f6LiftDoorR, f6LiftInd);
      this.sahyadriLiftDoors.sixth = { left: f6LiftDoorL, right: f6LiftDoorR, baseL: fzMid - 0.46, baseR: fzMid + 0.46, axis: 'z', timer: 0 };

      // East Balcony interior safety railing colliders & furniture
      addFlatWall(balXMax, (fzMin + fzMid) * 0.5, 0.14, fzMid - fzMin, balconyGlassMat, 1.1, fY, 'East Balcony Railing');
      addFlatWall((fxMax + balXMax) * 0.5, fzMin + 0.07, balXMax - fxMax, 0.14, balconyGlassMat, 1.1, fY, 'East Balcony Railing');
      addFlatWall((fxMax + balXMax) * 0.5, fzMid - 0.07, balXMax - fxMax, 0.14, balconyGlassMat, 1.1, fY, 'East Balcony Railing');
      const railTopE = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, fzMid - fzMin), ironMat);
      railTopE.position.set(balXMax, fY + 1.12, (fzMin + fzMid) * 0.5);
      const railTopN = new THREE.Mesh(new THREE.BoxGeometry(balXMax - fxMax, 0.07, 0.12), ironMat);
      railTopN.position.set((fxMax + balXMax) * 0.5, fY + 1.12, fzMin + 0.07);
      const railTopS = railTopN.clone();
      railTopS.position.z = fzMid - 0.07;
      fg.add(railTopE, railTopN, railTopS);

      for (const [idx, cz] of [40.45, 43.05].entries()) {
        const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.62), woodMat);
        chairSeat.position.set(46.75, fY + 0.44, cz);
        const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.52, 0.62), woodMat);
        chairBack.position.set(46.44, fY + 0.7, cz);
        const chairBase = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.22, 0.42, 8), ironMat);
        chairBase.position.set(46.75, fY + 0.21, cz);
        fg.add(chairSeat, chairBack, chairBase);
        this.flat601Interactables.push({
          id: `balcony_chair_${idx}`, kind: 'sit_chair', mode: 'sit', label: 'Balcony Chair',
          verb: 'sit on Balcony Chair', buttonLabel: 'Sit on Chair (Q)',
          x: nd.x + 46.75, y: nd.y + fY, z: nd.z + cz, radius: 1.85,
          seatX: nd.x + 46.78, seatY: nd.y + fY + 0.48, seatZ: nd.z + cz, seatYaw: Math.PI / 2,
          standX: nd.x + 46.55, standY: nd.y + fY, standZ: nd.z + 41.75
        });
      }
      const balTableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.055, 14), woodMat);
      balTableTop.position.set(47.2, fY + 0.58, 41.75);
      const balTableLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.16, 0.56, 8), ironMat);
      balTableLeg.position.set(47.2, fY + 0.28, 41.75);
      fg.add(balTableTop, balTableLeg);
      for (const [px, pz, fm] of [[47.46, 39.82, flowerPinkMat], [47.46, 43.62, flowerMarigoldMat]]) {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.15, 0.32, 10), roofTileMat);
        pot.position.set(px, fY + 0.16, pz);
        const plant = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 1), foliageMat2);
        plant.position.set(px, fY + 0.48, pz);
        const blossom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), fm);
        blossom.position.set(px, fY + 0.66, pz);
        fg.add(pot, plant, blossom);
      }

      // Living Room Furniture
      const rug = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.022, 2.1), rugMat);
      rug.position.set(41.55, fY + 0.012, 41.75);
      const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.4, 0.92), sofaMat);
      sofaBase.position.set(41.55, fY + 0.21, 40.08);
      const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.58, 0.2), sofaMat);
      sofaBack.position.set(41.55, fY + 0.62, 39.66);
      const sofaChaise = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.4, 1.55), sofaMat);
      sofaChaise.position.set(42.56, fY + 0.21, 40.42);
      const cush1 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.34, 0.16), cushionMat1);
      cush1.position.set(40.65, fY + 0.58, 39.86);
      const cush2 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.34, 0.16), cushionMat2);
      cush2.position.set(41.55, fY + 0.58, 39.86);
      const cush3 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.34, 0.16), cushionMat1);
      cush3.position.set(42.45, fY + 0.58, 39.86);
      fg.add(rug, sofaBase, sofaBack, sofaChaise, cush1, cush2, cush3);
      this.flat601Interactables.push({
        id: 'flat601_couch', kind: 'sit_couch', mode: 'sit', label: 'Living Room Couch',
        verb: 'sit on Couch', buttonLabel: 'Sit on Couch (Q)',
        x: nd.x + 41.55, y: nd.y + fY, z: nd.z + 40.35, radius: 2.3,
        seatX: nd.x + 41.45, seatY: nd.y + fY + 0.44, seatZ: nd.z + 40.18, seatYaw: 0,
        standX: nd.x + 41.45, standY: nd.y + fY, standZ: nd.z + 41.05
      });

      const ctTop = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.07, 0.72), darkWoodMat);
      ctTop.position.set(41.45, fY + 0.44, 41.65);
      const ctBase = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.4, 0.5), woodMat);
      ctBase.position.set(41.45, fY + 0.2, 41.65);
      const book = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.2), cushionMat2);
      book.position.set(41.15, fY + 0.495, 41.62);
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.042, 0.1, 8), bedSheetMat);
      mug.position.set(41.78, fY + 0.52, 41.68);
      const tvUnit = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.5, 0.46), darkWoodMat);
      tvUnit.position.set(41.52, fY + 0.25, 43.68);
      const tvBezel = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.06, 0.07), ironMat);
      tvBezel.position.set(41.52, fY + 1.48, 43.86);
      const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.74, 0.96), screenMat);
      tvScreen.position.set(41.52, fY + 1.48, 43.82);
      tvScreen.rotation.y = Math.PI;
      const dinTop = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.07, 0.88), woodMat);
      dinTop.position.set(38.45, fY + 0.74, 40.32);
      const dinLeg = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.72, 0.52), darkWoodMat);
      dinLeg.position.set(38.45, fY + 0.36, 40.32);
      fg.add(ctTop, ctBase, book, mug, tvUnit, tvBezel, tvScreen, dinTop, dinLeg);

      for (const [dIdx, dcx, dYaw] of [[0, 37.56, Math.PI / 2], [1, 39.34, -Math.PI / 2]]) {
        const dcSeat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.46), woodMat);
        dcSeat.position.set(dcx, fY + 0.45, 40.32);
        const dcBack = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.48, 0.46), woodMat);
        dcBack.position.set(dcx - Math.sin(dYaw) * 0.21, fY + 0.7, 40.32);
        const dcLeg = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.38), darkWoodMat);
        dcLeg.position.set(dcx, fY + 0.22, 40.32);
        fg.add(dcSeat, dcBack, dcLeg);
        this.flat601Interactables.push({
          id: `dining_chair_${dIdx}`, kind: 'sit_chair', mode: 'sit', label: 'Dining Chair',
          verb: 'sit on Dining Chair', buttonLabel: 'Sit on Chair (Q)',
          x: nd.x + dcx, y: nd.y + fY, z: nd.z + 40.32, radius: 1.6,
          seatX: nd.x + dcx, seatY: nd.y + fY + 0.48, seatZ: nd.z + 40.32, seatYaw: dYaw,
          standX: nd.x + 38.45, standY: nd.y + fY, standZ: nd.z + 41.45
        });
      }

      const iPot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.4, 10), roofTileMat);
      iPot.position.set(45.28, fY + 0.2, 39.92);
      const iPalm = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 1), foliageMat1);
      iPalm.position.set(45.28, fY + 0.8, 39.92);
      fg.add(iPot, iPalm);

      // Kitchen
      const kitBase = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.84, 0.60), cabinetMat);
      kitBase.position.set(39.35, fY + 0.42, 45.88);
      const kitGranite = new THREE.Mesh(new THREE.BoxGeometry(3.58, 0.06, 0.64), graniteMat);
      kitGranite.position.set(39.35, fY + 0.87, 45.88);
      const upperCab = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.72, 0.4), woodMat);
      upperCab.position.set(39.4, fY + 2.25, 45.96);
      const fridge = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.92, 0.74), fridgeMat);
      fridge.position.set(37.14, fY + 0.96, 45.76);
      const stove = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.08, 0.44), ironMat);
      stove.position.set(38.65, fY + 0.94, 45.88);
      const burnerL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.04, 10), liftSteelMat);
      burnerL.position.set(38.44, fY + 0.99, 45.88);
      const burnerR = burnerL.clone();
      burnerR.position.x = 38.86;
      const sink = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.44), liftSteelMat);
      sink.position.set(40.35, fY + 0.905, 45.88);
      const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.18, 10), liftSteelMat);
      kettle.position.set(39.52, fY + 0.99, 45.88);
      fg.add(kitBase, kitGranite, upperCab, fridge, stove, burnerL, burnerR, sink, kettle);

      // Bathroom
      const bathDadoN = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.5, 0.04), bathTileMat);
      bathDadoN.position.set(38.94, fY + 0.75, fzKB + 0.10);
      const bathDadoS = bathDadoN.clone();
      bathDadoS.position.z = fzMax - 0.11;
      const bathDadoW = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.5, 2.12), bathTileMat);
      bathDadoW.position.set(fxMin + 0.11, fY + 0.75, (fzKB + fzMax) * 0.5);
      const vanity = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.78, 0.48), cabinetMat);
      vanity.position.set(39.75, fY + 0.39, 46.64);
      const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.14, 12), ceramicMat);
      basin.position.set(39.75, fY + 0.83, 46.64);
      const bathMirror = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.85, 0.04), mirrorMat);
      bathMirror.position.set(39.75, fY + 1.56, 46.40);
      const wcTank = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.2), ceramicMat);
      wcTank.position.set(39.25, fY + 0.58, 48.32);
      const wcBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.42, 12), ceramicMat);
      wcBowl.position.set(39.25, fY + 0.21, 48.08);
      const showerGlass = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.05, 1.15), balconyGlassMat);
      showerGlass.position.set(38.12, fY + 1.025, 47.88);
      const showerPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.2, 8), liftSteelMat);
      showerPipe.position.set(36.86, fY + 1.68, 47.42);
      const showerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.05, 0.07, 10), liftSteelMat);
      showerHead.position.set(37.08, fY + 2.24, 47.42);
      const geyser = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.54, 12), ceramicMat);
      geyser.position.set(37.0, fY + 2.42, 46.85);
      fg.add(bathDadoN, bathDadoS, bathDadoW, vanity, basin, bathMirror, wcTank, wcBowl, showerGlass, showerPipe, showerHead, geyser);

      // Bedroom
      const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.38, 2.2), darkWoodMat);
      bedFrame.position.set(43.82, fY + 0.19, 47.25);
      const headboard = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.15, 0.16), darkWoodMat);
      headboard.position.set(43.82, fY + 0.66, 48.36);
      const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.24, 2.06), bedSheetMat);
      mattress.position.set(43.82, fY + 0.48, 47.22);
      const duvet = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 1.35), duvetMat);
      duvet.position.set(43.82, fY + 0.62, 46.82);
      const pilL = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.42), bedSheetMat);
      pilL.position.set(43.36, fY + 0.66, 47.96);
      const pilR = pilL.clone();
      pilR.position.x = 44.28;
      const bsL = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.52, 0.46), woodMat);
      bsL.position.set(42.52, fY + 0.26, 48.18);
      const bsR = bsL.clone();
      bsR.position.x = 45.12;
      const brassLampMat = new THREE.MeshStandardMaterial({ color: '#c49844', roughness: 0.45, metalness: 0.4 });
      const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.04, 14), brassLampMat);
      lampBase.position.set(45.12, fY + 0.54, 48.18);
      const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.24, 10), brassLampMat);
      lampStem.position.set(45.12, fY + 0.67, 48.18);
      const bedLampShadeMat = new THREE.MeshStandardMaterial({
        color: '#f2e8d5',
        emissive: new THREE.Color('#ffbd68'),
        emissiveIntensity: 0.85,
        roughness: 0.82
      });
      const bedLampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 0.24, 14, 1, false), bedLampShadeMat);
      bedLampShade.position.set(45.12, fY + 0.84, 48.18);
      const tableLampLight = new THREE.PointLight('#ffbd72', 1.4, 8.5, 1.55);
      tableLampLight.position.set(45.12, fY + 0.88, 48.02);
      const wardrobe = new THREE.Mesh(new THREE.BoxGeometry(0.58, 2.38, 1.85), darkWoodMat);
      wardrobe.position.set(41.60, fY + 1.19, 45.35);
      const desk = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.74, 1.35), woodMat);
      desk.position.set(45.32, fY + 0.37, 45.75);
      const laptopBase = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.42), ironMat);
      laptopBase.position.set(45.32, fY + 0.76, 45.75);
      const laptopLid = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.25, 0.4), screenMat);
      laptopLid.position.set(45.45, fY + 0.89, 45.75);
      laptopLid.rotation.z = -0.18;
      const deskChair = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.46, 0.48), sofaMat);
      deskChair.position.set(44.62, fY + 0.23, 45.75);
      fg.add(bedFrame, headboard, mattress, duvet, pilL, pilR, bsL, bsR, lampBase, lampStem, bedLampShade, tableLampLight, wardrobe, desk, laptopBase, laptopLid, deskChair);

      this.flat601Interactables.push({
        id: 'flat601_bed', kind: 'lie_bed', mode: 'lie', label: 'Bedroom Bed',
        verb: 'lie down on Bed', buttonLabel: 'Lie on Bed (Q)',
        x: nd.x + 43.35, y: nd.y + fY, z: nd.z + 46.95, radius: 1.9,
        seatX: nd.x + 43.82, seatY: nd.y + fY + 0.68, seatZ: nd.z + 46.42, seatYaw: Math.PI,
        standX: nd.x + 42.55, standY: nd.y + fY, standZ: nd.z + 46.65
      });
      this.flat601Interactables.push({
        id: 'flat601_study_chair', kind: 'sit_chair', mode: 'sit', label: 'Study Chair',
        verb: 'sit on Study Chair', buttonLabel: 'Sit on Chair (Q)',
        x: nd.x + 44.48, y: nd.y + fY, z: nd.z + 45.65, radius: 1.35,
        seatX: nd.x + 44.62, seatY: nd.y + fY + 0.48, seatZ: nd.z + 45.75, seatYaw: Math.PI / 2,
        standX: nd.x + 43.7, standY: nd.y + fY, standZ: nd.z + 45.45
      });

      const lampInteract = {
        id: 'flat601_table_lamp', kind: 'toggle_light', lightId: 'table_lamp',
        label: 'Bedroom Table Lamp', verb: 'turn off Bedroom Table Lamp', buttonLabel: 'Table Lamp: Off (Q)',
        x: nd.x + 45.12, y: nd.y + fY, z: nd.z + 48.12, radius: 1.35
      };
      this.flat601Interactables.push(lampInteract);
      const lampEntry = {
        id: 'table_lamp', label: 'Bedroom Table Lamp', shortLabel: 'Lamp',
        light: tableLampLight, shadeMat: bedLampShadeMat,
        dayIntensity: 1.0, nightIntensity: 2.2,
        isOn: this.flat601SavedLights.table_lamp !== false,
        interactable: lampInteract
      };
      this.sahyadriFlatLights.push(lampEntry);
      this.sahyadriLightById.table_lamp = lampEntry;
      this._applyFlatLightEntry(lampEntry);

      const buildCeilingFan = (fx, fz, bladeLen = 0.78) => {
        const fanPivot = new THREE.Group();
        fanPivot.position.set(fx, fY + roomH - 0.32, fz);
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.32, 6), ironMat);
        rod.position.y = 0.16;
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.065, 12), darkWoodMat);
        fanPivot.add(rod, hub);
        for (let b = 0; b < 3; b++) {
          const ang = (b / 3) * Math.PI * 2;
          const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.022, bladeLen), woodMat);
          blade.position.set(Math.sin(ang) * (bladeLen * 0.55), 0, Math.cos(ang) * (bladeLen * 0.55));
          blade.rotation.y = ang;
          fanPivot.add(blade);
        }
        fg.add(fanPivot);
        this.sahyadriCeilingFans.push(fanPivot);
      };
      buildCeilingFan(41.45, 41.72, 0.82);
      buildCeilingFan(43.52, 46.28, 0.72);

      const switchPlateMat = new THREE.MeshStandardMaterial({ color: '#e6e8ec', roughness: 0.55, metalness: 0.05 });
      const flatLightSpecs = [
        { id: 'living', label: 'Living Room Light', shortLabel: 'Living', pos: [41.4, fY + roomH - 0.24, 41.72], color: '#fff6e8', day: 1.5, night: 2.8, dist: 16, swPos: [fxMin + 0.1, fY + 1.28, 43.35], swRotY: Math.PI / 2 },
        { id: 'bedroom', label: 'Bedroom Light', shortLabel: 'Bedroom', pos: [43.5, fY + roomH - 0.24, 46.28], color: '#fff5e6', day: 1.2, night: 2.2, dist: 12, swPos: [43.25, fY + 1.28, fzMid + 0.1], swRotY: 0 },
        { id: 'kitchen', label: 'Kitchen Light', shortLabel: 'Kitchen', pos: [38.9, fY + roomH - 0.24, 45.14], color: '#fff8ef', day: 1.1, night: 2.0, dist: 10, swPos: [39.72, fY + 1.28, fzMid + 0.1], swRotY: 0 },
        { id: 'bathroom', label: 'Bathroom Light', shortLabel: 'Bath', pos: [38.9, fY + roomH - 0.24, 47.42], color: '#f7fbff', day: 1.1, night: 2.0, dist: 10, swPos: [fxMid - 0.1, fY + 1.28, 46.46], swRotY: -Math.PI / 2 },
        { id: 'lobby6', label: 'Lobby Light', shortLabel: 'Lobby', pos: [34.6, fY + roomH - 0.24, 44.00], color: '#ffe0ad', day: 1.0, night: 1.9, dist: 12, swPos: null }
      ];
      for (const ls of flatLightSpecs) {
        const pl = new THREE.PointLight(ls.color, ls.day, ls.dist, 1.45);
        pl.position.set(...ls.pos);
        const fixMat = new THREE.MeshBasicMaterial({ color: ls.color });
        const fixture = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 12), fixMat);
        fixture.position.set(ls.pos[0], fY + roomH - 0.03, ls.pos[2]);
        fg.add(pl, fixture);

        let ledMat = null;
        let swInteract = null;
        if (ls.swPos) {
          const swGroup = new THREE.Group();
          swGroup.position.set(...ls.swPos);
          swGroup.rotation.y = ls.swRotY;
          const plate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.03), switchPlateMat);
          const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.11, 0.045), intWallMat);
          rocker.position.set(0, -0.02, 0.015);
          ledMat = new THREE.MeshBasicMaterial({ color: '#4dff9a' });
          const led = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.024, 0.04), ledMat);
          led.position.set(0, 0.08, 0.015);
          swGroup.add(plate, rocker, led);
          fg.add(swGroup);

          swInteract = {
            id: `switch_${ls.id}`, kind: 'toggle_light', lightId: ls.id,
            label: ls.label, verb: `turn off ${ls.label}`, buttonLabel: `${ls.shortLabel} Light: Off (Q)`,
            x: nd.x + ls.swPos[0], y: nd.y + fY, z: nd.z + ls.swPos[2], radius: 1.6
          };
          this.flat601Interactables.push(swInteract);
        }

        const entry = {
          id: ls.id, label: ls.label, shortLabel: ls.shortLabel, light: pl, fixtureMat: fixMat,
          onColor: ls.color, ledMat, dayIntensity: ls.day, nightIntensity: ls.night,
          isOn: ls.swPos ? this.flat601SavedLights[ls.id] !== false : true,
          interactable: swInteract
        };
        this.sahyadriFlatLights.push(entry);
        if (ls.swPos) this.sahyadriLightById[ls.id] = entry;
        this._applyFlatLightEntry(entry);
      }

      this.flat601Mounted = true;
      return fg;
    };

    const unmountFlat601Interior = (obj) => {
      if (this.map && this.flat601Colliders.length) {
        const removeSet = new Set(this.flat601Colliders);
        this.map.climbableSurfaces = this.map.climbableSurfaces.filter((c) => !removeSet.has(c));
      }
      this.flat601Colliders = [];
      this.sahyadriCeilingFans = [];
      this.sahyadriLiftDoors.sixth = null;
      this.flatMainDoor = null;
      this.flatBedroomWindow = null;
      this.sahyadriLightById = {};
      this.sahyadriFlatLights = this.flat601GroundLobbyLight ? [this.flat601GroundLobbyLight] : [];
      this.flat601Interactables = [];
      this.flat601Mounted = false;
      disposeThreeObject(obj);
    };

    const enableFlat601Interaction = () => {
      for (const it of this.flat601Interactables) {
        this._activateInteractable(it);
      }
    };
    const disableFlat601Interaction = () => {
      for (const it of this.flat601Interactables) {
        this._deactivateInteractable(it);
      }
    };

    if (this.multiRes) {
      const flatLd = this.multiRes.register({
        id: 'flat601_interior',
        kind: 'flat601_interior',
        x: nd.x + 41.0,
        y: nd.y + fY,
        z: nd.z + 44.0,
        radius: 10,
        hasInteraction: true,
        t1Radius: 12,
        t2Radius: 12,
        t3Radius: 12,
        t4Radius: 12,
        parentGroup: this.root,
        onLoadData: () => mountFlat601Interior(),
        onUnloadData: (_oldTier, obj) => unmountFlat601Interior(obj),
        onEnableInteraction: () => enableFlat601Interaction(),
        onDisableInteraction: () => disableFlat601Interaction()
      });
      // Unloaded by default while outdoors — mounted strictly on demand when riding Wing A Lift to Floor 6!
      flatLd.forcedTier = 0;
    } else {
      this.root.add(mountFlat601Interior());
      enableFlat601Interaction();
    }

    // Register interactive Wing A Lift Metadata (Ground Floor <-> 6th Floor Flat 601!)
    this.sahyadriLift = {
      radius: 4.8,
      ground: {
        x: nd.x + 25.0,
        y: nd.y,
        z: nd.z + 44.0,
        exitX: nd.x + 23.8,
        exitZ: nd.z + 44.0,
        exitYaw: -Math.PI / 2
      },
      sixth: {
        x: nd.x + 33.8,
        y: nd.y + fY,
        z: nd.z + 44.0,
        radius: 2.6,
        exitX: nd.x + 34.7,
        exitZ: nd.z + 41.7,
        exitYaw: Math.PI / 2
      },
      flat: {
        floorY: nd.y + fY,
        livingRoom: { x: nd.x + 38.8, y: nd.y + fY, z: nd.z + 41.75 },
        balcony: { x: nd.x + 46.8, y: nd.y + fY, z: nd.z + 41.75 },
        kitchen: { x: nd.x + 38.9, y: nd.y + fY, z: nd.z + 44.85 },
        bathroom: { x: nd.x + 40.2, y: nd.y + fY, z: nd.z + 47.25 },
        bedroom: { x: nd.x + 42.8, y: nd.y + fY, z: nd.z + 45.4 }
      }
    };

    this.root.add(g);
  }

  triggerLiftDoors(floorKey) {
    const pair = this.sahyadriLiftDoors?.[floorKey];
    if (pair) pair.timer = 2.6;
  }

  _applyFlatLightEntry(fl) {
    const on = fl.isOn !== false;
    fl.light.intensity = on ? (this.lastLandmarkLightsOn ? fl.nightIntensity : fl.dayIntensity) : 0;
    if (fl.fixtureMat) {
      fl.fixtureMat.color.set(on ? fl.onColor || '#fff6e8' : '#4a4e57');
    }
    if (fl.shadeMat) {
      fl.shadeMat.emissiveIntensity = on ? 0.85 : 0.0;
    }
    if (fl.ledMat) {
      fl.ledMat.color.set(on ? '#4dff9a' : '#ff5555');
    }
    if (fl.interactable) {
      fl.interactable.verb = `${on ? 'turn off' : 'turn on'} ${fl.label}`;
      fl.interactable.buttonLabel = `${fl.shortLabel}: ${on ? 'Turn Off' : 'Turn On'} (Q)`;
    }
  }

  toggleFlatLight(lightId, forceState = null) {
    const fl = this.sahyadriLightById?.[lightId];
    if (!fl) return null;
    fl.isOn = forceState !== null ? Boolean(forceState) : !fl.isOn;
    this.flat601SavedLights[lightId] = fl.isOn;
    this._applyFlatLightEntry(fl);
    return { id: fl.id, label: fl.label, isOn: fl.isOn };
  }

  getFlatLightStates() {
    if (!this.flat601Mounted) return { ...this.flat601SavedLights };
    const out = {};
    for (const [id, fl] of Object.entries(this.sahyadriLightById || {})) {
      out[id] = fl.isOn !== false;
    }
    return out;
  }

  toggleFlatMainDoor(forceState = null) {
    const d = this.flatMainDoor;
    if (!d) return null;
    d.isOpen = forceState !== null ? Boolean(forceState) : !d.isOpen;
    this.flat601SavedDoorOpen = d.isOpen;
    if (d.collider) d.collider.solidSides = !d.isOpen;
    if (d.interactable) {
      d.interactable.verb = d.isOpen ? 'close House Door' : 'open House Door';
      d.interactable.buttonLabel = d.isOpen ? 'Close Door (Q)' : 'Open Door (Q)';
    }
    return { isOpen: d.isOpen };
  }

  toggleFlatBedroomWindow(forceState = null) {
    const w = this.flatBedroomWindow;
    if (!w) return null;
    w.isOpen = forceState !== null ? Boolean(forceState) : !w.isOpen;
    this.flat601SavedWindowOpen = w.isOpen;
    if (w.interactable) {
      w.interactable.verb = w.isOpen ? 'close Bedroom Window' : 'open Bedroom Window';
      w.interactable.buttonLabel = w.isOpen ? 'Close Window (Q)' : 'Open Window (Q)';
    }
    return { isOpen: w.isOpen };
  }

  getSahyadriZoneName(x, y, z) {
    if (!this.map?.nodes?.home) return null;
    const nd = this.map.nodes.home;
    const lx = x - nd.x;
    const lz = z - nd.z;
    if (y > 18.0 && lx >= 32.2 && lx <= 48.3 && lz >= 39.0 && lz <= 49.0) {
      if (lx >= 45.8) return 'Flat 601 · East Balcony (6th Floor)';
      if (lx < 36.66) return 'Wing A · 6th Floor Lift Lobby';
      if (lz < 44.0) return 'Flat 601 · Living Room (30×15 ft)';
      if (lx >= 41.23) return 'Flat 601 · Bedroom (15×15 ft)';
      if (lz < 46.285) return 'Flat 601 · Kitchen (15×7.5 ft)';
      return 'Flat 601 · Bathroom (15×7.5 ft)';
    }
    if (y < 6.0 && lx >= -62.5 && lx <= 62.5 && lz >= 13.5 && lz <= 108.5) {
      if (lx >= 20 && lx <= 30 && lz >= 39 && lz <= 49) return 'Sahyadri Heights · Wing A Lift Lobby';
      if (lx <= -14 && lz >= 22 && lz <= 97) return 'Sahyadri Heights · Society Garden';
      if (lx <= -53 || lx >= 53 || lz >= 99) return 'Sahyadri Heights · Walking Track';
      return 'Sahyadri Heights · Gated Society';
    }
    return null;
  }

  _buildHilltopRestaurant(nd) {
    const g = new THREE.Group();
    const rotY = Math.PI * 0.45; // Faces East overlooking Pune skyline!
    g.position.set(nd.x, nd.y, nd.z);
    g.rotation.y = rotY;

    const timber = new THREE.MeshStandardMaterial({ color: '#5c3c28', roughness: 0.82 });
    const stone = new THREE.MeshStandardMaterial({ color: '#8f8477', roughness: 0.9 });
    const glassGlow = this.landmarkGlassMat;

    const deck = new THREE.Mesh(new THREE.BoxGeometry(30, 2.2, 22), stone);
    deck.position.set(0, 0.9, -28);

    // Wide welcoming stone entrance stairs leading up onto the elevated terrace deck!
    const stepSpecs = [
      { z: -14.75, h: 0.52 },
      { z: -15.65, h: 1.02 },
      { z: -16.55, h: 1.52 }
    ];
    for (const st of stepSpecs) {
      const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(9.2, st.h, 0.92), stone);
      stepMesh.position.set(0, st.h * 0.5, st.z);
      g.add(stepMesh);
    }

    const hall = new THREE.Mesh(new THREE.BoxGeometry(16, 6.2, 11), timber);
    hall.position.set(0, 5.0, -33);
    const glassFront = new THREE.Mesh(new THREE.PlaneGeometry(13.6, 3.8), glassGlow);
    glassFront.position.set(0, 4.6, -27.4);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.7, 13.5), new THREE.MeshStandardMaterial({ color: '#3b2b23' }));
    roof.position.set(0, 8.3, -33);

    for (let x = -11; x <= 11; x += 5.5) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 5.2, 6), timber);
      post.position.set(x, 4.4, -19);
      g.add(post);
      for (let z = -26; z <= -19; z += 2.2) {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 6), this.warmLightMat);
        bulb.position.set(x, 6.6 - Math.sin((z + 26) * 0.4) * 0.4, z);
        g.add(bulb);
      }
    }

    const signTex = createSignTexture(
      'SAHYADRI TERRACE',
      'HILLTOP RESTAURANT · PUNE',
      '#4a2b20',
      nd.marathiName || 'डोंगरमाथा उपाहारगृह'
    );
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 2.6, 0.25),
      new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: '#ffdaa0', emissiveIntensity: 0.45 })
    );
    sign.position.set(0, 9.8, -27.2);
    g.add(deck, hall, glassFront, roof, sign);
    this.root.add(g);

    if (this.map) {
      const cos = Math.cos(rotY);
      const sin = Math.sin(rotY);
      const toW = (lx, lz) => ({ x: nd.x + lx * cos + lz * sin, z: nd.z - lx * sin + lz * cos });

      const deckW = toW(0, -28);
      this.map.addClimbableBox({
        x: deckW.x,
        z: deckW.z,
        yaw: rotY,
        halfW: 15.0,
        halfL: 11.0,
        baseY: nd.y - 0.5,
        topY: nd.y + 2.0,
        label: 'Sahyadri Terrace Deck'
      });

      for (const st of stepSpecs) {
        const sw = toW(0, st.z);
        this.map.addClimbableBox({
          x: sw.x,
          z: sw.z,
          yaw: rotY,
          halfW: 4.6,
          halfL: 0.48,
          baseY: nd.y - 0.5,
          topY: nd.y + st.h,
          label: 'Terrace Stone Steps'
        });
      }

      const hallW = toW(0, -33);
      this.map.addClimbableBox({
        x: hallW.x,
        z: hallW.z,
        yaw: rotY,
        halfW: 8.1,
        halfL: 5.6,
        baseY: nd.y + 1.8,
        topY: nd.y + 8.65,
        label: 'Sahyadri Terrace Hall',
        climbable: false
      });
    }
  }

  _buildSahyadriWaterfall(nd) {
    const g = new THREE.Group();
    const rotY = Math.PI * 0.75; // Faces Southeast toward approaching ghat road!
    g.position.set(nd.x, nd.y, nd.z);
    g.rotation.y = rotY;

    const cliffMat = new THREE.MeshStandardMaterial({ color: '#3b3c39', roughness: 0.95 });
    const darkRockMat = new THREE.MeshStandardMaterial({ color: '#2b2d2b', roughness: 0.96 });
    const mossMat = new THREE.MeshStandardMaterial({ color: '#2f5838', roughness: 0.92 });

    const rockClusters = [
      { pos: [0, 16, 56], scale: [26, 24, 14], mat: cliffMat },
      { pos: [-10, 32, 58], scale: [24, 24, 14], mat: darkRockMat },
      { pos: [10, 34, 58], scale: [25, 22, 14], mat: cliffMat },
      { pos: [0, 48, 60], scale: [30, 18, 14], mat: mossMat },
      { pos: [-35, 19, 44], scale: [20, 26, 16], mat: mossMat },
      { pos: [-26, 33, 52], scale: [17, 20, 14], mat: cliffMat },
      { pos: [35, 18, 45], scale: [20, 24, 16], mat: mossMat },
      { pos: [27, 31, 52], scale: [17, 19, 14], mat: darkRockMat },
      { pos: [-18, 2.5, 30], scale: [6.2, 4.0, 5.0], mat: darkRockMat },
      { pos: [18, 2.8, 30], scale: [6.8, 4.4, 5.2], mat: cliffMat }
    ];
    const rockGeo = new THREE.DodecahedronGeometry(1, 1);
    rockClusters.forEach((rc, i) => {
      const m = new THREE.Mesh(rockGeo, rc.mat);
      m.position.set(...rc.pos);
      m.scale.set(...rc.scale);
      m.rotation.set(i * 0.4, i * 0.9, i * 0.2);
      g.add(m);
    });

    // Stepped natural mossy basalt viewing boulders along the waterfall pool rim (jump & climb!)
    const climbRocks = [
      { lx: -8.5, lz: 15.5, r: 2.3, h: 0.92, mat: darkRockMat },
      { lx: -12.8, lz: 20.5, r: 2.6, h: 1.72, mat: mossMat },
      { lx: 11.2, lz: 19.0, r: 2.5, h: 1.32, mat: cliffMat }
    ];
    const cosW = Math.cos(rotY);
    const sinW = Math.sin(rotY);
    const toWfWorld = (lx, lz) => ({ x: nd.x + lx * cosW + lz * sinW, z: nd.z - lx * sinW + lz * cosW });
    for (const cr of climbRocks) {
      const rockSlab = new THREE.Mesh(new THREE.CylinderGeometry(cr.r * 0.88, cr.r * 1.08, cr.h, 9), cr.mat);
      rockSlab.position.set(cr.lx, cr.h * 0.5, cr.lz);
      g.add(rockSlab);
      if (this.map) {
        const rw = toWfWorld(cr.lx, cr.lz);
        this.map.addClimbableCylinder({
          x: rw.x,
          z: rw.z,
          radius: cr.r * 0.92,
          baseY: nd.y - 0.5,
          topY: nd.y + cr.h,
          label: 'Waterfall Basalt Boulder'
        });
      }
    }
    if (this.map) {
      for (const [lx, lz, r, h] of [
        [-18, 30, 5.2, 3.6],
        [18, 30, 5.6, 3.9]
      ]) {
        const bw = toWfWorld(lx, lz);
        this.map.addClimbableCylinder({
          x: bw.x,
          z: bw.z,
          radius: r,
          baseY: nd.y - 0.5,
          topY: nd.y + h,
          label: 'Waterfall Cliff Boulder'
        });
      }
    }

    const wfUniforms = {
      uTime: { value: 0 },
      uWaterTint: { value: new THREE.Color('#52b8cf') },
      uFoamTint: { value: new THREE.Color('#eefaff') }
    };
    const wfMat = new THREE.ShaderMaterial({
      vertexShader: WATERFALL_VERTEX,
      fragmentShader: WATERFALL_FRAGMENT,
      uniforms: wfUniforms,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.animatedWaterfalls.push(wfUniforms);

    const mainSheet = new THREE.Mesh(new THREE.PlaneGeometry(17, 46), wfMat);
    mainSheet.position.set(0, 23, 38.5);
    mainSheet.rotation.y = Math.PI;
    const upperSheet = new THREE.Mesh(new THREE.PlaneGeometry(13, 20), wfMat);
    upperSheet.position.set(1.5, 48, 42.5);
    upperSheet.rotation.y = Math.PI;
    const sideSheet = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 36), wfMat);
    sideSheet.position.set(-12.5, 18, 39.2);
    sideSheet.rotation.y = Math.PI;
    g.add(mainSheet, upperSheet, sideSheet);

    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(22, 28),
      new THREE.MeshStandardMaterial({
        color: '#2e808a',
        emissive: '#14444d',
        emissiveIntensity: 0.45,
        roughness: 0.16,
        metalness: 0.35
      })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.2, 27);
    g.add(pool);

    const mistCount = 65;
    const mistPositions = new Float32Array(mistCount * 3);
    for (let i = 0; i < mistCount; i++) {
      mistPositions[i * 3] = (Math.random() - 0.5) * 24;
      mistPositions[i * 3 + 1] = Math.random() * 14;
      mistPositions[i * 3 + 2] = 32 + (Math.random() - 0.5) * 8;
    }
    const mistGeo = new THREE.BufferGeometry();
    mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPositions, 3));
    const mist = new THREE.Points(
      mistGeo,
      new THREE.PointsMaterial({
        map: this.mistTexture,
        color: '#e5f7ff',
        size: 7.5,
        transparent: true,
        opacity: 0.42,
        depthWrite: false
      })
    );
    this.mistParticles = mist;
    g.add(mist);

    // Bilingual Marathi + English heritage lookout signboard at Sahyadri Waterfall!
    const wfSignTex = createSignTexture(
      'SAHYADRI WATERFALL',
      'MULSHI–TAMHINI GHAT · PUNE',
      '#174a57',
      nd.marathiName || 'सह्याद्री धबधबा'
    );
    const wfSignMat = new THREE.MeshBasicMaterial({ map: wfSignTex, color: '#e8ecee' });
    this.parkingSignMats.push(wfSignMat);
    const wfPostMat = new THREE.MeshStandardMaterial({ color: '#4d3a2c', roughness: 0.85 });
    const wfPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.4, 8), wfPostMat);
    wfPostL.position.set(-14.5, 2.2, 14);
    const wfPostR = wfPostL.clone();
    wfPostR.position.x = -7.5;
    const wfBoard = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.4, 0.24), wfSignMat);
    wfBoard.position.set(-11.0, 4.2, 14);
    g.add(wfPostL, wfPostR, wfBoard);

    this.root.add(g);
  }

  _buildGreenCafe(nd, isBotanicalOpposite) {
    const g = new THREE.Group();
    g.position.set(nd.x, nd.y, nd.z);

    const brickMat = new THREE.MeshStandardMaterial({
      color: isBotanicalOpposite ? '#c9d6c8' : '#a85a43',
      roughness: 0.85
    });
    const glassGlow = this.landmarkGlassMat;

    const body = new THREE.Mesh(new THREE.BoxGeometry(16, 5.6, 11), brickMat);
    body.position.set(24, 2.8, -14);
    const windowPanel = new THREE.Mesh(new THREE.PlaneGeometry(13.2, 3.6), glassGlow);
    windowPanel.position.set(24, 2.9, -8.42);
    const roof = new THREE.Mesh(
      isBotanicalOpposite
        ? new THREE.CylinderGeometry(5.6, 5.6, 16, 12, 1, false, 0, Math.PI)
        : new THREE.BoxGeometry(18, 0.7, 13),
      new THREE.MeshStandardMaterial({
        color: isBotanicalOpposite ? '#9ec9ba' : '#3d4c3e',
        roughness: isBotanicalOpposite ? 0.25 : 0.85,
        transparent: isBotanicalOpposite,
        opacity: isBotanicalOpposite ? 0.78 : 1.0
      })
    );
    if (isBotanicalOpposite) {
      roof.rotation.z = Math.PI / 2;
      roof.position.set(24, 5.6, -14);
    } else {
      roof.position.set(24, 5.9, -14);
    }

    for (let i = 0; i < 14; i++) {
      const t = i / 13;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.19, 6, 6), this.warmLightMat);
      bulb.position.set(14 + t * 20, 5.2 - Math.sin(t * Math.PI) * 0.7, -6 + Math.sin(i) * 2.5);
      g.add(bulb);
    }

    const title = isBotanicalOpposite ? 'GLASSHOUSE BOTANICAL' : 'BANYAN COURTYARD CAFE';
    const sub = isBotanicalOpposite ? 'GREEN NEIGHBORHOOD · FAR SIDE' : 'GREEN NEIGHBORHOOD · NEARBY';
    const marathi = nd.marathiName || (isBotanicalOpposite ? 'वनस्पती काचघर कॅफे' : 'वड अंगण कॅफे');
    const signTex = createSignTexture(title, sub, '#244a38', marathi);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 2.6, 0.25),
      new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: '#ffebb8', emissiveIntensity: 0.42 })
    );
    sign.position.set(24, 7.8, -8.4);

    // Outdoor raised stone patio & garden seating ledge right outside the cafe (climbable!)
    const patioMat = new THREE.MeshStandardMaterial({ color: '#9c9282', roughness: 0.88 });
    const patio = new THREE.Mesh(new THREE.BoxGeometry(18, 0.62, 6.2), patioMat);
    patio.position.set(24, 0.31, -5.2);
    const gardenWall = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.32, 5.2), brickMat);
    gardenWall.position.set(14.0, 0.66, -11.4);

    g.add(body, windowPanel, roof, sign, patio, gardenWall);
    this.root.add(g);

    if (this.map) {
      this.map.addClimbableBox({
        x: nd.x + 24,
        z: nd.z - 5.2,
        halfW: 9.0,
        halfL: 3.1,
        baseY: nd.y,
        topY: nd.y + 0.62,
        label: 'Cafe Patio Deck'
      });
      this.map.addClimbableBox({
        x: nd.x + 14.0,
        z: nd.z - 11.4,
        halfW: 1.3,
        halfL: 2.6,
        baseY: nd.y,
        topY: nd.y + 1.32,
        label: 'Cafe Garden Wall'
      });
      this.map.addClimbableBox({
        x: nd.x + 24,
        z: nd.z - 14,
        halfW: 8.1,
        halfL: 5.6,
        baseY: nd.y,
        topY: nd.y + 6.25,
        label: 'Cafe Building',
        climbable: false
      });
    }
  }

  _buildLocalHillOverlook(nd) {
    // Iconic Peshwa-Era Parvati Temple (श्री पार्वती मंदिर) atop Pune's City Hill!
    const g = new THREE.Group();
    g.position.set(nd.x, nd.y, nd.z);

    // Anti-glare authentic Deccan basalt, warm ochre stucco, satin brass & sacred saffron materials
    const basaltMat = new THREE.MeshStandardMaterial({ color: '#6b655f', roughness: 0.9, metalness: 0.04 });
    const stonePlinthMat = new THREE.MeshStandardMaterial({ color: '#8d8376', roughness: 0.88, metalness: 0.03 });
    const shikharaMat = new THREE.MeshStandardMaterial({ color: '#d6a46c', roughness: 0.78, metalness: 0.05 });
    const stuccoTrimMat = new THREE.MeshStandardMaterial({ color: '#ebe0cc', roughness: 0.82, metalness: 0.03 });
    const brassMat = new THREE.MeshStandardMaterial({ color: '#cfa042', roughness: 0.48, metalness: 0.32 });
    const darkBasaltMat = new THREE.MeshStandardMaterial({ color: '#262426', roughness: 0.62, metalness: 0.12 });
    const velvetMat = new THREE.MeshStandardMaterial({ color: '#8a1e24', roughness: 0.88, metalness: 0.02 });
    const saffronMat = new THREE.MeshStandardMaterial({
      color: '#e86820',
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide
    });
    const parvatiRobeMat = new THREE.MeshStandardMaterial({ color: '#b82534', roughness: 0.76, metalness: 0.05 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#e8b98c', roughness: 0.68, metalness: 0.04 });
    const leavesMat = new THREE.MeshStandardMaterial({ color: '#3b7338', roughness: 0.86, metalness: 0.02 });

    // 1. Broad Stone Courtyard Terrace (26m x 24m, local z = -39..-15, topY = +1.0m, climbable!)
    const courtyard = new THREE.Mesh(new THREE.BoxGeometry(26, 1.4, 24), stonePlinthMat);
    courtyard.position.set(0, 0.3, -27);
    g.add(courtyard);

    // 3 Wide South-Facing Peshwa Approach Steps welcoming visitors walking North from parking!
    const stepSpecs = [
      { z: -12.6, topY: 0.34, h: 0.74 },
      { z: -13.5, topY: 0.67, h: 1.07 },
      { z: -14.4, topY: 1.0, h: 1.4 }
    ];
    for (const st of stepSpecs) {
      const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(9.2, st.h, 0.96), basaltMat);
      stepMesh.position.set(0, st.topY - st.h * 0.5, st.z);
      g.add(stepMesh);
      if (this.map) {
        this.map.addClimbableBox({
          x: nd.x,
          z: nd.z + st.z,
          halfW: 4.65,
          halfL: 0.55,
          baseY: nd.y - 0.5,
          topY: nd.y + st.topY,
          label: 'Parvati Temple Step'
        });
      }
    }

    // Register Courtyard Terrace + Sabhamandap Floor as climbable!
    if (this.map) {
      this.map.addClimbableBox({
        x: nd.x,
        z: nd.z - 27,
        halfW: 13.0,
        halfL: 12.0,
        baseY: nd.y - 0.5,
        topY: nd.y + 1.0,
        label: 'Parvati Temple Courtyard'
      });
    }

    // Low perimeter stone parapet walls on East, West, North & South-flanks of courtyard
    const parapetSLeft = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.95, 0.55), basaltMat);
    parapetSLeft.position.set(-8.8, 1.45, -15.2);
    const parapetSRight = parapetSLeft.clone();
    parapetSRight.position.x = 8.8;
    const parapetW = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.95, 23.6), basaltMat);
    parapetW.position.set(-12.75, 1.45, -27);
    const parapetE = parapetW.clone();
    parapetE.position.x = 12.75;
    const parapetN = new THREE.Mesh(new THREE.BoxGeometry(25.6, 0.95, 0.55), basaltMat);
    parapetN.position.set(0, 1.45, -38.75);
    g.add(parapetSLeft, parapetSRight, parapetW, parapetE, parapetN);

    // 2. Grand Heritage Entrance Archway (Toran Gate) + Bilingual Marathi/English Signboard
    for (const sx of [-4.6, 4.6]) {
      const gatePillar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 5.4, 0.9), basaltMat);
      gatePillar.position.set(sx, 3.7, -15.3);
      const gateCap = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.35, 1.15), stuccoTrimMat);
      gateCap.position.set(sx, 6.45, -15.3);
      const gateFinial = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), brassMat);
      gateFinial.position.set(sx, 6.82, -15.3);
      g.add(gatePillar, gateCap, gateFinial);
      if (this.map) {
        this.map.addClimbableBox({
          x: nd.x + sx,
          z: nd.z - 15.3,
          halfW: 0.52,
          halfL: 0.52,
          baseY: nd.y + 0.9,
          topY: nd.y + 6.6,
          label: 'Parvati Gate Pillar',
          climbable: false
        });
      }
    }
    const gateBeam = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.65, 1.0), shikharaMat);
    gateBeam.position.set(0, 6.3, -15.3);
    g.add(gateBeam);

    const signTex = createSignTexture(
      'PARVATI TEMPLE',
      'CITY HILL · PUNE · PRESS Q TO PRAY',
      '#5b2416',
      nd.marathiName || 'श्री पार्वती मंदिर · शहर दृश्य'
    );
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(8.6, 2.25, 0.24),
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: '#ffd596',
        emissiveIntensity: 0.34,
        roughness: 0.72
      })
    );
    sign.position.set(0, 5.2, -15.05);
    g.add(sign);

    // 3. Elevated Sabhamandap (Open Pillared Prayer Hall: local z = -27.2..-19.2, topY = +1.35m)
    const mandapBase = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.38, 16.2), basaltMat);
    mandapBase.position.set(0, 1.16, -26.8);
    g.add(mandapBase);
    if (this.map) {
      this.map.addClimbableBox({
        x: nd.x,
        z: nd.z - 26.8,
        halfW: 6.1,
        halfL: 8.1,
        baseY: nd.y + 0.8,
        topY: nd.y + 1.35,
        label: 'Parvati Sabhamandap Floor'
      });
    }

    // Sacred crimson-and-gold prayer carpet runner leading straight toward the inner sanctum
    const carpet = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.03, 8.8), velvetMat);
    carpet.position.set(0, 1.365, -23.6);
    const carpetBorderL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 8.8), brassMat);
    carpetBorderL.position.set(-1.26, 1.368, -23.6);
    const carpetBorderR = carpetBorderL.clone();
    carpetBorderR.position.x = 1.26;
    g.add(carpet, carpetBorderL, carpetBorderR);

    // 8 Carved Peshwa Stone Pillars framing the open Sabhamandap (wide open central nave!)
    const mandapPillarCoords = [
      [-5.1, -19.6], [5.1, -19.6],
      [-5.1, -23.2], [5.1, -23.2],
      [-5.1, -26.8], [5.1, -26.8],
      [-2.1, -19.6], [2.1, -19.6]
    ];
    for (const [px, pz] of mandapPillarCoords) {
      const pBase = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.48, 0.76), basaltMat);
      pBase.position.set(px, 1.58, pz);
      const pShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.31, 3.8, 8), stonePlinthMat);
      pShaft.position.set(px, 3.7, pz);
      const pCap = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.34, 0.84), stuccoTrimMat);
      pCap.position.set(px, 5.66, pz);
      g.add(pBase, pShaft, pCap);
      if (this.map) {
        this.map.addClimbableCylinder({
          x: nd.x + px,
          z: nd.z + pz,
          radius: 0.42,
          baseY: nd.y + 1.2,
          topY: nd.y + 6.0,
          label: 'Temple Pillar',
          climbable: false
        });
      }
    }

    // Sabhamandap Roof Slab & Stepped Maratha Cornice
    const mandapRoof = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.56, 9.2), stuccoTrimMat);
    mandapRoof.position.set(0, 6.08, -23.3);
    const mandapEaves = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.24, 9.8), shikharaMat);
    mandapEaves.position.set(0, 6.45, -23.3);
    g.add(mandapRoof, mandapEaves);

    // Hanging Brass Temple Bell (Ghanta) right in front of the Garbhagriha sanctum arch — swings when praying!
    this.parvatiBellPivot = new THREE.Group();
    this.parvatiBellPivot.position.set(0, 5.78, -26.1);
    const bellChain = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.92, 8), brassMat);
    bellChain.position.y = -0.46;
    const bellCrown = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), brassMat);
    bellCrown.position.y = -0.94;
    const bellBody = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.31, 0.48, 16), brassMat);
    bellBody.position.y = -1.2;
    const bellRim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 8, 18), brassMat);
    bellRim.rotation.x = Math.PI / 2;
    bellRim.position.y = -1.44;
    const bellClapper = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), darkBasaltMat);
    bellClapper.position.y = -1.5;
    this.parvatiBellPivot.add(bellChain, bellCrown, bellBody, bellRim, bellClapper);
    g.add(this.parvatiBellPivot);

    // Pair of welcoming stone step lanterns flanking the front approach stairs
    for (const sx of [-4.95, 4.95]) {
      const sPost = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.15, 0.65), basaltMat);
      sPost.position.set(sx, 0.58, -12.9);
      const sDiya = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), this.warmLightMat);
      sDiya.position.set(sx, 1.28, -12.9);
      g.add(sPost, sDiya);
    }

    // 4. Garbhagriha (Inner Sanctum: local z = -34.6..-27.8, solid walls on W/E/N, open shrine arch on S!)
    const wallW = new THREE.Mesh(new THREE.BoxGeometry(0.72, 4.65, 7.2), basaltMat);
    wallW.position.set(-4.2, 3.66, -31.2);
    const wallE = wallW.clone();
    wallE.position.x = 4.2;
    const wallN = new THREE.Mesh(new THREE.BoxGeometry(9.1, 4.65, 0.72), basaltMat);
    wallN.position.set(0, 3.66, -34.5);
    // Front sanctum entrance cheek walls flanking the 4.2m wide open sacred archway
    const wallSL = new THREE.Mesh(new THREE.BoxGeometry(2.3, 4.65, 0.62), basaltMat);
    wallSL.position.set(-3.15, 3.66, -27.8);
    const wallSR = wallSL.clone();
    wallSR.position.x = 3.15;
    const sanctumArchTop = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.1, 0.68), shikharaMat);
    sanctumArchTop.position.set(0, 5.42, -27.8);
    const garbhRoof = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.65, 7.8), stuccoTrimMat);
    garbhRoof.position.set(0, 6.22, -31.2);
    g.add(wallW, wallE, wallN, wallSL, wallSR, sanctumArchTop, garbhRoof);

    if (this.map) {
      this.map.addClimbableBox({ x: nd.x - 4.2, z: nd.z - 31.2, halfW: 0.45, halfL: 3.7, baseY: nd.y + 1.1, topY: nd.y + 6.4, label: 'Sanctum Wall', climbable: false });
      this.map.addClimbableBox({ x: nd.x + 4.2, z: nd.z - 31.2, halfW: 0.45, halfL: 3.7, baseY: nd.y + 1.1, topY: nd.y + 6.4, label: 'Sanctum Wall', climbable: false });
      this.map.addClimbableBox({ x: nd.x, z: nd.z - 34.5, halfW: 4.6, halfL: 0.48, baseY: nd.y + 1.1, topY: nd.y + 6.4, label: 'Sanctum Back Wall', climbable: false });
      this.map.addClimbableBox({ x: nd.x - 3.15, z: nd.z - 27.8, halfW: 1.2, halfL: 0.4, baseY: nd.y + 1.1, topY: nd.y + 6.4, label: 'Sanctum Front Wall', climbable: false });
      this.map.addClimbableBox({ x: nd.x + 3.15, z: nd.z - 27.8, halfW: 1.2, halfL: 0.4, baseY: nd.y + 1.1, topY: nd.y + 6.4, label: 'Sanctum Front Wall', climbable: false });
    }

    // 5. Sacred Altar & Deities inside Garbhagriha (Shivalinga + Devi Parvati + Lord Ganesha + Brass Samai Lamps!)
    const altar = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.85, 2.5), stonePlinthMat);
    altar.position.set(0, 1.78, -32.4);
    const altarCloth = new THREE.Mesh(new THREE.BoxGeometry(5.68, 0.14, 2.58), velvetMat);
    altarCloth.position.set(0, 2.22, -32.4);
    g.add(altar, altarCloth);

    if (this.map) {
      this.map.addClimbableBox({
        x: nd.x,
        z: nd.z - 32.4,
        halfW: 2.9,
        halfL: 1.35,
        baseY: nd.y + 1.2,
        topY: nd.y + 3.5,
        label: 'Parvati Temple Altar',
        climbable: false
      });
    }

    // Center: Black Basalt Shivalinga on Yonipeeth with Brass Arch Canopy
    const yoniBase = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.68, 0.24, 16), darkBasaltMat);
    yoniBase.position.set(0, 2.41, -32.1);
    const linga = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.44, 8, 14), darkBasaltMat);
    linga.position.set(0, 2.82, -32.1);
    const brassArch = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.055, 8, 22, Math.PI), brassMat);
    brassArch.position.set(0, 2.86, -32.25);
    g.add(yoniBase, linga, brassArch);

    // Left of center: Goddess Parvati Devi Murti in crimson-gold attire & crown
    const parvatiGroup = new THREE.Group();
    parvatiGroup.position.set(-1.55, 2.29, -32.45);
    const pPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.18, 14), brassMat);
    pPedestal.position.y = 0.09;
    const pBody = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.92, 12), parvatiRobeMat);
    pBody.position.y = 0.62;
    const pHead = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), skinMat);
    pHead.position.y = 1.15;
    const pCrown = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.3, 10), brassMat);
    pCrown.position.y = 1.4;
    const pHalo = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.032, 8, 18), brassMat);
    pHalo.position.set(0, 1.16, -0.14);
    parvatiGroup.add(pPedestal, pBody, pHead, pCrown, pHalo);
    g.add(parvatiGroup);

    // Right of center: Lord Ganesha (Ganpati) Murti in saffron dhoti & golden crown
    const ganeshGroup = new THREE.Group();
    ganeshGroup.position.set(1.55, 2.29, -32.45);
    const gPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.18, 14), brassMat);
    gPedestal.position.y = 0.09;
    const gLegs = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.11, 8, 14), saffronMat);
    gLegs.rotation.x = Math.PI / 2;
    gLegs.position.y = 0.28;
    const gBelly = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 10), skinMat);
    gBelly.position.y = 0.56;
    const gHead = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), skinMat);
    gHead.position.y = 0.94;
    const gTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.035, 0.26, 8), skinMat);
    gTrunk.position.set(0.03, 0.82, 0.17);
    gTrunk.rotation.x = 0.35;
    const gCrown = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 10), brassMat);
    gCrown.position.y = 1.22;
    const gHalo = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.032, 8, 18), brassMat);
    gHalo.position.set(0, 0.96, -0.14);
    ganeshGroup.add(gPedestal, gLegs, gBelly, gHead, gTrunk, gCrown, gHalo);
    g.add(ganeshGroup);

    // Pair of Traditional Tall Brass Samai Oil Lamps flanking the Sanctum Entrance
    for (const lx of [-2.4, 2.4]) {
      const samaiBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.16, 12), brassMat);
      samaiBase.position.set(lx, 1.43, -30.1);
      const samaiStem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 1.55, 10), brassMat);
      samaiStem.position.set(lx, 2.22, -30.1);
      const samaiBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.14, 0.14, 12), brassMat);
      samaiBowl.position.set(lx, 3.04, -30.1);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 8), this.warmLightMat);
      flame.position.set(lx, 3.24, -30.1);
      g.add(samaiBase, samaiStem, samaiBowl, flame);
    }

    // Warm Sanctum Interior PointLight (glows softly all day/night, swells warmly during prayer!)
    this.parvatiPrayerLight = new THREE.PointLight('#ffbd66', 2.2, 24, 1.5);
    this.parvatiPrayerLight.position.set(0, 3.8, -30.2);
    g.add(this.parvatiPrayerLight);

    // 6. Iconic Tiered Maratha-Nagara Shikhara Spire + Golden Kalash + Waving Saffron Bhagwa Flag!
    const shikharaTiers = [
      { w: 7.4, h: 1.9, y: 7.45, mat: shikharaMat },
      { w: 5.8, h: 1.75, y: 9.25, mat: stuccoTrimMat },
      { w: 4.3, h: 1.65, y: 10.9, mat: shikharaMat },
      { w: 2.9, h: 1.45, y: 12.4, mat: stuccoTrimMat }
    ];
    for (const tier of shikharaTiers) {
      const block = new THREE.Mesh(new THREE.BoxGeometry(tier.w, tier.h, tier.w * 0.88), tier.mat);
      block.position.set(0, tier.y, -31.2);
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(tier.w + 0.42, 0.22, tier.w * 0.88 + 0.42), shikharaMat);
      cornice.position.set(0, tier.y + tier.h * 0.5, -31.2);
      g.add(block, cornice);
    }
    const shikharaDome = new THREE.Mesh(new THREE.SphereGeometry(1.55, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), shikharaMat);
    shikharaDome.position.set(0, 13.15, -31.2);
    const amalaka = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.36, 14), brassMat);
    amalaka.position.set(0, 14.78, -31.2);
    const kalashPot = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 10), brassMat);
    kalashPot.position.set(0, 15.32, -31.2);
    const kalashSpire = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.88, 10), brassMat);
    kalashSpire.position.set(0, 16.08, -31.2);
    g.add(shikharaDome, amalaka, kalashPot, kalashSpire);

    // Traditional Maratha Bhagwa (Saffron) Temple Flag fluttering atop the Shikhara
    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 3.2, 8), brassMat);
    flagPole.position.set(0.32, 16.8, -31.2);
    const flagShape = new THREE.Shape();
    flagShape.moveTo(0, 0);
    flagShape.lineTo(2.4, -0.42);
    flagShape.lineTo(0, -1.05);
    flagShape.closePath();
    this.parvatiFlagMesh = new THREE.Mesh(new THREE.ShapeGeometry(flagShape), saffronMat);
    this.parvatiFlagMesh.position.set(0.35, 18.25, -31.2);
    g.add(flagPole, this.parvatiFlagMesh);

    // 7. Traditional Pune Deepmal (Tapered Stone Lamp Pillar) on SW Courtyard Corner
    const deepmalX = -9.6;
    const deepmalZ = -19.2;
    const dmPlinth = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.65, 2.1), basaltMat);
    dmPlinth.position.set(deepmalX, 1.32, deepmalZ);
    const dmShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.78, 5.6, 12), stonePlinthMat);
    dmShaft.position.set(deepmalX, 4.4, deepmalZ);
    const dmCrown = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 8), shikharaMat);
    dmCrown.position.set(deepmalX, 7.35, deepmalZ);
    g.add(dmPlinth, dmShaft, dmCrown);
    for (let ring = 0; ring < 4; ring++) {
      const ry = 2.4 + ring * 1.15;
      const rad = 0.78 - ring * 0.09;
      for (let d = 0; d < 6; d++) {
        const ang = (d / 6) * Math.PI * 2 + ring * 0.5;
        const diya = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), this.warmLightMat);
        diya.position.set(deepmalX + Math.cos(ang) * rad, ry, deepmalZ + Math.sin(ang) * rad);
        g.add(diya);
      }
    }
    if (this.map) {
      this.map.addClimbableCylinder({
        x: nd.x + deepmalX,
        z: nd.z + deepmalZ,
        radius: 1.05,
        baseY: nd.y + 0.9,
        topY: nd.y + 7.5,
        label: 'Deepmal Lamp Tower',
        climbable: false
      });
    }

    // 8. Sacred Tulsi Vrindavan Planter on SE Courtyard Corner
    const tulsiX = 9.6;
    const tulsiZ = -19.2;
    const tulsiBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.15, 1.5), stuccoTrimMat);
    tulsiBase.position.set(tulsiX, 1.56, tulsiZ);
    const tulsiBush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 1), leavesMat);
    tulsiBush.position.set(tulsiX, 2.48, tulsiZ);
    g.add(tulsiBase, tulsiBush);
    if (this.map) {
      this.map.addClimbableBox({
        x: nd.x + tulsiX,
        z: nd.z + tulsiZ,
        halfW: 0.8,
        halfL: 0.8,
        baseY: nd.y + 0.9,
        topY: nd.y + 2.9,
        label: 'Tulsi Vrindavan',
        climbable: false
      });
    }

    // 9. Floating Golden Aarti / Prayer Blessing Sparkles (appear & rise gently when praying!)
    const pCount = 48;
    const pArr = new Float32Array(pCount * 3);
    const pBase = new Float32Array(pCount * 3);
    const pRand = mulberry32(411009);
    for (let i = 0; i < pCount; i++) {
      const rx = (pRand() - 0.5) * 6.4;
      const ry = 1.6 + pRand() * 3.4;
      const rz = -31.8 + pRand() * 6.8;
      pArr[i * 3] = rx;
      pArr[i * 3 + 1] = ry;
      pArr[i * 3 + 2] = rz;
      pBase[i * 3] = rx;
      pBase[i * 3 + 1] = ry;
      pBase[i * 3 + 2] = rz;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
    const pMat = new THREE.PointsMaterial({
      map: this.glowDiscTexture,
      color: '#ffd980',
      size: 0.65,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.parvatiPrayerParticles = new THREE.Points(pGeo, pMat);
    this.parvatiPrayerParticles.visible = false;
    this.parvatiPrayerBasePos = pBase;
    g.add(this.parvatiPrayerParticles);

    // Interactive Prayer Shrine Anchor (registered in unified Q interactables too!)
    this.parvatiShrine = {
      x: nd.x,
      y: nd.y + 1.35,
      z: nd.z - 32.1,
      centerX: nd.x,
      centerZ: nd.z - 25.0,
      standX: nd.x,
      standZ: nd.z - 23.6,
      radius: 17.5,
      name: 'Parvati Temple',
      marathiName: 'श्री पार्वती मंदिर'
    };
    this.allInteractables.push({
      id: 'parvati_temple',
      kind: 'pray',
      label: 'Parvati Temple (श्री पार्वती मंदिर)',
      verb: 'pray at Parvati Temple (श्री पार्वती मंदिर)',
      buttonLabel: 'Pray at Temple (Q)',
      x: nd.x,
      y: nd.y + 1.35,
      z: nd.z - 25.0,
      targetX: nd.x,
      targetZ: nd.z - 32.1,
      radius: 17.5
    });

    this.root.add(g);
  }

  triggerTemplePrayer() {
    this.parvatiPrayerTimer = 4.2;
    if (this.parvatiPrayerParticles && this.parvatiPrayerBasePos) {
      const posAttr = this.parvatiPrayerParticles.geometry.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        posAttr.setXYZ(
          i,
          this.parvatiPrayerBasePos[i * 3],
          this.parvatiPrayerBasePos[i * 3 + 1],
          this.parvatiPrayerBasePos[i * 3 + 2]
        );
      }
      posAttr.needsUpdate = true;
      this.parvatiPrayerParticles.visible = true;
    }
  }

  _activateInteractable(it) {
    if (!it) return;
    if (!this.interactables.includes(it)) this.interactables.push(it);
    if (!it.pickMesh) {
      let sx = 1.0, sy = 1.1, sz = 1.0, yOff = 0.58;
      if (it.kind === 'toggle_door') { sx = 1.25; sy = 2.38; sz = 1.5; yOff = 1.18; }
      else if (it.kind === 'toggle_window') { sx = 0.85; sy = 1.75; sz = 2.75; yOff = 1.7; }
      else if (it.kind === 'lie_bed') { sx = 2.15; sy = 1.05; sz = 2.35; yOff = 0.56; }
      else if (it.kind === 'sit_couch') { sx = 3.1; sy = 1.12; sz = 1.55; yOff = 0.56; }
      else if (it.kind === 'sit_bench') { sx = 2.2; sy = 1.05; sz = 1.1; yOff = 0.54; }
      else if (it.kind === 'sit_chair') { sx = 0.95; sy = 1.12; sz = 0.95; yOff = 0.56; }
      else if (it.kind === 'toggle_light') {
        if (it.lightId === 'table_lamp') { sx = 0.62; sy = 0.78; sz = 0.62; yOff = 0.78; }
        else { sx = 0.56; sy = 0.68; sz = 0.56; yOff = 1.28; }
      } else if (it.kind === 'pray') { sx = 6.2; sy = 4.6; sz = 6.2; yOff = 2.3; }

      const pickMesh = new THREE.Mesh(this._sharedPickUnitBox, this._sharedPickMat);
      pickMesh.position.set(it.x, it.y + yOff, it.z);
      pickMesh.scale.set(sx, sy, sz);
      pickMesh.userData.interactableId = it.id;
      pickMesh.userData.interactable = it;
      pickMesh.userData.pickSize = [sx, sy, sz, yOff];
      it.pickMesh = pickMesh;
    }
    if (it.pickMesh.parent !== this.root) this.root.add(it.pickMesh);
    if (!this.interactablePickMeshes.includes(it.pickMesh)) this.interactablePickMeshes.push(it.pickMesh);
  }

  _deactivateInteractable(it) {
    if (!it) return;
    const idx = this.interactables.indexOf(it);
    if (idx >= 0) this.interactables.splice(idx, 1);
    if (it.pickMesh) {
      if (it.pickMesh.parent === this.root) this.root.remove(it.pickMesh);
      const pIdx = this.interactablePickMeshes.indexOf(it.pickMesh);
      if (pIdx >= 0) this.interactablePickMeshes.splice(pIdx, 1);
    }
  }

  // Tier-1 Interaction Component System: every outdoor interactable activates its pick hitbox & Q trigger ONLY in Tier 1!
  _buildInteractablePickSystem() {
    this.interactables = [];
    this.interactablePickMeshes = [];

    for (const it of this.allInteractables) {
      if (this.multiRes) {
        this.multiRes.register({
          id: `interact_${it.id}`,
          kind: 'interactable',
          x: it.x,
          y: it.y,
          z: it.z,
          radius: 1.0,
          hasInteraction: true,
          t1Radius: Math.max(8.5, it.radius + 1.2),
          t2Radius: 18,
          t3Radius: 18,
          t4Radius: 18,
          onEnableInteraction: () => this._activateInteractable(it),
          onDisableInteraction: () => this._deactivateInteractable(it)
        });
      } else {
        this._activateInteractable(it);
      }
    }

    // Reusable 3D selection highlight wireframe box for hovered / mouse-selected nearby object
    const edgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.04, 1.04, 1.04));
    this.interactHighlightMat = new THREE.LineBasicMaterial({
      color: '#6fffe9',
      transparent: true,
      opacity: 0.9
    });
    this.interactHighlightBox = new THREE.LineSegments(edgesGeo, this.interactHighlightMat);
    this.interactHighlightBox.visible = false;
    this.root.add(this.interactHighlightBox);
  }

  // Strictly raycast ONLY nearby interactable objects (distant objects cannot be selected!)
  pickNearbyInteractable(raycaster, walkerPos) {
    if (!walkerPos || !this.interactablePickMeshes?.length) return null;
    const nearbyMeshes = [];
    for (let i = 0; i < this.interactablePickMeshes.length; i++) {
      const m = this.interactablePickMeshes[i];
      const it = m.userData.interactable;
      if (!it) continue;
      if (Math.abs(walkerPos.y - it.y) > 2.6) continue;
      const d = Math.hypot(walkerPos.x - it.x, walkerPos.z - it.z);
      if (d <= it.radius + 1.15) nearbyMeshes.push(m);
    }
    if (!nearbyMeshes.length) return null;
    const hits = raycaster.intersectObjects(nearbyMeshes, false);
    if (!hits.length) return null;
    return hits[0].object.userData.interactable || null;
  }

  setInteractHighlight(interactable, isLockedSelected = false) {
    if (!this.interactHighlightBox) return;
    if (!interactable || !interactable.pickMesh) {
      this.interactHighlightBox.visible = false;
      return;
    }
    const [sx, sy, sz, yOff] = interactable.pickMesh.userData.pickSize;
    this.interactHighlightBox.visible = true;
    this.interactHighlightBox.position.set(interactable.x, interactable.y + yOff, interactable.z);
    this.interactHighlightBox.scale.set(sx, sy, sz);
    this.interactHighlightMat.color.set(isLockedSelected ? '#ffd166' : '#6fffe9');
  }

  // 8. Live 3D Glowing GPS Route Ribbon floating subtly on the asphalt
  _init3DGpsRibbon() {
    this.gpsMat = new THREE.MeshBasicMaterial({
      color: '#6fffe9',
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false
    });
  }

  updateGpsRibbon(points, visible = true) {
    if (this.gpsLineMesh) {
      this.root.remove(this.gpsLineMesh);
      this.gpsLineMesh.geometry.dispose();
      this.gpsLineMesh = null;
    }
    if (!visible || !points || points.length < 2) return;

    const positions = [];
    const indices = [];
    const halfW = 0.45;
    const up = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(points.length - 1, i + 1)];
      const dir = new THREE.Vector3().subVectors(next, prev);
      dir.y = 0;
      if (dir.lengthSq() < 1e-4) dir.set(0, 0, -1);
      dir.normalize();
      const right = new THREE.Vector3().crossVectors(dir, up).normalize();

      const l = p.clone().addScaledVector(right, -halfW);
      const r = p.clone().addScaledVector(right, halfW);
      positions.push(l.x, p.y + 0.18, l.z, r.x, p.y + 0.18, r.z);

      if (i < points.length - 1) {
        const idx = i * 2;
        indices.push(idx, idx + 1, idx + 2, idx + 1, idx + 3, idx + 2);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    this.gpsLineMesh = new THREE.Mesh(geo, this.gpsMat);
    this.root.add(this.gpsLineMesh);
  }

  applyTiming(timingId, skyEnvMap = null) {
    const cfg = TIMINGS[timingId].lights;
    // Single authoritative city light distribution function!
    const dist = getCityLightDistribution(timingId);

    this.lastCityLightStats = this.buildingSystem.applyTiming(timingId, skyEnvMap);

    const on = dist.streetlightsOn;
    const streetProfile =
      !on
        ? { bulbHex: '#737982', poolColor: '#ffd48a', poolOpacity: 0, haloOpacity: 0, hazeOpacity: 0, intensity: 0, distance: 72 }
        : timingId === 'late_night'
          ? { bulbHex: '#fff0c2', poolColor: '#ffd285', poolOpacity: 0.48, haloOpacity: 0.48, hazeOpacity: 0.16, intensity: 66, distance: 92 }
          : timingId === 'dusk'
            ? { bulbHex: '#ffebb8', poolColor: '#ffcb7a', poolOpacity: 0.44, haloOpacity: 0.44, hazeOpacity: 0.13, intensity: 58, distance: 86 }
            : { bulbHex: '#ffecc0', poolColor: '#ffce80', poolOpacity: 0.42, haloOpacity: 0.42, hazeOpacity: 0.12, intensity: 54, distance: 84 };

    this.streetlightsVisibleNow = on;
    this.streetLightIntensity = streetProfile.intensity;
    this.lampBulbMat.color.set(streetProfile.bulbHex);
    for (const pm of this.activeLampPoolMeshes) pm.visible = on;
    for (const hp of this.activeLampHaloPoints) hp.visible = on;
    if (this.highwayScatterPoints) this.highwayScatterPoints.visible = on;
    this.lampPoolMat.opacity = streetProfile.poolOpacity;
    this.lampPoolMat.color.set(streetProfile.poolColor);
    this.lampHaloMat.opacity = streetProfile.haloOpacity;
    this.lampHaloMat.color.set(streetProfile.poolColor);
    this.highwayScatterMat.opacity = streetProfile.hazeOpacity;
    for (const pl of this.streetPointLights) {
      pl.color.set(streetProfile.poolColor);
      pl.intensity = streetProfile.intensity;
      pl.distance = streetProfile.distance;
    }

    // Activate baked terrain highway/boulevard/city light scatter & moonlit hill ridge separation at night/dusk/dawn!
    if (this.terrainShaderUniforms) {
      if (!on) {
        this.terrainShaderUniforms.uNightScatterStrength.value = 0.0;
        this.terrainShaderUniforms.uRidgeLiftStrength.value = 0.0;
      } else if (timingId === 'late_night') {
        this.terrainShaderUniforms.uNightScatterStrength.value = 1.05;
        this.terrainShaderUniforms.uRidgeLiftColor.value.set('#223a66');
        this.terrainShaderUniforms.uRidgeLiftStrength.value = 0.14;
      } else if (timingId === 'dusk') {
        this.terrainShaderUniforms.uNightScatterStrength.value = 0.85;
        this.terrainShaderUniforms.uRidgeLiftColor.value.set('#463663');
        this.terrainShaderUniforms.uRidgeLiftStrength.value = 0.12;
      } else {
        this.terrainShaderUniforms.uNightScatterStrength.value = 0.82;
        this.terrainShaderUniforms.uRidgeLiftColor.value.set('#2c3c60');
        this.terrainShaderUniforms.uRidgeLiftStrength.value = 0.13;
      }
    }

    // High-mast Roundabout (Chauraha) Streetlights: strong wide golden scatter at Early Morning, Dusk & Late Night; OFF in daytime!
    const rbProfile =
      !on
        ? { intensity: 0, distance: 100, color: '#9aa3ad', lampHex: '#8f98a3', poolOpacity: 0, haloOpacity: 0 }
        : timingId === 'late_night'
          ? { intensity: 195, distance: 124, color: '#ffd994', lampHex: '#fff3ce', poolOpacity: 0.56, haloOpacity: 0.58 }
          : timingId === 'dusk'
            ? { intensity: 170, distance: 116, color: '#ffcb7a', lampHex: '#ffefc2', poolOpacity: 0.5, haloOpacity: 0.52 }
            : { intensity: 160, distance: 112, color: '#ffce82', lampHex: '#ffefc2', poolOpacity: 0.48, haloOpacity: 0.5 };

    this.roundaboutLightIntensity = rbProfile.intensity;
    this.roundaboutLampMat.color.set(rbProfile.lampHex);
    this.roundaboutPoolMat.opacity = rbProfile.poolOpacity;
    this.roundaboutHaloMat.opacity = rbProfile.haloOpacity;
    this.roundaboutHaloMat.color.set(rbProfile.color);
    for (const pool of this.activeRoundaboutPools) pool.visible = on;
    for (const halo of this.activeRoundaboutHalos) halo.visible = on;
    for (const pl of this.roundaboutLights) {
      pl.color.set(rbProfile.color);
      pl.intensity = rbProfile.intensity;
      pl.distance = rbProfile.distance;
    }
    // Calibrated gallery illumination on portraits & chowk plaques: crisp & razor-sharp with ZERO bloom blowout!
    const portraitTone = !on
      ? '#ebe6dc'
      : timingId === 'late_night'
        ? '#928a7c'
        : timingId === 'dusk'
          ? '#a39a8a'
          : '#aba292';
    const plaqueTone = !on
      ? '#ece6da'
      : timingId === 'late_night'
        ? '#9e9584'
        : '#afa696';
    this.lastPortraitTone = portraitTone;
    this.lastPlaqueTone = plaqueTone;
    for (const pm of this.roundaboutPortraitMats) pm.color.set(portraitTone);
    for (const qm of this.roundaboutPlaqueMats) qm.color.set(plaqueTone);

    // Destination parking lot illumination & P signboards (clear at night without bloom blowout!)
    const signTone = !on ? '#eae8e2' : timingId === 'late_night' ? '#a4b2c4' : '#b4c2d4';
    for (const sm of this.parkingSignMats) sm.color.set(signTone);
    this.parkingPoolMat.opacity = !on ? 0 : timingId === 'late_night' ? 0.62 : 0.52;
    for (const pp of this.parkingPoolMeshes) pp.visible = on;

    // Landmark fairy lights, lanterns, Lonavala cottage windows & glowing cafe/restaurant glass obey city light state
    this.lastLandmarkLightsOn = Boolean(dist.landmarkLightsOn);
    this.warmLightMat.color.set(dist.landmarkLightsOn ? '#ffd58a' : '#807a72');
    this.landmarkGlassMat.color.set(dist.landmarkLightsOn ? '#ffcf7a' : '#3a4654');
    for (const fl of this.sahyadriFlatLights) {
      this._applyFlatLightEntry(fl);
    }
    this.lonavalaWindowMat.color.set(
      !dist.landmarkLightsOn
        ? '#394a59'
        : timingId === 'late_night'
          ? '#d69e54'
          : '#f5be6e'
    );
    // Harmonize Lonavala twin alpine mountain lake water color across all 6 timings!
    if (this.lakeWaterMat) {
      if (timingId === 'late_night') this.lakeWaterMat.color.set('#14283b');
      else if (timingId === 'early_morning') this.lakeWaterMat.color.set('#1f384d');
      else if (timingId === 'dusk') this.lakeWaterMat.color.set('#3d4261');
      else if (timingId === 'pre_evening') this.lakeWaterMat.color.set('#4c6b78');
      else this.lakeWaterMat.color.set('#2c7688');
    }

    if (this.distantRidgeMat) {
      const ridgeMul = timingId === 'late_night' ? 1.24 : timingId === 'early_morning' ? 1.12 : 0.85;
      this.distantRidgeMat.color.set(TIMINGS[timingId].fog.color).multiplyScalar(ridgeMul);
    }

    if (this.treeSystem) {
      this.treeSystem.applyTiming(timingId);
    }

    for (const wf of this.animatedWaterfalls) {
      if (timingId === 'late_night' || timingId === 'early_morning') {
        wf.uWaterTint.value.set('#2b5c78');
        wf.uFoamTint.value.set('#9ec6de');
      } else if (timingId === 'dusk') {
        wf.uWaterTint.value.set('#5a5b88');
        wf.uFoamTint.value.set('#e8c4d4');
      } else if (timingId === 'pre_evening') {
        wf.uWaterTint.value.set('#588ea0');
        wf.uFoamTint.value.set('#ffe5c4');
      } else {
        wf.uWaterTint.value.set('#46a8bd');
        wf.uFoamTint.value.set('#edfaff');
      }
    }
  }

  update(dt, elapsed, activeTargetId, showAllDestinationRings = false, focusPos = null) {
    for (const wf of this.animatedWaterfalls) wf.uTime.value = elapsed;

    if (this.mistParticles) {
      const posAttr = this.mistParticles.geometry.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        let y = posAttr.getY(i) + dt * 2.1;
        if (y > 14) y = 0.2;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
    }

    // Dynamically assign real-time high-mast PointLights to the 4 nearest roundabouts around the player/camera!
    if (focusPos && this.roundaboutLights.length && this.map?.roundabouts?.length) {
      const sorted = this.map.roundabouts
        .map((rb) => ({
          rb,
          dSq: (rb.x - focusPos.x) ** 2 + (rb.z - focusPos.z) ** 2
        }))
        .sort((a, b) => a.dSq - b.dSq);
      for (let i = 0; i < this.roundaboutLights.length; i++) {
        const targetRb = sorted[i]?.rb;
        if (targetRb) {
          this.roundaboutLights[i].position.set(targetRb.x, targetRb.y + 15.0, targetRb.z);
        }
      }
    }

    // Dynamically assign 6 real-time PointLights to the 6 nearest roadside streetlights around the player/camera!
    if (focusPos && this.streetPointLights.length && this.streetBulbPositions.length && this.streetLightIntensity > 0) {
      const best = [];
      for (let i = 0; i < this.streetBulbPositions.length; i++) {
        const bp = this.streetBulbPositions[i];
        const dSq = (bp.x - focusPos.x) ** 2 + (bp.z - focusPos.z) ** 2;
        if (best.length < this.streetPointLights.length) {
          best.push({ bp, dSq });
          best.sort((a, b) => a.dSq - b.dSq);
        } else if (dSq < best[best.length - 1].dSq) {
          best[best.length - 1] = { bp, dSq };
          best.sort((a, b) => a.dSq - b.dSq);
        }
      }
      for (let i = 0; i < best.length; i++) {
        const bp = best[i].bp;
        this.streetPointLights[i].position.set(bp.x, bp.y - 0.35, bp.z);
      }
    }

    for (const [id, entry] of Object.entries(this.targetRings)) {
      const isTarget = id === activeTargetId;
      const showSoftRing = showAllDestinationRings && !activeTargetId && id !== 'home';
      entry.ring.visible = isTarget || showSoftRing;
      entry.pillar.visible = isTarget;
      if (isTarget || showSoftRing) {
        const s = 1 + Math.sin(elapsed * 3.0) * (isTarget ? 0.08 : 0.04);
        entry.ring.scale.set(s, s, 1);
      }
      const openGroup = this.parkingOpenBayMeshes[id];
      if (openGroup) {
        openGroup.visible = showAllDestinationRings || isTarget;
      }
    }
    this.parkingBayHighlightMat.opacity = 0.36 + 0.24 * (0.5 + 0.5 * Math.sin(elapsed * 3.4));

    if (this.buildingSystem) {
      this.buildingSystem.update(elapsed);
    }

    // Parvati Temple gentle hilltop flag breeze, hanging bell swing & prayer aarti sparkles!
    if (this.parvatiFlagMesh) {
      this.parvatiFlagMesh.rotation.y = Math.sin(elapsed * 2.8) * 0.26;
    }
    // Flat 601 gentle ceiling fans, smooth hinged main door, sliding bedroom glass window & lift doors
    for (const fan of this.sahyadriCeilingFans) {
      fan.rotation.y += dt * 4.4;
    }
    if (this.flatMainDoor) {
      const targetYaw = this.flatMainDoor.isOpen ? this.flatMainDoor.openYaw : this.flatMainDoor.closedYaw;
      this.flatMainDoor.currentYaw += (targetYaw - this.flatMainDoor.currentYaw) * Math.min(1, dt * 8.5);
      this.flatMainDoor.pivot.rotation.y = this.flatMainDoor.currentYaw;
    }
    if (this.flatBedroomWindow) {
      const targetZ = this.flatBedroomWindow.isOpen ? this.flatBedroomWindow.openZ : this.flatBedroomWindow.closedZ;
      this.flatBedroomWindow.currentZ += (targetZ - this.flatBedroomWindow.currentZ) * Math.min(1, dt * 7.5);
      this.flatBedroomWindow.mesh.position.z = this.flatBedroomWindow.currentZ;
    }
    for (const key of ['ground', 'sixth']) {
      const pair = this.sahyadriLiftDoors?.[key];
      if (!pair) continue;
      if (pair.timer > 0) {
        pair.timer = Math.max(0, pair.timer - dt);
        const openAmt = Math.sin(Math.min(1, pair.timer / 2.6) * Math.PI) * 0.78;
        pair.left.position[pair.axis] = pair.baseL - openAmt;
        pair.right.position[pair.axis] = pair.baseR + openAmt;
      } else {
        pair.left.position[pair.axis] = pair.baseL;
        pair.right.position[pair.axis] = pair.baseR;
      }
    }
    if (this.parvatiPrayerTimer > 0) {
      this.parvatiPrayerTimer = Math.max(0, this.parvatiPrayerTimer - dt);
      const tNorm = this.parvatiPrayerTimer / 4.2;
      if (this.parvatiBellPivot) {
        this.parvatiBellPivot.rotation.x = Math.sin((4.2 - this.parvatiPrayerTimer) * 7.5) * 0.38 * tNorm;
      }
      if (this.parvatiPrayerLight) {
        this.parvatiPrayerLight.intensity = 2.2 + 2.4 * Math.sin(tNorm * Math.PI);
      }
      if (this.parvatiPrayerParticles) {
        const posAttr = this.parvatiPrayerParticles.geometry.attributes.position;
        for (let i = 0; i < posAttr.count; i++) {
          let y = posAttr.getY(i) + dt * 0.85;
          if (y > 5.8) y = 1.65;
          posAttr.setY(i, y);
        }
        posAttr.needsUpdate = true;
        this.parvatiPrayerParticles.material.opacity = Math.min(0.88, Math.sin(tNorm * Math.PI) * 1.15);
        this.parvatiPrayerParticles.visible = this.parvatiPrayerTimer > 0.02;
      }
    } else {
      if (this.parvatiBellPivot) {
        this.parvatiBellPivot.rotation.x = Math.sin(elapsed * 1.2) * 0.025;
      }
      if (this.parvatiPrayerLight) {
        this.parvatiPrayerLight.intensity = 2.0 + Math.sin(elapsed * 2.4) * 0.22;
      }
      if (this.parvatiPrayerParticles && this.parvatiPrayerParticles.visible) {
        this.parvatiPrayerParticles.visible = false;
      }
    }
  }
}
