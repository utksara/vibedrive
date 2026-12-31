// Static, realistic Pune Sky Dome with custom atmospheric gradient shader,
// static layered procedural clouds, real astronomical Starfield, and true-phase Moon disc.

import * as THREE from 'three';
import { TIMINGS } from './config.js';
import { buildStarFieldData } from './astronomy.js';

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec3 vWorldDir;

  uniform vec3 uZenith;
  uniform vec3 uUpper;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uSunGlow;
  uniform vec3 uAntiHorizon;
  uniform vec3 uGround;
  uniform vec3 uCloudTint;
  uniform vec3 uCloudHighlight;
  uniform vec3 uSunDir;
  uniform float uCloudCoverage;
  uniform float uCloudSharpness;
  uniform float uSunDiscVisibility;

  // Deterministic 2D value noise & FBM for static realistic clouds
  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 5; i++) {
      v += amp * noise2(p);
      p = rot * p * 2.04 + vec2(17.1, 31.7);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float y = dir.y;
    float h = max(y, 0.0);

    // Azimuthal relation to real sun direction (even when sun is slightly below horizon at dawn/dusk)
    vec2 dirXZ = normalize(dir.xz + vec2(1e-5));
    vec2 sunXZ = normalize(uSunDir.xz + vec2(1e-5));
    float sunAzAlign = clamp(dot(dirXZ, sunXZ) * 0.5 + 0.5, 0.0, 1.0);
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);

    // Realistic multi-band vertical atmospheric gradient
    vec3 horizonBase = mix(uAntiHorizon, uHorizon, pow(sunAzAlign, 1.25));
    vec3 skyCol = horizonBase;
    skyCol = mix(skyCol, uMid, smoothstep(0.0, 0.17, h));
    skyCol = mix(skyCol, uUpper, smoothstep(0.14, 0.44, h));
    skyCol = mix(skyCol, uZenith, smoothstep(0.38, 0.88, h));

    // Directional horizon glow toward real solar azimuth (twilight band / golden haze)
    float horizonBand = exp(-h * 7.2) * pow(sunAzAlign, 2.3);
    skyCol = mix(skyCol, uSunGlow, clamp(horizonBand * 0.82, 0.0, 0.88));

    // Broad Mie solar scattering aura
    float mieHalo = pow(sunDot, 7.0) * 0.34 + pow(sunDot, 48.0) * 0.45;
    float sunHeightMask = smoothstep(-0.22, 0.12, uSunDir.y);
    skyCol += uSunGlow * mieHalo * (0.25 + 0.75 * sunHeightMask) * smoothstep(-0.02, 0.06, y);

    // Crisp realistic solar disc when sun is above the horizon
    if (uSunDiscVisibility > 0.01 && uSunDir.y > -0.02) {
      float disc = smoothstep(0.99935, 0.99985, sunDot);
      float corona = pow(sunDot, 240.0) * 0.85;
      skyCol += (vec3(1.0, 0.97, 0.9) * disc * 2.2 + uSunGlow * corona) * uSunDiscVisibility * smoothstep(-0.01, 0.03, y);
    }

    // Static, realistic layered atmospheric clouds (completely stationary)
    if (y > 0.012 && uCloudCoverage > 0.01) {
      vec2 cloudUV = dir.xz / (y + 0.16);
      // Gentle domain warping for natural wispy stratocumulus / cirrus shapes
      float warp1 = fbm(cloudUV * 0.42 + vec2(3.1, 7.4));
      float warp2 = fbm(cloudUV * 0.42 + vec2(11.3, -4.8));
      vec2 warped = cloudUV * 0.68 + vec2(warp1, warp2) * 0.75;

      float baseCloud = fbm(warped);
      float fineDetail = fbm(warped * 2.4 + vec2(5.2, 2.9));
      float density = baseCloud * 0.74 + fineDetail * 0.26;

      // Layered clouds with richer daylight & twilight definition (completely static)
      float threshold = 1.0 - uCloudCoverage;
      float cloudMask = smoothstep(threshold - 0.14, threshold + (0.24 - uCloudSharpness * 0.12), density);

      // Perspective fade near horizon so distant clouds dissolve seamlessly into mist
      float horizonFade = smoothstep(0.015, 0.16, y);
      cloudMask *= horizonFade;

      // Directional sunlight illumination on cloud edges & undersides
      float litEdge = smoothstep(0.28, 0.72, fineDetail) * (0.42 + 0.58 * pow(sunAzAlign, 1.35));
      float silverLining = pow(sunDot, 9.0) * 0.6;
      vec3 cloudColor = mix(uCloudTint, uCloudHighlight, clamp(litEdge + silverLining, 0.0, 1.0));
      // Blend distant clouds subtly toward horizon haze
      cloudColor = mix(horizonBase, cloudColor, smoothstep(0.025, 0.22, y));

      skyCol = mix(skyCol, cloudColor, cloudMask * 0.86);
    }

    // Below-horizon ground reflection continuity
    if (y < 0.0) {
      skyCol = mix(horizonBase, uGround, smoothstep(0.0, -0.18, y));
    }

    gl_FragColor = vec4(skyCol, 1.0);
  }
