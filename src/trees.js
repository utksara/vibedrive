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

// 3. Render all real-photo simplified tree species into world.js with GPU InstancedMesh batching!
export class NativePuneTreeSystem {
  constructor() {
    this.speciesList = getSavedTreeCatalog();
    this.foliageMaterials = [];
    this.blossomMaterials = [];
    this.speciesCounts = {};
  }

  buildIntoWorld(map, root, rand) {
    const placementsBySlug = new Map(this.speciesList.map((s) => [s.slug, []]));
    const bySlug = new Map(this.speciesList.map((s) => [s.slug, s]));
    const addPlacement = (slug, x, y, z, scaleMul, yaw) => {
      if (map.isInsideParkingLot && map.isInsideParkingLot(x, z, null, 3.8)) return;
      if (map.isInsideLake && map.isInsideLake(x, z, 10)) return;
      // Keep Sahyadri tunnel bore & portal mouths cleanly clear of trees
      if (x > -1205 && x < -1015 && z < -1095 && z > -1415) return;
      const arr = placementsBySlug.get(slug);
      if (arr) arr.push({ x, y, z, scaleMul, yaw });
    };

    // A. Landmark signature trees matching Pune's real botanical icons!
    // Iconic broad Banyan beside Banyan Courtyard Cafe & Home courtyard
    const cafe1 = map.nodes.cafe_nearby;
    const cafe2 = map.nodes.cafe_opposite;
    const home = map.nodes.home;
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

    // B. Roadside avenue, ghat & Lonavala village trees along every road edge
    for (const edge of map.edges) {
      if (edge.style === 'tunnel') continue;
      const isGreen =
        edge.style === 'green_lane' ||
        edge.style === 'ghat_road' ||
        edge.style === 'tekdi_climb' ||
        edge.style === 'village_lane' ||
        edge.style === 'village_highway';
      const step = isGreen ? 2 : 3;

      let zone = 'avenue';
      if (edge.style === 'ghat_road' || edge.style === 'village_lane') zone = 'riparian';
      else if (edge.style === 'green_lane' || edge.style === 'village_highway') zone = 'courtyard';
      else if (edge.style === 'tekdi_climb' || edge.style === 'hilltop_climb') zone = 'dry_hill';

      for (let i = 2; i < edge.samples.length - 2; i += step) {
        const s = edge.samples[i];
        for (const side of [-1, 1]) {
          if (rand() > (isGreen ? 0.78 : 0.44)) continue;
          const lat = side * (edge.width * 0.5 + 5.2 + rand() * 7.0);
          const wp = s.pos.clone().addScaledVector(s.right, lat);
          if (map.getRoadDistanceAt(wp.x, wp.z) < 13.0) continue;

          // Keep clear of buildings
          if (wp.x > -66 && wp.x < 66 && wp.z > 670 && wp.z < 774) continue;
          if (
            map.buildingColliders.some(
              (b) => wp.x > b.minX - 4 && wp.x < b.maxX + 4 && wp.z > b.minZ - 4 && wp.z < b.maxZ + 4
            )
          ) {
            continue;
          }

          const y = map.getHeightAt(wp.x, wp.z);
          // On West Hill vs East City boulevard: dry-hill species on West slope, flowering/avenue species on East!
          const sideZone =
            edge.style === 'hill_west_city_east' ? (wp.x < s.pos.x ? 'dry_hill' : 'avenue') : zone;
          const sp = pickSpeciesForHabitat(this.speciesList, sideZone, rand);
          const scaleMul = 0.8 + rand() * 0.42;
          addPlacement(sp.slug, wp.x, y, wp.z, scaleMul, rand() * Math.PI * 2);
        }
      }
    }

    // C. Scattered Sahyadri hillside, Vetal Tekdi, Waterfall ravine, and Green Neighborhood groves
    for (let i = 0; i < 460; i++) {
      const x = (rand() - 0.5) * 2320;
      const z = (rand() - 0.5) * 2320;
      if (map.getRoadDistanceAt(x, z) < 18) continue;
      if (x > -66 && x < 66 && z > 670 && z < 774) continue;
      if (
        map.buildingColliders.some(
          (b) => x > b.minX - 5 && x < b.maxX + 5 && z > b.minZ - 5 && z < b.maxZ + 5
        )
      ) {
        continue;
      }

      const y = map.getHeightAt(x, z);
      const nearWaterfall = Math.hypot(x - -940, z - -940) < 380;
      const nearGreenCafe = Math.hypot(x - 470, z - 360) < 230 || Math.hypot(x - 540, z - -740) < 250;
      const onHill = y > 6.5;

      if (!nearWaterfall && !nearGreenCafe && !onHill) continue;

      let zone = 'dry_hill';
      if (nearWaterfall) zone = 'riparian';
      else if (nearGreenCafe) zone = 'courtyard';

      const sp = pickSpeciesForHabitat(this.speciesList, zone, rand);
      const scaleMul = 0.78 + rand() * 0.48;
      addPlacement(sp.slug, x, y, z, scaleMul, rand() * Math.PI * 2);
    }

    // C2. Lush Lonavala Hill-Station Valley, Lakeside & Surrounding Sahyadri Mountain Groves!
    for (let i = 0; i < 360; i++) {
      const x = -2120 + rand() * 1480;
      const z = -3120 + rand() * 1740;
      if (map.getRoadDistanceAt(x, z) < 16) continue;
      if (map.isInsideLake && map.isInsideLake(x, z, 12)) continue;
      if (
        map.buildingColliders.some(
          (b) => x > b.minX - 4.5 && x < b.maxX + 4.5 && z > b.minZ - 4.5 && z < b.maxZ + 4.5
        )
      ) {
        continue;
      }
      const y = map.getHeightAt(x, z);
      const nearLake = map.isInsideLake && map.isInsideLake(x, z, 85);
      const zone = nearLake ? 'riparian' : y > 44 ? 'ghat' : 'courtyard';
      const sp = pickSpeciesForHabitat(this.speciesList, zone, rand);
      addPlacement(sp.slug, x, y, z, 0.85 + rand() * 0.55, rand() * Math.PI * 2);
    }

    // D. Build batched InstancedMesh geometry per species from each saved simplified 3D spec!
    const trunkGeo = new THREE.CylinderGeometry(0.62, 1.08, 1.0, 7);
    const branchGeo = new THREE.CylinderGeometry(0.45, 0.82, 1.0, 5);
    const rootGeo = new THREE.CylinderGeometry(0.28, 0.42, 1.0, 5);
    const lobeGeo = new THREE.IcosahedronGeometry(1.0, 1);
    const blossomGeo = new THREE.ConeGeometry(0.62, 1.45, 6);
    blossomGeo.rotateX(Math.PI); // Drooping golden raceme sprays for Bahava (Cassia fistula)!

    const dummy = new THREE.Object3D();
    const upAxis = new THREE.Vector3(0, 1, 0);
    const dirVec = new THREE.Vector3();
    const quat = new THREE.Quaternion();

    this.foliageMaterials = [];
    this.blossomMaterials = [];
    this.speciesCounts = {};

    for (const sp of this.speciesList) {
      const list = placementsBySlug.get(sp.slug) || [];
      this.speciesCounts[sp.slug] = list.length;
      if (!list.length) continue;

      const geoSpec = sp.geometry;
      const pal = sp.palette;
      const baseH = geoSpec.baseHeightMeters || 10.0;
      const trunkRatio = geoSpec.trunkRatio || 0.34;
      const rBot = geoSpec.trunkRadiusBottom || 0.036;
      const branchCount = Math.max(2, Math.min(5, geoSpec.branchCount || 3));
      const lobes = geoSpec.crownLobes || [];

      const barkMat = new THREE.MeshStandardMaterial({
        color: pal.barkColor || '#5c4838',
        roughness: 0.94
      });
      const primaryFoliageMat = new THREE.MeshStandardMaterial({
        color: pal.foliageColor || '#39623a',
        roughness: 0.88
      });
      const secondaryFoliageMat = new THREE.MeshStandardMaterial({
        color: pal.secondaryFoliageColor || '#53824f',
        roughness: 0.86
      });
      primaryFoliageMat.userData.baseColor = new THREE.Color(pal.foliageColor || '#39623a');
      secondaryFoliageMat.userData.baseColor = new THREE.Color(pal.secondaryFoliageColor || '#53824f');
      this.foliageMaterials.push(primaryFoliageMat, secondaryFoliageMat);

      // 1. Main trunks
      const trunkInst = new THREE.InstancedMesh(trunkGeo, barkMat, list.length);
      list.forEach((p, idx) => {
        const H = baseH * p.scaleMul;
        const trunkH = H * (trunkRatio + 0.14);
        const radius = H * rBot;
        dummy.position.set(p.x, p.y + trunkH * 0.45, p.z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(radius, trunkH, radius);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, dummy.matrix);
      });
      trunkInst.instanceMatrix.needsUpdate = true;
      root.add(trunkInst);

      // 2. Angled structural Y-branches rising from trunk top into crown lobes
      const branchInst = new THREE.InstancedMesh(branchGeo, barkMat, list.length * branchCount);
      let bIdx = 0;
      for (const p of list) {
        const H = baseH * p.scaleMul;
        const forkY = p.y + H * (trunkRatio + 0.02);
        const bLen = H * 0.24;
        const bRad = H * rBot * 0.46;
        for (let k = 0; k < branchCount; k++) {
          const ang = p.yaw + (k / branchCount) * Math.PI * 2;
          const tilt = geoSpec.aerialRoots ? 0.88 : 0.62;
          dirVec.set(Math.cos(ang) * Math.sin(tilt), Math.cos(tilt), Math.sin(ang) * Math.sin(tilt)).normalize();
          quat.setFromUnitVectors(upAxis, dirVec);
          dummy.position.set(
            p.x + dirVec.x * bLen * 0.5,
            forkY + dirVec.y * bLen * 0.5,
            p.z + dirVec.z * bLen * 0.5
          );
          dummy.quaternion.copy(quat);
          dummy.scale.set(bRad, bLen, bRad);
          dummy.updateMatrix();
          branchInst.setMatrixAt(bIdx++, dummy.matrix);
        }
      }
      branchInst.instanceMatrix.needsUpdate = true;
      root.add(branchInst);

      // 3. Banyan hanging aerial prop roots reaching from outer canopy down to the ground!
      if (geoSpec.aerialRoots) {
        const rootsPerTree = 5;
        const rootInst = new THREE.InstancedMesh(rootGeo, barkMat, list.length * rootsPerTree);
        let rIdx = 0;
        for (const p of list) {
          const H = baseH * p.scaleMul;
          const dropH = H * (trunkRatio + 0.16);
          const ringR = H * (geoSpec.canopyAspect * 0.22);
          for (let k = 0; k < rootsPerTree; k++) {
            const ang = p.yaw + (k / rootsPerTree) * Math.PI * 2 + 0.4;
            dummy.position.set(p.x + Math.cos(ang) * ringR, p.y + dropH * 0.5, p.z + Math.sin(ang) * ringR);
            dummy.rotation.set(0, ang, (k % 2 ? 1 : -1) * 0.05);
            dummy.scale.set(H * 0.015, dropH, H * 0.015);
            dummy.updateMatrix();
            rootInst.setMatrixAt(rIdx++, dummy.matrix);
          }
        }
        rootInst.instanceMatrix.needsUpdate = true;
        root.add(rootInst);
      }

      // 4. Simplified 3D photo-derived crown lobes (split cleanly into primary & secondary tones!)
      const primaryLobes = lobes.filter((l) => l.tone !== 'secondary');
      const secondaryLobes = lobes.filter((l) => l.tone === 'secondary');

      const buildLobeBatch = (lobeDefs, mat) => {
        if (!lobeDefs.length) return;
        const inst = new THREE.InstancedMesh(lobeGeo, mat, list.length * lobeDefs.length);
        let lIdx = 0;
        for (const p of list) {
          const H = baseH * p.scaleMul;
          const cosY = Math.cos(p.yaw);
          const sinY = Math.sin(p.yaw);
          for (let j = 0; j < lobeDefs.length; j++) {
            const l = lobeDefs[j];
            const rxOff = (l.dx * cosY - l.dz * sinY) * H;
            const rzOff = (l.dx * sinY + l.dz * cosY) * H;
            dummy.position.set(p.x + rxOff, p.y + l.dy * H, p.z + rzOff);
            dummy.rotation.set(0, p.yaw + j * 1.1, 0);
            dummy.scale.set(l.rx * H, l.ry * H, l.rz * H);
            dummy.updateMatrix();
            inst.setMatrixAt(lIdx++, dummy.matrix);
          }
        }
        inst.instanceMatrix.needsUpdate = true;
        root.add(inst);
      };

      buildLobeBatch(primaryLobes, primaryFoliageMat);
      buildLobeBatch(secondaryLobes, secondaryFoliageMat);

      // 5. Golden-yellow cascading flower clusters (e.g., Bahava / Cassia fistula!)
      if (pal.blossomColor && pal.blossomDensity > 0.1) {
        const clustersPerTree = 5;
        const blossomMat = new THREE.MeshStandardMaterial({
          color: pal.blossomColor,
          emissive: new THREE.Color(pal.blossomColor),
          emissiveIntensity: 0.14,
          roughness: 0.72
        });
        blossomMat.userData.baseColor = new THREE.Color(pal.blossomColor);
        this.blossomMaterials.push(blossomMat);

        const blInst = new THREE.InstancedMesh(blossomGeo, blossomMat, list.length * clustersPerTree);
        let fIdx = 0;
        for (const p of list) {
          const H = baseH * p.scaleMul;
          const spreadR = H * Math.min(0.46, (geoSpec.canopyAspect || 1.1) * 0.28);
          for (let k = 0; k < clustersPerTree; k++) {
            const ang = p.yaw + (k / clustersPerTree) * Math.PI * 2 + 0.2;
            const yPos = p.y + H * (trunkRatio + 0.16 + (k % 2) * 0.14);
            dummy.position.set(p.x + Math.cos(ang) * spreadR, yPos, p.z + Math.sin(ang) * spreadR);
            dummy.rotation.set(0.08 * Math.cos(ang), ang, 0.08 * Math.sin(ang));
            const s = H * 0.15;
            dummy.scale.set(s * 1.05, s * 1.45, s * 1.05);
            dummy.updateMatrix();
            blInst.setMatrixAt(fIdx++, dummy.matrix);
          }
        }
        blInst.instanceMatrix.needsUpdate = true;
        root.add(blInst);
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
