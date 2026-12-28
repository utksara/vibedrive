// Unified Static Open-World Pune 3D World Builder:
// - Builds ONE permanent 2.7km x 2.7km static Pune city with all 6 landmarks simultaneously!
// - Sculpted Western Sahyadri ridge + central Vetal Tekdi + NW Waterfall Ghat canyon
// - Interconnected 4-lane Pune boulevards, smooth intersection pads, medians, streetlights
// - Hundreds of 10–24 floor Pune towers with glowing windows & aviation beacons + AABB colliders
// - Live 3D glowing GPS route guide ribbon on the road & glowing beacon pillar at active target!

import * as THREE from 'three';
import { WORLD_HALF_SIZE } from './map.js';
import { TIMINGS, getCityLightDistribution } from './config.js';
import { NativePuneTreeSystem } from './trees.js';
import { NativePuneBuildingSystem } from './buildings.js';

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

    this.roadTexBoulevard = createRoadTexture(true);
    this.roadTexTwoWay = createRoadTexture(false);
    this.roadTexHighway = createHighwayTexture();
    this.glowDiscTexture = createGlowDiscTexture();
    this.roundaboutGlowTexture = createRoundaboutGlowTexture();
    this.indianKerbTexture = createIndianKerbTexture();
    this.mistTexture = createMistTexture();

    this.lampBulbMat = new THREE.MeshBasicMaterial({ color: '#fff1c4' });
    this.lampPoolMat = new THREE.MeshBasicMaterial({
      map: this.roundaboutGlowTexture,
      color: '#ffd994',
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1
    });
    this.lampHaloMat = new THREE.PointsMaterial({
      map: this.roundaboutGlowTexture,
      color: '#ffdf9e',
      size: 6.2,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.streetBulbPositions = [];
    this.streetPointLights = [];
    this.streetLightIntensity = 0;
    this.roundaboutLampMat = new THREE.MeshBasicMaterial({ color: '#fff3cf' });
    this.roundaboutPoolMat = new THREE.MeshBasicMaterial({
      map: this.roundaboutGlowTexture,
      transparent: true,
      opacity: 0.64,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2
    });
    this.roundaboutHaloMat = new THREE.SpriteMaterial({
      map: this.roundaboutGlowTexture,
      color: '#ffe2a6',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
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
    this.parkingBayHighlightMat = new THREE.MeshBasicMaterial({
      color: '#5cf5d8',
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5
    });
    this.parkingPoolMat = new THREE.MeshBasicMaterial({
      map: this.roundaboutGlowTexture,
      color: '#ffdf9e',
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2
    });
    this.textureLoader = new THREE.TextureLoader();
    this.warmLightMat = new THREE.MeshBasicMaterial({ color: '#ffd58a' });
    this.landmarkGlassMat = new THREE.MeshBasicMaterial({ color: '#ffcf7a' });
    this.lastCityLightStats = { litCount: 0, totalCount: 0, actualLitFraction: 0 };

    this.animatedWaterfalls = [];
    this.mistParticles = null;
    this.targetRings = {}; // landmarkId -> { ring, pillar }
    this.gpsLineMesh = null;
    this.distantRidgeMat = null;
    this.buildingSystem = new NativePuneBuildingSystem();
    this.treeSystem = new NativePuneTreeSystem();
  }

  buildStaticWorld(map, timingId) {
    this.map = map;
    map.buildingColliders = [];
    map.climbableSurfaces = [];
    const rand = mulberry32(20261227);

    this._buildTerrainMesh(map);
    this._buildDistantSahyadriRing();
    this._buildRoadNetwork(map);
    this.buildingSystem.buildIntoWorld(map, this.root, rand);
    this._buildStreetlights(map);
    this.treeSystem.buildIntoWorld(map, this.root, rand);
    this._buildAllSixPermanentLandmarks(map, rand);
    this._init3DGpsRibbon();

    this.applyTiming(timingId);
  }

  // 1. Continuous 2.7km x 2.7km Sculpted Static Pune Terrain Mesh
  _buildTerrainMesh(map) {
    const segs = 200;
    const size = WORLD_HALF_SIZE * 2;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    const colBasalt = new THREE.Color('#423d3a');
    const colGrassOlive = new THREE.Color('#5a6b43');
    const colLushGreen = new THREE.Color('#355e38');
    const colWarmEarth = new THREE.Color('#6a5d4a');
    const colUrban = new THREE.Color('#494c4f');
    const c = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = map.getHeightAt(x, z);
      const roadD = map.getRoadDistanceAt(x, z);
      // Slight -0.18m offset directly under asphalt to prevent any z-fighting
      pos.setY(i, roadD < 13 ? h - 0.18 : h);

      const inGreenZone =
        Math.hypot(x - 470, z - 360) < 260 ||
        Math.hypot(x - 540, z - -740) < 280 ||
        Math.hypot(x - -940, z - -940) < 380;

      if (h > 10) {
        const rockBand = (h % 18) / 18;
        c.copy(inGreenZone ? colLushGreen : colGrassOlive);
        if (rockBand > 0.52) c.lerp(colBasalt, 0.56);
      } else if (inGreenZone) {
        c.copy(colLushGreen).lerp(colGrassOlive, 0.3);
      } else if (x > -420 && x < 720 && z > -680 && z < 700) {
        c.copy(colUrban).lerp(colWarmEarth, 0.22);
      } else {
        c.copy(colGrassOlive).lerp(colWarmEarth, 0.35);
      }
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const terrain = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02 })
    );
    this.root.add(terrain);

    // Wide horizon skirt below terrain
    const skirt = new THREE.Mesh(
      new THREE.PlaneGeometry(7600, 7600),
      new THREE.MeshStandardMaterial({ color: '#262b28', roughness: 0.98 })
    );
    skirt.rotation.x = -Math.PI / 2;
    skirt.position.y = -18;
    this.root.add(skirt);
  }

  // 2. Distant 360° Sahyadri Mountain Silhouette Ring
  _buildDistantSahyadriRing() {
    const segs = 128;
    const radius = 2350;
    const positions = [];
    const indices = [];
    for (let i = 0; i <= segs; i++) {
      const ang = (i / segs) * Math.PI * 2;
      const x = Math.cos(ang) * radius;
      const z = Math.sin(ang) * radius;
      const ridge = 85 + Math.sin(ang * 5 + 0.6) * 55 + Math.cos(ang * 11 - 1.2) * 32 + Math.sin(ang * 23) * 16;
      const h = Math.min(215, Math.max(45, ridge));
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

  // 3. Interconnected Pune Road Ribbons + Smooth Intersection Pads
  _buildRoadNetwork(map) {
    const matBoulevard = new THREE.MeshStandardMaterial({
      map: this.roadTexBoulevard,
      roughness: 0.72,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1
    });
    const matTwoWay = new THREE.MeshStandardMaterial({
      map: this.roadTexTwoWay,
      roughness: 0.74,
      metalness: 0.07,
      polygonOffset: true,
      polygonOffsetFactor: -1
    });
    const matHighway = new THREE.MeshStandardMaterial({
      map: this.roadTexHighway,
      roughness: 0.68,
      metalness: 0.09,
      polygonOffset: true,
      polygonOffsetFactor: -1
    });
    const junctionMat = new THREE.MeshStandardMaterial({
      color: '#252830',
      roughness: 0.76,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -2
    });

    // Build asphalt ribbon for every road & 6-lane highway edge
    for (const edge of map.edges) {
      const samples = edge.samples;
      const halfW = edge.width * 0.5;
      const positions = [];
      const normals = [];
      const uvs = [];
      const indices = [];

      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        const vCoord = s.s / (edge.style === 'highway' ? 22.0 : 18.0);
        const left = s.pos.clone().addScaledVector(s.right, -halfW);
        const right = s.pos.clone().addScaledVector(s.right, halfW);
        positions.push(left.x, left.y + 0.05, left.z, right.x, right.y + 0.05, right.z);
        normals.push(0, 1, 0, 0, 1, 0);
        uvs.push(0, vCoord, 1, vCoord);
        if (i < samples.length - 1) {
          const idx = i * 2;
          indices.push(idx, idx + 1, idx + 2, idx + 1, idx + 3, idx + 2);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);

      const roadMat = edge.style === 'highway' ? matHighway : edge.median ? matBoulevard : matTwoWay;
      this.root.add(new THREE.Mesh(geo, roadMat));
    }

    // Smooth circular asphalt pads at every intersection, highway interchange, chauraha & landmark plaza
    for (const id of Object.keys(map.nodes)) {
      const nd = map.nodes[id];
      const rad = nd.landmark ? 26 : nd.isHighwayNode ? 24 : map.roundaboutById?.[id] ? 23.0 : 16;
      const pad = new THREE.Mesh(new THREE.CircleGeometry(rad, 36), junctionMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(nd.x, nd.y + 0.07, nd.z);
      this.root.add(pad);
    }

    // Build Highway Jersey Median Barriers, Outer W-Beam Guardrails & Overhead Indian NH Portal Gantries!
    this._buildHighwayInfrastructure(map);
    // Build authentic Indian Roundabouts (Chauraha / Pune Chowk) with bright high-mast streetlights!
    this._buildIndianRoundabouts(map);
    // Build Indian IRC Turning Warning Roadsigns + Curve Chevrons at all non-roundabout junctions!
    this._buildTurningRoadsigns(map);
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
      const medMat = new THREE.MeshStandardMaterial({ color: '#aba69e', roughness: 0.88 });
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
      const railMat = new THREE.MeshStandardMaterial({ color: '#b8c0ca', metalness: 0.55, roughness: 0.42 });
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
      const postMat = new THREE.MeshStandardMaterial({ color: '#646c78', metalness: 0.5, roughness: 0.5 });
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

    const trussMat = new THREE.MeshStandardMaterial({ color: '#78828f', metalness: 0.55, roughness: 0.4 });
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

    const poleMat = new THREE.MeshStandardMaterial({ color: '#58606e', metalness: 0.45, roughness: 0.5 });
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

    const kerbMat = new THREE.MeshStandardMaterial({
      map: this.indianKerbTexture,
      roughness: 0.86,
      metalness: 0.04
    });
    const kerbTopMat = new THREE.MeshStandardMaterial({ color: '#c4beb3', roughness: 0.88 });
    const planterMat = new THREE.MeshStandardMaterial({ color: '#b4694c', roughness: 0.84 });
    const lawnMat = new THREE.MeshStandardMaterial({ color: '#3c733f', roughness: 0.92 });
    const stonePedestalMat = new THREE.MeshStandardMaterial({ color: '#bda98f', roughness: 0.95, metalness: 0.0 });
    const stoneTrimMat = new THREE.MeshStandardMaterial({ color: '#995b40', roughness: 0.9, metalness: 0.0 });
    const bronzeFrameMat = new THREE.MeshStandardMaterial({ color: '#a87f3e', metalness: 0.25, roughness: 0.62 });
    const accentBandMat = new THREE.MeshStandardMaterial({ color: '#d6a02c', roughness: 0.65 });
    const steelPoleMat = new THREE.MeshStandardMaterial({
      color: '#798391',
      metalness: 0.56,
      roughness: 0.36
    });
    const housingMat = new THREE.MeshStandardMaterial({
      color: '#343b46',
      metalness: 0.45,
      roughness: 0.48
    });
    const shrubMat = new THREE.MeshStandardMaterial({ color: '#2b5e32', roughness: 0.9 });
    const flowerMagentaMat = new THREE.MeshStandardMaterial({ color: '#d94878', roughness: 0.8 });
    const flowerMarigoldMat = new THREE.MeshStandardMaterial({ color: '#f0a62b', roughness: 0.8 });
    const yellowLineMat = new THREE.MeshBasicMaterial({ color: '#e0af38', side: THREE.DoubleSide });
    const whiteDashMat = new THREE.MeshBasicMaterial({ color: '#dce2eb', side: THREE.DoubleSide });

    const kerbGeo = new THREE.CylinderGeometry(6.2, 6.36, 0.52, 48, 1, true);
    const kerbCapGeo = new THREE.RingGeometry(5.32, 6.22, 48);
    const planterGeo = new THREE.CylinderGeometry(5.35, 5.5, 0.72, 36);
    const lawnGeo = new THREE.CircleGeometry(5.24, 36);
    const basePedGeo = new THREE.CylinderGeometry(2.35, 2.55, 0.78, 8);
    const bandPedGeo = new THREE.CylinderGeometry(2.44, 2.48, 0.14, 8);
    // 4-sided Maharashtra Heritage Memorial Monument housing the historical portrait & chowk nameplate on all 4 faces!
    const monumentCoreGeo = new THREE.BoxGeometry(2.72, 3.65, 2.72);
    const monumentCorniceGeo = new THREE.BoxGeometry(3.08, 0.34, 3.08);
    const monumentCrownGeo = new THREE.CylinderGeometry(0.95, 1.48, 0.55, 8);
    const frameGeo = new THREE.BoxGeometry(2.14, 2.48, 0.08);
    const portraitGeo = new THREE.PlaneGeometry(1.94, 2.28);
    const plaqueGeo = new THREE.PlaneGeometry(2.46, 0.56);
    const mastPoleGeo = new THREE.CylinderGeometry(0.18, 0.32, 10.6, 10);
    const collarGeo = new THREE.CylinderGeometry(0.46, 0.54, 0.42, 10);
    const crownRingGeo = new THREE.TorusGeometry(1.68, 0.1, 8, 24);
    const strutGeo = new THREE.BoxGeometry(1.7, 0.1, 0.1);
    const hoodGeo = new THREE.BoxGeometry(0.95, 0.24, 0.56);
    const diffuserGeo = new THREE.BoxGeometry(0.86, 0.1, 0.46);
    const shrubGeo = new THREE.DodecahedronGeometry(0.86, 1);
    const flowerGeo = new THREE.DodecahedronGeometry(0.28, 0);
    const innerGuideGeo = new THREE.RingGeometry(7.15, 7.45, 48);
    const dashGeo = new THREE.PlaneGeometry(0.36, 2.35);
    dashGeo.rotateX(-Math.PI / 2);
    const poolGeo = new THREE.PlaneGeometry(46, 46);

    for (const rb of roundabouts) {
      const g = new THREE.Group();
      g.position.set(rb.x, rb.y, rb.z);

      // 1. Crisp circular road lane markings around the chauraha
      const innerGuide = new THREE.Mesh(innerGuideGeo, yellowLineMat);
      innerGuide.rotation.x = -Math.PI / 2;
      innerGuide.position.y = 0.115;
      g.add(innerGuide);

      const dashCount = 24;
      for (let d = 0; d < dashCount; d++) {
        const ang = (d / dashCount) * Math.PI * 2;
        const dash = new THREE.Mesh(dashGeo, whiteDashMat);
        dash.rotation.y = -ang;
        dash.position.set(Math.cos(ang) * 14.5, 0.115, Math.sin(ang) * 14.5);
        g.add(dash);
      }

      // 2. Classic Indian black-and-white painted concrete kerb + top rim
      const kerb = new THREE.Mesh(kerbGeo, kerbMat);
      kerb.position.y = 0.28;
      const kerbCap = new THREE.Mesh(kerbCapGeo, kerbTopMat);
      kerbCap.rotation.x = -Math.PI / 2;
      kerbCap.position.y = 0.54;
      g.add(kerb, kerbCap);

      // 3. Raised sandstone circular planter bed + green lawn
      const planter = new THREE.Mesh(planterGeo, planterMat);
      planter.position.y = 0.48;
      const lawn = new THREE.Mesh(lawnGeo, lawnMat);
      lawn.rotation.x = -Math.PI / 2;
      lawn.position.y = 0.85;
      g.add(planter, lawn);

      // 4. Trimmed ornamental shrubs & bougainvillea / marigold blooms around the chowk garden
      for (let s = 0; s < 6; s++) {
        const ang = (s / 6) * Math.PI * 2 + 0.25;
        const sx = Math.cos(ang) * 3.85;
        const sz = Math.sin(ang) * 3.85;
        const shrub = new THREE.Mesh(shrubGeo, shrubMat);
        shrub.position.set(sx, 1.28, sz);
        shrub.scale.set(1.1, 0.68, 1.1);
        shrub.rotation.y = ang;
        g.add(shrub);

        const flMat = s % 2 === 0 ? flowerMagentaMat : flowerMarigoldMat;
        for (const [fx, fy, fz] of [
          [0.35, 0.44, 0.22],
          [-0.32, 0.4, -0.25],
          [0.05, 0.52, -0.32]
        ]) {
          const fl = new THREE.Mesh(flowerGeo, flMat);
          fl.position.set(sx + fx, 1.28 + fy, sz + fz);
          g.add(fl);
        }
      }

      // 5. Tiered Pune Chowk Pedestal + 4-Sided Illuminated Historical Figure Portrait Monument!
      const basePed = new THREE.Mesh(basePedGeo, stonePedestalMat);
      basePed.position.y = 1.15;
      const bandPed = new THREE.Mesh(bandPedGeo, accentBandMat);
      bandPed.position.y = 1.38;
      const monumentCore = new THREE.Mesh(monumentCoreGeo, stonePedestalMat);
      monumentCore.position.y = 3.36;
      const monumentCornice = new THREE.Mesh(monumentCorniceGeo, stoneTrimMat);
      monumentCornice.position.y = 5.32;
      const monumentCrown = new THREE.Mesh(monumentCrownGeo, stonePedestalMat);
      monumentCrown.position.y = 5.75;
      g.add(basePed, bandPed, monumentCore, monumentCornice, monumentCrown);

      // Load historical figure's portrait from src/items_list.yaml (`public/roundabouts/<slug>.jpg`).
      // Uses MeshBasicMaterial with timing-calibrated gallery luminance so car headlights & overhead high-mast lights
      // NEVER wash out or bloom the portrait at Early Morning, Dusk, or Late Night!
      this.roundaboutPortraitLoaded[rb.id] = false;
      const portraitMat = new THREE.MeshBasicMaterial({
        color: '#e6e2da'
      });
      if (rb.imagePath) {
        const tex = this.textureLoader.load(rb.imagePath, (loaded) => {
          loaded.colorSpace = THREE.SRGBColorSpace;
          loaded.anisotropy = 4;
          portraitMat.map = loaded;
          portraitMat.needsUpdate = true;
          this.roundaboutPortraitLoaded[rb.id] = {
            ok: true,
            width: loaded.image?.naturalWidth || loaded.image?.width || 0,
            height: loaded.image?.naturalHeight || loaded.image?.height || 0
          };
        });
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        portraitMat.map = tex;
      }
      this.roundaboutPortraitMats.push(portraitMat);

      const plaqueTex = createChowkPlaqueTexture(rb.chowkName, rb.era, rb.marathiName);
      const plaqueMat = new THREE.MeshBasicMaterial({
        map: plaqueTex,
        color: '#e8e2d6'
      });
      this.roundaboutPlaqueMats.push(plaqueMat);

      // Mount framed historical portrait + Chowk Nameplate on ALL 4 faces (visible from every incoming road!)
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

      // 6. Tall Galvanized Indian High-Mast Roundabout Streetlight Tower rising from Monument Crown (top = 16.0m)
      const pole = new THREE.Mesh(mastPoleGeo, steelPoleMat);
      pole.position.y = 10.95;
      const baseCollar = new THREE.Mesh(collarGeo, steelPoleMat);
      baseCollar.position.y = 6.1;
      const crownRing = new THREE.Mesh(crownRingGeo, steelPoleMat);
      crownRing.rotation.x = Math.PI / 2;
      crownRing.position.y = 15.95;
      g.add(pole, baseCollar, crownRing);

      // 6 radial high-power LED/sodium floodlight luminaire heads around the high-mast crown
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2;
        const armGroup = new THREE.Group();
        armGroup.position.y = 15.95;
        armGroup.rotation.y = ang;

        const strut = new THREE.Mesh(strutGeo, steelPoleMat);
        strut.position.set(0.85, 0, 0);
        armGroup.add(strut);

        const headGroup = new THREE.Group();
        headGroup.position.set(1.78, -0.05, 0);
        headGroup.rotation.z = -0.34; // Angled downward & outward across the roundabout carriageway!

        const hood = new THREE.Mesh(hoodGeo, housingMat);
        const diffuser = new THREE.Mesh(diffuserGeo, this.roundaboutLampMat);
        diffuser.position.y = -0.14;
        headGroup.add(hood, diffuser);
        armGroup.add(headGroup);
        g.add(armGroup);
      }

      // 7. Atmospheric crown glow halo + wide bright warm asphalt light pool across the entire chauraha!
      const halo = new THREE.Sprite(this.roundaboutHaloMat);
      halo.position.set(0, 15.85, 0);
      halo.scale.set(8.5, 8.5, 1);
      g.add(halo);
      this.roundaboutHalos.push(halo);

      const pool = new THREE.Mesh(poolGeo, this.roundaboutPoolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.y = 0.14;
      g.add(pool);
      this.roundaboutPools.push(pool);

      this.root.add(g);

      // Register stepped climbable surfaces for every Indian Roundabout (Chauraha):
      // Kerb (+0.54m) -> Raised Lawn Garden (+0.85m) -> Stone Pedestal (+1.54m),
      // while keeping the central 4-sided portrait monument & high-mast pole solid!
      map.addClimbableCylinder({
        x: rb.x,
        z: rb.z,
        radius: 6.32,
        baseY: rb.y,
        topY: rb.y + 0.54,
        label: `${rb.chowkName} Kerb`
      });
      map.addClimbableCylinder({
        x: rb.x,
        z: rb.z,
        radius: 5.42,
        baseY: rb.y,
        topY: rb.y + 0.85,
        label: `${rb.chowkName} Garden`
      });
      map.addClimbableCylinder({
        x: rb.x,
        z: rb.z,
        radius: 2.48,
        baseY: rb.y + 0.5,
        topY: rb.y + 1.54,
        label: `${rb.chowkName} Pedestal`
      });
      map.addClimbableBox({
        x: rb.x,
        z: rb.z,
        yaw: 0,
        halfW: 1.46,
        halfL: 1.46,
        baseY: rb.y + 1.2,
        topY: rb.y + 16.5,
        label: `${rb.chowkName} Monument`,
        solidSides: true,
        climbable: false
      });
    }

    // Pool of 4 real-time dynamic PointLights that smoothly track the 4 closest roundabouts to the player/camera
    for (let i = 0; i < Math.min(4, roundabouts.length); i++) {
      const pl = new THREE.PointLight('#ffd284', 0, 88, 1.62);
      pl.position.set(roundabouts[i].x, roundabouts[i].y + 15.0, roundabouts[i].z);
      this.root.add(pl);
      this.roundaboutLights.push(pl);
    }
  }

  // 4. Pune Residential (balconies + stilt parking) & Commercial IT Towers are built by src/buildings.js
  //    using parameters & distribution read directly from src/items_list.yaml!

  // 5. Bright Roadside Streetlights, Soft Glow Cones, Wide Asphalt Pools & Dynamic Real-Time PointLights
  _buildStreetlights(map) {
    const poles = [];
    const bulbs = [];
    const pools = [];
    this.streetBulbPositions = [];

    for (const edge of map.edges) {
      const isHw = edge.style === 'highway';
      const spacing = isHw ? 5 : edge.style === 'ghat_road' ? 5 : 3;
      for (let i = 2; i < edge.samples.length - 2; i += spacing) {
        const s = edge.samples[i];
        if (isHw && (s.s < 28 || edge.length - s.s < 28)) continue;
        const yaw = Math.atan2(s.flatTan.x, s.flatTan.z);

        if (isHw) {
          // Skip median light poles right underneath an overhead highway gantry board!
          const nearGantry = (this.highwayGantryPositions || []).some(
            (gp) => Math.hypot(s.pos.x - gp.x, s.pos.z - gp.z) < 22
          );
          if (nearGantry) continue;
          // Double-arm Indian National Highway central median light pole illuminating all 6 lanes!
          poles.push({ pos: s.pos.clone(), yaw, side: 0, isHighwayDual: true });
          for (const armSide of [-1, 1]) {
            const bulbPos = s.pos
              .clone()
              .addScaledVector(s.right, armSide * 2.1)
              .add(new THREE.Vector3(0, 9.2, 0));
            bulbs.push({ pos: bulbPos, yaw });
            this.streetBulbPositions.push(bulbPos);
            pools.push(
              s.pos
                .clone()
                .addScaledVector(s.right, armSide * 5.8)
                .add(new THREE.Vector3(0, 0.13, 0))
            );
          }
          continue;
        }

        const side = i % 2 === 0 ? 1 : -1;
        const lat = side * (edge.width * 0.5 + 1.4);
        const base = s.pos.clone().addScaledVector(s.right, lat);
        // Keep regular roadside poles clear of roundabout plazas (chaurahas have their own central high-mast tower!)
        const nearRb = (map.roundabouts || []).some(
          (rb) => Math.hypot(base.x - rb.x, base.z - rb.z) < rb.outerRadius + 3.5
        );
        if (nearRb) continue;
        poles.push({ pos: base, yaw, side });

        const bulbPos = s.pos
          .clone()
          .addScaledVector(s.right, side * (edge.width * 0.5 - 1.25))
          .add(new THREE.Vector3(0, 8.6, 0));
        bulbs.push({ pos: bulbPos, yaw });
        this.streetBulbPositions.push(bulbPos);
        pools.push(
          s.pos
            .clone()
            .addScaledVector(s.right, side * (edge.width * 0.26))
            .add(new THREE.Vector3(0, 0.13, 0))
        );
      }
    }

    const dummy = new THREE.Object3D();
    if (poles.length) {
      const poleMat = new THREE.MeshStandardMaterial({ color: '#58606e', metalness: 0.48, roughness: 0.5 });
      const shaftGeo = new THREE.CylinderGeometry(0.11, 0.16, 8.8, 6);
      const armGeo = new THREE.BoxGeometry(2.9, 0.14, 0.14);
      const shaftInst = new THREE.InstancedMesh(shaftGeo, poleMat, poles.length);
      const armInst = new THREE.InstancedMesh(armGeo, poleMat, poles.length);

      poles.forEach((p, idx) => {
        const poleHScale = p.isHighwayDual ? 1.08 : 1.0;
        dummy.position.set(p.pos.x, p.pos.y + 4.4 * poleHScale, p.pos.z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(1, poleHScale, 1);
        dummy.updateMatrix();
        shaftInst.setMatrixAt(idx, dummy.matrix);

        if (p.isHighwayDual) {
          dummy.position.set(p.pos.x, p.pos.y + 9.35, p.pos.z);
          dummy.scale.set(1.55, 1, 1);
        } else {
          dummy.position.set(
            p.pos.x - Math.cos(p.yaw) * p.side * 1.25,
            p.pos.y + 8.75,
            p.pos.z + Math.sin(p.yaw) * p.side * 1.25
          );
          dummy.scale.set(1, 1, 1);
        }
        dummy.updateMatrix();
        armInst.setMatrixAt(idx, dummy.matrix);
      });
      shaftInst.instanceMatrix.needsUpdate = true;
      armInst.instanceMatrix.needsUpdate = true;
      this.root.add(shaftInst, armInst);
    }

    if (bulbs.length) {
      const bInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1.18, 0.26, 0.54),
        this.lampBulbMat,
        bulbs.length
      );
      const haloPositions = new Float32Array(bulbs.length * 3);
      bulbs.forEach((b, idx) => {
        dummy.position.copy(b.pos);
        dummy.rotation.set(0, b.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bInst.setMatrixAt(idx, dummy.matrix);

        haloPositions[idx * 3] = b.pos.x;
        haloPositions[idx * 3 + 1] = b.pos.y - 0.12;
        haloPositions[idx * 3 + 2] = b.pos.z;
      });
      bInst.instanceMatrix.needsUpdate = true;
      this.lampBulbMesh = bInst;

      const haloGeo = new THREE.BufferGeometry();
      haloGeo.setAttribute('position', new THREE.BufferAttribute(haloPositions, 3));
      this.lampHaloPoints = new THREE.Points(haloGeo, this.lampHaloMat);
      this.root.add(bInst, this.lampHaloPoints);
    }

    if (pools.length) {
      const pInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(21.5, 21.5), this.lampPoolMat, pools.length);
      pools.forEach((p, idx) => {
        dummy.position.copy(p);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pInst.setMatrixAt(idx, dummy.matrix);
      });
      pInst.instanceMatrix.needsUpdate = true;
      this.lampPoolMesh = pInst;
      this.root.add(pInst);
    }

    // Dynamic pool of 6 real-time PointLights following the 6 nearest roadside streetlamps around the player!
    for (let i = 0; i < Math.min(6, this.streetBulbPositions.length); i++) {
      const pl = new THREE.PointLight('#ffd484', 0, 48, 1.65);
      const bp = this.streetBulbPositions[i];
      pl.position.set(bp.x, bp.y - 0.35, bp.z);
      this.root.add(pl);
      this.streetPointLights.push(pl);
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
    for (const id of ['home', 'hilltop_restaurant', 'waterfall', 'cafe_nearby', 'cafe_opposite', 'local_hill']) {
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
      roughness: 0.84,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -3
    });
    const curbMat = new THREE.MeshStandardMaterial({ color: '#9c968b', roughness: 0.88 });
    const stopperMat = new THREE.MeshStandardMaterial({ color: '#d9a42a', roughness: 0.75 });
    const lineMat = new THREE.MeshBasicMaterial({
      color: '#e8edf5',
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4
    });
    const poleMat = new THREE.MeshStandardMaterial({ color: '#58606e', metalness: 0.48, roughness: 0.48 });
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
    const glassMat = new THREE.MeshStandardMaterial({ color: '#1b2432', roughness: 0.22, metalness: 0.35 });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#1c1f24', roughness: 0.9 });
    const headlightParkedMat = new THREE.MeshBasicMaterial({ color: '#c4c8cf' });
    const taillightParkedMat = new THREE.MeshBasicMaterial({ color: '#8f1f2a' });

    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10);
    wheelGeo.rotateZ(Math.PI / 2);

    const buildStaticParkedCar = (colorHex) => {
      const car = new THREE.Group();
      const paint = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.44, metalness: 0.2 });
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
    const g = new THREE.Group();
    g.position.set(nd.x, nd.y, nd.z);

    const stoneMat = new THREE.MeshStandardMaterial({ color: '#d8cbb8', roughness: 0.8 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#6b4938', roughness: 0.7 });

    const pL = new THREE.Mesh(new THREE.BoxGeometry(2.2, 7.5, 2.2), stoneMat);
    pL.position.set(-12.5, 3.75, 14);
    const pR = pL.clone();
    pR.position.x = 12.5;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(27.5, 1.8, 2.4), trimMat);
    lintel.position.set(0, 8.1, 14);

    const signTex = createSignTexture(
      'HOME · SAHYADRI HEIGHTS',
      'PUNE RESIDENCE',
      '#2f4552',
      nd.marathiName || 'घर · सह्याद्री हाईट्स'
    );
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: new THREE.Color('#ffe8c4'),
      emissiveIntensity: 0.35
    });
    const signF = new THREE.Mesh(new THREE.BoxGeometry(10.6, 2.8, 0.3), signMat);
    signF.position.set(0, 8.3, 12.7);
    signF.rotation.y = Math.PI;
    const signB = signF.clone();
    signB.position.z = 15.3;
    signB.rotation.y = 0;

    const l1 = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 10), this.warmLightMat);
    l1.position.set(-12.5, 8.0, 12.6);
    const l2 = l1.clone();
    l2.position.x = 12.5;

    // Low stone courtyard planter plinths flanking the Home gate pillars (climbable!)
    const planterL = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.95, 2.4), stoneMat);
    planterL.position.set(-9.7, 0.475, 14);
    const planterR = planterL.clone();
    planterR.position.x = 9.7;

    g.add(pL, pR, lintel, signF, signB, l1, l2, planterL, planterR);
    this.root.add(g);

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
      for (const sx of [-9.7, 9.7]) {
        this.map.addClimbableBox({
          x: nd.x + sx,
          z: nd.z + 14,
          halfW: 1.6,
          halfL: 1.2,
          baseY: nd.y,
          topY: nd.y + 0.95,
          label: 'Home Gate Planter'
        });
      }
    }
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
    const g = new THREE.Group();
    g.position.set(nd.x, nd.y, nd.z);

    const stone = new THREE.MeshStandardMaterial({ color: '#998e7f', roughness: 0.88 });
    const domeMat = new THREE.MeshStandardMaterial({ color: '#c4a682', roughness: 0.78 });

    const dais = new THREE.Mesh(new THREE.CylinderGeometry(14, 16, 1.2, 24), stone);
    dais.position.set(0, 0.4, -26);
    g.add(dais);

    if (this.map) {
      this.map.addClimbableCylinder({
        x: nd.x,
        z: nd.z - 26,
        radius: 15.8,
        baseY: nd.y - 0.5,
        topY: nd.y + 0.48,
        label: 'Vetal Tekdi Dais Step'
      });
      this.map.addClimbableCylinder({
        x: nd.x,
        z: nd.z - 26,
        radius: 14.2,
        baseY: nd.y - 0.5,
        topY: nd.y + 1.0,
        label: 'Vetal Tekdi Overlook Dais'
      });
    }

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const px = Math.cos(ang) * 4.8;
      const pz = -26 + Math.sin(ang) * 4.8;
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 5.2, 8), stone);
      pillar.position.set(px, 3.6, pz);
      g.add(pillar);
      if (this.map) {
        this.map.addClimbableCylinder({
          x: nd.x + px,
          z: nd.z + pz,
          radius: 0.36,
          baseY: nd.y + 0.8,
          topY: nd.y + 6.2,
          label: 'Overlook Pillar',
          climbable: false
        });
      }
    }
    const dome = new THREE.Mesh(new THREE.SphereGeometry(5.4, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), domeMat);
    dome.position.set(0, 6.0, -26);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 10), this.warmLightMat);
    orb.position.set(0, 5.2, -26);

    const signTex = createSignTexture(
      'VETAL TEKDI OVERLOOK',
      '360° PUNE CITY VIEW',
      '#333b54',
      nd.marathiName || 'वेताळ टेकडी शहर दृश्य'
    );
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(9.0, 2.4, 0.25),
      new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: '#ffdca8', emissiveIntensity: 0.4 })
    );
    sign.position.set(0, 4.4, -16);
    g.add(dome, orb, sign);
    this.root.add(g);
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

  applyTiming(timingId) {
    const cfg = TIMINGS[timingId].lights;
    // Single authoritative city light distribution function!
    const dist = getCityLightDistribution(timingId);

    this.lastCityLightStats = this.buildingSystem.applyTiming(timingId);

    const on = dist.streetlightsOn;
    const streetProfile =
      !on
        ? { bulbHex: '#737982', poolColor: '#ffd48a', poolOpacity: 0, haloOpacity: 0, intensity: 0, distance: 46 }
        : timingId === 'late_night'
          ? { bulbHex: '#fff5d0', poolColor: '#ffe3a3', poolOpacity: 0.76, haloOpacity: 0.72, intensity: 92, distance: 50 }
          : timingId === 'dusk'
            ? { bulbHex: '#ffeec0', poolColor: '#ffd68c', poolOpacity: 0.66, haloOpacity: 0.64, intensity: 78, distance: 48 }
            : { bulbHex: '#ffeec2', poolColor: '#ffd890', poolOpacity: 0.62, haloOpacity: 0.62, intensity: 72, distance: 46 };

    this.streetLightIntensity = streetProfile.intensity;
    this.lampBulbMat.color.set(streetProfile.bulbHex);
    if (this.lampPoolMesh) this.lampPoolMesh.visible = on;
    if (this.lampHaloPoints) this.lampHaloPoints.visible = on;
    this.lampPoolMat.opacity = streetProfile.poolOpacity;
    this.lampPoolMat.color.set(streetProfile.poolColor);
    this.lampHaloMat.opacity = streetProfile.haloOpacity;
    this.lampHaloMat.color.set(streetProfile.poolColor);
    for (const pl of this.streetPointLights) {
      pl.color.set(streetProfile.poolColor);
      pl.intensity = streetProfile.intensity;
      pl.distance = streetProfile.distance;
    }

    // High-mast Roundabout (Chauraha) Streetlights: strong golden brightness at Early Morning, Dusk & Late Night; OFF in daytime!
    const rbProfile =
      !on
        ? { intensity: 0, distance: 84, color: '#9aa3ad', lampHex: '#8f98a3', poolOpacity: 0, haloOpacity: 0 }
        : timingId === 'late_night'
          ? { intensity: 295, distance: 96, color: '#ffe5a8', lampHex: '#fff9e0', poolOpacity: 0.78, haloOpacity: 0.82 }
          : timingId === 'dusk'
            ? { intensity: 250, distance: 90, color: '#ffcf7a', lampHex: '#fff3cc', poolOpacity: 0.68, haloOpacity: 0.74 }
            : { intensity: 230, distance: 88, color: '#ffd385', lampHex: '#fff2c8', poolOpacity: 0.64, haloOpacity: 0.7 };

    this.roundaboutLightIntensity = rbProfile.intensity;
    this.roundaboutLampMat.color.set(rbProfile.lampHex);
    this.roundaboutPoolMat.opacity = rbProfile.poolOpacity;
    this.roundaboutHaloMat.opacity = rbProfile.haloOpacity;
    this.roundaboutHaloMat.color.set(rbProfile.color);
    for (const pool of this.roundaboutPools) pool.visible = on;
    for (const halo of this.roundaboutHalos) halo.visible = on;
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
    for (const pm of this.roundaboutPortraitMats) pm.color.set(portraitTone);
    for (const qm of this.roundaboutPlaqueMats) qm.color.set(plaqueTone);

    // Destination parking lot illumination & P signboards (clear at night without bloom blowout!)
    const signTone = !on ? '#eae8e2' : timingId === 'late_night' ? '#a4b2c4' : '#b4c2d4';
    for (const sm of this.parkingSignMats) sm.color.set(signTone);
    this.parkingPoolMat.opacity = !on ? 0 : timingId === 'late_night' ? 0.62 : 0.52;
    for (const pp of this.parkingPoolMeshes) pp.visible = on;

    // Landmark fairy lights, lanterns & glowing cafe/restaurant glass obey city light state
    this.warmLightMat.color.set(dist.landmarkLightsOn ? '#ffd58a' : '#807a72');
    this.landmarkGlassMat.color.set(dist.landmarkLightsOn ? '#ffcf7a' : '#3a4654');

    if (this.distantRidgeMat) {
      this.distantRidgeMat.color.set(TIMINGS[timingId].fog.color).multiplyScalar(0.78);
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
  }
}
