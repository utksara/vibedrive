// Native Sahyadri & Pune Tree Pipeline + 3D Instanced Renderer:
// 1. Reads real native tree species from src/items_list.yaml
// 2. Supports fetching real Wikimedia Commons botanical photos & running Canvas image processing
//    to segment silhouettes, extract color palettes, simplify into 3D crown-lobe geometry specs,
//    and save them (pre-saved offline catalog in src/tree_geometries.json via scripts/process_trees.py)
// 3. Renders all species into src/world.js using habitat-aware placement & GPU InstancedMesh batching

import * as THREE from 'three';
import itemsListRaw from './items_list.yaml?raw';
import savedTreeCatalog from './tree_geometries.json';
import { TIMINGS } from './config.js';

const STORAGE_KEY = 'vibedrive_custom_tree_catalog_v1';

// 1. Parse src/items_list.yaml directly into structured species records
export function parseItemsListYaml(yamlText = itemsListRaw) {
  const entries = [];
  let inTrees = false;

  for (const rawLine of yamlText.split(/\r?\n/)) {
    const stripped = rawLine.trim();
    if (!stripped || stripped.startsWith('#')) continue;
    if (stripped.toLowerCase().startsWith('trees:')) {
      inTrees = true;
      continue;
    }
    if (!rawLine.startsWith(' ') && !rawLine.startsWith('\t') && !rawLine.startsWith('-') && stripped.includes(':')) {
      inTrees = false;
      continue;
    }
    if (!inTrees) continue;

    const line = stripped.replace(/^-\s*/, '');
    const [headRaw, ...rest] = line.split(/\s+[—–-]\s+/);
    const head = (headRaw || '').trim();
    const description = rest.join(' — ').trim();

    const sciMatch = head.match(/\(([^)]+)\)/);
    const scientificName = sciMatch ? sciMatch[1].trim() : head;
    const commonName = head.replace(/\s*\([^)]*\)/g, '').trim();
    const slug = commonName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');

    entries.push({
      slug,
      commonName,
      scientificName,
      description,
      habitats: inferHabitats(commonName, scientificName, description)
    });
  }

  return entries;
}

function inferHabitats(commonName, scientificName, description) {
  const text = `${commonName} ${scientificName} ${description}`.toLowerCase();
  const tags = [];
  if (/(riparian|stream|ravine|moist|waterfall)/.test(text)) tags.push('riparian');
  if (/(ghat|valley|foothill|forest)/.test(text)) tags.push('ghat');
  if (/(drier|dry|scrub|drought|ridge|slope|hillside)/.test(text)) tags.push('dry_hill');
  if (/(grove|courtyard|village|fragrant|evergreen)/.test(text)) tags.push('courtyard');
  if (/(lower elevation|yellow|flowering|avenue)/.test(text)) tags.push('avenue');
  if (!tags.length) tags.push('general');
  return tags;
}

// 2. Browser / Runtime Wikimedia Commons Fetcher + Canvas Image-Processing Simplifier
export async function fetchRealTreeImageUrl(species) {
  const query = encodeURIComponent(`"${species.scientificName}" tree`);
  const apiUrl =
    `https://commons.wikimedia.org/w/api.php?action=query&origin=*&generator=search` +
    `&gsrnamespace=6&gsrlimit=8&gsrsearch=${query}&prop=imageinfo&iiprop=url|mime&iiurlwidth=480&format=json`;
  const resp = await fetch(apiUrl);
  if (!resp.ok) return null;
  const data = await resp.json();
  const pages = Object.values(data?.query?.pages || {});

  const penaltyWords = ['leaf', 'fruit', 'seed', 'pod', 'herbarium', 'bark', 'illustration', 'map'];
  let best = null;
  let bestScore = -999;

  for (const p of pages) {
    const title = (p.title || '').toLowerCase();
    const info = p.imageinfo?.[0];
    if (!info || !info.mime?.startsWith('image/') || info.mime.includes('svg')) continue;
    let score = title.includes('tree') ? 15 : 0;
    for (const w of penaltyWords) if (title.includes(w)) score -= 20;
    if (score > bestScore) {
      bestScore = score;
      best = {
        wikimediaTitle: p.title,
        imageUrl: info.thumburl || info.url
      };
    }
  }
  return best;
}

function rgbToHsv(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d > 1e-5) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / d + 2) * 60;
    else h = ((rn - gn) / d + 4) * 60;
  }
  return [h, max > 0 ? d / max : 0, max];
}

