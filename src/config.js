// Core aesthetic palettes, timings, destinations, traffic models, and playlists for VibeDrive: Pune

export const PUNE_COORDS = {
  name: 'Pune',
  lat: 18.5204,
  lon: 73.8567,
  tzOffsetMinutes: 330 // IST (UTC+5:30)
};

export const CAR_PAINTS = [
  { id: 'ivory', name: 'Pearl Ivory', hex: '#eae4d8', accent: '#c9bfb0' },
  { id: 'sage', name: 'Sahyadri Sage', hex: '#5f7c6d', accent: '#3d5247' },
  { id: 'terracotta', name: 'Pune Terracotta', hex: '#c8664b', accent: '#8f4430' },
  { id: 'cobalt', name: 'Dusk Cobalt', hex: '#3e577c', accent: '#273852' },
  { id: 'silver', name: 'Mist Silver', hex: '#9ca7b4', accent: '#6b7582' }
];

/**
 * Single authoritative function deciding the light distribution of ALL city lights
 * (building apartment windows, streetlights, rooftop beacons, landmark lamps)
 * and all vehicle headlights (player car + traffic cars/trucks).
 */
export function getCityLightDistribution(timingId) {
  switch (timingId) {
    case 'early_morning':
      return {
        litFractionMean: 0.05, // 5% of city lights ON
        litFractionStd: 0.015,
        windowEmissiveIntensity: 0.82,
        streetlightsOn: true,
        headlightsOn: true,
        rooftopBeaconsOn: true,
        landmarkLightsOn: true
      };
    case 'mid_morning':
    case 'afternoon':
    case 'pre_evening':
      return {
        litFractionMean: 0.0, // No city lights ON (mean = 0)
        litFractionStd: 0.0,
        windowEmissiveIntensity: 0.0,
        streetlightsOn: false,
        headlightsOn: false, // Car & traffic headlights OFF
        rooftopBeaconsOn: false,
        landmarkLightsOn: false
      };
    case 'dusk':
      return {
        litFractionMean: 0.5, // Max city lights ON (mean = 50%)
        litFractionStd: 0.06,
        windowEmissiveIntensity: 0.88,
        streetlightsOn: true,
        headlightsOn: true,
        rooftopBeaconsOn: true,
        landmarkLightsOn: true
      };
    case 'late_night':
      return {
        litFractionMean: 0.1, // 10% of city lights ON
        litFractionStd: 0.02,
        windowEmissiveIntensity: 0.92,
        streetlightsOn: true,
        headlightsOn: true,
        rooftopBeaconsOn: true,
        landmarkLightsOn: true
      };
    default:
      return {
        litFractionMean: 0.0,
        litFractionStd: 0.0,
        windowEmissiveIntensity: 0.0,
        streetlightsOn: false,
        headlightsOn: false,
        rooftopBeaconsOn: false,
        landmarkLightsOn: false
      };
  }
}

