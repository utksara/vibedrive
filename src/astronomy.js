// Real-time astronomical calculator for Pune (18.5204° N, 73.8567° E, IST UTC+5:30).
// Computes exact Sun, Moon (position + phase), and Star positions for the current calendar day
// at any chosen drive timing within that 24-hour day.

import * as THREE from 'three';
import { PUNE_COORDS, TIMINGS } from './config.js';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

function normalizeDeg(deg) {
  let r = deg % 360;
  if (r < 0) r += 360;
  return r;
}

function julianDateFromUtcMs(utcMs) {
  return utcMs / 86400000 + 2440587.5;
}

function getPuneCalendarDate(now = new Date()) {
  const puneMs = now.getTime() + PUNE_COORDS.tzOffsetMinutes * 60000;
  const d = new Date(puneMs);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate()
  };
}

function puneLocalToUtcMs(year, month, day, localHourFloat) {
  const wholeHours = Math.floor(localHourFloat);
  const remMin = (localHourFloat - wholeHours) * 60;
  const mins = Math.floor(remMin);
  const secs = Math.round((remMin - mins) * 60);
  const localAsUtc = Date.UTC(year, month - 1, day, wholeHours, mins, secs);
  return localAsUtc - PUNE_COORDS.tzOffsetMinutes * 60000;
}

// Compute Sun's ecliptic/equatorial coordinates at Julian Date JD
function computeSunEquatorial(jd) {
  const T = (jd - 2451545.0) / 36525.0;
  const L0 = normalizeDeg(280.46646 + 36000.76983 * T + 0.0003032 * T * T);
  const M = normalizeDeg(357.52911 + 35999.05029 * T - 0.0001537 * T * T);
  const Mrad = M * DEG2RAD;
  const C =
    (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(Mrad) +
    (0.019993 - 0.000101 * T) * Math.sin(2 * Mrad) +
    0.000289 * Math.sin(3 * Mrad);
  const trueLon = normalizeDeg(L0 + C);
  const omega = (125.04 - 1934.136 * T) * DEG2RAD;
  const lambda = normalizeDeg(trueLon - 0.00569 - 0.00478 * Math.sin(omega));
  const eps0 = 23.439291 - 0.0130042 * T;
  const eps = (eps0 + 0.00256 * Math.cos(omega)) * DEG2RAD;
  const lamRad = lambda * DEG2RAD;

  const sinDec = Math.sin(eps) * Math.sin(lamRad);
  const dec = Math.asin(Math.max(-1, Math.min(1, sinDec)));
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lamRad), Math.cos(lamRad));

  // Equation of time in minutes
  const y = Math.tan(eps / 2) ** 2;
  const L0rad = L0 * DEG2RAD;
  const e = 0.016708634 - 0.000042037 * T;
  const eqTimeRad =
    y * Math.sin(2 * L0rad) -
    2 * e * Math.sin(Mrad) +
    4 * e * y * Math.sin(Mrad) * Math.cos(2 * L0rad) -
    0.5 * y * y * Math.sin(4 * L0rad) -
    1.25 * e * e * Math.sin(2 * Mrad);
  const eqTimeMinutes = 4 * eqTimeRad * RAD2DEG;

  return {
    raDeg: normalizeDeg(ra * RAD2DEG),
    decDeg: dec * RAD2DEG,
    lambdaDeg: lambda,
    eqTimeMinutes
  };
}

