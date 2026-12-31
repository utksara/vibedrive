// Indian / Pune Architectural Builder (Backed by StaticLoader):
// - Consumes precompiled static towers, Old City Traditional Wadas, and Official Tech Park clusters
//   from src/loaders/staticLoader.js (NEVER re-parses YAML or re-clusters on load!)
// - Residential High-Rises (10–24 floors): 3.5m floor height, stilt parking pillars, protruding 3D balconies,
//   AND individual Indian compound boundary walls (border + pillars + entry gate) around every building!
// - Commercial / Official High-Rises (10–22 floors): 4.2m floor height, true reflective glass curtain walls
//   (per-pixel roughnessMap + metalnessMap + live dynamic sky PMREM envMap reflecting morning/day/evening light!),
//   and clusters wrapped in landscaped Pune IT Tech Park campuses with glass/steel perimeters & monument gates!
// - Old City Traditional Pune Wadas (2–4 floors): lime/ochre/terracotta plaster, arched teak windows,
//   carved wooden balconies (झरोखा), ground shopfronts & sloped Mangalore clay-tile roofs (कौलारू छत)!
// - Synchronized with the single authoritative getCityLightDistribution(timingId) function!

import * as THREE from 'three';
import { TIMINGS, getCityLightDistribution } from './config.js';
import { staticLoader } from './loaders/staticLoader.js';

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

const TEX_FLOORS = 8;
const TEX_BAYS = 4;
const BAY_WIDTH_RESIDENTIAL = 4.6;
const BAY_WIDTH_COMMERCIAL = 4.2;
const WADA_TEX_FLOORS = 4;
const WADA_TEX_BAYS = 4;
const BAY_WIDTH_WADA = 3.6;