export const TIMINGS = {
  early_morning: {
    id: 'early_morning',
    name: 'Early Morning',
    subtitle: 'Pre-dawn dusk · Near darkness',
    swatch: 'linear-gradient(180deg, #090e24 0%, #23284b 48%, #5e445e 76%, #cc7f5f 100%)',
    accentColor: '#e59a74',
    timeMode: 'beforeSunrise',
    timeOffsetHours: -0.78, // ~47 min before Pune sunrise: authentic pre-dawn near-darkness
    trafficBase: 0.22,
    truckShare: 0.66, // Very minimal traffic, more trucks
    trafficLabel: 'Very minimal · Mostly trucks',
    sky: {
      zenith: '#060a1c',
      upper: '#141c3c',
      mid: '#342f52',
      horizon: '#7e5562',
      sunGlow: '#db865e',
      antiHorizon: '#1c243f',
      ground: '#0a0e19',
      cloudTint: '#483b56',
      cloudHighlight: '#d88c6a',
      cloudCoverage: 0.36,
      cloudSharpness: 0.48,
      starVisibility: 0.74,
      moonGlow: 0.85,
      sunDiscVisibility: 0.0
    },
    fog: { color: '#1b233d', density: 0.00078 },
    lights: {
      sunColor: '#e89d76',
      sunIntensity: 0.34,
      hemiSky: '#44558a',
      hemiGround: '#1a1a28',
      hemiIntensity: 0.54,
      ambientColor: '#253054',
      ambientIntensity: 0.28,
      exposure: 1.02,
      bloomStrength: 0.34,
      bloomThreshold: 0.82,
      bloomRadius: 0.52,
      streetlightColor: '#ffad52',
      hillTint: '#243038',
      buildingTint: '#464d63'
    },
    tracks: [
      {
        slug: 'nine',
        title: 'Nine',
        artist: 'Zane Alexander',
        youtubeId: 'oFFFzMkGNrk',
        synthPreset: 'nine'
      },
      {
        slug: 'elementary',
        title: 'Elementary',
        artist: 'Zane Alexander',
        youtubeId: '7VZVlQHQOhs',
        synthPreset: 'early_dawn'
      }
    ]
  },

  mid_morning: {
    id: 'mid_morning',
    name: 'Mid Morning',
    subtitle: 'Clear blue sky · Crisp sunlit clouds',
    swatch: 'linear-gradient(180deg, #1b5fb8 0%, #4d9be0 54%, #a8d4f5 84%, #dceeff 100%)',
    accentColor: '#58a8ed',
    timeMode: 'afterSunrise',
    timeOffsetHours: 2.65, // ~09:35 IST
    trafficBase: 0.62,
    truckShare: 0.14, // Medium traffic with more cars
    trafficLabel: 'Medium · More cars',
    sky: {
      zenith: '#1454b5',
      upper: '#3483d8',
      mid: '#76b9f0',
      horizon: '#cce8fc',
      sunGlow: '#fff4d6',
      antiHorizon: '#b4d8f6',
      ground: '#6a8272',
      cloudTint: '#b8d3eb',
      cloudHighlight: '#ffffff',
      cloudCoverage: 0.54,
      cloudSharpness: 0.72,
      starVisibility: 0.0,
      moonGlow: 0.22,
      sunDiscVisibility: 0.85
    },
    fog: { color: '#b6d8f2', density: 0.00058 },
    lights: {
      sunColor: '#fff4dc',
      sunIntensity: 1.72,
      hemiSky: '#98cbff',
      hemiGround: '#596b55',
      hemiIntensity: 0.92,
      ambientColor: '#b7d6f5',
      ambientIntensity: 0.24,
      exposure: 0.98,
      bloomStrength: 0.12,
      bloomThreshold: 0.98,
      bloomRadius: 0.32,
      streetlightColor: '#ffcf88',
      hillTint: '#5d7c54',
      buildingTint: '#ebe2d5'
    },
    tracks: [
      {
        slug: 'visibility',
        title: 'Visibility',
        artist: 'HOME',
        youtubeId: '720HcvEvEC8',
        synthPreset: 'visibility'
      },
      {
        slug: 'resting_state',
        title: 'Resting State (Album)',
        artist: 'HOME',
        youtubeId: 't01k1KQZ_Nw',
        synthPreset: 'resting_state'
      }
    ]
  },

  afternoon: {
    id: 'afternoon',
    name: 'Afternoon',
    subtitle: 'Bright sunny sky · Warm Sahyadri light',
    swatch: 'linear-gradient(180deg, #1f6ec9 0%, #5ea8e5 52%, #b5d9f2 82%, #e8eef4 100%)',
    accentColor: '#f2c166',
    timeMode: 'afterNoon',
    timeOffsetHours: 2.1, // ~14:35 IST
    trafficBase: 0.44,
    truckShare: 0.22, // Medium to low traffic
    trafficLabel: 'Medium-low · Mixed cars',
    sky: {
      zenith: '#2172cc',
      upper: '#53a0e0',
      mid: '#97ccf0',
      horizon: '#e8eff2',
      sunGlow: '#fff9df',
      antiHorizon: '#d4e4ee',
      ground: '#7d836b',
      cloudTint: '#dce6ed',
      cloudHighlight: '#fffef8',
      cloudCoverage: 0.2,
      cloudSharpness: 0.36,
      starVisibility: 0.0,
      moonGlow: 0.14,
      sunDiscVisibility: 0.95
    },
    fog: { color: '#cfe0ec', density: 0.00055 },
    lights: {
      sunColor: '#fff6de',
      sunIntensity: 1.88,
      hemiSky: '#a8d5ff',
      hemiGround: '#7a7558',
      hemiIntensity: 0.96,
      ambientColor: '#d9e7f2',
      ambientIntensity: 0.25,
      exposure: 0.99,
      bloomStrength: 0.12,
      bloomThreshold: 0.98,
      bloomRadius: 0.32,
      streetlightColor: '#ffcf88',
      hillTint: '#6c804e',
      buildingTint: '#f2e8d9'
    },
    tracks: [
      {
        slug: 'wave',
        title: 'W.A.V.E',
        artist: 'Emil Rottmayer',
        youtubeId: '_ZMfQ0Aj7h8',
        synthPreset: 'wave'
      },
      {
        slug: 'hideaway',
        title: 'Hideaway',
        artist: 'Hotel Pools',
        youtubeId: 'Xv8AtzGF14A',
        synthPreset: 'hideaway'
      }
    ]
  },

  pre_evening: {
    id: 'pre_evening',
    name: 'Pre-Evening',
    subtitle: 'Golden hour glow · Busy city commute',
    swatch: 'linear-gradient(180deg, #2b4e86 0%, #7d6d8e 44%, #d68b67 74%, #f7b364 100%)',
    accentColor: '#f5a65b',
    timeMode: 'beforeSunset',
    timeOffsetHours: -0.58, // ~35 min before Pune sunset: rich golden hour
    trafficBase: 1.0,
    truckShare: 0.1, // High traffic with more cars
    trafficLabel: 'High · Heavy cars',
    sky: {
      zenith: '#25457a',
      upper: '#58628b',
      mid: '#b37b7a',
      horizon: '#eda168',
      sunGlow: '#ffd086',
      antiHorizon: '#7e6a87',
      ground: '#4a3d38',
      cloudTint: '#8d6577',
      cloudHighlight: '#ffbe78',
      cloudCoverage: 0.42,
      cloudSharpness: 0.52,
      starVisibility: 0.04,
      moonGlow: 0.38,
      sunDiscVisibility: 1.0
    },
    fog: { color: '#c48d6d', density: 0.00072 },
    lights: {
      sunColor: '#ffad5c',
      sunIntensity: 1.48,
      hemiSky: '#df9d78',
      hemiGround: '#3e3338',
      hemiIntensity: 0.84,
      ambientColor: '#946c62',
      ambientIntensity: 0.26,
      exposure: 0.99,
      bloomStrength: 0.16,
      bloomThreshold: 0.96,
      bloomRadius: 0.38,
      streetlightColor: '#ffaa4a',
      hillTint: '#5e5e41',
      buildingTint: '#e7c6a9'
    },
    tracks: [
      {
        slug: 'resonance',
        title: 'Resonance',
        artist: 'HOME',
        youtubeId: '8GW6sLrK40k',
        synthPreset: 'resonance'
      },
      {
        slug: 'midnight_sail',
        title: 'Midnight Sail',
        artist: 'A.L.I.S.O.N',
        youtubeId: 'RUEWIG8zoa0',
        synthPreset: 'midnight_sail'
      },
      {
        slug: 'azur',
        title: 'Azur',
        artist: 'Krosia',
        youtubeId: 'RM9O1HO4FLE',
        synthPreset: 'azur'
      }
    ]
  },

  dusk: {
    id: 'dusk',
    name: 'Dusk',
    subtitle: 'Multi-shade twilight · Violet to coral',
    swatch: 'linear-gradient(180deg, #0d1338 0%, #37255e 34%, #823d6d 62%, #d45f66 82%, #f09457 100%)',
    accentColor: '#e57489',
    timeMode: 'afterSunset',
    timeOffsetHours: 0.36, // ~22 min after sunset: peak multi-band twilight
    trafficBase: 0.38,
    truckShare: 0.18, // Less traffic
    trafficLabel: 'Less · Calm twilight flow',
    sky: {
      zenith: '#0c1138',
      upper: '#32225e',
      mid: '#863c72',
      horizon: '#d8616c',
      sunGlow: '#f79c59',
      antiHorizon: '#312b5c',
      ground: '#121020',
      cloudTint: '#482659',
      cloudHighlight: '#f27e6f',
      cloudCoverage: 0.44,
      cloudSharpness: 0.56,
      starVisibility: 0.62,
      moonGlow: 0.85,
      sunDiscVisibility: 0.0
    },
    fog: { color: '#33264a', density: 0.00074 },
    lights: {
      sunColor: '#e87562',
      sunIntensity: 0.52,
      hemiSky: '#725088',
      hemiGround: '#20182d',
      hemiIntensity: 0.66,
      ambientColor: '#43315e',
      ambientIntensity: 0.3,
      exposure: 1.04,
      bloomStrength: 0.36,
      bloomThreshold: 0.82,
      bloomRadius: 0.52,
      streetlightColor: '#ff9e44',
      hillTint: '#2b293c',
      buildingTint: '#594e69'
    },
    tracks: [
      {
        slug: 'night_ride',
        title: 'Nightride',
        artist: 'A.L.I.S.O.N',
        youtubeId: 'fw54vkmbKQg',
        synthPreset: 'night_ride'
      },
      {
        slug: 'slowly_in_my_dreams',
        title: 'Slowly in My Dreams',
        artist: 'A.L.I.S.O.N',
        youtubeId: '07ggILRsgWo',
        synthPreset: 'slowly_in_my_dreams'
      }
    ]
  },

  late_night: {
    id: 'late_night',
    name: 'Late Night',
    subtitle: 'Midnight dark sky · Starlight & city glow',
    swatch: 'linear-gradient(180deg, #02040c 0%, #060b1d 54%, #101830 82%, #24263b 100%)',
    accentColor: '#8aa4f8',
    timeMode: 'fixedHour',
    fixedHour: 23.5, // 23:30 IST near midnight
    trafficBase: 0.16,
    truckShare: 0.38, // Very less traffic
    trafficLabel: 'Very light · Quiet midnight road',
    sky: {
      zenith: '#02040b',
      upper: '#050918',
      mid: '#0b1228',
      horizon: '#1b2036',
      sunGlow: '#202642',
      antiHorizon: '#14192e',
      ground: '#05070e',
      cloudTint: '#0e1427',
      cloudHighlight: '#242e4d',
      cloudCoverage: 0.18,
      cloudSharpness: 0.35,
      starVisibility: 1.0,
      moonGlow: 1.0,
      sunDiscVisibility: 0.0
    },
    fog: { color: '#0d1426', density: 0.00066 },
    lights: {
      sunColor: '#7691d0',
      sunIntensity: 0.22,
      hemiSky: '#263760',
      hemiGround: '#0b0e18',
      hemiIntensity: 0.34,
      ambientColor: '#16203a',
      ambientIntensity: 0.2,
      exposure: 1.04,
      bloomStrength: 0.38,
      bloomThreshold: 0.78,
      bloomRadius: 0.56,
      streetlightColor: '#ffa648',
      hillTint: '#141924',
      buildingTint: '#2b3246'
    },
    tracks: [
      {
        slug: 'voyage',
        title: 'Voyage',
        artist: 'oDDling',
        youtubeId: 'a_vHZCOfMc4',
        synthPreset: 'voyage'
      },
      {
        slug: 'supernal',
        title: 'Supernal',
        artist: 'oDDling & Forhill',
        youtubeId: 'zsLT3JqfTn0',
        synthPreset: 'supernal'
      }
    ]
  }
};