// Compute Pune's real sunrise, solar noon, and sunset hours (local IST float hours) for a calendar date
function computePuneSunTimes(year, month, day) {
  const noonUtc = puneLocalToUtcMs(year, month, day, 12.0);
  const sun = computeSunEquatorial(julianDateFromUtcMs(noonUtc));
  const latRad = PUNE_COORDS.lat * DEG2RAD;
  const decRad = sun.decDeg * DEG2RAD;

  // Solar noon in IST minutes: 720 - 4*lon - eqTime + tzOffset
  const solarNoonMin = 720 - 4 * PUNE_COORDS.lon - sun.eqTimeMinutes + PUNE_COORDS.tzOffsetMinutes;
  const cosH0 =
    (Math.sin(-0.833 * DEG2RAD) - Math.sin(latRad) * Math.sin(decRad)) /
    (Math.cos(latRad) * Math.cos(decRad));
  const h0Deg = Math.acos(Math.max(-1, Math.min(1, cosH0))) * RAD2DEG;
  const halfDayMin = h0Deg * 4;

  return {
    sunriseHour: (solarNoonMin - halfDayMin) / 60,
    solarNoonHour: solarNoonMin / 60,
    sunsetHour: (solarNoonMin + halfDayMin) / 60
  };
}

// Compute Moon's equatorial coordinates (Meeus Ch. 47 principal periodic terms)
function computeMoonEquatorial(jd) {
  const T = (jd - 2451545.0) / 36525.0;
  const Lp = normalizeDeg(218.3164477 + 481267.88123421 * T);
  const D = normalizeDeg(297.8501921 + 445267.1114034 * T) * DEG2RAD;
  const M = normalizeDeg(357.5291092 + 35999.0502909 * T) * DEG2RAD;
  const Mp = normalizeDeg(134.9633964 + 477198.8675055 * T) * DEG2RAD;
  const F = normalizeDeg(93.272095 + 483202.0175233 * T) * DEG2RAD;

  const dL =
    6.288774 * Math.sin(Mp) +
    1.274027 * Math.sin(2 * D - Mp) +
    0.658314 * Math.sin(2 * D) +
    0.213618 * Math.sin(2 * Mp) -
    0.185116 * Math.sin(M) -
    0.114332 * Math.sin(2 * F) +
    0.058793 * Math.sin(2 * D - 2 * Mp) +
    0.057066 * Math.sin(2 * D - M - Mp) +
    0.053322 * Math.sin(2 * D + Mp) +
    0.045758 * Math.sin(2 * D - M) -
    0.040923 * Math.sin(Mp - M) -
    0.03472 * Math.sin(D) -
    0.030383 * Math.sin(Mp + M) +
    0.015327 * Math.sin(2 * D - 2 * F);

  const dB =
    5.128122 * Math.sin(F) +
    0.280602 * Math.sin(Mp + F) +
    0.277693 * Math.sin(Mp - F) +
    0.173237 * Math.sin(2 * D - F) +
    0.055413 * Math.sin(2 * D - Mp + F) +
    0.046271 * Math.sin(2 * D - Mp - F) +
    0.032573 * Math.sin(2 * D + F) +
    0.017198 * Math.sin(2 * Mp + F);

  const lon = normalizeDeg(Lp + dL) * DEG2RAD;
  const lat = dB * DEG2RAD;
  const eps = (23.439291 - 0.0130042 * T) * DEG2RAD;

  const sinDec = Math.sin(lat) * Math.cos(eps) + Math.cos(lat) * Math.sin(eps) * Math.sin(lon);
  const dec = Math.asin(Math.max(-1, Math.min(1, sinDec)));
  const ra = Math.atan2(
    Math.sin(lon) * Math.cos(eps) - Math.tan(lat) * Math.sin(eps),
    Math.cos(lon)
  );

  return {
    raDeg: normalizeDeg(ra * RAD2DEG),
    decDeg: dec * RAD2DEG,
    lonDeg: normalizeDeg(Lp + dL)
  };
}

// Local Sidereal Time in degrees for Pune
function computeLocalSiderealDeg(jd) {
  const d = jd - 2451545.0;
  const T = d / 36525.0;
  const gmst = normalizeDeg(280.46061837 + 360.98564736629 * d + 0.000387933 * T * T);
  return normalizeDeg(gmst + PUNE_COORDS.lon);
}

