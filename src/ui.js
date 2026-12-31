// Minimalist glassmorphic UI controller for VibeDrive: Pune

import {
  CAR_PAINTS,
  DESTINATIONS,
  TIMINGS,
  TIMING_ORDER,
  computeTrafficProfile
} from './config.js';

export class VibeUI {
  constructor(callbacks) {
    this.cb = callbacks;
    this.selectedTiming = 'dusk';
    this.selectedPaint = 'ivory';
    this.hudHidden = false;
    this.toastTimer = null;

    this.el = {
      menuOverlay: document.getElementById('menu-overlay'),
      menuAstroText: document.getElementById('menu-astro-text'),
      timingGrid: document.getElementById('timing-grid'),
      paintSwatches: document.getElementById('paint-swatches'),
      menuTrafficSummary: document.getElementById('menu-traffic-summary'),
      menuMusicSummary: document.getElementById('menu-music-summary'),
      btnStartDrive: document.getElementById('btn-start-drive'),

      hud: document.getElementById('hud'),
      minimapDock: document.getElementById('minimap-dock'),
      minimapCanvas: document.getElementById('minimap-canvas'),
      hudHiddenHint: document.getElementById('hud-hidden-hint'),
      hudTaskBadge: document.getElementById('hud-task-badge'),
      hudDistance: document.getElementById('hud-distance'),
      hudRouteTitle: document.getElementById('hud-route-title'),
      hudProgressTrack: document.getElementById('hud-progress-track'),
      hudProgressFill: document.getElementById('hud-progress-fill'),
      hudAstro: document.getElementById('hud-astro'),
      hudTraffic: document.getElementById('hud-traffic'),
      hudGear: document.getElementById('hud-gear'),
      hudSpeed: document.getElementById('hud-speed'),
      hudCompass: document.getElementById('hud-compass'),
      reverseCamOverlay: document.getElementById('reverse-cam-overlay'),
      reverseGuidesSvg: document.getElementById('reverse-guides-svg'),

      btnHudMenu: document.getElementById('btn-hud-menu'),
      btnHudCamera: document.getElementById('btn-hud-camera'),
      btnHudGps: document.getElementById('btn-hud-gps'),
      btnHudCruise: document.getElementById('btn-hud-cruise'),
      btnHudHide: document.getElementById('btn-hud-hide'),

      radioVisualizer: document.getElementById('radio-visualizer'),
      radioTitle: document.getElementById('radio-track-title'),
      radioArtist: document.getElementById('radio-track-artist'),
      radioBadge: document.getElementById('radio-source-badge'),
      btnRadioPrev: document.getElementById('btn-radio-prev'),
      btnRadioNext: document.getElementById('btn-radio-next'),
      btnRadioMute: document.getElementById('btn-radio-mute'),
      btnRadioMode: document.getElementById('btn-radio-mode'),
      btnRadioYtWin: document.getElementById('btn-radio-ytwin'),
      btnRadioLoad: document.getElementById('btn-radio-load'),
      menuMusicToggle: document.getElementById('menu-music-toggle'),
      musicFileInput: document.getElementById('music-file-input'),

      arrivalOverlay: document.getElementById('arrival-overlay'),
      arrivalTitle: document.getElementById('arrival-title'),
      arrivalDesc: document.getElementById('arrival-desc'),
      returnTimingPills: document.getElementById('return-timing-pills'),
      btnStepOut: document.getElementById('btn-step-out'),
      btnDriveHome: document.getElementById('btn-drive-home'),
      btnKeepDriving: document.getElementById('btn-keep-driving'),
      btnArrivalMenu: document.getElementById('btn-arrival-menu'),

      homeOverlay: document.getElementById('home-overlay'),
      homeSummary: document.getElementById('home-summary'),
      btnStepOutHome: document.getElementById('btn-step-out-home'),
      btnKeepDrivingHome: document.getElementById('btn-keep-driving-home'),
      btnNewDrive: document.getElementById('btn-new-drive'),

      walkHud: document.getElementById('walk-hud'),
      walkPovBadge: document.getElementById('walk-pov-badge'),
      walkCarDist: document.getElementById('walk-car-dist'),
      walkLocationTitle: document.getElementById('walk-location-title'),
      walkAstro: document.getElementById('walk-astro'),
      walkCompass: document.getElementById('walk-compass'),
      btnWalkLift: document.getElementById('btn-walk-lift'),
      btnWalkInteract: document.getElementById('btn-walk-interact'),
      btnWalkPov: document.getElementById('btn-walk-pov'),
      btnWalkEnterCar: document.getElementById('btn-walk-enter-car'),
      btnWalkMenu: document.getElementById('btn-walk-menu'),
      walkPromptPill: document.getElementById('walk-prompt-pill'),
      walkPromptMain: document.getElementById('walk-prompt-main'),
      walkReticle: document.getElementById('walk-reticle'),
      flatLightsBar: document.getElementById('flat-lights-bar'),
      liftCutscene: document.getElementById('lift-cutscene'),
      liftCutsceneLabel: document.getElementById('lift-cutscene-label'),

      busHud: document.getElementById('bus-hud'),
      busHudBadge: document.getElementById('bus-hud-badge'),
      busHudArea: document.getElementById('bus-hud-area'),
      btnBusMenu: document.getElementById('btn-bus-menu'),

      toast: document.getElementById('toast')
    };

    this.visualizerBars = Array.from(this.el.radioVisualizer.querySelectorAll('span'));

    this._renderMenuCards();
    this._bindEvents();
  }

