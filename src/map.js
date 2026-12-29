// Unified Static Open-World Pune City Road Network, Terrain Heightfield, and Live GPS Router.
// One permanent static 3D map containing Home + all 5 Destinations connected by real
// multi-way intersections, hills, high-rise boulevards, and green neighborhood avenues.

import * as THREE from 'three';
import itemsListRaw from './items_list.yaml?raw';

export const WORLD_HALF_SIZE = 1350; // Legacy Pune core half-extent
export const WORLD_BOUNDS = {
  minX: -2250,
  maxX: 1450,
  minZ: -3250,
  maxZ: 1350
};
export const ROAD_WIDTH = 18.0;
export const LANE_OFFSET = 4.6; // Left-hand Indian lane offset from road centerline

// Twin natural Lonavala mountain lakes nestled beside the Lonavala Highway & village lanes
export const LONAVALA_LAKES = [
  {
    id: 'tungarli_lake',
    name: 'Tungarli Lake',
    marathiName: 'तुंगार्ली तलाव',
    x: -1580,
    z: -2070,
    rx: 125,
    rz: 110,
    waterY: 25.4,
    bedY: 22.0,
    jetty: { x: -1695, z: -2070, yaw: Math.PI * 0.5 } // Wooden pier extending East from West shore!
  },
  {
    id: 'bhushi_lake',
    name: 'Bhushi Lake',
    marathiName: 'भुशी तलाव',
    x: -1110,
    z: -2540,
    rx: 120,
    rz: 115,
    waterY: 27.2,
    bedY: 23.6,
    jetty: { x: -1220, z: -2540, yaw: Math.PI * 0.5 } // Wooden pier overlooking Bhushi Lake!
  }
];

