// Multi-Resolution Indian / Pune Architectural Builder (Backed by StaticLoader + MultiResolutionManager):
// Precompiled 250m x 250m spatial cells stream dynamically across 4 LOD tiers:
//   - Tier 2 (<= 135 m): Full geometry M (exact-UV shafts, 3D residential balconies, stilt parking RCC pillars,
//                        residential compound boundary walls, reflective commercial glass curtain walls,
//                        Tech Park plazas/glass fences/hedges/archways, Old City Wadas with teak balconies & red roofs)
//   - Tier 3 (135–520 m): Precompiled reduced-order M_approx (clean textured building/Wada shafts + roof caps only —
//                         no balconies, no stilt pillars, no compound walls, no Tech Park fences!)
//   - Tier 4 (520–1,850 m): Precompiled ultra-light M_impostor (merged flat-shaded skyline prisms, 12 tris/building!)
//   - Tier 0 (> 1,850 m / OOV): Unloaded & cell GPU geometry cleanly disposed!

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

function markShared(obj) {
  if (obj) obj.userData = { ...(obj.userData || {}), shared: true };
  return obj;
}

function createTechParkSignTexture(name, marathiName) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  const font = '"Noto Sans Devanagari", "Nirmala UI", "Mangal", system-ui, sans-serif';

  const grad = ctx.createLinearGradient(0, 0, 512, 144);
  grad.addColorStop(0, '#0f2035');
  grad.addColorStop(1, '#183754');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 144);

  ctx.strokeStyle = '#5bd6f2';
  ctx.lineWidth = 5;
  ctx.strokeRect(6, 6, 500, 132);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#7ce8ff';
  ctx.font = `700 18px ${font}`;
  ctx.fillText('IT TECH PARK · आयटी पार्क', 256, 36);

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 28px ${font}`;
  ctx.fillText((name || 'PUNE TECH PARK').toUpperCase(), 256, 78, 480);

  if (marathiName) {
    ctx.fillStyle = '#ffdf9e';
    ctx.font = `700 22px ${font}`;
    ctx.fillText(marathiName, 256, 118, 480);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createArchitecturalMaterials() {
  const styles = [
    {
      kind: 'residential',
      wallBase: '#eee3d2', slabBand: '#c97b5b', recess: '#6b6058', frame: '#998c80',
      winTop: '#4a647a', winBot: '#293948',
      litColors: ['#ffe3a6', '#ffd27d', '#fff0c8', '#ffc470'],
      varianceSign: 0.45, roughness: 0.88, metalness: 0.0, seed: 3101
    },
    {
      kind: 'residential',
      wallBase: '#e4dfd6', slabBand: '#9f9487', recess: '#5f5b56', frame: '#8f8a82',
      winTop: '#4c657a', winBot: '#283847',
      litColors: ['#ffe6b3', '#ffd485', '#ffefd0', '#f7be72'],
      varianceSign: -0.45, roughness: 0.88, metalness: 0.0, seed: 3202
    },
    {
      kind: 'commercial',
      wallBase: '#455466', slabBand: '#2b3949', mullion: '#889db2',
      winTop: '#5ca0d6', winBot: '#264b70',
      litColors: ['#e8f6ff', '#d5ecff', '#fff4da', '#c6e5ff'],
      varianceSign: 0.65, roughness: 1.0, metalness: 1.0, seed: 3303
    },
    {
      kind: 'commercial',
      wallBase: '#43545c', slabBand: '#293840', mullion: '#90a6ae',
      winTop: '#5baab0', winBot: '#25525a',
      litColors: ['#eefaff', '#d8f4f8', '#fff5dc', '#c9ecff'],
      varianceSign: -0.65, roughness: 1.0, metalness: 1.0, seed: 3404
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

    let roughCanvas = null, rCtx = null, metalCanvas = null, mCtx = null;
    if (style.kind === 'commercial') {
      roughCanvas = document.createElement('canvas');
      roughCanvas.width = 256; roughCanvas.height = 512;
      rCtx = roughCanvas.getContext('2d');
      rCtx.fillStyle = 'rgb(212,212,212)';
      rCtx.fillRect(0, 0, 256, 512);

      metalCanvas = document.createElement('canvas');
      metalCanvas.width = 256; metalCanvas.height = 512;
      mCtx = metalCanvas.getContext('2d');
      mCtx.fillStyle = 'rgb(48,48,48)';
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
          if (!isBalconyDoor) dCtx.fillRect(x + padX - 5, winY + winH + 2, winW + 10, 6);
          else {
            dCtx.fillStyle = 'rgba(198, 222, 238, 0.22)';
            dCtx.fillRect(x + padX + 3, winY + 3, winW * 0.4, winH - 6);
          }

          windows.push({
            rank: 0,
            color: style.litColors[Math.floor(rand() * style.litColors.length)],
            brightness: 0.65 + rand() * 0.35,
            ex: (x + padX) * 0.5, ey: winY * 0.5, ew: winW * 0.5, eh: winH * 0.5,
            kind: 'residential'
          });
        } else {
          const glassY = yTop + 25;
          const glassH = floorH - 29;
          const cGrad = dCtx.createLinearGradient(0, glassY, 0, glassY + glassH);
          cGrad.addColorStop(0, style.winTop);
          cGrad.addColorStop(0.55, style.winBot);
          cGrad.addColorStop(1, '#1a2f45');
          dCtx.fillStyle = cGrad;
          dCtx.fillRect(x + 4, glassY, bayW - 8, glassH);

          if (rCtx && mCtx) {
            rCtx.fillStyle = 'rgb(22,22,22)';
            rCtx.fillRect((x + 5) * 0.5, (glassY + 1) * 0.5, (bayW - 10) * 0.5, (glassH - 2) * 0.5);
            mCtx.fillStyle = 'rgb(218,218,218)';
            mCtx.fillRect((x + 5) * 0.5, (glassY + 1) * 0.5, (bayW - 10) * 0.5, (glassH - 2) * 0.5);
            rCtx.fillStyle = 'rgb(208,208,208)';
            rCtx.fillRect((x + bayW * 0.5 - 2) * 0.5, glassY * 0.5, 2, glassH * 0.5);
            mCtx.fillStyle = 'rgb(54,54,54)';
            mCtx.fillRect((x + bayW * 0.5 - 2) * 0.5, glassY * 0.5, 2, glassH * 0.5);
          }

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
            ex: (x + 5) * 0.5, ey: (glassY + 3) * 0.5, ew: (bayW - 10) * 0.5, eh: (glassH - 6) * 0.5,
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

    const diffTex = markShared(new THREE.CanvasTexture(diffCanvas));
    diffTex.wrapS = THREE.RepeatWrapping;
    diffTex.wrapT = THREE.RepeatWrapping;
    diffTex.colorSpace = THREE.SRGBColorSpace;
    diffTex.anisotropy = 4;

    const emisTex = markShared(new THREE.CanvasTexture(emisCanvas));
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
      const roughTex = markShared(new THREE.CanvasTexture(roughCanvas));
      roughTex.wrapS = THREE.RepeatWrapping; roughTex.wrapT = THREE.RepeatWrapping;
      const metalTex = markShared(new THREE.CanvasTexture(metalCanvas));
      metalTex.wrapS = THREE.RepeatWrapping; metalTex.wrapT = THREE.RepeatWrapping;
      matOpts.roughnessMap = roughTex;
      matOpts.metalnessMap = metalTex;
      matOpts.envMapIntensity = 1.6;
    }

    const mat = markShared(new THREE.MeshStandardMaterial(matOpts));
    mat.userData.kind = style.kind;
    mat.userData.updateWindowLighting = (litFractionMean, litFractionStd) => {
      eCtx.globalAlpha = 1.0;
      eCtx.fillStyle = '#000000';
      eCtx.fillRect(0, 0, 256, 512);
      const styleFrac = litFractionMean <= 0 ? 0 : Math.max(0, Math.min(1, litFractionMean + style.varianceSign * litFractionStd));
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

function createTraditionalWadaMaterials(wadaStyles = []) {
  const defaultStyles = [
    { id: 'vishrambaug_wada', wall_color: '#d48480', trim_color: '#3b2318', shutter_color: '#8c6d4c', band_color: '#efe6dc', pattern: 'crenellated' },
    { id: 'shaniwar_wada', wall_color: '#9a9484', trim_color: '#3d2c20', shutter_color: '#4a3e34', band_color: '#6b665c', pattern: 'basalt_stone' },
    { id: 'lal_mahal_wada', wall_color: '#efeae2', trim_color: '#7a2c24', shutter_color: '#8f623d', band_color: '#8a2d24', pattern: 'crimson_arch' },
    { id: 'nana_wada', wall_color: '#a87e62', trim_color: '#4a3122', shutter_color: '#523a29', band_color: '#eee5d8', pattern: 'brick_lotus' },
    { id: 'peth_courtyard_wada', wall_color: '#e2c39d', trim_color: '#593220', shutter_color: '#3b594a', band_color: '#b05f46', pattern: 'courtyard' }
  ];
  const list = wadaStyles.length ? wadaStyles : defaultStyles;

  return list.map((st, sIdx) => {
    const pal = {
      id: st.id || `wada_${sIdx}`,
      wall: st.wall_color || defaultStyles[sIdx % defaultStyles.length].wall_color,
      trim: st.trim_color || defaultStyles[sIdx % defaultStyles.length].trim_color,
      shutter: st.shutter_color || defaultStyles[sIdx % defaultStyles.length].shutter_color,
      band: st.band_color || defaultStyles[sIdx % defaultStyles.length].band_color,
      pattern: defaultStyles[sIdx % defaultStyles.length].pattern,
      seed: 5101 + sIdx * 137
    };
    const rand = mulberry32(pal.seed);
    const diffC = document.createElement('canvas');
    diffC.width = 512; diffC.height = 512;
    const ctx = diffC.getContext('2d');

    const emisC = document.createElement('canvas');
    emisC.width = 256; emisC.height = 256;
    const eCtx = emisC.getContext('2d');
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, 256, 256);

    ctx.fillStyle = pal.wall;
    ctx.fillRect(0, 0, 512, 512);

    // Style-specific authentic Maharashtra masonry texture (basalt blocks, heritage brickwork, or lime stucco!)
    if (pal.pattern === 'basalt_stone') {
      ctx.strokeStyle = 'rgba(42,38,34,0.38)';
      ctx.lineWidth = 2;
      for (let y = 0; y < 512; y += 24) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
        const off = ((y / 24) % 2) * 28;
        for (let x = off; x < 512; x += 56) {
          ctx.fillStyle = rand() < 0.5 ? 'rgba(60,56,48,0.12)' : 'rgba(180,175,160,0.09)';
          ctx.fillRect(x + 2, y + 2, 52, 20);
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 24); ctx.stroke();
        }
      }
    } else if (pal.pattern === 'brick_lotus') {
      for (let y = 0; y < 512; y += 12) {
        const off = ((y / 12) % 2) * 16;
        for (let x = off - 16; x < 512; x += 32) {
          ctx.fillStyle = rand() < 0.5 ? 'rgba(115,62,40,0.22)' : 'rgba(165,112,80,0.18)';
          ctx.fillRect(x + 1, y + 1, 29, 9);
        }
      }
    } else {
      for (let i = 0; i < 3000; i++) {
        ctx.fillStyle = rand() < 0.5 ? 'rgba(90,60,35,0.06)' : 'rgba(255,248,232,0.06)';
        ctx.fillRect(rand() * 512, rand() * 512, 3, 2);
      }
    }

    const flH = 512 / WADA_TEX_FLOORS;
    const bW = 512 / WADA_TEX_BAYS;
    const windows = [];

    for (let f = 0; f < WADA_TEX_FLOORS; f++) {
      const y0 = f * flH;
      ctx.fillStyle = pal.band;
      ctx.fillRect(0, y0 + flH - 13, 512, 13);
      ctx.fillStyle = pal.trim;
      ctx.fillRect(0, y0 + flH - 17, 512, 5);
      // Crenellated Vishrambaug-style lotus dentils along cornice
      if (pal.pattern === 'crenellated' || pal.pattern === 'brick_lotus') {
        ctx.fillStyle = pal.band;
        for (let dx = 6; dx < 512; dx += 20) ctx.fillRect(dx, y0 + 2, 10, 7);
      }
      for (let b = 0; b < WADA_TEX_BAYS; b++) {
        const x0 = b * bW;
        const wx = x0 + 28, wy = y0 + 22, ww = bW - 56, wh = flH - 46;
        // Crimson cusped surround (Lal Mahal style) or lime-white lotus frame (Nana Wada style)
        if (pal.pattern === 'crimson_arch') {
          ctx.fillStyle = pal.band;
          ctx.fillRect(wx - 12, wy - 10, ww + 24, wh + 14);
          ctx.beginPath();
          ctx.arc(wx + ww * 0.5, wy + 6, ww * 0.5 + 10, Math.PI, 0);
          ctx.fill();
        } else if (pal.pattern === 'brick_lotus') {
          ctx.fillStyle = pal.band;
          ctx.fillRect(wx - 11, wy - 9, ww + 22, wh + 14);
        }
        ctx.fillStyle = pal.trim;
        ctx.fillRect(wx - 6, wy - 5, ww + 12, wh + 10);
        ctx.beginPath();
        ctx.arc(wx + ww * 0.5, wy + 12, ww * 0.5 + 4, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = '#242126';
        ctx.fillRect(wx + 6, wy + 6, ww - 12, wh - 10);
        ctx.fillStyle = pal.shutter;
        ctx.fillRect(wx - 12, wy + 4, 12, wh - 6);
        ctx.fillRect(wx + ww, wy + 4, 12, wh - 6);
        ctx.fillStyle = pal.trim;
        ctx.fillRect(wx + ww * 0.5 - 2, wy + 4, 4, wh - 6);
        ctx.fillRect(wx + 4, wy + wh * 0.5, ww - 8, 3);
        windows.push({
          rank: 0, color: rand() < 0.65 ? '#ffda8e' : '#ffbf66',
          brightness: 0.68 + rand() * 0.3,
          ex: (wx + 6) * 0.5, ey: (wy + 6) * 0.5, ew: (ww - 12) * 0.5, eh: (wh - 10) * 0.5
        });
      }
    }

    windows.forEach((w, i) => { w.rank = (i + 0.5) / windows.length; });
    for (let i = windows.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = windows[i].rank; windows[i].rank = windows[j].rank; windows[j].rank = tmp;
    }

    const diffTex = markShared(new THREE.CanvasTexture(diffC));
    diffTex.wrapS = THREE.RepeatWrapping; diffTex.wrapT = THREE.RepeatWrapping;
    diffTex.colorSpace = THREE.SRGBColorSpace; diffTex.anisotropy = 4;

    const emisTex = markShared(new THREE.CanvasTexture(emisC));
    emisTex.wrapS = THREE.RepeatWrapping; emisTex.wrapT = THREE.RepeatWrapping;
    emisTex.colorSpace = THREE.SRGBColorSpace;

    const mat = markShared(new THREE.MeshStandardMaterial({
      map: diffTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: emisTex,
      emissiveIntensity: 0.0,
      roughness: 0.92,
      metalness: 0.0
    }));
    mat.userData.kind = 'traditional_wada';
    mat.userData.styleId = pal.id;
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

// Authentic 2–3 Floor Indian City Buildings (Chitale-Bandhu mint, pastel peach-cream, sky-blue plaster + ground shutters & chajjas!)
function createIndianLowriseMaterials() {
  const palettes = [
    { wall: '#cbe3d8', chajja: '#9eb3a9', shopBand: '#2b5e7c', shutter: '#7a8792', seed: 6101 },
    { wall: '#ece0cc', chajja: '#c2b39c', shopBand: '#8c3b2f', shutter: '#6e7680', seed: 6202 },
    { wall: '#c8d9e8', chajja: '#97abbd', shopBand: '#355c42', shutter: '#74808a', seed: 6303 }
  ];
  return palettes.map((pal) => {
    const rand = mulberry32(pal.seed);
    const diffC = document.createElement('canvas');
    diffC.width = 512; diffC.height = 512;
    const ctx = diffC.getContext('2d');

    const emisC = document.createElement('canvas');
    emisC.width = 256; emisC.height = 256;
    const eCtx = emisC.getContext('2d');
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, 256, 256);

    ctx.fillStyle = pal.wall;
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = rand() < 0.5 ? 'rgba(40,45,50,0.05)' : 'rgba(255,255,255,0.06)';
      ctx.fillRect(rand() * 512, rand() * 512, 3, 2);
    }

    const flH = 512 / WADA_TEX_FLOORS;
    const bW = 512 / WADA_TEX_BAYS;
    const windows = [];

    for (let f = 0; f < WADA_TEX_FLOORS; f++) {
      const y0 = f * flH;
      const isGround = f === WADA_TEX_FLOORS - 1; // Bottom row in canvas = ground floor!
      ctx.fillStyle = pal.chajja;
      ctx.fillRect(0, y0 + flH - 10, 512, 10);

      for (let b = 0; b < WADA_TEX_BAYS; b++) {
        const x0 = b * bW;
        if (isGround) {
          // Ground-floor Indian shop signboard + corrugated metal rolling shutter!
          ctx.fillStyle = pal.shopBand;
          ctx.fillRect(x0 + 8, y0 + 10, bW - 16, 22);
          ctx.fillStyle = '#f2e8cc';
          ctx.fillRect(x0 + 22, y0 + 17, bW - 44, 7);
          ctx.fillStyle = pal.shutter;
          ctx.fillRect(x0 + 12, y0 + 36, bW - 24, flH - 46);
          ctx.fillStyle = 'rgba(20,24,30,0.28)';
          for (let sy = y0 + 42; sy < y0 + flH - 12; sy += 7) ctx.fillRect(x0 + 12, sy, bW - 24, 2);
          windows.push({
            rank: 0, color: '#ffe5a8', brightness: 0.72,
            ex: (x0 + 14) * 0.5, ey: (y0 + 38) * 0.5, ew: (bW - 28) * 0.5, eh: (flH - 52) * 0.5
          });
        } else {
          // Concrete chajja sunshade overhang + iron-grilled Indian apartment window
          ctx.fillStyle = pal.chajja;
          ctx.fillRect(x0 + 16, y0 + 16, bW - 32, 8);
          const wx = x0 + 22, wy = y0 + 26, ww = bW - 44, wh = flH - 50;
          ctx.fillStyle = '#36495c';
          ctx.fillRect(wx, wy, ww, wh);
          ctx.strokeStyle = '#d8dde3';
          ctx.lineWidth = 3;
          ctx.strokeRect(wx, wy, ww, wh);
          ctx.fillStyle = 'rgba(220,226,234,0.45)';
          for (let gx = wx + 12; gx < wx + ww; gx += 12) ctx.fillRect(gx, wy, 2, wh);
          windows.push({
            rank: 0, color: rand() < 0.55 ? '#fff2cc' : '#dceeff', brightness: 0.7 + rand() * 0.28,
            ex: (wx + 2) * 0.5, ey: (wy + 2) * 0.5, ew: (ww - 4) * 0.5, eh: (wh - 4) * 0.5
          });
        }
      }
    }

    windows.forEach((w, i) => { w.rank = (i + 0.5) / windows.length; });
    for (let i = windows.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = windows[i].rank; windows[i].rank = windows[j].rank; windows[j].rank = tmp;
    }

    const diffTex = markShared(new THREE.CanvasTexture(diffC));
    diffTex.wrapS = THREE.RepeatWrapping; diffTex.wrapT = THREE.RepeatWrapping;
    diffTex.colorSpace = THREE.SRGBColorSpace; diffTex.anisotropy = 4;

    const emisTex = markShared(new THREE.CanvasTexture(emisC));
    emisTex.wrapS = THREE.RepeatWrapping; emisTex.wrapT = THREE.RepeatWrapping;
    emisTex.colorSpace = THREE.SRGBColorSpace;

    const mat = markShared(new THREE.MeshStandardMaterial({
      map: diffTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: emisTex,
      emissiveIntensity: 0.0,
      roughness: 0.88,
      metalness: 0.02
    }));
    mat.userData.kind = 'indian_lowrise';
    mat.userData.updateWindowLighting = (litFractionMean) => {
      eCtx.globalAlpha = 1.0;
      eCtx.fillStyle = '#000000';
      eCtx.fillRect(0, 0, 256, 256);
      const frac = Math.max(0, Math.min(1, litFractionMean * 1.08));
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

// Realistic Timing-Aware Tier-4 Distant Skyline Impostor Material:
// - At dusk/night/dawn: dark charcoal/black building body with crisp tiny scattered bright window spots!
// - In daytime: muted realistic architectural daylight facade (never random flat gray/blue blocks!)
function createTier4SkylineMaterial(kind, dayHex, litColors, seed) {
  const rand = mulberry32(seed);
  const diffC = document.createElement('canvas');
  diffC.width = 128; diffC.height = 256;
  const dCtx = diffC.getContext('2d');

  const emisC = document.createElement('canvas');
  emisC.width = 128; emisC.height = 256;
  const eCtx = emisC.getContext('2d');
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 128, 256);

  dCtx.fillStyle = dayHex;
  dCtx.fillRect(0, 0, 128, 256);

  const rows = 16;
  const cols = 8;
  const rw = 128 / cols;
  const rh = 256 / rows;
  const spots = [];
  for (let r = 0; r < rows; r++) {
    dCtx.fillStyle = 'rgba(0,0,0,0.14)';
    dCtx.fillRect(0, r * rh, 128, 2);
    for (let c = 0; c < cols; c++) {
      const x = c * rw + 3;
      const y = r * rh + 4;
      const w = rw - 6;
      const h = rh - 7;
      dCtx.fillStyle = kind === 'commercial' ? 'rgba(30,52,74,0.62)' : 'rgba(26,34,42,0.48)';
      dCtx.fillRect(x, y, w, h);
      spots.push({
        rank: 0,
        x: x + 1,
        y: y + 1,
        w: Math.max(2, w - 2),
        h: Math.max(2, h - 2),
        color: litColors[Math.floor(rand() * litColors.length)],
        brightness: 0.65 + rand() * 0.35
      });
    }
  }
  spots.forEach((s, i) => { s.rank = (i + 0.5) / spots.length; });
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = spots[i].rank; spots[i].rank = spots[j].rank; spots[j].rank = tmp;
  }

  const diffTex = markShared(new THREE.CanvasTexture(diffC));
  diffTex.wrapS = THREE.RepeatWrapping; diffTex.wrapT = THREE.RepeatWrapping;
  diffTex.colorSpace = THREE.SRGBColorSpace;
  const emisTex = markShared(new THREE.CanvasTexture(emisC));
  emisTex.wrapS = THREE.RepeatWrapping; emisTex.wrapT = THREE.RepeatWrapping;
  emisTex.colorSpace = THREE.SRGBColorSpace;

  const mat = markShared(new THREE.MeshStandardMaterial({
    map: diffTex,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: emisTex,
    emissiveIntensity: 0.0,
    roughness: kind === 'commercial' ? 0.5 : 0.92,
    metalness: kind === 'commercial' ? 0.35 : 0.0
  }));
  mat.userData.dayColor = new THREE.Color(dayHex);
  mat.userData.updateTier4Lighting = (litFractionMean, isNightish, buildingTintHex, windowEmissiveIntensity) => {
    eCtx.globalAlpha = 1.0;
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, 128, 256);
    if (litFractionMean > 0) {
      for (let i = 0; i < spots.length; i++) {
        const sp = spots[i];
        if (sp.rank < litFractionMean) {
          eCtx.globalAlpha = sp.brightness;
          eCtx.fillStyle = sp.color;
          eCtx.fillRect(sp.x, sp.y, sp.w, sp.h);
        }
      }
      eCtx.globalAlpha = 1.0;
    }
    emisTex.needsUpdate = true;
    // At dusk/night/early morning: dark building silhouette + bright window spots (never bright gray/blue blocks!)
    if (isNightish) {
      mat.color.set(kind === 'commercial' ? '#1c222e' : '#1b191c');
    } else {
      mat.color.copy(mat.userData.dayColor).multiply(new THREE.Color(buildingTintHex));
    }
    mat.emissiveIntensity = litFractionMean > 0 ? windowEmissiveIntensity * 0.95 : 0.0;
  };
  return mat;
}

function appendBoxWalls(builder, { x, yStart, z, w, shaftH, d, rotY, floors }, bayWidth, texFloors, texBays) {
  const hw = w * 0.5, hd = d * 0.5;
  const y0 = yStart, y1 = yStart + shaftH;
  const vRepeat = floors / texFloors;
  const uRepeatW = Math.max(1, Math.round(w / bayWidth)) / texBays;
  const uRepeatD = Math.max(1, Math.round(d / bayWidth)) / texBays;

  const cos = Math.cos(rotY), sin = Math.sin(rotY);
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
    this.spatialManifest = staticLoader.loadSpatialCells();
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
    this.wadaMaterials = createTraditionalWadaMaterials(this.staticBuildings.wadaStyles || []);
    this.lowriseMaterials = createIndianLowriseMaterials();
    this.beaconMat = markShared(new THREE.MeshBasicMaterial({ color: '#ff2b3a' }));
    this.stiltLightMat = markShared(new THREE.MeshBasicMaterial({ color: '#ffe0a3' }));
    this.commercialLobbyMat = markShared(new THREE.MeshStandardMaterial({
      color: '#2c4864', emissive: new THREE.Color('#cce6ff'), emissiveIntensity: 0.0,
      roughness: 0.12, metalness: 0.82, envMapIntensity: 1.5
    }));
    this.residentialLobbyMat = markShared(new THREE.MeshStandardMaterial({
      color: '#524b44', emissive: new THREE.Color('#ffdca0'), emissiveIntensity: 0.0,
      roughness: 0.88, metalness: 0.0
    }));

    // Shared immortal solid materials reused across all dynamically streamed spatial cells (zero re-allocation!)
    this.m = {
      pillar: markShared(new THREE.MeshStandardMaterial({ color: '#b8b2a8', roughness: 0.88 })),
      pillarPlinth: markShared(new THREE.MeshStandardMaterial({ color: '#5c5955', roughness: 0.9 })),
      podium: markShared(new THREE.MeshStandardMaterial({ color: '#8f8980', roughness: 0.86 })),
      balSlab: markShared(new THREE.MeshStandardMaterial({ color: '#d8cbb8', roughness: 0.82 })),
      balRail: markShared(new THREE.MeshStandardMaterial({ color: '#616d7a', roughness: 0.84, metalness: 0.04 })),
      roofSlab: markShared(new THREE.MeshStandardMaterial({ color: '#6b6f78', roughness: 0.88 })),
      rooftop: markShared(new THREE.MeshStandardMaterial({ color: '#565c66', roughness: 0.88 })),
      borderPad: markShared(new THREE.MeshStandardMaterial({ color: '#7d7a74', roughness: 0.94 })),
      borderWall: markShared(new THREE.MeshStandardMaterial({ color: '#dfd2bc', roughness: 0.9 })),
      borderCap: markShared(new THREE.MeshStandardMaterial({ color: '#7a5a48', roughness: 0.88 })),
      borderPillar: markShared(new THREE.MeshStandardMaterial({ color: '#cbb99e', roughness: 0.86 })),
      wadaPlinth: markShared(new THREE.MeshStandardMaterial({ color: '#655d55', roughness: 0.95 })),
      wadaRoofRed: markShared(new THREE.MeshStandardMaterial({ color: '#a3442e', roughness: 0.88 })),
      wadaRoofSlate: markShared(new THREE.MeshStandardMaterial({ color: '#524b47', roughness: 0.9 })),
      wadaBalcony: markShared(new THREE.MeshStandardMaterial({ color: '#5a3622', roughness: 0.86 })),
      wadaShop: markShared(new THREE.MeshStandardMaterial({ color: '#7c4b30', roughness: 0.88 })),
      tpPlaza: markShared(new THREE.MeshStandardMaterial({ color: '#8f969e', roughness: 0.9 })),
      tpLowWall: markShared(new THREE.MeshStandardMaterial({ color: '#394654', roughness: 0.84 })),
      tpGlass: markShared(new THREE.MeshStandardMaterial({ color: '#7cc6e8', roughness: 0.18, metalness: 0.45, transparent: true, opacity: 0.62 })),
      tpHedge: markShared(new THREE.MeshStandardMaterial({ color: '#2d6338', roughness: 0.92 })),
      tpArchPillar: markShared(new THREE.MeshStandardMaterial({ color: '#223447', roughness: 0.52, metalness: 0.35 })),
      tpArchBeam: markShared(new THREE.MeshStandardMaterial({ color: '#1b2b3d', roughness: 0.45, metalness: 0.4 })),
      sintexTank: markShared(new THREE.MeshStandardMaterial({ color: '#1f6aa6', roughness: 0.55, metalness: 0.08 })),
      lowriseParapet: markShared(new THREE.MeshStandardMaterial({ color: '#b8b2a8', roughness: 0.9 })),
      // Tier 4 realistic timing-aware skyline impostors (dark silhouette + crisp glowing window spots at night!)
      t4Res: createTier4SkylineMaterial('residential', '#cbbba6', ['#ffe3a6', '#ffd27d', '#fff0c8'], 8101),
      t4Com: createTier4SkylineMaterial('commercial', '#526f88', ['#e6f6ff', '#fff4da', '#cce8ff'], 8202),
      t4Wada: createTier4SkylineMaterial('wada', '#b98768', ['#ffda8e', '#ffbf66', '#ffe8b8'], 8303)
    };

    // Shared immortal primitive geometries
    this.boxGeo = markShared(new THREE.BoxGeometry(1, 1, 1));
    const rGeo = new THREE.ConeGeometry(0.78, 1.0, 4);
    rGeo.rotateY(Math.PI * 0.25);
    this.roofGeo = markShared(rGeo);
    this.beaconGeo = markShared(new THREE.SphereGeometry(0.68, 7, 7));

    this.techParkSignCache = new Map(); // Lazy-created only when a Tech Park cell enters Tier 2!
    this.activeBeaconMeshes = new Set();
    this.activeStiltLightMeshes = new Set();
    this.parkingLightsOn = false;
    this.beaconsOn = false;
    this.signToneHex = '#edf2f7';
    this.counts = {
      residential: 0, commercial: 0, traditionalWadas: 0, techParks: 0,
      residentialBorders: 0, total: 0, spatialCells: 0
    };
    this.lastLightStats = { litCount: 0, totalCount: 0, actualLitFraction: 0 };
    this._dummy = new THREE.Object3D();
  }

  _addInst(group, items, mat, getScale, geo = this.boxGeo) {
    if (!items.length) return null;
    const inst = new THREE.InstancedMesh(geo, mat, items.length);
    const dummy = this._dummy;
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
    group.add(inst);
    return inst;
  }

  // Register OBB colliders + 178 multi-resolution spatial building cells into MultiResolutionManager!
  buildIntoWorld(map, root, _rand, multiRes = null) {
    const towers = this.staticBuildings.towers || [];
    const wadas = this.staticBuildings.traditionalWadas || [];
    const techParks = this.staticBuildings.techParks || [];
    const tpById = new Map(techParks.map((tp) => [tp.id, tp]));

    // 1. Pre-hydrate tower/Wada baseY and register lightweight OBB colliders globally once
    let resCount = 0, comCount = 0, wadaCount = 0;
    const hydratedTowers = towers.map((raw) => {
      const baseY = map.getHeightAt(raw.x, raw.z);
      if (baseY > 18) return null;
      const stiltH = this.config.groundParkingPillars.enabled ? (raw.stiltH || this.config.groundStiltHeight) : 0;
      const shaftH = raw.floors * raw.floorH;
      const t = { ...raw, baseY, yStart: baseY + stiltH, stiltH, shaftH, totalTopY: baseY + stiltH + shaftH };
      if (t.kind === 'residential') resCount++; else comCount++;

      const halfW = t.w * 0.5 + (t.kind === 'residential' ? 0.3 : 0);
      const halfL = t.d * 0.5 + (t.kind === 'residential' ? 0.3 : 0);
      const cosR = Math.abs(Math.cos(t.rotY)), sinR = Math.abs(Math.sin(t.rotY));
      const extX = halfW * cosR + halfL * sinR;
      const extZ = halfW * sinR + halfL * cosR;
      map.buildingColliders.push({
        x: t.x, z: t.z, fx: Math.sin(t.rotY), fz: Math.cos(t.rotY),
        halfW, halfL, boundR: Math.hypot(halfW, halfL),
        minX: t.x - extX, maxX: t.x + extX, minZ: t.z - extZ, maxZ: t.z + extZ
      });
      return t;
    });

    const hydratedWadas = wadas.map((wd) => {
      const baseY = map.getHeightAt(wd.x, wd.z);
      if (baseY > 20) return null;
      wadaCount++;
      const halfW = wd.w * 0.5 + 0.3, halfL = wd.d * 0.5 + 0.3;
      const cosR = Math.abs(Math.cos(wd.rotY)), sinR = Math.abs(Math.sin(wd.rotY));
      const extX = halfW * cosR + halfL * sinR;
      const extZ = halfW * sinR + halfL * cosR;
      map.buildingColliders.push({
        x: wd.x, z: wd.z, fx: Math.sin(wd.rotY), fz: Math.cos(wd.rotY),
        halfW, halfL, boundR: Math.hypot(halfW, halfL),
        minX: wd.x - extX, maxX: wd.x + extX, minZ: wd.z - extZ, maxZ: wd.z + extZ
      });
      return { ...wd, baseY };
    });

    const cells = this.spatialManifest.cells || [];
    this.counts = {
      residential: resCount,
      commercial: comCount,
      traditionalWadas: wadaCount,
      techParks: techParks.length,
      residentialBorders: resCount,
      total: resCount + comCount + wadaCount,
      spatialCells: cells.length
    };

    // 2. Register every 250m spatial cell as a true Multi-Resolution Loadable (T2 Full, T3 Approx, T4 Impostor, T0 Unloaded)!
    for (const cell of cells) {
      const cellTowers = cell.towerIndices.map((idx) => hydratedTowers[idx]).filter(Boolean);
      const cellWadas = cell.wadaIndices.map((idx) => hydratedWadas[idx]).filter(Boolean);
      const cellTPs = cell.techParkIds.map((id) => tpById.get(id)).filter(Boolean);
      if (!cellTowers.length && !cellWadas.length && !cellTPs.length) continue;

      const buildTier = (tier) => {
        if (tier === 2) return this._buildCellTier2Full(cellTowers, cellWadas, cellTPs, map);
        if (tier === 3) return this._buildCellTier3Approx(cellTowers, cellWadas);
        if (tier === 4) return this._buildCellTier4Impostor(cell, map);
        return null;
      };

      const unloadTier = (_tier, obj) => {
        if (!obj) return;
        if (obj.userData.beaconMesh) this.activeBeaconMeshes.delete(obj.userData.beaconMesh);
        if (obj.userData.stiltLightMesh) this.activeStiltLightMeshes.delete(obj.userData.stiltLightMesh);
        obj.traverse((ch) => {
          if (ch.geometry && !ch.geometry.userData?.shared) ch.geometry.dispose();
        });
      };

      if (multiRes) {
        multiRes.register({
          id: `bldg_${cell.id}`,
          kind: 'building_cell',
          x: cell.centerX,
          y: 0,
          z: cell.centerZ,
          radius: cell.radius,
          hasInteraction: false,
          parentGroup: root,
          onLoadData: buildTier,
          onUnloadData: unloadTier
        });
      } else {
        const g = buildTier(2);
        if (g) root.add(g);
      }
    }
  }

  // TIER 2 (<= 135 m): Full geometric detail M (balconies, stilt pillars, compound borders, Tech Parks, Wada balconies/roofs!)
  _buildCellTier2Full(cellTowers, cellWadas, cellTPs, map) {
    const group = new THREE.Group();
    const cfg = this.config;
    const builders = this.materials.map(() => ({ positions: [], normals: [], uvs: [], indices: [] }));
    const wadaBuilders = this.wadaMaterials.map(() => ({ positions: [], normals: [], uvs: [], indices: [] }));
    const lowriseBuilders = this.lowriseMaterials.map(() => ({ positions: [], normals: [], uvs: [], indices: [] }));

    const pillars = [], pillarPlinths = [], resCores = [], comCores = [], podiumSlabs = [], stiltLights = [];
    const balconySlabs = [], balconyRailings = [], roofSlabs = [], rooftops = [], beacons = [];
    const borderWalls = [], borderCaps = [], borderPillars = [], borderPads = [];
    const wadaRoofsRed = [], wadaRoofsSlate = [], wadaPlinths = [], wadaBalconies = [], wadaShopfronts = [];
    const lowriseParapets = [], sintexTanks = [];

    const pillarSpace = Math.max(3.8, cfg.groundParkingPillars.spacing);
    const pillarSize = cfg.groundParkingPillars.size;
    const balDepth = cfg.residentialBalconies.depth;
    const balRailH = cfg.residentialBalconies.railingHeight;

    for (const t of cellTowers) {
      const bayW = t.kind === 'commercial' ? BAY_WIDTH_COMMERCIAL : BAY_WIDTH_RESIDENTIAL;
      appendBoxWalls(builders[t.styleIdx], t, bayW, TEX_FLOORS, TEX_BAYS);
      const cos = Math.cos(t.rotY), sin = Math.sin(t.rotY);
      const toW = (lx, ly, lz) => [t.x + lx * cos + lz * sin, ly, t.z - lx * sin + lz * cos];

      if (t.stiltH > 0.5) {
        podiumSlabs.push({ x: t.x, y: t.yStart - 0.22, z: t.z, w: t.w + 0.55, h: 0.46, d: t.d + 0.55, rotY: t.rotY });
        const cs = t.kind === 'commercial' ? 0.5 : 0.36;
        const core = { x: t.x, y: t.baseY + t.stiltH * 0.5 - 1.5, z: t.z, w: t.w * cs, h: t.stiltH + 3.0, d: t.d * cs, rotY: t.rotY };
        (t.kind === 'commercial' ? comCores : resCores).push(core);

        const nx = Math.max(2, Math.round((t.w - 1.2) / pillarSpace) + 1);
        const nz = Math.max(2, Math.round((t.d - 1.2) / pillarSpace) + 1);
        const hpx = t.w * 0.5 - pillarSize * 0.75, hpz = t.d * 0.5 - pillarSize * 0.75;
        for (let ix = 0; ix < nx; ix++) {
          const lx = -hpx + (ix / (nx - 1)) * (hpx * 2);
          for (let iz = 0; iz < nz; iz++) {
            if (ix > 0 && ix < nx - 1 && iz > 0 && iz < nz - 1) continue;
            const lz = -hpz + (iz / (nz - 1)) * (hpz * 2);
            const [px, py, pz] = toW(lx, t.baseY + t.stiltH * 0.5 - 1.5, lz);
            pillars.push({ x: px, y: py, z: pz, s: pillarSize, h: t.stiltH + 3.0, rotY: t.rotY });
            const [bx, by, bz] = toW(lx, t.baseY + 0.15, lz);
            pillarPlinths.push({ x: bx, y: by, z: bz, s: pillarSize * 1.15, h: 1.9, rotY: t.rotY });
          }
        }
        for (const [lx, lz] of [[t.w * 0.34, t.d * 0.34], [-t.w * 0.34, t.d * 0.34], [t.w * 0.34, -t.d * 0.34], [-t.w * 0.34, -t.d * 0.34]]) {
          const [sx, sy, sz] = toW(lx, t.yStart - 0.5, lz);
          stiltLights.push({ x: sx, y: sy, z: sz, rotY: t.rotY });
        }
      }

      if (t.kind === 'residential') {
        if (cfg.residentialBalconies.enabled) {
          const bayCountW = Math.max(2, Math.round(t.w / BAY_WIDTH_RESIDENTIAL));
          const bayStepW = t.w / bayCountW;
          const balW = bayStepW * 0.72 * 1.15;
          const bayCountD = Math.max(2, Math.round(t.d / BAY_WIDTH_RESIDENTIAL));
          const bayStepD = t.d / bayCountD;
          const balD = bayStepD * 0.72 * 1.15;

          for (let f = 0; f < t.floors; f += 3) {
            const floorY = t.yStart + f * t.floorH;
            for (const sideZ of [1, -1]) {
              for (let b = 0; b < bayCountW; b += 2) {
                const lx = -t.w * 0.5 + (b + 0.5) * bayStepW;
                const [sx, sy, sz] = toW(lx, floorY + 0.12, sideZ * (t.d * 0.5 + balDepth * 0.5));
                balconySlabs.push({ x: sx, y: sy, z: sz, w: balW, h: 0.24, d: balDepth, rotY: t.rotY });
                const [rx, ry, rz] = toW(lx, floorY + 0.24 + balRailH * 0.5, sideZ * (t.d * 0.5 + balDepth - 0.08));
                balconyRailings.push({ x: rx, y: ry, z: rz, w: balW, h: balRailH, d: 0.14, rotY: t.rotY });
              }
            }
            for (const sideX of [1, -1]) {
              for (let b = 0; b < bayCountD; b += 2) {
                const lz = -t.d * 0.5 + (b + 0.5) * bayStepD;
                const [sx, sy, sz] = toW(sideX * (t.w * 0.5 + balDepth * 0.5), floorY + 0.12, lz);
                balconySlabs.push({ x: sx, y: sy, z: sz, w: balDepth, h: 0.24, d: balD, rotY: t.rotY });
                const [rx, ry, rz] = toW(sideX * (t.w * 0.5 + balDepth - 0.08), floorY + 0.24 + balRailH * 0.5, lz);
                balconyRailings.push({ x: rx, y: ry, z: rz, w: 0.14, h: balRailH, d: balD, rotY: t.rotY });
              }
            }
          }
        }

        // Residential compound boundary wall (border + cap + pillars + open front gate)
        const bw = t.w + 7.2, bd = t.d + 7.2, hbw = bw * 0.5, hbd = bd * 0.5, wallH = 1.78;
        const gateW = Math.min(5.2, bw * 0.34), frontSegW = (bw - gateW) * 0.5;
        borderPads.push({ x: t.x, y: t.baseY + 0.06, z: t.z, w: bw - 0.3, h: 0.12, d: bd - 0.3, rotY: t.rotY });
        const addSeg = (lx, lz, sw, sd) => {
          const [wx, wy, wz] = toW(lx, t.baseY + wallH * 0.5 - 0.1, lz);
          borderWalls.push({ x: wx, y: wy, z: wz, w: sw, h: wallH + 0.2, d: sd, rotY: t.rotY });
          const [cx, cy, cz] = toW(lx, t.baseY + wallH + 0.04, lz);
          borderCaps.push({ x: cx, y: cy, z: cz, w: sw + 0.12, h: 0.14, d: sd + 0.12, rotY: t.rotY });
        };
        addSeg(0, -hbd, bw, 0.32); addSeg(-hbw, 0, 0.32, bd); addSeg(hbw, 0, 0.32, bd);
        addSeg(-(gateW * 0.5 + frontSegW * 0.5), hbd, frontSegW, 0.32);
        addSeg(gateW * 0.5 + frontSegW * 0.5, hbd, frontSegW, 0.32);
        for (const [px, pz, tall] of [[-hbw, -hbd, false], [hbw, -hbd, false], [-hbw, hbd, false], [hbw, hbd, false], [-gateW * 0.5, hbd, true], [gateW * 0.5, hbd, true]]) {
          const [wx, wy, wz] = toW(px, t.baseY + (tall ? 1.15 : 0.98), pz);
          borderPillars.push({ x: wx, y: wy, z: wz, s: tall ? 0.56 : 0.46, h: tall ? 2.4 : 2.05, rotY: t.rotY });
        }
      }

      roofSlabs.push({ x: t.x, y: t.totalTopY + 0.35, z: t.z, w: t.w + 0.4, h: 0.7, d: t.d + 0.4, rotY: t.rotY });
      rooftops.push({ x: t.x, y: t.totalTopY + 2.4, z: t.z, w: t.w * (t.kind === 'commercial' ? 0.52 : 0.38), h: t.kind === 'commercial' ? 3.8 : 4.6, d: t.d * (t.kind === 'commercial' ? 0.52 : 0.38), rotY: t.rotY });
      if (t.hasBeacon) beacons.push({ x: t.x, y: t.totalTopY + 5.6, z: t.z });
    }

    for (const wd of cellWadas) {
      const isLowrise = wd.buildingType === 'indian_lowrise';
      const plinthH = isLowrise ? 0.45 : 0.85;
      const shaftH = wd.floors * wd.floorH;
      const topY = wd.baseY + plinthH + shaftH;
      if (isLowrise) {
        appendBoxWalls(lowriseBuilders[wd.wallPaletteIdx % lowriseBuilders.length], { x: wd.x, yStart: wd.baseY + plinthH, z: wd.z, w: wd.w, shaftH, d: wd.d, rotY: wd.rotY, floors: wd.floors }, BAY_WIDTH_WADA, WADA_TEX_FLOORS, WADA_TEX_BAYS);
        wadaPlinths.push({ x: wd.x, y: wd.baseY - 0.8, z: wd.z, w: wd.w + 0.35, h: 2.5, d: wd.d + 0.35, rotY: wd.rotY });
        lowriseParapets.push({ x: wd.x, y: topY + 0.48, z: wd.z, w: wd.w + 0.25, h: 0.96, d: wd.d + 0.25, rotY: wd.rotY });
        if (wd.hasWaterTank) {
          sintexTanks.push({ x: wd.x + wd.w * 0.2, y: topY + 1.55, z: wd.z - wd.d * 0.18, w: 1.45, h: 1.5, d: 1.45, rotY: wd.rotY });
        }
      } else {
        appendBoxWalls(wadaBuilders[wd.wallPaletteIdx % wadaBuilders.length], { x: wd.x, yStart: wd.baseY + plinthH, z: wd.z, w: wd.w, shaftH, d: wd.d, rotY: wd.rotY, floors: wd.floors }, BAY_WIDTH_WADA, WADA_TEX_FLOORS, WADA_TEX_BAYS);
        wadaPlinths.push({ x: wd.x, y: wd.baseY - 0.65, z: wd.z, w: wd.w + 0.55, h: 3.0, d: wd.d + 0.55, rotY: wd.rotY });
        if (wd.roofStyle === 'flat_parapet') {
          lowriseParapets.push({ x: wd.x, y: topY + 0.55, z: wd.z, w: wd.w + 0.4, h: 1.1, d: wd.d + 0.4, rotY: wd.rotY });
        } else {
          const roofH = Math.min(3.4, Math.max(2.1, Math.min(wd.w, wd.d) * 0.25));
          const rObj = { x: wd.x, y: topY + roofH * 0.5 - 0.14, z: wd.z, w: wd.w + 1.9, h: roofH, d: wd.d + 1.9, rotY: wd.rotY };
          (wd.roofPaletteIdx === 0 ? wadaRoofsRed : wadaRoofsSlate).push(rObj);
        }
      }
      const cos = Math.cos(wd.rotY), sin = Math.sin(wd.rotY);
      if (wd.hasBalcony) {
        for (let f = 1; f < wd.floors; f++) {
          const by = wd.baseY + plinthH + f * wd.floorH + 0.45;
          for (const sideZ of [1, -1]) {
            const lz = sideZ * (wd.d * 0.5 + 0.52);
            (isLowrise ? balconySlabs : wadaBalconies).push({
              x: wd.x + lz * sin, y: isLowrise ? by - 0.35 : by, z: wd.z + lz * cos,
              w: wd.w * 0.64, h: isLowrise ? 0.22 : 1.05, d: 0.94, rotY: wd.rotY
            });
          }
        }
      }
      if (wd.hasShopfront) {
        const lz = wd.d * 0.5 + 0.62;
        wadaShopfronts.push({ x: wd.x + lz * sin, y: wd.baseY + plinthH + 2.8, z: wd.z + lz * cos, w: wd.w * 0.86, h: 0.24, d: 1.25, rotY: wd.rotY });
      }
    }

    // Tech Park campuses (lazy sign textures created ONLY when cell reaches Tier 2!)
    const tpPlazas = [], tpLowWalls = [], tpGlass = [], tpHedges = [], tpArchP = [], tpArchB = [];
    for (const tp of cellTPs) {
      const spanX = tp.maxX - tp.minX, spanZ = tp.maxZ - tp.minZ;
      if (spanX < 25 || spanZ < 25) continue;
      const baseY = map.getHeightAt(tp.centerX, tp.centerZ);
      const gateW = Math.min(14, spanX * 0.28), segW = Math.max(4, (spanX - gateW) * 0.5);
      tpPlazas.push({ x: tp.centerX, y: baseY + 0.08, z: tp.centerZ, w: spanX, h: 0.16, d: spanZ });
      const addTpEdge = (ex, ez, ew, ed, isZ) => {
        tpLowWalls.push({ x: ex, y: baseY + 0.45, z: ez, w: ew, h: 0.9, d: ed });
        tpGlass.push({ x: ex, y: baseY + 1.38, z: ez, w: isZ ? ew - 0.2 : 0.14, h: 0.98, d: isZ ? 0.14 : ed - 0.2 });
        const hx = ex + (isZ ? 0 : ex < tp.centerX ? 1.05 : -1.05);
        const hz = ez + (isZ ? (ez < tp.centerZ ? 1.05 : -1.05) : 0);
        tpHedges.push({ x: hx, y: baseY + 0.58, z: hz, w: isZ ? Math.max(2, ew - 1.2) : 1.15, h: 0.95, d: isZ ? 1.15 : Math.max(2, ed - 1.2) });
      };
      addTpEdge(tp.centerX, tp.minZ, spanX, 0.48, true);
      addTpEdge(tp.minX, tp.centerZ, 0.48, spanZ, false);
      addTpEdge(tp.maxX, tp.centerZ, 0.48, spanZ, false);
      addTpEdge(tp.minX + segW * 0.5, tp.maxZ, segW, 0.48, true);
      addTpEdge(tp.maxX - segW * 0.5, tp.maxZ, segW, 0.48, true);

      const gx = tp.centerX, gz = tp.maxZ;
      tpArchP.push({ x: gx - gateW * 0.5, y: baseY + 3.4, z: gz, w: 1.1, h: 6.8, d: 1.1 });
      tpArchP.push({ x: gx + gateW * 0.5, y: baseY + 3.4, z: gz, w: 1.1, h: 6.8, d: 1.1 });
      tpArchB.push({ x: gx, y: baseY + 6.5, z: gz, w: gateW + 1.8, h: 1.5, d: 0.9 });

      let signMat = this.techParkSignCache.get(tp.id);
      if (!signMat) {
        const tex = markShared(createTechParkSignTexture(tp.name, tp.marathiName));
        signMat = markShared(new THREE.MeshBasicMaterial({ map: tex, color: this.signToneHex }));
        this.techParkSignCache.set(tp.id, signMat);
      }
      const pGeo = new THREE.PlaneGeometry(Math.min(9.5, gateW - 0.8), 2.2);
      const sF = new THREE.Mesh(pGeo, signMat);
      sF.position.set(gx, baseY + 6.6, gz + 0.48);
      const sB = new THREE.Mesh(pGeo, signMat);
      sB.position.set(gx, baseY + 6.6, gz - 0.48);
      sB.rotation.y = Math.PI;
      group.add(sF, sB);
    }

    const mountFacade = (arr, mats) => {
      arr.forEach((b, idx) => {
        if (!b.positions.length) return;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(b.positions, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.normals, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uvs, 2));
        geo.setIndex(b.indices);
        group.add(new THREE.Mesh(geo, mats[idx]));
      });
    };
    mountFacade(builders, this.materials);
    mountFacade(wadaBuilders, this.wadaMaterials);
    mountFacade(lowriseBuilders, this.lowriseMaterials);

    this._addInst(group, pillars, this.m.pillar, (p) => [p.s, p.h, p.s]);
    this._addInst(group, pillarPlinths, this.m.pillarPlinth, (p) => [p.s, p.h, p.s]);
    this._addInst(group, podiumSlabs, this.m.podium, (s) => [s.w, s.h, s.d]);
    this._addInst(group, resCores, this.residentialLobbyMat, (c) => [c.w, c.h, c.d]);
    this._addInst(group, comCores, this.commercialLobbyMat, (c) => [c.w, c.h, c.d]);
    const slMesh = this._addInst(group, stiltLights, this.stiltLightMat, () => [1.6, 0.14, 0.3]);
    if (slMesh) { slMesh.visible = this.parkingLightsOn; this.activeStiltLightMeshes.add(slMesh); group.userData.stiltLightMesh = slMesh; }
    this._addInst(group, balconySlabs, this.m.balSlab, (b) => [b.w, b.h, b.d]);
    this._addInst(group, balconyRailings, this.m.balRail, (b) => [b.w, b.h, b.d]);
    this._addInst(group, roofSlabs, this.m.roofSlab, (r) => [r.w, r.h, r.d]);
    this._addInst(group, rooftops, this.m.rooftop, (r) => [r.w, r.h, r.d]);
    this._addInst(group, borderPads, this.m.borderPad, (b) => [b.w, b.h, b.d]);
    this._addInst(group, borderWalls, this.m.borderWall, (b) => [b.w, b.h, b.d]);
    this._addInst(group, borderCaps, this.m.borderCap, (b) => [b.w, b.h, b.d]);
    this._addInst(group, borderPillars, this.m.borderPillar, (p) => [p.s, p.h, p.s]);
    this._addInst(group, wadaPlinths, this.m.wadaPlinth, (b) => [b.w, b.h, b.d]);
    this._addInst(group, wadaRoofsRed, this.m.wadaRoofRed, (r) => [r.w, r.h, r.d], this.roofGeo);
    this._addInst(group, wadaRoofsSlate, this.m.wadaRoofSlate, (r) => [r.w, r.h, r.d], this.roofGeo);
    this._addInst(group, wadaBalconies, this.m.wadaBalcony, (b) => [b.w, b.h, b.d]);
    this._addInst(group, wadaShopfronts, this.m.wadaShop, (b) => [b.w, b.h, b.d]);
    this._addInst(group, lowriseParapets, this.m.lowriseParapet, (b) => [b.w, b.h, b.d]);
    this._addInst(group, sintexTanks, this.m.sintexTank, (b) => [b.w, b.h, b.d]);
    this._addInst(group, tpPlazas, this.m.tpPlaza, (b) => [b.w, b.h, b.d]);
    this._addInst(group, tpLowWalls, this.m.tpLowWall, (b) => [b.w, b.h, b.d]);
    this._addInst(group, tpGlass, this.m.tpGlass, (b) => [b.w, b.h, b.d]);
    this._addInst(group, tpHedges, this.m.tpHedge, (b) => [b.w, b.h, b.d]);
    this._addInst(group, tpArchP, this.m.tpArchPillar, (b) => [b.w, b.h, b.d]);
    this._addInst(group, tpArchB, this.m.tpArchBeam, (b) => [b.w, b.h, b.d]);
    const bMesh = this._addInst(group, beacons, this.beaconMat, () => [1, 1, 1], this.beaconGeo);
    if (bMesh) { bMesh.visible = this.beaconsOn; this.activeBeaconMeshes.add(bMesh); group.userData.beaconMesh = bMesh; }

    return group;
  }

  // TIER 3 (135–520 m): Reduced-order M_approx — textured building/Wada/lowrise shafts & roofs ONLY (with real window lights!)
  _buildCellTier3Approx(cellTowers, cellWadas) {
    const group = new THREE.Group();
    const builders = this.materials.map(() => ({ positions: [], normals: [], uvs: [], indices: [] }));
    const wadaBuilders = this.wadaMaterials.map(() => ({ positions: [], normals: [], uvs: [], indices: [] }));
    const lowriseBuilders = this.lowriseMaterials.map(() => ({ positions: [], normals: [], uvs: [], indices: [] }));
    const roofCaps = [], wadaRoofsRed = [], wadaRoofsSlate = [];

    for (const t of cellTowers) {
      const bayW = t.kind === 'commercial' ? BAY_WIDTH_COMMERCIAL : BAY_WIDTH_RESIDENTIAL;
      appendBoxWalls(builders[t.styleIdx], { x: t.x, yStart: t.baseY, z: t.z, w: t.w, shaftH: t.stiltH + t.shaftH, d: t.d, rotY: t.rotY, floors: t.floors + 1 }, bayW, TEX_FLOORS, TEX_BAYS);
      roofCaps.push({ x: t.x, y: t.totalTopY + 0.35, z: t.z, w: t.w + 0.3, h: 0.7, d: t.d + 0.3, rotY: t.rotY });
    }
    for (const wd of cellWadas) {
      const isLowrise = wd.buildingType === 'indian_lowrise';
      const shaftH = (isLowrise ? 0.45 : 0.85) + wd.floors * wd.floorH;
      if (isLowrise) {
        appendBoxWalls(lowriseBuilders[wd.wallPaletteIdx % lowriseBuilders.length], { x: wd.x, yStart: wd.baseY, z: wd.z, w: wd.w, shaftH, d: wd.d, rotY: wd.rotY, floors: wd.floors }, BAY_WIDTH_WADA, WADA_TEX_FLOORS, WADA_TEX_BAYS);
      } else {
        appendBoxWalls(wadaBuilders[wd.wallPaletteIdx % wadaBuilders.length], { x: wd.x, yStart: wd.baseY, z: wd.z, w: wd.w, shaftH, d: wd.d, rotY: wd.rotY, floors: wd.floors }, BAY_WIDTH_WADA, WADA_TEX_FLOORS, WADA_TEX_BAYS);
        if (wd.roofStyle !== 'flat_parapet') {
          const roofH = Math.min(3.2, Math.max(2.0, Math.min(wd.w, wd.d) * 0.24));
          const rObj = { x: wd.x, y: wd.baseY + shaftH + roofH * 0.5 - 0.14, z: wd.z, w: wd.w + 1.6, h: roofH, d: wd.d + 1.6, rotY: wd.rotY };
          (wd.roofPaletteIdx === 0 ? wadaRoofsRed : wadaRoofsSlate).push(rObj);
        }
      }
    }

    const mountFacade = (arr, mats) => {
      arr.forEach((b, idx) => {
        if (!b.positions.length) return;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(b.positions, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.normals, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uvs, 2));
        geo.setIndex(b.indices);
        group.add(new THREE.Mesh(geo, mats[idx]));
      });
    };
    mountFacade(builders, this.materials);
    mountFacade(wadaBuilders, this.wadaMaterials);
    mountFacade(lowriseBuilders, this.lowriseMaterials);
    this._addInst(group, roofCaps, this.m.roofSlab, (r) => [r.w, r.h, r.d]);
    this._addInst(group, wadaRoofsRed, this.m.wadaRoofRed, (r) => [r.w, r.h, r.d], this.roofGeo);
    this._addInst(group, wadaRoofsSlate, this.m.wadaRoofSlate, (r) => [r.w, r.h, r.d], this.roofGeo);
    return group;
  }

  // TIER 4 (520–1,850 m): Ultra-light merged M_impostor with exact floor-scaled window-dot UVs (max 3 draw calls/cell!)
  // Shows dark silhouettes with scattered bright window light spots at dusk/night, and muted realistic facades in daytime!
  _buildCellTier4Impostor(cell, map) {
    const prisms = cell.t4SkylinePrisms || [];
    if (!prisms.length) return null;
    const group = new THREE.Group();
    const builders = [
      { positions: [], normals: [], uvs: [], indices: [] },
      { positions: [], normals: [], uvs: [], indices: [] },
      { positions: [], normals: [], uvs: [], indices: [] }
    ];
    for (let i = 0; i < prisms.length; i++) {
      const [x, z, w, h, d, rotY, kindIdx] = prisms[i];
      const baseY = map.getHeightAt(x, z);
      const bIdx = kindIdx === 1 ? 1 : kindIdx === 2 ? 2 : 0;
      const approxFloors = Math.max(2, Math.round(h / 3.7));
      appendBoxWalls(builders[bIdx], { x, yStart: baseY, z, w, shaftH: h, d, rotY, floors: approxFloors }, 4.5, 16, 8);
    }
    const mats = [this.m.t4Res, this.m.t4Com, this.m.t4Wada];
    for (let idx = 0; idx < 3; idx++) {
      const b = builders[idx];
      if (!b.positions.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uvs, 2));
      geo.setIndex(b.indices);
      group.add(new THREE.Mesh(geo, mats[idx]));
    }
    return group;
  }

  applyTiming(timingId, skyEnvMap = null) {
    const cfg = TIMINGS[timingId].lights;
    const dist = getCityLightDistribution(timingId);

    const glassReflectByTiming = {
      early_morning: 1.15, mid_morning: 1.75, afternoon: 1.85,
      pre_evening: 2.05, dusk: 1.4, late_night: 0.42
    };
    const glassEnvInt = glassReflectByTiming[timingId] ?? 1.4;

    let totalLit = 0, totalWindows = 0;
    for (const mat of [...this.materials, ...this.wadaMaterials, ...this.lowriseMaterials]) {
      if (mat.userData.updateWindowLighting) {
        const res = mat.userData.updateWindowLighting(dist.litFractionMean, dist.litFractionStd);
        totalLit += res.litCount;
        totalWindows += res.totalCount;
      }
      mat.emissiveIntensity = dist.windowEmissiveIntensity;
      mat.color.set(cfg.buildingTint);
      if (mat.userData.kind === 'commercial') {
        if (skyEnvMap) { mat.envMap = skyEnvMap; mat.needsUpdate = true; }
        mat.envMapIntensity = glassEnvInt;
      }
    }

    // Update Tier 4 distant skyline impostors: dark silhouettes + crisp bright window dots at night/dusk/dawn!
    const isNightish = timingId === 'late_night' || timingId === 'dusk' || timingId === 'early_morning';
    this.m.t4Res.userData.updateTier4Lighting(dist.litFractionMean, isNightish, cfg.buildingTint, dist.windowEmissiveIntensity);
    this.m.t4Com.userData.updateTier4Lighting(dist.litFractionMean, isNightish, cfg.buildingTint, dist.windowEmissiveIntensity);
    this.m.t4Wada.userData.updateTier4Lighting(dist.litFractionMean * 1.05, isNightish, cfg.buildingTint, dist.windowEmissiveIntensity);
    if (skyEnvMap) { this.m.t4Com.envMap = skyEnvMap; this.m.t4Com.needsUpdate = true; }

    this.parkingLightsOn = dist.streetlightsOn;
    this.beaconsOn = dist.rooftopBeaconsOn;
    for (const sm of this.activeStiltLightMeshes) sm.visible = this.parkingLightsOn;
    for (const bm of this.activeBeaconMeshes) bm.visible = this.beaconsOn;

    if (skyEnvMap) { this.commercialLobbyMat.envMap = skyEnvMap; this.commercialLobbyMat.needsUpdate = true; }
    this.commercialLobbyMat.envMapIntensity = glassEnvInt * 0.9;
    this.commercialLobbyMat.emissiveIntensity = this.parkingLightsOn ? 0.55 : 0.0;
    this.residentialLobbyMat.emissiveIntensity = this.parkingLightsOn ? 0.35 : 0.0;

    this.signToneHex = !this.parkingLightsOn ? '#edf2f7' : timingId === 'late_night' ? '#a6bdd4' : '#bfd4e8';
    for (const sm of this.techParkSignCache.values()) sm.color.set(this.signToneHex);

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
    if (this.beaconsOn && this.activeBeaconMeshes.size > 0) {
      const pulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(elapsed * 2.4));
      this.beaconMat.color.setRGB(pulse, 0.12 * pulse, 0.18 * pulse);
    }
  }
}
