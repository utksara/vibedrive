// VibeDrive: Pune — Open-World Static Pune Map + True 3D Free Driving +
// Always-Visible Bottom-Left Minimap + Live GPS Routing + Online YouTube / Offline Synth Radio.

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

import { DESTINATIONS, TIMINGS, computeTrafficProfile } from './config.js';
import { staticLoader } from './loaders/staticLoader.js';
import { DynamicLoader } from './loaders/dynamicLoader.js';
import { MultiResolutionManager } from './loaders/multiResLoader.js';
import { StaticSkySystem } from './sky.js';
import { StaticPuneMap } from './map.js';
import { PuneWorld } from './world.js';
import { PlayerCar } from './car.js';
import { TrafficSystem } from './traffic.js';
import { MaharashtraBusSystem } from './buses.js';
import { VibeRadio } from './audio.js';
import { VibeUI } from './ui.js';
import { StaticPuneMinimap } from './minimap.js';
import { FirstPersonWalker } from './walker.js';

class VibeDriveGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.mode = 'menu'; // 'menu' | 'driving' | 'arrived_destination' | 'arrived_home' | 'walking' | 'riding_bus'
    this.activeTask = 'free_drive';
    this.walkOrigin = 'arrived_destination';
    this.walkLocationName = 'Pune';
    this.timingId = 'dusk';
    this.gpsTargetId = null;
    this.destinationId = null;
    this.visitedDestinations = new Set();
    this.lastDepartedSpotId = 'home';
    this.paintId = 'ivory';
    this.show3DGpsLine = true;
    this.initialRouteDist = 1500;
    this.activeRoute = { points: [], distanceMeters: 0, nodePath: [] };
    this.gpsRecomputeTimer = 0;

    // Hybrid mouse object selection state (strictly nearby objects only!)
    this.raycaster = new THREE.Raycaster();
    this.selectedInteractableId = null;
    this.hoveredInteractableId = null;
    this.lastMouseNdc = new THREE.Vector2(0, 0);

    // Maharashtra Bus riding state (zero arrival notifications — passenger watches interior LED & windows!)
    this.ridingBus = null;
    this.busLookYaw = 0;
    this.busLookPitch = 0.06;
    this.oldCityToastCooldown = 0;

    this.input = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      brake: false,
      jump: false,
      strafeLeft: false,
      strafeRight: false,
      turnLeft: false,
      turnRight: false,
      sprint: false
    };

    this._initRenderer();
    this._initScene();
    this._initSystems();
    this._bindKeyboard();
    this._bindMouseLook();

    this.multiRes = null;
    this.bootTimingMs = null;
    this.bootReady = false;
    this.clock = new THREE.Clock();
    this.elapsed = 0;

    this._boot();
  }

  async _boot() {
    const bootStart = performance.now();

    // STATIC LOADER: Hydrate precompiled static binaries (heightfield.bin + terrain_scatter.bin) via IPC / IndexedDB cache!
    this.staticLoader = staticLoader;
    this.dynamicLoader = new DynamicLoader(this.renderer);
    const bins = await this.staticLoader.loadBinaryTerrainAssets();
    this.map = this.staticLoader.loadSingletonAsset('static_pune_map', () => new StaticPuneMap(bins.heightfieldBuf));

    // 4-TIER MULTI-RESOLUTION MANAGER (Loadable = { Data, Interaction }), explicitly excluding omnipresent globals!
    this.multiRes = new MultiResolutionManager();
    for (const omni of [
      'sky_dome',
      'sun_moon_stars',
      'distant_sahyadri_ring',
      'terrain_surface',
      'global_fog',
      'pmrem_reflections',
      'audio_radio'
    ]) {
      this.multiRes.registerOmnipresent(omni);
    }

    this.world.buildStaticWorld(this.map, this.timingId, {
      multiRes: this.multiRes,
      terrainScatterBuf: bins.terrainScatterBuf
    });
    this.buses = new MaharashtraBusSystem(this.scene, this.multiRes);
    this.buses.buildStaticSheltersAndFleet(this.map);
    this.minimap = new StaticPuneMinimap(
      this.ui.el.minimapCanvas,
      this.map,
      (landmarkId) => this.navigateToLandmarkOnMap(landmarkId)
    );

    // Spawn player neatly parked in Home's center open parking bay facing North through the Home gate!
    const homeLot = this.map.parkingLotById.home;
    const homeBay = homeLot ? homeLot.bays[2] : null;
    if (homeBay) {
      this.player.placeAt(homeBay.x, homeBay.z, homeBay.outwardYaw, this.map);
    } else {
      const home = this.map.nodes.home;
      this.player.placeAt(home.x - 4.5, home.z - 16, Math.PI, this.map);
    }
    this.traffic.populate(this.map, this.timingId, null, this.multiRes);

    this.applyTiming(this.timingId);
    this.ui.selectTiming(this.timingId);
    this._recomputeGpsRoute(true);

    // Populate initial FOV tiers immediately so frame 1 has zero pop-in!
    this._updateMenuPreviewCamera();
    this.multiRes.update(this.camera, this.camera.position, 0, { immediate: true });

    this.bootTimingMs = Number((performance.now() - bootStart).toFixed(1));
    this.bootReady = true;

    // Verification & debug hooks
    window.__vibedrive = {
      isReady: () => Boolean(this.bootReady),
      getBootTimingMs: () => this.bootTimingMs,
      getMultiResStats: () => this.multiRes?.getStats() || null,
      setTiming: (id) => {
        if (TIMINGS[id]) this.ui.selectTiming(id);
      },
      setDestination: (id) => {
        if (!id) {
          this.gpsTargetId = null;
          this.activeTask = 'free_drive';
          this._recomputeGpsRoute(true);
        } else if (DESTINATIONS[id] || id === 'home') {
          this.navigateToLandmarkOnMap(id);
        }
      },
      startDrive: () => this.startDrive(),
      startDriveHome: () => this.startDriveHome(),
      keepDriving: () => this.keepDriving(),
      openMenu: () => this.openMenu(),
      placeCar: (x, z, yaw, speed = 0) => {
        this.player.placeAt(x, z, yaw, this.map);
        this.player.speed = speed;
        this.player.cameraInitialized = false;
        this.player.updateCamera(this.camera, 0.016);
        this.multiRes?.update(this.camera, this.player.pos, 0, { immediate: true });
        this._recomputeGpsRoute(true);
      },
      stepOutOfCar: () => this.stepOutOfCar(),
      tryEnterCar: () => this.tryEnterCar(),
      interactWithObject: () => this.interactWithNearestObject(),
      getNearestInteractable: () => this.getNearestInteractable(),
      getActiveInteractable: () => this.getActiveInteractable(),
      selectInteractableById: (id) => this.selectInteractableById(id),
      clickSelectAtNdc: (ndcX, ndcY) => this.selectNearbyAtNdc(ndcX, ndcY),
      clearSelection: () => { this.selectedInteractableId = null; },
      getSelectionState: () => ({
        selectedId: this.selectedInteractableId,
        hoveredId: this.hoveredInteractableId,
        activeId: this.getActiveInteractable()?.obj?.id || null,
        isMouseSelected: Boolean(this.getActiveInteractable()?.isMouseSelected)
      }),
      getLoaderStats: () => ({
        static: this.staticLoader.getStats(),
        dynamic: this.dynamicLoader.getStats(),
        mapHydratedFromBinary: Boolean(this.map?.hydratedFromBinary),
        terrainHydratedFromBinary: Boolean(this.world?.terrainHydratedFromBinary),
        flat601Mounted: Boolean(this.world?.flat601Mounted),
        bootTimingMs: this.bootTimingMs
      }),
      getNeighborhoods: () => this.map.neighborhoods,
      getNeighborhoodAt: (x, z) => this.map.getNeighborhoodAt(x, z),
      getBusStats: () => this.buses.getStats(),
      getBuses: () => this.buses.buses.map((b) => ({
        id: b.id,
        routeNumber: b.routeNumber,
        type: b.type,
        state: b.state,
        stopTimer: b.stopTimer,
        x: b.pos.x,
        y: b.pos.y,
        z: b.pos.z,
        currentStop: b.currentStop?.stop?.name || null,
        nextStop: b.loop.stopEvents[b.nextStopIdx]?.stop?.name || null
      })),
      forceBusStopAt: (routeNumber = '1') => {
        const bus = this.buses.buses.find((b) => b.routeNumber === String(routeNumber)) || this.buses.buses[0];
        if (!bus) return null;
        const ev = bus.loop.stopEvents[0];
        bus.dist = ev.s;
        bus.speed = 0;
        bus.state = 'stopped';
        bus.stopTimer = 5.0;
        bus.currentStop = ev;
        bus.nextStopIdx = 0;
        this.buses._syncBusTransform(bus, this.map, 1.0);
        if (this.mode === 'walking') {
          this.multiRes?.update(this.camera, this.walker.pos, 0, { immediate: true });
        }
        this.buses._refreshInteriorScreen(bus);
        return {
          id: bus.id,
          routeNumber: bus.routeNumber,
          stopName: ev.stop.name,
          busPos: { x: bus.pos.x, y: bus.pos.y, z: bus.pos.z },
          alightPos: this.buses.getAlightPosition(bus, this.map)
        };
      },
      boardNearbyBus: () => this.tryBoardNearbyBus(),
      alightBus: () => this.tryAlightBus(),
      setBusLook: (yaw, pitch) => { this.busLookYaw = yaw; this.busLookPitch = pitch; },
      toggleFlatLight: (id, state = null) => this.toggleFlatLight(id, state),
      getFlatLightStates: () => this.world?.getFlatLightStates?.() || {},
      getFlatDoorWindowStates: () => ({
        mainDoorOpen: this.world?.flatMainDoor?.isOpen ?? this.world?.flat601SavedDoorOpen ?? null,
        bedroomWindowOpen: this.world?.flatBedroomWindow?.isOpen ?? this.world?.flat601SavedWindowOpen ?? null
      }),
      prayAtTemple: () => this.prayAtTemple(),
      getParvatiShrine: () => this.world.parvatiShrine,
      useSahyadriLift: () => this.useSahyadriLift(),
      getSahyadriLift: () => this.world.sahyadriLift,
      moveWalker: (x, z, yaw = null, y = null) => {
        this.walker.animState = 'none';
        this.walker.climbState = null;
        this.walker.postureState = null;
        this.walker.group.rotation.set(0, yaw !== null ? yaw : this.walker.yaw, 0);
        this.walker.vy = 0;
        this.walker.isGrounded = true;
        this.walker.standingSurface = null;
        this.walker._prevJumpDown = false;
        const groundY = y !== null ? y : this.map.getDriveSurfaceHeight(x, z);
        this.walker.pos.set(x, groundY, z);
        if (yaw !== null) this.walker.yaw = yaw;
        this.walker.cameraInitialized = false;
        const home = this.map?.nodes?.home;
        if (home && groundY > 18 && Math.abs(x - home.x) < 60 && Math.abs(z - home.z) < 80) {
          this.multiRes?.forceTier('flat601_interior', 1);
        } else if (groundY < 8) {
          this.multiRes?.forceTier('flat601_interior', 0);
        }
        this.walker.updateCamera(this.camera, 0.016);
        this.multiRes?.update(this.camera, this.walker.pos, 0, { immediate: true });
      },
      toggleWalkPov: () => {
        this.walker.toggleViewMode();
        this.ui.updateWalkPovLabel(this.walker.getViewModeLabel());
      },
      setCameraMode: (idx) => {
        this.player.cameraModeIndex = idx % 4;
        this.player.cameraInitialized = false;
        this.ui.updateCameraLabel(this.player.getCameraModeName());
      },
      setLookOffset: (yaw, pitch, hold = false) => {
        this.player.lookYawOffset = yaw;
        this.player.lookPitchOffset = pitch;
        this._holdDebugLook = hold;
      },
      setMusicMode: (m) => this.radio.setMusicMode(m).then((res) => this.ui.updateMusicMode(res)),
      toggleHud: (show) => this.ui.toggleHudVisibility(show),
      setInput: (partial) => Object.assign(this.input, partial),
      getTreeStats: () => ({
        speciesCount: this.world.treeSystem?.speciesList?.length || 0,
        counts: this.world.treeSystem?.speciesCounts || {}
      }),
      getBuildingStats: () => ({
        config: this.world.buildingSystem?.config || null,
        counts: this.world.buildingSystem?.counts || {}
      }),
      getRoundaboutStats: () => ({
        count: this.map.roundabouts?.length || 0,
        roadCount: this.map.edges?.length || 0,
        turnJunctionCount: this.map.turnJunctions?.length || 0,
        turnJunctions: (this.map.turnJunctions || []).map((t) => ({
          id: t.id,
          x: t.x,
          z: t.z,
          turns: t.approaches.map((a) => a.turnDir)
        })),
        roundabouts: (this.map.roundabouts || []).map((r) => ({
          id: r.id,
          chowkName: r.chowkName,
          marathiName: r.marathiName,
          historicalFigure: r.historicalFigure,
          imagePath: r.imagePath,
          portraitLoaded: this.world.roundaboutPortraitLoaded[r.id] || false
        })),
        lightIntensity: this.world.roundaboutLightIntensity,
        activePointLights: this.world.roundaboutLights.length
      }),
      shiftGearUp: () => this.player.shiftGearUp(),
      shiftGearDown: () => this.player.shiftGearDown(),
      setGear: (g) => this.player.setGear(g),
      getCarGearStats: () => ({
        gear: this.player.gear,
        gearLabel: this.player.getGearLabel(),
        maxKmh: this.player.getGearMaxKmh(),
        speedKmh: this.player.getSpeedKmh(),
        gearTable: this.player.carConfig.gears
      }),
      getParkingStats: () => ({
        count: this.map.parkingLots?.length || 0,
        lots: (this.map.parkingLots || []).map((l) => ({
          id: l.id,
          label: l.label,
          x: l.x,
          y: l.y,
          z: l.z,
          yaw: l.yaw,
          totalBays: l.bays.length,
          openBays: l.bays.filter((b) => !b.occupied).map((b) => ({ index: b.index, x: b.x, z: b.z, yaw: b.yaw }))
        })),
        carInLot: this.map.isInsideParkingLot(this.player.pos.x, this.player.pos.z, null, 1.0)?.id || null
      }),
      getCityLightStats: () => ({
        ...this.world.lastCityLightStats,
        playerHeadlightsOn: this.player.headlightsOn,
        playerHeadlightIntensity: this.player.headlightSpot.intensity
      }),
      getLonavalaStats: () => ({
        ...this.world.lonavalaStats,
        lonavalaHighwayMeters: Math.round(
          this.map.edges
            .filter((e) => e.style === 'village_highway')
            .reduce((s, e) => s + e.length, 0)
        ),
        lonavalaLaneCount: this.map.edges.filter((e) => e.style === 'village_lane').length,
        lonavalaStreetlights: this.world.streetBulbPositions.filter((p) => p.z < -1380).length,
        puneStreetlights: this.world.streetBulbPositions.filter((p) => p.z >= -1380).length
      }),
      getTrafficSnapshot: () =>
        this.traffic.vehicles.map((v, idx) => ({
          idx,
          isTruck: v.isTruck,
          x: v.pos.x,
          y: v.pos.y,
          z: v.pos.z,
          fx: v.fwd.x,
          fz: v.fwd.z,
          speed: v.speed,
          baseSpeed: v.baseSpeed,
          isBraking: v.isBraking,
          state: v.transition
            ? v.transition.isRoundabout
              ? 'roundabout'
              : 'junction_turn'
            : v.plannedNext
              ? 'approaching'
              : 'cruise',
          edgeId: v.edge?.id || null
        })),
      getState: () => ({
        mode: this.mode,
        activeTask: this.activeTask,
        timingId: this.timingId,
        gpsTargetId: this.gpsTargetId,
        destinationId: this.destinationId,
        visitedDestinations: Array.from(this.visitedDestinations),
        walkLocationName: this.walkLocationName,
        carPos: { x: this.player.pos.x, y: this.player.pos.y, z: this.player.pos.z },
        carYaw: this.player.yaw,
        carSpeed: this.player.speed,
        walkerPos: { x: this.walker.pos.x, y: this.walker.pos.y, z: this.walker.pos.z },
        walkerVy: this.walker.vy,
        walkerGrounded: this.walker.isGrounded,
        walkerClimbing: Boolean(this.walker.climbState),
        walkerPraying: this.walker.isPraying(),
        walkerPosture: this.walker.getPosture()?.obj?.id || null,
        walkerPostureMode: this.walker.getPosture()?.mode || null,
        walkerNearInteractable: this.getNearestInteractable()?.id || null,
        walkerNearTemple: this.isWalkerNearParvatiTemple(),
        walkerNearLift: this.getNearbySahyadriLift(),
        walkerRidingLift: this.walker.isRidingLift(),
        walkerZone: this.world?.getSahyadriZoneName?.(this.walker.pos.x, this.walker.pos.y, this.walker.pos.z) || null,
        walkerSurface: this.walker.standingSurface?.label || 'ground',
        climbableSurfaceCount: this.map.climbableSurfaces?.length || 0,
        walkerNearCar: this.walker.isNearCar(this.player),
        walkerDistToCar: this.walker.distanceToCar(this.player),
        compass: this.mode === 'walking' ? this.walker.getCompassLabel() : this.player.getCompassLabel(),
        routeDistMeters: this.activeRoute.distanceMeters,
        astro: this.astro
      })
    };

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
      0.12,
      7800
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
    this.walker = new FirstPersonWalker(this.scene);
    this.traffic = new TrafficSystem(this.scene);

    this.radio = new VibeRadio();
    this.radio.initLocalDiscovery();

    this.ui = new VibeUI({
      onSelectTiming: (id) => {
        if (!this.bootReady) {
          this.timingId = id;
          return;
        }
        this.applyTiming(id);
        if (this.map) {
          this.traffic.populate(this.map, this.timingId, this.gpsTargetId && this.gpsTargetId !== 'home' ? this.gpsTargetId : null, this.multiRes);
          this.multiRes?.update(this.camera, this.mode === 'menu' ? this.camera.position : this.player.pos, 0, { immediate: true });
        }
      },
      onSelectPaint: (id) => {
        this.paintId = id;
        this.player.setPaint(id);
      },
      onStartDrive: () => this.startDrive(),
      onStartDriveHome: () => this.startDriveHome(),
      onKeepDriving: () => this.keepDriving(),
      onStepOut: () => this.stepOutOfCar(),
      onTryEnterCar: () => this.tryEnterCar(),
      onUseLift: () => this.useSahyadriLift(),
      onInteractObject: () => this.interactWithNearestObject(),
      onToggleFlatLight: (lightId) => this.toggleFlatLight(lightId),
      onToggleWalkPov: () => {
        this.walker.toggleViewMode();
        const lbl = this.walker.getViewModeLabel();
        this.ui.updateWalkPovLabel(lbl);
        this.ui.showToast(`Walk POV: ${lbl}`);
      },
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
    this.keysDown = new Set();
    const syncMovementInput = () => {
      const k = this.keysDown;
      this.input.forward = k.has('KeyW') || k.has('ArrowUp');
      this.input.backward = k.has('KeyS') || k.has('ArrowDown');
      this.input.left = k.has('KeyA') || k.has('ArrowLeft');
      this.input.right = k.has('KeyD') || k.has('ArrowRight');
      this.input.strafeLeft = k.has('KeyA');
      this.input.strafeRight = k.has('KeyD');
      this.input.turnLeft = k.has('ArrowLeft');
      this.input.turnRight = k.has('ArrowRight');
      this.input.sprint = k.has('ShiftLeft') || k.has('ShiftRight');
      this.input.brake = k.has('Space');
      this.input.jump = k.has('Space');
    };

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }

      // Simple 5-speed Gear System while driving: Shift + Up Arrow (shift up) / Shift + Down Arrow (shift down)!
      // Handled before movement keys so Shift+Down never triggers brake & holding W stays uninterrupted.
      if (this.mode === 'driving' && e.shiftKey && (e.code === 'ArrowUp' || e.code === 'ArrowDown')) {
        if (!e.repeat) {
          const res = e.code === 'ArrowUp' ? this.player.shiftGearUp() : this.player.shiftGearDown();
          this.ui.showToast(
            res.changed
              ? `Gear ${res.gear} · Max ${res.maxKmh} km/h`
              : `Gear ${res.gear} (${e.code === 'ArrowUp' ? 'Top' : 'Lowest'} · Max ${res.maxKmh} km/h)`
          );
        }
        return;
      }

      this.keysDown.add(e.code);
      syncMovementInput();
      if (e.repeat) return;

      // Press Enter at any arrived destination, OR while stopped anywhere in Pune to step out on foot,
      // or press Enter near the parked car to get back in and drive!
      if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        if (this.mode === 'arrived_destination' || this.mode === 'arrived_home') {
          e.preventDefault();
          this.stepOutOfCar();
          return;
        }
        if (this.mode === 'driving') {
          e.preventDefault();
          this.stepOutOfCar();
          return;
        }
        if (this.mode === 'walking') {
          e.preventDefault();
          const boardableBus = this.buses?.findBoardableBusNear(
            this.walker.pos.x,
            this.walker.pos.y,
            this.walker.pos.z,
            8.0
          );
          if (boardableBus) {
            this.boardBus(boardableBus);
          } else if (this.getNearbySahyadriLift()) {
            this.useSahyadriLift();
          } else {
            this.tryEnterCar();
          }
          return;
        }
        if (this.mode === 'riding_bus') {
          e.preventDefault();
          this.tryAlightBus();
          return;
        }
      }

      if (e.code === 'KeyC' && this.mode === 'driving') {
        const name = this.player.cycleCamera();
        this.ui.updateCameraLabel(name);
        this.ui.showToast(`Camera: ${name}`);
      } else if ((e.code === 'KeyC' || e.code === 'KeyV') && this.mode === 'walking') {
        this.walker.toggleViewMode();
        const lbl = this.walker.getViewModeLabel();
        this.ui.updateWalkPovLabel(lbl);
        this.ui.showToast(`Walk POV: ${lbl}`);
      } else if (e.code === 'KeyQ' && this.mode === 'walking') {
        this.interactWithNearestObject();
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
      } else if (e.code === 'Escape' && (this.mode === 'driving' || this.mode === 'walking' || this.mode === 'riding_bus')) {
        if (document.pointerLockElement === this.canvas) {
          document.exitPointerLock();
        } else if (this.mode === 'walking' && this.selectedInteractableId) {
          this.selectedInteractableId = null;
          this.ui.showToast('Object selection cleared');
        } else {
          this.openMenu();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keysDown.delete(e.code);
      syncMovementInput();
    });
    window.addEventListener('blur', () => {
      this.keysDown.clear();
      syncMovementInput();
    });
  }

  _bindMouseLook() {
    let dragging = false;
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let lastY = 0;
    let movedPx = 0;

    this.canvas.addEventListener('contextmenu', (e) => {
      if (this.mode === 'walking' && this.selectedInteractableId) {
        e.preventDefault();
        this.selectedInteractableId = null;
        this.ui.showToast('Object selection cleared');
      }
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      downX = e.clientX;
      downY = e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;
      movedPx = 0;

      if (this.mode === 'driving' || this.mode === 'riding_bus') {
        dragging = true;
      } else if (this.mode === 'walking') {
        // Hybrid mouse select: if cursor is directly over a nearby interactable, select it cleanly on click without locking pointer!
        if (document.pointerLockElement !== this.canvas) {
          const rect = this.canvas.getBoundingClientRect();
          const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
          const hit = this._pickNearbyAtNdc(ndcX, ndcY);
          if (hit) {
            this.selectedInteractableId = hit.id;
            this.ui.showToast(`Selected: ${hit.label} — Press Q`);
            return;
          }
        }
        dragging = true;
      }
    });

    window.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.lastMouseNdc.set(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
      }

      if (this.mode === 'walking') {
        if (document.pointerLockElement === this.canvas) {
          this.walker.applyLookDelta(e.movementX || 0, e.movementY || 0, 0.0024);
        } else if (dragging) {
          const dx = e.clientX - lastX;
          const dy = e.clientY - lastY;
          movedPx += Math.hypot(dx, dy);
          lastX = e.clientX;
          lastY = e.clientY;
          this.walker.applyLookDelta(dx, dy, 0.0042);
        }
        return;
      }

      if (this.mode === 'riding_bus') {
        if (!dragging) return;
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        this.busLookYaw = Math.max(-2.1, Math.min(2.1, this.busLookYaw - dx * 0.0042));
        this.busLookPitch = Math.max(-0.42, Math.min(0.45, this.busLookPitch - dy * 0.0038));
        return;
      }

      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      this.player.lookYawOffset = Math.max(-1.6, Math.min(1.6, this.player.lookYawOffset - dx * 0.004));
      this.player.lookPitchOffset = Math.max(-0.22, Math.min(1.25, this.player.lookPitchOffset - dy * 0.004));
    });

    window.addEventListener('mouseup', (e) => {
      const wasClick = dragging && movedPx < 6 && Math.hypot(e.clientX - downX, e.clientY - downY) < 6;
      dragging = false;
      if (this.mode === 'walking' && wasClick) {
        // Click while pointer-locked selects center-reticle nearby object; click empty space clears selection!
        const ndcX = document.pointerLockElement === this.canvas ? 0 : this.lastMouseNdc.x;
        const ndcY = document.pointerLockElement === this.canvas ? 0 : this.lastMouseNdc.y;
        const hit = this._pickNearbyAtNdc(ndcX, ndcY);
        if (hit) {
          this.selectedInteractableId = hit.id;
          this.ui.showToast(`Selected: ${hit.label} — Press Q`);
        } else if (this.selectedInteractableId) {
          this.selectedInteractableId = null;
          this.ui.showToast('Object selection cleared');
        }
      }
    });

    this._isDraggingLook = () => dragging;
  }

  getActiveTargetNodeId() {
    return this.gpsTargetId;
  }

  // Click any landmark pin on the bottom-left static Pune map during gameplay for optional GPS routing!
  navigateToLandmarkOnMap(landmarkId) {
    if (!this.map.nodes[landmarkId]) return;

    // Clicking the already-active GPS pin clears GPS back to open Free Drive!
    if (this.gpsTargetId === landmarkId && this.mode === 'driving') {
      this.gpsTargetId = null;
      this.activeTask = 'free_drive';
      this._recomputeGpsRoute(true);
      this.ui.showToast('GPS cleared · Free Drive');
      return;
    }

    if (landmarkId === 'home') {
      this.gpsTargetId = 'home';
      this.activeTask = 'to_home';
      if (this.mode === 'arrived_destination' || this.mode === 'arrived_home') {
        this.mode = 'driving';
        this.ui.showScreen('driving');
      }
      this._recomputeGpsRoute(true);
      this.ui.showToast('GPS Route set → Home');
    } else if (DESTINATIONS[landmarkId]) {
      this.gpsTargetId = landmarkId;
      this.destinationId = landmarkId;
      this.activeTask = 'to_destination';
      if (this.mode === 'arrived_destination' || this.mode === 'arrived_home') {
        this.mode = 'driving';
        this.ui.showScreen('driving');
      }
      this.traffic.populate(this.map, this.timingId, landmarkId);
      this._recomputeGpsRoute(true);
      this.ui.showToast(`GPS Route set → ${DESTINATIONS[landmarkId].name}`);
    }
  }

  _recomputeGpsRoute(resetInitialDist = false) {
    if (!this.map) return;
    const targetId = this.getActiveTargetNodeId();
    if (!targetId) {
      this.activeRoute = { points: [], distanceMeters: 0, nodePath: [] };
      this.world.updateGpsRibbon(null, false);
      return;
    }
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
    // DYNAMIC LOADER: Re-compiles Pune real-date astronomy, sky, PMREM reflections for official glass, lighting & bloom!
    const { astro } = this.dynamicLoader.compileTimingEnvironment({
      timingId,
      date: new Date(),
      scene: this.scene,
      sky: this.sky,
      sunLight: this.sunLight,
      hemiLight: this.hemiLight,
      ambientLight: this.ambientLight,
      bloomPass: this.bloomPass,
      world: this.world,
      player: this.player,
      traffic: this.traffic,
      buses: this.buses
    });
    this.astro = astro;

    this.ui.updateAstronomyReadout(this.astro);
    this.radio.setTiming(timingId, this.mode === 'driving' || this.mode === 'arrived_destination' || this.mode === 'riding_bus');
  }

  startDrive() {
    if (!this.bootReady) return;
    this.multiRes?.forceTier('flat601_interior', 0);
    this.buses?.setRidingBus?.(null);
    this.walker.setVisible(false);
    this.mode = 'driving';
    this.activeTask = 'free_drive';
    this.gpsTargetId = null;
    this.destinationId = null;
    this.visitedDestinations.clear();
    this.lastDepartedSpotId = 'home';

    // Spawn cleanly parked in Home's center bay facing North through the Home gate toward Pune!
    const homeLot = this.map.parkingLotById.home;
    const homeBay = homeLot ? homeLot.bays[2] : null;
    this.player.setGear(1);
    if (homeBay) {
      this.player.placeAt(homeBay.x, homeBay.z, homeBay.outwardYaw, this.map);
    } else {
      const home = this.map.nodes.home;
      this.player.placeAt(home.x - 4.5, home.z - 22, Math.PI, this.map);
    }
    this.traffic.populate(this.map, this.timingId, null, this.multiRes);
    this._recomputeGpsRoute(true);
    this.player.cameraInitialized = false;
    this.player.updateCamera(this.camera, 0.016);
    this.multiRes?.update(this.camera, this.player.pos, 0, { immediate: true });

    this.ui.updateCruiseLabel(false);
    this.ui.updateCameraLabel(this.player.getCameraModeName());
    this.ui.updateGpsLineLabel(this.show3DGpsLine);
    this.ui.showScreen('driving');
    this.radio.start();
    this.ui.showToast('Gear 1 (20 km/h) · Shift + ↑/↓ to change gear · Park in any P lot');
  }

  _parkCarInLot(lot) {
    if (!lot) return;
    const bay = this.map.findNearestOpenBay(lot, this.player.pos.x, this.player.pos.z);
    if (!bay) return;

    // Pick whichever orientation (nose-in vs backed-in) is closer to the player's current heading so car never flips 180°!
    const wrapDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    const noseInDiff = wrapDiff(this.player.yaw, bay.yaw);
    const backInDiff = wrapDiff(this.player.yaw, bay.outwardYaw);
    const targetYaw = backInDiff < noseInDiff ? bay.outwardYaw : bay.yaw;

    this.player.pos.set(bay.x, this.map.getDriveSurfaceHeight(bay.x, bay.z), bay.z);
    this.player.yaw = targetYaw;
    this.player.speed = 0;
    this.player.steerAngle = 0;
    this.player.steerInputSmooth = 0;
    this.player.cruiseControl = false;
    this.player.syncTransform();
  }

  keepDriving() {
    this.walker.setVisible(false);
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
    this.mode = 'driving';
    this.activeTask = 'free_drive';
    this.gpsTargetId = null;
    this.player.speed = 0;
    this.player.cruiseControl = false;
    this.player.cameraInitialized = false;
    this._recomputeGpsRoute(true);

    this.ui.updateCruiseLabel(false);
    this.ui.showScreen('driving');
    this.radio.start();
    this.ui.showToast('Cruising Pune · Stop at any destination or click a map pin for GPS');
  }

  _findNearestLandmark(maxDist = Infinity, includeHome = true) {
    let bestId = null;
    let bestDist = maxDist;
    for (const [id, nd] of Object.entries(this.map.nodes)) {
      if (!nd.landmark) continue;
      if (!includeHome && id === 'home') continue;
      const d = Math.hypot(this.player.pos.x - nd.x, this.player.pos.z - nd.z);
      if (d < bestDist) {
        bestDist = d;
        bestId = id;
      }
    }
    return bestId ? { id: bestId, node: this.map.nodes[bestId], dist: bestDist } : null;
  }

  stepOutOfCar() {
    if (this.mode !== 'arrived_destination' && this.mode !== 'arrived_home' && this.mode !== 'driving') return;

    if (this.mode === 'driving') {
      if (Math.abs(this.player.speed) > 3.5) {
        this.ui.showToast('Slow down to a stop before stepping out of the car');
        return;
      }

      const insideLot = this.map.isInsideParkingLot(this.player.pos.x, this.player.pos.z, null, 1.5);
      if (insideLot) {
        // Neatly align car inside the nearest open bay before stepping out!
        this._parkCarInLot(insideLot);
        if (insideLot.id === 'home') {
          this.walkOrigin = 'arrived_home';
          const hm = this.map.nodes.home?.marathiName;
          this.walkLocationName = hm ? `Home · ${hm}` : 'Home · Sahyadri Heights';
          this.lastDepartedSpotId = 'home';
        } else if (insideLot.isTransitionParking || !DESTINATIONS[insideLot.id]) {
          this.walkOrigin = 'old_town_parking';
          this.lastDepartedSpotId = insideLot.id;
          this.walkLocationName = insideLot.marathiName
            ? `${insideLot.label} (${insideLot.marathiName})`
            : insideLot.label;
        } else {
          this.walkOrigin = 'arrived_destination';
          this.destinationId = insideLot.id;
          this.visitedDestinations.add(insideLot.id);
          this.lastDepartedSpotId = insideLot.id;
          const dm = this.map.nodes[insideLot.id]?.marathiName;
          const dn = DESTINATIONS[insideLot.id]?.name || insideLot.label;
          this.walkLocationName = dm ? `${dn} (${dm})` : dn;
        }
      } else {
        // Near a destination (or Home) but NOT in its designated P Parking Lot -> guide driver into the lot!
        const near = this._findNearestLandmark(65, true);
        if (near) {
          const spotLabel = near.id === 'home' ? 'Home' : DESTINATIONS[near.id]?.name || near.node.label;
          this.ui.showToast(`Pull into the blue P Parking Lot right beside ${spotLabel} to park & step out`);
          return;
        }
        this.walkOrigin = 'roadside';
        this.walkLocationName = 'Pune Boulevard';
      }
    } else {
      this.walkOrigin = this.mode;
      if (this.walkOrigin === 'arrived_destination' && this.destinationId && DESTINATIONS[this.destinationId]) {
        const dm = this.map.nodes[this.destinationId]?.marathiName;
        const dn = DESTINATIONS[this.destinationId].name;
        this.walkLocationName = dm ? `${dn} (${dm})` : dn;
      } else {
        const hm = this.map.nodes.home?.marathiName;
        this.walkLocationName = hm ? `Home · ${hm}` : 'Home · Sahyadri Heights';
      }
    }

    this.mode = 'walking';
    this.player.speed = 0;
    this.player.isReversing = false;
    this.player.cruiseControl = false;
    this.player.setInteriorView(false);

    let anchorNode = null;
    if (this.walkOrigin === 'arrived_destination' && this.destinationId) {
      anchorNode = this.map.nodes[this.destinationId];
    } else if (this.walkOrigin === 'arrived_home') {
      anchorNode = this.map.nodes.home;
    } else {
      anchorNode = {
        x: this.player.pos.x + Math.sin(this.player.yaw) * 14,
        z: this.player.pos.z + Math.cos(this.player.yaw) * 14
      };
    }

    this.walker.startStepOutFromCar(this.player, this.map, anchorNode);
    // Soften parked car's headlight beam to gentle parking-lamp level so human isn't washed out by glare!
    if (this.player.headlightsOn) this.player.headlightSpot.intensity *= 0.25;
    this.walker.updateCamera(this.camera, 0.016);
    this.world.updateGpsRibbon(null, false);
    this.ui.updateWalkPovLabel(this.walker.getViewModeLabel());
    this.ui.showScreen('walking');
    this.ui.showToast(`Stepping out at ${this.walkLocationName} — press C for 1st/3rd Person POV`);
  }

  tryEnterCar() {
    if (this.mode !== 'walking' || this.walker.isAnimating()) return false;
    const dist = this.walker.distanceToCar(this.player);
    if (!this.walker.isNearCar(this.player)) {
      this.ui.showToast(`Walk closer to your car (${Math.round(dist)} m away) to get back in`);
      return false;
    }

    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }

    this.walker.startStepIntoCar(this.player, this.map, () => {
      this.player.applyTiming(this.timingId); // Restore full driving headlights
      this.mode = 'driving';
      this.player.cameraInitialized = false;
      this._recomputeGpsRoute(true);
      this.ui.showScreen('driving');
      this.ui.showToast(
        this.walkOrigin === 'arrived_destination'
          ? 'Back in car · Drive to another Pune spot or click Home on the map'
          : 'Back in car · Free Drive'
      );
    });
    return true;
  }

  isWalkerNearParvatiTemple() {
    const shrine = this.world?.parvatiShrine;
    if (!shrine || this.mode !== 'walking') return false;
    const d = Math.hypot(this.walker.pos.x - shrine.centerX, this.walker.pos.z - shrine.centerZ);
    return d <= shrine.radius;
  }

  _isInteractableNearby(it) {
    if (!it || this.mode !== 'walking') return false;
    if (Math.abs(this.walker.pos.y - it.y) > 2.6) return false;
    return Math.hypot(this.walker.pos.x - it.x, this.walker.pos.z - it.z) <= it.radius + 1.15;
  }

  _pickNearbyAtNdc(ndcX, ndcY) {
    if (this.mode !== 'walking' || !this.world?.pickNearbyInteractable) return null;
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    return this.world.pickNearbyInteractable(this.raycaster, this.walker.pos);
  }

  selectNearbyAtNdc(ndcX, ndcY) {
    const hit = this._pickNearbyAtNdc(ndcX, ndcY);
    this.selectedInteractableId = hit ? hit.id : null;
    return hit ? hit.id : null;
  }

  selectInteractableById(id) {
    if (!id) {
      this.selectedInteractableId = null;
      return false;
    }
    const it = (this.world?.interactables || []).find((o) => o.id === id);
    if (!it || !this._isInteractableNearby(it)) return false;
    this.selectedInteractableId = it.id;
    return true;
  }

  getNearestInteractable() {
    if (this.mode !== 'walking') return null;
    const list = this.world?.interactables;
    if (!list?.length) return null;
    const wx = this.walker.pos.x;
    const wy = this.walker.pos.y;
    const wz = this.walker.pos.z;
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (Math.abs(wy - it.y) > 2.6) continue;
      const d = Math.hypot(wx - it.x, wz - it.z);
      if (d <= it.radius && d < bestD) {
        bestD = d;
        best = it;
      }
    }
    return best;
  }

  // Hybrid Q resolution: if an object is explicitly mouse-selected (and still nearby), ONLY that object activates!
  // Otherwise, fall back seamlessly to the closest nearby interactable object.
  getActiveInteractable() {
    if (this.mode !== 'walking') return null;
    if (this.selectedInteractableId) {
      const sel = (this.world?.interactables || []).find((o) => o.id === this.selectedInteractableId);
      if (sel && this._isInteractableNearby(sel)) {
        return { obj: sel, isMouseSelected: true };
      }
      this.selectedInteractableId = null;
    }
    const nearest = this.getNearestInteractable();
    return nearest ? { obj: nearest, isMouseSelected: false } : null;
  }

  interactWithNearestObject() {
    if (this.mode !== 'walking' || this.walker.isAnimating() || this.liftCutsceneActive) return false;
    if (this.walker.isInPosture()) {
      const prev = this.walker.getPosture();
      this.walker.exitPosture();
      this.ui.showToast(prev?.mode === 'lie' ? 'Got up from Bed' : `Stood up from ${prev?.obj?.label || 'seat'}`);
      return true;
    }
    const active = this.getActiveInteractable();
    const obj = active?.obj || null;
    if (!obj) {
      this.ui.showToast('Move closer or click a nearby door, window, switch, furniture, or temple to interact (Q)');
      return false;
    }
    if (obj.kind === 'pray') {
      return this.prayAtTemple();
    }
    if (obj.kind === 'toggle_light') {
      return Boolean(this.toggleFlatLight(obj.lightId));
    }
    if (obj.kind === 'toggle_door') {
      const res = this.world?.toggleFlatMainDoor?.();
      if (res) {
        this.radio.playDoorSound(res.isOpen);
        this.ui.showToast(`Flat 601 House Door: ${res.isOpen ? 'OPEN' : 'CLOSED'}`);
      }
      return Boolean(res);
    }
    if (obj.kind === 'toggle_window') {
      const res = this.world?.toggleFlatBedroomWindow?.();
      if (res) {
        this.radio.playWindowSlideSound(res.isOpen);
        this.ui.showToast(`Bedroom Sliding Window: ${res.isOpen ? 'OPEN' : 'CLOSED'}`);
      }
      return Boolean(res);
    }
    const ok = this.walker.startPosture(obj);
    if (ok) {
      this.ui.showToast(
        obj.mode === 'lie'
          ? `Lying down on ${obj.label} · Press Q or WASD to get up`
          : `Sitting on ${obj.label} · Press Q or WASD to stand up`
      );
    }
    return ok;
  }

  // Board a Maharashtra PMPML City Bus or MSRTC Express Bus strictly within its 5-second stop window!
  boardBus(bus) {
    if (!bus || bus.state !== 'stopped' || this.mode !== 'walking') return false;
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.selectedInteractableId = null;
    this.world?.setInteractHighlight?.(null, false);
    this.walker.setVisible(false);
    this.ridingBus = bus;
    this.busLookYaw = 0;
    this.busLookPitch = 0.06;
    this.mode = 'riding_bus';
    this.buses.setRidingBus(bus);
    this.ui.showScreen('riding_bus');
    this.buses.updateRidingCamera(bus, this.camera, this.busLookYaw, this.busLookPitch);
    this.multiRes?.update(this.camera, bus.pos, 0, { immediate: true });
    return true;
  }

  tryBoardNearbyBus() {
    if (this.mode !== 'walking') return false;
    const bus = this.buses?.findBoardableBusNear(this.walker.pos.x, this.walker.pos.y, this.walker.pos.z, 8.0);
    return bus ? this.boardBus(bus) : false;
  }

  // Alight from the bus strictly during its 5-second stop window (NO arrival announcements/popups!)
  tryAlightBus() {
    if (this.mode !== 'riding_bus' || !this.ridingBus) return false;
    if (!this.buses.canAlightBus(this.ridingBus)) return false;
    const alight = this.buses.getAlightPosition(this.ridingBus, this.map);
    const stopName = this.ridingBus.currentStop?.stop?.name || 'Pune Bus Stop';
    this.buses.setRidingBus(null);
    this.ridingBus = null;
    this.mode = 'walking';
    this.walkLocationName = stopName;
    this.walker.setVisible(true);
    this.walker.teleportToLiftFloor(alight.x, alight.y, alight.z, alight.yaw);
    this.walker.updateCamera(this.camera, 0.016);
    this.multiRes?.update(this.camera, this.walker.pos, 0, { immediate: true });
    this.ui.showScreen('walking');
    return true;
  }

  toggleFlatLight(lightId, forceState = null) {
    const res = this.world?.toggleFlatLight?.(lightId, forceState);
    if (!res) return null;
    this.radio.playLightSwitchClick(res.isOn);
    this.ui.showToast(`${res.label}: ${res.isOn ? 'ON' : 'OFF'}`);
    return res;
  }

  prayAtTemple() {
    if (this.mode !== 'walking' || this.walker.isAnimating()) return false;
    const shrine = this.world?.parvatiShrine;
    if (!shrine) return false;
    if (!this.isWalkerNearParvatiTemple()) {
      this.ui.showToast('Walk up the Parvati Temple steps atop City Hill to pray');
      return false;
    }
    this.walker.startPrayer(shrine.x, shrine.z);
    this.world.triggerTemplePrayer();
    this.radio.playTemplePrayerBell();
    this.ui.showToast('Praying at श्री पार्वती मंदिर · Parvati Temple — शुभं भवतु');
    return true;
  }

  getNearbySahyadriLift() {
    const lift = this.world?.sahyadriLift;
    if (!lift || this.mode !== 'walking') return null;
    const dg = Math.hypot(this.walker.pos.x - lift.ground.x, this.walker.pos.z - lift.ground.z);
    if (dg <= lift.radius && Math.abs(this.walker.pos.y - lift.ground.y) < 3.0) {
      return { floor: 'ground', targetFloor: 'sixth', label: 'Lift to 6th Floor (Flat 601)' };
    }
    const d6 = Math.hypot(this.walker.pos.x - lift.sixth.x, this.walker.pos.z - lift.sixth.z);
    if (d6 <= (lift.sixth.radius || lift.radius) && Math.abs(this.walker.pos.y - lift.sixth.y) < 3.0) {
      return { floor: 'sixth', targetFloor: 'ground', label: 'Lift to Ground Floor' };
    }
    return null;
  }

  useSahyadriLift() {
    if (this.mode !== 'walking' || this.walker.isAnimating() || this.liftCutsceneActive) return false;
    const near = this.getNearbySahyadriLift();
    const lift = this.world?.sahyadriLift;
    if (!near || !lift) {
      this.ui.showToast('Walk to the Wing A Lift Lobby (right of Sahyadri Heights entrance) to take the lift');
      return false;
    }
    const goingUp = near.floor === 'ground';
    const dest = goingUp ? lift.sixth : lift.ground;
    this.liftCutsceneActive = true;
    this.radio.playElevatorChime(goingUp);
    const label = goingUp
      ? 'Wing A Lift · Floor 6 · Flat 601 (Our House)'
      : 'Wing A Lift · Ground Floor · Sahyadri Heights';
    this.ui.playLiftCutscene(
      label,
      () => {
        // On-Demand Flat 601 Interior Tier-1 mount on Floor 6 arrival, clean GPU disposal on Ground Floor return!
        this.multiRes?.forceTier('flat601_interior', goingUp ? 1 : 0);
        this.walker.teleportToLiftFloor(dest.exitX, dest.y, dest.exitZ, dest.exitYaw);
        this.walker.updateCamera(this.camera, 0.016);
        this.multiRes?.update(this.camera, this.walker.pos, 0, { immediate: true });
      },
      () => {
        this.liftCutsceneActive = false;
        this.ui.showToast(
          goingUp
            ? '6th Floor · Flat 601 (1-BHK with East-Facing Balcony · Welcome Home!)'
            : 'Ground Floor · Sahyadri Heights Society'
        );
      }
    );
    return true;
  }

  startDriveHome(autoFaceRoute = true) {
    this.walker.setVisible(false);
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
    this.mode = 'driving';
    this.activeTask = 'to_home';
    this.gpsTargetId = 'home';

    // Keep car right where it is parked at the destination
    this.player.speed = 0;
    this.player.cruiseControl = false;
    this.traffic.populate(this.map, this.timingId, null);
    this._recomputeGpsRoute(true);

    if (autoFaceRoute && this.activeRoute.points.length >= 2) {
      const nextPt = this.activeRoute.points[Math.min(2, this.activeRoute.points.length - 1)];
      const yawToRoute = Math.atan2(nextPt.x - this.player.pos.x, nextPt.z - this.player.pos.z);
      this.player.yaw = yawToRoute;
      this.player.syncTransform();
    }
    this.player.cameraInitialized = false;

    this.ui.updateCruiseLabel(false);
    this.ui.showScreen('driving');
    this.radio.start();
    this.ui.showToast('GPS Route set → Drive Back Home');
  }

  openMenu() {
    this.walker.setVisible(false);
    this.buses?.setRidingBus?.(null);
    this.multiRes?.forceTier?.('flat601_interior', 0);
    this.ridingBus = null;
    this.selectedInteractableId = null;
    this.world?.setInteractHighlight?.(null, false);
    this.player.isReversing = false;
    this.player.setInteriorView(false);
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
    this.mode = 'menu';
    this.ui.showScreen('menu');
  }

  _updateMenuPreviewCamera() {
    // Sweeping panoramic preview along expanded Western Pune Boulevard overlooking hills, Old City & reflective skyline!
    const sway = Math.sin(this.elapsed * 0.14) * 16;
    this.camera.position.set(-1182 + sway, 18, 220);
    this.camera.lookAt(-680, 18, -240);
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
    // Clear departure cooldown once car leaves the parking lot and drives > 34m away from lot center
    if (this.lastDepartedSpotId) {
      const depLot = this.map.parkingLotById?.[this.lastDepartedSpotId];
      const depNode = this.map.nodes[this.lastDepartedSpotId];
      const refX = depLot ? depLot.x : depNode?.x || 0;
      const refZ = depLot ? depLot.z : depNode?.z || 0;
      if (
        !this.map.isInsideParkingLot(this.player.pos.x, this.player.pos.z, depLot, 3.0) &&
        Math.hypot(this.player.pos.x - refX, this.player.pos.z - refZ) > 34
      ) {
        this.lastDepartedSpotId = null;
      }
    }

    // Require driving into the destination's dedicated P Parking Lot (slowing below ~20 km/h) so car parks cleanly in a bay!
    for (const destId of Object.keys(DESTINATIONS)) {
      if (destId === this.lastDepartedSpotId) continue;
      const lot = this.map.parkingLotById?.[destId];
      if (!lot) continue;
      if (
        this.map.isInsideParkingLot(this.player.pos.x, this.player.pos.z, lot, 1.0) &&
        Math.abs(this.player.speed) <= 5.6
      ) {
        this._parkCarInLot(lot);
        this.destinationId = destId;
        this.visitedDestinations.add(destId);
        this.lastDepartedSpotId = destId;
        if (this.gpsTargetId === destId) {
          this.gpsTargetId = null;
          this.activeTask = 'free_drive';
          this._recomputeGpsRoute(true);
        }
        this.mode = 'arrived_destination';
        this.player.isReversing = false;
        this.player.setInteriorView(false);
        this.ui.setArrivalInfo(destId, this.map.nodes[destId]?.marathiName || '');
        this.ui.showScreen('arrived_destination');
        return;
      }
    }

    // Check return parking in Home's P Parking Lot (after visiting a spot or when navigating Home)
    if (this.lastDepartedSpotId !== 'home' && (this.visitedDestinations.size > 0 || this.gpsTargetId === 'home')) {
      const homeLot = this.map.parkingLotById?.home;
      if (
        homeLot &&
        this.map.isInsideParkingLot(this.player.pos.x, this.player.pos.z, homeLot, 1.0) &&
        Math.abs(this.player.speed) <= 5.6
      ) {
        this._parkCarInLot(homeLot);
        this.lastDepartedSpotId = 'home';
        this.gpsTargetId = null;
        this.activeTask = 'free_drive';
        this._recomputeGpsRoute(true);
        this.mode = 'arrived_home';
        this.player.isReversing = false;
        this.player.setInteriorView(false);
        this.ui.setHomeCompleteInfo(this.visitedDestinations, this.timingId);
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
      if (!this._isDraggingLook() && !this._holdDebugLook) {
        this.player.lookYawOffset *= Math.exp(-3.5 * dt);
        this.player.lookPitchOffset *= Math.exp(-3.5 * dt);
      }

      this.player.update(dt, this.map, this.input, true);
      if (this.oldCityToastCooldown > 0) this.oldCityToastCooldown = Math.max(0, this.oldCityToastCooldown - dt);
      if (this.player.oldCityBlockedNotice && this.oldCityToastCooldown <= 0) {
        this.oldCityToastCooldown = 2.8;
        this.ui.showToast('Old City · No private cars allowed (City Buses & Walkers only; Parvati Hill road is open)');
      }
      this.traffic.update(dt, this.map, this.player, this.buses?.buses);
      this.buses.update(dt, this.map, this.player, null, this.traffic?.vehicles);
      this.player.updateCamera(this.camera, dt);
      this.player.updateGanpatiShadow?.(this.sunLight);
      this._checkArrival();

      // Recompute live dynamic GPS route every 0.35s when a map pin is active
      this.gpsRecomputeTimer += dt;
      if (this.gpsRecomputeTimer >= 0.35) {
        this.gpsRecomputeTimer = 0;
        if (this.gpsTargetId) this._recomputeGpsRoute(false);
      }

      const activeDest = this.gpsTargetId && this.gpsTargetId !== 'home'
        ? DESTINATIONS[this.gpsTargetId]
        : this.destinationId
          ? DESTINATIONS[this.destinationId]
          : null;
      const nearestDest = this._findNearestLandmark(Infinity, false);
      const currentRoadOrChowk = this.map.getRoadOrChowkAt(this.player.pos.x, this.player.pos.z);
      const currentNh = this.map.getNeighborhoodAt(this.player.pos.x, this.player.pos.z);

      // Detect nearby destination (or Home) Parking Lot to prompt driver smoothly into the P lot!
      let nearbyParking = null;
      for (const lot of this.map.parkingLots || []) {
        if (lot.id === this.lastDepartedSpotId) continue;
        if (lot.id === 'home' && this.visitedDestinations.size === 0 && this.gpsTargetId !== 'home') continue;
        const dLot = Math.hypot(this.player.pos.x - lot.x, this.player.pos.z - lot.z);
        const inside = this.map.isInsideParkingLot(this.player.pos.x, this.player.pos.z, lot, 1.0);
        if (inside || dLot < 62) {
          nearbyParking = {
            id: lot.id,
            name: lot.id === 'home' ? 'Home' : DESTINATIONS[lot.id]?.name || lot.label,
            marathiName: lot.marathiName || this.map.nodes[lot.id]?.marathiName || '',
            dist: dLot,
            inside
          };
          break;
        }
      }

      const currentInsideLot = this.map.isInsideParkingLot(this.player.pos.x, this.player.pos.z, null, 1.5);
      const canStepOutHere = Math.abs(this.player.speed) <= 3.5 && Boolean(currentInsideLot);
      const insideLotLabel = currentInsideLot
        ? currentInsideLot.id === 'home'
          ? `Home Parking · ${this.map.nodes.home?.marathiName || ''}`
          : `${DESTINATIONS[currentInsideLot.id]?.name || currentInsideLot.label} · ${currentInsideLot.marathiName || ''}`
        : null;
      const remainingKm = Math.max(0, this.activeRoute.distanceMeters / 1000);
      const progress = Math.max(
        0,
        Math.min(1, 1 - this.activeRoute.distanceMeters / Math.max(100, this.initialRouteDist))
      );
      const trafficProfile = computeTrafficProfile(
        this.timingId,
        this.gpsTargetId && this.gpsTargetId !== 'home' ? this.gpsTargetId : null
      );

      this.ui.updateDrivingHud({
        gpsTargetId: this.gpsTargetId,
        destinationName: activeDest ? activeDest.name : null,
        currentRoadOrChowk,
        neighborhoodName: currentNh?.name || '',
        nearbyParking,
        nearestSpotName: canStepOutHere
          ? insideLotLabel
          : nearestDest
            ? DESTINATIONS[nearestDest.id]?.name || nearestDest.node.label
            : null,
        nearestSpotDistKm: nearestDest ? nearestDest.dist / 1000 : null,
        canStepOutHere,
        progress,
        remainingKm,
        speedKmh: this.player.getSpeedKmh(),
        gearLabel: this.player.getGearLabel(),
        gearMaxKmh: this.player.getGearMaxKmh(),
        isReversing: this.player.isReversing,
        isCockpitReverse: this.player.isReversing && this.player.cameraModeIndex === 2,
        compass: this.player.getCompassLabel(),
        trafficSummary: trafficProfile.summary
      });

      const wfNode = this.map.nodes.waterfall;
      const distWf = Math.hypot(this.player.pos.x - wfNode.x, this.player.pos.z - wfNode.z);
      const wfProx = Math.max(0, 1 - distWf / 260);
      this.radio.updateAmbient(this.player.speed, wfProx, true);
    } else if (this.mode === 'walking') {
      this.walker.update(dt, this.map, this.player, this.input);
      this.traffic.update(dt, this.map, this.player, this.buses?.buses);
      this.buses.update(dt, this.map, this.player, null, this.traffic?.vehicles);
      this.walker.updateCamera(this.camera, dt);

      // Update hover raycast & 3D selection highlight strictly for nearby interactables!
      const ptrLocked = document.pointerLockElement === this.canvas;
      const hoverHit = this._pickNearbyAtNdc(ptrLocked ? 0 : this.lastMouseNdc.x, ptrLocked ? 0 : this.lastMouseNdc.y);
      this.hoveredInteractableId = hoverHit?.id || null;
      const activeInteract = this.getActiveInteractable();
      if (activeInteract?.isMouseSelected) {
        this.world.setInteractHighlight(activeInteract.obj, true);
      } else if (hoverHit) {
        this.world.setInteractHighlight(hoverHit, false);
      } else {
        this.world.setInteractHighlight(null, false);
      }

      const boardableBus = this.buses.findBoardableBusNear(this.walker.pos.x, this.walker.pos.y, this.walker.pos.z, 8.0);
      const currentNh = this.map.getNeighborhoodAt(this.walker.pos.x, this.walker.pos.z);
      const liveZone = this.world?.getSahyadriZoneName?.(
        this.walker.pos.x,
        this.walker.pos.y,
        this.walker.pos.z
      );
      const inFlat601 = Boolean(liveZone && liveZone.startsWith('Flat 601'));
      this.ui.updateWalkingHud({
        locationName: liveZone || this.walkLocationName,
        neighborhoodName: inFlat601 ? '' : currentNh?.name || '',
        distToCarMeters: this.walker.distanceToCar(this.player),
        isNearCar: this.walker.isNearCar(this.player),
        compass: this.walker.getCompassLabel(),
        nearInteractable: activeInteract?.obj || null,
        isMouseSelected: Boolean(activeInteract?.isMouseSelected),
        hoveredInteractable: hoverHit,
        boardableBus,
        pointerLocked: ptrLocked,
        activePosture: this.walker.getPosture(),
        isPraying: this.walker.isPraying(),
        nearLift: this.getNearbySahyadriLift(),
        isRidingLift: Boolean(this.liftCutsceneActive || this.walker.isRidingLift()),
        inFlat601,
        flatLights: inFlat601 ? this.world.getFlatLightStates() : null
      });

      const wfNode = this.map.nodes.waterfall;
      const distWf = Math.hypot(this.walker.pos.x - wfNode.x, this.walker.pos.z - wfNode.z);
      const wfProx = Math.max(0, 1 - distWf / 260);
      this.radio.updateAmbient(0, wfProx, false);
    } else if (this.mode === 'riding_bus' && this.ridingBus) {
      this.traffic.update(dt, this.map, this.player, this.buses?.buses);
      this.buses.update(dt, this.map, this.player, this.ridingBus, this.traffic?.vehicles);
      this.buses.updateRidingCamera(this.ridingBus, this.camera, this.busLookYaw, this.busLookPitch);
      const nh = this.map.getNeighborhoodAt(this.ridingBus.pos.x, this.ridingBus.pos.z);
      this.ui.updateBusRidingHud({ bus: this.ridingBus, neighborhoodName: nh?.name || 'Pune' });
      const wfNode = this.map.nodes.waterfall;
      const distWf = Math.hypot(this.ridingBus.pos.x - wfNode.x, this.ridingBus.pos.z - wfNode.z);
      this.radio.updateAmbient(this.ridingBus.speed * 0.7, Math.max(0, 1 - distWf / 260), true);
    } else if (this.mode === 'menu') {
      this.traffic.update(dt, this.map, this.player, this.buses?.buses);
      this.buses.update(dt, this.map, this.player, null, this.traffic?.vehicles);
      this._updateMenuPreviewCamera();
      this.radio.updateAmbient(0, 0, false);
    } else {
      this.buses.update(dt, this.map, this.player, null, this.traffic?.vehicles);
      this._updateArrivalShowcaseCamera(dt);
      const wfProx = this.mode === 'arrived_destination' && this.destinationId === 'waterfall' ? 0.9 : 0;
      this.radio.updateAmbient(0, wfProx, false);
    }

    // Always render the static bottom-left Pune Minimap when out of menu!
    if (this.mode !== 'menu' && this.minimap) {
      this.minimap.render({
        player: this.player,
        walker: this.walker,
        ridingBus: this.mode === 'riding_bus' ? this.ridingBus : null,
        isWalking: this.mode === 'walking',
        routePoints: this.activeRoute.points,
        activeTargetId,
        trafficVehicles: this.traffic.vehicles,
        buses: this.buses?.buses || null,
        busStops: this.buses?.stops || null,
        elapsed: this.elapsed,
        accentColor: TIMINGS[this.timingId].accentColor
      });
    }

    this.sky.syncToCamera(this.camera.position);
    const lightFocus =
      this.mode === 'menu'
        ? this.camera.position
        : this.mode === 'riding_bus' && this.ridingBus
          ? this.ridingBus.pos
          : this.mode === 'walking'
            ? this.walker.pos
            : this.player.pos;
    this.multiRes?.update(this.camera, lightFocus, dt);
    this.world.update(dt, this.elapsed, this.mode === 'driving' ? activeTargetId : null, this.mode === 'driving', lightFocus);
    this.ui.updateVisualizer(this.radio.getVisualizerLevels(8));

    this.composer.render();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new VibeDriveGame();
});
