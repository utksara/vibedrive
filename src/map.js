// Unified Static Open-World Pune City Road Network, Terrain Heightfield, and Live GPS Router.
// One permanent static 3D map containing Home + all 5 Destinations connected by real
// multi-way intersections, hills, high-rise boulevards, and green neighborhood avenues.

import * as THREE from 'three';

export const WORLD_HALF_SIZE = 1350; // Covers [-1350, +1350] in X and Z (2.7 km x 2.7 km)
export const ROAD_WIDTH = 18.0;
export const LANE_OFFSET = 4.6; // Left-hand Indian lane offset from road centerline

// Permanent static junctions & landmark nodes [x, y, z]
// Coordinate system: -Z = North, +Z = South, +X = East, -X = West, +Y = Up
export const MAP_NODES = {
  // === 6 PERMANENT LANDMARKS ===
  home: {
    id: 'home',
    x: 0,
    y: 0,
    z: 660,
    landmark: 'home',
    label: 'HOME',
    shortLabel: 'Home',
    color: '#f2b866'
  },
  cafe_nearby: {
    id: 'cafe_nearby',
    x: 470,
    y: 0,
    z: 360,
    landmark: 'cafe_nearby',
    label: 'CAFE (NEAR)',
    shortLabel: 'Green Cafe (Near)',
    color: '#7cc47f'
  },
  cafe_opposite: {
    id: 'cafe_opposite',
    x: 540,
    y: 0,
    z: -740,
    landmark: 'cafe_opposite',
    label: 'CAFE (FAR)',
    shortLabel: 'Green Cafe (Far)',
    color: '#91d18b'
  },
  local_hill: {
    id: 'local_hill',
    x: 0,
    y: 44,
    z: -40,
    landmark: 'local_hill',
    label: 'CITY HILL',
    shortLabel: 'Local Hill View',
    color: '#e08dac'
  },
  hilltop_restaurant: {
    id: 'hilltop_restaurant',
    x: -790,
    y: 48,
    z: -280,
    landmark: 'hilltop_restaurant',
    label: 'HILLTOP',
    shortLabel: 'Hilltop Restaurant',
    color: '#f0a663'
  },
  waterfall: {
    id: 'waterfall',
    x: -940,
    y: 26,
    z: -940,
    landmark: 'waterfall',
    label: 'WATERFALL',
    shortLabel: 'Sahyadri Waterfall',
    color: '#5bc0be'
  },

  // === INTERSECTION JUNCTIONS ===
  j_south: { id: 'j_south', x: 0, y: 0, z: 360 },
  j_se: { id: 'j_se', x: 470, y: 0, z: 620 },
  j_sw: { id: 'j_sw', x: -420, y: 0, z: 540 },
  j_west_south: { id: 'j_west_south', x: -420, y: 0, z: 210 },
  j_west_mid: { id: 'j_west_mid', x: -420, y: 2, z: -260 },
  j_nw: { id: 'j_nw', x: -540, y: 8, z: -640 },
  j_north: { id: 'j_north', x: 0, y: 0, z: -580 },
  j_east_mid: { id: 'j_east_mid', x: 470, y: 0, z: -40 },
  j_east_north: { id: 'j_east_north', x: 490, y: 0, z: -440 },
  j_tekdi_west: { id: 'j_tekdi_west', x: -230, y: 18, z: 60 },
  j_tekdi_east: { id: 'j_tekdi_east', x: 230, y: 16, z: -120 },
  j_ghat_mid: { id: 'j_ghat_mid', x: -750, y: 18, z: -800 }
};

