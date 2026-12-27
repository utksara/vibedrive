// Minimalist glassmorphic UI controller for VibeDrive: Pune

import {
  CAR_PAINTS,
  DESTINATIONS,
  DESTINATION_ORDER,
  TIMINGS,
  TIMING_ORDER,
  computeTrafficProfile
} from './config.js';

export class VibeUI {
  constructor(callbacks) {
    this.cb = callbacks;
    this.selectedTiming = 'dusk';
    this.selectedDestination = 'hilltop_restaurant';
    this.selectedPaint = 'ivory';
    this.hudHidden = false;
    this.toastTimer = null;

    this.el = {
      menuOverlay: document.getElementById('menu-overlay'),
      menuAstroText: document.getElementById('menu-astro-text'),
      timingGrid: document.getElementById('timing-grid'),
      destinationGrid: document.getElementById('destination-grid'),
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
      hudProgressFill: document.getElementById('hud-progress-fill'),
      hudAstro: document.getElementById('hud-astro'),
      hudTraffic: document.getElementById('hud-traffic'),
      hudSpeed: document.getElementById('hud-speed'),
      hudCompass: document.getElementById('hud-compass'),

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
      btnDriveHome: document.getElementById('btn-drive-home'),
      btnArrivalMenu: document.getElementById('btn-arrival-menu'),

      homeOverlay: document.getElementById('home-overlay'),
      homeSummary: document.getElementById('home-summary'),
      btnNewDrive: document.getElementById('btn-new-drive'),
      btnDriveAgain: document.getElementById('btn-drive-again'),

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

    // 2. 5 Destination Cards
    this.el.destinationGrid.innerHTML = '';
    for (const id of DESTINATION_ORDER) {
      const d = DESTINATIONS[id];
      const btn = document.createElement('button');
      btn.className = `dest-card${id === this.selectedDestination ? ' selected' : ''}`;
      btn.dataset.id = id;
      btn.innerHTML = `
        <div class="dest-zone">${d.zone}</div>
        <div class="dest-name">${d.name}</div>
        <div class="dest-sub">${d.subtitle}</div>
        <div class="dest-meta">
          <span>${d.distanceKm.toFixed(1)} km</span>
          <span class="dest-traffic-tag"></span>
        </div>
      `;
      btn.addEventListener('click', () => this.selectDestination(id));
      this.el.destinationGrid.appendChild(btn);
    }

    // 3. Car Paint Swatches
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

    this.el.btnDriveHome.addEventListener('click', () => this.cb.onStartDriveHome());
    this.el.btnArrivalMenu.addEventListener('click', () => this.cb.onOpenMenu());
    this.el.btnNewDrive.addEventListener('click', () => this.cb.onOpenMenu());
    this.el.btnDriveAgain.addEventListener('click', () => this.cb.onStartDrive());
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

  selectDestination(id) {
    this.selectedDestination = id;
    this.el.destinationGrid.querySelectorAll('.dest-card').forEach((c) => {
      c.classList.toggle('selected', c.dataset.id === id);
    });
    this._refreshSummaries();
    this.cb.onSelectDestination(id);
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
    const profile = computeTrafficProfile(this.selectedTiming, this.selectedDestination);

    this.el.menuTrafficSummary.textContent = `Traffic: ${profile.summary} (${t.name})`;
    const trackList = t.tracks.map((tr) => `${tr.title} — ${tr.artist}`).join('  ·  ');
    this.el.menuMusicSummary.textContent = `Radio: ${trackList}`;

    // Update dynamic combined traffic tags on every destination card
    this.el.destinationGrid.querySelectorAll('.dest-card').forEach((card) => {
      const p = computeTrafficProfile(this.selectedTiming, card.dataset.id);
      const tag = card.querySelector('.dest-traffic-tag');
      if (tag) tag.textContent = p.summary.split(' · ')[0];
    });
  }

  updateAstronomyReadout(astro) {
    const text = `Pune · ${astro.dateLabel} · ${astro.timeLabel} · ${astro.moon.summary}`;
    this.el.menuAstroText.textContent = text;
    this.el.hudAstro.textContent = `${astro.dateLabel} · ${astro.timeLabel} · ${astro.moon.phaseName} ${Math.round(astro.moon.illumination * 100)}%`;
  }

  showScreen(mode) {
    this.el.menuOverlay.classList.toggle('hidden', mode !== 'menu');
    this.el.arrivalOverlay.classList.toggle('hidden', mode !== 'arrived_destination');
    this.el.homeOverlay.classList.toggle('hidden', mode !== 'arrived_home');

    const showHud = mode === 'driving';
    this.el.hud.classList.toggle('hidden', !showHud || this.hudHidden);
    this.el.hudHiddenHint.classList.toggle('hidden', !showHud || !this.hudHidden);
    // Keep the static Pune minimap visible in bottom-left corner at ALL times during gameplay!
    this.el.minimapDock.classList.toggle('hidden', mode === 'menu');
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

  updateDrivingHud({ task, destinationName, progress, remainingKm, speedKmh, compass, trafficSummary }) {
    const isOutbound = task === 'to_destination';
    this.el.hudTaskBadge.textContent = isOutbound ? 'TASK 1 / 2' : 'TASK 2 / 2';
    this.el.hudRouteTitle.textContent = isOutbound
      ? `Navigate → ${destinationName}`
      : `${destinationName} → Home`;
    this.el.hudDistance.textContent = `${remainingKm.toFixed(2)} km via GPS`;
    this.el.hudProgressFill.style.width = `${Math.max(0, Math.min(100, progress * 100)).toFixed(1)}%`;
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

  setArrivalInfo(destId) {
    const d = DESTINATIONS[destId];
    this.el.arrivalTitle.textContent = `Arrived · ${d.name}`;
    this.el.arrivalDesc.textContent = `${d.subtitle}. Soak in the view — when ready, drive back home to complete Task 2.`;
  }

  setHomeCompleteInfo(destId, timingId) {
    const d = DESTINATIONS[destId];
    const t = TIMINGS[timingId];
    const roundKm = (d.distanceKm * 2).toFixed(1);
    this.el.homeSummary.textContent = `Completed the ${roundKm} km scenic Pune round trip to ${d.name} (${t.name}).`;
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
}
