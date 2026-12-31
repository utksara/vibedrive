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
const STATIC_BIN_DIR = path.join(ROOT, 'public', 'static');
const HEIGHTFIELD_BIN_PATH = path.join(STATIC_BIN_DIR, 'heightfield.bin');
const TERRAIN_BIN_PATH = path.join(STATIC_BIN_DIR, 'terrain_scatter.bin');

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

  // === OLD TOWN CORE (COMPACT HALF-RADIUS PETH NARROW CAR-FREE STREETS — City Buses & Walkers Only!) ===
  oc_s: { id: 'oc_s', x: 0, y: 0, z: 420, isOldCity: true, name: 'Swargate Peth Gate', marathiName: 'स्वारगेट पेठ द्वार' },
  oc_sw: { id: 'oc_sw', x: -380, y: 0, z: 320, isOldCity: true, name: 'Sadashiv Peth', marathiName: 'सदाशिव पेठ' },
  oc_w: { id: 'oc_w', x: -460, y: 0, z: -40, isOldCity: true, name: 'Narayan Peth', marathiName: 'नारायण पेठ' },
  oc_nw: { id: 'oc_nw', x: -370, y: 0, z: -410, isOldCity: true, name: 'Shaniwar Wada', marathiName: 'शनिवार वाडा' },
  oc_n: { id: 'oc_n', x: 0, y: 0, z: -490, isOldCity: true, name: 'Kasba Peth', marathiName: 'कसबा पेठ' },
  oc_ne: { id: 'oc_ne', x: 390, y: 0, z: -410, isOldCity: true, name: 'Somwar Peth', marathiName: 'सोमवार पेठ' },
  oc_e: { id: 'oc_e', x: 480, y: 0, z: -40, isOldCity: true, name: 'Laxmi Road', marathiName: 'लक्ष्मी रोड' },
  oc_se: { id: 'oc_se', x: 400, y: 0, z: 320, isOldCity: true, name: 'Shukrawar Peth', marathiName: 'शुक्रवार पेठ' },

  // === OLD-NEW TRANSITION ZONE CARDINAL GATEWAYS (Private Cars Allowed + Dedicated Entry Parking Lots!) ===
  tr_s: { id: 'tr_s', x: 0, y: 0, z: 740, isTransition: true, name: 'Tilak Road Transition Gate', marathiName: 'टिळक रोड पेठ प्रवेश' },
  tr_n: { id: 'tr_n', x: 0, y: 0, z: -830, isTransition: true, name: 'Kasba North Transition Gate', marathiName: 'कसबा उत्तर प्रवेश' },
  tr_w: { id: 'tr_w', x: -820, y: 0, z: -120, isTransition: true, name: 'Deccan West Transition Gate', marathiName: 'डेक्कन पश्चिम प्रवेश' },
  tr_e: { id: 'tr_e', x: 860, y: 0, z: -80, isTransition: true, name: 'Camp East Transition Gate', marathiName: 'कॅम्प पूर्व प्रवेश' },

  // === PARVATI HILL (CENTER HILL) ACCESS JUNCTIONS (Private Cars Allowed to Hill!) ===
  j_tekdi_west: { id: 'j_tekdi_west', x: -230, y: 18, z: 80, name: 'Parvati West Foothill', marathiName: 'पर्वती पश्चिम पायथा' },
  j_tekdi_east: { id: 'j_tekdi_east', x: 230, y: 16, z: -120, name: 'Parvati East Overlook', marathiName: 'पर्वती पूर्व मार्ग' },

  // === OUTER MODERN PUNE RING JUNCTIONS & HERITAGE ROUNDABOUTS ===
  deccan_cyber_hub: { id: 'deccan_cyber_hub', x: 0, y: 0, z: 1405, name: 'Deccan Cyber Park', marathiName: 'डेक्कन सायबर पार्क' },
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
  { id: 'e_home_dch', name: 'Sahyadri Society Boulevard', from: 'home', to: 'deccan_cyber_hub', style: 'pune_corridor', width: 18, median: true },
  { id: 'e_dch_south', name: 'Deccan Cyber Park Road', from: 'deccan_cyber_hub', to: 'j_south', style: 'pune_corridor', width: 18, median: true },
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
  { id: 'e_south_trs', name: 'Tilak Road · South Peth Entry', from: 'j_south', to: 'tr_s', style: 'pune_corridor', width: 16, median: true, allowPrivateCars: true },
  { id: 'e_trs_ocs', name: 'Parvati Peth Approach Road', from: 'tr_s', to: 'oc_s', style: 'pune_corridor', width: 14, median: false, allowPrivateCars: true },
  { id: 'e_ocs_tw', name: 'Parvati Foothill Road', from: 'oc_s', to: 'j_tekdi_west', style: 'tekdi_climb', width: 14, median: false, allowPrivateCars: true },
  { id: 'e_tw_hill', name: 'Parvati Temple Climb (West)', from: 'j_tekdi_west', to: 'local_hill', style: 'tekdi_climb', width: 14, median: false, allowPrivateCars: true },
  { id: 'e_hill_te', name: 'Parvati Temple Climb (East)', from: 'local_hill', to: 'j_tekdi_east', style: 'tekdi_climb', width: 14, median: false, allowPrivateCars: true },
  { id: 'e_te_ocs', name: 'Parvati Foothill East Road', from: 'j_tekdi_east', to: 'oc_s', style: 'tekdi_climb', width: 14, median: false, allowPrivateCars: true },

  // === TRANSITION ZONE CAR-ALLOWED APPROACH ROADS TO OLD TOWN ENTRY PARKING ===
  { id: 'e_north_trn', name: 'Shivaji Road · North Peth Entry', from: 'j_north', to: 'tr_n', style: 'pune_corridor', width: 16, median: true, allowPrivateCars: true },
  { id: 'e_wm_trw', name: 'Karve-Deccan · West Peth Entry', from: 'j_west_mid', to: 'tr_w', style: 'pune_corridor', width: 16, median: true, allowPrivateCars: true },
  { id: 'e_em_tre', name: 'Laxmi Road · East Peth Entry', from: 'j_east_mid', to: 'tr_e', style: 'pune_corridor', width: 16, median: true, allowPrivateCars: true },

  // === OLD TOWN NARROW 7.2m TRADITIONAL PETH STREETS (NO OUTSIDE CARS — CITY BUSES & WALKERS ONLY!) ===
  { id: 'oc_ring_s_sw', from: 'oc_s', to: 'oc_sw', style: 'old_city_lane', width: 7.2, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_ring_sw_w', from: 'oc_sw', to: 'oc_w', style: 'old_city_lane', width: 7.2, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_ring_w_nw', from: 'oc_w', to: 'oc_nw', style: 'old_city_lane', width: 7.2, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_ring_nw_n', from: 'oc_nw', to: 'oc_n', style: 'old_city_lane', width: 7.2, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_ring_n_ne', from: 'oc_n', to: 'oc_ne', style: 'old_city_lane', width: 7.2, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_ring_ne_e', from: 'oc_ne', to: 'oc_e', style: 'old_city_lane', width: 7.2, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_ring_e_se', from: 'oc_e', to: 'oc_se', style: 'old_city_lane', width: 7.2, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_ring_se_s', from: 'oc_se', to: 'oc_s', style: 'old_city_lane', width: 7.2, median: false, oldCityRestricted: true, allowPrivateCars: false },

  // === OLD TOWN BUS & WALKER GATEWAYS (NARROW 7.2m CAR-FREE ENTRIES FROM TRANSITION & OUTER RING) ===
  { id: 'oc_link_sw', from: 'oc_sw', to: 'j_west_south', style: 'old_city_lane', width: 7.2, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_link_w', from: 'oc_w', to: 'tr_w', style: 'old_city_lane', width: 7.2, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_link_nw', from: 'oc_nw', to: 'j_nw', style: 'old_city_lane', width: 7.2, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_link_n', from: 'oc_n', to: 'tr_n', style: 'old_city_lane', width: 7.2, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_link_ne', from: 'oc_ne', to: 'j_east_north', style: 'old_city_lane', width: 7.2, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_link_e', from: 'oc_e', to: 'tr_e', style: 'old_city_lane', width: 7.2, median: false, oldCityRestricted: true, allowPrivateCars: false },
  { id: 'oc_link_se', from: 'oc_se', to: 'cafe_nearby', style: 'old_city_lane', width: 7.2, median: false, oldCityRestricted: true, allowPrivateCars: false },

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
  { id: 'lonavala', label: 'LONAVALA PARKING', x: -2232, y: 30, z: -3155, yaw: -Math.PI * 0.5, width: 20.5, depth: 13.5, bayCount: 5, occupiedBays: [0, 4] },
  // 4 Large Multi-Bay Old Town Entry Parking Lots inside the Transition Zone from ALL 4 Cardinal Directions!
  { id: 'old_town_park_s', label: 'OLD TOWN SOUTH PARKING', marathiName: 'जुने पुणे दक्षिण पार्किंग', isTransitionParking: true, x: 34, y: 0, z: 740, yaw: Math.PI * 0.5, width: 28.0, depth: 14.0, bayCount: 7, occupiedBays: [0, 6] },
  { id: 'old_town_park_n', label: 'OLD TOWN NORTH PARKING', marathiName: 'जुने पुणे उत्तर पार्किंग', isTransitionParking: true, x: 34, y: 0, z: -830, yaw: Math.PI * 0.5, width: 28.0, depth: 14.0, bayCount: 7, occupiedBays: [0, 6] },
  { id: 'old_town_park_w', label: 'OLD TOWN WEST PARKING', marathiName: 'जुने पुणे पश्चिम पार्किंग', isTransitionParking: true, x: -820, y: 0, z: -158, yaw: Math.PI, width: 28.0, depth: 14.0, bayCount: 7, occupiedBays: [0, 6] },
  { id: 'old_town_park_e', label: 'OLD TOWN EAST PARKING', marathiName: 'जुने पुणे पूर्व पार्किंग', isTransitionParking: true, x: 860, y: 0, z: -118, yaw: Math.PI, width: 28.0, depth: 14.0, bayCount: 7, occupiedBays: [0, 6] }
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
      name: 'Old Town · Pune Peths',
      marathiName: 'जुने पुणे · गावठाण पेठा',
      zoneType: 'old_city',
      allowPrivateCars: false,
      color: 'rgba(218, 134, 78, 0.25)',
      strokeColor: 'rgba(235, 162, 102, 0.72)',
      center: { x: 0, z: -40 },
      // Compact half-radius (~535 m) non-circular Old Town core tightly hugging Parvati Hill!
      radialFn: (th) =>
        535 +
        68 * Math.cos(th - 0.18) -
        44 * Math.cos(2 * th + 0.55) +
        36 * Math.sin(3 * th - 0.45) -
        20 * Math.cos(4 * th + 0.2)
    },
    {
      id: 'old_new_transition',
      name: 'Peth–Deccan Transition Ring',
      marathiName: 'पेठ–डेक्कन संक्रमण क्षेत्र',
      zoneType: 'transition',
      allowPrivateCars: true,
      color: 'rgba(186, 164, 112, 0.14)',
      strokeColor: 'rgba(214, 192, 138, 0.46)',
      center: { x: 0, z: -40 },
      // Outer transition zone (~535 m to ~1,010 m) mixing Wadas, 2-3F Indian buildings & modern mid-rise + Old Town entry parking!
      radialFn: (th) =>
        1005 +
        135 * Math.cos(th - 0.18) -
        88 * Math.cos(2 * th + 0.55) +
        68 * Math.sin(3 * th - 0.45) -
        38 * Math.cos(4 * th + 0.2)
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

function parseWadaStylesYaml(yamlText) {
  const styles = [];
  let inWada = false;
  let cur = null;
  for (const raw of yamlText.split(/\r?\n/)) {
    const st = raw.trim();
    if (!st || st.startsWith('#')) continue;
    const ind = raw.search(/\S/);
    if (ind === 0) {
      inWada = st.toLowerCase().startsWith('wada_styles:');
      continue;
    }
    if (!inWada) continue;
    if (st.startsWith('- ')) {
      cur = {};
      styles.push(cur);
      const rest = st.slice(2).trim();
      const m = rest.match(/^([a-zA-Z0-9_]+)\s*:\s*(.*)$/);
      if (m) cur[m[1]] = m[2].replace(/^["']|["']$/g, '');
      continue;
    }
    if (!cur) continue;
    const m = st.match(/^([a-zA-Z0-9_]+)\s*:\s*(.*)$/);
    if (m) {
      const val = m[2].trim().replace(/^["']|["']$/g, '');
      cur[m[1]] = val === 'true' ? true : val === 'false' ? false : val;
    }
  }
  return styles;
}

function precompileBuildingsAndTechParks(neighborhoods, edgeSamples, buildingCfg, wadaStyles) {
  const rand = mulberry32(411038);
  const oldCityPoly = neighborhoods.find((n) => n.id === 'old_city').boundary;
  const transPoly = neighborhoods.find((n) => n.id === 'old_new_transition').boundary;
  const landmarks = Object.values(MAP_NODES).filter((n) => n.landmark);
  const home = MAP_NODES.home;
  const cafe1 = MAP_NODES.cafe_nearby;
  const cafe2 = MAP_NODES.cafe_opposite;

  const isNearParkingLot = (x, z, pad = 16) =>
    PARKING_LOT_SPECS.some((lot) => Math.hypot(x - lot.x, z - lot.z) < Math.max(lot.width, lot.depth) * 0.65 + pad);

  const techParkSeeds = [
    { id: 'tp_magarpatta', name: 'Magarpatta Cyber Park', marathiName: 'मगरपट्टा आयटी पार्क', x: 1460, z: -180, radius: 260 },
    { id: 'tp_kharadi', name: 'Kharadi EON Tech Hub', marathiName: 'खराडी आयटी हब', x: 1440, z: -760, radius: 240 },
    { id: 'tp_baner', name: 'Baner Balewadi Tech Park', marathiName: 'बाणेर आयटी पार्क', x: -1380, z: -560, radius: 230 },
    { id: 'tp_shivajinagar', name: 'Shivajinagar Infotech Park', marathiName: 'शिवाजीनगर आयटी पार्क', x: -240, z: -1380, radius: 250 },
    { id: 'tp_deccan', name: 'Deccan Corporate Plaza', marathiName: 'डेक्कन टेक पार्क', x: 960, z: 860, radius: 210 }
  ];

  const towers = [];
  const traditionalWadas = [];
  const wadaCountStyles = Math.max(1, wadaStyles.length);

  // A. COMPACT OLD TOWN CORE (~535 m radius): Dense shoulder-to-shoulder packing (24 m grid!)
  //    Mixing ~55% diverse Traditional Pune Wadas (5 real styles from items_list.yaml) + ~45% 2–3 Floor Indian City Buildings!
  const oldStep = 24;
  for (let x = -640; x <= 640; x += oldStep) {
    for (let z = -660; z <= 580; z += oldStep) {
      const jx = x + (rand() - 0.5) * 4.5;
      const jz = z + (rand() - 0.5) * 4.5;
      if (!pointInPolygon(jx, jz, oldCityPoly)) continue;
      // Keep Parvati Hill peak & slopes clear for temple & woods
      if (Math.hypot(jx - 0, jz - -40) < 315) continue;
      if (minDistToEdges(jx, jz, edgeSamples) < 11.2) continue;
      if (isNearParkingLot(jx, jz, 12)) continue;
      if (rand() > 0.84) continue;

      const isIndianLowrise = rand() < 0.45;
      const floors = isIndianLowrise ? 2 + Math.floor(rand() * 2) : 2 + Math.floor(rand() * 2); // 2-3 floors dense Peth scale!
      const w = 11.5 + rand() * 5.2;
      const d = 10.5 + rand() * 4.8;
      const rotY = (Math.floor(rand() * 4) * Math.PI) / 2 + (rand() - 0.5) * 0.05;
      const styleIdx = isIndianLowrise ? Math.floor(rand() * 3) : Math.floor(rand() * wadaCountStyles);
      const ws = !isIndianLowrise ? wadaStyles[styleIdx] : null;
      traditionalWadas.push({
        buildingType: isIndianLowrise ? 'indian_lowrise' : 'wada',
        wadaStyleId: ws ? ws.id : `indian_lowrise_${styleIdx}`,
        x: Math.round(jx * 10) / 10,
        z: Math.round(jz * 10) / 10,
        w: Math.round(w * 10) / 10,
        d: Math.round(d * 10) / 10,
        floors,
        floorH: isIndianLowrise ? 3.15 : 3.3,
        rotY: Math.round(rotY * 1000) / 1000,
        wallPaletteIdx: styleIdx,
        roofStyle: isIndianLowrise ? 'flat_parapet' : (ws?.roof_style || 'mangalore_red'),
        roofPaletteIdx: ws?.roof_style === 'slate_hip' ? 1 : 0,
        hasBalcony: isIndianLowrise ? rand() < 0.72 : (ws ? Boolean(ws.has_carved_balcony) : rand() < 0.8),
        hasShopfront: rand() < 0.65,
        hasWaterTank: isIndianLowrise && rand() < 0.7
      });
    }
  }

  // B. OLD–NEW TRANSITION RING (~535 m to ~1,010 m): Authentic mixture of Traditional Wadas, 2–3F Indian Buildings & Mid-Rise Modern Towers!
  const transStep = 44;
  for (let x = -1140; x <= 1160; x += transStep) {
    for (let z = -1160; z <= 1040; z += transStep) {
      const jx = x + (rand() - 0.5) * 10;
      const jz = z + (rand() - 0.5) * 10;
      if (pointInPolygon(jx, jz, oldCityPoly)) continue;
      if (!pointInPolygon(jx, jz, transPoly)) continue;
      if (minDistToEdges(jx, jz, edgeSamples) < 22) continue;
      if (isNearParkingLot(jx, jz, 20)) continue;
      if (rand() > 0.66) continue;

      const roll = rand();
      if (roll < 0.66) {
        // Wada (35%) or 2–3F Indian City Building (31%)
        const isIndianLowrise = roll >= 0.35;
        const floors = 2 + Math.floor(rand() * 2);
        const w = 12.5 + rand() * 5.8;
        const d = 11.5 + rand() * 5.2;
        const rotY = (Math.floor(rand() * 4) * Math.PI) / 2 + (rand() - 0.5) * 0.06;
        const styleIdx = isIndianLowrise ? Math.floor(rand() * 3) : Math.floor(rand() * wadaCountStyles);
        const ws = !isIndianLowrise ? wadaStyles[styleIdx] : null;
        traditionalWadas.push({
          buildingType: isIndianLowrise ? 'indian_lowrise' : 'wada',
          wadaStyleId: ws ? ws.id : `indian_lowrise_${styleIdx}`,
          x: Math.round(jx * 10) / 10,
          z: Math.round(jz * 10) / 10,
          w: Math.round(w * 10) / 10,
          d: Math.round(d * 10) / 10,
          floors,
          floorH: isIndianLowrise ? 3.15 : 3.3,
          rotY: Math.round(rotY * 1000) / 1000,
          wallPaletteIdx: styleIdx,
          roofStyle: isIndianLowrise ? 'flat_parapet' : (ws?.roof_style || 'mangalore_red'),
          roofPaletteIdx: ws?.roof_style === 'slate_hip' ? 1 : 0,
          hasBalcony: isIndianLowrise ? rand() < 0.72 : (ws ? Boolean(ws.has_carved_balcony) : true),
          hasShopfront: rand() < 0.6,
          hasWaterTank: isIndianLowrise && rand() < 0.68
        });
      } else {
        // Mid-rise Modern Pune Transition Building (6–13 floors)
        if (minDistToEdges(jx, jz, edgeSamples) < 26) continue;
        const isCommercial = rand() < 0.3;
        const kind = isCommercial ? 'commercial' : 'residential';
        const floors = 6 + Math.floor(rand() * 8);
        const floorH = isCommercial ? buildingCfg.floorHeightCommercial : buildingCfg.floorHeightResidential;
        const w = 14.5 + rand() * 7.5;
        const d = 13.5 + rand() * 6.5;
        const rotY = (Math.floor(rand() * 4) * Math.PI) / 2 + (rand() - 0.5) * 0.05;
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
          styleIdx: isCommercial ? 2 + Math.floor(rand() * 2) : Math.floor(rand() * 2),
          hasBeacon: false,
          hasCompoundBorder: kind === 'residential',
          techParkSeedId: null
        });
      }
    }
  }

  // C. OUTER MODERN PUNE HIGH-RISE TOWERS (Residential with Compound Borders + Official Commercial in Tech Parks!)
  const modernStep = 80;
  for (let x = -1580; x <= 1660; x += modernStep) {
    for (let z = -1560; z <= 1580; z += modernStep) {
      const jx = x + (rand() - 0.5) * 20;
      const jz = z + (rand() - 0.5) * 20;

      // Strictly OUTSIDE Old Town & Transition Ring!
      if (pointInPolygon(jx, jz, transPoly)) continue;
      if (minDistToEdges(jx, jz, edgeSamples) < 30) continue;
      if (isNearParkingLot(jx, jz, 22)) continue;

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

    // Paired opposite-sidewalk shelter for reversible/return-direction buses!
    const oppX = pts[idx].x - leftX * latOffset;
    const oppZ = pts[idx].z - leftZ * latOffset;
    const oppYaw = Math.atan2(leftX, leftZ);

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
      oppX: Math.round(oppX * 10) / 10,
      oppZ: Math.round(oppZ * 10) / 10,
      oppYaw: Math.round(oppYaw * 1000) / 1000,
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

  // Candidate city bus stop nodes: all Pune city nodes (excluding highway, lonavala, waterfall, and player's private home!)
  const candidateNodeIds = Object.keys(MAP_NODES).filter((id) => {
    const nd = MAP_NODES[id];
    return !nd.isHighwayNode && !nd.isLonavala && id !== 'waterfall' && id !== 'home' && adjCity[id].length > 0;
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

  // Step B: Enumerate simple road paths with total length >= 2,000 m (at least 2 km) and >= 4 stops!
  // Score every path by minimum turns + maximum covered stops + bridging connectivity!
  const MIN_CITY_ROUTE_M = 2000;
  const MAX_CITY_ROUTE_M = 3600;
  const MIN_CITY_STOPS = 4;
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
    const stopNodeIds = nodeSeq.filter((nid) => nid !== 'home');
    if (
      totalLen >= MIN_CITY_ROUTE_M &&
      stopNodeIds.length >= MIN_CITY_STOPS &&
      nodeSeq[0] !== 'home' &&
      nodeSeq[nodeSeq.length - 1] !== 'home'
    ) {
      // Canonicalize undirected route signature to avoid duplicate reversed paths
      const fwdKey = nodeSeq.join('>');
      const revKey = [...nodeSeq].reverse().join('>');
      if (fwdKey <= revKey) {
        candidateRoutes.push({
          nodeIds: [...nodeSeq],
          stopNodeIds,
          edgeIds: [...edgeSeq],
          lengthMeters: totalLen,
          totalTurnRad,
          turnCount
        });
      }
    }
    if (edgeSeq.length >= 7) return;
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
      const sNodes = r.stopNodeIds || r.nodeIds;
      for (const n of sNodes) activeNodes.add(n);
      for (let i = 0; i < sNodes.length - 1; i++) addEdge(sNodes[i], sNodes[i + 1]);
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

      for (const n of cr.stopNodeIds) {
        if (selectedNodeIds.has(n) && !servedNodes.has(n)) newReq++;
        if (servedNodes.has(n)) overlapServed++;
        if (compOf.has(n)) touchedComps.add(compOf.get(n));
      }
      const mergesComps = Math.max(0, touchedComps.size - 1);

      if (remainingRequired.length > 0 && newReq === 0) continue;
      if (remainingRequired.length === 0 && mergesComps === 0) continue;

      // Objective function: maximize newly covered stops & component merges, strongly penalize turns & sharp bends!
      const score =
        newReq * 130 +
        mergesComps * 180 +
        (overlapServed > 0 ? 22 : 0) +
        cr.lengthMeters * 0.01 -
        cr.turnCount * 32 -
        cr.totalTurnRad * 24;

      if (score > bestScore) {
        bestScore = score;
        bestRoute = cr;
      }
    }

    if (!bestRoute) break;
    chosenCityRoutes.push(bestRoute);
    for (const n of bestRoute.stopNodeIds) servedNodes.add(n);
  }

  // Phase 2: Redundant-route pruning pass — strictly minimize total bus count while maintaining 100% cover & 1 component!
  for (let i = chosenCityRoutes.length - 1; i >= 0; i--) {
    const trial = chosenCityRoutes.filter((_, idx) => idx !== i);
    const trialServed = new Set();
    for (const r of trial) for (const n of r.stopNodeIds) trialServed.add(n);
    const allReqCovered = Array.from(selectedNodeIds).every((n) => trialServed.has(n));
    if (allReqCovered && computeComponents(trial).compCount <= 1) {
      chosenCityRoutes.splice(i, 1);
    }
  }

  // Build final sidewalk Stop objects for all City Bus stops (excluding player's private home!)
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
    const stopIds = cr.stopNodeIds.map((nid) => {
      const nIdx = cr.nodeIds.indexOf(nid);
      const prefEdge = cr.edgeIds[Math.min(Math.max(0, nIdx), cr.edgeIds.length - 1)];
      const st = getOrCreateStop(nid, prefEdge, 'city');
      if (!st.routeNumbers.includes(routeNumber)) st.routeNumbers.push(routeNumber);
      return st.id;
    });
    const firstStop = stopsByNodeId.get(cr.stopNodeIds[0]);
    const lastStop = stopsByNodeId.get(cr.stopNodeIds[cr.stopNodeIds.length - 1]);
    return {
      routeNumber,
      type: 'city',
      agency: 'PMPML',
      name: `${firstStop.name} ↔ ${lastStop.name}`,
      marathiName: `${firstStop.marathiName || firstStop.name} ↔ ${lastStop.marathiName || lastStop.name}`,
      nodeIds: cr.nodeIds,
      stopNodeIds: cr.stopNodeIds,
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
    // Route 101: Deccan Cyber Park -> Kothrud West Expressway -> Sahyadri Tunnel -> Lonavala Village (MSRTC Pune-Lonavala Express!)
    buildExpressRoute(
      '101',
      ['deccan_cyber_hub', 'home', 'j_home_sw', 'j_sw', 'j_west_south', 'hw_w_south', 'hw_w_mid', 'hw_w_north', 'lon_tunnel_exit', 'lon_west_entry', 'lonavala'],
      ['deccan_cyber_hub', 'j_west_south', 'hw_w_mid', 'hw_w_north', 'lonavala'],
      7
    ),
    // Route 102: Deccan Cyber Park -> East Tech Expressway -> Glasshouse Botanical Cafe (East IT Corridor Express!)
    buildExpressRoute(
      '102',
      ['deccan_cyber_hub', 'home', 'j_home_se', 'j_se', 'hw_south_e', 'hw_se', 'hw_e_mid', 'hw_e_ne', 'j_east_north', 'cafe_opposite'],
      ['deccan_cyber_hub', 'hw_se', 'hw_e_mid', 'cafe_opposite'],
      7
    ),
    // Route 103: Glasshouse Botanical Cafe -> Shivajinagar North -> Sahyadri Waterfall Ghat (North-West Ghat Express!)
    buildExpressRoute(
      '103',
      ['cafe_opposite', 'j_north_e', 'j_north', 'j_north_w', 'j_nw', 'j_ghat_mid', 'waterfall'],
      ['cafe_opposite', 'j_north', 'waterfall'],
      8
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
  const minCityRouteM = Math.min(...cityRoutes.map((r) => r.lengthMeters));
  const maxCityRouteM = Math.max(...cityRoutes.map((r) => r.lengthMeters));
  const minCityStops = Math.min(...cityRoutes.map((r) => r.stopIds.length));
  const minExpressSpacingM = Math.min(...expressRoutes.flatMap((r) => r.stopSpacingsM));
  const allNumericOnly = allRoutes.every((r) => /^\d+$/.test(r.routeNumber));
  const hasHomeAsStop = stops.some((s) => s.nodeId === 'home');
  const totalCityTurns = cityRoutes.reduce((s, r) => s + r.turnCount, 0);

  const report = {
    verified:
      maxWalkToCityBusM <= 500 &&
      finalComp.compCount === 1 &&
      minCityRouteM >= 2000 &&
      minCityStops >= 4 &&
      minExpressSpacingM >= 1000 &&
      !hasHomeAsStop &&
      allNumericOnly,
    cityCoverageSampleCount: coveragePoints.length,
    maxWalkToCityBusMeters: Math.round(maxWalkToCityBusM),
    cityGraphConnectedComponents: finalComp.compCount,
    cityBusRouteCount: cityRoutes.length,
    expressBusRouteCount: expressRoutes.length,
    totalStops: stops.length,
    cityStopsCount: cityStops.length,
    minCityRouteLengthMeters: minCityRouteM,
    maxCityRouteLengthMeters: maxCityRouteM,
    minCityRouteStops: minCityStops,
    minExpressStopSpacingMeters: minExpressSpacingM,
    hasHomeAsStop,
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

// ---------- 6. PRECOMPILE BINARY HEIGHTFIELD & TERRAIN LIGHT SCATTER (ZERO COLD-BOOT CPU BAKING!) ----------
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
  let v = 0, amp = 0.55, freq = 0.0028;
  for (let i = 0; i < 4; i++) {
    v += amp * valueNoise2D(x * freq, z * freq);
    freq *= 2.05;
    amp *= 0.48;
  }
  return v;
}

function puneHillHeight(x, z, n) {
  let h = 0;
  if (x < -1230) {
    const d = Math.min(1, (-1230 - x) / 680);
    const ridge = Math.pow(d, 1.15) * 98 * (0.65 + n * 0.72);
    h = Math.max(h, ridge + Math.sin(ridge * 0.16) * 3.0);
  }
  const dTekdi = Math.hypot(x - 0, z - -40);
  if (dTekdi < 345) {
    const t = Math.max(0, 1 - dTekdi / 345);
    h = Math.max(h, t * t * (3 - 2 * t) * 48 * (0.86 + n * 0.25));
  }
  const dGhat = Math.hypot(x - -1760, z - -1600);
  if (dGhat < 560) {
    const t = Math.max(0, 1 - dGhat / 560);
    h = Math.max(h, t * t * 54 * (0.7 + n * 0.6));
  }
  if (z > 1620) {
    const d = Math.min(1, (z - 1620) / 520);
    h = Math.max(h, d * d * 55 * (0.65 + n * 0.6));
  }
  return h + (n - 0.5) * 1.15;
}

function naturalHillHeight(x, z) {
  const n = fbm2D(x, z);
  if (z < -2040) {
    const valleyCenterX = -1980 + Math.max(0, Math.min(1, (-2220 - z) / 1420)) * -340;
    const distFromValleyAxis = Math.abs(x - valleyCenterX);
    let lonH = 26.5 + Math.max(0, Math.min(1, (-2220 - z) / 1500)) * 5.5 + (n - 0.5) * 4.5;
    if (distFromValleyAxis > 430) {
      const dSide = Math.min(1, (distFromValleyAxis - 430) / 540);
      const hillRise = Math.pow(dSide, 1.25) * 112 * (0.72 + n * 0.62);
      lonH += hillRise + Math.sin(hillRise * 0.14) * 2.8;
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
    for (const lk of LONAVALA_LAKES) {
      const ellip = Math.hypot((x - lk.x) / (lk.rx + 28), (z - lk.z) / (lk.rz + 28));
      if (ellip < 1.15) {
        const t = Math.max(0, Math.min(1, (1.15 - ellip) / 0.55));
        const s = t * t * (3 - 2 * t);
        lonH = lonH * (1 - s) + lk.bedY * s;
      }
    }
    if (z > -2220) {
      const blend = (-2040 - z) / 180;
      const sb = blend * blend * (3 - 2 * blend);
      const puneH = puneHillHeight(x, z, n);
      return puneH * (1 - sb) + lonH * sb;
    }
    return lonH;
  }
  return puneHillHeight(x, z, n);
}

function precompileBinaryTerrain(edgeMetaById, neighborhoods) {
  fs.mkdirSync(STATIC_BIN_DIR, { recursive: true });

  // Prepare road segments with AABB bounds for ultra-fast spatial culling during offline bake
  const segList = [];
  for (const e of MAP_EDGES) {
    const pts = edgeMetaById[e.id].pts;
    const hw = e.width * 0.5;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      segList.push({
        ax: a.x, ay: a.y, az: a.z,
        bx: b.x, by: b.y, bz: b.z,
        abx: b.x - a.x, abz: b.z - a.z,
        abLenSq: (b.x - a.x) ** 2 + (b.z - a.z) ** 2,
        hw
      });
    }
  }
  const nodePads = Object.values(MAP_NODES).map((nd) => ({
    x: nd.x, y: nd.y, z: nd.z,
    hw: nd.landmark ? 26 : nd.isHighwayNode ? 24 : nd.isOldCity ? 13 : 18
  }));
  const lots = PARKING_LOT_SPECS.map((lot) => ({
    ...lot,
    cos: Math.cos(lot.yaw),
    sin: Math.sin(lot.yaw),
    halfW: lot.width * 0.5,
    halfD: lot.depth * 0.5
  }));

  const nearestRoad = (x, z) => {
    let bestDistSq = Infinity, bestY = 0, bestHalfW = 9;
    for (let i = 0; i < nodePads.length; i++) {
      const nd = nodePads[i];
      const dSq = (x - nd.x) ** 2 + (z - nd.z) ** 2;
      if (dSq < bestDistSq) { bestDistSq = dSq; bestY = nd.y; bestHalfW = nd.hw; }
    }
    for (let p = 0; p < lots.length; p++) {
      const lot = lots[p];
      const dx = x - lot.x, dz = z - lot.z;
      const lx = dx * lot.cos - dz * lot.sin;
      const lz = dx * lot.sin + dz * lot.cos;
      const cx = Math.max(-lot.halfW - 1.5, Math.min(lot.halfW + 1.5, lx));
      const cz = Math.max(-lot.halfD - 5.5, Math.min(lot.halfD + 1.5, lz));
      const dSq = (lx - cx) ** 2 + (lz - cz) ** 2;
      if (dSq < bestDistSq) { bestDistSq = dSq; bestY = lot.y; bestHalfW = 4.5; }
    }
    for (let i = 0; i < segList.length; i++) {
      const sg = segList[i];
      let t = sg.abLenSq > 1e-4 ? ((x - sg.ax) * sg.abx + (z - sg.az) * sg.abz) / sg.abLenSq : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = x - (sg.ax + sg.abx * t);
      const dz = z - (sg.az + sg.abz * t);
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestY = sg.ay + (sg.by - sg.ay) * t;
        bestHalfW = sg.hw;
      }
    }
    return { dist: Math.sqrt(bestDistSq), y: bestY, halfW: bestHalfW };
  };

  // 1. Bake 340x380 heightfield + roadDist grid -> quantized Uint16 binary (public/static/heightfield.bin)
  const NX = 340, NZ = 380, stride = NX + 1;
  const totalCells = (NX + 1) * (NZ + 1);
  const hFloat = new Float32Array(totalCells);
  const dFloat = new Float32Array(totalCells);
  const spanX = WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX;
  const spanZ = WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ;

  let hMin = Infinity, hMax = -Infinity, dMax = 0;
  for (let iz = 0; iz <= NZ; iz++) {
    const z = WORLD_BOUNDS.minZ + (iz / NZ) * spanZ;
    for (let ix = 0; ix <= NX; ix++) {
      const x = WORLD_BOUNDS.minX + (ix / NX) * spanX;
      const road = nearestRoad(x, z);
      const natH = naturalHillHeight(x, z);
      const inTunnel = x > -2045 && x < -1855 && z < -1935 && z > -2255;
      // Wide roadbed shoulder (halfW + 9m) prevents sloped hillside mounds from encroaching onto Western Highway & Parvati Hill Road!
      const shoulder = inTunnel ? road.halfW + 26 : road.halfW + 9.0;
      const blendSpan = inTunnel ? 52 : 44;
      let h;
      if (road.dist <= shoulder) h = road.y;
      else if (road.dist < shoulder + blendSpan) {
        const t = (road.dist - shoulder) / blendSpan;
        const s = t * t * (3 - 2 * t);
        h = road.y * (1 - s) + natH * s;
      } else h = natH;

      // Store edge-width-aware road clearance (dist - halfW) so wide 24m highways & narrow 7.2m lanes both clear terrain cleanly!
      const clearDist = Math.max(0, road.dist - road.halfW);
      const idx = iz * stride + ix;
      hFloat[idx] = h;
      dFloat[idx] = clearDist;
      if (h < hMin) hMin = h;
      if (h > hMax) hMax = h;
      if (clearDist > dMax) dMax = clearDist;
    }
  }
  const hScale = Math.max(0.001, hMax - hMin);
  dMax = Math.max(1.0, dMax);

  const hfHeader = new Float32Array([NX, NZ, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX, WORLD_BOUNDS.minZ, WORLD_BOUNDS.maxZ, hMin, hScale, dMax]);
  const hQuant = new Uint16Array(totalCells);
  const dQuant = new Uint16Array(totalCells);
  for (let i = 0; i < totalCells; i++) {
    hQuant[i] = Math.max(0, Math.min(65535, Math.round(((hFloat[i] - hMin) / hScale) * 65535)));
    dQuant[i] = Math.max(0, Math.min(65535, Math.round((dFloat[i] / dMax) * 65535)));
  }
  const hfBuf = Buffer.concat([Buffer.from(hfHeader.buffer), Buffer.from(hQuant.buffer), Buffer.from(dQuant.buffer)]);
  fs.writeFileSync(HEIGHTFIELD_BIN_PATH, hfBuf);

  // Bilinear sampler for terrain mesh bake
  const sampleGrid = (grid, x, z) => {
    const fx = ((x - WORLD_BOUNDS.minX) / spanX) * NX;
    const fz = ((z - WORLD_BOUNDS.minZ) / spanZ) * NZ;
    const x0 = Math.max(0, Math.min(NX - 1, Math.floor(fx)));
    const z0 = Math.max(0, Math.min(NZ - 1, Math.floor(fz)));
    const tx = Math.max(0, Math.min(1, fx - x0));
    const tz = Math.max(0, Math.min(1, fz - z0));
    const v00 = grid[z0 * stride + x0];
    const v10 = grid[z0 * stride + x0 + 1];
    const v01 = grid[(z0 + 1) * stride + x0];
    const v11 = grid[(z0 + 1) * stride + x0 + 1];
    return (v00 + (v10 - v00) * tx) * (1 - tz) + (v01 + (v11 - v01) * tx) * tz;
  };

  // 2. Pre-bake 240x270 Terrain Mesh vertex Y, biome RGB & night light scatter RGB -> public/static/terrain_scatter.bin!
  const segsX = 240, segsZ = 270;
  const vCount = (segsX + 1) * (segsZ + 1);
  const oldCityPoly = neighborhoods.find((n) => n.id === 'old_city')?.boundary;
  const cafe1 = MAP_NODES.cafe_nearby, cafe2 = MAP_NODES.cafe_opposite, wf = MAP_NODES.waterfall;

  const isInsideLake = (x, z, margin = 14) => {
    for (const lk of LONAVALA_LAKES) {
      const nx = (x - lk.x) / (lk.rx + margin);
      const nz = (z - lk.z) / (lk.rz + margin);
      if (nx * nx + nz * nz <= 1.0) return true;
    }
    return false;
  };

  // Representative highway, boulevard & landmark light scatter emitters
  const emitters = [];
  for (const e of MAP_EDGES) {
    if (e.style === 'tunnel') continue;
    const pts = edgeMetaById[e.id].pts;
    const isHw = e.style === 'highway';
    const isLon = e.style === 'village_highway' || e.style === 'village_lane';
    const step = isHw ? 6 : isLon ? 16 : 9;
    for (let i = 2; i < pts.length - 2; i += step) {
      const p = pts[i];
      emitters.push({
        x: p.x, y: p.y + (isHw ? 18 : 12), z: p.z,
        radius: isHw ? 132 : isLon ? 42 : 86,
        maxR: isHw ? 320 : isLon ? 100 : 220,
        weight: isHw ? 0.62 : isLon ? 0.2 : 0.4,
        r: 1.0, g: 0.67, b: 0.3
      });
    }
  }
  for (const nd of Object.values(MAP_NODES)) {
    if (!nd.landmark) continue;
    emitters.push({ x: nd.x, y: nd.y + 14, z: nd.z, radius: 82, maxR: 195, weight: 0.52, r: 1.0, g: 0.7, b: 0.36 });
  }

  const lerpRgb = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const hexToLinear = (hex) => {
    const v = parseInt(hex.slice(1), 16);
    const toLin = (c) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
    return [toLin((v >> 16) & 255), toLin((v >> 8) & 255), toLin(v & 255)];
  };
  const colBasalt = hexToLinear('#423d3a');
  const colGrassOlive = hexToLinear('#5c7244');
  const colLushGreen = hexToLinear('#396b3c');
  const colLonavalaLush = hexToLinear('#326638');
  const colLakeShore = hexToLinear('#6b6352');
  const colWarmEarth = hexToLinear('#6c614c');
  const colUrban = hexToLinear('#4f574b');
  const colOldCity = hexToLinear('#5c5548');

  const vyQuant = new Uint16Array(vCount);
  const vColorU8 = new Uint8Array(vCount * 3);
  const vScatterU8 = new Uint8Array(vCount * 3);
  const vyFloat = new Float32Array(vCount);
  const vxFloat = new Float32Array(vCount);
  const vzFloat = new Float32Array(vCount);

  let idx = 0;
  for (let iz = 0; iz <= segsZ; iz++) {
    // Three.js PlaneGeometry(spanX, spanZ, segsX, segsZ).rotateX(-PI/2) iterates row-by-row from z = -spanZ/2 to +spanZ/2!
    const z = WORLD_BOUNDS.minZ + (iz / segsZ) * spanZ;
    for (let ix = 0; ix <= segsX; ix++) {
      const x = WORLD_BOUNDS.minX + (ix / segsX) * spanX;
      const h = sampleGrid(hFloat, x, z);
      const roadClear = sampleGrid(dFloat, x, z);
      // Generous smooth depression under & beside EVERY road/highway/hill-climb so ZERO grass triangles ever poke above asphalt!
      let roadSink = 0;
      if (roadClear <= 5.0) roadSink = 0.62;
      else if (roadClear < 26.0) {
        const t = (roadClear - 5.0) / 21.0;
        roadSink = 0.62 * (1 - t * t * (3 - 2 * t));
      }
      const yFinal = h - roadSink;
      vxFloat[idx] = x;
      vyFloat[idx] = yFinal;
      vzFloat[idx] = z;
      vyQuant[idx] = Math.max(0, Math.min(65535, Math.round(((yFinal - hMin) / hScale) * 65535)));

      const inLon = z < -2100;
      const inOld = oldCityPoly ? pointInPolygon(x, z, oldCityPoly) : false;
      const inLk = isInsideLake(x, z, 14);
      const inGreen = inLon || Math.hypot(x - cafe1.x, z - cafe1.z) < 320 || Math.hypot(x - cafe2.x, z - cafe2.z) < 340 || Math.hypot(x - wf.x, z - wf.z) < 420;
      let col;
      if (inLk) col = lerpRgb(colLakeShore, colBasalt, 0.35);
      else if (inLon) {
        col = lerpRgb(colLonavalaLush, colGrassOlive, h > 52 ? 0.3 : 0.18);
        if (h > 46 && (h % 20) / 20 > 0.56) col = lerpRgb(col, colBasalt, 0.52);
      } else if (h > 10) {
        col = inGreen ? colLushGreen : colGrassOlive;
        if ((h % 18) / 18 > 0.52) col = lerpRgb(col, colBasalt, 0.54);
      } else if (inGreen) col = lerpRgb(colLushGreen, colGrassOlive, 0.25);
      else if (inOld) col = lerpRgb(colOldCity, colGrassOlive, 0.22);
      else if (x > -1280 && x < 1680 && z > -1480 && z < 1560) col = lerpRgb(colUrban, colGrassOlive, 0.38);
      else col = lerpRgb(colGrassOlive, colWarmEarth, 0.28);

      vColorU8[idx * 3] = Math.max(0, Math.min(255, Math.round(col[0] * 255)));
      vColorU8[idx * 3 + 1] = Math.max(0, Math.min(255, Math.round(col[1] * 255)));
      vColorU8[idx * 3 + 2] = Math.max(0, Math.min(255, Math.round(col[2] * 255)));
      idx++;
    }
  }

  // Approximate terrain vertex normals & pre-bake night light scatter!
  const stepX = spanX / segsX;
  const stepZ = spanZ / segsZ;
  const rowStride = segsX + 1;
  for (let iz = 0; iz <= segsZ; iz++) {
    for (let ix = 0; ix <= segsX; ix++) {
      const i = iz * rowStride + ix;
      const vx = vxFloat[i], vy = vyFloat[i], vz = vzFloat[i];
      const hL = vyFloat[iz * rowStride + Math.max(0, ix - 1)];
      const hR = vyFloat[iz * rowStride + Math.min(segsX, ix + 1)];
      const hD = vyFloat[Math.max(0, iz - 1) * rowStride + ix];
      const hU = vyFloat[Math.min(segsZ, iz + 1) * rowStride + ix];
      let nx = (hL - hR) / (2 * stepX);
      let ny = 1.0;
      let nz = (hD - hU) / (2 * stepZ);
      const nLen = Math.hypot(nx, ny, nz) || 1;
      nx /= nLen; ny /= nLen; nz /= nLen;

      const slopeSteep = Math.max(0, 1.0 - ny);
      let sr = 0, sg = 0, sb = 0;
      for (let e = 0; e < emitters.length; e++) {
        const em = emitters[e];
        const dx = em.x - vx;
        if (dx > em.maxR || dx < -em.maxR) continue;
        const dz = em.z - vz;
        if (dz > em.maxR || dz < -em.maxR) continue;
        const dy = em.y - vy;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq >= em.maxR * em.maxR) continue;
        const dist = Math.sqrt(dSq) + 0.001;
        const tEdge = Math.max(0, Math.min(1, (dist - em.maxR * 0.65) / (em.maxR * 0.35)));
        const edgeFade = 1.0 - tEdge * tEdge * (3.0 - 2.0 * tEdge);
        const atten = edgeFade / (1.0 + (dist * dist) / (em.radius * em.radius));
        const direct = Math.max(0, (nx * dx + ny * dy + nz * dz) / dist);
        const contrib = em.weight * atten * (0.08 + 0.92 * Math.pow(direct, 1.15)) * (1.0 + direct * slopeSteep * 3.1);
        sr += em.r * contrib; sg += em.g * contrib; sb += em.b * contrib;
      }
      if (vy > 5 || slopeSteep > 0.05) {
        const cdx = 90 - vx, cdy = 45 - vy, cdz = -30 - vz;
        const cDist = Math.hypot(cdx, cdy, cdz) + 0.001;
        if (cDist < 1650) {
          const ca = (1 - cDist / 1650) ** 2;
          const cf = Math.max(0, (nx * cdx + ny * cdy + nz * cdz) / cDist);
          const cb = ca * (0.04 + 0.22 * cf) * (0.28 + slopeSteep * 1.6);
          sr += cb; sg += 0.56 * cb; sb += 0.22 * cb;
        }
      }
      const rOut = (sr / (1.0 + sr * 1.6)) * 0.19;
      const gOut = (sg / (1.0 + sg * 1.6)) * 0.165;
      const bOut = (sb / (1.0 + sb * 1.6)) * 0.115;
      // Quantize [0..0.25] linear into [0..255]
      vScatterU8[i * 3] = Math.max(0, Math.min(255, Math.round((rOut / 0.25) * 255)));
      vScatterU8[i * 3 + 1] = Math.max(0, Math.min(255, Math.round((gOut / 0.25) * 255)));
      vScatterU8[i * 3 + 2] = Math.max(0, Math.min(255, Math.round((bOut / 0.25) * 255)));
    }
  }

  const tmHeader = new Float32Array([segsX, segsZ, hMin, hScale, 0.25]);
  const tmBuf = Buffer.concat([
    Buffer.from(tmHeader.buffer),
    Buffer.from(vyQuant.buffer),
    Buffer.from(vColorU8.buffer),
    Buffer.from(vScatterU8.buffer)
  ]);
  fs.writeFileSync(TERRAIN_BIN_PATH, tmBuf);

  return {
    heightfieldBytes: hfBuf.length,
    terrainScatterBytes: tmBuf.length,
    gridResX: NX,
    gridResZ: NZ,
    terrainSegsX: segsX,
    terrainSegsZ: segsZ
  };
}

// ---------- 7. STATIC SPATIAL CELL PARTITIONING (250m x 250m CELLS WITH PRECOMPILED TIER 3 & TIER 4 APPROXIMATIONS!) ----------
function buildSpatialCellsManifest(towers, traditionalWadas, techParks) {
  const CELL_SIZE = 250;
  const cells = new Map();
  const keyOf = (x, z) => {
    const cx = Math.floor(x / CELL_SIZE);
    const cz = Math.floor(z / CELL_SIZE);
    return { key: `${cx}_${cz}`, cx, cz };
  };
  const ensureCell = (x, z) => {
    const { key, cx, cz } = keyOf(x, z);
    if (!cells.has(key)) {
      cells.set(key, {
        id: `cell_${key}`,
        cx,
        cz,
        centerX: (cx + 0.5) * CELL_SIZE,
        centerZ: (cz + 0.5) * CELL_SIZE,
        radius: CELL_SIZE * 0.75,
        towerIndices: [],
        wadaIndices: [],
        techParkIds: [],
        // Precompiled static Tier 4 skyline impostor descriptors (merged prism blocks: [x, z, w, h, d, rotY, kindIdx])
        t4SkylinePrisms: []
      });
    }
    return cells.get(key);
  };

  towers.forEach((t, idx) => {
    const cell = ensureCell(t.x, t.z);
    cell.towerIndices.push(idx);
    const totalH = Math.round((t.stiltH + t.floors * t.floorH) * 10) / 10;
    cell.t4SkylinePrisms.push([t.x, t.z, t.w, totalH, t.d, t.rotY, t.kind === 'commercial' ? 1 : 0]);
  });

  traditionalWadas.forEach((wd, idx) => {
    const cell = ensureCell(wd.x, wd.z);
    cell.wadaIndices.push(idx);
    const totalH = Math.round((0.85 + wd.floors * wd.floorH + 2.4) * 10) / 10;
    cell.t4SkylinePrisms.push([wd.x, wd.z, wd.w, totalH, wd.d, wd.rotY, 2]);
  });

  techParks.forEach((tp) => {
    const cell = ensureCell(tp.centerX, tp.centerZ);
    cell.techParkIds.push(tp.id);
  });

  return {
    cellSize: CELL_SIZE,
    cells: Array.from(cells.values())
  };
}

// ---------- RUN COMPILATION ----------
function compile() {
  const yamlText = fs.readFileSync(YAML_PATH, 'utf8');
  const buildingCfg = parseBuildingYaml(yamlText);
  const wadaStyles = parseWadaStylesYaml(yamlText);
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
    buildingCfg,
    wadaStyles
  );

  const busGraph = solveBusNetworkOptimization(neighborhoods, edgeMetaById);
  const binaryTerrainMeta = precompileBinaryTerrain(edgeMetaById, neighborhoods);
  const spatialCells = buildSpatialCellsManifest(towers, traditionalWadas, techParks);

  const compiled = {
    version: 4,
    loaderType: 'static_precompiled_multires',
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
      wadaStyles,
      towers,
      traditionalWadas,
      techParks
    },
    spatialCells,
    binaryAssets: {
      heightfieldPath: './static/heightfield.bin',
      terrainScatterPath: './static/terrain_scatter.bin',
      ...binaryTerrainMeta
    },
    busGraph
  };

  fs.writeFileSync(OUT_PATH, JSON.stringify(compiled));
  const kb = (fs.statSync(OUT_PATH).size / 1024).toFixed(1);
  console.log(`Compiled static world -> ${OUT_PATH} (${kb} KB)`);
  console.log(
    `Precompiled static binaries: heightfield.bin (${(binaryTerrainMeta.heightfieldBytes / 1024).toFixed(1)} KB), terrain_scatter.bin (${(binaryTerrainMeta.terrainScatterBytes / 1024).toFixed(1)} KB)`
  );
  console.log(`Spatial Cells (250m): ${spatialCells.cells.length} cells with precompiled Tier 2/3/4 descriptors`);
  console.log('Neighborhoods:', neighborhoods.length, '| Old City boundary edges:', neighborhoods[0].segmentLengthsM.join(', '), 'm');
  console.log(
    'Buildings:',
    `Residential=${towers.filter((t) => t.kind === 'residential').length},`,
    `Commercial=${towers.filter((t) => t.kind === 'commercial').length},`,
    `TechParks=${techParks.length},`,
    `OldCityWadas=${traditionalWadas.length}`
  );
  console.log('Bus Optimization Report:', JSON.stringify(busGraph.optimizationReport, null, 2));
}

compile();