  _renderMenuCards() {
    // 1. 6 Timing Cards
    this.el.timingGrid.innerHTML = '';
    for (const id of TIMING_ORDER) {
      const t = TIMINGS[id];
      const btn = document.createElement('button');
      btn.className = `timing-card${id === this.selectedTiming ? ' selected' : ''}`;
      btn.dataset.id = id;
      const trackPreview = t.tracks.map((tr) => tr.title).join(' · ');
      btn.innerHTML = `
        <div class="timing-swatch" style="background: ${t.swatch}"></div>
        <div class="timing-name">${t.name}</div>
        <div class="timing-sub">${t.subtitle}</div>
        <div class="timing-tracks" title="${trackPreview}">♫ ${trackPreview}</div>
      `;
      btn.addEventListener('click', () => this.selectTiming(id));
      this.el.timingGrid.appendChild(btn);
    }

    // 2. Car Paint Swatches
    this.el.paintSwatches.innerHTML = '';
    for (const p of CAR_PAINTS) {
      const dot = document.createElement('button');
      dot.className = `paint-dot${p.id === this.selectedPaint ? ' selected' : ''}`;
      dot.style.background = p.hex;
      dot.title = p.name;
      dot.dataset.id = p.id;
      dot.addEventListener('click', () => this.selectPaint(p.id));
      this.el.paintSwatches.appendChild(dot);
    }

    // 4. Return Drive Timing Pills (on Arrival Overlay)
    this.el.returnTimingPills.innerHTML = '';
    for (const id of TIMING_ORDER) {
      const t = TIMINGS[id];
      const pill = document.createElement('button');
      pill.className = `mini-pill${id === this.selectedTiming ? ' selected' : ''}`;
      pill.dataset.id = id;
      pill.textContent = t.name;
      pill.addEventListener('click', () => {
        this.selectTiming(id);
      });
      this.el.returnTimingPills.appendChild(pill);
    }

    this._refreshSummaries();
  }

