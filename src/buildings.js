// Indian / Pune High-Rise Architecture Builder:
// - Reads building distribution, floor heights, stilt parking & balcony parameters directly from src/items_list.yaml
// - True real-world scale: Residential floors = 3.5m (~2x human height), Commercial floors = 4.2m (~2.4x human height)
// - Open Indian ground-floor stilt parking with concrete RCC pillars, recessed lift lobby core & ceiling lights
// - Two distinct types:
//   (1) Residential towers with real protruding 3D balconies & railings + warm apartment window lighting
//   (2) Commercial / IT towers with reflective glass curtain walls, aluminum mullions & cool-white office strips
// - Synchronized with the single authoritative getCityLightDistribution(timingId) function!

import * as THREE from 'three';
import itemsListRaw from './items_list.yaml?raw';
import { TIMINGS, getCityLightDistribution } from './config.js';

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

// Parse the `buildings:` YAML block from src/items_list.yaml (preserving defaults if any key omitted)
export function parseBuildingConfigFromYaml(yamlText = itemsListRaw) {
  const cfg = {
    floorHeightResidential: 3.5,
    floorHeightCommercial: 4.2,
    groundStiltHeight: 4.6,
    minFloorsResidential: 10,
    maxFloorsResidential: 24,
    minFloorsCommercial: 10,
    maxFloorsCommercial: 22,
    distribution: { residential: 0.68, commercial: 0.32 },
    residentialBalconies: { enabled: true, depth: 1.55, railingHeight: 1.12 },
    groundParkingPillars: { enabled: true, spacing: 5.8, size: 0.75 }
  };

  let inBuildings = false;
  let subSection = null;

  for (const rawLine of yamlText.split(/\r?\n/)) {
    const stripped = rawLine.trim();
    if (!stripped || stripped.startsWith('#')) continue;

    const indent = rawLine.search(/\S/);
    if (indent === 0) {
      inBuildings = stripped.toLowerCase().startsWith('buildings:');
      subSection = null;
      continue;
    }
    if (!inBuildings) continue;

    const m = stripped.match(/^([a-zA-Z0-9_]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1];
    const valStr = m[2].trim();

    if (indent <= 2 && valStr === '') {
      subSection = key;
      continue;
    }

    const parseVal = (s) => {
      if (s === 'true') return true;
      if (s === 'false') return false;
      const num = Number(s);
      return Number.isFinite(num) ? num : s;
    };
    const val = parseVal(valStr);

    if (indent <= 2) {
      subSection = null;
      if (key === 'floor_height_residential_m' && typeof val === 'number') cfg.floorHeightResidential = val;
      else if (key === 'floor_height_commercial_m' && typeof val === 'number') cfg.floorHeightCommercial = val;
      else if (key === 'ground_stilt_height_m' && typeof val === 'number') cfg.groundStiltHeight = val;
      else if (key === 'min_floors_residential' && typeof val === 'number') cfg.minFloorsResidential = val;
      else if (key === 'max_floors_residential' && typeof val === 'number') cfg.maxFloorsResidential = val;
      else if (key === 'min_floors_commercial' && typeof val === 'number') cfg.minFloorsCommercial = val;
      else if (key === 'max_floors_commercial' && typeof val === 'number') cfg.maxFloorsCommercial = val;
    } else if (subSection === 'distribution' && typeof val === 'number') {
      if (key === 'residential') cfg.distribution.residential = val;
      else if (key === 'commercial') cfg.distribution.commercial = val;
    } else if (subSection === 'residential_balconies') {
      if (key === 'enabled' && typeof val === 'boolean') cfg.residentialBalconies.enabled = val;
      else if (key === 'depth_m' && typeof val === 'number') cfg.residentialBalconies.depth = val;
      else if (key === 'railing_height_m' && typeof val === 'number') cfg.residentialBalconies.railingHeight = val;
    } else if (subSection === 'ground_parking_pillars') {
      if (key === 'enabled' && typeof val === 'boolean') cfg.groundParkingPillars.enabled = val;
      else if (key === 'pillar_spacing_m' && typeof val === 'number') cfg.groundParkingPillars.spacing = val;
      else if (key === 'pillar_size_m' && typeof val === 'number') cfg.groundParkingPillars.size = val;
    }
  }

  // Normalize distribution weights cleanly so residential + commercial = 1.0
  const sum = Math.max(0.001, cfg.distribution.residential + cfg.distribution.commercial);
  cfg.distribution.residential /= sum;
  cfg.distribution.commercial /= sum;
  return cfg;
}

// Each texture tile represents exactly TEX_FLOORS vertical floors x TEX_BAYS horizontal bays.
// Because tower wall geometry assigns exact world-scale UVs (floors / TEX_FLOORS),
// EVERY floor on EVERY 10-to-24 floor building has exact physical height (3.5m residential / 4.2m commercial)!
const TEX_FLOORS = 8;
const TEX_BAYS = 4;
const BAY_WIDTH_RESIDENTIAL = 4.6; // meters per residential room bay
const BAY_WIDTH_COMMERCIAL = 4.2;  // meters per glass curtain-wall bay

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
      winBot: '#314456',
      litColors: ['#ffd48a', '#ffe6b5', '#ffbc6b', '#d9ecff'],
      varianceSign: -1.0,
      roughness: 0.92,
      metalness: 0.0
    },
    // Residential 1: Classic Cream & Stone Pune Society High-Rise
    {
      kind: 'residential',
      wallBase: '#f2ece2',
      slabBand: '#b5a896',
      recess: '#6e6a65',
      frame: '#948f88',
      winTop: '#4d677d',
      winBot: '#334659',
      litColors: ['#ffd891', '#ffebb8', '#ffc275', '#e2f0ff'],
      varianceSign: 0.35,
      roughness: 0.91,
      metalness: 0.0
    },
    // Commercial 2: Modern Pune IT Park Blue-Silver Glass Curtain Wall Tower
    {
      kind: 'commercial',
      wallBase: '#637a94',
      slabBand: '#46586e',
      mullion: '#a6bacf',
      winTop: '#6492ba',
      winBot: '#3a5f82',
      litColors: ['#dceeff', '#ebf5ff', '#cfe6ff', '#fff0d4'],
      varianceSign: -0.35,
      roughness: 0.74,
      metalness: 0.04
    },
    // Commercial 3: Corporate Teal-Glass & Warm Bronze Curtain Wall Tower
    {
      kind: 'commercial',
      wallBase: '#5d6875',
      slabBand: '#a6876d',
      mullion: '#909ca8',
      winTop: '#568596',
      winBot: '#325463',
      litColors: ['#e3f0ff', '#fff1d6', '#cce4ff', '#f5f8ff'],
      varianceSign: 1.0,
      roughness: 0.76,
      metalness: 0.04
    }
  ];

  return styles.map((style, sIdx) => {
    const diffCanvas = document.createElement('canvas');
    diffCanvas.width = 512;
    diffCanvas.height = 1024;
    const dCtx = diffCanvas.getContext('2d');

    const emisCanvas = document.createElement('canvas');
    emisCanvas.width = 256;
    emisCanvas.height = 512;
    const eCtx = emisCanvas.getContext('2d');

    dCtx.fillStyle = style.wallBase;
    dCtx.fillRect(0, 0, 512, 1024);
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, 256, 512);

    const rand = mulberry32(7200 + sIdx * 431);
    const floorH = 1024 / TEX_FLOORS; // 128px per real floor -> crisp large windows!
    const bayW = 512 / TEX_BAYS;      // 128px per room bay

    const windows = [];

    for (let f = 0; f < TEX_FLOORS; f++) {
      const y = f * floorH;

      if (style.kind === 'residential') {
        // Horizontal concrete slab fascia at bottom of floor + subtle lintel
        dCtx.fillStyle = style.slabBand;
        dCtx.fillRect(0, y, 512, 16);
        dCtx.fillStyle = style.frame;
        dCtx.fillRect(0, y + 16, 512, 4);

        for (let b = 0; b < TEX_BAYS; b++) {
          const x = b * bayW;
          const padX = 18;
          const padTop = 26;
          const winW = bayW - padX * 2;
          const winH = floorH - padTop - 22;

          // Deep recessed window/balcony doorway frame
          dCtx.fillStyle = style.recess;
          dCtx.fillRect(x + padX - 4, y + padTop - 3, winW + 8, winH + 6);

          // Window glass panes with subtle sky gradient (2-panel Indian sliding window / balcony French door)
          const rGrad = dCtx.createLinearGradient(0, y + padTop, 0, y + padTop + winH);
          rGrad.addColorStop(0, style.winTop);
          rGrad.addColorStop(1, style.winBot);
          dCtx.fillStyle = rGrad;
          dCtx.fillRect(x + padX, y + padTop, winW, winH);
          // Center mullion divider
          dCtx.fillStyle = style.frame;
          dCtx.fillRect(x + padX + winW * 0.48, y + padTop, 4, winH);
          // Sill ledge
          dCtx.fillRect(x + padX - 5, y + padTop + winH, winW + 10, 5);

          windows.push({
            rank: 0,
            color: style.litColors[Math.floor(rand() * style.litColors.length)],
            brightness: 0.68 + rand() * 0.32,
            ex: (x + padX) * 0.5,
            ey: (y + padTop) * 0.5,
            ew: winW * 0.5,
            eh: winH * 0.5,
            kind: 'residential'
          });
        }
      } else {
        // Commercial IT Curtain-Wall Floor: bright sky-reflecting glass strip + aluminum spandrel & mullions!
        dCtx.fillStyle = style.slabBand;
        dCtx.fillRect(0, y, 512, 24); // Spandrel beam band
        dCtx.fillStyle = style.mullion;
        dCtx.fillRect(0, y + 24, 512, 5);

        const glassY = y + 29;
        const glassH = floorH - 35;
        const cGrad = dCtx.createLinearGradient(0, glassY, 0, glassY + glassH);
        cGrad.addColorStop(0, style.winTop);
        cGrad.addColorStop(1, style.winBot);

        for (let b = 0; b < TEX_BAYS; b++) {
          const x = b * bayW;
          dCtx.fillStyle = cGrad;
          dCtx.fillRect(x + 4, glassY, bayW - 8, glassH);
          // Subtle diagonal glass sky-reflection highlight
          dCtx.fillStyle = 'rgba(225, 242, 255, 0.14)';
          dCtx.beginPath();
          dCtx.moveTo(x + 8, glassY + 4);
          dCtx.lineTo(x + bayW * 0.56, glassY + 4);
          dCtx.lineTo(x + bayW * 0.24, glassY + glassH - 4);
          dCtx.lineTo(x + 8, glassY + glassH - 4);
          dCtx.closePath();
          dCtx.fill();
          // Sleek vertical aluminum curtain-wall mullions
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

    // Stratified uniform ranks shuffled organically -> exact empirical city light percentage!
    windows.forEach((w, idx) => {
      w.rank = (idx + 0.5) / windows.length;
    });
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

    const mat = new THREE.MeshStandardMaterial({
      map: diffTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: emisTex,
      emissiveIntensity: 0.0,
      roughness: style.roughness,
      metalness: style.metalness
    });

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
            // Subtle warm interior ceiling glow band inside office windows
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

// Append the 4 vertical walls of a tower into a merged BufferGeometry builder with EXACT world-scale UVs!
function appendTowerWalls(builder, tower, bayWidth) {
  const { x, yStart, z, w, shaftH, d, rotY, floors } = tower;
  const hw = w * 0.5;
  const hd = d * 0.5;
  const y0 = yStart;
  const y1 = yStart + shaftH;
  const vRepeat = floors / TEX_FLOORS;
  const uRepeatW = Math.max(1, Math.round(w / bayWidth)) / TEX_BAYS;
  const uRepeatD = Math.max(1, Math.round(d / bayWidth)) / TEX_BAYS;

  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const toWorld = (lx, ly, lz) => [x + lx * cos + lz * sin, ly, z - lx * sin + lz * cos];
  const normToWorld = (nx, nz) => [nx * cos + nz * sin, 0, -nx * sin + nz * cos];

  const faces = [
    // Front (+Z)
    { pts: [[-hw, y0, hd], [hw, y0, hd], [hw, y1, hd], [-hw, y1, hd]], n: [0, 1], uMax: uRepeatW },
    // Back (-Z)
    { pts: [[hw, y0, -hd], [-hw, y0, -hd], [-hw, y1, -hd], [hw, y1, -hd]], n: [0, -1], uMax: uRepeatW },
    // Right (+X)
    { pts: [[hw, y0, hd], [hw, y0, -hd], [hw, y1, -hd], [hw, y1, hd]], n: [1, 0], uMax: uRepeatD },
    // Left (-X)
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
    this.config = parseBuildingConfigFromYaml(itemsListRaw);
    this.materials = createArchitecturalMaterials();
    this.beaconMat = new THREE.MeshBasicMaterial({ color: '#ff2b3a' });
    this.stiltLightMat = new THREE.MeshBasicMaterial({ color: '#ffe0a3' });
    this.commercialLobbyMat = new THREE.MeshStandardMaterial({
      color: '#2c4157',
      emissive: new THREE.Color('#cce6ff'),
      emissiveIntensity: 0.0,
      roughness: 0.72,
      metalness: 0.06
    });
    this.residentialLobbyMat = new THREE.MeshStandardMaterial({
      color: '#524b44',
      emissive: new THREE.Color('#ffdca0'),
      emissiveIntensity: 0.0,
      roughness: 0.88,
      metalness: 0.0
    });

    this.beaconMesh = null;
    this.stiltLightMesh = null;
    this.counts = { residential: 0, commercial: 0, total: 0, balconies: 0, pillars: 0 };
    this.lastLightStats = { litCount: 0, totalCount: 0, actualLitFraction: 0 };
  }

  buildIntoWorld(map, root, rand) {
    const cfg = this.config;
    const towers = [];
    const landmarks = Object.values(map.nodes).filter((n) => n.landmark);

    const step = 50;
    for (let x = -395; x <= 740; x += step) {
      for (let z = -820; z <= 700; z += step) {
        const jx = x + (rand() - 0.5) * 16;
        const jz = z + (rand() - 0.5) * 16;

        if (map.getRoadDistanceAt(jx, jz) < 26) continue;
        if (Math.hypot(jx - 0, jz - -40) < 228) continue;
        if (Math.hypot(jx - 470, jz - 360) < 120) continue;
        if (Math.hypot(jx - 540, jz - -740) < 130) continue;
        // Reserve clean gated compound + East-facing 6th-floor sunrise vista for Sahyadri Heights society!
        if (jx > -78 && jx < 88 && jz > 652 && jz < 792) continue;
        if (landmarks.some((lm) => Math.hypot(jx - lm.x, jz - lm.z) < 60)) continue;

        const baseY = map.getHeightAt(jx, jz);
        if (baseY > 15) continue;

        const keepProb = jx < 560 && z > -640 && z < 600 ? 0.66 : 0.4;
        if (rand() > keepProb) continue;

        // Building type driven directly by `buildings.distribution` in src/items_list.yaml!
        const isCommercial = rand() >= cfg.distribution.residential;
        const kind = isCommercial ? 'commercial' : 'residential';

        const minF = isCommercial ? cfg.minFloorsCommercial : cfg.minFloorsResidential;
        const maxF = isCommercial ? cfg.maxFloorsCommercial : cfg.maxFloorsResidential;
        const floors = minF + Math.floor(rand() * (Math.max(1, maxF - minF + 1)));
        const floorH = isCommercial ? cfg.floorHeightCommercial : cfg.floorHeightResidential;
        const stiltH = cfg.groundParkingPillars.enabled ? cfg.groundStiltHeight : 0;
        const shaftH = floors * floorH;

        const w = isCommercial ? 18 + rand() * 14 : 15 + rand() * 12;
        const d = isCommercial ? 16 + rand() * 12 : 14 + rand() * 11;
        const rotY = (Math.floor(rand() * 4) * Math.PI) / 2 + (rand() - 0.5) * 0.06;
        const styleIdx = isCommercial
          ? 2 + Math.floor(rand() * 2)
          : Math.floor(rand() * 2);

        towers.push({
          kind,
          x: jx,
          baseY,
          yStart: baseY + stiltH,
          stiltH,
          z: jz,
          w,
          d,
          floors,
          floorH,
          shaftH,
          totalTopY: baseY + stiltH + shaftH,
          rotY,
          styleIdx,
          hasBeacon: floors >= 18
        });

        // Register exact rotated OBB (+ broad-phase AABB) for true 3D vehicle & human collision
        const halfW = w * 0.5 + (kind === 'residential' && cfg.residentialBalconies.enabled ? 0.3 : 0);
        const halfL = d * 0.5 + (kind === 'residential' && cfg.residentialBalconies.enabled ? 0.3 : 0);
        const cosR = Math.abs(Math.cos(rotY));
        const sinR = Math.abs(Math.sin(rotY));
        const extX = halfW * cosR + halfL * sinR;
        const extZ = halfW * sinR + halfL * cosR;
        map.buildingColliders.push({
          x: jx,
          z: jz,
          fx: Math.sin(rotY),
          fz: Math.cos(rotY),
          halfW,
          halfL,
          boundR: Math.hypot(halfW, halfL),
          minX: jx - extX,
          maxX: jx + extX,
          minZ: jz - extZ,
          maxZ: jz + extZ
        });
      }
    }

    // 1. Build 4 merged exact-world-UV tower shaft meshes (2 Residential + 2 Commercial)
    const builders = this.materials.map(() => ({ positions: [], normals: [], uvs: [], indices: [] }));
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

    const pillarSpace = Math.max(3.8, cfg.groundParkingPillars.spacing);
    const pillarSize = cfg.groundParkingPillars.size;
    const balDepth = cfg.residentialBalconies.depth;
    const balRailH = cfg.residentialBalconies.railingHeight;

    let resCount = 0;
    let comCount = 0;

    for (const t of towers) {
      if (t.kind === 'residential') resCount++;
      else comCount++;

      const bayW = t.kind === 'commercial' ? BAY_WIDTH_COMMERCIAL : BAY_WIDTH_RESIDENTIAL;
      appendTowerWalls(builders[t.styleIdx], t, bayW);

      const cos = Math.cos(t.rotY);
      const sin = Math.sin(t.rotY);
      const localToWorld = (lx, ly, lz) => [t.x + lx * cos + lz * sin, ly, t.z - lx * sin + lz * cos];

      // 2. Open Ground-Floor Stilt Parking with RCC Pillars + Recessed Lobby Core + Transfer Slab!
      if (t.stiltH > 0.5) {
        // Transfer podium slab sitting on top of stilt pillars
        podiumSlabs.push({
          x: t.x,
          y: t.yStart - 0.22,
          z: t.z,
          w: t.w + 0.55,
          h: 0.46,
          d: t.d + 0.55,
          rotY: t.rotY
        });

        // Recessed central elevator / lobby core (leaves deep open drive-under parking bays all around!)
        const coreScale = t.kind === 'commercial' ? 0.5 : 0.36;
        const coreObj = {
          x: t.x,
          y: t.baseY + t.stiltH * 0.5 - 1.5,
          z: t.z,
          w: t.w * coreScale,
          h: t.stiltH + 3.0,
          d: t.d * coreScale,
          rotY: t.rotY
        };
        if (t.kind === 'commercial') comCores.push(coreObj);
        else resCores.push(coreObj);

        // Perimeter RCC structural pillars around the stilt parking floor!
        const nx = Math.max(2, Math.round((t.w - 1.2) / pillarSpace) + 1);
        const nz = Math.max(2, Math.round((t.d - 1.2) / pillarSpace) + 1);
        const halfPx = t.w * 0.5 - pillarSize * 0.75;
        const halfPz = t.d * 0.5 - pillarSize * 0.75;

        for (let ix = 0; ix < nx; ix++) {
          const lx = -halfPx + (ix / (nx - 1)) * (halfPx * 2);
          for (let iz = 0; iz < nz; iz++) {
            // Perimeter pillars only (leaves open interior parking bays!)
            if (ix > 0 && ix < nx - 1 && iz > 0 && iz < nz - 1) continue;
            const lz = -halfPz + (iz / (nz - 1)) * (halfPz * 2);
            const [px, py, pz] = localToWorld(lx, t.baseY + t.stiltH * 0.5 - 1.5, lz);
            pillars.push({ x: px, y: py, z: pz, s: pillarSize, h: t.stiltH + 3.0, rotY: t.rotY });

            // Classic Indian parking-pillar safety base plinth extending firmly into sloped terrain
            const [bx, by, bz] = localToWorld(lx, t.baseY + 0.15, lz);
            pillarPlinths.push({ x: bx, y: by, z: bz, s: pillarSize * 1.15, h: 1.9, rotY: t.rotY });
          }
        }

        // Subtle overhead stilt ceiling tube lights (4 per tower under the transfer slab)
        for (const [lx, lz] of [
          [t.w * 0.34, t.d * 0.34],
          [-t.w * 0.34, t.d * 0.34],
          [t.w * 0.34, -t.d * 0.34],
          [-t.w * 0.34, -t.d * 0.34]
        ]) {
          const [sx, sy, sz] = localToWorld(lx, t.yStart - 0.5, lz);
          stiltLights.push({ x: sx, y: sy, z: sz, rotY: t.rotY });
        }
      }

      // 3. Real 3D Protruding Balconies on ALL 4 sides of Residential Towers!
      if (t.kind === 'residential' && cfg.residentialBalconies.enabled) {
        const bayCountW = Math.max(2, Math.round(t.w / BAY_WIDTH_RESIDENTIAL));
        const bayStepW = t.w / bayCountW;
        const balW = bayStepW * 0.72;

        const bayCountD = Math.max(2, Math.round(t.d / BAY_WIDTH_RESIDENTIAL));
        const bayStepD = t.d / bayCountD;
        const balD = bayStepD * 0.72;

        for (let f = 0; f < t.floors; f++) {
          const floorY = t.yStart + f * t.floorH;

          // Front (+Z) & Back (-Z) facades
          for (const sideZ of [1, -1]) {
            for (let b = 0; b < bayCountW; b++) {
              if ((b + (f % 2)) % 2 === 1 && bayCountW >= 3) continue;
              const lx = -t.w * 0.5 + (b + 0.5) * bayStepW;
              const lzSlab = sideZ * (t.d * 0.5 + balDepth * 0.5);
              const lzRail = sideZ * (t.d * 0.5 + balDepth - 0.08);

              const [sx, sy, sz] = localToWorld(lx, floorY + 0.12, lzSlab);
              balconySlabs.push({ x: sx, y: sy, z: sz, w: balW, h: 0.24, d: balDepth, rotY: t.rotY });

              const [rx, ry, rz] = localToWorld(lx, floorY + 0.24 + balRailH * 0.5, lzRail);
              balconyRailings.push({ x: rx, y: ry, z: rz, w: balW, h: balRailH, d: 0.14, rotY: t.rotY });
            }
          }

          // Right (+X) & Left (-X) facades (staggered so residential towers show balconies from every angle!)
          for (const sideX of [1, -1]) {
            for (let b = 0; b < bayCountD; b++) {
              if ((b + ((f + 1) % 2)) % 2 === 1) continue;
              const lz = -t.d * 0.5 + (b + 0.5) * bayStepD;
              const lxSlab = sideX * (t.w * 0.5 + balDepth * 0.5);
              const lxRail = sideX * (t.w * 0.5 + balDepth - 0.08);

              const [sx, sy, sz] = localToWorld(lxSlab, floorY + 0.12, lz);
              balconySlabs.push({ x: sx, y: sy, z: sz, w: balDepth, h: 0.24, d: balD, rotY: t.rotY });

              const [rx, ry, rz] = localToWorld(lxRail, floorY + 0.24 + balRailH * 0.5, lz);
              balconyRailings.push({ x: rx, y: ry, z: rz, w: 0.14, h: balRailH, d: balD, rotY: t.rotY });
            }
          }
        }
      }

      // 4. Rooftop parapet deck, water tanks / HVAC units, and aviation beacons
      roofSlabs.push({
        x: t.x,
        y: t.totalTopY + 0.35,
        z: t.z,
        w: t.w + 0.4,
        h: 0.7,
        d: t.d + 0.4,
        rotY: t.rotY
      });
      rooftops.push({
        x: t.x,
        y: t.totalTopY + 2.4,
        z: t.z,
        w: t.w * (t.kind === 'commercial' ? 0.52 : 0.38),
        h: t.kind === 'commercial' ? 3.8 : 4.6,
        d: t.d * (t.kind === 'commercial' ? 0.52 : 0.38),
        rotY: t.rotY
      });
      if (t.hasBeacon) {
        beacons.push(new THREE.Vector3(t.x, t.totalTopY + 5.6, t.z));
      }
    }

    this.counts = {
      residential: resCount,
      commercial: comCount,
      total: towers.length,
      balconies: balconySlabs.length,
      pillars: pillars.length
    };

    // Mount merged exact-world-UV building facade meshes (4 draw calls total!)
    builders.forEach((b, sIdx) => {
      if (!b.positions.length) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uvs, 2));
      geo.setIndex(b.indices);
      root.add(new THREE.Mesh(geo, this.materials[sIdx]));
    });

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const dummy = new THREE.Object3D();

    const addInstancedBoxes = (items, mat, getScale) => {
      if (!items.length) return null;
      const inst = new THREE.InstancedMesh(boxGeo, mat, items.length);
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

    // Stilt parking RCC concrete pillars + parking safety plinth collars + podium slabs
    addInstancedBoxes(
      pillars,
      new THREE.MeshStandardMaterial({ color: '#b8b2a8', roughness: 0.88 }),
      (p) => [p.s, p.h, p.s]
    );
    addInstancedBoxes(
      pillarPlinths,
      new THREE.MeshStandardMaterial({ color: '#5c5955', roughness: 0.9 }),
      (p) => [p.s, p.h, p.s]
    );
    addInstancedBoxes(
      podiumSlabs,
      new THREE.MeshStandardMaterial({ color: '#8f8980', roughness: 0.86 }),
      (s) => [s.w, s.h, s.d]
    );

    // Central recessed elevator/lobby cores (Residential warm vs Commercial reflective glass)
    addInstancedBoxes(resCores, this.residentialLobbyMat, (c) => [c.w, c.h, c.d]);
    addInstancedBoxes(comCores, this.commercialLobbyMat, (c) => [c.w, c.h, c.d]);

    // Stilt ceiling parking lights
    this.stiltLightMesh = addInstancedBoxes(stiltLights, this.stiltLightMat, () => [1.6, 0.14, 0.3]);

    // Real 3D Residential Balconies (warm sandstone concrete slabs + dark glass-tinted railings!)
    addInstancedBoxes(
      balconySlabs,
      new THREE.MeshStandardMaterial({ color: '#d8cbb8', roughness: 0.82 }),
      (b) => [b.w, b.h, b.d]
    );
    addInstancedBoxes(
      balconyRailings,
      new THREE.MeshStandardMaterial({ color: '#616d7a', roughness: 0.84, metalness: 0.04 }),
      (b) => [b.w, b.h, b.d]
    );

    // Roof caps, rooftop mechanical/water tank blocks & aviation beacons
    addInstancedBoxes(
      roofSlabs,
      new THREE.MeshStandardMaterial({ color: '#6b6f78', roughness: 0.88 }),
      (r) => [r.w, r.h, r.d]
    );
    addInstancedBoxes(
      rooftops,
      new THREE.MeshStandardMaterial({ color: '#565c66', roughness: 0.88 }),
      (r) => [r.w, r.h, r.d]
    );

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

  // Driven exclusively by the single authoritative getCityLightDistribution(timingId) function!
  applyTiming(timingId) {
    const cfg = TIMINGS[timingId].lights;
    const dist = getCityLightDistribution(timingId);

    let totalLit = 0;
    let totalWindows = 0;
    for (const mat of this.materials) {
      if (mat.userData.updateWindowLighting) {
        const res = mat.userData.updateWindowLighting(dist.litFractionMean, dist.litFractionStd);
        totalLit += res.litCount;
        totalWindows += res.totalCount;
      }
      mat.emissiveIntensity = dist.windowEmissiveIntensity;
      mat.color.set(cfg.buildingTint);
    }

    // Stilt ceiling lights & ground lobby glow follow city lighting state cleanly
    const parkingLightsOn = dist.streetlightsOn;
    if (this.stiltLightMesh) this.stiltLightMesh.visible = parkingLightsOn;
    this.commercialLobbyMat.emissiveIntensity = parkingLightsOn ? 0.55 : 0.0;
    this.residentialLobbyMat.emissiveIntensity = parkingLightsOn ? 0.35 : 0.0;
    if (this.beaconMesh) this.beaconMesh.visible = dist.rooftopBeaconsOn;

    this.lastLightStats = {
      timingId,
      targetMean: dist.litFractionMean,
      litCount: totalLit,
      totalCount: totalWindows,
      actualLitFraction: totalWindows > 0 ? totalLit / totalWindows : 0,
      streetlightsOn: dist.streetlightsOn,
      headlightsOn: dist.headlightsOn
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