export const TIMING_ORDER = [
  'early_morning',
  'mid_morning',
  'afternoon',
  'pre_evening',
  'dusk',
  'late_night'
];

export const DESTINATIONS = {
  hilltop_restaurant: {
    id: 'hilltop_restaurant',
    name: 'Hilltop Restaurant',
    zone: 'Edge of City',
    subtitle: 'Bavdhan–Baner ridge · Open terrace overlooking Pune',
    distanceKm: 2.4,
    trafficMultiplier: 0.72,
    truckShift: 0.0,
    corridorStyle: 'hill_edge',
    accent: '#f0a663'
  },
  waterfall: {
    id: 'waterfall',
    name: 'Sahyadri Waterfall',
    zone: 'Outskirts of City',
    subtitle: 'Mulshi–Tamhini ghat road · Misty basalt cascade',
    distanceKm: 3.1,
    trafficMultiplier: 0.5,
    truckShift: 0.14,
    corridorStyle: 'outskirts_ghat',
    accent: '#5bc0be'
  },
  cafe_nearby: {
    id: 'cafe_nearby',
    name: 'Green Neighborhood Cafe',
    zone: 'Nearby · Leafy Lane',
    subtitle: 'Prabhat–Bhandarkar canopy lane · Warm indie courtyard',
    distanceKm: 1.5,
    trafficMultiplier: 0.88,
    truckShift: -0.05,
    corridorStyle: 'green_nearby',
    accent: '#7cc47f'
  },
  cafe_opposite: {
    id: 'cafe_opposite',
    name: 'Green Neighborhood Cafe',
    zone: 'Opposite Side of City',
    subtitle: 'Cross-Pune skyline cruise · Far-side botanical glasshouse',
    distanceKm: 3.4,
    trafficMultiplier: 1.22,
    truckShift: -0.06,
    corridorStyle: 'cross_city',
    accent: '#91d18b'
  },
  local_hill: {
    id: 'local_hill',
    name: 'Parvati Temple · City Hill',
    zone: 'Middle of City',
    subtitle: 'Historic Parvati Hill Temple (pray at the shrine) & 360° Pune vista',
    distanceKm: 2.0,
    trafficMultiplier: 1.32,
    truckShift: -0.08,
    corridorStyle: 'central_tekdi',
    accent: '#e08dac'
  },
  lonavala: {
    id: 'lonavala',
    name: 'Lonavala Hill Village',
    zone: 'Beyond NW Highway Tunnel',
    subtitle: 'Sahyadri tunnel · Misty hills, bungalows, quiet lanes & twin lakes',
    distanceKm: 4.2,
    trafficMultiplier: 0.45,
    truckShift: 0.05,
    corridorStyle: 'lonavala_valley',
    accent: '#63d2b4'
  }
};