// Bidirectional interconnected Pune road segments (style drives roadside aesthetics: hills, towers, canopy)
export const MAP_EDGES = [
  // Home connections
  { id: 'e_home_south', from: 'home', to: 'j_south', style: 'pune_corridor', width: 18, median: true },
  { id: 'e_home_se', from: 'home', to: 'j_se', style: 'green_lane', width: 15, median: false },
  { id: 'e_home_sw', from: 'home', to: 'j_sw', style: 'pune_corridor', width: 16, median: true },

  // Southern cross-avenues
  { id: 'e_se_cafe1', from: 'j_se', to: 'cafe_nearby', style: 'green_lane', width: 15, median: false },
  { id: 'e_south_cafe1', from: 'j_south', to: 'cafe_nearby', style: 'green_lane', width: 16, median: false },
  { id: 'e_south_ws', from: 'j_south', to: 'j_west_south', style: 'pune_corridor', width: 18, median: true },

  // Iconic Western Pune Boulevard: Sahyadri Hills on West (-X), 10-24 Floor Towers on East (+X)!
  { id: 'e_sw_ws', from: 'j_sw', to: 'j_west_south', style: 'hill_west_city_east', width: 18, median: true },
  { id: 'e_ws_wm', from: 'j_west_south', to: 'j_west_mid', style: 'hill_west_city_east', width: 18, median: true },
  { id: 'e_wm_nw', from: 'j_west_mid', to: 'j_nw', style: 'hill_west_city_east', width: 18, median: true },

  // Central Pune Skyline & Local Hill (Vetal Tekdi) ascent from BOTH west & east!
  { id: 'e_ws_tw', from: 'j_west_south', to: 'j_tekdi_west', style: 'tekdi_climb', width: 15, median: false },
  { id: 'e_south_tw', from: 'j_south', to: 'j_tekdi_west', style: 'city_boulevard', width: 16, median: true },
  { id: 'e_tw_hill', from: 'j_tekdi_west', to: 'local_hill', style: 'tekdi_climb', width: 14, median: false },
  { id: 'e_hill_te', from: 'local_hill', to: 'j_tekdi_east', style: 'tekdi_climb', width: 14, median: false },
  { id: 'e_te_em', from: 'j_tekdi_east', to: 'j_east_mid', style: 'city_boulevard', width: 16, median: true },
  { id: 'e_te_north', from: 'j_tekdi_east', to: 'j_north', style: 'city_boulevard', width: 16, median: true },

  // Eastern 10-24 Floor Skyline Boulevard (Nearby Cafe -> Central Skyline -> Opposite Botanical Cafe)
  { id: 'e_cafe1_em', from: 'cafe_nearby', to: 'j_east_mid', style: 'city_boulevard', width: 18, median: true },
  { id: 'e_em_en', from: 'j_east_mid', to: 'j_east_north', style: 'city_boulevard', width: 18, median: true },
  { id: 'e_en_cafe2', from: 'j_east_north', to: 'cafe_opposite', style: 'green_lane', width: 16, median: false },

  // Northern Ring Corridor
  { id: 'e_nw_north', from: 'j_nw', to: 'j_north', style: 'pune_corridor', width: 18, median: true },
  { id: 'e_north_en', from: 'j_north', to: 'j_east_north', style: 'city_boulevard', width: 18, median: true },
  { id: 'e_north_cafe2', from: 'j_north', to: 'cafe_opposite', style: 'green_lane', width: 15, median: false },

  // Western City Edge -> Hilltop Restaurant & Ridge Loop
  { id: 'e_wm_hilltop', from: 'j_west_mid', to: 'hilltop_restaurant', style: 'hilltop_climb', width: 15, median: false },
  { id: 'e_hilltop_nw', from: 'hilltop_restaurant', to: 'j_nw', style: 'hilltop_climb', width: 14, median: false },

  // Northwest Outskirts -> Sahyadri Ghat -> Waterfall
  { id: 'e_nw_ghat', from: 'j_nw', to: 'j_ghat_mid', style: 'ghat_road', width: 15, median: false },
  { id: 'e_ghat_wf', from: 'j_ghat_mid', to: 'waterfall', style: 'ghat_road', width: 15, median: false }
];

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
  let freq = 0.0032;
  for (let i = 0; i < 4; i++) {
    v += amp * valueNoise2D(x * freq, z * freq);
    freq *= 2.05;
    amp *= 0.48;
  }
  return v;
}