// Parse `places:`, `roundabouts:` (named after Maharashtra historical figures + Marathi Devanagari + portraits) and `roads:` from src/items_list.yaml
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
    label: 'PARVATI HILL',
    shortLabel: 'Parvati Temple & Hill',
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
  lonavala: {
    id: 'lonavala',
    x: -1360,
    y: 30,
    z: -2320,
    landmark: 'lonavala',
    label: 'LONAVALA',
    shortLabel: 'Lonavala Village',
    color: '#63d2b4'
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
  j_ghat_mid: { id: 'j_ghat_mid', x: -750, y: 18, z: -800 },

  // === THREE CITY HIGHWAYS (6-LANE EXPRESSWAY INTERCHANGES & GATEWAYS) ===
  // 1. South Highway (East <-> West across the South of Pune)
  hw_se: { id: 'hw_se', x: 860, y: 0, z: 860, isHighwayNode: true },
  hw_south_e: { id: 'hw_south_e', x: 470, y: 0, z: 860, isHighwayNode: true },
  hw_sw: { id: 'hw_sw', x: -1040, y: 12, z: 860, isHighwayNode: true },

  // 2. West Edge Highway (North <-> South-West along the West edge of Pune)
  hw_sw_tip: { id: 'hw_sw_tip', x: -1200, y: 16, z: 1040, isHighwayNode: true },
  hw_w_south: { id: 'hw_w_south', x: -960, y: 16, z: 260, isHighwayNode: true },
  hw_w_mid: { id: 'hw_w_mid', x: -1060, y: 26, z: -340, isHighwayNode: true },
  hw_w_north: { id: 'hw_w_north', x: -1080, y: 20, z: -1120, isHighwayNode: true },

  // 3. East Edge Highway (North-East <-> South along the East edge of Pune)
  hw_se_tip: { id: 'hw_se_tip', x: 860, y: 0, z: 1080, isHighwayNode: true },
  hw_e_mid: { id: 'hw_e_mid', x: 860, y: 0, z: -40, isHighwayNode: true },
  hw_e_ne: { id: 'hw_e_ne', x: 960, y: 0, z: -560, isHighwayNode: true },
  hw_ne_tip: { id: 'hw_ne_tip', x: 1160, y: 2, z: -1080, isHighwayNode: true },

  // === 4. SAHYADRI MOUNTAIN TUNNEL & LONAVALA HILL VILLAGE ===
  lon_tunnel_exit: { id: 'lon_tunnel_exit', x: -1140, y: 26, z: -1380, isHighwayNode: true, isLonavala: true },
  lon_west_entry: { id: 'lon_west_entry', x: -1260, y: 28, z: -1840, isHighwayNode: true, isLonavala: true },
  lon_north_end: { id: 'lon_north_end', x: -1480, y: 32, z: -2800, isHighwayNode: true, isLonavala: true },
  // Smaller Lonavala village explorer lane nodes (hillside cottages & lakeshore loops)
  lon_east_hill: { id: 'lon_east_hill', x: -940, y: 38, z: -2060, isLonavala: true },
  lon_lake_sw: { id: 'lon_lake_sw', x: -1740, y: 27, z: -1960, isLonavala: true },
  lon_lake_nw: { id: 'lon_lake_nw', x: -1760, y: 27, z: -2210, isLonavala: true },
  lon_upper_se: { id: 'lon_upper_se', x: -920, y: 34, z: -2420, isLonavala: true },
  lon_upper_ne: { id: 'lon_upper_ne', x: -940, y: 34, z: -2710, isLonavala: true }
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
  { id: 'e_ghat_wf', from: 'j_ghat_mid', to: 'waterfall', style: 'ghat_road', width: 15, median: false },

  // === 1. SOUTH HIGHWAY (East <-> West, 6-lane divided NH-65 Bypass) ===
  { id: 'hw_south_e_se', from: 'hw_se', to: 'hw_south_e', style: 'highway', highwayId: 'south', width: 24, median: true },
  { id: 'hw_south_w_seg', from: 'hw_south_e', to: 'hw_sw', style: 'highway', highwayId: 'south', width: 24, median: true },
  { id: 'e_jse_hws', from: 'j_se', to: 'hw_south_e', style: 'pune_corridor', width: 16, median: true },

  // === 2. WEST EDGE HIGHWAY (North <-> South-West, 6-lane divided NH-48 Expressway) ===
  { id: 'hw_west_sw_tip', from: 'hw_sw', to: 'hw_sw_tip', style: 'highway', highwayId: 'west', width: 24, median: true },
  { id: 'hw_west_s_sw', from: 'hw_w_south', to: 'hw_sw', style: 'highway', highwayId: 'west', width: 24, median: true },
  { id: 'hw_west_m_s', from: 'hw_w_mid', to: 'hw_w_south', style: 'highway', highwayId: 'west', width: 24, median: true },
  { id: 'hw_west_n_m', from: 'hw_w_north', to: 'hw_w_mid', style: 'highway', highwayId: 'west', width: 24, median: true },
  { id: 'e_ws_hwws', from: 'j_west_south', to: 'hw_w_south', style: 'pune_corridor', width: 16, median: true },

  // === 3. EAST EDGE HIGHWAY (North-East <-> South, 6-lane divided NH-753F Expressway) ===
  { id: 'hw_east_se_tip', from: 'hw_se', to: 'hw_se_tip', style: 'highway', highwayId: 'east', width: 24, median: true },
  { id: 'hw_east_m_se', from: 'hw_e_mid', to: 'hw_se', style: 'highway', highwayId: 'east', width: 24, median: true },
  { id: 'hw_east_ne_m', from: 'hw_e_mid', to: 'hw_e_ne', style: 'highway', highwayId: 'east', width: 24, median: true },
  { id: 'hw_east_ne_tip', from: 'hw_e_ne', to: 'hw_ne_tip', style: 'highway', highwayId: 'east', width: 24, median: true },
  { id: 'e_em_hwem', from: 'j_east_mid', to: 'hw_e_mid', style: 'pune_corridor', width: 16, median: true },
  { id: 'e_en_hwen', from: 'j_east_north', to: 'hw_e_ne', style: 'pune_corridor', width: 16, median: true },

  // === 4. SAHYADRI MOUNTAIN TUNNEL (NW Highway end -> Lonavala Village!) ===
  { id: 'hw_sahyadri_tunnel', from: 'hw_w_north', to: 'lon_tunnel_exit', style: 'tunnel', width: 24, median: true },

  // === 5. LONAVALA VILLAGE HIGHWAY (~1,460m long — matches length of Pune town! Sparse dark-sky lights) ===
  { id: 'hw_lon_1', from: 'lon_tunnel_exit', to: 'lon_west_entry', style: 'village_highway', width: 18, median: false },
  { id: 'hw_lon_2', from: 'lon_west_entry', to: 'lonavala', style: 'village_highway', width: 18, median: false },
  { id: 'hw_lon_3', from: 'lonavala', to: 'lon_north_end', style: 'village_highway', width: 18, median: false },

  // === 6. SMALLER LONAVALA VILLAGE LANES (explore hillsides, bungalows & twin mountain lakes!) ===
  { id: 'lon_lane_e1', from: 'lon_west_entry', to: 'lon_east_hill', style: 'village_lane', width: 10.5, median: false },
  { id: 'lon_lane_e2', from: 'lon_east_hill', to: 'lonavala', style: 'village_lane', width: 10.5, median: false },
  { id: 'lon_lane_w1', from: 'lon_west_entry', to: 'lon_lake_sw', style: 'village_lane', width: 10.5, median: false },
  { id: 'lon_lane_w2', from: 'lon_lake_sw', to: 'lon_lake_nw', style: 'village_lane', width: 10.5, median: false },
  { id: 'lon_lane_w3', from: 'lon_lake_nw', to: 'lonavala', style: 'village_lane', width: 10.5, median: false },
  { id: 'lon_lane_n1', from: 'lonavala', to: 'lon_upper_se', style: 'village_lane', width: 10.5, median: false },
  { id: 'lon_lane_n2', from: 'lon_upper_se', to: 'lon_upper_ne', style: 'village_lane', width: 10.5, median: false },
  { id: 'lon_lane_n3', from: 'lon_upper_ne', to: 'lon_north_end', style: 'village_lane', width: 10.5, median: false }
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

export const PARKING_LOT_SPECS = [
  // Home · Sahyadri Heights — inside the grand residential gate facing North toward Sahyadri Heights Avenue
  {
    id: 'home',
    label: 'HOME PARKING',
    x: 0,
    y: 0,
    z: 689,
    yaw: 0, // Open entry on North (-Z) through gate; back wheel-stops on South (+Z)
    width: 20.5,
    depth: 13.5,
    bayCount: 5,
    occupiedBays: [0, 4], // Outer bays have neighbor cars; bays 1, 2, 3 open for player!
    spawnOutward: true
  },
  // Hilltop Restaurant — south ridge terrace right beside Sahyadri Terrace steps
  {
    id: 'hilltop_restaurant',
    label: 'HILLTOP PARKING',
    x: -788,
    y: 48,
    z: -252,
    yaw: 0, // Entry from North (-Z) plaza; back curb on South (+Z)
    width: 20.5,
    depth: 13.5,
    bayCount: 5,
    occupiedBays: [0, 4]
  },
  // Sahyadri Waterfall — SW ghat lookout bay facing directly toward the cascading waterfall & mist pool!
  {
    id: 'waterfall',
    label: 'WATERFALL PARKING',
    x: -962,
    y: 26,
    z: -920,
    yaw: -Math.PI * 0.25, // Entry from NE plaza facing the waterfall; back curb SW
    width: 20.5,
    depth: 13.5,
    bayCount: 5,
    occupiedBays: [0]
  },
  // Green Neighborhood Cafe (Nearby) — right beside Banyan Courtyard Cafe
  {
    id: 'cafe_nearby',
    label: 'CAFE PARKING',
    x: 498,
    y: 0,
    z: 364,
    yaw: Math.PI * 0.5, // Entry from West (-X) plaza; back curb on East (+X)
    width: 20.5,
    depth: 13.5,
    bayCount: 5,
    occupiedBays: [0, 4]
  },
  // Green Neighborhood Cafe (Opposite Side) — right beside Glasshouse Botanical Cafe
  {
    id: 'cafe_opposite',
    label: 'BOTANICAL PARKING',
    x: 568,
    y: 0,
    z: -736,
    yaw: Math.PI * 0.5, // Entry from West (-X) plaza; back curb on East (+X)
    width: 20.5,
    depth: 13.5,
    bayCount: 5,
    occupiedBays: [0, 4]
  },
  // Local Hill City View (Vetal Tekdi) — south overlook bay across from the stone dome pavilion
  {
    id: 'local_hill',
    label: 'CITY VIEW PARKING',
    x: 0,
    y: 44,
    z: -12,
    yaw: 0, // Entry from North (-Z) plaza; back curb on South (+Z)
    width: 20.5,
    depth: 13.5,
    bayCount: 5,
    occupiedBays: [0, 4]
  },
  // Lonavala Hill Village — cozy village plaza parking lot right beside the cottages & lakes
  {
    id: 'lonavala',
    label: 'LONAVALA PARKING',
    x: -1392,
    y: 30,
    z: -2315,
    yaw: -Math.PI * 0.5, // Entry from East (+X) village plaza; back curb on West (-X)
    width: 20.5,
    depth: 13.5,
    bayCount: 5,
    occupiedBays: [0, 4]
  }
];

export class StaticPuneMap {
  constructor() {
    this.nodes = MAP_NODES;
    this.edges = [];
    this.adjacency = {};
    this.roundabouts = [];
    this.roundaboutById = {};
    this.turnJunctions = [];
    this.parkingLots = [];
    this.parkingLotById = {};
    this.lakes = LONAVALA_LAKES;
    this.buildingColliders = []; // Populated by world.js / buildings.js: OBB + AABB colliders
    this.climbableSurfaces = []; // Populated by world.js: 3D walkable/climbable boxes & cylinders
    this.catalog = parseRoadAndRoundaboutCatalog(itemsListRaw);

    // Enrich landmark nodes with Marathi (Devanagari) place names from src/items_list.yaml
    for (const id of Object.keys(this.nodes)) {
      const pMeta = this.catalog.placesById?.[id];
      if (pMeta) {
        this.nodes[id].marathiName = pMeta.marathi_name || '';
        this.nodes[id].fullName = pMeta.name || this.nodes[id].shortLabel;
      }
    }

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
      else if (def.style === 'village_lane') bend = 16;
      else if (def.style === 'village_highway') bend = 12;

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

      const roadMeta = this.catalog.roadsById[def.id] || {};
      const edge = {
        ...def,
        name: roadMeta.name || def.id,
        roundaboutIds: roadMeta.roundabouts || [],
        curve,
        length,
        samples
      };
      this.edges.push(edge);
      this.adjacency[def.from].push({ to: def.to, edge, forward: true, weight: length });
      this.adjacency[def.to].push({ to: def.from, edge, forward: false, weight: length });
    }

    // Register an Indian Roundabout (Chauraha) at every curated multi-way city junction (3+ roads meeting),
    // keeping highway expressway interchanges wide & high-speed without obstructing chowk monuments!
    for (const id of Object.keys(this.nodes)) {
      const nd = this.nodes[id];
      if (!nd.landmark && !nd.isHighwayNode && this.catalog.roundaboutsById[id] && (this.adjacency[id]?.length || 0) >= 3) {
        const meta = this.catalog.roundaboutsById[id] || {};
        const rawImg = meta.image || '';
        const runtimeImgPath = rawImg
          ? `./${rawImg.replace(/^\/?public\//, '')}`
          : null;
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

    // Identify all non-roundabout road turning junctions (degree == 2 bends like j_sw, j_ghat_mid)
    // and compute exact Left/Right turn warnings for each incoming approach!
    for (const id of Object.keys(this.nodes)) {
      const nd = this.nodes[id];
      const links = this.adjacency[id] || [];
      if (nd.landmark || nd.isHighwayNode || this.roundaboutById[id] || links.length !== 2) continue;

      const getOutgoingTangentFromNode = (link) => {
        const arr = link.edge.samples;
        if (link.forward) {
          return arr[Math.min(2, arr.length - 1)].flatTan.clone().normalize();
        }
        return arr[Math.max(0, arr.length - 3)].flatTan.clone().negate().normalize();
      };

      const outA = getOutgoingTangentFromNode(links[0]);
      const outB = getOutgoingTangentFromNode(links[1]);
      const dot = outA.x * outB.x + outA.z * outB.z;
      // Add turning warning signs at every non-roundabout junction bend (j_se, j_sw, j_ghat_mid)
      if (dot < -0.992) continue;

      const getApproachSample = (link, distBefore = 34) => {
        const arr = link.edge.samples;
        const targetS = link.forward ? Math.min(link.edge.length * 0.4, distBefore) : Math.max(link.edge.length * 0.6, link.edge.length - distBefore);
        let best = arr[0];
        let bestErr = Infinity;
        for (const s of arr) {
          const err = Math.abs(s.s - targetS);
          if (err < bestErr) {
            bestErr = err;
            best = s;
          }
        }
        // Incoming travel direction toward junction `nd`:
        const travelDir = link.forward ? best.flatTan.clone().negate().normalize() : best.flatTan.clone().normalize();
        // Left-side shoulder vector in XZ (+X East, +Z South): Right = (-tz, tx), Left = (tz, -tx)
        const leftShoulder = new THREE.Vector3(travelDir.z, 0, -travelDir.x).normalize();
        return {
          pos: best.pos.clone(),
          travelDir,
          leftShoulder,
          roadHalfW: link.edge.width * 0.5
        };
      };

      const buildApproach = (inLink, outDir) => {
        const ap = getApproachSample(inLink, 34);
        // Right vector of incoming travel = (-in.z, in.x); dot with outDir > 0 => Right Turn, < 0 => Left Turn!
        const rightDot = -ap.travelDir.z * outDir.x + ap.travelDir.x * outDir.z;
        return {
          ...ap,
          turnDir: rightDot >= 0 ? 'right' : 'left'
        };
      };

      // Outer apex direction points away from the inside of the corner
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

    // Register dedicated Destination & Home Parking Lots with exact bay world coordinates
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
        // Local +Z = back wheel-stop side; bay center sits at lz = +2.35 leaving wide 6.8m maneuvering aisle in front!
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
          // Nose-in yaw points toward local +Z (wheel-stop); Home spawn points outward (yaw + PI)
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

    // Pre-bake fast 300x360 rectangular static heightfield + road-distance grid covering BOTH Pune & Lonavala!
    this.bounds = WORLD_BOUNDS;
    this.gridResX = 300;
    this.gridResZ = 360;
    this.gridSpanX = WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX;
    this.gridSpanZ = WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ;
    this.heightGrid = new Float32Array((this.gridResX + 1) * (this.gridResZ + 1));
    this.roadDistGrid = new Float32Array((this.gridResX + 1) * (this.gridResZ + 1));
    this._bakeHeightfield();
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

    // === LONAVALA HILL-STATION VALLEY (Beyond the NW Sahyadri Mountain Tunnel, z < -1260) ===
    if (z < -1200) {
      // Smooth blend from Pune terrain into the elevated Sahyadri-Lonavala hill valley
      const valleyCenterX = -1140 + Math.max(0, Math.min(1, (-1380 - z) / 1420)) * -340;
      const distFromValleyAxis = Math.abs(x - valleyCenterX);

      // Gentle lush undulating Lonavala valley floor (~26-34m elevation)
      let lonH = 26.5 + Math.max(0, Math.min(1, (-1380 - z) / 1500)) * 5.5 + (n - 0.5) * 4.5;

      // Dramatic Sahyadri hills framing BOTH East & West sides of the Lonavala valley!
      if (distFromValleyAxis > 430) {
        const dSide = Math.min(1, (distFromValleyAxis - 430) / 540);
        const hillRise = Math.pow(dSide, 1.25) * 112 * (0.72 + n * 0.62);
        const terrace = Math.sin(hillRise * 0.14) * 2.8;
        lonH += hillRise + terrace;
      }

      // Northern Sahyadri mountain amphitheater closing the far end of Lonavala (z < -2860)
      if (z < -2860) {
        const dN = Math.min(1, (-2860 - z) / 380);
        lonH += Math.pow(dN, 1.2) * 105 * (0.74 + n * 0.55);
      }

      // Prominent Sahyadri mountain barrier ridge right around the tunnel pass (z ≈ -1250), flanking the tunnel!
      const dBarrier = Math.abs(z - -1250);
      if (dBarrier < 220 && x < -420) {
        const bT = Math.cos((dBarrier / 220) * Math.PI * 0.5);
        lonH += bT * bT * 64 * (0.75 + n * 0.45);
      }

      // Carve TWO natural Lonavala mountain lake basins cleanly below waterY!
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

      // Smooth blend with Pune height across z ∈ [-1380, -1200]
      if (z > -1380) {
        const blend = (-1200 - z) / 180;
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

    // Check junction plazas first (smooth flat pads around roundabouts, highway interchanges & landmarks)
    for (const id of Object.keys(this.nodes)) {
      const nd = this.nodes[id];
      const dSq = (x - nd.x) ** 2 + (z - nd.z) ** 2;
      const padRadius = nd.landmark ? 26 : nd.isHighwayNode ? 24 : this.roundaboutById[id] ? 23 : 16;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestY = nd.y;
        bestHalfW = padRadius;
      }
    }

    // Check dedicated Destination Parking Lots so every parking apron grades 100% level & flush!
    for (let p = 0; p < this.parkingLots.length; p++) {
      const lot = this.parkingLots[p];
      const dx = x - lot.x;
      const dz = z - lot.z;
      // Rotate world delta into lot's local frame (inverse of yaw)
      const lx = dx * lot.cos - dz * lot.sin;
      const lz = dx * lot.sin + dz * lot.cos;
      const clampedX = Math.max(-lot.halfW - 1.5, Math.min(lot.halfW + 1.5, lx));
      const clampedZ = Math.max(-lot.halfD - 5.5, Math.min(lot.halfD + 1.5, lz));
      const dSq = (lx - clampedX) ** 2 + (lz - clampedZ) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestY = lot.y;
        bestHalfW = 4.5;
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
    const NX = this.gridResX;
    const NZ = this.gridResZ;
    const stride = NX + 1;
    for (let iz = 0; iz <= NZ; iz++) {
      const z = this.bounds.minZ + (iz / NZ) * this.gridSpanZ;
      for (let ix = 0; ix <= NX; ix++) {
        const x = this.bounds.minX + (ix / NX) * this.gridSpanX;
        const road = this._nearestRoadSample(x, z);
        const natH = this._naturalHillHeight(x, z);

        // Smoothly carve/grade terrain onto roadbed within shoulder blend zone.
        // Inside the Sahyadri Tunnel corridor, carve wider (+/-36m) so terrain mesh triangles NEVER poke inside
        // the concrete tunnel side walls — the sculpted 3D mountain arch shell seamlessly covers the tunnel exterior!
        const inTunnelCorridor = x > -1205 && x < -1015 && z < -1095 && z > -1410;
        const shoulder = inTunnelCorridor ? road.halfW + 26 : road.halfW + 4;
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

  // Exact road-snapped height when on asphalt so tires sit flush on elevated ramps/hill climbs, roundabouts & 24m highways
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

  // Register an oriented 3D box surface that on-foot characters can stand on, jump onto, or climb
  addClimbableBox({
    x,
    z,
    yaw = 0,
    halfW,
    halfL,
    baseY = -10,
    topY,
    label = 'surface',
    solidSides = true,
    climbable = true
  }) {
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

  // Register a circular/cylindrical 3D platform (roundabout tiers, stone dais, boulders)
  addClimbableCylinder({
    x,
    z,
    radius,
    baseY = -10,
    topY,
    label = 'surface',
    solidSides = true,
    climbable = true
  }) {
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
    // OBB local axes: forward = (fx, fz), right = (fz, -fx)
    const alongL = dx * surf.fx + dz * surf.fz;
    const alongW = dx * surf.fz - dz * surf.fx;
    return Math.abs(alongL) <= surf.halfL + pad && Math.abs(alongW) <= surf.halfW + pad;
  }

  // Highest walkable support (ground terrain/road OR any registered/dynamic 3D surface) at (x, z)
  // reachable from current `footY` within `stepUp` allowance.
  getWalkableSupportAt(x, z, footY, stepUp = 0.56, extraSurfaces = null) {
    let supportY = this.getDriveSurfaceHeight(x, z);
    let surface = null;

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

  // Find a climbable/mantleable ledge directly ahead of the walking character within [minStep, maxClimb]
  findClimbableLedgeAhead(
    x,
    z,
    dirX,
    dirZ,
    footY,
    minStep = 0.44,
    maxClimb = 2.25,
    extraSurfaces = null
  ) {
    const allLists = extraSurfaces
      ? [this.climbableSurfaces, extraSurfaces]
      : [this.climbableSurfaces];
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

          // Prefer closest reachable ledge (lowest step up first when stacked like hood -> roof)
          if (!best || s.topY < best.targetY - 0.05 || (Math.abs(s.topY - best.targetY) <= 0.05 && d < best.dist)) {
            best = {
              surface: s,
              targetX: px,
              targetZ: pz,
              targetY: s.topY,
              dist: d
            };
          }
        }
      }
      if (best) break;
    }

    return best;
  }

  // Check if world (x, z) lies inside a specific parking lot (or any parking lot when lotOrId omitted)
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

  // Return nearest open (unoccupied) parking bay inside the specified lot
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

  // Identify the current Pune Road name or Roundabout (Chowk) name at any world (x, z)!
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

    // Gently deflect GPS line clockwise around each roundabout island so it curves cleanly around the chauraha!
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
