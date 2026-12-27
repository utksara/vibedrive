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

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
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

  float mariaPattern(vec2 p) {
    float n = 0.0;
    n += 0.50 * noise(p * 3.0 + vec2(1.7, 2.3));
    n += 0.25 * noise(p * 6.2 + vec2(4.1, 1.2));
    n += 0.15 * noise(p * 12.8 + vec2(0.5, 6.7));
    n += 0.10 * noise(p * 24.0);
    return n;
  }

  void main() {
    // Billboard coordinates centered in [-1, 1]; inner 0.46 is lunar disc, outer is subtle atmospheric halo
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float discR = 0.44;

    if (r > 1.0) discard;

    // Soft atmospheric lunar halo outside the disc
    float halo = exp(-max(0.0, r - discR) * 5.2) * 0.28 * uMoonGlow * smoothstep(1.0, 0.55, r);

    if (r > discR) {
      vec3 haloCol = vec3(0.84, 0.89, 1.0) * halo;
      gl_FragColor = vec4(haloCol, halo);
      return;
    }

    // 3D sphere normal on the lunar disc (facing observer along -uMoonDir)
    vec2 sp = p / discR;
    float z = sqrt(max(0.0, 1.0 - dot(sp, sp)));
    vec3 normal = normalize(uRight * sp.x + uUp * sp.y - uMoonDir * z);

    // Exact sunlight direction for true real-date lunar phase & limb tilt!
    float ndotl = dot(normal, normalize(uSunDir));
    float lit = smoothstep(-0.06, 0.14, ndotl);

    // Realistic lunar maria (dark basalt basins) & highlands
    float maria = mariaPattern(sp * 1.45 + vec2(0.25, -0.15));
    vec3 highlands = vec3(0.95, 0.94, 0.89);
    vec3 sea = vec3(0.62, 0.64, 0.68);
    vec3 surface = mix(sea, highlands, smoothstep(0.36, 0.66, maria));

    // Limb softening
    float limb = smoothstep(1.0, 0.88, length(sp));
    // Earthshine faintly visible on unlit side at night; transparent against bright daytime sky
    float earthshine = 0.045 * uMoonGlow;
    vec3 color = surface * (lit * (0.9 + 0.35 * uMoonGlow) + earthshine);

    float alpha = limb * mix(lit * 0.55, 0.98, uDayFade);
    gl_FragColor = vec4(color, clamp(alpha, 0.0, 1.0));
  }
`;

export class StaticSkySystem {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);

    // 1. Static Atmospheric Sky Dome
    const domeGeo = new THREE.SphereGeometry(2400, 48, 32);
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
      uDayFade: { value: 1.0 }
    };
    const moonGeo = new THREE.PlaneGeometry(210, 210);
    const moonMat = new THREE.ShaderMaterial({
      vertexShader: MOON_VERTEX_SHADER,
      fragmentShader: MOON_FRAGMENT_SHADER,
      uniforms: this.moonUniforms,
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
    const starData = buildStarFieldData(astro.lstDeg, 2220);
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
      const dist = 2050;
      const mDir = astro.moon.dir.clone().normalize();
      this.moonMesh.position.copy(mDir).multiplyScalar(dist);
      this.moonMesh.lookAt(0, 0, 0);

      // Compute billboard basis vectors in world space so 3D sphere shading aligns with real Sun vector
      const worldUp = new THREE.Vector3(0, 1, 0);
      const right = new THREE.Vector3().crossVectors(worldUp, mDir);
      if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
      else right.normalize();
      const up = new THREE.Vector3().crossVectors(mDir, right).normalize();

      // Ensure mesh orientation matches (right, up)
      const basis = new THREE.Matrix4().makeBasis(right, up, mDir.clone().negate());
      this.moonMesh.quaternion.setFromRotationMatrix(basis);

      this.moonUniforms.uMoonDir.value.copy(mDir);
      this.moonUniforms.uSunDir.value.copy(astro.sun.dir);
      this.moonUniforms.uRight.value.copy(right);
      this.moonUniforms.uUp.value.copy(up);
      this.moonUniforms.uMoonGlow.value = cfg.moonGlow;
      // Night/twilight shows full contrast; daytime shows subtle pale moon
      this.moonUniforms.uDayFade.value = cfg.starVisibility > 0.1 ? 1.0 : 0.28;
    } else {
      this.moonMesh.visible = false;
    }
  }

  // Keep sky dome centered on camera so sky stays static at infinity
  syncToCamera(cameraPos) {
    this.group.position.copy(cameraPos);
  }
}