`;

const STAR_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  varying vec3 vColor;
  varying float vElev;

  void main() {
    vColor = color;
    vElev = normalize(position).y;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (1.25 + 0.28 * smoothstep(0.0, 0.5, vElev));
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const STAR_FRAGMENT_SHADER = /* glsl */ `
  precision mediump float;
  varying vec3 vColor;
  varying float vElev;
  uniform float uStarVisibility;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;
    float core = smoothstep(0.5, 0.04, d);
    float spark = pow(core, 2.2);
    float horizonMask = smoothstep(0.01, 0.16, vElev);
    float alpha = spark * uStarVisibility * horizonMask;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(vColor * (1.0 + core * 0.45), alpha);
  }
`;

const MOON_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const MOON_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  varying vec2 vUv;

  uniform vec3 uMoonDir;
  uniform vec3 uSunDir;
  uniform vec3 uRight;
  uniform vec3 uUp;
  uniform float uMoonGlow;
  uniform float uDayFade;
  uniform float uMoonAltRad;
  uniform float uIllumination;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  vec2 hash2(vec2 p) {
    return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = rot * p * 2.08 + vec2(3.1, 1.7);
      a *= 0.5;
    }
    return v;
  }

  // Subtle multi-scale lunar impact crater relief
  float craterField(vec2 p, float scale) {
    vec2 g = floor(p * scale);
    vec2 f = fract(p * scale);
    float dMin = 1.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 o = vec2(float(i), float(j));
        vec2 r = o + hash2(g + o) - f;
        float d = length(r);
        dMin = min(dMin, d);
      }
    }
    // Soft bowl depression + subtle raised ejecta rim
    float rim = exp(-pow((dMin - 0.34) * 9.0, 2.0)) * 0.22;
    float bowl = smoothstep(0.05, 0.33, dMin);
    return bowl * 0.14 + rim;
  }

  // Authentic near-side lunar maria basin layout (Procellarum, Imbrium, Serenitatis, Tranquillitatis, Crisium, Nubium)
  float lunarSurfaceAlbedo(vec2 sp) {
    // Spherical projection warp so markings curve naturally over the lunar globe
    vec2 q = sp / (0.65 + 0.35 * sqrt(max(0.0, 1.0 - dot(sp, sp))));
    vec2 warp = vec2(fbm(q * 2.6 + vec2(1.4, 2.1)), fbm(q * 2.6 + vec2(5.7, -1.9))) - 0.5;
    vec2 wq = q + warp * 0.24;

    float mare = 0.0;
    // Oceanus Procellarum (west)
    mare = max(mare, smoothstep(0.56, 0.14, length((wq - vec2(-0.42, 0.08)) * vec2(1.1, 0.72))));
    // Mare Imbrium (north-west)
    mare = max(mare, smoothstep(0.42, 0.10, length(wq - vec2(-0.18, 0.34))));
    // Mare Serenitatis (north-east)
    mare = max(mare, smoothstep(0.32, 0.08, length(wq - vec2(0.20, 0.28))));
    // Mare Tranquillitatis & Fecunditatis (east)
    mare = max(mare, smoothstep(0.36, 0.08, length((wq - vec2(0.36, 0.02)) * vec2(0.95, 1.15))));
    // Mare Crisium (far east oval)
    mare = max(mare, smoothstep(0.20, 0.05, length((wq - vec2(0.64, 0.16)) * vec2(1.3, 1.0))));
    // Mare Nubium (south-west)
    mare = max(mare, smoothstep(0.34, 0.09, length(wq - vec2(-0.20, -0.28))) * 0.85);

    // Fine highland regolith grain + crater detail + Tycho southern bright highland rays
    float grain = fbm(q * 6.5 + vec2(2.3, 4.1));
    float craters = craterField(q + vec2(0.3, -0.2), 4.6) * 0.6 + craterField(q + vec2(-1.1, 0.7), 10.5) * 0.4;
    float tychoGlow = smoothstep(0.28, 0.02, length(q - vec2(-0.08, -0.58))) * 0.18;

    float highland = 0.76 + (grain - 0.5) * 0.24 + (craters - 0.14) * 0.45 + tychoGlow;
    float basalt = 0.34 + (grain - 0.5) * 0.16 + (craters - 0.14) * 0.22;
    return clamp(mix(highland, basalt, mare * 0.88), 0.18, 0.96);
  }

  void main() {
    // Billboard coordinates centered in [-1, 1]; inner 0.44 is lunar disc, outer is subtle atmospheric glow
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float discR = 0.44;
    if (r > 1.0) discard;

    // Physically-inspired Rayleigh + Mie atmospheric extinction vs Moon elevation!
    // Near horizon (0°..18°): long airmass scatters away blue/green -> darker, deeper copper-red harvest Moon.
    // Overhead (55°..90°): ~1 airmass -> crisp, brighter silver-ivory Moon.
    float sinAlt = max(0.0, sin(max(0.0, uMoonAltRad)));
    float airmass = 1.0 / (sinAlt + 0.095);
    float extraAir = max(0.0, airmass - 1.0);
    vec3 extinction = exp(-vec3(0.17, 0.40, 0.80) * extraAir);
    // Subtle extra horizon dimming & warm atmospheric tint near 0°..12°
    float horizonFactor = 1.0 - smoothstep(0.0, 0.36, sinAlt);
    vec3 atmoTint = extinction * mix(vec3(1.0, 0.99, 0.96), vec3(1.02, 0.78, 0.58), horizonFactor * 0.55);

    // Subtle atmospheric scatter halo around the Moon (night/twilight only — daytime sky has no dark-sky halo!)
    float haloStrength = exp(-max(0.0, r - discR) * 6.2) * 0.16 * uMoonGlow * uIllumination * uDayFade * smoothstep(1.0, 0.50, r);
    if (r > discR) {
      vec3 haloCol = vec3(0.86, 0.90, 0.98) * atmoTint * haloStrength;
      gl_FragColor = vec4(haloCol, clamp(haloStrength * 1.15, 0.0, 0.45));
      return;
    }

    // 3D sphere normal on the lunar disc (facing observer along -uMoonDir)
    vec2 sp = p / discR;
    float z = sqrt(max(0.0, 1.0 - dot(sp, sp)));
    vec3 normal = normalize(uRight * sp.x + uUp * sp.y - uMoonDir * z);

    // Micro-rough lunar regolith relief perturbing terminator slightly for organic rocky edge
    float albedo = lunarSurfaceAlbedo(sp);
    float roughRelief = (fbm(sp * 9.0 + vec2(1.1, 3.7)) - 0.5) * 0.08;

    // True solar phase + powdery Lommel-Seeliger lunar reflectance (not shiny plastic!)
    float ndotl = dot(normal, normalize(uSunDir)) + roughRelief;
    float phaseMask = smoothstep(-0.04, 0.11, ndotl);
    float lommel = max(0.0, ndotl) / (max(0.0, ndotl) + max(0.18, z) * 0.52);
    float lunarShade = phaseMask * (0.58 + 0.48 * lommel);

    // === NIGHT / TWILIGHT MOON (crisp cratered silver-ivory overhead, copper-red near horizon) ===
    vec3 mareCol = vec3(0.56, 0.57, 0.60);
    vec3 highlandCol = vec3(0.92, 0.90, 0.85);
    vec3 surfaceCol = mix(mareCol, highlandCol, smoothstep(0.32, 0.78, albedo)) * albedo;
    float baseBrightness = mix(0.92, 1.02, uMoonGlow);
    vec3 nightLitCol = surfaceCol * lunarShade * baseBrightness * atmoTint;
    float earthshine = 0.018 * uMoonGlow * (1.0 - horizonFactor * 0.65);
    vec3 nightDarkCol = surfaceCol * earthshine * vec3(0.75, 0.82, 0.96);
    vec3 nightFinalCol = nightLitCol + nightDarkCol;

    // === DAYLIGHT MOON (pure chalk-white sunlit disc; dark maria softly fade into foreground blue sky!) ===
    // In real daylight, the sunlit atmosphere sits IN FRONT of the Moon, so the Moon NEVER darkens the sky
    // into a grey smudge — highlands read crisp bright white while darker maria appear subtly translucent!
    vec3 dayHorizonWarm = mix(vec3(0.97, 0.98, 1.0), vec3(1.0, 0.94, 0.86), horizonFactor * 0.45);
    float dayRelief = 0.88 + 0.12 * smoothstep(0.28, 0.86, albedo);
    vec3 dayFinalCol = dayHorizonWarm * dayRelief * (0.86 + 0.14 * lommel);

    vec3 finalCol = mix(dayFinalCol, nightFinalCol, uDayFade);

    // Soft atmospheric anti-aliased limb:
    // - Daytime: unlit dark half is 100% transparent (pure sky blue), maria semi-translucent, highlands crisp white!
    // - Nighttime: full disc contrast with gentle earthshine
    float limb = smoothstep(1.0, 0.91, length(sp));
    float nightDarkAlpha = mix(0.22 * uMoonGlow * (1.0 - horizonFactor * 0.5), 0.98, phaseMask);
    float dayHighlandMask = smoothstep(0.20, 0.84, albedo);
    float dayAlpha = phaseMask * mix(0.28, 0.82, dayHighlandMask) * (0.68 + 0.32 * lommel);
    float alpha = limb * mix(dayAlpha, nightDarkAlpha, uDayFade);

    // Atmospheric horizon fade right at 0°..2° so Moon rises seamlessly through Pune horizon haze
    float riseFade = smoothstep(-0.015, 0.045, sinAlt);
    gl_FragColor = vec4(finalCol, clamp(alpha * riseFade, 0.0, 0.98));
  }
`;

