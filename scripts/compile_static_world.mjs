#!/usr/bin/env node
// Build-Time Static World Compiler for VibeDrive: Pune
// Precompiles static assets ONCE into src/static_world_compiled.json so the game never
// re-parses YAML, re-clusters buildings/tech parks, or re-solves bus route optimization at load time.
//
// Outputs:
//   - Expanded Pune + Old City (~1 km non-circular radius around center hill) + 3 Highways + Tunnel + Lonavala
//   - 10 Neighbourhood polygons with center coordinates, names & ~500m straight-line boundary intervals
//   - Precompiled static building layouts: Old City traditional Wadas, Residential towers (with compound borders),
//     and Commercial/Official towers clustered into named Tech Parks
//   - Optimized Static Bus Graph (PMPML City Buses <= 1.5 km, <= 500 m walk reachability across 100% of city,
//     minimum buses & turns; MSRTC Express Buses with >= 1.0 km stop spacing to outskirts & Lonavala)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const YAML_PATH = path.join(ROOT, 'src', 'items_list.yaml');
const OUT_PATH = path.join(ROOT, 'src', 'static_world_compiled.json');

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

// ---------- 1. EXPANDED WORLD BOUNDS & LANDMARKS ----------
export const WORLD_HALF_SIZE = 2150;
export const WORLD_BOUNDS = {
  minX: -3100,
  maxX: 2350,
  minZ: -4050,
  maxZ: 2250
};

export const LONAVALA_LAKES = [
  {
    id: 'tungarli_lake',
    name: 'Tungarli Lake',
    marathiName: 'तुंगार्ली तलाव',
    x: -2420,
    z: -2910,
    rx: 125,
    rz: 110,
    waterY: 25.4,
    bedY: 22.0,
    jetty: { x: -2535, z: -2910, yaw: Math.PI * 0.5 }
  },
  {
    id: 'bhushi_lake',
    name: 'Bhushi Lake',
    marathiName: 'भुशी तलाव',
    x: -1950,
    z: -3380,
    rx: 120,
    rz: 115,
    waterY: 27.2,
    bedY: 23.6,
    jetty: { x: -2060, z: -3380, yaw: Math.PI * 0.5 }
  }
];

// Coordinate system: -Z = North, +Z = South, +X = East, -X = West, +Y = Up
export const MAP_NODES = {
  // === 7 PERMANENT LANDMARKS ===
  home: {
    id: 'home',
    x: 0,
    y: 0,
    z: 1460,
    landmark: 'home',
    label: 'HOME',
    shortLabel: 'Home · Sahyadri Heights',
    marathiName: 'घर · सह्याद्री हाईट्स',
    color: '#f2b866'
  },
  cafe_nearby: {
    id: 'cafe_nearby',
    x: 1280,
    y: 0,
    z: 680,
    landmark: 'cafe_nearby',
    label: 'CAFE (NEAR)',
    shortLabel: 'Banyan Courtyard Cafe',
    marathiName: 'वड अंगण कॅफे',
    color: '#7cc47f'
  },
  cafe_opposite: {
    id: 'cafe_opposite',
    x: 1320,
    y: 0,
    z: -1340,
    landmark: 'cafe_opposite',
    label: 'CAFE (FAR)',
    shortLabel: 'Glasshouse Botanical Cafe',
    marathiName: 'वनस्पती काचघर कॅफे',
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
    marathiName: 'श्री पार्वती मंदिर',
    color: '#e08dac'
  },
  hilltop_restaurant: {
    id: 'hilltop_restaurant',
    x: -1580,
    y: 48,
    z: -320,
    landmark: 'hilltop_restaurant',
    label: 'HILLTOP',
    shortLabel: 'Hilltop Restaurant',
    marathiName: 'डोंगरमाथा उपाहारगृह',
    color: '#f0a663'
  },
  waterfall: {
    id: 'waterfall',
    x: -1740,
    y: 26,
    z: -1580,
    landmark: 'waterfall',
    label: 'WATERFALL',
    shortLabel: 'Sahyadri Waterfall',
    marathiName: 'सह्याद्री धबधबा',
    color: '#5bc0be'
  },
  lonavala: {
    id: 'lonavala',
    x: -2200,
    y: 30,
    z: -3160,
    landmark: 'lonavala',
    isLonavala: true,
    label: 'LONAVALA',
    shortLabel: 'Lonavala Village',
    marathiName: 'लोणावळा गाव',
    color: '#63d2b4'
  },

  // === OLD CITY (PETH) NARROW CAR-FREE STREET JUNCTIONS (City Buses & Walkers Only!) ===
  oc_s: { id: 'oc_s', x: 0, y: 0, z: 560, isOldCity: true, name: 'Swargate Peth Gate', marathiName: 'स्वारगेट पेठ द्वार' },
  oc_sw: { id: 'oc_sw', x: -620, y: 0, z: 480, isOldCity: true, name: 'Sadashiv Peth', marathiName: 'सदाशिव पेठ' },
  oc_w: { id: 'oc_w', x: -720, y: 0, z: -40, isOldCity: true, name: 'Narayan Peth', marathiName: 'नारायण पेठ' },
  oc_nw: { id: 'oc_nw', x: -580, y: 0, z: -560, isOldCity: true, name: 'Shaniwar Wada', marathiName: 'शनिवार वाडा' },
  oc_n: { id: 'oc_n', x: 0, y: 0, z: -640, isOldCity: true, name: 'Kasba Peth', marathiName: 'कसबा पेठ' },
  oc_ne: { id: 'oc_ne', x: 620, y: 0, z: -560, isOldCity: true, name: 'Somwar Peth', marathiName: 'सोमवार पेठ' },
  oc_e: { id: 'oc_e', x: 760, y: 0, z: -40, isOldCity: true, name: 'Laxmi Road', marathiName: 'लक्ष्मी रोड' },
  oc_se: { id: 'oc_se', x: 640, y: 0, z: 480, isOldCity: true, name: 'Shukrawar Peth', marathiName: 'शुक्रवार पेठ' },

  // === PARVATI HILL (CENTER HILL) ACCESS JUNCTIONS (Private Cars Allowed to Hill!) ===
  j_tekdi_west: { id: 'j_tekdi_west', x: -230, y: 18, z: 80, name: 'Parvati West Foothill', marathiName: 'पर्वती पश्चिम पायथा' },
  j_tekdi_east: { id: 'j_tekdi_east', x: 230, y: 16, z: -120, name: 'Parvati East Overlook', marathiName: 'पर्वती पूर्व मार्ग' },

  // === OUTER MODERN PUNE RING JUNCTIONS & HERITAGE ROUNDABOUTS ===
  j_south: { id: 'j_south', x: 0, y: 0, z: 1080, name: 'Shivaji Chowk South', marathiName: 'शिवाजी चौक दक्षिण' },
  j_south_w: { id: 'j_south_w', x: -620, y: 0, z: 1060, name: 'Sinhagad Road', marathiName: 'सिंहगड रोड' },
  j_south_e: { id: 'j_south_e', x: 640, y: 0, z: 1080, name: 'Bibwewadi Square', marathiName: 'बिबवेवाडी चौक' },
  j_home_sw: { id: 'j_home_sw', x: -560, y: 0, z: 1330, name: 'Sinhagad Foothill', marathiName: 'सिंहगड पायथा' },
  j_home_se: { id: 'j_home_se', x: 600, y: 0, z: 1380, name: 'Prabhat Garden', marathiName: 'प्रभात उद्यान' },
  j_se: { id: 'j_se', x: 1180, y: 0, z: 1280, name: 'Prabhat South Corner', marathiName: 'प्रभात दक्षिण' },
  j_sw: { id: 'j_sw', x: -1120, y: 0, z: 1180, name: 'Kothrud South Bend', marathiName: 'कोथरूड दक्षिण' },
  j_west_south: { id: 'j_west_south', x: -1160, y: 0, z: 540, name: 'Kothrud Sambhaji Chowk', marathiName: 'संभाजी महाराज चौक' },
  j_west_mid: { id: 'j_west_mid', x: -1180, y: 2, z: -280, name: 'Baner Tilak Chowk', marathiName: 'टिळक चौक बाणेर' },
  j_nw: { id: 'j_nw', x: -1120, y: 8, z: -980, name: 'Aundh Jijau Chowk', marathiName: 'जिजाऊ चौक औंध' },
  j_north_w: { id: 'j_north_w', x: -600, y: 0, z: -1120, name: 'University Circle', marathiName: 'विद्यापीठ चौक' },
  j_north: { id: 'j_north', x: 0, y: 0, z: -1180, name: 'Shivajinagar Ambedkar Chowk', marathiName: 'डॉ. आंबेडकर चौक' },
  j_north_e: { id: 'j_north_e', x: 640, y: 0, z: -1120, name: 'Yerwada Circle', marathiName: 'येरवडा चौक' },
  j_east_north: { id: 'j_east_north', x: 1220, y: 0, z: -920, name: 'Kalyani Phule Chowk', marathiName: 'फुले चौक कल्याणी' },
  j_east_mid: { id: 'j_east_mid', x: 1280, y: 0, z: -120, name: 'Magarpatta Tech Gate', marathiName: 'मगरपट्टा आयटी पार्क' },
  j_ghat_mid: { id: 'j_ghat_mid', x: -1460, y: 18, z: -1320, name: 'Mulshi Ghat Turn', marathiName: 'मुळशी घाट वळण' },

  // === THREE CITY HIGHWAYS (6-LANE EXPRESSWAYS) ===
  hw_se: { id: 'hw_se', x: 1740, y: 0, z: 1760, isHighwayNode: true, name: 'NH-65 East Interchange', marathiName: 'पूर्व महामार्ग जंक्शन' },
  hw_south_e: { id: 'hw_south_e', x: 1180, y: 0, z: 1760, isHighwayNode: true, name: 'South Bypass East', marathiName: 'दक्षिण बाह्यवळण पूर्व' },
  hw_sw: { id: 'hw_sw', x: -1820, y: 12, z: 1760, isHighwayNode: true, name: 'NH-48 South-West', marathiName: 'नैऋत्य महामार्ग' },

  hw_sw_tip: { id: 'hw_sw_tip', x: -2020, y: 16, z: 1980, isHighwayNode: true },
  hw_w_south: { id: 'hw_w_south', x: -1760, y: 16, z: 560, isHighwayNode: true, name: 'West Expressway South', marathiName: 'पश्चिम महामार्ग दक्षिण' },
  hw_w_mid: { id: 'hw_w_mid', x: -1880, y: 26, z: -420, isHighwayNode: true, name: 'Bavdhan Expressway', marathiName: 'बावधन महामार्ग' },
  hw_w_north: { id: 'hw_w_north', x: -1920, y: 20, z: -1960, isHighwayNode: true, name: 'Sahyadri Tunnel South', marathiName: 'सह्याद्री बोगदा दक्षिण' },

  hw_se_tip: { id: 'hw_se_tip', x: 1740, y: 0, z: 2020, isHighwayNode: true },
  hw_e_mid: { id: 'hw_e_mid', x: 1780, y: 0, z: -120, isHighwayNode: true, name: 'East Tech Expressway', marathiName: 'पूर्व आयटी महामार्ग' },
  hw_e_ne: { id: 'hw_e_ne', x: 1860, y: 0, z: -980, isHighwayNode: true, name: 'Kharadi Expressway', marathiName: 'खराडी महामार्ग' },
  hw_ne_tip: { id: 'hw_ne_tip', x: 2060, y: 2, z: -1880, isHighwayNode: true },

  // === SAHYADRI MOUNTAIN TUNNEL & LONAVALA HILL VILLAGE ===
  lon_tunnel_exit: { id: 'lon_tunnel_exit', x: -1980, y: 26, z: -2220, isHighwayNode: true, isLonavala: true, name: 'Lonavala Tunnel Exit', marathiName: 'लोणावळा बोगदा' },
  lon_west_entry: { id: 'lon_west_entry', x: -2100, y: 28, z: -2680, isHighwayNode: true, isLonavala: true, name: 'Tungarli Junction', marathiName: 'तुंगार्ली फाटा' },
  lon_north_end: { id: 'lon_north_end', x: -2320, y: 32, z: -3640, isHighwayNode: true, isLonavala: true, name: 'Bhushi Dam View', marathiName: 'भुशी धरण' },
  lon_east_hill: { id: 'lon_east_hill', x: -1780, y: 38, z: -2900, isLonavala: true },
  lon_lake_sw: { id: 'lon_lake_sw', x: -2580, y: 27, z: -2800, isLonavala: true },
  lon_lake_nw: { id: 'lon_lake_nw', x: -2600, y: 27, z: -3050, isLonavala: true },
  lon_upper_se: { id: 'lon_upper_se', x: -1760, y: 34, z: -3260, isLonavala: true },
  lon_upper_ne: { id: 'lon_upper_ne', x: -1780, y: 34, z: -3550, isLonavala: true }
};