function rgbToHex(r, g, b) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${clamp(r).toString(16).padStart(2, '0')}${clamp(g).toString(16).padStart(2, '0')}${clamp(b).toString(16).padStart(2, '0')}`;
}

// Simplify a loaded HTMLImageElement / ImageBitmap into compact 3D botanical geometry + palette
export function simplifyTreeImageToGeometry(imgElement, species) {
  const w = 160;
  const h = 160;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(imgElement, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  const mask = new Uint8Array(w * h);
  let fgMinX = w;
  let fgMaxX = 0;
  let fgMinY = h;
  let fgMaxY = 0;

  let gSum = [0, 0, 0];
  let gCnt = 0;
  let ySum = [0, 0, 0];
  let yCnt = 0;
  let bSum = [0, 0, 0];
  let bCnt = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const [hue, sat, val] = rgbToHsv(r, g, b);

      const isSky = (hue >= 175 && hue <= 265 && sat > 0.14 && val > 0.45) || (sat < 0.14 && val > 0.76);
      const isGreen = hue >= 52 && hue <= 185 && sat >= 0.14 && val >= 0.1 && val <= 0.88;
      const isYellow = hue >= 34 && hue <= 64 && sat >= 0.52 && val >= 0.58 && y < h * 0.72;
      const isBark = hue >= 10 && hue <= 52 && sat >= 0.1 && sat <= 0.6 && val >= 0.1 && val <= 0.56;

      if (!isSky && (isGreen || isYellow || isBark)) {
        mask[y * w + x] = 1;
        if (x < fgMinX) fgMinX = x;
        if (x > fgMaxX) fgMaxX = x;
        if (y < fgMinY) fgMinY = y;
        if (y > fgMaxY) fgMaxY = y;

        if (isGreen) {
          gSum[0] += r;
          gSum[1] += g;
          gSum[2] += b;
          gCnt++;
        } else if (isYellow) {
          ySum[0] += r;
          ySum[1] += g;
          ySum[2] += b;
          yCnt++;
        } else if (isBark) {
          bSum[0] += r;
          bSum[1] += g;
          bSum[2] += b;
          bCnt++;
        }
      }
    }
  }

  const treeW = Math.max(1, fgMaxX - fgMinX + 1);
  const treeH = Math.max(1, fgMaxY - fgMinY + 1);
  const aspect = Math.max(0.7, Math.min(1.8, treeW / treeH));

  // Slice silhouette into 6 vertical crown bands to estimate canopy width profile
  const profile = [];
  for (let s = 0; s < 6; s++) {
    const row = Math.max(fgMinY, Math.min(fgMaxY, Math.round(fgMaxY - ((s + 2.5) / 8.5) * treeH)));
    let left = w;
    let right = 0;
    for (let x = fgMinX; x <= fgMaxX; x++) {
      if (mask[row * w + x]) {
        if (x < left) left = x;
        if (x > right) right = x;
      }
    }
    profile.push(right >= left ? Number(((right - left + 1) / treeW).toFixed(3)) : 0.5);
  }

  const foliageColor = gCnt > 30 ? rgbToHex(gSum[0] / gCnt, gSum[1] / gCnt, gSum[2] / gCnt) : '#3b643c';
  const secondaryFoliageColor =
    gCnt > 30 ? rgbToHex((gSum[0] / gCnt) * 1.24, (gSum[1] / gCnt) * 1.2, (gSum[2] / gCnt) * 1.15) : '#598752';
  const barkColor = bCnt > 20 ? rgbToHex(bSum[0] / bCnt, bSum[1] / bCnt, bSum[2] / bCnt) : '#5b4738';
  const isCassia = species.scientificName.toLowerCase().includes('cassia fistula');
  const hasBlossoms = isCassia || yCnt / Math.max(1, gCnt + yCnt) > 0.14;
  const blossomColor = hasBlossoms
    ? yCnt > 20
      ? rgbToHex(ySum[0] / yCnt, ySum[1] / yCnt, ySum[2] / yCnt)
      : '#f0cf3c'
    : null;

  const trunkRatio = species.scientificName.toLowerCase().includes('ficus benghalensis') ? 0.28 : 0.34;
  const canopyH = 1 - trunkRatio;
  const rad = Math.max(0.28, Math.min(0.68, aspect * 0.44));

  const crownLobes = [
    { dx: 0, dy: trunkRatio + canopyH * 0.48, dz: 0, rx: rad * 0.76, ry: canopyH * 0.42, rz: rad * 0.76, tone: 'primary' },
    { dx: 0, dy: trunkRatio + canopyH * 0.78, dz: 0, rx: rad * 0.56, ry: canopyH * 0.28, rz: rad * 0.56, tone: 'secondary' }
  ];
  for (let k = 0; k < 4; k++) {
    const ang = (k / 4) * Math.PI * 2 + 0.3;
    crownLobes.push({
      dx: Number((Math.cos(ang) * rad * 0.4).toFixed(3)),
      dy: Number((trunkRatio + canopyH * (0.34 + (k % 2) * 0.16)).toFixed(3)),
      dz: Number((Math.sin(ang) * rad * 0.4).toFixed(3)),
      rx: Number((rad * 0.4).toFixed(3)),
      ry: Number((canopyH * 0.3).toFixed(3)),
      rz: Number((rad * 0.4).toFixed(3)),
      tone: k % 2 === 0 ? 'secondary' : 'primary'
    });
  }

  return {
    ...species,
    palette: {
      foliageColor,
      secondaryFoliageColor,
      barkColor,
      blossomColor,
      blossomDensity: hasBlossoms ? 0.65 : 0
    },
    geometry: {
      baseHeightMeters: 10.5,
      canopyAspect: Number(aspect.toFixed(3)),
      trunkRatio,
      trunkRadiusBottom: 0.036,
      trunkRadiusTop: 0.02,
      branchCount: 4,
      aerialRoots: species.scientificName.toLowerCase().includes('ficus benghalensis'),
      crownShape: 'image_simplified',
      silhouetteProfile: profile,
      crownLobes
    }
  };
}

// Re-run real image fetch + simplification in browser/Electron and persist to localStorage
export async function refreshAndSaveTreeCatalogOnline() {
  const yamlSpecies = parseItemsListYaml(itemsListRaw);
  const savedBySlug = new Map((savedTreeCatalog.species || []).map((s) => [s.slug, s]));
  const updated = [];

  for (const sp of yamlSpecies) {
    try {
      const ref = await fetchRealTreeImageUrl(sp);
      if (ref?.imageUrl) {
        const img = await new Promise((resolve, reject) => {
          const el = new Image();
          el.crossOrigin = 'anonymous';
          el.onload = () => resolve(el);
          el.onerror = reject;
          el.src = ref.imageUrl;
        });
        const simplified = simplifyTreeImageToGeometry(img, sp);
        simplified.source = ref;
        updated.push(simplified);
        continue;
      }
    } catch {
      // Fall back to saved disk spec if offline or CORS restricted
    }
    if (savedBySlug.has(sp.slug)) updated.push(savedBySlug.get(sp.slug));
  }

  if (updated.length) {
    const payload = {
      generatedFrom: 'src/items_list.yaml',
      speciesCount: updated.length,
      species: updated
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
    return payload;
  }
  return savedTreeCatalog;
}

// Load the saved simplified tree geometry catalog (reconciled with src/items_list.yaml)
export function getSavedTreeCatalog() {
  const yamlSpecies = parseItemsListYaml(itemsListRaw);
  let activeCatalog = savedTreeCatalog;

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.species) && parsed.species.length >= yamlSpecies.length) {
        activeCatalog = parsed;
      }
    }
  } catch {
    // Use bundled src/tree_geometries.json
  }

  const bySlug = new Map((activeCatalog.species || []).map((s) => [s.slug, s]));
  return yamlSpecies
    .map((entry) => {
      const match = bySlug.get(entry.slug);
      if (match) {
        return { ...match, description: entry.description, habitats: entry.habitats };
      }
      // Graceful fallback for any newly added line in items_list.yaml before re-running scripts/process_trees.py
      return {
        ...entry,
        palette: {
          foliageColor: '#3a623b',
          secondaryFoliageColor: '#568550',
          barkColor: '#5b4838',
          blossomColor: null,
          blossomDensity: 0
        },
        geometry: {
          baseHeightMeters: 10.0,
          canopyAspect: 1.05,
          trunkRatio: 0.34,
          trunkRadiusBottom: 0.036,
          trunkRadiusTop: 0.02,
          branchCount: 3,
          aerialRoots: false,
          crownShape: 'spreading',
          silhouetteProfile: [0.7, 0.9, 1.0, 0.85, 0.65, 0.4],
          crownLobes: [
            { dx: 0, dy: 0.62, dz: 0, rx: 0.34, ry: 0.26, rz: 0.34, tone: 'primary' },
            { dx: 0, dy: 0.82, dz: 0, rx: 0.25, ry: 0.18, rz: 0.25, tone: 'secondary' }
          ]
        }
      };
    });
}

// Pick an ecologically authentic Maharashtra species for a given Pune world zone
function pickSpeciesForHabitat(speciesList, zone, rand) {
  const matching = speciesList.filter((sp) => {
    const h = sp.habitats || [];
    const sci = (sp.scientificName || '').toLowerCase();
    if (zone === 'riparian') return h.includes('riparian') || h.includes('ghat') || sci.includes('terminalia');
    if (zone === 'courtyard') return h.includes('courtyard') || h.includes('avenue') || sci.includes('benghalensis');
    if (zone === 'dry_hill') return h.includes('dry_hill') || sci.includes('terminalia bellirica');
    if (zone === 'avenue') return h.includes('avenue') || h.includes('courtyard') || sci.includes('arjuna');
    return true;
  });
  const pool = matching.length ? matching : speciesList;
  return pool[Math.floor(rand() * pool.length)];
}

function treeHashRand(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Procedural furrowed woody tree bark texture
function createBarkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const rand = treeHashRand(99211);

  ctx.fillStyle = '#c8bfb4';
  ctx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 160; i++) {
    const x = rand() * 128;
    const y = rand() * 256;
    const h = 22 + rand() * 68;
    const w = 1.5 + rand() * 3.5;
    ctx.fillStyle = rand() < 0.55 ? 'rgba(62, 46, 34, 0.42)' : 'rgba(225, 214, 198, 0.25)';
    ctx.fillRect(x, y, w, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Realistic alpha-cutout botanical leaf-sprig cluster texture (stems + layered pointed leaves + natural sky gaps!)
function createLeafClusterTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const rand = treeHashRand(55109);
  ctx.clearRect(0, 0, 256, 256);

  // Subtle dark central twigs radiating into the leaf cluster
  ctx.strokeStyle = 'rgba(72, 56, 38, 0.92)';
  ctx.lineCap = 'round';
  const twigs = [
    [128, 218, 128, 52, 4.2],
    [128, 172, 66, 98, 2.8],
    [128, 168, 192, 96, 2.8],
    [128, 126, 78, 62, 2.2],
    [128, 124, 180, 64, 2.2]
  ];
  for (const [x0, y0, x1, y1, lw] of twigs) {
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) * 0.5 + (rand() - 0.5) * 14, (y0 + y1) * 0.5, x1, y1);
    ctx.stroke();
  }

  // Paint ~78 overlapping natural elliptical leaves with subtle shade variation & crisp sunlit tips!
  for (let i = 0; i < 78; i++) {
    const ang = rand() * Math.PI * 2;
    const rad = Math.pow(rand(), 0.62) * 86;
    const lx = 128 + Math.cos(ang) * rad;
    const ly = 124 + Math.sin(ang) * rad * 0.92;
    const leafLen = 18 + rand() * 19;
    const leafW = 7 + rand() * 7.5;
    const rot = ang + (rand() - 0.5) * 1.1;

    // Bright neutral-tinted green/grey values so species material color multiplies accurately!
    const lum = 152 + Math.floor(rand() * 92);
    const gBoost = Math.min(255, lum + 18);
    const bDrop = Math.max(80, lum - 26);

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.fillStyle = `rgb(${lum - 8}, ${gBoost}, ${bDrop})`;
    ctx.beginPath();
    ctx.moveTo(-leafLen * 0.5, 0);
    ctx.quadraticCurveTo(0, -leafW, leafLen * 0.5, 0);
    ctx.quadraticCurveTo(0, leafW, -leafLen * 0.5, 0);
    ctx.closePath();
    ctx.fill();

    // Fine leaf midrib vein
    ctx.strokeStyle = `rgba(${Math.min(255, lum + 24)}, ${Math.min(255, gBoost + 24)}, ${bDrop}, 0.55)`;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(-leafLen * 0.42, 0);
    ctx.lineTo(leafLen * 0.38, 0);
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// 3D Multi-Card Crossed Leaf-Sprig Cluster BufferGeometry (4 intersecting angled leaf cards with smooth outward normals!)
function createFoliageSprigGeometry() {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const planes = [
    { rx: 0.16, ry: 0.0, rz: 0.1, s: 1.08 },
    { rx: -0.14, ry: Math.PI / 3, rz: -0.12, s: 1.02 },
    { rx: 0.18, ry: (2 * Math.PI) / 3, rz: 0.14, s: 1.0 },
    { rx: Math.PI * 0.44, ry: 0.4, rz: 0.1, s: 0.96 } // Horizontal canopy crown cap card!
  ];

  const corners = [
    [-1, -1, 0, 0, 0],
    [1, -1, 0, 1, 0],
    [1, 1, 0, 1, 1],
    [-1, 1, 0, 0, 1]
  ];
  const euler = new THREE.Euler();
  const vec = new THREE.Vector3();
  const norm = new THREE.Vector3();

  for (const pl of planes) {
    euler.set(pl.rx, pl.ry, pl.rz);
    const base = positions.length / 3;
    for (const [cx, cy, cz, u, v] of corners) {
      vec.set(cx * pl.s, cy * pl.s, cz).applyEuler(euler);
      positions.push(vec.x, vec.y, vec.z);
      // Soft canopy dome normal prevents harsh dark flat-plane shading!
      norm.set(vec.x, vec.y + 0.48, vec.z).normalize();
      normals.push(norm.x, norm.y, norm.z);
      uvs.push(u, v);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

// 3. Multi-Resolution Spatial-Cell Tree System (Tier 2 Full Branches+Leaf Sprigs, Tier 3 Crossed Proxy, Tier 4 Clump Impostor!)
function createCrossedTreeProxyGeometry() {
  const positions = [], normals = [], uvs = [], indices = [];
  for (const ry of [0, Math.PI * 0.5]) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const base = positions.length / 3;
    for (const [lx, ly, u, v] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) {
      positions.push(lx * c, ly, lx * s);
      normals.push(0, 0.85, 0.52);
      uvs.push(u, v);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.userData.shared = true;
  return geo;
}

export class NativePuneTreeSystem {
  constructor() {
    this.speciesList = getSavedTreeCatalog();
    this.foliageMaterials = [];
    this.blossomMaterials = [];
    this.speciesCounts = {};
    this._speciesMats = new Map();
  }

  buildIntoWorld(map, root, rand, multiRes = null) {
    const allPlacements = [];
    // Ensure iconic Pune Old Town flowering trees (Gulmohar red-orange & Jarul/Bougainvillea magenta-pink) are always available!
    const extraFlowering = [
      {
        slug: 'gulmohar_flame',
        commonName: 'Gulmohar (Flame Tree)',
        scientificName: 'Delonix regia',
        habitats: ['old_town_flower', 'courtyard', 'avenue'],
        palette: { foliageColor: '#3a6634', secondaryFoliageColor: '#4e7c42', barkColor: '#5c4b3c', blossomColor: '#ea4924', blossomDensity: 0.92 },
        geometry: {
          baseHeightMeters: 9.2, trunkRatio: 0.34, trunkRadiusBottom: 0.036, canopyAspect: 1.38, branchCount: 5, aerialRoots: false,
          crownLobes: [
            { dx: 0, dy: 0.72, dz: 0, rx: 0.42, ry: 0.24, rz: 0.42, tone: 'primary' },
            { dx: 0.24, dy: 0.66, dz: 0.14, rx: 0.3, ry: 0.2, rz: 0.3, tone: 'secondary' },
            { dx: -0.24, dy: 0.66, dz: -0.14, rx: 0.3, ry: 0.2, rz: 0.3, tone: 'secondary' }
          ]
        }
      },
      {
        slug: 'jarul_pride',
        commonName: 'Tamhan / Pride of India',
        scientificName: 'Lagerstroemia speciosa',
        habitats: ['old_town_flower', 'courtyard', 'avenue'],
        palette: { foliageColor: '#376138', secondaryFoliageColor: '#4c7b48', barkColor: '#614e3e', blossomColor: '#d94d96', blossomDensity: 0.88 },
        geometry: {
          baseHeightMeters: 8.6, trunkRatio: 0.36, trunkRadiusBottom: 0.034, canopyAspect: 1.18, branchCount: 4, aerialRoots: false,
          crownLobes: [
            { dx: 0, dy: 0.7, dz: 0, rx: 0.36, ry: 0.26, rz: 0.36, tone: 'primary' },
            { dx: 0.18, dy: 0.64, dz: -0.16, rx: 0.26, ry: 0.22, rz: 0.26, tone: 'secondary' },
            { dx: -0.18, dy: 0.65, dz: 0.16, rx: 0.26, ry: 0.22, rz: 0.26, tone: 'secondary' }
          ]
        }
      }
    ];
    for (const ef of extraFlowering) {
      if (!this.speciesList.some((s) => s.slug === ef.slug)) this.speciesList.push(ef);
    }

    const bySlug = new Map(this.speciesList.map((s) => [s.slug, s]));
    const floweringSlugs = ['gulmohar_flame', 'jarul_pride', 'bahava_golden_shower', 'bakul'].filter((sl) => bySlug.has(sl));
    const cafe1 = map.nodes.cafe_nearby;
    const cafe2 = map.nodes.cafe_opposite;
    const home = map.nodes.home;
    const wf = map.nodes.waterfall;
    const lon = map.nodes.lonavala;

    const isInsideHomeCompound = (x, z) =>
      x > home.x - 68 && x < home.x + 68 && z > home.z + 10 && z < home.z + 120;

    this.speciesCounts = {};
    for (const sp of this.speciesList) this.speciesCounts[sp.slug] = 0;

    const addPlacement = (slug, x, y, z, scaleMul, yaw) => {
      if (!bySlug.has(slug)) return;
      if (map.isInsideParkingLot && map.isInsideParkingLot(x, z, null, 3.8)) return;
      if (map.isInsideLake && map.isInsideLake(x, z, 10)) return;
      if (x > -2050 && x < -1850 && z < -1930 && z > -2260) return;
      allPlacements.push({ slug, x, y, z, scaleMul, yaw });
      this.speciesCounts[slug] = (this.speciesCounts[slug] || 0) + 1;
    };

    // A. Landmark signature trees
    if (bySlug.has('banyan')) {
      addPlacement('banyan', cafe1.x - 16, map.getHeightAt(cafe1.x - 16, cafe1.z + 18), cafe1.z + 18, 1.25, 0.4);
      addPlacement('banyan', cafe2.x - 20, map.getHeightAt(cafe2.x - 20, cafe2.z + 16), cafe2.z + 16, 1.18, 1.9);
      addPlacement('banyan', home.x + 28, map.getHeightAt(home.x + 28, home.z + 12), home.z + 12, 1.12, 2.7);
    }
    if (bySlug.has('bakul')) {
      addPlacement('bakul', home.x - 24, map.getHeightAt(home.x - 24, home.z + 8), home.z + 8, 1.05, 0.8);
      addPlacement('bakul', cafe1.x + 42, map.getHeightAt(cafe1.x + 42, cafe1.z + 14), cafe1.z + 14, 1.0, 1.2);
    }
    if (bySlug.has('bahava_golden_shower')) {
      addPlacement('bahava_golden_shower', cafe1.x + 8, map.getHeightAt(cafe1.x + 8, cafe1.z + 24), cafe1.z + 24, 1.1, 0.6);
      addPlacement('bahava_golden_shower', cafe2.x + 10, map.getHeightAt(cafe2.x + 10, cafe2.z + 22), cafe2.z + 22, 1.12, 2.2);
    }

    // B. Roadside avenue, Old City shade, ghat & Lonavala village trees
    for (const edge of map.edges) {
      if (edge.style === 'tunnel') continue;
      const isGreen =
        edge.style === 'green_lane' || edge.style === 'ghat_road' ||
        edge.style === 'tekdi_climb' || edge.style === 'village_lane' || edge.style === 'village_highway';
      const isOldCity = edge.style === 'old_city_lane';
      const step = isGreen ? 3 : isOldCity ? 5 : 4;
      let zone = 'avenue';
      if (edge.style === 'ghat_road' || edge.style === 'village_lane') zone = 'riparian';
      else if (edge.style === 'green_lane' || edge.style === 'village_highway' || isOldCity) zone = 'courtyard';
      else if (edge.style === 'tekdi_climb' || edge.style === 'hilltop_climb') zone = 'dry_hill';

      for (let i = 2; i < edge.samples.length - 2; i += step) {
        const s = edge.samples[i];
        for (const side of [-1, 1]) {
          if (rand() > (isGreen ? 0.72 : isOldCity ? 0.56 : 0.42)) continue;
          const lat = side * (edge.width * 0.5 + (isOldCity ? 2.8 + rand() * 2.4 : 5.4 + rand() * 7.2));
          const wp = s.pos.clone().addScaledVector(s.right, lat);
          if (map.getRoadDistanceAt(wp.x, wp.z) < (isOldCity ? 2.2 : 4.2)) continue;
          if (isInsideHomeCompound(wp.x, wp.z)) continue;
          if (map.buildingColliders.some((b) => wp.x > b.minX - 2.6 && wp.x < b.maxX + 2.6 && wp.z > b.minZ - 2.6 && wp.z < b.maxZ + 2.6)) continue;
          const y = map.getHeightAt(wp.x, wp.z);
          const sideZone = edge.style === 'hill_west_city_east' ? (wp.x < s.pos.x ? 'dry_hill' : 'avenue') : zone;
          const sp = isOldCity && floweringSlugs.length && rand() < 0.76
            ? bySlug.get(floweringSlugs[Math.floor(rand() * floweringSlugs.length)])
            : pickSpeciesForHabitat(this.speciesList, sideZone, rand);
          addPlacement(sp.slug, wp.x, y, wp.z, isOldCity ? 0.68 + rand() * 0.24 : 0.82 + rand() * 0.42, rand() * Math.PI * 2);
        }
      }
    }

    // B2. Dedicated Old Town & Transition Ring Flowering Trees (Gulmohar, Tamhan/Jarul, Golden Shower Bahava & Bakul!)
    for (let i = 0; i < 420; i++) {
      const ang = rand() * Math.PI * 2;
      const distR = 325 + rand() * 680;
      const x = Math.cos(ang) * distR;
      const z = -40 + Math.sin(ang) * distR;
      if (map.getRoadDistanceAt(x, z) < 3.0) continue;
      if (map.isInsideParkingLot && map.isInsideParkingLot(x, z, null, 3.5)) continue;
      if (map.buildingColliders.some((b) => x > b.minX - 2.8 && x < b.maxX + 2.8 && z > b.minZ - 2.8 && z < b.maxZ + 2.8)) continue;
      const y = map.getHeightAt(x, z);
      if (y > 16) continue;
      const fSlug = floweringSlugs.length ? floweringSlugs[Math.floor(rand() * floweringSlugs.length)] : this.speciesList[0].slug;
      addPlacement(fSlug, x, y, z, 0.72 + rand() * 0.28, rand() * Math.PI * 2);
    }

    // C. Sahyadri hillside, Parvati Hill, Waterfall ravine & Green Neighborhood groves
    for (let i = 0; i < 620; i++) {
      const x = -2100 + rand() * 4100;
      const z = -1950 + rand() * 3700;
      if (map.getRoadDistanceAt(x, z) < 8.5) continue;
      if (isInsideHomeCompound(x, z)) continue;
      if (map.buildingColliders.some((b) => x > b.minX - 5 && x < b.maxX + 5 && z > b.minZ - 5 && z < b.maxZ + 5)) continue;
      const y = map.getHeightAt(x, z);
      const nearWaterfall = wf && Math.hypot(x - wf.x, z - wf.z) < 420;
      const nearGreenCafe = Math.hypot(x - cafe1.x, z - cafe1.z) < 280 || Math.hypot(x - cafe2.x, z - cafe2.z) < 290;
      if (!nearWaterfall && !nearGreenCafe && y <= 6.5) continue;
      const zone = nearWaterfall ? 'riparian' : nearGreenCafe ? 'courtyard' : 'dry_hill';
      const sp = pickSpeciesForHabitat(this.speciesList, zone, rand);
      addPlacement(sp.slug, x, y, z, 0.78 + rand() * 0.48, rand() * Math.PI * 2);
    }

    // C2. Lonavala Valley groves
    if (lon) {
      for (let i = 0; i < 360; i++) {
        const x = lon.x - 760 + rand() * 1480;
        const z = lon.z - 800 + rand() * 1740;
        if (map.getRoadDistanceAt(x, z) < 16) continue;
        if (map.isInsideLake && map.isInsideLake(x, z, 12)) continue;
        if (map.buildingColliders.some((b) => x > b.minX - 4.5 && x < b.maxX + 4.5 && z > b.minZ - 4.5 && z < b.maxZ + 4.5)) continue;
        const y = map.getHeightAt(x, z);
        const nearLake = map.isInsideLake && map.isInsideLake(x, z, 85);
        const zone = nearLake ? 'riparian' : y > 44 ? 'ghat' : 'courtyard';
        const sp = pickSpeciesForHabitat(this.speciesList, zone, rand);
        addPlacement(sp.slug, x, y, z, 0.85 + rand() * 0.55, rand() * Math.PI * 2);
      }
    }

    // Shared immortal textures, geometries & per-species materials (reused across all dynamically streamed cells!)
    const barkTex = createBarkTexture(); barkTex.userData.shared = true;
    const leafTex = createLeafClusterTexture(); leafTex.userData.shared = true;
    const trunkGeo = new THREE.CylinderGeometry(0.56, 1.18, 1.0, 7); trunkGeo.userData.shared = true;
    const branchGeo = new THREE.CylinderGeometry(0.38, 0.86, 1.0, 5); branchGeo.userData.shared = true;
    const twigGeo = new THREE.CylinderGeometry(0.24, 0.65, 1.0, 4); twigGeo.userData.shared = true;
    const rootGeo = new THREE.CylinderGeometry(0.26, 0.42, 1.0, 5); rootGeo.userData.shared = true;
    const sprigGeo = createFoliageSprigGeometry(); sprigGeo.userData.shared = true;
    const t3CrossGeo = createCrossedTreeProxyGeometry();
    const t4ClumpGeo = new THREE.OctahedronGeometry(1.0, 0); t4ClumpGeo.userData.shared = true;
    const blossomGeo = new THREE.IcosahedronGeometry(0.62, 1); blossomGeo.scale(1.18, 0.76, 1.18); blossomGeo.userData.shared = true;

    this.foliageMaterials = [];
    this.blossomMaterials = [];
    const t4ImpostorMat = new THREE.MeshStandardMaterial({ color: '#395e3a', roughness: 0.94, metalness: 0.0 });
    t4ImpostorMat.userData = { shared: true, baseColor: new THREE.Color('#395e3a') };
    this.foliageMaterials.push(t4ImpostorMat);

    for (const sp of this.speciesList) {
      const pal = sp.palette;
      const barkMat = new THREE.MeshStandardMaterial({ map: barkTex, color: pal.barkColor || '#5c4838', roughness: 0.94, metalness: 0.0 });
      barkMat.userData.shared = true;
      const primaryMat = new THREE.MeshStandardMaterial({ map: leafTex, color: pal.foliageColor || '#39623a', alphaTest: 0.44, side: THREE.DoubleSide, roughness: 0.86, metalness: 0.0 });
      primaryMat.userData = { shared: true, baseColor: new THREE.Color(pal.foliageColor || '#39623a') };
      const secondaryMat = new THREE.MeshStandardMaterial({ map: leafTex, color: pal.secondaryFoliageColor || '#53824f', alphaTest: 0.44, side: THREE.DoubleSide, roughness: 0.84, metalness: 0.0 });
      secondaryMat.userData = { shared: true, baseColor: new THREE.Color(pal.secondaryFoliageColor || '#53824f') };
      this.foliageMaterials.push(primaryMat, secondaryMat);

      let blossomMat = null;
      if (pal.blossomColor && pal.blossomDensity > 0.1) {
        blossomMat = new THREE.MeshStandardMaterial({ color: pal.blossomColor, emissive: new THREE.Color(pal.blossomColor), emissiveIntensity: 0.14, roughness: 0.72 });
        blossomMat.userData = { shared: true, baseColor: new THREE.Color(pal.blossomColor) };
        this.blossomMaterials.push(blossomMat);
      }
      this._speciesMats.set(sp.slug, { sp, barkMat, primaryMat, secondaryMat, blossomMat });
    }

    const dummy = new THREE.Object3D();
    const upAxis = new THREE.Vector3(0, 1, 0);
    const dirVec = new THREE.Vector3();
    const subDir = new THREE.Vector3();
    const quat = new THREE.Quaternion();

    // Build Tier 2 (Full branching + leaf sprigs), Tier 3 (Crossed proxy), or Tier 4 (Clump impostor) for any cell!
    const buildTreeCellTier = (cellTrees, tier) => {
      const group = new THREE.Group();
      if (tier === 4) {
        // TIER 4 (520–1,450 m): Single 8-tri canopy clump per tree in ONE draw call!
        const inst = new THREE.InstancedMesh(t4ClumpGeo, t4ImpostorMat, cellTrees.length);
        for (let i = 0; i < cellTrees.length; i++) {
          const p = cellTrees[i];
          const sp = bySlug.get(p.slug);
          const H = (sp?.geometry?.baseHeightMeters || 10.0) * p.scaleMul;
          const r = H * 0.34;
          dummy.position.set(p.x, p.y + H * 0.62, p.z);
          dummy.rotation.set(0, p.yaw, 0);
          dummy.scale.set(r * 1.15, r * 0.9, r * 1.15);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
        group.add(inst);
        return group;
      }

      // Group cell trees by species
      const bySp = new Map();
      for (const p of cellTrees) {
        if (!bySp.has(p.slug)) bySp.set(p.slug, []);
        bySp.get(p.slug).push(p);
      }

      for (const [slug, list] of bySp.entries()) {
        const mats = this._speciesMats.get(slug);
        if (!mats || !list.length) continue;
        const { sp, barkMat, primaryMat, secondaryMat, blossomMat } = mats;
        const geoSpec = sp.geometry;
        const baseH = geoSpec.baseHeightMeters || 10.0;
        const trunkRatio = geoSpec.trunkRatio || 0.34;
        const rBot = geoSpec.trunkRadiusBottom || 0.036;

        // Trunks present in both Tier 2 and Tier 3
        const trunkInst = new THREE.InstancedMesh(trunkGeo, barkMat, list.length);
        list.forEach((p, idx) => {
          const H = baseH * p.scaleMul;
          const trunkH = H * (trunkRatio + 0.12);
          const radius = H * rBot;
          dummy.position.set(p.x, p.y + trunkH * 0.45, p.z);
          dummy.rotation.set(0, p.yaw, 0);
          dummy.scale.set(radius, trunkH, radius);
          dummy.updateMatrix();
          trunkInst.setMatrixAt(idx, dummy.matrix);
        });
        trunkInst.instanceMatrix.needsUpdate = true;
        group.add(trunkInst);

        if (tier === 3) {
          // TIER 3 (125–520 m): Lightweight 2-card crossed leaf canopy proxy (4 triangles/tree — zero secondary twigs/lobes!)
          const crownInst = new THREE.InstancedMesh(t3CrossGeo, primaryMat, list.length);
          list.forEach((p, idx) => {
            const H = baseH * p.scaleMul;
            const r = H * Math.max(0.32, (geoSpec.canopyAspect || 1.05) * 0.36);
            dummy.position.set(p.x, p.y + H * (trunkRatio + 0.32), p.z);
            dummy.rotation.set(0, p.yaw, 0);
            dummy.scale.set(r, H * 0.34, r);
            dummy.updateMatrix();
            crownInst.setMatrixAt(idx, dummy.matrix);
          });
          crownInst.instanceMatrix.needsUpdate = true;
          group.add(crownInst);
          continue;
        }

        // TIER 2 (<= 125 m): Full realistic branching skeleton (primary boughs + forked twigs + aerial roots + leaf sprigs!)
        const branchCount = Math.max(3, Math.min(5, geoSpec.branchCount || 4));
        const lobes = geoSpec.crownLobes || [];
        const branchInst = new THREE.InstancedMesh(branchGeo, barkMat, list.length * branchCount);
        const twigInst = new THREE.InstancedMesh(twigGeo, barkMat, list.length * branchCount * 2);
        const primarySprigs = [], secondarySprigs = [];
        let bIdx = 0, tIdx = 0;

        for (const p of list) {
          const H = baseH * p.scaleMul;
          const forkY = p.y + H * (trunkRatio + 0.02);
          const bLen = H * 0.28, bRad = H * rBot * 0.48;
          for (let k = 0; k < branchCount; k++) {
            const ang = p.yaw + (k / branchCount) * Math.PI * 2 + (k % 2 ? 0.14 : -0.1);
            const tilt = geoSpec.aerialRoots ? 0.92 : 0.64 + (k % 2) * 0.1;
            dirVec.set(Math.cos(ang) * Math.sin(tilt), Math.cos(tilt), Math.sin(ang) * Math.sin(tilt)).normalize();
            quat.setFromUnitVectors(upAxis, dirVec);
            dummy.position.set(p.x + dirVec.x * bLen * 0.5, forkY + dirVec.y * bLen * 0.5, p.z + dirVec.z * bLen * 0.5);
            dummy.quaternion.copy(quat);
            dummy.scale.set(bRad, bLen, bRad);
            dummy.updateMatrix();
            branchInst.setMatrixAt(bIdx++, dummy.matrix);

            const tipX = p.x + dirVec.x * bLen * 0.92, tipY = forkY + dirVec.y * bLen * 0.92, tipZ = p.z + dirVec.z * bLen * 0.92;
            for (const forkSign of [-1, 1]) {
              const sAng = ang + forkSign * 0.52, sTilt = Math.max(0.28, tilt + forkSign * 0.22), sLen = bLen * 0.66;
              subDir.set(Math.cos(sAng) * Math.sin(sTilt), Math.cos(sTilt), Math.sin(sAng) * Math.sin(sTilt)).normalize();
              quat.setFromUnitVectors(upAxis, subDir);
              dummy.position.set(tipX + subDir.x * sLen * 0.5, tipY + subDir.y * sLen * 0.5, tipZ + subDir.z * sLen * 0.5);
              dummy.quaternion.copy(quat);
              dummy.scale.set(bRad * 0.56, sLen, bRad * 0.56);
              dummy.updateMatrix();
              twigInst.setMatrixAt(tIdx++, dummy.matrix);

              const r = H * (0.17 + (k % 2) * 0.03);
              (forkSign > 0 ? secondarySprigs : primarySprigs).push({
                x: tipX + subDir.x * sLen * 0.95, y: tipY + subDir.y * sLen * 0.95, z: tipZ + subDir.z * sLen * 0.95,
                sx: r * 1.12, sy: r * 0.92, sz: r * 1.12, rx: forkSign * 0.16, ry: sAng, rz: -forkSign * 0.11
              });
            }
          }
          const cosY = Math.cos(p.yaw), sinY = Math.sin(p.yaw);
          for (let j = 0; j < lobes.length; j++) {
            const l = lobes[j];
            (l.tone === 'secondary' ? secondarySprigs : primarySprigs).push({
              x: p.x + (l.dx * cosY - l.dz * sinY) * H, y: p.y + l.dy * H, z: p.z + (l.dx * sinY + l.dz * cosY) * H,
              sx: l.rx * H * 0.96, sy: l.ry * H * 0.92, sz: l.rz * H * 0.96,
              rx: ((j % 3) - 1) * 0.14, ry: p.yaw + j * 1.15, rz: (((j + 1) % 3) - 1) * 0.12
            });
          }
        }
        branchInst.instanceMatrix.needsUpdate = true;
        twigInst.instanceMatrix.needsUpdate = true;
        group.add(branchInst, twigInst);

        if (geoSpec.aerialRoots) {
          const rootInst = new THREE.InstancedMesh(rootGeo, barkMat, list.length * 5);
          let rIdx = 0;
          for (const p of list) {
            const H = baseH * p.scaleMul, dropH = H * (trunkRatio + 0.16), ringR = H * (geoSpec.canopyAspect * 0.22);
            for (let k = 0; k < 5; k++) {
              const ang = p.yaw + (k / 5) * Math.PI * 2 + 0.4;
              dummy.position.set(p.x + Math.cos(ang) * ringR, p.y + dropH * 0.5, p.z + Math.sin(ang) * ringR);
              dummy.rotation.set(0, ang, (k % 2 ? 1 : -1) * 0.05);
              dummy.scale.set(H * 0.015, dropH, H * 0.015);
              dummy.updateMatrix();
              rootInst.setMatrixAt(rIdx++, dummy.matrix);
            }
          }
          rootInst.instanceMatrix.needsUpdate = true;
          group.add(rootInst);
        }

        const mountSprigs = (arr, mat) => {
          if (!arr.length) return;
          const inst = new THREE.InstancedMesh(sprigGeo, mat, arr.length);
          for (let i = 0; i < arr.length; i++) {
            const s = arr[i];
            dummy.position.set(s.x, s.y, s.z);
            dummy.rotation.set(s.rx, s.ry, s.rz);
            dummy.scale.set(s.sx, s.sy, s.sz);
            dummy.updateMatrix();
            inst.setMatrixAt(i, dummy.matrix);
          }
          inst.instanceMatrix.needsUpdate = true;
          group.add(inst);
        };
        mountSprigs(primarySprigs, primaryMat);
        mountSprigs(secondarySprigs, secondaryMat);

        if (blossomMat) {
          const blInst = new THREE.InstancedMesh(blossomGeo, blossomMat, list.length * 7);
          let fIdx = 0;
          for (const p of list) {
            const H = baseH * p.scaleMul, spreadR = H * Math.min(0.42, (geoSpec.canopyAspect || 1.1) * 0.24);
            for (let k = 0; k < 7; k++) {
              const ang = p.yaw + (k / 7) * Math.PI * 2 + 0.35;
              const radial = k === 0 ? 0.15 : 0.65 + (k % 2) * 0.35;
              const hFrac = k === 0 ? 0.86 : (trunkRatio + 0.30 + (k % 3) * 0.10);
              dummy.position.set(p.x + Math.cos(ang) * spreadR * radial, p.y + H * hFrac, p.z + Math.sin(ang) * spreadR * radial);
              dummy.rotation.set(0.15 * Math.cos(ang), ang, 0.15 * Math.sin(ang));
              const s = H * (k === 0 ? 0.14 : 0.115);
              dummy.scale.set(s, s, s);
              dummy.updateMatrix();
              blInst.setMatrixAt(fIdx++, dummy.matrix);
            }
          }
          blInst.instanceMatrix.needsUpdate = true;
          group.add(blInst);
        }
      }
      return group;
    };

    // Partition trees into 250m x 250m spatial cells registered as Multi-Resolution Loadables!
    const CELL_SIZE = 250;
    const cellMap = new Map();
    for (const p of allPlacements) {
      const cx = Math.floor(p.x / CELL_SIZE), cz = Math.floor(p.z / CELL_SIZE);
      const key = `${cx}_${cz}`;
      if (!cellMap.has(key)) cellMap.set(key, { key, cx, cz, list: [] });
      cellMap.get(key).list.push(p);
    }

    for (const cell of cellMap.values()) {
      if (multiRes) {
        multiRes.register({
          id: `tree_cell_${cell.key}`,
          kind: 'tree_cell',
          x: (cell.cx + 0.5) * CELL_SIZE,
          y: 0,
          z: (cell.cz + 0.5) * CELL_SIZE,
          radius: CELL_SIZE * 0.72,
          hasInteraction: false,
          t2Radius: 125,
          t3Radius: 480,
          t4Radius: 1450,
          parentGroup: root,
          onLoadData: (tier) => buildTreeCellTier(cell.list, tier)
        });
      } else {
        root.add(buildTreeCellTier(cell.list, 2));
      }
    }
  }

  // Harmonize foliage & blossom vibrancy cleanly across all 6 Pune lighting timings
  applyTiming(timingId) {
    const tint = new THREE.Color(TIMINGS[timingId]?.lights?.hillTint || '#ffffff');
    const isDark = timingId === 'late_night' || timingId === 'early_morning';
    const isDusk = timingId === 'dusk';

    for (const mat of this.foliageMaterials) {
      const base = mat.userData.baseColor;
      if (!base) continue;
      if (isDark) mat.color.copy(base).lerp(tint, 0.42);
      else if (isDusk) mat.color.copy(base).lerp(tint, 0.28);
      else mat.color.copy(base);
    }

    for (const mat of this.blossomMaterials) {
      mat.emissiveIntensity = isDark ? 0.04 : isDusk ? 0.09 : 0.16;
    }
  }
}