export class StaticPuneMap {
  constructor() {
    this.nodes = MAP_NODES;
    this.edges = [];
    this.adjacency = {};
    this.buildingColliders = []; // Populated by world.js: { minX, maxX, minZ, maxZ }

    for (const id of Object.keys(this.nodes)) {
      this.adjacency[id] = [];
    }

    // Build smooth sampled polylines for every road edge
    for (const def of MAP_EDGES) {
      const a = this.nodes[def.from];
      const b = this.nodes[def.to];
      const p0 = new THREE.Vector3(a.x, a.y, a.z);
      const p1 = new THREE.Vector3(b.x, b.y, b.z);
      const dx = p1.x - p0.x;
      const dz = p1.z - p0.z;
      const horizLen = Math.hypot(dx, dz);

      // Add gentle natural scenic curvature to longer roads & hill climbs
      const perpX = -dz / Math.max(1, horizLen);
      const perpZ = dx / Math.max(1, horizLen);
      let bend = 0;
      if (def.style === 'tekdi_climb') bend = 48;
      else if (def.style === 'hilltop_climb') bend = 54;
      else if (def.style === 'ghat_road') bend = def.id === 'e_nw_ghat' ? 42 : -36;
      else if (def.style === 'green_lane') bend = 22;
      else if (def.style === 'hill_west_city_east') bend = -18;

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
        // Smooth S-curve height blend between node endpoints so grades are realistic & gentle
        const smoothY = a.y + (b.y - a.y) * (u * u * (3 - 2 * u));
        pos.y = smoothY;
        const tan = curve.getTangentAt(u).normalize();
        const flatTan = new THREE.Vector3(tan.x, 0, tan.z).normalize();
        const right = new THREE.Vector3().crossVectors(flatTan, worldUp).normalize();
        samples.push({ u, s: u * length, pos, tan, flatTan, right });
      }

      // Recompute true 3D tangent along smoothed Y
      for (let i = 0; i < samples.length; i++) {
        const prev = samples[Math.max(0, i - 1)].pos;
        const next = samples[Math.min(samples.length - 1, i + 1)].pos;
        samples[i].tan = new THREE.Vector3().subVectors(next, prev).normalize();
      }

      const edge = { ...def, curve, length, samples };
      this.edges.push(edge);
      this.adjacency[def.from].push({ to: def.to, edge, forward: true, weight: length });
      this.adjacency[def.to].push({ to: def.from, edge, forward: false, weight: length });
    }