export class StaticSkySystem {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);

    // 1. Static Atmospheric Sky Dome (behind expanded distant Sahyadri mountain ridge at r=4700)
    const domeGeo = new THREE.SphereGeometry(6200, 48, 32);
    this.skyUniforms = {
      uZenith: { value: new THREE.Color('#0c1133') },
      uUpper: { value: new THREE.Color('#292052') },
      uMid: { value: new THREE.Color('#6e3766') },
      uHorizon: { value: new THREE.Color('#c75c67') },
      uSunGlow: { value: new THREE.Color('#f29557') },
      uAntiHorizon: { value: new THREE.Color('#2a2854') },
      uGround: { value: new THREE.Color('#121020') },
      uCloudTint: { value: new THREE.Color('#3f244e') },
      uCloudHighlight: { value: new THREE.Color('#e8756c') },
      uSunDir: { value: new THREE.Vector3(0, 0.3, -1) },
      uCloudCoverage: { value: 0.4 },
      uCloudSharpness: { value: 0.5 },
      uSunDiscVisibility: { value: 0.0 }
    };

    const domeMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    });
    this.dome = new THREE.Mesh(domeGeo, domeMat);
    this.dome.renderOrder = -100;
    this.group.add(this.dome);

    // 2. Real Starfield Points (rebuilt for current day + chosen time LST)
    this.starUniforms = {
      uStarVisibility: { value: 0.8 }
    };
    this.starMaterial = new THREE.ShaderMaterial({
      vertexShader: STAR_VERTEX_SHADER,
      fragmentShader: STAR_FRAGMENT_SHADER,
      uniforms: this.starUniforms,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false
    });
    this.starPoints = null;

    // 3. Real Moon Disc Billboard on Celestial Sphere
    this.moonUniforms = {
      uMoonDir: { value: new THREE.Vector3(0, 0.5, -0.86) },
      uSunDir: { value: new THREE.Vector3(0, -0.4, 0.9) },
      uRight: { value: new THREE.Vector3(1, 0, 0) },
      uUp: { value: new THREE.Vector3(0, 1, 0) },
      uMoonGlow: { value: 0.9 },
      uDayFade: { value: 1.0 },
      uMoonAltRad: { value: 0.5 },
      uIllumination: { value: 0.8 }
    };
    const moonGeo = new THREE.PlaneGeometry(566, 566);
    const moonMat = new THREE.ShaderMaterial({
      vertexShader: MOON_VERTEX_SHADER,
      fragmentShader: MOON_FRAGMENT_SHADER,
      uniforms: this.moonUniforms,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      fog: false
    });
    this.moonMesh = new THREE.Mesh(moonGeo, moonMat);
    this.moonMesh.renderOrder = -90;
    this.group.add(this.moonMesh);
  }

  applyTiming(timingId, astro) {
    const cfg = TIMINGS[timingId].sky;

    this.skyUniforms.uZenith.value.set(cfg.zenith);
    this.skyUniforms.uUpper.value.set(cfg.upper);
    this.skyUniforms.uMid.value.set(cfg.mid);
    this.skyUniforms.uHorizon.value.set(cfg.horizon);
    this.skyUniforms.uSunGlow.value.set(cfg.sunGlow);
    this.skyUniforms.uAntiHorizon.value.set(cfg.antiHorizon);
    this.skyUniforms.uGround.value.set(cfg.ground);
    this.skyUniforms.uCloudTint.value.set(cfg.cloudTint);
    this.skyUniforms.uCloudHighlight.value.set(cfg.cloudHighlight);
    this.skyUniforms.uCloudCoverage.value = cfg.cloudCoverage;
    this.skyUniforms.uCloudSharpness.value = cfg.cloudSharpness;
    this.skyUniforms.uSunDiscVisibility.value = cfg.sunDiscVisibility;
    this.skyUniforms.uSunDir.value.copy(astro.sun.dir);

    // Rebuild real starfield for Pune at today's date + selected drive hour
    if (this.starPoints) {
      this.group.remove(this.starPoints);
      this.starPoints.geometry.dispose();
    }
    const starData = buildStarFieldData(astro.lstDeg, 5900);
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starData.positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starData.colors, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(starData.sizes, 1));
    this.starPoints = new THREE.Points(starGeo, this.starMaterial);
    this.starPoints.renderOrder = -95;
    this.starUniforms.uStarVisibility.value = cfg.starVisibility;
    this.group.add(this.starPoints);

    // Position real Moon at its true Pune (Alt, Az) with accurate solar-lit phase!
    if (astro.moon.isUp) {
      this.moonMesh.visible = true;
      const dist = 5600;
      const mDir = astro.moon.dir.clone().normalize();
      this.moonMesh.position.copy(mDir).multiplyScalar(dist);

      // Build STRICT RIGHT-HANDED orthonormal billboard basis (det = +1) with +Z facing camera (-mDir)!
      // Previous left-handed basis (det = -1) corrupted setFromRotationMatrix and culled the Moon!
      const zAxis = mDir.clone().negate();
      const worldUp = new THREE.Vector3(0, 1, 0);
      const right = new THREE.Vector3().crossVectors(worldUp, zAxis);
      if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
      else right.normalize();
      const up = new THREE.Vector3().crossVectors(zAxis, right).normalize();

      const basis = new THREE.Matrix4().makeBasis(right, up, zAxis);
      this.moonMesh.quaternion.setFromRotationMatrix(basis);

      this.moonUniforms.uMoonDir.value.copy(mDir);
      this.moonUniforms.uSunDir.value.copy(astro.sun.dir);
      this.moonUniforms.uRight.value.copy(right);
      this.moonUniforms.uUp.value.copy(up);
      this.moonUniforms.uMoonGlow.value = cfg.moonGlow;
      this.moonUniforms.uMoonAltRad.value = (astro.moon.altDeg * Math.PI) / 180;
      this.moonUniforms.uIllumination.value = astro.moon.illumination;
      // Night/twilight shows full lunar contrast & horizon reddening; daytime shows crisp pale white moon!
      this.moonUniforms.uDayFade.value =
        cfg.starVisibility > 0.1
          ? 1.0
          : timingId === 'pre_evening'
            ? 0.35
            : 0.0;
    } else {
      this.moonMesh.visible = false;
    }
  }

  // Keep sky dome centered on camera so sky stays static at infinity
  syncToCamera(cameraPos) {
    this.group.position.copy(cameraPos);
  }
}