// Convert Equatorial (RA deg, Dec deg) -> Horizontal (Alt deg, Az deg clockwise from North)
export function equatorialToHorizontal(raDeg, decDeg, lstDeg, latDeg = PUNE_COORDS.lat) {
  const ha = normalizeDeg(lstDeg - raDeg) * DEG2RAD;
  const dec = decDeg * DEG2RAD;
  const lat = latDeg * DEG2RAD;

  const sinAlt = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha);
  const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));

  const y = -Math.sin(ha) * Math.cos(dec);
  const x = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(ha);
  const az = normalizeDeg(Math.atan2(y, x) * RAD2DEG);

  return { altDeg: alt * RAD2DEG, azDeg: az };
}

// Convert Horizontal (Alt deg, Az deg) -> Three.js world unit vector (-Z = North, +X = East, +Y = Up)
export function horizontalToVector3(altDeg, azDeg) {
  const alt = altDeg * DEG2RAD;
  const az = azDeg * DEG2RAD;
  const cosAlt = Math.cos(alt);
  return new THREE.Vector3(cosAlt * Math.sin(az), Math.sin(alt), -cosAlt * Math.cos(az)).normalize();
}

export function azimuthToCompass(azDeg) {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return dirs[Math.round(normalizeDeg(azDeg) / 22.5) % 16];
}

function getMoonPhaseName(elongationDeg) {
  const e = normalizeDeg(elongationDeg);
  if (e < 14 || e >= 346) return 'New Moon';
  if (e < 76) return 'Waxing Crescent';
  if (e < 104) return 'First Quarter';
  if (e < 166) return 'Waxing Gibbous';
  if (e < 194) return 'Full Moon';
  if (e < 256) return 'Waning Gibbous';
  if (e < 284) return 'Last Quarter';
  return 'Waning Crescent';
}

