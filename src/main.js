// VibeDrive: Pune — Open-World Static Pune Map + True 3D Free Driving +
// Always-Visible Bottom-Left Minimap + Live GPS Routing + Online YouTube / Offline Synth Radio.

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

import { DESTINATIONS, TIMINGS, computeTrafficProfile } from './config.js';
import { computePuneAstronomy } from './astronomy.js';
import { StaticSkySystem } from './sky.js';
import { StaticPuneMap } from './map.js';
import { PuneWorld } from './world.js';
import { PlayerCar } from './car.js';
import { TrafficSystem } from './traffic.js';
import { VibeRadio } from './audio.js';
import { VibeUI } from './ui.js';
import { StaticPuneMinimap } from './minimap.js';

class VibeDriveGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.mode = 'menu'; // 'menu' | 'driving' | 'arrived_destination' | 'arrived_home'
    this.activeTask = 'to_destination'; // 'to_destination' | 'to_home'
    this.timingId = 'dusk';
    this.destinationId = 'hilltop_restaurant';
    this.paintId = 'ivory';
    this.show3DGpsLine = true;
    this.initialRouteDist = 1500;
    this.activeRoute = { points: [], distanceMeters: 0, nodePath: [] };
    this.gpsRecomputeTimer = 0;

    this.input = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      brake: false
    };

    this._initRenderer();
    this._initScene();
    this._initSystems();
    this._bindKeyboard();
    this._bindMouseLook();

    // Build ONE permanent static Pune open-world map containing Home + all 5 destinations!
    this.map = new StaticPuneMap();
    this.world.buildStaticWorld(this.map, this.timingId);
    this.minimap = new StaticPuneMinimap(
      this.ui.el.minimapCanvas,
      this.map,
      (landmarkId) => this.navigateToLandmarkOnMap(landmarkId)
    );

    // Spawn player at Home facing North down the Pune boulevard
    const home = this.map.nodes.home;
    this.player.placeAt(home.x - 4.5, home.z - 16, Math.PI, this.map);
    this.traffic.populate(this.map, this.timingId, this.destinationId);

    this.applyTiming(this.timingId);
    this.ui.selectTiming(this.timingId);
    this._recomputeGpsRoute(true);

    // Verification & debug hooks
    window.__vibedrive = {
      setTiming: (id) => {
        if (TIMINGS[id]) this.ui.selectTiming(id);
      },
      setDestination: (id) => {
        if (DESTINATIONS[id]) this.ui.selectDestination(id);
      },
      startDrive: () => this.startDriveToDestination(),
      startDriveHome: () => this.startDriveHome(),
      openMenu: () => this.openMenu(),
      placeCar: (x, z, yaw, speed = 0) => {
        this.player.placeAt(x, z, yaw, this.map);
        this.player.speed = speed;
        this._recomputeGpsRoute(true);
      },
      setCameraMode: (idx) => {
        this.player.cameraModeIndex = idx % 4;
        this.player.cameraInitialized = false;
        this.ui.updateCameraLabel(this.player.getCameraModeName());
      },
      setMusicMode: (m) => this.radio.setMusicMode(m).then((res) => this.ui.updateMusicMode(res)),
      toggleHud: (show) => this.ui.toggleHudVisibility(show),
      setInput: (partial) => Object.assign(this.input, partial),
      getTreeStats: () => ({
        speciesCount: this.world.treeSystem?.speciesList?.length || 0,
        counts: this.world.treeSystem?.speciesCounts || {}
      }),
      getCityLightStats: () => ({
        ...this.world.lastCityLightStats,
        playerHeadlightsOn: this.player.headlightsOn,
        playerHeadlightIntensity: this.player.headlightSpot.intensity
      }),
      getState: () => ({
        mode: this.mode,
        activeTask: this.activeTask,
        timingId: this.timingId,
        destinationId: this.destinationId,
        carPos: { x: this.player.pos.x, y: this.player.pos.y, z: this.player.pos.z },
        carYaw: this.player.yaw,
        carSpeed: this.player.speed,
        compass: this.player.getCompassLabel(),
        routeDistMeters: this.activeRoute.distanceMeters,
        astro: this.astro
      })
    };

    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this._loop();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#3b294c', 0.0012);

    this.camera = new THREE.PerspectiveCamera(
      62,
      window.innerWidth / window.innerHeight,
      0.3,
      3600
    );

    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.65,
      0.55,
      0.68
    );
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);

    this.sunLight = new THREE.DirectionalLight('#ffaa66', 1.2);
    this.sunLight.position.set(-100, 80, -100);
    this.hemiLight = new THREE.HemisphereLight('#68477d', '#1b1426', 0.65);
    this.ambientLight = new THREE.AmbientLight('#3d2c56', 0.25);
    this.scene.add(this.sunLight, this.hemiLight, this.ambientLight);

    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.composer.setSize(w, h);
    });
  }

  _initSystems() {
    this.sky = new StaticSkySystem(this.scene);
    this.world = new PuneWorld(this.scene);
    this.player = new PlayerCar(this.scene, this.paintId);
    this.traffic = new TrafficSystem(this.scene);

    this.radio = new VibeRadio();
    this.radio.initLocalDiscovery();

    this.ui = new VibeUI({
      onSelectTiming: (id) => {
        this.applyTiming(id);
        if (this.map) {
          this.traffic.populate(this.map, this.timingId, this.destinationId);
        }
      },
      onSelectDestination: (id) => {
        this.destinationId = id;
        if (this.map) {
          this.traffic.populate(this.map, this.timingId, this.destinationId);
          this._recomputeGpsRoute(true);
        }
      },
      onSelectPaint: (id) => {
        this.paintId = id;
        this.player.setPaint(id);
      },
      onStartDrive: () => this.startDriveToDestination(),
      onStartDriveHome: () => this.startDriveHome(),
      onOpenMenu: () => this.openMenu(),
      onCycleCamera: () => {
        const name = this.player.cycleCamera();
        this.ui.updateCameraLabel(name);
        this.ui.showToast(`Camera: ${name}`);
      },
      onToggleGpsLine: () => {
        this.show3DGpsLine = !this.show3DGpsLine;
        this.ui.updateGpsLineLabel(this.show3DGpsLine);
        this.world.updateGpsRibbon(this.activeRoute.points, this.show3DGpsLine);
      },
      onToggleCruise: () => {
        this.player.cruiseControl = !this.player.cruiseControl;
        this.ui.updateCruiseLabel(this.player.cruiseControl);
        this.ui.showToast(`Speed Cruise: ${this.player.cruiseControl ? 'On (60 km/h, manual steer)' : 'Off'}`);
      },
      onRadioPrev: () => this.radio.prevTrack(),
      onRadioNext: () => this.radio.nextTrack(),
      onRadioMute: () => {
        const muted = this.radio.toggleMute();
        this.ui.updateMuteButton(muted);
      },
      onSetMusicMode: async (mode) => {
        const next = await this.radio.setMusicMode(mode);
        this.ui.updateMusicMode(next);
        const msg =
          next === 'chrome'
            ? 'Music: Signed-in Chrome (opens YouTube in your Chrome browser — ad-free if signed in)'
            : next === 'inapp'
              ? 'Music: In-App YouTube (click YT button to sign in once & save login)'
              : 'Music: Offline (Built-in Chillsynth / local files)';
        this.ui.showToast(msg);
      },
      onToggleMusicMode: async () => {
        const next = await this.radio.cycleMusicMode();
        this.ui.updateMusicMode(next);
        const msg =
          next === 'chrome'
            ? 'Switched to Signed-in Chrome YouTube'
            : next === 'inapp'
              ? 'Switched to In-App Persistent YouTube'
              : 'Switched to Offline Chillsynth Radio';
        this.ui.showToast(msg);
      },
      onToggleYouTubeWindow: () => {
        this.radio.toggleYouTubeWindow();
      },
      onRadioLoadTrack: async () => {
        if (window.vibeDriveDesktop?.pickMusicFile) {
          const picked = await window.vibeDriveDesktop.pickMusicFile();
          if (picked) {
            const ok = await this.radio.loadCustomAudioFile(picked.name, picked.buffer);
            this.ui.showToast(ok ? `Playing: ${picked.name}` : 'Could not decode audio file');
          }
        } else {
          this.ui.triggerBrowserFilePicker();
        }
      },
      onAudioFileDropped: async (name, buf) => {
        const ok = await this.radio.loadCustomAudioFile(name, buf);
        this.ui.showToast(ok ? `Playing: ${name}` : 'Unsupported audio file');
      }
    });

    this.radio.onTrackChange = (info) => this.ui.updateRadio(info);
    this.radio.onStatusNotice = (msg) => this.ui.showToast(msg);
    this.ui.updateMusicMode(this.radio.getMusicMode());
  }

  _bindKeyboard() {
    const setKey = (code, down) => {
      if (code === 'KeyW' || code === 'ArrowUp') this.input.forward = down;
      if (code === 'KeyS' || code === 'ArrowDown') this.input.backward = down;
      if (code === 'KeyA' || code === 'ArrowLeft') this.input.left = down;
      if (code === 'KeyD' || code === 'ArrowRight') this.input.right = down;
      if (code === 'Space') this.input.brake = down;
    };

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      setKey(e.code, true);
      if (e.repeat) return;

      if (e.code === 'KeyC' && this.mode === 'driving') {
        const name = this.player.cycleCamera();
        this.ui.updateCameraLabel(name);
        this.ui.showToast(`Camera: ${name}`);
      } else if (e.code === 'KeyG' && this.mode === 'driving') {
        this.show3DGpsLine = !this.show3DGpsLine;
        this.ui.updateGpsLineLabel(this.show3DGpsLine);
        this.world.updateGpsRibbon(this.activeRoute.points, this.show3DGpsLine);
      } else if (e.code === 'KeyX' && this.mode === 'driving') {
        this.player.cruiseControl = !this.player.cruiseControl;
        this.ui.updateCruiseLabel(this.player.cruiseControl);
        this.ui.showToast(`Speed Cruise: ${this.player.cruiseControl ? 'On (manual steer)' : 'Off'}`);
      } else if (e.code === 'KeyH' && this.mode === 'driving') {
        this.ui.toggleHudVisibility();
      } else if (e.code === 'BracketLeft') {
        this.radio.prevTrack();
      } else if (e.code === 'BracketRight') {
        this.radio.nextTrack();
      } else if (e.code === 'KeyM') {
        const muted = this.radio.toggleMute();
        this.ui.updateMuteButton(muted);
      } else if (e.code === 'Minus') {
        const vol = this.radio.adjustVolume(-0.1);
        this.ui.showToast(`Volume: ${Math.round(vol * 100)}%`);
      } else if (e.code === 'Equal') {
        const vol = this.radio.adjustVolume(0.1);
        this.ui.showToast(`Volume: ${Math.round(vol * 100)}%`);
      } else if (e.code === 'Escape' && this.mode === 'driving') {
        this.openMenu();
      }
    });

    window.addEventListener('keyup', (e) => setKey(e.code, false));
    window.addEventListener('blur', () => {
      this.input.forward = false;
      this.input.backward = false;
      this.input.left = false;
      this.input.right = false;
      this.input.brake = false;
    });
  }

  _bindMouseLook() {
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    this.canvas.addEventListener('mousedown', (e) => {
      if (this.mode !== 'driving') return;
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    });

    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      this.player.lookYawOffset = Math.max(-1.6, Math.min(1.6, this.player.lookYawOffset - dx * 0.004));
      this.player.lookPitchOffset = Math.max(-0.22, Math.min(0.75, this.player.lookPitchOffset - dy * 0.004));
    });

    window.addEventListener('mouseup', () => {
      dragging = false;
    });

    this._isDraggingLook = () => dragging;
  }

  getActiveTargetNodeId() {
    return this.activeTask === 'to_destination' ? this.destinationId : 'home';
  }

  // Click any landmark pin on the bottom-left static Pune map during gameplay to navigate there live!
  navigateToLandmarkOnMap(landmarkId) {
    if (!this.map.nodes[landmarkId]) return;
    if (landmarkId === 'home') {
      this.activeTask = 'to_home';
      this.mode = 'driving';
      this.ui.showScreen('driving');
      this._recomputeGpsRoute(true);
      this.ui.showToast('GPS Route set → Home');
    } else if (DESTINATIONS[landmarkId]) {
      this.destinationId = landmarkId;
      this.activeTask = 'to_destination';
      this.mode = 'driving';
      this.ui.showScreen('driving');
      this.traffic.populate(this.map, this.timingId, this.destinationId);
      this._recomputeGpsRoute(true);
      this.ui.showToast(`GPS Route set → ${DESTINATIONS[landmarkId].name}`);
    }
  }

  _recomputeGpsRoute(resetInitialDist = false) {
    if (!this.map) return;
    const targetId = this.getActiveTargetNodeId();
    this.activeRoute = this.map.computeRouteFromPosition(
      this.player.pos.x,
      this.player.pos.z,
      targetId
    );
    if (resetInitialDist) {
      this.initialRouteDist = Math.max(100, this.activeRoute.distanceMeters);
    }
    this.world.updateGpsRibbon(this.activeRoute.points, this.show3DGpsLine);
  }

  applyTiming(timingId) {
    this.timingId = timingId;
    const cfg = TIMINGS[timingId];
    this.astro = computePuneAstronomy(timingId, new Date());

    this.sky.applyTiming(timingId, this.astro);

    this.scene.fog.color.set(cfg.fog.color);
    this.scene.fog.density = cfg.fog.density;

    let lightDir = this.astro.sun.dir.clone();
    if (lightDir.y < 0.08) {
      lightDir =
        this.astro.moon.isUp && this.astro.moon.altDeg > 10
          ? this.astro.moon.dir.clone()
          : new THREE.Vector3(lightDir.x, 0.28, lightDir.z).normalize();
    }
    this.sunLight.position.copy(lightDir).multiplyScalar(320);
    this.sunLight.color.set(cfg.lights.sunColor);
    this.sunLight.intensity = cfg.lights.sunIntensity;

    this.hemiLight.color.set(cfg.lights.hemiSky);
    this.hemiLight.groundColor.set(cfg.lights.hemiGround);
    this.hemiLight.intensity = cfg.lights.hemiIntensity;

    this.ambientLight.color.set(cfg.lights.ambientColor);
    this.ambientLight.intensity = cfg.lights.ambientIntensity;

    this.renderer.toneMappingExposure = cfg.lights.exposure;
    this.bloomPass.strength = cfg.lights.bloomStrength;
    this.bloomPass.threshold = cfg.lights.bloomThreshold;
    this.bloomPass.radius = cfg.lights.bloomRadius;

    this.world.applyTiming(timingId);
    this.player.applyTiming(timingId);
    this.traffic.applyTiming(timingId);

    this.ui.updateAstronomyReadout(this.astro);
    this.radio.setTiming(timingId, this.mode === 'driving' || this.mode === 'arrived_destination');
  }

  startDriveToDestination() {
    this.mode = 'driving';
    this.activeTask = 'to_destination';

    // Spawn at Home facing North along the boulevard toward Pune city
    const home = this.map.nodes.home;
    this.player.placeAt(home.x - 4.5, home.z - 22, Math.PI, this.map);
    this.traffic.populate(this.map, this.timingId, this.destinationId);
    this._recomputeGpsRoute(true);

    this.ui.updateCruiseLabel(false);
    this.ui.updateCameraLabel(this.player.getCameraModeName());
    this.ui.updateGpsLineLabel(this.show3DGpsLine);
    this.ui.showScreen('driving');
    this.radio.start();
    this.ui.showToast(`Task 1/2 · Navigate to ${DESTINATIONS[this.destinationId].name}`);
  }

  startDriveHome() {
    this.mode = 'driving';
    this.activeTask = 'to_home';

    // Keep car right at the current destination (user can U-turn or pull out freely toward Home!)
    this.player.speed = 0;
    this.player.cruiseControl = false;
    this.traffic.populate(this.map, this.timingId, this.destinationId);
    this._recomputeGpsRoute(true);

    // Gently face toward the first GPS waypoint out of the destination plaza
    if (this.activeRoute.points.length >= 2) {
      const nextPt = this.activeRoute.points[Math.min(2, this.activeRoute.points.length - 1)];
      const yawToRoute = Math.atan2(nextPt.x - this.player.pos.x, nextPt.z - this.player.pos.z);
      this.player.yaw = yawToRoute;
      this.player.cameraInitialized = false;
      this.player.syncTransform();
    }

    this.ui.updateCruiseLabel(false);
    this.ui.showScreen('driving');
    this.radio.start();
    this.ui.showToast('Task 2/2 · Drive Back Home');
  }

  openMenu() {
    this.mode = 'menu';
    this.ui.showScreen('menu');
  }

  _updateMenuPreviewCamera() {
    // Sweeping panoramic preview along Western Pune Boulevard (Hills on West, 10–24 floor towers on East!)
    const sway = Math.sin(this.elapsed * 0.14) * 14;
    this.camera.position.set(-422 + sway, 14, 150);
    this.camera.lookAt(-395, 16, -240);
  }

  _updateArrivalShowcaseCamera(dt) {
    const anchorNode =
      this.mode === 'arrived_destination'
        ? this.map.nodes[this.destinationId]
        : this.map.nodes.home;
    const angle = this.elapsed * 0.18;
    const radius = 32;
    const targetPos = new THREE.Vector3(
      anchorNode.x + Math.cos(angle) * radius,
      anchorNode.y + 11,
      anchorNode.z + Math.sin(angle) * radius
    );
    const lookPos = new THREE.Vector3(anchorNode.x, anchorNode.y + 5, anchorNode.z);
    this.camera.position.lerp(targetPos, 1 - Math.exp(-2.2 * dt));
    this.camera.lookAt(lookPos);
  }

  _checkArrival() {
    const targetNode = this.map.nodes[this.getActiveTargetNodeId()];
    if (!targetNode) return;
    const dist = Math.hypot(this.player.pos.x - targetNode.x, this.player.pos.z - targetNode.z);

    if (dist < 24) {
      if (this.activeTask === 'to_destination') {
        this.mode = 'arrived_destination';
        this.player.speed = 0;
        this.player.cruiseControl = false;
        this.ui.setArrivalInfo(this.destinationId);
        this.ui.showScreen('arrived_destination');
      } else {
        this.mode = 'arrived_home';
        this.player.speed = 0;
        this.player.cruiseControl = false;
        this.ui.setHomeCompleteInfo(this.destinationId, this.timingId);
        this.ui.showScreen('arrived_home');
      }
    }
  }

  _loop() {
    requestAnimationFrame(() => this._loop());
    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;

    const activeTargetId = this.getActiveTargetNodeId();

    if (this.mode === 'driving') {
      if (!this._isDraggingLook()) {
        this.player.lookYawOffset *= Math.exp(-3.5 * dt);
        this.player.lookPitchOffset *= Math.exp(-3.5 * dt);
      }

      this.player.update(dt, this.map, this.input, true);
      this.traffic.update(dt, this.map, this.player);
      this.player.updateCamera(this.camera, dt);
      this._checkArrival();

      // Recompute live dynamic GPS route every 0.35s as player steers, turns, or U-turns!
      this.gpsRecomputeTimer += dt;
      if (this.gpsRecomputeTimer >= 0.35) {
        this.gpsRecomputeTimer = 0;
        this._recomputeGpsRoute(false);
      }

      const dest = DESTINATIONS[this.destinationId];
      const remainingKm = Math.max(0, this.activeRoute.distanceMeters / 1000);
      const progress = Math.max(
        0,
        Math.min(1, 1 - this.activeRoute.distanceMeters / Math.max(100, this.initialRouteDist))
      );
      const trafficProfile = computeTrafficProfile(this.timingId, this.destinationId);

      this.ui.updateDrivingHud({
        task: this.activeTask,
        destinationName: dest.name,
        progress,
        remainingKm,
        speedKmh: this.player.getSpeedKmh(),
        compass: this.player.getCompassLabel(),
        trafficSummary: trafficProfile.summary
      });

      const wfNode = this.map.nodes.waterfall;
      const distWf = Math.hypot(this.player.pos.x - wfNode.x, this.player.pos.z - wfNode.z);
      const wfProx = Math.max(0, 1 - distWf / 260);
      this.radio.updateAmbient(this.player.speed, wfProx, true);
    } else if (this.mode === 'menu') {
      this.traffic.update(dt, this.map, this.player);
      this._updateMenuPreviewCamera();
      this.radio.updateAmbient(0, 0, false);
    } else {
      this._updateArrivalShowcaseCamera(dt);
      const wfProx = this.mode === 'arrived_destination' && this.destinationId === 'waterfall' ? 0.9 : 0;
      this.radio.updateAmbient(0, wfProx, false);
    }

    // Always render the static bottom-left Pune Minimap when out of menu!
    if (this.mode !== 'menu' && this.minimap) {
      this.minimap.render({
        player: this.player,
        routePoints: this.activeRoute.points,
        activeTargetId,
        trafficVehicles: this.traffic.vehicles,
        elapsed: this.elapsed,
        accentColor: TIMINGS[this.timingId].accentColor
      });
    }

    this.sky.syncToCamera(this.camera.position);
    this.world.update(dt, this.elapsed, activeTargetId);
    this.ui.updateVisualizer(this.radio.getVisualizerLevels(8));

    this.composer.render();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new VibeDriveGame();
});
