// Dynamic Loader Architecture for VibeDrive: Pune
// Re-compiles runtime session-dependent systems on every load/timing change:
//   - Real-date Pune astronomy (Sun, Moon phase/position, Sidereal stars)
//   - Live Sky Dome + dynamic PMREM sky reflection environment map for reflective commercial glass towers
//   - Timing-dependent fog, hemisphere/sun/ambient lighting & postprocessing bloom
//   - Dynamic traffic density/vehicle mix & live bus timing illumination

import * as THREE from 'three';
import { TIMINGS } from '../config.js';
import { computePuneAstronomy } from '../astronomy.js';

export class DynamicLoader {
  constructor(renderer) {
    this.kind = 'dynamic';
    this.renderer = renderer;
    this.pmremGenerator = renderer ? new THREE.PMREMGenerator(renderer) : null;
    if (this.pmremGenerator) {
      this.pmremGenerator.compileEquirectangularShader();
    }
    this.currentEnvRT = null;
    this.currentEnvMap = null;
    this.compileCount = 0;
    this.lastTimingId = null;
    this.lastCompiledAt = null;
  }

  // Generate a crisp live procedural sky reflection cubemap (PMREM) matching the active Pune timing & sun!
  // Applied selectively to official/commercial reflective glass facades (and never matte terrain/asphalt).
  _buildSkyReflectionEnvMap(timingId, astro) {
    if (!this.pmremGenerator) return null;
    const cfg = TIMINGS[timingId]?.sky;
    if (!cfg) return null;

    const w = 256;
    const h = 128;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // Vertical atmospheric sky-to-horizon-to-ground gradient
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, cfg.zenith);
    grad.addColorStop(0.24, cfg.upper);
    grad.addColorStop(0.44, cfg.mid);
    grad.addColorStop(0.51, cfg.horizon);
    grad.addColorStop(0.55, cfg.sunGlow);
    grad.addColorStop(0.62, cfg.ground);
    grad.addColorStop(1.0, '#181c24');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Paint bright solar specular hotspot & warm twilight reflection band matching real Pune sun azimuth/elevation!
    const sunDir = astro.sun.dir;
    const az = Math.atan2(sunDir.x, sunDir.z); // -PI..PI
    const elev = Math.asin(Math.max(-1, Math.min(1, sunDir.y))); // -PI/2..PI/2
    const sx = ((az / (Math.PI * 2)) + 0.5) * w;
    const sy = (0.5 - elev / Math.PI) * h;

    const isBrightDay = timingId === 'mid_morning' || timingId === 'afternoon' || timingId === 'pre_evening';
    const isTwilight = timingId === 'early_morning' || timingId === 'dusk';

    if (isBrightDay || isTwilight) {
      const rHalo = isBrightDay ? 56 : 68;
      const sunGrad = ctx.createRadialGradient(sx, sy, 2, sx, sy, rHalo);
      if (isBrightDay) {
        sunGrad.addColorStop(0, 'rgba(255, 252, 236, 1.0)');
        sunGrad.addColorStop(0.22, 'rgba(255, 240, 200, 0.82)');
        sunGrad.addColorStop(0.55, 'rgba(255, 215, 160, 0.32)');
        sunGrad.addColorStop(1, 'rgba(255, 200, 140, 0.0)');
      } else {
        sunGrad.addColorStop(0, 'rgba(255, 198, 132, 0.92)');
        sunGrad.addColorStop(0.32, 'rgba(235, 142, 108, 0.55)');
        sunGrad.addColorStop(1, 'rgba(180, 95, 110, 0.0)');
      }
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, w, h);

      // Soft sunlit cloud reflection streaks in upper hemisphere for rich skyscraper window reflections!
      ctx.fillStyle = isBrightDay ? 'rgba(255, 255, 255, 0.24)' : 'rgba(255, 185, 135, 0.16)';
      for (let i = 0; i < 9; i++) {
        const cx = ((i * 37 + 19) % w);
        const cy = 22 + (i % 4) * 9;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 24 + (i % 3) * 10, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const eqTex = new THREE.CanvasTexture(canvas);
    eqTex.mapping = THREE.EquirectangularReflectionMapping;
    eqTex.colorSpace = THREE.SRGBColorSpace;
    const rt = this.pmremGenerator.fromEquirectangular(eqTex);
    eqTex.dispose();

    if (this.currentEnvRT) this.currentEnvRT.dispose();
    this.currentEnvRT = rt;
    this.currentEnvMap = rt.texture;
    return this.currentEnvMap;
  }

  // Dynamically re-compile sky astronomy, reflections, lights, bloom, and live world timing state
  compileTimingEnvironment({
    timingId,
    date = new Date(),
    scene,
    sky,
    sunLight,
    hemiLight,
    ambientLight,
    bloomPass,
    world,
    player,
    traffic,
    buses
  }) {
    const cfg = TIMINGS[timingId];
    const astro = computePuneAstronomy(timingId, date);
    sky.applyTiming(timingId, astro);

    const skyEnvMap = this._buildSkyReflectionEnvMap(timingId, astro);

    scene.fog.color.set(cfg.fog.color);
    scene.fog.density = cfg.fog.density;

    let lightDir = astro.sun.dir.clone();
    if (lightDir.y < 0.08) {
      lightDir =
        astro.moon.isUp && astro.moon.altDeg > 10
          ? astro.moon.dir.clone()
          : new THREE.Vector3(lightDir.x, 0.28, lightDir.z).normalize();
    }
    sunLight.position.copy(lightDir).multiplyScalar(420);
    sunLight.color.set(cfg.lights.sunColor);
    sunLight.intensity = cfg.lights.sunIntensity;

    hemiLight.color.set(cfg.lights.hemiSky);
    hemiLight.groundColor.set(cfg.lights.hemiGround);
    hemiLight.intensity = cfg.lights.hemiIntensity;

    ambientLight.color.set(cfg.lights.ambientColor);
    ambientLight.intensity = cfg.lights.ambientIntensity;

    this.renderer.toneMappingExposure = cfg.lights.exposure;
    bloomPass.strength = cfg.lights.bloomStrength;
    bloomPass.threshold = cfg.lights.bloomThreshold;
    bloomPass.radius = cfg.lights.bloomRadius;

    if (world?.applyTiming) world.applyTiming(timingId, skyEnvMap);
    if (player?.applyTiming) player.applyTiming(timingId);
    if (traffic?.applyTiming) traffic.applyTiming(timingId);
    if (buses?.applyTiming) buses.applyTiming(timingId);

    this.compileCount++;
    this.lastTimingId = timingId;
    this.lastCompiledAt = new Date().toISOString();

    return { astro, skyEnvMap };
  }

  getStats() {
    return {
      loaderType: 'dynamic',
      compileCount: this.compileCount,
      lastTimingId: this.lastTimingId,
      lastCompiledAt: this.lastCompiledAt,
      hasEnvMap: Boolean(this.currentEnvMap)
    };
  }
}
