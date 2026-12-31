// Unified Static Open-World Pune City Road Network, Neighbourhood Polygons, Terrain Heightfield,
// Optimized Bus Graph Reference, and Live GPS Router — backed directly by StaticLoader.

import * as THREE from 'three';
import itemsListRaw from './items_list.yaml?raw';
import { staticLoader } from './loaders/staticLoader.js';

const STATIC_MAP_DATA = staticLoader.loadCityMapData();

export const WORLD_HALF_SIZE = STATIC_MAP_DATA.worldHalfSize;
export const WORLD_BOUNDS = STATIC_MAP_DATA.worldBounds;
export const ROAD_WIDTH = 18.0;
export const LANE_OFFSET = 4.6; // Left-hand Indian lane offset from road centerline

export const LONAVALA_LAKES = STATIC_MAP_DATA.lonavalaLakes;
export const MAP_NODES = STATIC_MAP_DATA.nodes;
export const MAP_EDGES = STATIC_MAP_DATA.edges;
export const PARKING_LOT_SPECS = STATIC_MAP_DATA.parkingLots;

export function pointInPolygon2D(x, z, poly) {
  if (!poly || poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, zi = poly[i].z;
    const xj = poly[j].x, zj = poly[j].z;
    const intersect = (zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

// Parse `places:`, `roundabouts:` and `roads:` metadata from src/items_list.yaml
export function parseRoadAndRoundaboutCatalog(yamlText = itemsListRaw) {
  const placesById = {};
  const roundaboutsById = {};
  const roadsById = {};
  let section = null;
  let current = null;

  const commit = () => {
    if (!current || !current.id) return;
    if (section === 'places') placesById[current.id] = current;
    else if (section === 'roundabouts') roundaboutsById[current.id] = current;
    else if (section === 'roads') roadsById[current.id] = current;
    current = null;
  };

  for (const rawLine of yamlText.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const indent = rawLine.search(/\S/);
    if (indent === 0) {
      commit();
      if (trimmed.toLowerCase().startsWith('places:')) section = 'places';
      else if (trimmed.toLowerCase().startsWith('roundabouts:')) section = 'roundabouts';
      else if (trimmed.toLowerCase().startsWith('roads:')) section = 'roads';
      else section = null;
      continue;
    }

    if (section !== 'places' && section !== 'roundabouts' && section !== 'roads') continue;

    if (trimmed.startsWith('- ')) {
      commit();
      current = {};
      const rest = trimmed.slice(2).trim();
      const m = rest.match(/^([a-zA-Z0-9_]+)\s*:\s*(.*)$/);
      if (m) current[m[1]] = m[2].trim();
      continue;
    }

    if (!current) continue;
    const m = trimmed.match(/^([a-zA-Z0-9_]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1];
    const val = m[2].trim();
    if (val.startsWith('[') && val.endsWith(']')) {
      const inner = val.slice(1, -1).trim();
      current[key] = inner ? inner.split(',').map((s) => s.trim()).filter(Boolean) : [];
    } else {
      current[key] = val;
    }
  }
  commit();

  return { placesById, roundaboutsById, roadsById };
}

function hash2(x, z) {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm2D(x, z) {
  let v = 0;
  let amp = 0.55;
  let freq = 0.0028;
  for (let i = 0; i < 4; i++) {
    v += amp * valueNoise2D(x * freq, z * freq);
    freq *= 2.05;
    amp *= 0.48;
  }
  return v;
}

export class StaticPuneMap {
  constructor(heightfieldBuf = null) {
    this.loaderType = 'static';
    this.nodes = MAP_NODES;
    this.edges = [];
    this.edgeById = {};
    this.adjacency = {};
    this.roundabouts = [];
    this.roundaboutById = {};
    this.turnJunctions = [];
    this.parkingLots = [];
    this.parkingLotById = {};
    this.lakes = LONAVALA_LAKES;
    this.neighborhoods = staticLoader.loadNeighborhoods();
    this.oldCityNeighborhood = this.neighborhoods.find((n) => n.id === 'old_city') || null;
    this.busGraph = staticLoader.loadBusRoutesGraph();
    this.buildingColliders = [];
    this.climbableSurfaces = [];
    this.catalog = parseRoadAndRoundaboutCatalog(itemsListRaw);

    for (const id of Object.keys(this.nodes)) {
      const pMeta = this.catalog.placesById?.[id];
      if (pMeta) {
        this.nodes[id].marathiName = pMeta.marathi_name || this.nodes[id].marathiName || '';
        this.nodes[id].fullName = pMeta.name || this.nodes[id].shortLabel;
      }
      this.adjacency[id] = [];
    }

    // Build smooth sampled polylines for every static road edge
    for (const def of MAP_EDGES) {
      const a = this.nodes[def.from];
      const b = this.nodes[def.to];
      const p0 = new THREE.Vector3(a.x, a.y, a.z);
      const p1 = new THREE.Vector3(b.x, b.y, b.z);
      const dx = p1.x - p0.x;
      const dz = p1.z - p0.z;
      const horizLen = Math.hypot(dx, dz);

      const perpX = -dz / Math.max(1, horizLen);
      const perpZ = dx / Math.max(1, horizLen);
      let bend = 0;
      if (def.style === 'tekdi_climb') bend = 48;
      else if (def.style === 'hilltop_climb') bend = 54;
      else if (def.style === 'ghat_road') bend = def.id === 'e_nw_ghat' ? 42 : -36;
      else if (def.style === 'green_lane') bend = 22;
      else if (def.style === 'hill_west_city_east') bend = -18;
      else if (def.style === 'village_lane') bend = 16;
      else if (def.style === 'village_highway') bend = 12;
      else if (def.style === 'old_city_lane') bend = 14;

      const mid = new THREE.Vector3(
        (p0.x + p1.x) * 0.5 + perpX * bend,
        (p0.y + p1.y) * 0.5,
        (p0.z + p1.z) * 0.5 + perpZ * bend
      );

      const curve = new THREE.CatmullRomCurve3([p0, mid, p1], false, 'centripetal', 0.5);
      const length = curve.getLength();
      const stepCount = Math.max(12, Math.ceil(length / 10));
      const samples = [];
      const worldUp = new THREE.Vector3(0, 1, 0);

      for (let i = 0; i <= stepCount; i++) {
        const u = i / stepCount;
        const pos = curve.getPointAt(u);
        const smoothY = a.y + (b.y - a.y) * (u * u * (3 - 2 * u));
        pos.y = smoothY;
        const tan = curve.getTangentAt(u).normalize();
        const flatTan = new THREE.Vector3(tan.x, 0, tan.z).normalize();
        const right = new THREE.Vector3().crossVectors(flatTan, worldUp).normalize();
        samples.push({ u, s: u * length, pos, tan, flatTan, right });
      }

      for (let i = 0; i < samples.length; i++) {
        const prev = samples[Math.max(0, i - 1)].pos;
        const next = samples[Math.min(samples.length - 1, i + 1)].pos;
        samples[i].tan = new THREE.Vector3().subVectors(next, prev).normalize();
      }

      const roadMeta = this.catalog.roadsById[def.id] || {};
      const oldCityFallbackNames = {
        oc_ring_s_sw: 'Tilak Peth Marg',
        oc_ring_sw_w: 'Bajirao Road (South)',
        oc_ring_w_nw: 'Bajirao Road (North)',
        oc_ring_nw_n: 'Shaniwar–Kasba Peth Road',
        oc_ring_n_ne: 'Kasba–Somwar Peth Marg',
        oc_ring_ne_e: 'Shivaji Road (North)',
        oc_ring_e_se: 'Laxmi–Shukrawar Peth Marg',
        oc_ring_se_s: 'Mandai Heritage Lane',
        oc_link_sw: 'Sadashiv Peth Bus Gate',
        oc_link_w: 'Narayan Peth Bus Gate',
        oc_link_nw: 'Shaniwar Wada Bus Gate',
        oc_link_n: 'Kasba Peth Bus Gate',
        oc_link_ne: 'Somwar Peth Bus Gate',
        oc_link_e: 'Laxmi Road Bus Gate',
        oc_link_se: 'Shukrawar Peth Bus Gate'
      };
      const edge = {
        ...def,
        name: roadMeta.name || oldCityFallbackNames[def.id] || def.id,
        roundaboutIds: roadMeta.roundabouts || [],
        curve,
        length,
        samples
      };
      this.edges.push(edge);
      this.edgeById[def.id] = edge;
      this.adjacency[def.from].push({ to: def.to, edge, forward: true, weight: length });
      this.adjacency[def.to].push({ to: def.from, edge, forward: false, weight: length });
    }

    // Register Maharashtra Heritage Roundabouts (Chaurahas) at multi-way outer city junctions
    for (const id of Object.keys(this.nodes)) {
      const nd = this.nodes[id];
      if (!nd.landmark && !nd.isHighwayNode && this.catalog.roundaboutsById[id] && (this.adjacency[id]?.length || 0) >= 3) {
        const meta = this.catalog.roundaboutsById[id] || {};
        const rawImg = meta.image || '';
        const runtimeImgPath = rawImg ? `./${rawImg.replace(/^\/?public\//, '')}` : null;
        const rb = {
          id,
          x: nd.x,
          y: nd.y,
          z: nd.z,
          islandRadius: 6.2,
          outerRadius: 23.0,
          chowkName: meta.chowk_name || `${id} Chowk`,
          marathiName: meta.marathi_name || '',
          historicalFigure: meta.historical_figure || meta.chowk_name || id,
          era: meta.era || '',
          description: meta.description || '',
          imageYamlPath: rawImg,
          imagePath: runtimeImgPath
        };
        this.roundabouts.push(rb);
        this.roundaboutById[id] = rb;
      }
    }

    // Non-roundabout road turning junctions
    for (const id of Object.keys(this.nodes)) {
      const nd = this.nodes[id];
      const links = this.adjacency[id] || [];
      if (nd.landmark || nd.isHighwayNode || nd.isOldCity || this.roundaboutById[id] || links.length !== 2) continue;

      const getOutgoingTangentFromNode = (link) => {
        const arr = link.edge.samples;
        if (link.forward) return arr[Math.min(2, arr.length - 1)].flatTan.clone().normalize();
        return arr[Math.max(0, arr.length - 3)].flatTan.clone().negate().normalize();
      };

      const outA = getOutgoingTangentFromNode(links[0]);
      const outB = getOutgoingTangentFromNode(links[1]);
      if (outA.x * outB.x + outA.z * outB.z < -0.992) continue;

      const getApproachSample = (link, distBefore = 34) => {
        const arr = link.edge.samples;
        const targetS = link.forward
          ? Math.min(link.edge.length * 0.4, distBefore)
          : Math.max(link.edge.length * 0.6, link.edge.length - distBefore);
        let best = arr[0];
        let bestErr = Infinity;
        for (const s of arr) {
          const err = Math.abs(s.s - targetS);
          if (err < bestErr) {
            bestErr = err;
            best = s;
          }
        }
        const travelDir = link.forward ? best.flatTan.clone().negate().normalize() : best.flatTan.clone().normalize();
        const leftShoulder = new THREE.Vector3(travelDir.z, 0, -travelDir.x).normalize();
        return { pos: best.pos.clone(), travelDir, leftShoulder, roadHalfW: link.edge.width * 0.5 };
      };

      const buildApproach = (inLink, outDir) => {
        const ap = getApproachSample(inLink, 34);
        const rightDot = -ap.travelDir.z * outDir.x + ap.travelDir.x * outDir.z;
        return { ...ap, turnDir: rightDot >= 0 ? 'right' : 'left' };
      };

      const bisector = new THREE.Vector3(-(outA.x + outB.x), 0, -(outA.z + outB.z));
      if (bisector.lengthSq() < 1e-4) bisector.set(1, 0, 0);
      bisector.normalize();

      this.turnJunctions.push({
        id,
        x: nd.x,
        y: nd.y,
        z: nd.z,
        outerDir: bisector,
        approaches: [buildApproach(links[0], outB), buildApproach(links[1], outA)]
      });
    }

    // Dedicated Destination & Home Parking Lots
    for (const spec of PARKING_LOT_SPECS) {
      const cos = Math.cos(spec.yaw);
      const sin = Math.sin(spec.yaw);
      const toWorld = (lx, lz) => ({
        x: spec.x + lx * cos + lz * sin,
        z: spec.z - lx * sin + lz * cos
      });

      const baySpacing = 3.7;
      const startX = -((spec.bayCount - 1) * baySpacing) * 0.5;
      const bays = [];
      for (let i = 0; i < spec.bayCount; i++) {
        const lx = startX + i * baySpacing;
        const lz = 2.35;
        const w = toWorld(lx, lz);
        const occupied = (spec.occupiedBays || []).includes(i);
        bays.push({
          index: i,
          localX: lx,
          localZ: lz,
          x: w.x,
          y: spec.y,
          z: w.z,
          yaw: spec.yaw,
          outwardYaw: spec.yaw + Math.PI,
          occupied
        });
      }

      const entryPt = toWorld(0, -spec.depth * 0.5 - 2.0);
      const placeMeta = this.catalog.placesById?.[spec.id] || {};
      const lot = {
        ...spec,
        marathiName: placeMeta.marathi_name || '',
        cos,
        sin,
        halfW: spec.width * 0.5,
        halfD: spec.depth * 0.5,
        entryX: entryPt.x,
        entryZ: entryPt.z,
        bays
      };
      this.parkingLots.push(lot);
      this.parkingLotById[spec.id] = lot;
    }

    // Hydrate 340x380 heightfield + road-distance grid from precompiled static binary (< 5 ms!)
    // Falls back to runtime CPU bake only if binary asset is unavailable.
    this.bounds = WORLD_BOUNDS;
    this.gridResX = 340;
    this.gridResZ = 380;
    this.gridSpanX = WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX;
    this.gridSpanZ = WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ;
    this.heightGrid = new Float32Array((this.gridResX + 1) * (this.gridResZ + 1));
    this.roadDistGrid = new Float32Array((this.gridResX + 1) * (this.gridResZ + 1));
    this.hydratedFromBinary = false;
    if (heightfieldBuf && this._hydrateHeightfieldBinary(heightfieldBuf)) {
      this.hydratedFromBinary = true;
    } else {
      this._bakeHeightfield();
    }
  }

  _hydrateHeightfieldBinary(buf) {
    try {
      const hdr = new Float32Array(buf, 0, 9);
      const nx = Math.round(hdr[0]);
      const nz = Math.round(hdr[1]);
      const hMin = hdr[6];
      const hScale = hdr[7];
      const dMax = hdr[8];
      const count = (nx + 1) * (nz + 1);
      if (nx !== this.gridResX || nz !== this.gridResZ || buf.byteLength < 36 + count * 4) {
        return false;
      }
      const hQuant = new Uint16Array(buf, 36, count);
      const dQuant = new Uint16Array(buf, 36 + count * 2, count);
      const inv65535 = 1 / 65535;
      for (let i = 0; i < count; i++) {
        this.heightGrid[i] = hMin + hQuant[i] * inv65535 * hScale;
        this.roadDistGrid[i] = dQuant[i] * inv65535 * dMax;
      }
      return true;
    } catch {
      return false;
    }
  }

  getNeighborhoodAt(x, z) {
    // Check Old City first (exact non-circular 500m-locus polygon around Parvati Hill)
    if (this.oldCityNeighborhood && pointInPolygon2D(x, z, this.oldCityNeighborhood.boundary)) {
      return this.oldCityNeighborhood;
    }
    for (let i = 0; i < this.neighborhoods.length; i++) {
      const nh = this.neighborhoods[i];
      if (nh.id === 'old_city') continue;
      if (pointInPolygon2D(x, z, nh.boundary)) return nh;
    }
    // Nearest neighborhood center fallback
    let best = this.neighborhoods[0] || null;
    let bestD = Infinity;
    for (let i = 0; i < this.neighborhoods.length; i++) {
      const nh = this.neighborhoods[i];
      const d = Math.hypot(x - nh.center.x, z - nh.center.z);
      if (d < bestD) {
        bestD = d;
        best = nh;
      }
    }
    return best;
  }

  isInsideOldCity(x, z) {
    return Boolean(this.oldCityNeighborhood && pointInPolygon2D(x, z, this.oldCityNeighborhood.boundary));
  }

  // Returns restricted Old City edge if private cars are NOT permitted at (x, z).
  // Parvati Hill climb & center hill access remain open to private cars!
  isOldCityCarRestrictedAt(x, z) {
    // Always allow Parvati Hill summit, parking lot & Parvati Hill car access edges!
    if (Math.hypot(x - 0, z - -40) < 285) return null;
    // Check closest road edge within 22m
    let bestEdge = null;
    let bestDistSq = 22 * 22;
    for (let e = 0; e < this.edges.length; e++) {
      const edge = this.edges[e];
      const samples = edge.samples;
      for (let i = 0; i < samples.length - 1; i++) {
        const a = samples[i].pos;
        const b = samples[i + 1].pos;
        const abx = b.x - a.x;
        const abz = b.z - a.z;
        const abLenSq = abx * abx + abz * abz;
        let t = abLenSq > 1e-4 ? ((x - a.x) * abx + (z - a.z) * abz) / abLenSq : 0;
        t = Math.max(0, Math.min(1, t));
        const px = a.x + abx * t;
        const pz = a.z + abz * t;
        const dSq = (x - px) ** 2 + (z - pz) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestEdge = edge;
        }
      }
    }
    if (bestEdge) {
      if (bestEdge.allowPrivateCars === false || bestEdge.oldCityRestricted) {
        // Leave a 28m apron clear at outer car-allowed nodes (including oc_s hill gateway) so turning cars never snag
        const fromNd = this.nodes[bestEdge.from];
        const toNd = this.nodes[bestEdge.to];
        const fromAllowed = !fromNd.isOldCity || bestEdge.from === 'oc_s';
        const toAllowed = !toNd.isOldCity || bestEdge.to === 'oc_s';
        if (fromAllowed && Math.hypot(x - fromNd.x, z - fromNd.z) < 28) return null;
        if (toAllowed && Math.hypot(x - toNd.x, z - toNd.z) < 28) return null;
        return bestEdge;
      }
      return null;
    }
    // Off-road inside Old City (away from Parvati Hill access) is also restricted for outside cars!
    if (this.isInsideOldCity(x, z)) {
      const nearHillLink =
        Math.hypot(x - 0, z - 420) < 42 ||
        Math.hypot(x - -230, z - 80) < 75 ||
        Math.hypot(x - 230, z - -120) < 75;
      if (!nearHillLink) return { id: 'old_city_zone', name: 'Old City Heritage Zone' };
    }
    return null;
  }

  isInsideLake(x, z, margin = 0) {
    for (let i = 0; i < this.lakes.length; i++) {
      const lk = this.lakes[i];
      const nx = (x - lk.x) / (lk.rx + margin);
      const nz = (z - lk.z) / (lk.rz + margin);
      if (nx * nx + nz * nz <= 1.0) return lk;
    }
    return null;
  }

  _naturalHillHeight(x, z) {
    const n = fbm2D(x, z);

    // === LONAVALA HILL-STATION VALLEY (Beyond NW Sahyadri Tunnel, z < -2040) ===
    if (z < -2040) {
      const valleyCenterX = -1980 + Math.max(0, Math.min(1, (-2220 - z) / 1420)) * -340;
      const distFromValleyAxis = Math.abs(x - valleyCenterX);

      let lonH = 26.5 + Math.max(0, Math.min(1, (-2220 - z) / 1500)) * 5.5 + (n - 0.5) * 4.5;

      if (distFromValleyAxis > 430) {
        const dSide = Math.min(1, (distFromValleyAxis - 430) / 540);
        const hillRise = Math.pow(dSide, 1.25) * 112 * (0.72 + n * 0.62);
        const terrace = Math.sin(hillRise * 0.14) * 2.8;
        lonH += hillRise + terrace;
      }

      if (z < -3700) {
        const dN = Math.min(1, (-3700 - z) / 380);
        lonH += Math.pow(dN, 1.2) * 105 * (0.74 + n * 0.55);
      }

      const dBarrier = Math.abs(z - -2090);
      if (dBarrier < 220 && x < -1180) {
        const bT = Math.cos((dBarrier / 220) * Math.PI * 0.5);
        lonH += bT * bT * 64 * (0.75 + n * 0.45);
      }

      for (let i = 0; i < this.lakes.length; i++) {
        const lk = this.lakes[i];
        const rx = lk.rx + 28;
        const rz = lk.rz + 28;
        const ellip = Math.hypot((x - lk.x) / rx, (z - lk.z) / rz);
        if (ellip < 1.15) {
          const t = Math.max(0, Math.min(1, (1.15 - ellip) / 0.55));
          const s = t * t * (3 - 2 * t);
          lonH = lonH * (1 - s) + lk.bedY * s;
        }
      }

      if (z > -2220) {
        const blend = (-2040 - z) / 180;
        const sb = blend * blend * (3 - 2 * blend);
        const puneH = this._puneHillHeight(x, z, n);
        return puneH * (1 - sb) + lonH * sb;
      }
      return lonH;
    }

    return this._puneHillHeight(x, z, n);
  }

  _puneHillHeight(x, z, n) {
    let h = 0;

    // 1. Continuous Sahyadri / Western Ghats ridge framing the West edge of expanded Pune
    if (x < -1230) {
      const d = Math.min(1, (-1230 - x) / 680);
      const ridge = Math.pow(d, 1.15) * 98 * (0.65 + n * 0.72);
      const terrace = Math.sin(ridge * 0.16) * 3.0;
      h = Math.max(h, ridge + terrace);
    }

    // 2. Central Pune Local Hill (Parvati Hill / Vetal Tekdi) right inside the Old City heart!
    const dTekdi = Math.hypot(x - 0, z - -40);
    if (dTekdi < 345) {
      const t = Math.max(0, 1 - dTekdi / 345);
      const dome = t * t * (3 - 2 * t) * 48 * (0.86 + n * 0.25);
      h = Math.max(h, dome);
    }

    // 3. Northwest Sahyadri Ghat hills flanking the Waterfall canyon
    const dGhat = Math.hypot(x - -1760, z - -1600);
    if (dGhat < 560) {
      const t = Math.max(0, 1 - dGhat / 560);
      const ghatRise = t * t * 54 * (0.7 + n * 0.6);
      h = Math.max(h, ghatRise);
    }

    // 4. Southern foothill undulations behind Sahyadri Heights
    if (z > 1620) {
      const d = Math.min(1, (z - 1620) / 520);
      h = Math.max(h, d * d * 55 * (0.65 + n * 0.6));
    }

    return h + (n - 0.5) * 1.15;
  }

  _nearestRoadSample(x, z) {
    let bestDistSq = Infinity;
    let bestY = 0;
    let bestHalfW = 9;
    let bestStyle = null;

    for (const id of Object.keys(this.nodes)) {
      const nd = this.nodes[id];
      const dSq = (x - nd.x) ** 2 + (z - nd.z) ** 2;
      const padRadius = nd.landmark ? 26 : nd.isHighwayNode ? 24 : this.roundaboutById[id] ? 23 : nd.isOldCity ? 13 : 16;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestY = nd.y;
        bestHalfW = padRadius;
        bestStyle = 'junction';
      }
    }

    for (let p = 0; p < this.parkingLots.length; p++) {
      const lot = this.parkingLots[p];
      const dx = x - lot.x;
      const dz = z - lot.z;
      const lx = dx * lot.cos - dz * lot.sin;
      const lz = dx * lot.sin + dz * lot.cos;
      const clampedX = Math.max(-lot.halfW - 1.5, Math.min(lot.halfW + 1.5, lx));
      const clampedZ = Math.max(-lot.halfD - 5.5, Math.min(lot.halfD + 1.5, lz));
      const dSq = (lx - clampedX) ** 2 + (lz - clampedZ) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestY = lot.y;
        bestHalfW = 4.5;
        bestStyle = 'parking';
      }
    }

    for (let e = 0; e < this.edges.length; e++) {
      const edge = this.edges[e];
      const samples = edge.samples;
      const hw = edge.width * 0.5;
      for (let i = 0; i < samples.length - 1; i++) {
        const a = samples[i].pos;
        const b = samples[i + 1].pos;
        const abx = b.x - a.x;
        const abz = b.z - a.z;
        const abLenSq = abx * abx + abz * abz;
        let t = abLenSq > 1e-4 ? ((x - a.x) * abx + (z - a.z) * abz) / abLenSq : 0;
        t = Math.max(0, Math.min(1, t));
        const px = a.x + abx * t;
        const pz = a.z + abz * t;
        const dSq = (x - px) ** 2 + (z - pz) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestY = a.y + (b.y - a.y) * t;
          bestHalfW = hw;
          bestStyle = edge.style;
        }
      }
    }

    return { dist: Math.sqrt(bestDistSq), y: bestY, halfW: bestHalfW, style: bestStyle };
  }

  _bakeHeightfield() {
    const NX = this.gridResX;
    const NZ = this.gridResZ;
    const stride = NX + 1;
    for (let iz = 0; iz <= NZ; iz++) {
      const z = this.bounds.minZ + (iz / NZ) * this.gridSpanZ;
      for (let ix = 0; ix <= NX; ix++) {
        const x = this.bounds.minX + (ix / NX) * this.gridSpanX;
        const road = this._nearestRoadSample(x, z);
        const natH = this._naturalHillHeight(x, z);

        const inTunnelCorridor = x > -2045 && x < -1855 && z < -1935 && z > -2255;
        const shoulder = inTunnelCorridor ? road.halfW + 26 : road.halfW + 4.5;
        const blendSpan = inTunnelCorridor ? 52 : 42;
        let h;
        if (road.dist <= shoulder) {
          h = road.y;
        } else if (road.dist < shoulder + blendSpan) {
          const t = (road.dist - shoulder) / blendSpan;
          const s = t * t * (3 - 2 * t);
          h = road.y * (1 - s) + natH * s;
        } else {
          h = natH;
        }

        const idx = iz * stride + ix;
        this.heightGrid[idx] = h;
        this.roadDistGrid[idx] = road.dist;
      }
    }
  }

  _sampleGrid(grid, x, z) {
    const NX = this.gridResX;
    const NZ = this.gridResZ;
    const stride = NX + 1;
    const fx = ((x - this.bounds.minX) / this.gridSpanX) * NX;
    const fz = ((z - this.bounds.minZ) / this.gridSpanZ) * NZ;
    const x0 = Math.max(0, Math.min(NX - 1, Math.floor(fx)));
    const z0 = Math.max(0, Math.min(NZ - 1, Math.floor(fz)));
    const tx = Math.max(0, Math.min(1, fx - x0));
    const tz = Math.max(0, Math.min(1, fz - z0));

    const v00 = grid[z0 * stride + x0];
    const v10 = grid[z0 * stride + x0 + 1];
    const v01 = grid[(z0 + 1) * stride + x0];
    const v11 = grid[(z0 + 1) * stride + x0 + 1];

    const a = v00 + (v10 - v00) * tx;
    const b = v01 + (v11 - v01) * tx;
    return a + (b - a) * tz;
  }

  getHeightAt(x, z) {
    return this._sampleGrid(this.heightGrid, x, z);
  }

  getRoadDistanceAt(x, z) {
    return this._sampleGrid(this.roadDistGrid, x, z);
  }

  getNormalAt(x, z) {
    const eps = 2.5;
    const hL = this.getHeightAt(x - eps, z);
    const hR = this.getHeightAt(x + eps, z);
    const hD = this.getHeightAt(x, z - eps);
    const hU = this.getHeightAt(x, z + eps);
    return new THREE.Vector3(hL - hR, 2 * eps, hD - hU).normalize();
  }

  getDriveSurfaceHeight(x, z) {
    const gridH = this.getHeightAt(x, z);
    const roadDist = this.getRoadDistanceAt(x, z);
    if (roadDist < 28) {
      const road = this._nearestRoadSample(x, z);
      if (road.dist <= road.halfW + 1.5) return road.y;
      if (road.dist < road.halfW + 8) {
        const t = (road.dist - road.halfW - 1.5) / 6.5;
        return road.y * (1 - t) + gridH * t;
      }
    }
    return gridH;
  }

  addClimbableBox({ x, z, yaw = 0, halfW, halfL, baseY = -10, topY, label = 'surface', solidSides = true, climbable = true }) {
    const surf = {
      kind: 'obb',
      x,
      z,
      fx: Math.sin(yaw),
      fz: Math.cos(yaw),
      halfW,
      halfL,
      baseY,
      topY,
      boundR: Math.hypot(halfW, halfL),
      label,
      solidSides,
      climbable
    };
    this.climbableSurfaces.push(surf);
    return surf;
  }

  addClimbableCylinder({ x, z, radius, baseY = -10, topY, label = 'surface', solidSides = true, climbable = true }) {
    const surf = {
      kind: 'cylinder',
      x,
      z,
      radius,
      baseY,
      topY,
      boundR: radius,
      label,
      solidSides,
      climbable
    };
    this.climbableSurfaces.push(surf);
    return surf;
  }

  isPointOnClimbableSurface(surf, x, z, pad = 0.24) {
    const dx = x - surf.x;
    const dz = z - surf.z;
    const maxR = surf.boundR + pad;
    if (dx * dx + dz * dz > maxR * maxR) return false;
    if (surf.kind === 'cylinder') {
      return dx * dx + dz * dz <= (surf.radius + pad) * (surf.radius + pad);
    }
    const alongL = dx * surf.fx + dz * surf.fz;
    const alongW = dx * surf.fz - dz * surf.fx;
    return Math.abs(alongL) <= surf.halfL + pad && Math.abs(alongW) <= surf.halfW + pad;
  }

  getWalkableSupportAt(x, z, footY, stepUp = 0.56, extraSurfaces = null) {
    let supportY = this.getDriveSurfaceHeight(x, z);
    let surface = null;

    // Gentle +0.22m Indian sidewalk boost when walking right along a city street footpath
    const roadDist = this.getRoadDistanceAt(x, z);
    if (roadDist < 16) {
      const road = this._nearestRoadSample(x, z);
      const hasSidewalk =
        road.style === 'pune_corridor' ||
        road.style === 'city_boulevard' ||
        road.style === 'hill_west_city_east' ||
        road.style === 'green_lane' ||
        road.style === 'old_city_lane';
      const swW = road.style === 'old_city_lane' ? 1.7 : 2.4;
      if (hasSidewalk && road.dist > road.halfW + 0.15 && road.dist < road.halfW + swW) {
        if (road.y + 0.22 <= footY + stepUp && road.y + 0.22 > supportY) {
          supportY = road.y + 0.22;
          surface = { label: 'Indian Sidewalk' };
        }
      }
    }

    const scanList = (list) => {
      if (!list) return;
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        if (s.climbable === false) continue;
        if (s.topY > footY + stepUp || footY < s.baseY - 0.65) continue;
        if (s.topY <= supportY) continue;
        if (this.isPointOnClimbableSurface(s, x, z, 0.28)) {
          supportY = s.topY;
          surface = s;
        }
      }
    };

    scanList(this.climbableSurfaces);
    scanList(extraSurfaces);
    return { supportY, surface };
  }

  findClimbableLedgeAhead(x, z, dirX, dirZ, footY, minStep = 0.44, maxClimb = 2.25, extraSurfaces = null) {
    const allLists = extraSurfaces ? [this.climbableSurfaces, extraSurfaces] : [this.climbableSurfaces];
    const probeDists = [0.55, 0.92, 1.25];
    let best = null;

    const isBlockedAbove = (px, pz, standY) => {
      for (const list of allLists) {
        for (let i = 0; i < list.length; i++) {
          const s = list[i];
          if (s.solidSides === false) continue;
          if (s.topY > standY + 0.52 && s.baseY < standY + 1.55) {
            if (this.isPointOnClimbableSurface(s, px, pz, 0.28)) return true;
          }
        }
      }
      return false;
    };

    for (const d of probeDists) {
      const px = x + dirX * d;
      const pz = z + dirZ * d;
      for (const list of allLists) {
        for (let i = 0; i < list.length; i++) {
          const s = list[i];
          if (s.climbable === false) continue;
          const dy = s.topY - footY;
          if (dy < minStep || dy > maxClimb) continue;
          if (!this.isPointOnClimbableSurface(s, px, pz, 0.14)) continue;
          if (isBlockedAbove(px, pz, s.topY)) continue;

          if (!best || s.topY < best.targetY - 0.05 || (Math.abs(s.topY - best.targetY) <= 0.05 && d < best.dist)) {
            best = { surface: s, targetX: px, targetZ: pz, targetY: s.topY, dist: d };
          }
        }
      }
      if (best) break;
    }
    return best;
  }

  isInsideParkingLot(x, z, lotOrId = null, margin = 0) {
    const checkOne = (lot) => {
      if (!lot) return false;
      const dx = x - lot.x;
      const dz = z - lot.z;
      const lx = dx * lot.cos - dz * lot.sin;
      const lz = dx * lot.sin + dz * lot.cos;
      return Math.abs(lx) <= lot.halfW + margin && Math.abs(lz) <= lot.halfD + margin;
    };
    if (lotOrId) {
      const lot = typeof lotOrId === 'string' ? this.parkingLotById[lotOrId] : lotOrId;
      return checkOne(lot);
    }
    for (let i = 0; i < this.parkingLots.length; i++) {
      if (checkOne(this.parkingLots[i])) return this.parkingLots[i];
    }
    return null;
  }

  findNearestOpenBay(lotOrId, x, z) {
    const lot = typeof lotOrId === 'string' ? this.parkingLotById[lotOrId] : lotOrId;
    if (!lot) return null;
    let best = null;
    let bestD = Infinity;
    for (const bay of lot.bays) {
      if (bay.occupied) continue;
      const d = Math.hypot(x - bay.x, z - bay.z);
      if (d < bestD) {
        bestD = d;
        best = bay;
      }
    }
    return best || lot.bays[Math.floor(lot.bays.length / 2)];
  }

  getRoadOrChowkAt(x, z) {
    for (let i = 0; i < this.roundabouts.length; i++) {
      const rb = this.roundabouts[i];
      if (Math.hypot(x - rb.x, z - rb.z) <= rb.outerRadius + 10) {
        return {
          kind: 'chowk',
          id: rb.id,
          name: rb.chowkName,
          marathiName: rb.marathiName || '',
          figure: rb.historicalFigure
        };
      }
    }
    let bestEdge = null;
    let bestDistSq = 24 * 24;
    for (let e = 0; e < this.edges.length; e++) {
      const edge = this.edges[e];
      const samples = edge.samples;
      for (let i = 0; i < samples.length - 1; i++) {
        const a = samples[i].pos;
        const b = samples[i + 1].pos;
        const abx = b.x - a.x;
        const abz = b.z - a.z;
        const abLenSq = abx * abx + abz * abz;
        let t = abLenSq > 1e-4 ? ((x - a.x) * abx + (z - a.z) * abz) / abLenSq : 0;
        t = Math.max(0, Math.min(1, t));
        const px = a.x + abx * t;
        const pz = a.z + abz * t;
        const dSq = (x - px) ** 2 + (z - pz) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestEdge = edge;
        }
      }
    }
    if (bestEdge) {
      return { kind: 'road', id: bestEdge.id, name: bestEdge.name };
    }
    return null;
  }

  findNearestNodeId(x, z, carOnly = false) {
    let bestId = 'home';
    let bestDistSq = Infinity;
    for (const id of Object.keys(this.nodes)) {
      const n = this.nodes[id];
      if (carOnly && n.isOldCity && id !== 'oc_s') continue;
      const dSq = (x - n.x) ** 2 + (z - n.z) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestId = id;
      }
    }
    return bestId;
  }

  computeRouteFromPosition(x, z, targetNodeId, { allowOldCityRestricted = false } = {}) {
    const target = this.nodes[targetNodeId];
    if (!target) return { points: [], distanceMeters: 0, nodePath: [] };

    const startNodeId = this.findNearestNodeId(x, z, !allowOldCityRestricted);
    if (startNodeId === targetNodeId) {
      const curY = this.getDriveSurfaceHeight(x, z);
      const pts = [new THREE.Vector3(x, curY, z), new THREE.Vector3(target.x, target.y, target.z)];
      return { points: pts, distanceMeters: Math.hypot(target.x - x, target.z - z), nodePath: [targetNodeId] };
    }

    const dist = {};
    const prev = {};
    const visited = new Set();
    const ids = Object.keys(this.nodes);
    for (const id of ids) dist[id] = Infinity;
    dist[startNodeId] = 0;

    while (visited.size < ids.length) {
      let u = null;
      let best = Infinity;
      for (const id of ids) {
        if (!visited.has(id) && dist[id] < best) {
          best = dist[id];
          u = id;
        }
      }
      if (!u || u === targetNodeId) break;
      visited.add(u);

      for (const link of this.adjacency[u]) {
        if (!allowOldCityRestricted && (link.edge.oldCityRestricted || link.edge.allowPrivateCars === false)) {
          continue;
        }
        const alt = dist[u] + link.weight;
        if (alt < dist[link.to]) {
          dist[link.to] = alt;
          prev[link.to] = { from: u, edge: link.edge, forward: link.forward };
        }
      }
    }

    const edgeSteps = [];
    let cur = targetNodeId;
    const nodePath = [targetNodeId];
    while (prev[cur]) {
      edgeSteps.unshift(prev[cur]);
      cur = prev[cur].from;
      nodePath.unshift(cur);
    }

    const rawPoints = [new THREE.Vector3(x, this.getDriveSurfaceHeight(x, z), z)];
    for (const step of edgeSteps) {
      const sArr = step.edge.samples;
      if (step.forward) {
        for (let i = 0; i < sArr.length; i += 2) rawPoints.push(sArr[i].pos);
      } else {
        for (let i = sArr.length - 1; i >= 0; i -= 2) rawPoints.push(sArr[i].pos);
      }
    }
    rawPoints.push(new THREE.Vector3(target.x, target.y, target.z));
    const targetLot = this.parkingLotById[targetNodeId];
    if (targetLot) {
      rawPoints.push(new THREE.Vector3(targetLot.entryX, targetLot.y, targetLot.entryZ));
      rawPoints.push(new THREE.Vector3(targetLot.x, targetLot.y, targetLot.z));
    }

    const points = [];
    for (let i = 0; i < rawPoints.length; i++) {
      const p = rawPoints[i];
      let routedAround = null;
      for (let r = 0; r < this.roundabouts.length; r++) {
        const rb = this.roundabouts[r];
        if (Math.hypot(p.x - rb.x, p.z - rb.z) < 10.5) {
          routedAround = rb;
          break;
        }
      }
      if (!routedAround) {
        points.push(p);
      } else {
        const prevP = points[points.length - 1];
        let j = i;
        while (j + 1 < rawPoints.length && Math.hypot(rawPoints[j + 1].x - routedAround.x, rawPoints[j + 1].z - routedAround.z) < 10.5) {
          j++;
        }
        const nextP = rawPoints[Math.min(rawPoints.length - 1, j + 1)];
        if (prevP && nextP) {
          const a0 = Math.atan2(prevP.z - routedAround.z, prevP.x - routedAround.x);
          const a1 = Math.atan2(nextP.z - routedAround.z, nextP.x - routedAround.x);
          let sweep = ((a1 - a0) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
          if (sweep < 0.15) sweep = 0.15;
          const arcSteps = Math.max(4, Math.ceil((sweep * 11.2) / 4.0));
          for (let k = 1; k < arcSteps; k++) {
            const ang = a0 + (sweep * k) / arcSteps;
            points.push(
              new THREE.Vector3(
                routedAround.x + Math.cos(ang) * 10.8,
                routedAround.y,
                routedAround.z + Math.sin(ang) * 10.8
              )
            );
          }
        }
        i = j;
      }
    }

    const firstNode = this.nodes[startNodeId];
    const toFirstNode = Math.hypot(firstNode.x - x, firstNode.z - z);
    return {
      points,
      distanceMeters: toFirstNode + (isFinite(dist[targetNodeId]) ? dist[targetNodeId] : 0),
      nodePath
    };
  }
}