export function formatHourIST(hourFloat) {
  let h = ((hourFloat % 24) + 24) % 24;
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} IST`;
}

// Compute complete astronomical snapshot for Pune on the current date at the chosen timing
export function computePuneAstronomy(timingId, now = new Date()) {
  const timing = TIMINGS[timingId];
  const cal = getPuneCalendarDate(now);
  const sunTimes = computePuneSunTimes(cal.year, cal.month, cal.day);

  let localHour = 12;
  if (timing.timeMode === 'beforeSunrise') {
    localHour = sunTimes.sunriseHour + timing.timeOffsetHours;
  } else if (timing.timeMode === 'afterSunrise') {
    localHour = sunTimes.sunriseHour + timing.timeOffsetHours;
  } else if (timing.timeMode === 'afterNoon') {
    localHour = sunTimes.solarNoonHour + timing.timeOffsetHours;
  } else if (timing.timeMode === 'beforeSunset') {
    localHour = sunTimes.sunsetHour + timing.timeOffsetHours;
  } else if (timing.timeMode === 'afterSunset') {
    localHour = sunTimes.sunsetHour + timing.timeOffsetHours;
  } else {
    localHour = timing.fixedHour;
  }
  localHour = ((localHour % 24) + 24) % 24;

  const utcMs = puneLocalToUtcMs(cal.year, cal.month, cal.day, localHour);
  const jd = julianDateFromUtcMs(utcMs);
  const lstDeg = computeLocalSiderealDeg(jd);

  const sunEq = computeSunEquatorial(jd);
  const sunHor = equatorialToHorizontal(sunEq.raDeg, sunEq.decDeg, lstDeg);
  const sunDir = horizontalToVector3(sunHor.altDeg, sunHor.azDeg);

  const moonEq = computeMoonEquatorial(jd);
  const moonHor = equatorialToHorizontal(moonEq.raDeg, moonEq.decDeg, lstDeg);
  const moonDir = horizontalToVector3(moonHor.altDeg, moonHor.azDeg);

  // Geocentric angular elongation between Sun and Moon
  const cosPsi = Math.max(
    -1,
    Math.min(
      1,
      Math.sin(sunEq.decDeg * DEG2RAD) * Math.sin(moonEq.decDeg * DEG2RAD) +
        Math.cos(sunEq.decDeg * DEG2RAD) *
          Math.cos(moonEq.decDeg * DEG2RAD) *
          Math.cos((sunEq.raDeg - moonEq.raDeg) * DEG2RAD)
    )
  );
  const illumination = (1 - cosPsi) * 0.5;
  const eclipticElongation = normalizeDeg(moonEq.lonDeg - sunEq.lambdaDeg);
  const phaseName = getMoonPhaseName(eclipticElongation);

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dateLabel = `${months[cal.month - 1]} ${cal.day}, ${cal.year}`;

  const moonSummary =
    moonHor.altDeg > 1
      ? `${phaseName} ${Math.round(illumination * 100)}% (${Math.round(moonHor.altDeg)}° ${azimuthToCompass(moonHor.azDeg)})`
      : `${phaseName} ${Math.round(illumination * 100)}% (below horizon)`;

  return {
    dateLabel,
    timeLabel: formatHourIST(localHour),
    localHour,
    jd,
    lstDeg,
    sunTimes,
    sun: { ...sunHor, dir: sunDir },
    moon: {
      ...moonHor,
      dir: moonDir,
      illumination,
      phaseName,
      summary: moonSummary,
      isUp: moonHor.altDeg > -1.5
    }
  };
}

// Curated J2000 bright star catalog [RA hours, Dec deg, magnitude, hex spectral tint]
const BRIGHT_STARS = [
  // Winter / Spring & Southern icons visible from Pune (18.5°N)
  [6.752, -16.716, -1.46, 0xcad8ff], // Sirius
  [6.399, -52.696, -0.74, 0xfff4e8], // Canopus
  [14.660, -60.834, -0.27, 0xfff1d6], // Alpha Centauri
  [14.261, 19.182, -0.05, 0xffcc88], // Arcturus
  [18.616, 38.784, 0.03, 0xd4e2ff], // Vega
  [5.278, 45.998, 0.08, 0xffe9ba], // Capella
  [5.242, -8.202, 0.13, 0xbcd4ff], // Rigel
  [7.655, 5.225, 0.34, 0xfff6e5], // Procyon
  [5.919, 7.407, 0.42, 0xffaa66], // Betelgeuse
  [1.629, -57.237, 0.46, 0xb8d0ff], // Achernar
  [14.064, -60.373, 0.61, 0xb6ceff], // Hadar
  [19.846, 8.868, 0.76, 0xe8efff], // Altair
  [12.443, -63.099, 0.77, 0xb5ceff], // Acrux
  [4.599, 16.509, 0.86, 0xffbe7d], // Aldebaran
  [16.490, -26.432, 0.96, 0xff9a5c], // Antares
  [13.420, -11.161, 0.97, 0xb5d0ff], // Spica
  [7.755, 28.026, 1.14, 0xffdb9c], // Pollux
  [22.961, -29.622, 1.16, 0xe0ebff], // Fomalhaut
  [20.691, 45.280, 1.25, 0xe6efff], // Deneb
  [12.795, -59.689, 1.25, 0xb5cfff], // Mimosa (Crux)
  [10.139, 11.967, 1.35, 0xc9dcff], // Regulus
  [6.977, -28.972, 1.50, 0xb8d1ff], // Adhara
  [7.577, 31.888, 1.58, 0xe0ebff], // Castor
  [17.560, -37.104, 1.62, 0xbfd4ff], // Shaula
  [12.519, -57.113, 1.63, 0xffb370], // Gacrux
  [5.419, 6.350, 1.64, 0xc2d7ff], // Bellatrix
  [5.438, 28.607, 1.65, 0xc9dcff], // Elnath
  [5.604, -1.202, 1.69, 0xbfd4ff], // Alnilam (Orion's Belt)
  [5.679, -1.943, 1.77, 0xbdd3ff], // Alnitak
  [5.533, -0.299, 2.23, 0xc2d7ff], // Mintaka
  [5.796, -9.670, 2.06, 0xc4d8ff], // Saiph
  [11.062, 61.751, 1.79, 0xffdc9e], // Dubhe (Big Dipper)
  [11.031, 56.382, 2.37, 0xe2ecff], // Merak
  [11.897, 53.695, 2.44, 0xdfebff], // Phecda
  [12.257, 57.033, 3.31, 0xe4edff], // Megrez
  [12.900, 55.960, 1.77, 0xdfebff], // Alioth
  [13.399, 54.925, 2.23, 0xe3ecff], // Mizar
  [13.792, 49.313, 1.86, 0xc4d8ff], // Alkaid
  [2.530, 89.264, 1.98, 0xfff0cc], // Polaris
  [0.153, 59.150, 2.27, 0xfff1d8], // Caph (Cassiopeia)
  [0.675, 56.537, 2.23, 0xffd796], // Schedar
  [0.945, 60.717, 2.47, 0xc2d7ff], // Gamma Cas
  [1.430, 60.235, 2.68, 0xe2ecff], // Ruchbah
  [2.119, 23.462, 2.00, 0xffcf8f], // Hamal
  [3.405, 49.861, 1.80, 0xfff0ce], // Mirfak
  [3.136, 40.956, 2.12, 0xcad9ff], // Algol
  [3.791, 24.105, 2.87, 0xbcd4ff], // Alcyone (Pleiades)
  [5.992, 44.947, 1.90, 0xe2ecff], // Menkalinan
  [9.460, -8.659, 1.98, 0xffc17d], // Alphard
  [11.818, 14.572, 2.14, 0xe6efff], // Denebola
  [17.582, 12.560, 2.08, 0xe2ecff], // Rasalhague
  [20.370, 40.257, 2.20, 0xfff0d0], // Sadr (Cygnus)
  [20.770, 33.970, 2.46, 0xffd796], // Gienah
  [19.512, 27.960, 3.08, 0xffd494], // Albireo
  [21.736, 9.875, 2.39, 0xffc680], // Enif
  [23.079, 15.205, 2.49, 0xd8e6ff], // Markab (Pegasus)
  [23.063, 28.083, 2.42, 0xffad6c], // Scheat
  [0.220, 15.184, 2.83, 0xc5d8ff], // Algenib
  [0.140, 29.091, 2.06, 0xd1e1ff], // Alpheratz
  [1.162, 35.621, 2.05, 0xffb370], // Mirach
  [2.065, 42.330, 2.10, 0xffca85], // Almach
  [0.726, -17.987, 2.02, 0xffd999], // Diphda
  [6.378, -17.956, 1.98, 0xc2d6ff], // Mirzam
  [7.140, -26.393, 1.84, 0xfff0ce], // Wezen
  [8.159, -40.003, 1.75, 0xbcd4ff], // Regor
  [8.375, -59.510, 1.86, 0xffc987], // Avior
  [9.220, -43.433, 2.21, 0xffd394], // Suhail
  [18.403, -34.385, 1.85, 0xd4e3ff], // Kaus Australis
  [18.921, -26.297, 2.02, 0xc7daff], // Nunki
  [17.622, -42.998, 1.87, 0xfff0d0], // Sargas
  [15.578, 26.715, 2.23, 0xdeebff], // Alphecca
  [14.845, 74.156, 2.08, 0xffc07a], // Kochab
  [17.943, 51.489, 2.23, 0xffbb73], // Eltanin
  [6.629, 16.399, 1.93, 0xe4edff], // Alhena
  [10.333, 19.842, 2.08, 0xffd594] // Algieba
];

// Deterministic PRNG so the background celestial sphere is physically consistent every day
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

let cachedCelestialCatalog = null;

function getCelestialCatalog() {
  if (cachedCelestialCatalog) return cachedCelestialCatalog;
  const catalog = [];

  for (const [raH, decDeg, mag, hex] of BRIGHT_STARS) {
    const c = new THREE.Color(hex);
    catalog.push({ raDeg: raH * 15, decDeg, mag, r: c.r, g: c.g, b: c.b });
  }

  // Real North Galactic Pole (J2000): RA = 192.8595°, Dec = +27.1284°
  const ngpRa = 192.8595 * DEG2RAD;
  const ngpDec = 27.1284 * DEG2RAD;
  const ngpVec = new THREE.Vector3(
    Math.cos(ngpDec) * Math.cos(ngpRa),
    Math.cos(ngpDec) * Math.sin(ngpRa),
    Math.sin(ngpDec)
  );
  const tmpUp = new THREE.Vector3(0, 0, 1);
  const galU = new THREE.Vector3().crossVectors(tmpUp, ngpVec).normalize();
  const galV = new THREE.Vector3().crossVectors(ngpVec, galU).normalize();

  const rand = mulberry32(20261227);
  const spectralPalette = [
    new THREE.Color(0xc2d7ff),
    new THREE.Color(0xe6eeff),
    new THREE.Color(0xfff6e8),
    new THREE.Color(0xffe1b5),
    new THREE.Color(0xffc387)
  ];

  // 750 uniform celestial sphere stars + 450 Milky Way plane stars
  for (let i = 0; i < 1200; i++) {
    let raDeg;
    let decDeg;
    let mag;

    if (i < 750) {
      raDeg = rand() * 360;
      decDeg = Math.asin(2 * rand() - 1) * RAD2DEG;
      mag = 2.6 + Math.pow(rand(), 0.72) * 3.1;
    } else {
      // Concentrated near galactic equator for subtle realistic Milky Way band
      const l = rand() * Math.PI * 2;
      const b = (rand() + rand() + rand() - 1.5) * 0.24; // Gaussian-like latitude spread
      const dir = new THREE.Vector3()
        .addScaledVector(galU, Math.cos(b) * Math.cos(l))
        .addScaledVector(galV, Math.cos(b) * Math.sin(l))
        .addScaledVector(ngpVec, Math.sin(b))
        .normalize();
      decDeg = Math.asin(Math.max(-1, Math.min(1, dir.z))) * RAD2DEG;
      raDeg = normalizeDeg(Math.atan2(dir.y, dir.x) * RAD2DEG);
      mag = 3.2 + rand() * 2.7;
    }

    const col = spectralPalette[Math.floor(rand() * spectralPalette.length)];
    catalog.push({ raDeg, decDeg, mag, r: col.r, g: col.g, b: col.b });
  }

  cachedCelestialCatalog = catalog;
  return catalog;
}

// Build positioned 3D star buffers on a celestial sphere of radius `radius` for a given Pune LST
export function buildStarFieldData(lstDeg, radius = 2150) {
  const catalog = getCelestialCatalog();
  const positions = [];
  const colors = [];
  const sizes = [];

  for (let i = 0; i < catalog.length; i++) {
    const s = catalog[i];
    const hor = equatorialToHorizontal(s.raDeg, s.decDeg, lstDeg);
    if (hor.altDeg < -2) continue; // Only include stars above/near Pune's horizon

    const v = horizontalToVector3(hor.altDeg, hor.azDeg);
    positions.push(v.x * radius, v.y * radius, v.z * radius);

    // Atmospheric extinction near the horizon
    const altFade = Math.max(0, Math.min(1, (hor.altDeg + 1) / 14));
    const lum = Math.pow(10, -0.26 * (s.mag - 1.2));
    const intensity = Math.min(1.6, Math.max(0.22, lum)) * (0.35 + 0.65 * altFade);

    colors.push(s.r * intensity, s.g * intensity, s.b * intensity);
    sizes.push(Math.max(1.6, Math.min(8.5, (5.8 - s.mag) * 1.15)));
  }

  return {
    positions: new Float32Array(positions),
    colors: new Float32Array(colors),
    sizes: new Float32Array(sizes),
    count: positions.length / 3
  };
}