function createTechParkSignTexture(name, marathiName) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 180;
  const ctx = canvas.getContext('2d');
  const font = '"Noto Sans Devanagari", "Nirmala UI", "Mangal", system-ui, sans-serif';

  const grad = ctx.createLinearGradient(0, 0, 640, 180);
  grad.addColorStop(0, '#0f2035');
  grad.addColorStop(1, '#183754');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 640, 180);

  ctx.strokeStyle = '#5bd6f2';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 624, 164);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#7ce8ff';
  ctx.font = `700 22px ${font}`;
  ctx.fillText('IT TECH PARK · आयटी पार्क', 320, 46);

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 34px ${font}`;
  ctx.fillText((name || 'PUNE TECH PARK').toUpperCase(), 320, 98, 596);

  if (marathiName) {
    ctx.fillStyle = '#ffdf9e';
    ctx.font = `700 28px ${font}`;
    ctx.fillText(marathiName, 320, 146, 596);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createArchitecturalMaterials() {
  const styles = [
    // Residential 0: Warm Pune Sandstone & Terracotta Apartment Tower
    {
      kind: 'residential',
      wallBase: '#eee3d2',
      slabBand: '#c97b5b',
      recess: '#6b6058',
      frame: '#998c80',
      winTop: '#4a647a',
      winBot: '#293948',
      litColors: ['#ffe3a6', '#ffd27d', '#fff0c8', '#ffc470'],
      varianceSign: 0.45,
      roughness: 0.88,
      metalness: 0.0,
      seed: 3101
    },
    // Residential 1: Contemporary Ivory & Warm Taupe Society High-Rise
    {
      kind: 'residential',
      wallBase: '#e4dfd6',
      slabBand: '#9f9487',
      recess: '#5f5b56',
      frame: '#8f8a82',
      winTop: '#4c657a',
      winBot: '#283847',
      litColors: ['#ffe6b3', '#ffd485', '#ffefd0', '#f7be72'],
      varianceSign: -0.45,
      roughness: 0.88,
      metalness: 0.0,
      seed: 3202
    },
    // Commercial 2: Reflective Azure-Steel Glass Curtain-Wall IT Tower
    {
      kind: 'commercial',
      wallBase: '#455466',
      slabBand: '#2b3949',
      mullion: '#889db2',
      winTop: '#5ca0d6',
      winBot: '#264b70',
      litColors: ['#e8f6ff', '#d5ecff', '#fff4da', '#c6e5ff'],
      varianceSign: 0.65,
      roughness: 1.0, // Controlled per-pixel via roughnessMap (glass ~0.08, mullions ~0.82)!
      metalness: 1.0, // Controlled per-pixel via metalnessMap (glass ~0.85, mullions ~0.18)!
      seed: 3303
    },
    // Commercial 3: Reflective Emerald-Silver Glass Corporate Tower
    {
      kind: 'commercial',
      wallBase: '#43545c',
      slabBand: '#293840',
      mullion: '#90a6ae',
      winTop: '#5baab0',
      winBot: '#25525a',
      litColors: ['#eefaff', '#d8f4f8', '#fff5dc', '#c9ecff'],
      varianceSign: -0.65,
      roughness: 1.0,
      metalness: 1.0,
      seed: 3404
    }
  ];

  return styles.map((style) => {
    const rand = mulberry32(style.seed);

    const diffCanvas = document.createElement('canvas');
    diffCanvas.width = 512;
    diffCanvas.height = 1024;
    const dCtx = diffCanvas.getContext('2d');

    const emisCanvas = document.createElement('canvas');
    emisCanvas.width = 256;
    emisCanvas.height = 512;
    const eCtx = emisCanvas.getContext('2d');
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, 256, 512);

    let roughCanvas = null;
    let rCtx = null;
    let metalCanvas = null;
    let mCtx = null;
    if (style.kind === 'commercial') {
      roughCanvas = document.createElement('canvas');
      roughCanvas.width = 256;
      roughCanvas.height = 512;
      rCtx = roughCanvas.getContext('2d');
      rCtx.fillStyle = 'rgb(212,212,212)'; // Matte aluminum/concrete framing (~0.83 roughness)
      rCtx.fillRect(0, 0, 256, 512);

      metalCanvas = document.createElement('canvas');
      metalCanvas.width = 256;
      metalCanvas.height = 512;
      mCtx = metalCanvas.getContext('2d');
      mCtx.fillStyle = 'rgb(48,48,48)'; // Non-mirror framing (~0.19 metalness)
      mCtx.fillRect(0, 0, 256, 512);
    }

    dCtx.fillStyle = style.wallBase;
    dCtx.fillRect(0, 0, 512, 1024);

    const floorH = 1024 / TEX_FLOORS;
    const bayW = 512 / TEX_BAYS;
    const windows = [];

    for (let f = 0; f < TEX_FLOORS; f++) {
      const yTop = f * floorH;

      if (style.kind === 'residential') {
        dCtx.fillStyle = style.slabBand;
        dCtx.fillRect(0, yTop + floorH - 18, 512, 18);
        dCtx.fillStyle = 'rgba(0, 0, 0, 0.14)';
        dCtx.fillRect(0, yTop, 512, 5);
      } else {
        dCtx.fillStyle = style.slabBand;
        dCtx.fillRect(0, yTop, 512, 22);
        dCtx.fillStyle = style.mullion;
        dCtx.fillRect(0, yTop + 20, 512, 4);
      }

      for (let b = 0; b < TEX_BAYS; b++) {
        const x = b * bayW;

        if (style.kind === 'residential') {
          const isBalconyDoor = (f + b) % 2 === 0;
          const padX = isBalconyDoor ? 16 : 22;
          const winW = bayW - padX * 2;
          const winY = yTop + (isBalconyDoor ? 20 : 28);
          const winH = isBalconyDoor ? floorH - 42 : floorH - 58;

          dCtx.fillStyle = style.recess;
          dCtx.fillRect(x + padX - 4, winY - 4, winW + 8, winH + 8);

          const wGrad = dCtx.createLinearGradient(0, winY, 0, winY + winH);
          wGrad.addColorStop(0, style.winTop);
          wGrad.addColorStop(1, style.winBot);
          dCtx.fillStyle = wGrad;
          dCtx.fillRect(x + padX, winY, winW, winH);

          dCtx.fillStyle = style.frame;
          dCtx.fillRect(x + padX + winW * 0.5 - 2, winY, 4, winH);
          if (!isBalconyDoor) {
            dCtx.fillRect(x + padX - 5, winY + winH + 2, winW + 10, 6);
          } else {
            dCtx.fillStyle = 'rgba(198, 222, 238, 0.22)';
            dCtx.fillRect(x + padX + 3, winY + 3, winW * 0.4, winH - 6);
          }

          windows.push({
            rank: 0,
            color: style.litColors[Math.floor(rand() * style.litColors.length)],
            brightness: 0.65 + rand() * 0.35,
            ex: (x + padX) * 0.5,
            ey: winY * 0.5,
            ew: winW * 0.5,
            eh: winH * 0.5,
            kind: 'residential'
          });
        } else {
          // Commercial / Official reflective glass curtain wall!
          const glassY = yTop + 25;
          const glassH = floorH - 29;
          const cGrad = dCtx.createLinearGradient(0, glassY, 0, glassY + glassH);
          cGrad.addColorStop(0, style.winTop);
          cGrad.addColorStop(0.55, style.winBot);
          cGrad.addColorStop(1, '#1a2f45');
          dCtx.fillStyle = cGrad;
          dCtx.fillRect(x + 4, glassY, bayW - 8, glassH);

          // Mirror-smooth reflective glass region in roughnessMap & metalnessMap!
          if (rCtx && mCtx) {
            rCtx.fillStyle = 'rgb(22,22,22)'; // Ultra-smooth glass (~0.086 roughness!)
            rCtx.fillRect((x + 5) * 0.5, (glassY + 1) * 0.5, (bayW - 10) * 0.5, (glassH - 2) * 0.5);
            mCtx.fillStyle = 'rgb(218,218,218)'; // High architectural mirror reflectance (~0.85 metalness!)
            mCtx.fillRect((x + 5) * 0.5, (glassY + 1) * 0.5, (bayW - 10) * 0.5, (glassH - 2) * 0.5);
            // Center vertical mullion back to matte!
            rCtx.fillStyle = 'rgb(208,208,208)';
            rCtx.fillRect((x + bayW * 0.5 - 2) * 0.5, glassY * 0.5, 2, glassH * 0.5);
            mCtx.fillStyle = 'rgb(54,54,54)';
            mCtx.fillRect((x + bayW * 0.5 - 2) * 0.5, glassY * 0.5, 2, glassH * 0.5);
          }

          // Subtle architectural glass reflection sheen accent
          dCtx.fillStyle = 'rgba(225, 245, 255, 0.18)';
          dCtx.beginPath();
          dCtx.moveTo(x + 8, glassY + 4);
          dCtx.lineTo(x + bayW * 0.56, glassY + 4);
          dCtx.lineTo(x + bayW * 0.24, glassY + glassH - 4);
          dCtx.lineTo(x + 8, glassY + glassH - 4);
          dCtx.closePath();
          dCtx.fill();

          dCtx.fillStyle = style.mullion;
          dCtx.fillRect(x, glassY, 5, glassH);
          dCtx.fillRect(x + bayW * 0.5 - 1, glassY, 3, glassH);

          windows.push({
            rank: 0,
            color: style.litColors[Math.floor(rand() * style.litColors.length)],
            brightness: 0.65 + rand() * 0.35,
            ex: (x + 5) * 0.5,
            ey: (glassY + 3) * 0.5,
            ew: (bayW - 10) * 0.5,
            eh: (glassH - 6) * 0.5,
            kind: 'commercial'
          });
        }
      }
    }

    windows.forEach((w, idx) => { w.rank = (idx + 0.5) / windows.length; });
    for (let i = windows.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = windows[i].rank;
      windows[i].rank = windows[j].rank;
      windows[j].rank = tmp;
    }

    const diffTex = new THREE.CanvasTexture(diffCanvas);
    diffTex.wrapS = THREE.RepeatWrapping;
    diffTex.wrapT = THREE.RepeatWrapping;
    diffTex.colorSpace = THREE.SRGBColorSpace;
    diffTex.anisotropy = 4;

    const emisTex = new THREE.CanvasTexture(emisCanvas);
    emisTex.wrapS = THREE.RepeatWrapping;
    emisTex.wrapT = THREE.RepeatWrapping;
    emisTex.colorSpace = THREE.SRGBColorSpace;

    const matOpts = {
      map: diffTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: emisTex,
      emissiveIntensity: 0.0,
      roughness: style.roughness,
      metalness: style.metalness
    };
    if (roughCanvas && metalCanvas) {
      const roughTex = new THREE.CanvasTexture(roughCanvas);
      roughTex.wrapS = THREE.RepeatWrapping;
      roughTex.wrapT = THREE.RepeatWrapping;
      const metalTex = new THREE.CanvasTexture(metalCanvas);
      metalTex.wrapS = THREE.RepeatWrapping;
      metalTex.wrapT = THREE.RepeatWrapping;
      matOpts.roughnessMap = roughTex;
      matOpts.metalnessMap = metalTex;
      matOpts.envMapIntensity = 1.6;
    }

    const mat = new THREE.MeshStandardMaterial(matOpts);
    mat.userData.kind = style.kind;
    mat.userData.updateWindowLighting = (litFractionMean, litFractionStd) => {
      eCtx.globalAlpha = 1.0;
      eCtx.fillStyle = '#000000';
      eCtx.fillRect(0, 0, 256, 512);

      const styleFrac =
        litFractionMean <= 0
          ? 0
          : Math.max(0, Math.min(1, litFractionMean + style.varianceSign * litFractionStd));

      let litCount = 0;
      if (styleFrac > 0) {
        for (let i = 0; i < windows.length; i++) {
          const win = windows[i];
          if (win.rank < styleFrac) {
            litCount++;
            eCtx.globalAlpha = win.brightness;
            eCtx.fillStyle = win.color;
            eCtx.fillRect(win.ex + 1, win.ey + 1, win.ew - 2, win.eh - 2);
            if (win.kind === 'commercial') {
              eCtx.globalAlpha = win.brightness * 0.45;
              eCtx.fillStyle = '#ffffff';
              eCtx.fillRect(win.ex + 2, win.ey + 2, win.ew - 4, 4);
            }
          }
        }
        eCtx.globalAlpha = 1.0;
      }
      emisTex.needsUpdate = true;
      return { litCount, totalCount: windows.length };
    };

    return mat;
  });
}

// Traditional Old Pune Wada / Peth Heritage Facade Materials (Ochre, Lime-Cream, Brick-Coral, Warm Sandstone!)
function createTraditionalWadaMaterials() {
  const palettes = [
    { wall: '#e4cca4', trim: '#6b3e26', shutter: '#3c5b4b', band: '#b56e45', seed: 5101 }, // Peshwa Ochre & Teak
    { wall: '#eadec8', trim: '#593422', shutter: '#3e5266', band: '#9e5c3b', seed: 5202 }, // Lime-Cream Wada & Indigo Shutters
    { wall: '#d8a684', trim: '#5e3420', shutter: '#4a3525', band: '#8f462c', seed: 5303 }, // Terracotta-Brick Peth House
    { wall: '#d9c9a8', trim: '#613c24', shutter: '#543e2a', band: '#9c7852', seed: 5404 }  // Heritage Sandstone Wada
  ];

  return palettes.map((pal) => {
    const rand = mulberry32(pal.seed);
    const diffC = document.createElement('canvas');
    diffC.width = 512;
    diffC.height = 512;
    const ctx = diffC.getContext('2d');

    const emisC = document.createElement('canvas');
    emisC.width = 256;
    emisC.height = 256;
    const eCtx = emisC.getContext('2d');
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, 256, 256);

    ctx.fillStyle = pal.wall;
    ctx.fillRect(0, 0, 512, 512);
    // Subtle hand-plastered lime wall grain
    for (let i = 0; i < 4000; i++) {
      const gx = rand() * 512;
      const gy = rand() * 512;
      ctx.fillStyle = rand() < 0.5 ? 'rgba(90,60,35,0.06)' : 'rgba(255,248,232,0.06)';
      ctx.fillRect(gx, gy, 3, 2);
    }

    const flH = 512 / WADA_TEX_FLOORS;
    const bW = 512 / WADA_TEX_BAYS;
    const windows = [];

    for (let f = 0; f < WADA_TEX_FLOORS; f++) {
      const y0 = f * flH;
      // Traditional carved wooden horizontal lintel & stone cornice band between floors
      ctx.fillStyle = pal.band;
      ctx.fillRect(0, y0 + flH - 12, 512, 12);
      ctx.fillStyle = pal.trim;
      ctx.fillRect(0, y0 + flH - 16, 512, 5);

      for (let b = 0; b < WADA_TEX_BAYS; b++) {
        const x0 = b * bW;
        // Arched wooden Wada window with twin louvered teak shutters!
        const wx = x0 + 28;
        const wy = y0 + 22;
        const ww = bW - 56;
        const wh = flH - 46;

        // Carved teak surround frame + decorative top arch
        ctx.fillStyle = pal.trim;
        ctx.fillRect(wx - 6, wy - 5, ww + 12, wh + 10);
        ctx.beginPath();
        ctx.arc(wx + ww * 0.5, wy + 12, ww * 0.5 + 4, Math.PI, 0);
        ctx.fill();

        // Dark recessed interior glass pane
        ctx.fillStyle = '#262328';
        ctx.fillRect(wx + 6, wy + 6, ww - 12, wh - 10);

        // Louvered wooden side shutters flanking the window
        ctx.fillStyle = pal.shutter;
        ctx.fillRect(wx - 12, wy + 4, 12, wh - 6);
        ctx.fillRect(wx + ww, wy + 4, 12, wh - 6);
        // Teak window bars (जाळी)
        ctx.fillStyle = pal.trim;
        ctx.fillRect(wx + ww * 0.5 - 2, wy + 4, 4, wh - 6);
        ctx.fillRect(wx + 4, wy + wh * 0.5, ww - 8, 3);

        windows.push({
          rank: 0,
          color: rand() < 0.65 ? '#ffda8e' : '#ffbf66',
          brightness: 0.68 + rand() * 0.3,
          ex: (wx + 6) * 0.5,
          ey: (wy + 6) * 0.5,
          ew: (ww - 12) * 0.5,
          eh: (wh - 10) * 0.5
        });
      }
    }

    windows.forEach((w, i) => { w.rank = (i + 0.5) / windows.length; });
    for (let i = windows.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = windows[i].rank;
      windows[i].rank = windows[j].rank;
      windows[j].rank = tmp;
    }

    const diffTex = new THREE.CanvasTexture(diffC);
    diffTex.wrapS = THREE.RepeatWrapping;
    diffTex.wrapT = THREE.RepeatWrapping;
    diffTex.colorSpace = THREE.SRGBColorSpace;
    diffTex.anisotropy = 4;

    const emisTex = new THREE.CanvasTexture(emisC);
    emisTex.wrapS = THREE.RepeatWrapping;
    emisTex.wrapT = THREE.RepeatWrapping;
    emisTex.colorSpace = THREE.SRGBColorSpace;

    const mat = new THREE.MeshStandardMaterial({
      map: diffTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: emisTex,
      emissiveIntensity: 0.0,
      roughness: 0.92,
      metalness: 0.0
    });
    mat.userData.kind = 'traditional_wada';
    mat.userData.updateWindowLighting = (litFractionMean) => {
      eCtx.globalAlpha = 1.0;
      eCtx.fillStyle = '#000000';
      eCtx.fillRect(0, 0, 256, 256);
      const frac = Math.max(0, Math.min(1, litFractionMean * 1.1));
      let litCount = 0;
      if (frac > 0) {
        for (const win of windows) {
          if (win.rank < frac) {
            litCount++;
            eCtx.globalAlpha = win.brightness;
            eCtx.fillStyle = win.color;
            eCtx.fillRect(win.ex, win.ey, win.ew, win.eh);
          }
        }
        eCtx.globalAlpha = 1.0;
      }
      emisTex.needsUpdate = true;
      return { litCount, totalCount: windows.length };
    };
    return mat;
  });
}

function appendBoxWalls(builder, { x, yStart, z, w, shaftH, d, rotY, floors }, bayWidth, texFloors, texBays) {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const y0 = yStart;
  const y1 = yStart + shaftH;
  const vRepeat = floors / texFloors;
  const uRepeatW = Math.max(1, Math.round(w / bayWidth)) / texBays;
  const uRepeatD = Math.max(1, Math.round(d / bayWidth)) / texBays;

  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const toWorld = (lx, ly, lz) => [x + lx * cos + lz * sin, ly, z - lx * sin + lz * cos];
  const normToWorld = (nx, nz) => [nx * cos + nz * sin, 0, -nx * sin + nz * cos];

  const faces = [
    { pts: [[-hw, y0, hd], [hw, y0, hd], [hw, y1, hd], [-hw, y1, hd]], n: [0, 1], uMax: uRepeatW },
    { pts: [[hw, y0, -hd], [-hw, y0, -hd], [-hw, y1, -hd], [hw, y1, -hd]], n: [0, -1], uMax: uRepeatW },
    { pts: [[hw, y0, hd], [hw, y0, -hd], [hw, y1, -hd], [hw, y1, hd]], n: [1, 0], uMax: uRepeatD },
    { pts: [[-hw, y0, -hd], [-hw, y0, hd], [-hw, y1, hd], [-hw, y1, -hd]], n: [-1, 0], uMax: uRepeatD }
  ];

  for (const face of faces) {
    const baseIdx = builder.positions.length / 3;
    const [wnx, wny, wnz] = normToWorld(face.n[0], face.n[1]);
    const uvs = [[0, 0], [face.uMax, 0], [face.uMax, vRepeat], [0, vRepeat]];
    for (let k = 0; k < 4; k++) {
      const [wx, wy, wz] = toWorld(...face.pts[k]);
      builder.positions.push(wx, wy, wz);
      builder.normals.push(wnx, wny, wnz);
      builder.uvs.push(uvs[k][0], uvs[k][1]);
    }
    builder.indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
  }
}

export class NativePuneBuildingSystem {
  constructor() {
    this.staticBuildings = staticLoader.loadBuildingsData();
    this.config = {
      floorHeightResidential: 3.5,
      floorHeightCommercial: 4.2,
      groundStiltHeight: 4.6,
      minFloorsResidential: 10,
      maxFloorsResidential: 24,
      minFloorsCommercial: 10,
      maxFloorsCommercial: 22,
      distribution: { residential: 0.68, commercial: 0.32 },
      residentialBalconies: { enabled: true, depth: 1.55, railingHeight: 1.12 },
      groundParkingPillars: { enabled: true, spacing: 5.8, size: 0.75 },
      ...(this.staticBuildings.config || {})
    };
    this.materials = createArchitecturalMaterials();
    this.wadaMaterials = createTraditionalWadaMaterials();
    this.beaconMat = new THREE.MeshBasicMaterial({ color: '#ff2b3a' });
    this.stiltLightMat = new THREE.MeshBasicMaterial({ color: '#ffe0a3' });
    this.commercialLobbyMat = new THREE.MeshStandardMaterial({
      color: '#2c4864',
      emissive: new THREE.Color('#cce6ff'),
      emissiveIntensity: 0.0,
      roughness: 0.12,
      metalness: 0.82,
      envMapIntensity: 1.5
    });
    this.residentialLobbyMat = new THREE.MeshStandardMaterial({
      color: '#524b44',
      emissive: new THREE.Color('#ffdca0'),
      emissiveIntensity: 0.0,
      roughness: 0.88,
      metalness: 0.0
    });
    this.techParkSignMats = [];
    this.beaconMesh = null;
    this.stiltLightMesh = null;
    this.counts = {
      residential: 0,
      commercial: 0,
      traditionalWadas: 0,
      techParks: 0,
      residentialBorders: 0,
      total: 0,
      balconies: 0,
      pillars: 0
    };
    this.lastLightStats = { litCount: 0, totalCount: 0, actualLitFraction: 0 };
  }

  buildIntoWorld(map, root) {
    const cfg = this.config;
    const precompiledTowers = this.staticBuildings.towers || [];
    const precompiledWadas = this.staticBuildings.traditionalWadas || [];
    const precompiledTechParks = this.staticBuildings.techParks || [];

    const builders = this.materials.map(() => ({ positions: [], normals: [], uvs: [], indices: [] }));
    const wadaBuilders = this.wadaMaterials.map(() => ({ positions: [], normals: [], uvs: [], indices: [] }));

    const pillars = [];
    const pillarPlinths = [];
    const resCores = [];
    const comCores = [];
    const podiumSlabs = [];
    const stiltLights = [];
    const balconySlabs = [];
    const balconyRailings = [];
    const roofSlabs = [];
    const rooftops = [];
    const beacons = [];

    // Residential compound border walls, stone caps, gate pillars & paved pads
    const borderWalls = [];
    const borderCaps = [];
    const borderPillars = [];
    const borderPads = [];

    // Traditional Old City Wada roofs, teak balconies, stone plinths & shopfronts
    const wadaRoofsTerracotta = [];
    const wadaRoofsSlate = [];
    const wadaPlinths = [];
    const wadaBalconies = [];
    const wadaShopfronts = [];

    const pillarSpace = Math.max(3.8, cfg.groundParkingPillars.spacing);
    const pillarSize = cfg.groundParkingPillars.size;
    const balDepth = cfg.residentialBalconies.depth;
    const balRailH = cfg.residentialBalconies.railingHeight;

    let resCount = 0;
    let comCount = 0;

    // 1. BUILD MODERN OUTER PUNE HIGH-RISES (Residential + Compound Borders & Commercial Reflective Glass Towers)
    for (const raw of precompiledTowers) {
      const baseY = map.getHeightAt(raw.x, raw.z);
      if (baseY > 18) continue;

      const stiltH = cfg.groundParkingPillars.enabled ? (raw.stiltH || cfg.groundStiltHeight) : 0;
      const shaftH = raw.floors * raw.floorH;
      const t = {
        ...raw,
        baseY,
        yStart: baseY + stiltH,
        stiltH,
        shaftH,
        totalTopY: baseY + stiltH + shaftH
      };

      if (t.kind === 'residential') resCount++;
      else comCount++;

      // Register exact rotated OBB collider
      const halfW = t.w * 0.5 + (t.kind === 'residential' ? 0.3 : 0);
      const halfL = t.d * 0.5 + (t.kind === 'residential' ? 0.3 : 0);
      const cosR = Math.abs(Math.cos(t.rotY));
      const sinR = Math.abs(Math.sin(t.rotY));
      const extX = halfW * cosR + halfL * sinR;
      const extZ = halfW * sinR + halfL * cosR;
      map.buildingColliders.push({
        x: t.x,
        z: t.z,
        fx: Math.sin(t.rotY),
        fz: Math.cos(t.rotY),
        halfW,
        halfL,
        boundR: Math.hypot(halfW, halfL),
        minX: t.x - extX,
        maxX: t.x + extX,
        minZ: t.z - extZ,
        maxZ: t.z + extZ
      });

      const bayW = t.kind === 'commercial' ? BAY_WIDTH_COMMERCIAL : BAY_WIDTH_RESIDENTIAL;
      appendBoxWalls(builders[t.styleIdx], t, bayW, TEX_FLOORS, TEX_BAYS);

      const cos = Math.cos(t.rotY);
      const sin = Math.sin(t.rotY);
      const localToWorld = (lx, ly, lz) => [t.x + lx * cos + lz * sin, ly, t.z - lx * sin + lz * cos];

      // Stilt parking pillars & lobby core
      if (t.stiltH > 0.5) {
        podiumSlabs.push({ x: t.x, y: t.yStart - 0.22, z: t.z, w: t.w + 0.55, h: 0.46, d: t.d + 0.55, rotY: t.rotY });
        const coreScale = t.kind === 'commercial' ? 0.5 : 0.36;
        const coreObj = { x: t.x, y: t.baseY + t.stiltH * 0.5 - 1.5, z: t.z, w: t.w * coreScale, h: t.stiltH + 3.0, d: t.d * coreScale, rotY: t.rotY };
        if (t.kind === 'commercial') comCores.push(coreObj);
        else resCores.push(coreObj);

        const nx = Math.max(2, Math.round((t.w - 1.2) / pillarSpace) + 1);
        const nz = Math.max(2, Math.round((t.d - 1.2) / pillarSpace) + 1);
        const halfPx = t.w * 0.5 - pillarSize * 0.75;
        const halfPz = t.d * 0.5 - pillarSize * 0.75;

        for (let ix = 0; ix < nx; ix++) {
          const lx = -halfPx + (ix / (nx - 1)) * (halfPx * 2);
          for (let iz = 0; iz < nz; iz++) {
            if (ix > 0 && ix < nx - 1 && iz > 0 && iz < nz - 1) continue;
            const lz = -halfPz + (iz / (nz - 1)) * (halfPz * 2);
            const [px, py, pz] = localToWorld(lx, t.baseY + t.stiltH * 0.5 - 1.5, lz);
            pillars.push({ x: px, y: py, z: pz, s: pillarSize, h: t.stiltH + 3.0, rotY: t.rotY });
            const [bx, by, bz] = localToWorld(lx, t.baseY + 0.15, lz);
            pillarPlinths.push({ x: bx, y: by, z: bz, s: pillarSize * 1.15, h: 1.9, rotY: t.rotY });
          }
        }

        for (const [lx, lz] of [[t.w * 0.34, t.d * 0.34], [-t.w * 0.34, t.d * 0.34], [t.w * 0.34, -t.d * 0.34], [-t.w * 0.34, -t.d * 0.34]]) {
          const [sx, sy, sz] = localToWorld(lx, t.yStart - 0.5, lz);
          stiltLights.push({ x: sx, y: sy, z: sz, rotY: t.rotY });
        }
      }

      // Residential Protruding 3D Balconies + Individual Compound Boundary Wall (Border around EVERY residential tower!)
      if (t.kind === 'residential') {
        if (cfg.residentialBalconies.enabled) {
          const bayCountW = Math.max(2, Math.round(t.w / BAY_WIDTH_RESIDENTIAL));
          const bayStepW = t.w / bayCountW;
          const balW = bayStepW * 0.72;
          const bayCountD = Math.max(2, Math.round(t.d / BAY_WIDTH_RESIDENTIAL));
          const bayStepD = t.d / bayCountD;
          const balD = bayStepD * 0.72;

          for (let f = 0; f < t.floors; f += 3) {
            const floorY = t.yStart + f * t.floorH;
            for (const sideZ of [1, -1]) {
              for (let b = 0; b < bayCountW; b += 2) {
                const lx = -t.w * 0.5 + (b + 0.5) * bayStepW;
                const [sx, sy, sz] = localToWorld(lx, floorY + 0.12, sideZ * (t.d * 0.5 + balDepth * 0.5));
                balconySlabs.push({ x: sx, y: sy, z: sz, w: balW * 1.15, h: 0.24, d: balDepth, rotY: t.rotY });
                const [rx, ry, rz] = localToWorld(lx, floorY + 0.24 + balRailH * 0.5, sideZ * (t.d * 0.5 + balDepth - 0.08));
                balconyRailings.push({ x: rx, y: ry, z: rz, w: balW * 1.15, h: balRailH, d: 0.14, rotY: t.rotY });
              }
            }
            for (const sideX of [1, -1]) {
              for (let b = 0; b < bayCountD; b += 2) {
                const lz = -t.d * 0.5 + (b + 0.5) * bayStepD;
                const [sx, sy, sz] = localToWorld(sideX * (t.w * 0.5 + balDepth * 0.5), floorY + 0.12, lz);
                balconySlabs.push({ x: sx, y: sy, z: sz, w: balDepth, h: 0.24, d: balD * 1.15, rotY: t.rotY });
                const [rx, ry, rz] = localToWorld(sideX * (t.w * 0.5 + balDepth - 0.08), floorY + 0.24 + balRailH * 0.5, lz);
                balconyRailings.push({ x: rx, y: ry, z: rz, w: 0.14, h: balRailH, d: balD * 1.15, rotY: t.rotY });
              }
            }
          }
        }

        // Individual Residential Compound Boundary Wall (border + coping + pillars + 5.2m wide front entry gate!)
        const bw = t.w + 7.2;
        const bd = t.d + 7.2;
        const hbw = bw * 0.5;
        const hbd = bd * 0.5;
        const wallH = 1.78;
        const gateW = Math.min(5.2, bw * 0.34);
        const frontSegW = (bw - gateW) * 0.5;

        borderPads.push({ x: t.x, y: t.baseY + 0.06, z: t.z, w: bw - 0.3, h: 0.12, d: bd - 0.3, rotY: t.rotY });

        const addWallSeg = (lx, lz, sw, sd) => {
          const [wx, wy, wz] = localToWorld(lx, t.baseY + wallH * 0.5 - 0.1, lz);
          borderWalls.push({ x: wx, y: wy, z: wz, w: sw, h: wallH + 0.2, d: sd, rotY: t.rotY });
          const [cx, cy, cz] = localToWorld(lx, t.baseY + wallH + 0.04, lz);
          borderCaps.push({ x: cx, y: cy, z: cz, w: sw + 0.12, h: 0.14, d: sd + 0.12, rotY: t.rotY });
        };
        // Back (-Z), Left (-X), Right (+X), and Split Front (+Z with entry gate gap)
        addWallSeg(0, -hbd, bw, 0.32);
        addWallSeg(-hbw, 0, 0.32, bd);
        addWallSeg(hbw, 0, 0.32, bd);
        addWallSeg(-(gateW * 0.5 + frontSegW * 0.5), hbd, frontSegW, 0.32);
        addWallSeg(gateW * 0.5 + frontSegW * 0.5, hbd, frontSegW, 0.32);

        // 4 corner pillars + 2 grand entry gate pillars
        for (const [px, pz, tall] of [
          [-hbw, -hbd, false], [hbw, -hbd, false], [-hbw, hbd, false], [hbw, hbd, false],
          [-gateW * 0.5, hbd, true], [gateW * 0.5, hbd, true]
        ]) {
          const [wx, wy, wz] = localToWorld(px, t.baseY + (tall ? 1.15 : 0.98), pz);
          borderPillars.push({ x: wx, y: wy, z: wz, s: tall ? 0.56 : 0.46, h: tall ? 2.4 : 2.05, rotY: t.rotY });
        }
      }

      // Roof deck, penthouse/water tank & aviation beacon
      roofSlabs.push({ x: t.x, y: t.totalTopY + 0.35, z: t.z, w: t.w + 0.4, h: 0.7, d: t.d + 0.4, rotY: t.rotY });
      rooftops.push({
        x: t.x, y: t.totalTopY + 2.4, z: t.z,
        w: t.w * (t.kind === 'commercial' ? 0.52 : 0.38),
        h: t.kind === 'commercial' ? 3.8 : 4.6,
        d: t.d * (t.kind === 'commercial' ? 0.52 : 0.38),
        rotY: t.rotY
      });
      if (t.hasBeacon) beacons.push(new THREE.Vector3(t.x, t.totalTopY + 5.6, t.z));
    }

    // 2. BUILD OLD CITY TRADITIONAL PUNE WADA HOUSES (2-4 floors, wooden balconies, Mangalore red tiled roofs!)
    let wadaCount = 0;
    for (const wd of precompiledWadas) {
      const baseY = map.getHeightAt(wd.x, wd.z);
      if (baseY > 20) continue;
      wadaCount++;

      const plinthH = 0.85;
      const shaftH = wd.floors * wd.floorH;
      const topY = baseY + plinthH + shaftH;

      appendBoxWalls(
        wadaBuilders[wd.wallPaletteIdx % wadaBuilders.length],
        { x: wd.x, yStart: baseY + plinthH, z: wd.z, w: wd.w, shaftH, d: wd.d, rotY: wd.rotY, floors: wd.floors },
        BAY_WIDTH_WADA,
        WADA_TEX_FLOORS,
        WADA_TEX_BAYS
      );

      // Basalt stone plinth extending into terrain
      wadaPlinths.push({ x: wd.x, y: baseY - 0.65, z: wd.z, w: wd.w + 0.55, h: 3.0, d: wd.d + 0.55, rotY: wd.rotY });

      // Overhanging pitched Mangalore red terracotta tiled roof (कौलारू छत)!
      const roofH = Math.min(3.4, Math.max(2.1, Math.min(wd.w, wd.d) * 0.25));
      const roofObj = { x: wd.x, y: topY + roofH * 0.5 - 0.14, z: wd.z, w: wd.w + 1.9, h: roofH, d: wd.d + 1.9, rotY: wd.rotY };
      if (wd.roofPaletteIdx === 0) wadaRoofsTerracotta.push(roofObj);
      else wadaRoofsSlate.push(roofObj);

      const cos = Math.cos(wd.rotY);
      const sin = Math.sin(wd.rotY);
      // Carved dark-teak overhanging traditional Wada balconies (झरोखा) on upper floors
      if (wd.hasBalcony) {
        for (let f = 1; f < wd.floors; f++) {
          const by = baseY + plinthH + f * wd.floorH + 0.45;
          for (const sideZ of [1, -1]) {
            const lz = sideZ * (wd.d * 0.5 + 0.52);
            wadaBalconies.push({
              x: wd.x + lz * sin,
              y: by,
              z: wd.z + lz * cos,
              w: wd.w * 0.66,
              h: 1.05,
              d: 0.96,
              rotY: wd.rotY
            });
          }
        }
      }
      // Traditional ground-floor wooden veranda / Peth shopfront overhang
      if (wd.hasShopfront) {
        const lz = wd.d * 0.5 + 0.62;
        wadaShopfronts.push({
          x: wd.x + lz * sin,
          y: baseY + plinthH + 2.8,
          z: wd.z + lz * cos,
          w: wd.w * 0.86,
          h: 0.24,
          d: 1.25,
          rotY: wd.rotY
        });
      }

      // Register OBB collider for every Old City Wada
      const halfW = wd.w * 0.5 + 0.3;
      const halfL = wd.d * 0.5 + 0.3;
      const cosR = Math.abs(Math.cos(wd.rotY));
      const sinR = Math.abs(Math.sin(wd.rotY));
      const extX = halfW * cosR + halfL * sinR;
      const extZ = halfW * sinR + halfL * cosR;
      map.buildingColliders.push({
        x: wd.x,
        z: wd.z,
        fx: Math.sin(wd.rotY),
        fz: Math.cos(wd.rotY),
        halfW,
        halfL,
        boundR: Math.hypot(halfW, halfL),
        minX: wd.x - extX,
        maxX: wd.x + extX,
        minZ: wd.z - extZ,
        maxZ: wd.z + extZ
      });
    }

    // 3. BUILD TECH PARK CAMPUSES AROUND ALL OFFICIAL (COMMERCIAL) BUILDING CLUSTERS!
    const tpPlazas = [];
    const tpLowWalls = [];
    const tpGlassFences = [];
    const tpHedges = [];
    const tpArchPillars = [];
    const tpArchBeams = [];

    for (const tp of precompiledTechParks) {
      const spanX = tp.maxX - tp.minX;
      const spanZ = tp.maxZ - tp.minZ;
      if (spanX < 25 || spanZ < 25) continue;
      const baseY = map.getHeightAt(tp.centerX, tp.centerZ);
      const gateW = Math.min(14, spanX * 0.28);
      const segW = Math.max(4, (spanX - gateW) * 0.5);

      // Sleek corporate granite plaza paving across the entire Tech Park campus!
      tpPlazas.push({ x: tp.centerX, y: baseY + 0.08, z: tp.centerZ, w: spanX, h: 0.16, d: spanZ });

      // Tech Park perimeter low granite wall + toughened glass/steel corporate fence + manicured green hedge!
      const addTpEdge = (ex, ez, ew, ed, isZ) => {
        tpLowWalls.push({ x: ex, y: baseY + 0.45, z: ez, w: ew, h: 0.9, d: ed });
        tpGlassFences.push({ x: ex, y: baseY + 1.38, z: ez, w: isZ ? ew - 0.2 : 0.14, h: 0.98, d: isZ ? 0.14 : ed - 0.2 });
        const hx = ex + (isZ ? 0 : ex < tp.centerX ? 1.05 : -1.05);
        const hz = ez + (isZ ? (ez < tp.centerZ ? 1.05 : -1.05) : 0);
        tpHedges.push({ x: hx, y: baseY + 0.58, z: hz, w: isZ ? Math.max(2, ew - 1.2) : 1.15, h: 0.95, d: isZ ? 1.15 : Math.max(2, ed - 1.2) });
      };

      addTpEdge(tp.centerX, tp.minZ, spanX, 0.48, true);
      addTpEdge(tp.minX, tp.centerZ, 0.48, spanZ, false);
      addTpEdge(tp.maxX, tp.centerZ, 0.48, spanZ, false);
      addTpEdge(tp.minX + segW * 0.5, tp.maxZ, segW, 0.48, true);
      addTpEdge(tp.maxX - segW * 0.5, tp.maxZ, segW, 0.48, true);

      // Modern illuminated Tech Park Entrance Archway Gate + Bilingual Signboard on South edge!
      const gx = tp.centerX;
      const gz = tp.maxZ;
      tpArchPillars.push({ x: gx - gateW * 0.5, y: baseY + 3.4, z: gz, w: 1.1, h: 6.8, d: 1.1 });
      tpArchPillars.push({ x: gx + gateW * 0.5, y: baseY + 3.4, z: gz, w: 1.1, h: 6.8, d: 1.1 });
      tpArchBeams.push({ x: gx, y: baseY + 6.5, z: gz, w: gateW + 1.8, h: 1.5, d: 0.9 });

      const signTex = createTechParkSignTexture(tp.name, tp.marathiName);
      const signMat = new THREE.MeshBasicMaterial({ map: signTex, color: '#e6eff8' });
      this.techParkSignMats.push(signMat);
      const signPlaneF = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(9.5, gateW - 0.8), 2.2), signMat);
      signPlaneF.position.set(gx, baseY + 6.6, gz + 0.48);
      const signPlaneB = signPlaneF.clone();
      signPlaneB.position.z = gz - 0.48;
      signPlaneB.rotation.y = Math.PI;
      root.add(signPlaneF, signPlaneB);
    }

    this.counts = {
      residential: resCount,
      commercial: comCount,
      traditionalWadas: wadaCount,
      techParks: precompiledTechParks.length,
      residentialBorders: resCount,
      total: resCount + comCount + wadaCount,
      balconies: balconySlabs.length,
      pillars: pillars.length
    };

    // Mount merged modern facade meshes (4 draw calls)
    builders.forEach((b, sIdx) => {
      if (!b.positions.length) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uvs, 2));
      geo.setIndex(b.indices);
      root.add(new THREE.Mesh(geo, this.materials[sIdx]));
    });

    // Mount merged Old City Traditional Wada facade meshes (4 draw calls)
    wadaBuilders.forEach((b, sIdx) => {
      if (!b.positions.length) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uvs, 2));
      geo.setIndex(b.indices);
      root.add(new THREE.Mesh(geo, this.wadaMaterials[sIdx]));
    });

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const roofGeo = new THREE.ConeGeometry(0.78, 1.0, 4);
    roofGeo.rotateY(Math.PI * 0.25);
    const dummy = new THREE.Object3D();

    const addInstancedBoxes = (items, mat, getScale, geo = boxGeo) => {
      if (!items.length) return null;
      const inst = new THREE.InstancedMesh(geo, mat, items.length);
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const [sx, sy, sz] = getScale(it);
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(0, it.rotY || 0, 0);
        dummy.scale.set(sx, sy, sz);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      root.add(inst);
      return inst;
    };

    // High-rise stilt pillars, lobbies, balconies & rooftops
    addInstancedBoxes(pillars, new THREE.MeshStandardMaterial({ color: '#b8b2a8', roughness: 0.88 }), (p) => [p.s, p.h, p.s]);
    addInstancedBoxes(pillarPlinths, new THREE.MeshStandardMaterial({ color: '#5c5955', roughness: 0.9 }), (p) => [p.s, p.h, p.s]);
    addInstancedBoxes(podiumSlabs, new THREE.MeshStandardMaterial({ color: '#8f8980', roughness: 0.86 }), (s) => [s.w, s.h, s.d]);
    addInstancedBoxes(resCores, this.residentialLobbyMat, (c) => [c.w, c.h, c.d]);
    addInstancedBoxes(comCores, this.commercialLobbyMat, (c) => [c.w, c.h, c.d]);
    this.stiltLightMesh = addInstancedBoxes(stiltLights, this.stiltLightMat, () => [1.6, 0.14, 0.3]);
    addInstancedBoxes(balconySlabs, new THREE.MeshStandardMaterial({ color: '#d8cbb8', roughness: 0.82 }), (b) => [b.w, b.h, b.d]);
    addInstancedBoxes(balconyRailings, new THREE.MeshStandardMaterial({ color: '#616d7a', roughness: 0.84, metalness: 0.04 }), (b) => [b.w, b.h, b.d]);
    addInstancedBoxes(roofSlabs, new THREE.MeshStandardMaterial({ color: '#6b6f78', roughness: 0.88 }), (r) => [r.w, r.h, r.d]);
    addInstancedBoxes(rooftops, new THREE.MeshStandardMaterial({ color: '#565c66', roughness: 0.88 }), (r) => [r.w, r.h, r.d]);

    // Residential compound borders (walls, stone coping caps, corner/gate pillars & courtyard paving)
    addInstancedBoxes(borderPads, new THREE.MeshStandardMaterial({ color: '#7d7a74', roughness: 0.94 }), (b) => [b.w, b.h, b.d]);
    addInstancedBoxes(borderWalls, new THREE.MeshStandardMaterial({ color: '#dfd2bc', roughness: 0.9 }), (b) => [b.w, b.h, b.d]);
    addInstancedBoxes(borderCaps, new THREE.MeshStandardMaterial({ color: '#7a5a48', roughness: 0.88 }), (b) => [b.w, b.h, b.d]);
    addInstancedBoxes(borderPillars, new THREE.MeshStandardMaterial({ color: '#cbb99e', roughness: 0.86 }), (p) => [p.s, p.h, p.s]);

    // Old City Traditional Pune Wada architectural pieces (Mangalore clay roofs, teak balconies, stone plinths)
    addInstancedBoxes(wadaPlinths, new THREE.MeshStandardMaterial({ color: '#655d55', roughness: 0.95 }), (b) => [b.w, b.h, b.d]);
    addInstancedBoxes(wadaRoofsTerracotta, new THREE.MeshStandardMaterial({ color: '#a3442e', roughness: 0.88 }), (r) => [r.w, r.h, r.d], roofGeo);
    addInstancedBoxes(wadaRoofsSlate, new THREE.MeshStandardMaterial({ color: '#524b47', roughness: 0.9 }), (r) => [r.w, r.h, r.d], roofGeo);
    addInstancedBoxes(wadaBalconies, new THREE.MeshStandardMaterial({ color: '#5a3622', roughness: 0.86 }), (b) => [b.w, b.h, b.d]);
    addInstancedBoxes(wadaShopfronts, new THREE.MeshStandardMaterial({ color: '#7c4b30', roughness: 0.88 }), (b) => [b.w, b.h, b.d]);

    // Tech Park Campuses around all clusters of Official/Commercial buildings!
    addInstancedBoxes(tpPlazas, new THREE.MeshStandardMaterial({ color: '#8f969e', roughness: 0.9 }), (b) => [b.w, b.h, b.d]);
    addInstancedBoxes(tpLowWalls, new THREE.MeshStandardMaterial({ color: '#394654', roughness: 0.84 }), (b) => [b.w, b.h, b.d]);
    addInstancedBoxes(
      tpGlassFences,
      new THREE.MeshStandardMaterial({ color: '#7cc6e8', roughness: 0.18, metalness: 0.45, transparent: true, opacity: 0.62 }),
      (b) => [b.w, b.h, b.d]
    );
    addInstancedBoxes(tpHedges, new THREE.MeshStandardMaterial({ color: '#2d6338', roughness: 0.92 }), (b) => [b.w, b.h, b.d]);
    addInstancedBoxes(tpArchPillars, new THREE.MeshStandardMaterial({ color: '#223447', roughness: 0.52, metalness: 0.35 }), (b) => [b.w, b.h, b.d]);
    addInstancedBoxes(tpArchBeams, new THREE.MeshStandardMaterial({ color: '#1b2b3d', roughness: 0.45, metalness: 0.4 }), (b) => [b.w, b.h, b.d]);

    if (beacons.length) {
      const bInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.68, 8, 8), this.beaconMat, beacons.length);
      beacons.forEach((p, idx) => {
        dummy.position.copy(p);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bInst.setMatrixAt(idx, dummy.matrix);
      });
      bInst.instanceMatrix.needsUpdate = true;
      this.beaconMesh = bInst;
      root.add(bInst);
    }
  }

  // Synchronized with getCityLightDistribution(timingId) + live dynamic sky PMREM reflections on commercial glass!
  applyTiming(timingId, skyEnvMap = null) {
    const cfg = TIMINGS[timingId].lights;
    const dist = getCityLightDistribution(timingId);

    // Commercial official glass reflection strength: crisp & bright in morning, day & evening!
    const glassReflectByTiming = {
      early_morning: 1.15,
      mid_morning: 1.75,
      afternoon: 1.85,
      pre_evening: 2.05,
      dusk: 1.4,
      late_night: 0.42
    };
    const glassEnvInt = glassReflectByTiming[timingId] ?? 1.4;

    let totalLit = 0;
    let totalWindows = 0;
    for (const mat of [...this.materials, ...this.wadaMaterials]) {
      if (mat.userData.updateWindowLighting) {
        const res = mat.userData.updateWindowLighting(dist.litFractionMean, dist.litFractionStd);
        totalLit += res.litCount;
        totalWindows += res.totalCount;
      }
      mat.emissiveIntensity = dist.windowEmissiveIntensity;
      mat.color.set(cfg.buildingTint);
      if (mat.userData.kind === 'commercial') {
        if (skyEnvMap) {
          mat.envMap = skyEnvMap;
          mat.needsUpdate = true;
        }
        mat.envMapIntensity = glassEnvInt;
      }
    }

    const parkingLightsOn = dist.streetlightsOn;
    if (this.stiltLightMesh) this.stiltLightMesh.visible = parkingLightsOn;
    if (skyEnvMap) {
      this.commercialLobbyMat.envMap = skyEnvMap;
      this.commercialLobbyMat.needsUpdate = true;
    }
    this.commercialLobbyMat.envMapIntensity = glassEnvInt * 0.9;
    this.commercialLobbyMat.emissiveIntensity = parkingLightsOn ? 0.55 : 0.0;
    this.residentialLobbyMat.emissiveIntensity = parkingLightsOn ? 0.35 : 0.0;
    if (this.beaconMesh) this.beaconMesh.visible = dist.rooftopBeaconsOn;

    const signTone = !parkingLightsOn ? '#edf2f7' : timingId === 'late_night' ? '#a6bdd4' : '#bfd4e8';
    for (const sm of this.techParkSignMats) sm.color.set(signTone);

    this.lastLightStats = {
      timingId,
      targetMean: dist.litFractionMean,
      litCount: totalLit,
      totalCount: totalWindows,
      actualLitFraction: totalWindows > 0 ? totalLit / totalWindows : 0,
      streetlightsOn: dist.streetlightsOn,
      headlightsOn: dist.headlightsOn,
      commercialGlassReflectivity: glassEnvInt
    };
    return this.lastLightStats;
  }

  update(elapsed) {
    if (this.beaconMesh && this.beaconMesh.visible) {
      const pulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(elapsed * 2.4));
      this.beaconMat.color.setRGB(pulse, 0.12 * pulse, 0.18 * pulse);
    }
  }
}