  _bindEvents() {
    this.el.btnStartDrive.addEventListener('click', () => this.cb.onStartDrive());
    this.el.btnHudMenu.addEventListener('click', () => this.cb.onOpenMenu());
    this.el.btnHudCamera.addEventListener('click', () => this.cb.onCycleCamera());
    this.el.btnHudGps.addEventListener('click', () => this.cb.onToggleGpsLine());
    this.el.btnHudCruise.addEventListener('click', () => this.cb.onToggleCruise());
    this.el.btnHudHide.addEventListener('click', () => this.toggleHudVisibility());

    this.el.btnRadioPrev.addEventListener('click', () => this.cb.onRadioPrev());
    this.el.btnRadioNext.addEventListener('click', () => this.cb.onRadioNext());
    this.el.btnRadioMute.addEventListener('click', () => this.cb.onRadioMute());
    this.el.btnRadioMode.addEventListener('click', () => this.cb.onToggleMusicMode());
    this.el.btnRadioYtWin.addEventListener('click', () => this.cb.onToggleYouTubeWindow());
    this.el.btnRadioLoad.addEventListener('click', () => this.cb.onRadioLoadTrack());

    this.el.menuMusicToggle.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onSetMusicMode(btn.dataset.mode));
    });

    this.el.musicFileInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const buf = await file.arrayBuffer();
      this.cb.onAudioFileDropped(file.name, buf);
      e.target.value = '';
    });

    // Drag-and-drop any MP3/WAV/OGG file onto the game window to play it on the stereo!
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('drop', async (e) => {
      e.preventDefault();
      const file = e.dataTransfer?.files?.[0];
      if (!file || !file.type.startsWith('audio/')) return;
      const buf = await file.arrayBuffer();
      this.cb.onAudioFileDropped(file.name, buf);
    });

    this.el.btnStepOut.addEventListener('click', () => this.cb.onStepOut());
    this.el.btnStepOutHome.addEventListener('click', () => this.cb.onStepOut());
    this.el.btnDriveHome.addEventListener('click', () => this.cb.onStartDriveHome());
    this.el.btnKeepDriving.addEventListener('click', () => this.cb.onKeepDriving());
    this.el.btnKeepDrivingHome.addEventListener('click', () => this.cb.onKeepDriving());
    this.el.btnArrivalMenu.addEventListener('click', () => this.cb.onOpenMenu());
    this.el.btnNewDrive.addEventListener('click', () => this.cb.onOpenMenu());
    this.el.btnWalkLift?.addEventListener('click', () => this.cb.onUseLift?.());
    this.el.btnWalkInteract?.addEventListener('click', () => this.cb.onInteractObject?.());
    this.el.flatLightsBar?.querySelectorAll('.light-pill').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onToggleFlatLight?.(btn.dataset.light));
    });
    this.el.btnWalkPov.addEventListener('click', () => this.cb.onToggleWalkPov());
    this.el.btnWalkEnterCar.addEventListener('click', () => this.cb.onTryEnterCar());
    this.el.btnWalkMenu.addEventListener('click', () => this.cb.onOpenMenu());
    this.el.btnBusMenu?.addEventListener('click', () => this.cb.onOpenMenu());
  }

  selectTiming(id) {
    this.selectedTiming = id;
    const accent = TIMINGS[id].accentColor;
    document.documentElement.style.setProperty('--accent', accent);

    this.el.timingGrid.querySelectorAll('.timing-card').forEach((c) => {
      c.classList.toggle('selected', c.dataset.id === id);
    });
    this.el.returnTimingPills.querySelectorAll('.mini-pill').forEach((p) => {
      p.classList.toggle('selected', p.dataset.id === id);
    });

    this._refreshSummaries();
    this.cb.onSelectTiming(id);
  }

  selectPaint(id) {
    this.selectedPaint = id;
    this.el.paintSwatches.querySelectorAll('.paint-dot').forEach((d) => {
      d.classList.toggle('selected', d.dataset.id === id);
    });
    this.cb.onSelectPaint(id);
  }

  _refreshSummaries() {
    const t = TIMINGS[this.selectedTiming];
    const profile = computeTrafficProfile(this.selectedTiming, null);

    this.el.menuTrafficSummary.textContent = `Traffic: ${profile.summary} (${t.name})`;
    const trackList = t.tracks.map((tr) => `${tr.title} — ${tr.artist}`).join('  ·  ');
    this.el.menuMusicSummary.textContent = `Radio: ${trackList}`;
  }

  updateAstronomyReadout(astro) {
    const text = `Pune · ${astro.dateLabel} · ${astro.timeLabel} · ${astro.moon.summary}`;
    const shortText = `${astro.dateLabel} · ${astro.timeLabel} · ${astro.moon.summary}`;
    this.el.menuAstroText.textContent = text;
    this.el.hudAstro.textContent = shortText;
    if (this.el.walkAstro) this.el.walkAstro.textContent = shortText;
  }

  showScreen(mode) {
    this.el.menuOverlay.classList.toggle('hidden', mode !== 'menu');
    this.el.arrivalOverlay.classList.toggle('hidden', mode !== 'arrived_destination');
    this.el.homeOverlay.classList.toggle('hidden', mode !== 'arrived_home');
    this.el.walkHud.classList.toggle('hidden', mode !== 'walking');
    if (this.el.busHud) this.el.busHud.classList.toggle('hidden', mode !== 'riding_bus');

    const showHud = mode === 'driving';
    this.el.hud.classList.toggle('hidden', !showHud || this.hudHidden);
    this.el.hudHiddenHint.classList.toggle('hidden', !showHud || !this.hudHidden);
    // Keep the static Pune minimap visible in bottom-left corner at ALL times during gameplay!
    this.el.minimapDock.classList.toggle('hidden', mode === 'menu');
  }

  updateBusRidingHud({ bus, neighborhoodName = '' }) {
    if (!bus || !this.el.busHudBadge) return;
    const label = bus.type === 'express' ? 'MSRTC EXPRESS' : 'PMPML CITY BUS';
    this.el.busHudBadge.textContent = `${label} · ${bus.routeNumber}`;
    if (this.el.busHudArea) {
      this.el.busHudArea.textContent = neighborhoodName || 'Pune';
    }
  }

  updateWalkPovLabel(label) {
    if (this.el.btnWalkPov) this.el.btnWalkPov.textContent = `POV: ${label}`;
    if (this.el.walkPovBadge) this.el.walkPovBadge.textContent = `ON FOOT · ${label.toUpperCase()}`;
  }

  updateWalkingHud({
    locationName,
    neighborhoodName = '',
    distToCarMeters,
    isNearCar,
    compass,
    nearInteractable = null,
    isMouseSelected = false,
    hoveredInteractable = null,
    boardableBus = null,
    pointerLocked = false,
    activePosture = null,
    isPraying = false,
    nearLift = null,
    isRidingLift = false,
    inFlat601 = false,
    flatLights = null
  }) {
    const baseTitle = locationName.includes('·') ? locationName : `Exploring ${locationName}`;
    this.el.walkLocationTitle.textContent =
      neighborhoodName && !baseTitle.includes(neighborhoodName)
        ? `${baseTitle} · ${neighborhoodName}`
        : baseTitle;
    this.el.walkCarDist.textContent = `${Math.round(distToCarMeters)} m from car`;
    this.el.walkCompass.textContent = `Facing ${compass}`;
    const hasLift = Boolean(nearLift) || isRidingLift;
    const hasInteract = Boolean(nearInteractable) || Boolean(activePosture) || isPraying;
    const hasBus = Boolean(boardableBus);
    this.el.walkPromptPill.classList.toggle('near', (isNearCar || hasBus) && !hasInteract && !hasLift);
    this.el.walkPromptPill.classList.toggle('temple', hasInteract && !isRidingLift);
    this.el.walkPromptPill.classList.toggle('lift', hasLift && !hasInteract);
    this.el.btnWalkEnterCar.classList.toggle('active', isNearCar);

    if (this.el.walkReticle) {
      this.el.walkReticle.classList.toggle('hidden', !pointerLocked);
      this.el.walkReticle.classList.toggle('active', Boolean(hoveredInteractable || isMouseSelected));
    }

    if (this.el.flatLightsBar) {
      this.el.flatLightsBar.classList.toggle('hidden', !inFlat601);
      if (inFlat601 && flatLights) {
        this.el.flatLightsBar.querySelectorAll('.light-pill').forEach((btn) => {
          btn.classList.toggle('active', Boolean(flatLights[btn.dataset.light]));
        });
      }
    }

    if (this.el.btnWalkLift) {
      this.el.btnWalkLift.classList.toggle('hidden', !hasLift);
      this.el.btnWalkLift.textContent = isRidingLift
        ? 'Lift Moving…'
        : nearLift?.floor === 'ground'
          ? 'Lift → 6th Floor (Enter)'
          : 'Lift → Ground (Enter)';
    }
    if (this.el.btnWalkInteract) {
      this.el.btnWalkInteract.classList.toggle('hidden', !hasInteract || isRidingLift);
      if (isPraying) {
        this.el.btnWalkInteract.textContent = 'Praying…';
      } else if (activePosture) {
        this.el.btnWalkInteract.textContent = activePosture.mode === 'lie' ? 'Get Up (Q)' : 'Stand Up (Q)';
      } else if (nearInteractable) {
        const prefix = isMouseSelected ? '★ ' : '';
        this.el.btnWalkInteract.textContent = `${prefix}${nearInteractable.buttonLabel || 'Interact (Q)'}`;
      }
    }

    if (isRidingLift) {
      this.el.walkPromptMain.innerHTML = 'Riding Sahyadri Heights Wing A Lift…';
    } else if (isPraying) {
      this.el.walkPromptMain.innerHTML = 'Praying at श्री पार्वती मंदिर · Parvati Temple — शुभं भवतु';
    } else if (activePosture) {
      const action = activePosture.mode === 'lie' ? `Lying on ${activePosture.obj.label}` : `Sitting on ${activePosture.obj.label}`;
      const exitVerb = activePosture.mode === 'lie' ? 'get up' : 'stand up';
      this.el.walkPromptMain.innerHTML = `${action} · Press <kbd>Q</kbd> or move to ${exitVerb}`;
    } else if (hasBus) {
      const kindLbl = boardableBus.type === 'express' ? 'MSRTC Express' : 'PMPML Bus';
      this.el.walkPromptMain.innerHTML =
        `${kindLbl} #${boardableBus.routeNumber} stopped (5s) · Press <kbd>Enter</kbd> to board`;
    } else if (nearLift) {
      this.el.walkPromptMain.innerHTML =
        nearLift.floor === 'ground'
          ? 'Press <kbd>Enter</kbd> to take Lift to 6th Floor · Flat 601 (Our House)'
          : 'Press <kbd>Enter</kbd> to take Lift down to Ground Floor · Sahyadri Heights';
    } else if (nearInteractable) {
      const selTag = isMouseSelected ? '<strong>[Selected]</strong> ' : '';
      this.el.walkPromptMain.innerHTML = isNearCar
        ? `${selTag}Press <kbd>Q</kbd> to ${nearInteractable.verb} · <kbd>Enter</kbd> to drive`
        : `${selTag}Press <kbd>Q</kbd> to ${nearInteractable.verb}`;
    } else if (isNearCar) {
      this.el.walkPromptMain.innerHTML = 'Press <kbd>Enter</kbd> to get back in car';
    } else {
      this.el.walkPromptMain.innerHTML = `Walk back to your car (${Math.round(distToCarMeters)} m) or board a stopped Bus (<kbd>Enter</kbd>)`;
    }
  }

  toggleHudVisibility(forceState = null) {
    this.hudHidden = forceState !== null ? !forceState : !this.hudHidden;
    const inDriving =
      this.el.menuOverlay.classList.contains('hidden') &&
      this.el.arrivalOverlay.classList.contains('hidden') &&
      this.el.homeOverlay.classList.contains('hidden');
    if (inDriving) {
      this.el.hud.classList.toggle('hidden', this.hudHidden);
      this.el.hudHiddenHint.classList.toggle('hidden', !this.hudHidden);
    }
  }

  updateDrivingHud({
    gpsTargetId,
    destinationName,
    currentRoadOrChowk,
    neighborhoodName = '',
    nearbyParking,
    nearestSpotName,
    nearestSpotDistKm,
    canStepOutHere,
    progress,
    remainingKm,
    speedKmh,
    gearLabel,
    gearMaxKmh,
    isReversing = false,
    isCockpitReverse = false,
    compass,
    trafficSummary
  }) {
    if (nearbyParking) {
      this.el.hudTaskBadge.textContent = nearbyParking.inside ? 'IN PARKING LOT · P' : 'PARKING AHEAD · P';
      const parkTitle = nearbyParking.marathiName
        ? `${nearbyParking.name} · ${nearbyParking.marathiName}`
        : nearbyParking.name;
      this.el.hudRouteTitle.textContent = nearbyParking.inside
        ? `Slow down to park · ${parkTitle}`
        : `Parking · ${parkTitle}`;
      this.el.hudDistance.textContent = nearbyParking.inside
        ? 'Open bays ahead'
        : `${Math.round(nearbyParking.dist)} m to P`;
      if (this.el.hudProgressTrack) this.el.hudProgressTrack.classList.add('hidden');
    } else if (!gpsTargetId) {
      if (canStepOutHere) {
        this.el.hudTaskBadge.textContent = 'STOPPED · PRESS ENTER';
        this.el.hudRouteTitle.textContent = `At ${nearestSpotName} · Enter to step out`;
      } else if (currentRoadOrChowk) {
        this.el.hudTaskBadge.textContent =
          currentRoadOrChowk.kind === 'chowk'
            ? 'चौक · CHAURAHA'
            : neighborhoodName
              ? neighborhoodName.toUpperCase()
              : 'FREE DRIVE';
        this.el.hudRouteTitle.textContent =
          currentRoadOrChowk.kind === 'chowk' && currentRoadOrChowk.marathiName
            ? `${currentRoadOrChowk.marathiName} · ${currentRoadOrChowk.name}`
            : currentRoadOrChowk.name;
      } else {
        this.el.hudTaskBadge.textContent = neighborhoodName ? neighborhoodName.toUpperCase() : 'FREE DRIVE';
        this.el.hudRouteTitle.textContent = nearestSpotName
          ? `Nearest · ${nearestSpotName}`
          : 'Pune Open World · Drive Anywhere';
      }
      this.el.hudDistance.textContent =
        nearestSpotName && nearestSpotDistKm !== null && nearestSpotDistKm !== undefined
          ? nearestSpotDistKm < 0.06
            ? `At ${nearestSpotName}`
            : `${nearestSpotName} · ${nearestSpotDistKm.toFixed(2)} km`
          : 'Click map pin for GPS';
      if (this.el.hudProgressTrack) this.el.hudProgressTrack.classList.add('hidden');
    } else if (gpsTargetId === 'home') {
      this.el.hudTaskBadge.textContent =
        currentRoadOrChowk?.kind === 'chowk'
          ? currentRoadOrChowk.marathiName || currentRoadOrChowk.name.toUpperCase()
          : 'GPS · HOME';
      this.el.hudRouteTitle.textContent = destinationName
        ? `${destinationName} → Home Parking`
        : 'Navigate → Home Parking · घर';
      this.el.hudDistance.textContent = `${remainingKm.toFixed(2)} km via GPS`;
      if (this.el.hudProgressTrack) this.el.hudProgressTrack.classList.remove('hidden');
      this.el.hudProgressFill.style.width = `${Math.max(0, Math.min(100, progress * 100)).toFixed(1)}%`;
    } else {
      this.el.hudTaskBadge.textContent =
        currentRoadOrChowk?.kind === 'chowk'
          ? currentRoadOrChowk.marathiName || currentRoadOrChowk.name.toUpperCase()
          : 'GPS ROUTE';
      this.el.hudRouteTitle.textContent = `Navigate → ${destinationName} Parking`;
      this.el.hudDistance.textContent = `${remainingKm.toFixed(2)} km via GPS`;
      if (this.el.hudProgressTrack) this.el.hudProgressTrack.classList.remove('hidden');
      this.el.hudProgressFill.style.width = `${Math.max(0, Math.min(100, progress * 100)).toFixed(1)}%`;
    }

    if (this.el.hudGear && gearLabel) {
      this.el.hudGear.textContent = isReversing ? 'R · REV' : `${gearLabel} · ${gearMaxKmh}`;
      this.el.hudGear.classList.toggle('reversing', isReversing);
    }
    if (this.el.reverseCamOverlay) {
      this.el.reverseCamOverlay.classList.toggle('hidden', !isReversing);
    }
    if (this.el.reverseGuidesSvg) {
      this.el.reverseGuidesSvg.classList.toggle('hidden', !isCockpitReverse);
    }
    this.el.hudSpeed.textContent = `${speedKmh}`;
    if (this.el.hudCompass && compass) this.el.hudCompass.textContent = compass;
    this.el.hudTraffic.textContent = `Traffic: ${trafficSummary}`;
  }

  updateGpsLineLabel(visible) {
    this.el.btnHudGps.textContent = `GPS Line: ${visible ? 'On' : 'Off'}`;
    this.el.btnHudGps.classList.toggle('active', visible);
  }

  updateCameraLabel(name) {
    this.el.btnHudCamera.textContent = `Cam: ${name}`;
  }

  updateCruiseLabel(active) {
    this.el.btnHudCruise.textContent = `Cruise: ${active ? 'On' : 'Off'}`;
    this.el.btnHudCruise.classList.toggle('active', active);
  }

  updateMusicMode(mode) {
    const isOnline = mode === 'chrome' || mode === 'inapp';
    this.el.menuMusicToggle.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });
    this.el.btnRadioMode.textContent =
      mode === 'chrome' ? 'Chrome YT' : mode === 'inapp' ? 'In-App YT' : 'Offline';
    this.el.btnRadioMode.classList.toggle('online', isOnline);
    this.el.btnRadioYtWin.classList.toggle('hidden', !isOnline);
    this.el.btnRadioYtWin.textContent = mode === 'chrome' ? 'Open' : 'YT';
  }

  updateRadio({ title, artist, sourceLabel }) {
    this.el.radioTitle.textContent = title;
    this.el.radioArtist.textContent = artist;
    this.el.radioBadge.textContent = sourceLabel;
  }

  updateMuteButton(muted) {
    this.el.btnRadioMute.innerHTML = muted
      ? '<svg viewBox="0 0 16 16"><path d="M2 5.5h3l4-3.5v12l-4-3.5H2v-5zm8.7 1.1L12.1 8l-1.4 1.4 1 1L13.1 9l1.4 1.4 1-1L14.1 8l1.4-1.4-1-1L13.1 7l-1.4-1.4-1 1z"/></svg>'
      : '<svg viewBox="0 0 16 16"><path d="M2 5.5h3l4-3.5v12l-4-3.5H2v-5zm9.5 2.5a3 3 0 0 0-1.1-2.3l-.9 1.1a1.6 1.6 0 0 1 0 2.4l.9 1.1A3 3 0 0 0 11.5 8zm2.3 0a5.3 5.3 0 0 0-2-4.1l-.9 1.1a3.9 3.9 0 0 1 0 6l.9 1.1a5.3 5.3 0 0 0 2-4.1z"/></svg>';
  }

  updateVisualizer(levels) {
    for (let i = 0; i < this.visualizerBars.length; i++) {
      const h = Math.round((levels[i] || 0.08) * 100);
      this.visualizerBars[i].style.height = `${h}%`;
    }
  }

  setArrivalInfo(destId, marathiName = '') {
    const d = DESTINATIONS[destId];
    this.el.arrivalTitle.textContent = marathiName
      ? `Parked · ${d.name} (${marathiName})`
      : `Parked · ${d.name}`;
    this.el.arrivalDesc.textContent = `${d.subtitle}. Your car is safely parked in the bay — press Enter to step out and explore on foot, keep cruising, or drive home.`;
  }

  setHomeCompleteInfo(visitedIds, timingId) {
    const t = TIMINGS[timingId];
    const names = Array.from(visitedIds || [])
      .map((id) => DESTINATIONS[id]?.name)
      .filter(Boolean);
    this.el.homeSummary.textContent = names.length
      ? `Safely parked at Home after visiting ${names.join(', ')} on your ${t.name} scenic Pune drive.`
      : `Safely parked at Home from your ${t.name} scenic Pune drive.`;
  }

  triggerBrowserFilePicker() {
    this.el.musicFileInput.click();
  }

  showToast(message) {
    this.el.toast.textContent = message;
    this.el.toast.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.el.toast.classList.add('hidden');
    }, 2600);
  }

  playLiftCutscene(label, onBlackout, onDone) {
    const el = this.el.liftCutscene;
    if (!el) {
      onBlackout?.();
      onDone?.();
      return;
    }
    if (this.el.liftCutsceneLabel) this.el.liftCutsceneLabel.textContent = label;
    el.classList.remove('hidden');
    void el.offsetWidth;
    el.classList.add('active');

    setTimeout(() => {
      onBlackout?.();
      setTimeout(() => {
        el.classList.remove('active');
        setTimeout(() => {
          el.classList.add('hidden');
          onDone?.();
        }, 300);
      }, 240);
    }, 320);
  }
}