export const DESTINATION_ORDER = [
  'hilltop_restaurant',
  'waterfall',
  'cafe_nearby',
  'cafe_opposite',
  'local_hill',
  'lonavala'
];

export function computeTrafficProfile(timingId, destinationId = null) {
  const timing = TIMINGS[timingId];
  const dest = destinationId ? DESTINATIONS[destinationId] : null;
  const trafficMult = dest ? dest.trafficMultiplier : 1.0;
  const truckShift = dest ? dest.truckShift : 0.0;
  const density = Math.max(0.1, Math.min(1.35, timing.trafficBase * trafficMult));
  const truckShare = Math.max(0.05, Math.min(0.78, timing.truckShare + truckShift));
  const vehicleCount = Math.round(10 + density * 46);

  let levelText = 'Medium';
  if (density < 0.22) levelText = 'Very Light';
  else if (density < 0.4) levelText = 'Light';
  else if (density < 0.65) levelText = 'Moderate';
  else if (density < 0.92) levelText = 'Busy';
  else levelText = 'Heavy';

  let mixText = 'Mostly cars';
  if (truckShare >= 0.55) mixText = 'Heavy trucks';
  else if (truckShare >= 0.35) mixText = 'Cars & trucks';
  else if (truckShare <= 0.14) mixText = 'Dense cars';

  return {
    density,
    truckShare,
    vehicleCount,
    summary: `${levelText} · ${mixText}`
  };
}