export const MAP_EDGES = [
  // === HOME & SOUTH RING CONNECTIONS ===
  { id: 'e_home_south', from: 'home', to: 'j_south', style: 'pune_corridor', width: 18, median: true },
  { id: 'e_home_se_a', from: 'home', to: 'j_home_se', style: 'green_lane', width: 15, median: false },
  { id: 'e_home_se_b', from: 'j_home_se', to: 'j_se', style: 'green_lane', width: 15, median: false },
  { id: 'e_home_sw_a', from: 'home', to: 'j_home_sw', style: 'pune_corridor', width: 16, median: true },
  { id: 'e_home_sw_b', from: 'j_home_sw', to: 'j_sw', style: 'pune_corridor', width: 16, median: true },

  // === SOUTHERN OUTER RING ===
  { id: 'e_south_sw_mid', from: 'j_south', to: 'j_south_w', style: 'pune_corridor', width: 18, median: true },
  { id: 'e_sw_mid_sw', from: 'j_south_w', to: 'j_sw', style: 'pune_corridor', width: 18, median: true },
  { id: 'e_sw_mid_ws', from: 'j_south_w', to: 'j_west_south', style: 'pune_corridor', width: 18, median: true },
  { id: 'e_south_se_mid', from: 'j_south', to: 'j_south_e', style: 'pune_corridor', width: 18, median: true },
  { id: 'e_se_mid_se', from: 'j_south_e', to: 'j_se', style: 'green_lane', width: 16, median: false },
  { id: 'e_se_mid_cafe1', from: 'j_south_e', to: 'cafe_nearby', style: 'green_lane', width: 16, median: false },
  { id: 'e_se_cafe1', from: 'j_se', to: 'cafe_nearby', style: 'green_lane', width: 15, median: false },

  // === WESTERN OUTER PUNE BOULEVARD ===
  { id: 'e_sw_ws', from: 'j_sw', to: 'j_west_south', style: 'hill_west_city_east', width: 18, median: true },
  { id: 'e_ws_wm', from: 'j_west_south', to: 'j_west_mid', style: 'hill_west_city_east', width: 18, median: true },
  { id: 'e_wm_nw', from: 'j_west_mid', to: 'j_nw', style: 'hill_west_city_east', width: 18, median: true },

  // === NORTHERN OUTER RING ===
  { id: 'e_nw_north_w', from: 'j_nw', to: 'j_north_w', style: 'pune_corridor', width: 18, median: true },
  { id: 'e_north_w_n', from: 'j_north_w', to: 'j_north', style: 'pune_corridor', width: 18, median: true },
  { id: 'e_n_north_e', from: 'j_north', to: 'j_north_e', style: 'city_boulevard', width: 18, median: true },
  { id: 'e_north_e_en', from: 'j_north_e', to: 'j_east_north', style: 'city_boulevard', width: 18, median: true },
  { id: 'e_north_e_cafe2', from: 'j_north_e', to: 'cafe_opposite', style: 'green_lane', width: 15, median: false },

  // === EASTERN OUTER SKYLINE BOULEVARD ===
  { id: 'e_cafe1_em', from: 'cafe_nearby', to: 'j_east_mid', style: 'city_boulevard', width: 18, median: true },
  { id: 'e_em_en', from: 'j_east_mid', to: 'j_east_north', style: 'city_boulevard', width: 18, median: true },
  { id: 'e_en_cafe2', from: 'j_east_north', to: 'cafe_opposite', style: 'green_lane', width: 16, median: false },

  // === PARVATI HILL (CENTER HILL) DEDICATED CAR-ALLOWED ACCESS ===
  { id: 'e_south_ocs', from: 'j_south', to: 'oc_s', style: 'pune_corridor', width: 16, median: true, allowPrivateCars: true },
  { id: 'e_ocs_tw', from: 'oc_s', to: 'j_tekdi_west', style: 'tekdi_climb', width: 14, median: false, allowPrivateCars: true },
  { id: 'e_tw_hill', from: 'j_tekdi_west', to: 'local_hill', style: 'tekdi_climb', width: 14, median: false, allowPrivateCars: true },
  { id: 'e_hill_te', from: 'local_hill', to: 'j_tekdi_east', style: 'tekdi_climb', width: 14, median: false, allowPrivateCars: true },
  { id: 'e_te_ocs', from: 'j_tekdi_east', to: 'oc_s', style: 'tekdi_climb', width: 14, median: false, allowPrivateCars: true },

  // === OLD CITY TRADITIONAL PETH NARROW STREETS (NO OUTSIDE CARS — CITY BUSES & WALKERS ONLY!) ===
  { id: 'oc_ring_s_sw', from: 'oc_s', to: 'oc_sw', style: 'old_city_lane', width: 10.5, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_ring_sw_w', from: 'oc_sw', to: 'oc_w', style: 'old_city_lane', width: 10.5, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_ring_w_nw', from: 'oc_w', to: 'oc_nw', style: 'old_city_lane', width: 10.5, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_ring_nw_n', from: 'oc_nw', to: 'oc_n', style: 'old_city_lane', width: 10.5, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_ring_n_ne', from: 'oc_n', to: 'oc_ne', style: 'old_city_lane', width: 10.5, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_ring_ne_e', from: 'oc_ne', to: 'oc_e', style: 'old_city_lane', width: 10.5, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_ring_e_se', from: 'oc_e', to: 'oc_se', style: 'old_city_lane', width: 10.5, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_ring_se_s', from: 'oc_se', to: 'oc_s', style: 'old_city_lane', width: 10.5, median: false, oldCityRestricted: true, allowPrivateCars: false },

  // === OLD CITY BUS GATEWAYS TO OUTER PUNE RING (NO OUTSIDE CARS — CITY BUSES & WALKERS ONLY!) ===
  { id: 'oc_link_sw', from: 'oc_sw', to: 'j_west_south', style: 'old_city_lane', width: 10.5, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_link_w', from: 'oc_w', to: 'j_west_mid', style: 'old_city_lane', width: 10.5, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_link_nw', from: 'oc_nw', to: 'j_nw', style: 'old_city_lane', width: 10.5, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_link_n', from: 'oc_n', to: 'j_north', style: 'old_city_lane', width: 10.5, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_link_ne', from: 'oc_ne', to: 'j_east_north', style: 'old_city_lane', width: 10.5, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_link_e', from: 'oc_e', to: 'j_east_mid', style: 'old_city_lane', width: 10.5, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_link_se', from: 'oc_se', to: 'cafe_nearby', style: 'old_city_lane', width: 10.5, median: false, oldCityRestricted: true, allowPrivateCars: false },

  // === WESTERN CITY EDGE -> HILLTOP RESTAURANT & WATERFALL GHAT ===
  { id: 'e_wm_hilltop', from: 'j_west_mid', to: 'hilltop_restaurant', style: 'hilltop_climb', width: 15, median: false },
  { id: 'e_hilltop_nw', from: 'hilltop_restaurant', to: 'j_nw', style: 'hilltop_climb', width: 14, median: false },
  { id: 'e_nw_ghat', from: 'j_nw', to: 'j_ghat_mid', style: 'ghat_road', width: 15, median: false },
  { id: 'e_ghat_wf', from: 'j_ghat_mid', to: 'waterfall', style: 'ghat_road', width: 15, median: false },

  // === 1. SOUTH HIGHWAY (6-lane NH-65 Bypass) ===
  { id: 'hw_south_e_se', from: 'hw_se', to: 'hw_south_e', style: 'highway', highwayId: 'south', width: 24, median: true },
  { id: 'hw_south_w_seg', from: 'hw_south_e', to: 'hw_sw', style: 'highway', highwayId: 'south', width: 24, median: true },
  { id: 'e_jse_hws', from: 'j_se', to: 'hw_south_e', style: 'pune_corridor', width: 16, median: true },

  // === 2. WEST EDGE HIGHWAY (6-lane NH-48 Expressway) ===
  { id: 'hw_west_sw_tip', from: 'hw_sw', to: 'hw_sw_tip', style: 'highway', highwayId: 'west', width: 24, median: true },
  { id: 'hw_west_s_sw', from: 'hw_w_south', to: 'hw_sw', style: 'highway', highwayId: 'west', width: 24, median: true },
  { id: 'hw_west_m_s', from: 'hw_w_mid', to: 'hw_w_south', style: 'highway', highwayId: 'west', width: 24, median: true },
  { id: 'hw_west_n_m', from: 'hw_w_north', to: 'hw_w_mid', style: 'highway', highwayId: 'west', width: 24, median: true },
  { id: 'e_ws_hwws', from: 'j_west_south', to: 'hw_w_south', style: 'pune_corridor', width: 16, median: true },

  // === 3. EAST EDGE HIGHWAY (6-lane NH-753F Expressway) ===
  { id: 'hw_east_se_tip', from: 'hw_se', to: 'hw_se_tip', style: 'highway', highwayId: 'east', width: 24, median: true },
  { id: 'hw_east_m_se', from: 'hw_e_mid', to: 'hw_se', style: 'highway', highwayId: 'east', width: 24, median: true },
  { id: 'hw_east_ne_m', from: 'hw_e_mid', to: 'hw_e_ne', style: 'highway', highwayId: 'east', width: 24, median: true },
  { id: 'hw_east_ne_tip', from: 'hw_e_ne', to: 'hw_ne_tip', style: 'highway', highwayId: 'east', width: 24, median: true },
  { id: 'e_em_hwem', from: 'j_east_mid', to: 'hw_e_mid', style: 'pune_corridor', width: 16, median: true },
  { id: 'e_en_hwen', from: 'j_east_north', to: 'hw_e_ne', style: 'pune_corridor', width: 16, median: true },

  // === 4. SAHYADRI MOUNTAIN TUNNEL (NW Highway -> Lonavala Village!) ===
  { id: 'hw_sahyadri_tunnel', from: 'hw_w_north', to: 'lon_tunnel_exit', style: 'tunnel', width: 24, median: true },

  // === 5. LONAVALA VILLAGE HIGHWAY (~1,460m) ===
  { id: 'hw_lon_1', from: 'lon_tunnel_exit', to: 'lon_west_entry', style: 'village_highway', width: 18, median: false },
  { id: 'hw_lon_2', from: 'lon_west_entry', to: 'lonavala', style: 'village_highway', width: 18, median: false },
  { id: 'hw_lon_3', from: 'lonavala', to: 'lon_north_end', style: 'village_highway', width: 18, median: false },

  // === 6. LONAVALA VILLAGE LANES ===
  { id: 'lon_lane_e1', from: 'lon_west_entry', to: 'lon_east_hill', style: 'village_lane', width: 10.5, median: false },
  { id: 'lon_lane_e2', from: 'lon_east_hill', to: 'lonavala', style: 'village_lane', width: 10.5, median: false },
  { id: 'lon_lane_w1', from: 'lon_west_entry', to: 'lon_lake_sw', style: 'village_lane', width: 10.5, median: false },
  { id: 'lon_lane_w2', from: 'lon_lake_sw', to: 'lon_lake_nw', style: 'village_lane', width: 10.5, median: false },
  { id: 'lon_lane_w3', from: 'lon_lake_nw', to: 'lonavala', style: 'village_lane', width: 10.5, median: false },
  { id: 'lon_lane_n1', from: 'lonavala', to: 'lon_upper_se', style: 'village_lane', width: 10.5, median: false },
  { id: 'lon_lane_n2', from: 'lon_upper_se', to: 'lon_upper_ne', style: 'village_lane', width: 10.5, median: false },
  { id: 'lon_lane_n3', from: 'lon_upper_ne', to: 'lon_north_end', style: 'village_lane', width: 10.5, median: false }
];

export const PARKING_LOT_SPECS = [
  { id: 'home', label: 'HOME PARKING', x: 0, y: 0, z: 1489, yaw: 0, width: 20.5, depth: 13.5, bayCount: 5, occupiedBays: [0, 4], spawnOutward: true },
  { id: 'hilltop_restaurant', label: 'HILLTOP PARKING', x: -1578, y: 48, z: -292, yaw: 0, width: 20.5, depth: 13.5, bayCount: 5, occupiedBays: [0, 4] },
  { id: 'waterfall', label: 'WATERFALL PARKING', x: -1762, y: 26, z: -1560, yaw: -Math.PI * 0.25, width: 20.5, depth: 13.5, bayCount: 5, occupiedBays: [0] },
  { id: 'cafe_nearby', label: 'CAFE PARKING', x: 1308, y: 0, z: 684, yaw: Math.PI * 0.5, width: 20.5, depth: 13.5, bayCount: 5, occupiedBays: [0, 4] },
  { id: 'cafe_opposite', label: 'BOTANICAL PARKING', x: 1348, y: 0, z: -1336, yaw: Math.PI * 0.5, width: 20.5, depth: 13.5, bayCount: 5, occupiedBays: [0, 4] },
  { id: 'local_hill', label: 'CITY VIEW PARKING', x: 0, y: 44, z: -12, yaw: 0, width: 20.5, depth: 13.5, bayCount: 5, occupiedBays: [0, 4] },
  { id: 'lonavala', label: 'LONAVALA PARKING', x: -2232, y: 30, z: -3155, yaw: -Math.PI * 0.5, width: 20.5, depth: 13.5, bayCount: 5, occupiedBays: [0, 4] }
];

// ---------- 2. NEIGHBOURHOOD POLYGONS WITH ~500m STRAIGHT-LINE BOUNDARY LOCUS ----------
function buildOrganic500mPolygon(cx, cz, radialFn, targetChord = 500) {
  // Sample dense organic non-circular closed contour
  const dense = [];
  const N = 360;
  for (let i = 0; i < N; i++) {
    const th = (i / N) * Math.PI * 2;
    const r = radialFn(th);
    dense.push({ x: cx + Math.cos(th) * r, z: cz + Math.sin(th) * r });
  }
  // Compute perimeter length
  let perim = 0;
  for (let i = 0; i < N; i++) {
    const a = dense[i];
    const b = dense[(i + 1) % N];
    perim += Math.hypot(b.x - a.x, b.z - a.z);
  }
  // Exact vertex count so straight-line locus interval sits tightly around 500 m
  const kVerts = Math.max(5, Math.round(perim / targetChord));
  const stepArc = perim / kVerts;
  const verts = [];
  let acc = 0;
  let nextTarget = 0;
  for (let i = 0; i < N && verts.length < kVerts; i++) {
    const a = dense[i];
    const b = dense[(i + 1) % N];
    const seg = Math.hypot(b.x - a.x, b.z - a.z);
    while (nextTarget <= acc + seg && verts.length < kVerts) {
      const t = seg > 1e-6 ? (nextTarget - acc) / seg : 0;
      verts.push({
        x: Math.round(a.x + (b.x - a.x) * t),
        z: Math.round(a.z + (b.z - a.z) * t)
      });
      nextTarget += stepArc;
    }
    acc += seg;
  }
  const segLengths = verts.map((v, idx) => {
    const nxt = verts[(idx + 1) % verts.length];
    return Math.round(Math.hypot(nxt.x - v.x, nxt.z - v.z));
  });
  return { boundary: verts, segmentLengthsM: segLengths };
}

function pointInPolygon(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, zi = poly[i].z;
    const xj = poly[j].x, zj = poly[j].z;
    const intersect = (zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function buildNeighborhoods() {
  const specs = [
    {
      id: 'old_city',
      name: 'Old City · Pune Peths',
      marathiName: 'जुने पुणे · पेठा',
      zoneType: 'old_city',
      allowPrivateCars: false,
      color: 'rgba(218, 134, 78, 0.22)',
      strokeColor: 'rgba(235, 162, 102, 0.65)',
      center: { x: 0, z: -40 },
      // Rough ~1.0 km radius, explicitly NON-circular historical Pune Peth shape (830m..1170m)!
      radialFn: (th) =>
        990 +
        145 * Math.cos(th - 0.18) -
        95 * Math.cos(2 * th + 0.55) +
        75 * Math.sin(3 * th - 0.45) -
        42 * Math.cos(4 * th + 0.2)
    },
    {
      id: 'sahyadri_heights',
      name: 'Sahyadri Heights · Sinhagad South',
      marathiName: 'सह्याद्री हाईट्स · सिंहगड',
      zoneType: 'residential',
      allowPrivateCars: true,
      color: 'rgba(242, 184, 102, 0.12)',
      strokeColor: 'rgba(242, 184, 102, 0.4)',
      center: { x: 0, z: 1320 },
      radialFn: (th) => 560 + 170 * Math.cos(2 * th) + 60 * Math.sin(3 * th + 0.4)
    },
    {
      id: 'kothrud_west',
      name: 'Kothrud · Paud West',
      marathiName: 'कोथरूड · पौड रोड',
      zoneType: 'residential',
      allowPrivateCars: true,
      color: 'rgba(130, 170, 224, 0.11)',
      strokeColor: 'rgba(145, 186, 238, 0.36)',
      center: { x: -1240, z: 820 },
      radialFn: (th) => 560 + 120 * Math.sin(2 * th - 0.4) + 75 * Math.cos(3 * th)
    },
    {
      id: 'baner_foothills',
      name: 'Baner · Bavdhan Tech West',
      marathiName: 'बाणेर · बावधन',
      zoneType: 'tech_park',
      allowPrivateCars: true,
      color: 'rgba(104, 198, 232, 0.12)',
      strokeColor: 'rgba(116, 212, 244, 0.38)',
      center: { x: -1360, z: -260 },
      radialFn: (th) => 580 + 140 * Math.cos(2 * th + 0.7) - 65 * Math.sin(3 * th)
    },
    {
      id: 'aundh_shivajinagar',
      name: 'Shivajinagar · Aundh North',
      marathiName: 'शिवाजीनगर · औंध',
      zoneType: 'mixed_tech',
      allowPrivateCars: true,
      color: 'rgba(155, 168, 235, 0.12)',
      strokeColor: 'rgba(170, 185, 245, 0.38)',
      center: { x: -240, z: -1260 },
      radialFn: (th) => 610 + 175 * Math.cos(2 * th - 0.15) + 55 * Math.sin(3 * th)
    },
    {
      id: 'koregaon_botanical',
      name: 'Koregaon · Kalyani Botanical',
      marathiName: 'कोरेगाव पार्क · कल्याणी नगर',
      zoneType: 'green',
      allowPrivateCars: true,
      color: 'rgba(112, 206, 134, 0.13)',
      strokeColor: 'rgba(128, 224, 150, 0.42)',
      center: { x: 1260, z: -1080 },
      radialFn: (th) => 580 + 125 * Math.sin(2 * th + 0.3) + 60 * Math.cos(3 * th - 0.5)
    },
    {
      id: 'magarpatta_it',
      name: 'Magarpatta · Kharadi IT Park',
      marathiName: 'मगरपट्टा आयटी पार्क',
      zoneType: 'tech_park',
      allowPrivateCars: true,
      color: 'rgba(92, 214, 235, 0.14)',
      strokeColor: 'rgba(112, 228, 248, 0.46)',
      center: { x: 1320, z: -80 },
      radialFn: (th) => 560 + 135 * Math.cos(2 * th + 1.2) + 55 * Math.sin(3 * th)
    },
    {
      id: 'prabhat_deccan',
      name: 'Prabhat · Deccan Green',
      marathiName: 'प्रभात · डेक्कन',
      zoneType: 'green',
      allowPrivateCars: true,
      color: 'rgba(124, 196, 127, 0.13)',
      strokeColor: 'rgba(138, 212, 142, 0.42)',
      center: { x: 1240, z: 860 },
      radialFn: (th) => 550 + 125 * Math.cos(2 * th - 0.5) + 65 * Math.sin(3 * th)
    },
    {
      id: 'tamhini_ghat',
      name: 'Sahyadri Waterfall Ghat',
      marathiName: 'ताम्हिणी धबधबा घाट',
      zoneType: 'ghat',
      allowPrivateCars: true,
      color: 'rgba(91, 192, 190, 0.12)',
      strokeColor: 'rgba(110, 212, 210, 0.38)',
      center: { x: -1620, z: -1460 },
      radialFn: (th) => 520 + 115 * Math.sin(2 * th) + 55 * Math.cos(3 * th)
    },
    {
      id: 'lonavala_valley',
      name: 'Lonavala Hill Village',
      marathiName: 'लोणावळा गाव',
      zoneType: 'lonavala',
      allowPrivateCars: true,
      color: 'rgba(99, 210, 180, 0.14)',
      strokeColor: 'rgba(122, 226, 196, 0.45)',
      center: { x: -2190, z: -3060 },
      radialFn: (th) => 760 + 210 * Math.cos(2 * th + 1.45) + 75 * Math.sin(3 * th)
    }
  ];

  return specs.map((sp) => {
    const { boundary, segmentLengthsM } = buildOrganic500mPolygon(sp.center.x, sp.center.z, sp.radialFn, 500);
    return {
      id: sp.id,
      name: sp.name,
      marathiName: sp.marathiName,
      zoneType: sp.zoneType,
      allowPrivateCars: sp.allowPrivateCars,
      color: sp.color,
      strokeColor: sp.strokeColor,
      center: sp.center,
      boundaryIntervalMeters: 500,
      boundary,
      segmentLengthsM
    };
  });
}

// ---------- 3. ROAD GEOMETRY SAMPLING (IDENTICAL CURVATURE TO RUNTIME MAP) ----------
function sampleEdgeGeometry(def, nodes) {
  const a = nodes[def.from];
  const b = nodes[def.to];
  const dx = b.x - a.x;
  const dz = b.z - a.z;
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

  const mx = (a.x + b.x) * 0.5 + perpX * bend;
  const mz = (a.z + b.z) * 0.5 + perpZ * bend;
  // Quadratic Bezier closely matches 3-point centripetal Catmull-Rom curve
  const steps = Math.max(16, Math.ceil(horizLen / 12));
  const pts = [];
  let len = 0;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const om = 1 - u;
    const x = om * om * a.x + 2 * om * u * mx + u * u * b.x;
    const z = om * om * a.z + 2 * om * u * mz + u * u * b.z;
    const y = a.y + (b.y - a.y) * (u * u * (3 - 2 * u));
    if (i > 0) {
      const p = pts[i - 1];
      len += Math.hypot(x - p.x, y - p.y, z - p.z);
    }
    pts.push({ u, s: len, x, y, z });
  }
  return { length: len, pts };
}

function minDistToEdges(x, z, edgeSamples) {
  let bestSq = Infinity;
  for (const es of edgeSamples) {
    const pts = es.pts;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const abx = b.x - a.x;
      const abz = b.z - a.z;
      const lSq = abx * abx + abz * abz;
      let t = lSq > 1e-4 ? ((x - a.x) * abx + (z - a.z) * abz) / lSq : 0;
      t = Math.max(0, Math.min(1, t));
      const px = a.x + abx * t;
      const pz = a.z + abz * t;
      const dSq = (x - px) ** 2 + (z - pz) ** 2;
      if (dSq < bestSq) bestSq = dSq;
    }
  }
  return Math.sqrt(bestSq);
}

// ---------- 4. PRECOMPILE BUILDINGS (OLD CITY WADAS + RESIDENTIAL BORDERS + OFFICIAL TECH PARKS) ----------
function parseBuildingYaml(yamlText) {
  const cfg = {
    floorHeightResidential: 3.5,
    floorHeightCommercial: 4.2,
    groundStiltHeight: 4.6,
    minFloorsResidential: 10,
    maxFloorsResidential: 24,
    minFloorsCommercial: 10,
    maxFloorsCommercial: 22,
    distribution: { residential: 0.68, commercial: 0.32 }
  };
  let inB = false, sub = null;
  for (const raw of yamlText.split(/\r?\n/)) {
    const st = raw.trim();
    if (!st || st.startsWith('#')) continue;
    const ind = raw.search(/\S/);
    if (ind === 0) {
      inB = st.toLowerCase().startsWith('buildings:');
      sub = null;
      continue;
    }
    if (!inB) continue;
    const m = st.match(/^([a-zA-Z0-9_]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const [, k, vs] = m;
    if (ind <= 2 && vs === '') { sub = k; continue; }
    const v = Number(vs);
    if (!Number.isFinite(v)) continue;
    if (ind <= 2) {
      sub = null;
      if (k === 'floor_height_residential_m') cfg.floorHeightResidential = v;
      else if (k === 'floor_height_commercial_m') cfg.floorHeightCommercial = v;
      else if (k === 'ground_stilt_height_m') cfg.groundStiltHeight = v;
      else if (k === 'min_floors_residential') cfg.minFloorsResidential = v;
      else if (k === 'max_floors_residential') cfg.maxFloorsResidential = v;
      else if (k === 'min_floors_commercial') cfg.minFloorsCommercial = v;
      else if (k === 'max_floors_commercial') cfg.maxFloorsCommercial = v;
    } else if (sub === 'distribution') {
      if (k === 'residential') cfg.distribution.residential = v;
      else if (k === 'commercial') cfg.distribution.commercial = v;
    }
  }
  const sum = Math.max(0.001, cfg.distribution.residential + cfg.distribution.commercial);
  cfg.distribution.residential /= sum;
  cfg.distribution.commercial /= sum;
  return cfg;
}

function precompileBuildingsAndTechParks(neighborhoods, edgeSamples, buildingCfg) {
  const rand = mulberry32(411038);
  const oldCityPoly = neighborhoods.find((n) => n.id === 'old_city').boundary;
  const landmarks = Object.values(MAP_NODES).filter((n) => n.landmark);
  const home = MAP_NODES.home;
  const cafe1 = MAP_NODES.cafe_nearby;
  const cafe2 = MAP_NODES.cafe_opposite;

  // Named Tech Park hubs where official/commercial buildings naturally cluster!
  const techParkSeeds = [
    { id: 'tp_magarpatta', name: 'Magarpatta Cyber Park', marathiName: 'मगरपट्टा आयटी पार्क', x: 1460, z: -180, radius: 260 },
    { id: 'tp_kharadi', name: 'Kharadi EON Tech Hub', marathiName: 'खराडी आयटी हब', x: 1440, z: -760, radius: 240 },
    { id: 'tp_baner', name: 'Baner Balewadi Tech Park', marathiName: 'बाणेर आयटी पार्क', x: -1380, z: -560, radius: 230 },
    { id: 'tp_shivajinagar', name: 'Shivajinagar Infotech Park', marathiName: 'शिवाजीनगर आयटी पार्क', x: -240, z: -1380, radius: 250 },
    { id: 'tp_deccan', name: 'Deccan Corporate Plaza', marathiName: 'डेक्कन टेक पार्क', x: 960, z: 860, radius: 210 }
  ];

  const towers = [];
  const traditionalWadas = [];

  // A. OLD CITY TRADITIONAL PUNE WADA BUILDINGS (dense traditional 2-4 floor Wadas around center hill!)
  const wadaStep = 50;
  for (let x = -1120; x <= 1140; x += wadaStep) {
    for (let z = -1140; z <= 1020; z += wadaStep) {
      const jx = x + (rand() - 0.5) * 14;
      const jz = z + (rand() - 0.5) * 14;
      if (!pointInPolygon(jx, jz, oldCityPoly)) continue;
      // Keep Parvati Hill peak & slopes completely clear for the temple & hill woods!
      if (Math.hypot(jx - 0, jz - -40) < 355) continue;
      if (minDistToEdges(jx, jz, edgeSamples) < 18.5) continue;
      if (rand() > 0.64) continue;

      const floors = 2 + Math.floor(rand() * 3); // 2 to 4 stories traditional Pune Wada!
      const w = 12.5 + rand() * 7.5;
      const d = 11.5 + rand() * 7.0;
      const rotY = (Math.floor(rand() * 4) * Math.PI) / 2 + (rand() - 0.5) * 0.08;
      traditionalWadas.push({
        x: Math.round(jx * 10) / 10,
        z: Math.round(jz * 10) / 10,
        w: Math.round(w * 10) / 10,
        d: Math.round(d * 10) / 10,
        floors,
        floorH: 3.25,
        rotY: Math.round(rotY * 1000) / 1000,
        wallPaletteIdx: Math.floor(rand() * 4),
        roofPaletteIdx: rand() < 0.82 ? 0 : 1,
        hasBalcony: rand() < 0.85,
        hasShopfront: rand() < 0.58
      });
    }
  }

  // B. OUTER MODERN PUNE HIGH-RISE TOWERS (Residential with Compound Borders + Official Commercial in Tech Parks!)
  const modernStep = 80;
  for (let x = -1580; x <= 1660; x += modernStep) {
    for (let z = -1560; z <= 1580; z += modernStep) {
      const jx = x + (rand() - 0.5) * 20;
      const jz = z + (rand() - 0.5) * 20;

      // Strictly OUTSIDE Old City! (Old City has ONLY traditional Wadas!)
      if (pointInPolygon(jx, jz, oldCityPoly)) continue;
      if (minDistToEdges(jx, jz, edgeSamples) < 30) continue;

      // Clear of Sahyadri Heights society compound + sunrise East view corridor!
      if (jx > home.x - 86 && jx < home.x + 102 && jz > home.z - 20 && jz < home.z + 150) continue;
      if (Math.hypot(jx - cafe1.x, jz - cafe1.z) < 120) continue;
      if (Math.hypot(jx - cafe2.x, jz - cafe2.z) < 130) continue;
      if (landmarks.some((lm) => Math.hypot(jx - lm.x, jz - lm.z) < 88)) continue;
      // Keep western mountain slopes & NW waterfall canyon clear of skyscrapers
      if (jx < -1340 && jz < -680) continue;
      if (jx < -1440 && jz > -320 && jz < 360) continue;
      if (Math.hypot(jx - -1740, jz - -1580) < 420) continue;

      const nearTechSeed = techParkSeeds.find((tp) => Math.hypot(jx - tp.x, jz - tp.z) <= tp.radius);
      const keepProb = nearTechSeed ? 0.78 : 0.44;
      if (rand() > keepProb) continue;

      // Official/Commercial buildings cluster inside Tech Park zones (and occasional commercial blocks along boulevards)
      const isCommercial = nearTechSeed
        ? rand() < 0.86
        : rand() >= buildingCfg.distribution.residential + 0.14;
      const kind = isCommercial ? 'commercial' : 'residential';
      const minF = isCommercial ? buildingCfg.minFloorsCommercial : buildingCfg.minFloorsResidential;
      const maxF = isCommercial ? buildingCfg.maxFloorsCommercial : buildingCfg.maxFloorsResidential;
      const floors = minF + Math.floor(rand() * Math.max(1, maxF - minF + 1));
      const floorH = isCommercial ? buildingCfg.floorHeightCommercial : buildingCfg.floorHeightResidential;
      const w = isCommercial ? 19 + rand() * 13 : 15.5 + rand() * 11.5;
      const d = isCommercial ? 17 + rand() * 11 : 14.5 + rand() * 10.5;
      const rotY = (Math.floor(rand() * 4) * Math.PI) / 2 + (rand() - 0.5) * 0.05;
      const styleIdx = isCommercial ? 2 + Math.floor(rand() * 2) : Math.floor(rand() * 2);

      towers.push({
        id: `bldg_${towers.length}`,
        kind,
        x: Math.round(jx * 10) / 10,
        z: Math.round(jz * 10) / 10,
        w: Math.round(w * 10) / 10,
        d: Math.round(d * 10) / 10,
        floors,
        floorH,
        stiltH: buildingCfg.groundStiltHeight,
        rotY: Math.round(rotY * 1000) / 1000,
        styleIdx,
        hasBeacon: floors >= 18,
        hasCompoundBorder: kind === 'residential',
        techParkSeedId: isCommercial && nearTechSeed ? nearTechSeed.id : null
      });
    }
  }

  // C. CLUSTER ALL OFFICIAL/COMMERCIAL TOWERS INTO TECH PARK CAMPUSES (Connected Components <= 165m)!
  const comTowers = towers.filter((t) => t.kind === 'commercial');
  const visited = new Set();
  const techParks = [];
  const defaultNames = [
    ['Sahyadri IT Park', 'सह्याद्री आयटी पार्क'],
    ['Pune Infotech Campus', 'पुणे आयटी कॅम्पस'],
    ['Deccan Cyber Tower Hub', 'डेक्कन सायबर हब'],
    ['Hinjewadi West Tech Park', 'हिंजवडी टेक पार्क'],
    ['Viman Tech Corridor', 'विमाननगर आयटी पार्क']
  ];

  for (let i = 0; i < comTowers.length; i++) {
    if (visited.has(i)) continue;
    const queue = [i];
    visited.add(i);
    const members = [];
    while (queue.length) {
      const cur = queue.shift();
      members.push(comTowers[cur]);
      for (let j = 0; j < comTowers.length; j++) {
        if (visited.has(j)) continue;
        const dist = Math.hypot(comTowers[cur].x - comTowers[j].x, comTowers[cur].z - comTowers[j].z);
        if (dist <= 165) {
          visited.add(j);
          queue.push(j);
        }
      }
    }
    if (members.length < 2) continue; // Only clusters of >= 2 official buildings get a full Tech Park campus!

    // Sub-cluster strictly by block (don't connect two commercial buildings separated by a road!)
    const crossesRoad = (a, b) => {
      for (let t = 0.15; t <= 0.85; t += 0.14) {
        const px = a.x + (b.x - a.x) * t;
        const pz = a.z + (b.z - a.z) * t;
        if (minDistToEdges(px, pz, edgeSamples) < 16) return true;
      }
      return false;
    };
    const subVisited = new Set();
    const blocks = [];
    for (let a = 0; a < members.length; a++) {
      if (subVisited.has(a)) continue;
      const q = [a];
      subVisited.add(a);
      const blk = [];
      while (q.length) {
        const u = q.shift();
        blk.push(members[u]);
        for (let v = 0; v < members.length; v++) {
          if (subVisited.has(v)) continue;
          if (Math.hypot(members[u].x - members[v].x, members[u].z - members[v].z) <= 165 && !crossesRoad(members[u], members[v])) {
            subVisited.add(v);
            q.push(v);
          }
        }
      }
      if (blk.length >= 2) blocks.push(blk);
    }

    for (const blk of blocks) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const m of blk) {
        const r = Math.hypot(m.w, m.d) * 0.5 + 6.5;
        if (m.x - r < minX) minX = m.x - r;
        if (m.x + r > maxX) maxX = m.x + r;
        if (m.z - r < minZ) minZ = m.z - r;
        if (m.z + r > maxZ) maxZ = m.z + r;
      }
      const cx = (minX + maxX) * 0.5;
      const cz = (minZ + maxZ) * 0.5;
      let seedMatch = techParkSeeds.find((s) => blk.some((m) => m.techParkSeedId === s.id));
      if (!seedMatch) {
        const fallback = defaultNames[techParks.length % defaultNames.length];
        seedMatch = { id: `tp_auto_${techParks.length}`, name: fallback[0], marathiName: fallback[1] };
      }
      const tpId = `tech_park_${techParks.length}`;
      for (const m of blk) m.techParkId = tpId;

      techParks.push({
        id: tpId,
        name: seedMatch.name,
        marathiName: seedMatch.marathiName,
        centerX: Math.round(cx * 10) / 10,
        centerZ: Math.round(cz * 10) / 10,
        minX: Math.round(minX * 10) / 10,
        maxX: Math.round(maxX * 10) / 10,
        minZ: Math.round(minZ * 10) / 10,
        maxZ: Math.round(maxZ * 10) / 10,
        buildingIds: blk.map((m) => m.id),
        buildingCount: blk.length
      });
    }
  }

  return { towers, traditionalWadas, techParks };
}

// ---------- 5. BUS ROUTE GRAPH OPTIMIZER (STATIC LOADER) ----------
// Solves:
//   - City Buses (PMPML):
//     1) Every point in Pune city is within <= 500 m walk of a City Bus stop
//     2) City Bus + <= 500 m walk transfer graph is 100% connected (NO two city points unreachable!)
//     3) Every City Bus route length strictly <= 1,500 m (1.5 km)
//     4) Minimizes total number of City Buses AND total turning angles
//   - Express Buses (MSRTC):
//     1) Every consecutive Express stop spacing strictly >= 1,000 m (1.0 km)
//     2) Connects outskirts (Lonavala, Waterfall, Hilltop, East/North/South hubs) over long distances
//   - Strictly numeric-only route numbers ("1", "2", ..., "101", "102", ...)
function solveBusNetworkOptimization(neighborhoods, edgeMetaById) {
  // Build road graph adjacency for city roads (non-highway, non-tunnel, non-lonavala)
  const cityEdges = MAP_EDGES.filter(
    (e) =>
      e.style !== 'highway' &&
      e.style !== 'tunnel' &&
      e.style !== 'village_highway' &&
      e.style !== 'village_lane'
  );
  const allEdges = MAP_EDGES;

  const adjCity = {};
  const adjAll = {};
  for (const id of Object.keys(MAP_NODES)) {
    adjCity[id] = [];
    adjAll[id] = [];
  }
  for (const e of allEdges) {
    const info = edgeMetaById[e.id];
    const entryF = { to: e.to, edge: e, forward: true, length: info.length, pts: info.pts };
    const entryR = { to: e.from, edge: e, forward: false, length: info.length, pts: [...info.pts].reverse() };
    adjAll[e.from].push(entryF);
    adjAll[e.to].push(entryR);
    if (cityEdges.includes(e)) {
      adjCity[e.from].push(entryF);
      adjCity[e.to].push(entryR);
    }
  }

  // Compute sidewalk bus stop position neatly beside a node's best incident edge
  const makeSidewalkStop = (stopId, nodeId, preferredEdgeId, name, marathiName, kind = 'city') => {
    const nd = MAP_NODES[nodeId];
    const links = adjAll[nodeId] || [];
    let chosen = links.find((l) => l.edge.id === preferredEdgeId) || links[0];
    const pts = chosen.pts;
    // Place stop ~26m along outgoing edge cleanly on the left Indian sidewalk (away from junction apron!)
    const targetS = Math.min(chosen.length * 0.25, 30);
    let idx = 1;
    let accum = 0;
    for (let i = 1; i < pts.length; i++) {
      accum += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      idx = i;
      if (accum >= targetS) break;
    }
    const pA = pts[Math.max(0, idx - 1)];
    const pB = pts[Math.min(pts.length - 1, idx + 1)];
    const tx = pB.x - pA.x;
    const tz = pB.z - pA.z;
    const tLen = Math.hypot(tx, tz) || 1;
    const fx = tx / tLen;
    const fz = tz / tLen;
    // Left-hand Indian travel curb is (-right) = (fz, -fx) in XZ (+X East, +Z South)
    const leftX = fz;
    const leftZ = -fx;
    const latOffset = chosen.edge.width * 0.5 + 1.45;
    const sx = pts[idx].x + leftX * latOffset;
    const sz = pts[idx].z + leftZ * latOffset;
    const sy = pts[idx].y;
    const shelterYaw = Math.atan2(-leftX, -leftZ); // Shelter front faces directly toward the road!

    return {
      id: stopId,
      nodeId,
      edgeId: chosen.edge.id,
      kind,
      name: name || nd.shortLabel || nd.name || nodeId,
      marathiName: marathiName || nd.marathiName || '',
      x: Math.round(sx * 10) / 10,
      y: Math.round(sy * 100) / 100,
      z: Math.round(sz * 10) / 10,
      nodeX: nd.x,
      nodeZ: nd.z,
      roadYaw: Math.round(Math.atan2(fx, fz) * 1000) / 1000,
      shelterYaw: Math.round(shelterYaw * 1000) / 1000,
      routeNumbers: []
    };
  };

  // Sample Pune city coverage points (every 140m inside all Pune non-Lonavala urban neighborhoods & along every city road!)
  const puneNeighborhoods = neighborhoods.filter((n) => n.id !== 'lonavala_valley' && n.id !== 'tamhini_ghat');
  const cityRoadOnlyEdges = cityEdges.filter((e) => !MAP_NODES[e.from]?.isHighwayNode && !MAP_NODES[e.to]?.isHighwayNode);
  const coveragePoints = [];
  for (let x = -1680; x <= 1680; x += 140) {
    for (let z = -1520; z <= 1560; z += 140) {
      if (!puneNeighborhoods.some((nh) => pointInPolygon(x, z, nh.boundary))) continue;
      // Include every accessible city point within 350m of any Pune city road!
      if (minDistToEdges(x, z, cityRoadOnlyEdges.map((e) => edgeMetaById[e.id])) > 350) continue;
      coveragePoints.push({ x, z });
    }
  }
  // Always include every Pune city node & landmark!
  for (const id of Object.keys(MAP_NODES)) {
    const nd = MAP_NODES[id];
    if (nd.isHighwayNode || nd.isLonavala || id === 'waterfall') continue;
    coveragePoints.push({ x: nd.x, z: nd.z, nodeId: id });
  }

  // Candidate city bus stop nodes: all Pune city nodes (excluding highway & lonavala)
  const candidateNodeIds = Object.keys(MAP_NODES).filter((id) => {
    const nd = MAP_NODES[id];
    return !nd.isHighwayNode && !nd.isLonavala && id !== 'waterfall' && adjCity[id].length > 0;
  });

  // Step A: Greedy Minimum Set Cover for <= 500 m walk coverage across 100% of Pune city!
  const uncovered = new Set(coveragePoints.map((_, i) => i));
  const selectedNodeIds = new Set();
  const coverMap = new Map();
  for (const nid of candidateNodeIds) {
    const nd = MAP_NODES[nid];
    const covered = [];
    for (let i = 0; i < coveragePoints.length; i++) {
      if (Math.hypot(coveragePoints[i].x - nd.x, coveragePoints[i].z - nd.z) <= 485) {
        covered.push(i);
      }
    }
    coverMap.set(nid, covered);
  }

  while (uncovered.size > 0) {
    let bestNid = null;
    let bestGain = 0;
    for (const nid of candidateNodeIds) {
      if (selectedNodeIds.has(nid)) continue;
      let gain = 0;
      for (const idx of coverMap.get(nid)) if (uncovered.has(idx)) gain++;
      if (gain > bestGain) {
        bestGain = gain;
        bestNid = nid;
      }
    }
    if (!bestNid || bestGain === 0) break;
    selectedNodeIds.add(bestNid);
    for (const idx of coverMap.get(bestNid)) uncovered.delete(idx);
  }

  // Step B: Enumerate ALL simple road paths with total length <= 1,490 m (strictly <= 1.5 km!)
  // Score every path by minimum turns + maximum covered stops + bridging connectivity!
  const MAX_CITY_ROUTE_M = 1490;
  const candidateRoutes = [];

  const getEdgeDirAtNode = (link, exiting) => {
    const pts = link.pts;
    if (exiting) {
      const a = pts[0], b = pts[Math.min(2, pts.length - 1)];
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      return [(b.x - a.x) / l, (b.z - a.z) / l];
    }
    const a = pts[Math.max(0, pts.length - 3)], b = pts[pts.length - 1];
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return [(b.x - a.x) / l, (b.z - a.z) / l];
  };

  const dfs = (curNode, nodeSeq, edgeSeq, totalLen, totalTurnRad, turnCount, lastDir) => {
    if (edgeSeq.length >= 1) {
      // Canonicalize undirected route signature to avoid duplicate reversed paths
      const fwdKey = nodeSeq.join('>');
      const revKey = [...nodeSeq].reverse().join('>');
      if (fwdKey <= revKey) {
        candidateRoutes.push({
          nodeIds: [...nodeSeq],
          edgeIds: [...edgeSeq],
          lengthMeters: totalLen,
          totalTurnRad,
          turnCount
        });
      }
    }
    if (edgeSeq.length >= 4) return;
    for (const link of adjCity[curNode]) {
      if (nodeSeq.includes(link.to)) continue;
      const nextLen = totalLen + link.length;
      if (nextLen > MAX_CITY_ROUTE_M) continue;
      const outDir = getEdgeDirAtNode(link, true);
      let addedTurnRad = 0;
      let addedTurnCount = 0;
      if (lastDir) {
        const dot = Math.max(-1, Math.min(1, lastDir[0] * outDir[0] + lastDir[1] * outDir[1]));
        addedTurnRad = Math.acos(dot);
        if (addedTurnRad > 0.35) addedTurnCount = 1; // Count turns > ~20 degrees
      }
      const arriveDir = getEdgeDirAtNode(link, false);
      nodeSeq.push(link.to);
      edgeSeq.push(link.edge.id);
      dfs(link.to, nodeSeq, edgeSeq, nextLen, totalTurnRad + addedTurnRad, turnCount + addedTurnCount, arriveDir);
      nodeSeq.pop();
      edgeSeq.pop();
    }
  };

  for (const startId of candidateNodeIds) {
    dfs(startId, [startId], [], 0, 0, 0, null);
  }

  // Greedy Route Optimization:
  // Minimize (# of City Bus Routes) + (Turn Angles) while serving ALL selected stops AND achieving 1 connected graph!
  const servedNodes = new Set();
  const chosenCityRoutes = [];

  // Track connected components across ALL stops served + <= 500 m walk transfer links!
  const computeComponents = (routesList) => {
    const activeNodes = new Set();
    const g = new Map();
    const addEdge = (a, b) => {
      if (!g.has(a)) g.set(a, new Set());
      if (!g.has(b)) g.set(b, new Set());
      g.get(a).add(b);
      g.get(b).add(a);
    };
    for (const r of routesList) {
      for (const n of r.nodeIds) activeNodes.add(n);
      for (let i = 0; i < r.nodeIds.length - 1; i++) addEdge(r.nodeIds[i], r.nodeIds[i + 1]);
    }
    const arr = Array.from(activeNodes);
    for (let i = 0; i < arr.length; i++) {
      for (let j = i + 1; j < arr.length; j++) {
        const a = MAP_NODES[arr[i]], b = MAP_NODES[arr[j]];
        if (Math.hypot(a.x - b.x, a.z - b.z) <= 500) addEdge(arr[i], arr[j]);
      }
    }
    const compOf = new Map();
    let compCount = 0;
    for (const n of arr) {
      if (compOf.has(n)) continue;
      const q = [n];
      compOf.set(n, compCount);
      while (q.length) {
        const u = q.shift();
        for (const v of g.get(u) || []) {
          if (!compOf.has(v)) {
            compOf.set(v, compCount);
            q.push(v);
          }
        }
      }
      compCount++;
    }
    return { compCount, compOf };
  };

  // Phase 1: Cover 100% of required minimum-cover stops with fewest routes & straightest alignments
  while (true) {
    const remainingRequired = Array.from(selectedNodeIds).filter((n) => !servedNodes.has(n));
    const { compCount, compOf } = computeComponents(chosenCityRoutes);
    if (remainingRequired.length === 0 && compCount <= 1) break;

    let bestRoute = null;
    let bestScore = -Infinity;

    for (const cr of candidateRoutes) {
      if (chosenCityRoutes.includes(cr)) continue;
      let newReq = 0;
      let overlapServed = 0;
      const touchedComps = new Set();

      for (const n of cr.nodeIds) {
        if (selectedNodeIds.has(n) && !servedNodes.has(n)) newReq++;
        if (servedNodes.has(n)) overlapServed++;
        if (compOf.has(n)) touchedComps.add(compOf.get(n));
      }
      const mergesComps = Math.max(0, touchedComps.size - 1);

      if (remainingRequired.length > 0 && newReq === 0) continue;
      if (remainingRequired.length === 0 && mergesComps === 0) continue;

      // Objective function: maximize newly covered stops & component merges, strongly penalize turns & sharp bends!
      const score =
        newReq * 120 +
        mergesComps * 180 +
        (overlapServed > 0 ? 22 : 0) + // Encourage direct stop transfers!
        cr.lengthMeters * 0.015 -
        cr.turnCount * 34 -
        cr.totalTurnRad * 26;

      if (score > bestScore) {
        bestScore = score;
        bestRoute = cr;
      }
    }

    if (!bestRoute) break;
    chosenCityRoutes.push(bestRoute);
    for (const n of bestRoute.nodeIds) servedNodes.add(n);
  }

  // Phase 2: Redundant-route pruning pass — strictly minimize total bus count while maintaining 100% cover & 1 component!
  for (let i = chosenCityRoutes.length - 1; i >= 0; i--) {
    const trial = chosenCityRoutes.filter((_, idx) => idx !== i);
    const trialServed = new Set();
    for (const r of trial) for (const n of r.nodeIds) trialServed.add(n);
    const allReqCovered = Array.from(selectedNodeIds).every((n) => trialServed.has(n));
    if (allReqCovered && computeComponents(trial).compCount <= 1) {
      chosenCityRoutes.splice(i, 1);
    }
  }

  // Build final sidewalk Stop objects for all City Bus stops
  const stopsByNodeId = new Map();
  const stops = [];
  const getOrCreateStop = (nodeId, preferredEdgeId, kind = 'city') => {
    if (stopsByNodeId.has(nodeId)) {
      const existing = stopsByNodeId.get(nodeId);
      if (kind === 'express' && existing.kind === 'city') existing.kind = 'both';
      return existing;
    }
    const stop = makeSidewalkStop(`stop_${nodeId}`, nodeId, preferredEdgeId, null, null, kind);
    stopsByNodeId.set(nodeId, stop);
    stops.push(stop);
    return stop;
  };

  // Number City Bus routes strictly NUMERICALLY ONLY: "1", "2", "3", ...
  const cityRoutes = chosenCityRoutes.map((cr, idx) => {
    const routeNumber = String(idx + 1);
    const stopIds = cr.nodeIds.map((nid, i) => {
      const prefEdge = cr.edgeIds[Math.min(i, cr.edgeIds.length - 1)];
      const st = getOrCreateStop(nid, prefEdge, 'city');
      if (!st.routeNumbers.includes(routeNumber)) st.routeNumbers.push(routeNumber);
      return st.id;
    });
    const firstStop = stopsByNodeId.get(cr.nodeIds[0]);
    const lastStop = stopsByNodeId.get(cr.nodeIds[cr.nodeIds.length - 1]);
    return {
      routeNumber,
      type: 'city',
      agency: 'PMPML',
      name: `${firstStop.name} ↔ ${lastStop.name}`,
      marathiName: `${firstStop.marathiName || firstStop.name} ↔ ${lastStop.marathiName || lastStop.name}`,
      nodeIds: cr.nodeIds,
      edgeIds: cr.edgeIds,
      stopIds,
      lengthMeters: Math.round(cr.lengthMeters),
      turnCount: cr.turnCount,
      totalTurnDeg: Math.round((cr.totalTurnRad * 180) / Math.PI),
      frequencyGameMin: 5 + (idx % 4), // 5-8 game minutes
      headwayRealSec: 36 + (idx % 4) * 9, // Scaled 36-63 real seconds!
      stopDwellSec: 5.0
    };
  });

  // Step C: Express Bus Routes (MSRTC Lal Pari / Shivshahi — strictly numeric 101, 102, 103, stop spacing >= 1.0 km!)
  const buildExpressRoute = (routeNumber, fullNodeIds, stopNodeIds, freqGameMin) => {
    const edgeIds = [];
    let totalLen = 0;
    let totalTurnRad = 0;
    let turnCount = 0;
    let lastDir = null;
    const cumAtNode = new Map([[fullNodeIds[0], 0]]);

    for (let i = 0; i < fullNodeIds.length - 1; i++) {
      const u = fullNodeIds[i];
      const v = fullNodeIds[i + 1];
      const link = adjAll[u].find((l) => l.to === v);
      if (!link) throw new Error(`Express route ${routeNumber} missing edge ${u} -> ${v}`);
      edgeIds.push(link.edge.id);
      totalLen += link.length;
      cumAtNode.set(v, totalLen);

      const outDir = getEdgeDirAtNode(link, true);
      if (lastDir) {
        const dot = Math.max(-1, Math.min(1, lastDir[0] * outDir[0] + lastDir[1] * outDir[1]));
        const ang = Math.acos(dot);
        totalTurnRad += ang;
        if (ang > 0.35) turnCount++;
      }
      lastDir = getEdgeDirAtNode(link, false);
    }

    // Verify EVERY consecutive Express stop spacing is strictly >= 1,000 m (1.0 km)!
    const stopSpacingsM = [];
    for (let i = 0; i < stopNodeIds.length - 1; i++) {
      const d = cumAtNode.get(stopNodeIds[i + 1]) - cumAtNode.get(stopNodeIds[i]);
      stopSpacingsM.push(Math.round(d));
      if (d < 1000) {
        throw new Error(`Express route ${routeNumber} stop spacing ${stopNodeIds[i]}->${stopNodeIds[i + 1]} = ${d}m < 1000m!`);
      }
    }

    const stopIds = stopNodeIds.map((nid) => {
      const nIdx = fullNodeIds.indexOf(nid);
      const prefEdge = edgeIds[Math.min(Math.max(0, nIdx), edgeIds.length - 1)];
      const st = getOrCreateStop(nid, prefEdge, 'express');
      if (!st.routeNumbers.includes(routeNumber)) st.routeNumbers.push(routeNumber);
      return st.id;
    });

    const firstStop = stopsByNodeId.get(stopNodeIds[0]);
    const lastStop = stopsByNodeId.get(stopNodeIds[stopNodeIds.length - 1]);
    return {
      routeNumber,
      type: 'express',
      agency: 'MSRTC',
      name: `${firstStop.name} ↔ ${lastStop.name}`,
      marathiName: `${firstStop.marathiName || firstStop.name} ↔ ${lastStop.marathiName || lastStop.name}`,
      nodeIds: fullNodeIds,
      edgeIds,
      stopIds,
      stopNodeIds,
      stopSpacingsM,
      lengthMeters: Math.round(totalLen),
      turnCount,
      totalTurnDeg: Math.round((totalTurnRad * 180) / Math.PI),
      frequencyGameMin: freqGameMin, // 7-10 game minutes
      headwayRealSec: Math.round(freqGameMin * 7), // 49-70 real seconds
      stopDwellSec: 5.0
    };
  };

  const expressRoutes = [
    // Route 101: Sahyadri Heights South -> Kothrud West Expressway -> Sahyadri Tunnel -> Lonavala Village (MSRTC Pune-Lonavala Express!)
    buildExpressRoute(
      '101',
      ['home', 'j_home_sw', 'j_sw', 'j_west_south', 'hw_w_south', 'hw_w_mid', 'hw_w_north', 'lon_tunnel_exit', 'lon_west_entry', 'lonavala'],
      ['home', 'j_west_south', 'hw_w_mid', 'hw_w_north', 'lonavala'],
      8
    ),
    // Route 102: Sahyadri Heights South -> East Tech Expressway -> Glasshouse Botanical Cafe (East IT Corridor Express!)
    buildExpressRoute(
      '102',
      ['home', 'j_home_se', 'j_se', 'hw_south_e', 'hw_se', 'hw_e_mid', 'hw_e_ne', 'j_east_north', 'cafe_opposite'],
      ['home', 'hw_se', 'hw_e_mid', 'cafe_opposite'],
      7
    ),
    // Route 103: Glasshouse Botanical Cafe -> Shivajinagar North -> Sahyadri Waterfall Ghat (North-West Ghat Express!)
    buildExpressRoute(
      '103',
      ['cafe_opposite', 'j_north_e', 'j_north', 'j_north_w', 'j_nw', 'j_ghat_mid', 'waterfall'],
      ['cafe_opposite', 'j_north', 'waterfall'],
      9
    )
  ];

  // Build explicit Bus Transit + Walk Transfer Graph edges
  const graphEdges = [];
  const allRoutes = [...cityRoutes, ...expressRoutes];
  for (const r of allRoutes) {
    for (let i = 0; i < r.stopIds.length - 1; i++) {
      const a = stops.find((s) => s.id === r.stopIds[i]);
      const b = stops.find((s) => s.id === r.stopIds[i + 1]);
      graphEdges.push({
        from: a.id,
        to: b.id,
        mode: r.type,
        routeNumber: r.routeNumber,
        distanceMeters: Math.round(Math.hypot(b.x - a.x, b.z - a.z))
      });
    }
  }
  // Walk transfer edges (<= 500 m between distinct stops)
  for (let i = 0; i < stops.length; i++) {
    for (let j = i + 1; j < stops.length; j++) {
      const d = Math.hypot(stops[i].x - stops[j].x, stops[i].z - stops[j].z);
      if (d <= 500) {
        graphEdges.push({
          from: stops[i].id,
          to: stops[j].id,
          mode: 'walk_transfer',
          distanceMeters: Math.round(d)
        });
      }
    }
  }

  // ---------- FORMAL VERIFICATION OF EVERY OPTIMIZATION CONSTRAINT ----------
  let maxWalkToCityBusM = 0;
  let worstPt = null;
  const cityStops = stops.filter((s) => s.kind === 'city' || s.kind === 'both');
  for (const pt of coveragePoints) {
    let best = Infinity;
    for (const st of cityStops) {
      const d = Math.hypot(pt.x - st.nodeX, pt.z - st.nodeZ);
      if (d < best) best = d;
    }
    if (best > maxWalkToCityBusM) {
      maxWalkToCityBusM = best;
      worstPt = pt;
    }
  }
  if (worstPt) console.log('Worst walk point:', worstPt, 'dist=', Math.round(maxWalkToCityBusM), 'm');

  const finalComp = computeComponents(chosenCityRoutes);
  const maxCityRouteM = Math.max(...cityRoutes.map((r) => r.lengthMeters));
  const minExpressSpacingM = Math.min(...expressRoutes.flatMap((r) => r.stopSpacingsM));
  const allNumericOnly = allRoutes.every((r) => /^\d+$/.test(r.routeNumber));
  const totalCityTurns = cityRoutes.reduce((s, r) => s + r.turnCount, 0);

  const report = {
    verified:
      maxWalkToCityBusM <= 500 &&
      finalComp.compCount === 1 &&
      maxCityRouteM <= 1500 &&
      minExpressSpacingM >= 1000 &&
      allNumericOnly,
    cityCoverageSampleCount: coveragePoints.length,
    maxWalkToCityBusMeters: Math.round(maxWalkToCityBusM),
    cityGraphConnectedComponents: finalComp.compCount,
    cityBusRouteCount: cityRoutes.length,
    expressBusRouteCount: expressRoutes.length,
    totalStops: stops.length,
    cityStopsCount: cityStops.length,
    maxCityRouteLengthMeters: maxCityRouteM,
    minExpressStopSpacingMeters: minExpressSpacingM,
    totalCityTurns,
    avgTurnsPerCityRoute: Number((totalCityTurns / Math.max(1, cityRoutes.length)).toFixed(2)),
    allRouteNumbersNumericOnly: allNumericOnly
  };

  if (!report.verified) {
    console.error('BUS OPTIMIZATION FAILED VERIFICATION:', report);
    process.exit(1);
  }

  return {
    stops,
    routes: allRoutes,
    graphEdges,
    optimizationReport: report
  };
}

// ---------- RUN COMPILATION ----------
function compile() {
  const yamlText = fs.readFileSync(YAML_PATH, 'utf8');
  const buildingCfg = parseBuildingYaml(yamlText);
  const neighborhoods = buildNeighborhoods();

  const edgeMetaById = {};
  const edgeSamples = [];
  for (const e of MAP_EDGES) {
    const sampled = sampleEdgeGeometry(e, MAP_NODES);
    edgeMetaById[e.id] = sampled;
    edgeSamples.push(sampled);
  }

  const { towers, traditionalWadas, techParks } = precompileBuildingsAndTechParks(
    neighborhoods,
    edgeSamples,
    buildingCfg
  );

  const busGraph = solveBusNetworkOptimization(neighborhoods, edgeMetaById);

  const compiled = {
    version: 2,
    loaderType: 'static_precompiled',
    compiledAt: new Date().toISOString(),
    worldHalfSize: WORLD_HALF_SIZE,
    worldBounds: WORLD_BOUNDS,
    lonavalaLakes: LONAVALA_LAKES,
    nodes: MAP_NODES,
    edges: MAP_EDGES,
    parkingLots: PARKING_LOT_SPECS,
    neighborhoods,
    buildings: {
      config: buildingCfg,
      towers,
      traditionalWadas,
      techParks
    },
    busGraph
  };

  fs.writeFileSync(OUT_PATH, JSON.stringify(compiled));
  const kb = (fs.statSync(OUT_PATH).size / 1024).toFixed(1);
  console.log(`Compiled static world -> ${OUT_PATH} (${kb} KB)`);
  console.log('Neighborhoods:', neighborhoods.length, '| Old City boundary edges:', neighborhoods[0].segmentLengthsM.join(', '), 'm');
  console.log(
    'Buildings:',
    `Residential=${towers.filter((t) => t.kind === 'residential').length},`,
    `Commercial=${towers.filter((t) => t.kind === 'commercial').length},`,
    `TechParks=${techParks.length},`,
    `OldCityWadas=${traditionalWadas.length}`
  );
  console.log('Bus Optimization Report:', JSON.stringify(busGraph.optimizationReport, null, 2));
  console.log('City Routes:', busGraph.routes.filter((r) => r.type === 'city').map((r) => `#${r.routeNumber} (${r.lengthMeters}m, ${r.turnCount} turns): ${r.nodeIds.join(' -> ')}`).join('\n  '));
  console.log('Express Routes:', busGraph.routes.filter((r) => r.type === 'express').map((r) => `#${r.routeNumber} (${r.lengthMeters}m, spacings=[${r.stopSpacingsM.join(',')}]m): ${r.stopNodeIds.join(' -> ')}`).join('\n  '));
}

compile();