    // Pre-bake fast 280x280 static heightfield + road-distance grid for O(1) 3D ground queries!
    this.gridRes = 280;
    this.gridSize = WORLD_HALF_SIZE * 2;
    this.heightGrid = new Float32Array((this.gridRes + 1) * (this.gridRes + 1));
    this.roadDistGrid = new Float32Array((this.gridRes + 1) * (this.gridRes + 1));
    this._bakeHeightfield();
  }

  _naturalHillHeight(x, z) {
    const n = fbm2D(x, z);
    let h = 0;

    // 1. Continuous Sahyadri / Western Ghats ridge framing the entire West edge of Pune!
    if (x < -435) {
      const d = Math.min(1, (-435 - x) / 620);
      const ridge = Math.pow(d, 1.15) * 95 * (0.65 + n * 0.72);
      const terrace = Math.sin(ridge * 0.16) * 3.0;
      h = Math.max(h, ridge + terrace);
    }

    // 2. Central Pune Local Hill (Vetal Tekdi) rising smoothly around (0, -40) right inside the city!
    const dTekdi = Math.hypot(x - 0, z - -40);
    if (dTekdi < 340) {
      const t = Math.max(0, 1 - dTekdi / 340);
      const dome = t * t * (3 - 2 * t) * 48 * (0.86 + n * 0.25);
      h = Math.max(h, dome);
    }

    // 3. Northwest Sahyadri Ghat hills flanking the Waterfall canyon
    const dGhat = Math.hypot(x - -960, z - -960);
    if (dGhat < 520) {
      const t = Math.max(0, 1 - dGhat / 520);
      const ghatRise = t * t * 52 * (0.7 + n * 0.6);
      h = Math.max(h, ghatRise);
    }

    // 4. Subtle southern foothill undulations behind Home
    if (z > 740) {
      const d = Math.min(1, (z - 740) / 480);
      h = Math.max(h, d * d * 55 * (0.65 + n * 0.6));
    }

    // Gentle urban ground variation elsewhere
    return h + (n - 0.5) * 1.2;
  }

  _nearestRoadSample(x, z) {
    let bestDistSq = Infinity;
    let bestY = 0;
    let bestHalfW = 9;

    // Check junction plazas first (smooth flat pads around intersections & landmarks)
    for (const id of Object.keys(this.nodes)) {
      const nd = this.nodes[id];
      const dSq = (x - nd.x) ** 2 + (z - nd.z) ** 2;
      const padRadius = nd.landmark ? 26 : 16;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestY = nd.y;
        bestHalfW = padRadius;
      }
    }

    // Check every road polyline segment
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
        }
      }
    }

    return { dist: Math.sqrt(bestDistSq), y: bestY, halfW: bestHalfW };
  }

  _bakeHeightfield() {
    const N = this.gridRes;
    const stride = N + 1;
    for (let iz = 0; iz <= N; iz++) {
      const z = -WORLD_HALF_SIZE + (iz / N) * this.gridSize;
      for (let ix = 0; ix <= N; ix++) {
        const x = -WORLD_HALF_SIZE + (ix / N) * this.gridSize;
        const road = this._nearestRoadSample(x, z);
        const natH = this._naturalHillHeight(x, z);

        // Smoothly carve/grade terrain onto roadbed within shoulder blend zone
        const shoulder = road.halfW + 4;
        const blendSpan = 42;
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
    const N = this.gridRes;
    const stride = N + 1;
    const fx = ((x + WORLD_HALF_SIZE) / this.gridSize) * N;
    const fz = ((z + WORLD_HALF_SIZE) / this.gridSize) * N;
    const x0 = Math.max(0, Math.min(N - 1, Math.floor(fx)));
    const z0 = Math.max(0, Math.min(N - 1, Math.floor(fz)));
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

  // Exact road-snapped height when on asphalt so tires sit flush on elevated ramps/hill climbs
  getDriveSurfaceHeight(x, z) {
    const gridH = this.getHeightAt(x, z);
    const roadDist = this.getRoadDistanceAt(x, z);
    if (roadDist < 16) {
      const road = this._nearestRoadSample(x, z);
      if (road.dist <= road.halfW + 1.5) return road.y;
      if (road.dist < road.halfW + 8) {
        const t = (road.dist - road.halfW - 1.5) / 6.5;
        return road.y * (1 - t) + gridH * t;
      }
    }
    return gridH;
  }

  // Find nearest node to any (x, z) for live dynamic GPS route navigation!
  findNearestNodeId(x, z) {
    let bestId = 'home';
    let bestDistSq = Infinity;
    for (const id of Object.keys(this.nodes)) {
      const n = this.nodes[id];
      const dSq = (x - n.x) ** 2 + (z - n.z) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestId = id;
      }
    }
    return bestId;
  }

  // Shortest-path Dijkstra on static Pune road graph -> returns ordered world 3D waypoints + total meters!
  computeRouteFromPosition(x, z, targetNodeId) {
    const target = this.nodes[targetNodeId];
    if (!target) return { points: [], distanceMeters: 0, nodePath: [] };

    const startNodeId = this.findNearestNodeId(x, z);
    if (startNodeId === targetNodeId) {
      const curY = this.getDriveSurfaceHeight(x, z);
      const pts = [new THREE.Vector3(x, curY, z), new THREE.Vector3(target.x, target.y, target.z)];
      return {
        points: pts,
        distanceMeters: Math.hypot(target.x - x, target.z - z),
        nodePath: [targetNodeId]
      };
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
        const alt = dist[u] + link.weight;
        if (alt < dist[link.to]) {
          dist[link.to] = alt;
          prev[link.to] = { from: u, edge: link.edge, forward: link.forward };
        }
      }
    }

    // Reconstruct sampled 3D path points
    const edgeSteps = [];
    let cur = targetNodeId;
    const nodePath = [targetNodeId];
    while (prev[cur]) {
      edgeSteps.unshift(prev[cur]);
      cur = prev[cur].from;
      nodePath.unshift(cur);
    }

    const points = [new THREE.Vector3(x, this.getDriveSurfaceHeight(x, z), z)];
    for (const step of edgeSteps) {
      const sArr = step.edge.samples;
      if (step.forward) {
        for (let i = 0; i < sArr.length; i += 2) points.push(sArr[i].pos);
      } else {
        for (let i = sArr.length - 1; i >= 0; i -= 2) points.push(sArr[i].pos);
      }
    }
    points.push(new THREE.Vector3(target.x, target.y, target.z));

    const firstNode = this.nodes[startNodeId];
    const toFirstNode = Math.hypot(firstNode.x - x, firstNode.z - z);
    return {
      points,
      distanceMeters: toFirstNode + (isFinite(dist[targetNodeId]) ? dist[targetNodeId] : 0),
      nodePath
    };
  }
}
