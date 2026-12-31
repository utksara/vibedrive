// Dual-Mode VibeDrive Chillsynth Radio & Ambient Audio Engine:
// 1. Automatically plays user's local .mp3/.wav/.ogg/.flac files from `music/` (or dropped/picked files)
//    whenever present for the requested playlist tracks.
// 2. Otherwise synthesizes lush, warm, polyphonic analog chillsynth / synthwave compositions
//    in real time via Web Audio API tailored to each timing's curated tracks!
// 3. Subtle speed-responsive road/engine hum & waterfall ambience near the Sahyadri Waterfall.

import { TIMINGS } from './config.js';

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// 12 bespoke chillsynth / ambient synthwave presets inspired by each timing's tracks
const SYNTH_PRESETS = {
  // Early Morning — misty, hushed pre-dawn ambient arps & warm Juno pads
  nine: {
    bpm: 78,
    filterBase: 920,
    drums: 0.18,
    arpStyle: 'dreamy',
    chords: [
      [50, 57, 60, 64], // Dm9
      [48, 55, 59, 64], // Cmaj7
      [45, 52, 55, 60], // Am7
      [46, 53, 57, 60]  // Bbmaj7
    ],
    arpPattern: [0, 2, 3, 1, 2, 3, 2, 0]
  },
  early_dawn: {
    bpm: 74,
    filterBase: 860,
    drums: 0.0,
    arpStyle: 'sparse',
    chords: [
      [48, 55, 60, 62], // Cadd9
      [45, 52, 57, 60], // Am7
      [41, 48, 53, 57], // Fmaj7
      [43, 50, 55, 59]  // G6
    ],
    arpPattern: [0, 3, 2, 1, 0, 2, 3, 2]
  },

  // Mid Morning — bright nostalgic sunlit analog synth (HOME - Visibility / Resting State vibe)
  visibility: {
    bpm: 98,
    filterBase: 1750,
    drums: 0.72,
    arpStyle: 'bouncy',
    chords: [
      [53, 60, 64, 67], // Fmaj9
      [52, 59, 62, 67], // Em7
      [50, 57, 60, 64], // Dm9
      [48, 55, 59, 64]  // Cmaj7
    ],
    arpPattern: [0, 1, 2, 3, 2, 1, 3, 2]
  },
  resting_state: {
    bpm: 90,
    filterBase: 1480,
    drums: 0.42,
    arpStyle: 'dreamy',
    chords: [
      [49, 56, 61, 63], // Dbadd9
      [46, 53, 58, 61], // Bbm7
      [42, 49, 53, 58], // Gbmaj7
      [44, 51, 56, 60]  // Ab6
    ],
    arpPattern: [0, 2, 1, 3, 2, 3, 1, 0]
  },

  // Afternoon — breezy sun-drenched retro wave (Emil Rottmayer / Hotel Pool vibe)
  wave: {
    bpm: 102,
    filterBase: 1950,
    drums: 0.8,
    arpStyle: 'rolling',
    chords: [
      [55, 62, 66, 69], // Gmaj9
      [52, 59, 62, 66], // Em9
      [48, 55, 59, 64], // Cmaj7
      [50, 57, 62, 66]  // Dadd9
    ],
    arpPattern: [0, 2, 3, 2, 1, 3, 2, 0]
  },
  hideaway: {
    bpm: 95,
    filterBase: 1620,
    drums: 0.65,
    arpStyle: 'bouncy',
    chords: [
      [51, 58, 62, 65], // Ebmaj9
      [48, 55, 58, 62], // Cm9
      [44, 51, 55, 58], // Abmaj9
      [46, 53, 58, 62]  // Bb6
    ],
    arpPattern: [0, 1, 3, 2, 0, 2, 3, 1]
  },

  // Pre-Evening — iconic golden-hour chillsynth pulse (Resonance / Midnight Sail / Azur vibe)
  resonance: {
    bpm: 100,
    filterBase: 1850,
    drums: 0.85,
    arpStyle: 'rolling',
    chords: [
      [44, 51, 55, 60], // Abmaj7
      [46, 53, 58, 62], // Bb6
      [48, 55, 58, 62], // Cm9
      [43, 50, 55, 58]  // Gm7
    ],
    arpPattern: [0, 1, 2, 3, 1, 2, 3, 2]
  },
  midnight_sail: {
    bpm: 104,
    filterBase: 1700,
    drums: 0.78,
    arpStyle: 'rolling',
    chords: [
      [45, 52, 55, 59], // Am9
      [41, 48, 52, 57], // Fmaj7
      [48, 55, 59, 62], // Cmaj9
      [43, 50, 55, 59]  // G6
    ],
    arpPattern: [0, 2, 3, 1, 0, 3, 2, 1]
  },
  azur: {
    bpm: 96,
    filterBase: 1580,
    drums: 0.7,
    arpStyle: 'bouncy',
    chords: [
      [52, 59, 63, 66], // Emaj9
      [49, 56, 59, 63], // C#m9
      [45, 52, 56, 61], // Amaj7
      [47, 54, 59, 63]  // B6
    ],
    arpPattern: [0, 1, 2, 3, 2, 0, 3, 1]
  },

  // Dusk — wistful violet-coral twilight synth (ALISON - Night Ride / Slowly in My Dreams vibe)
  night_ride: {
    bpm: 94,
    filterBase: 1380,
    drums: 0.68,
    arpStyle: 'rolling',
    chords: [
      [46, 53, 56, 60], // Bbm9
      [42, 49, 53, 56], // Gbmaj7
      [49, 56, 60, 63], // Dbmaj9
      [44, 51, 56, 60]  // Ab6
    ],
    arpPattern: [0, 2, 3, 2, 1, 2, 3, 1]
  },
  slowly_in_my_dreams: {
    bpm: 84,
    filterBase: 1180,
    drums: 0.44,
    arpStyle: 'dreamy',
    chords: [
      [47, 54, 57, 61], // Bm9
      [43, 50, 54, 59], // Gmaj7
      [50, 57, 61, 64], // Dmaj9
      [45, 52, 57, 61]  // A6
    ],
    arpPattern: [0, 1, 3, 2, 3, 2, 1, 0]
  },

  // Late Night — deep cosmic midnight cruise (Oddling - Voyage / Supernal vibe)
  voyage: {
    bpm: 82,
    filterBase: 1050,
    drums: 0.36,
    arpStyle: 'dreamy',
    chords: [
      [40, 47, 50, 54], // Em9
      [48, 55, 59, 62], // Cmaj9
      [45, 52, 55, 59], // Am9
      [47, 54, 57, 62]  // Bm7
    ],
    arpPattern: [0, 2, 3, 1, 2, 3, 0, 2]
  },
  supernal: {
    bpm: 86,
    filterBase: 1120,
    drums: 0.48,
    arpStyle: 'sparse',
    chords: [
      [42, 49, 52, 56], // F#m9
      [38, 45, 49, 54], // Dmaj7
      [45, 52, 56, 59], // Amaj9
      [40, 47, 52, 56]  // E6
    ],
    arpPattern: [0, 3, 2, 1, 3, 2, 0, 1]
  }
};

export class VibeRadio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicBus = null;
    this.analyser = null;
    this.analyserData = null;

    this.volume = 0.65;
    this.muted = false;
    this.started = false;
    this.currentTimingId = 'dusk';
    this.trackIndex = 0;

    // Music modes: 'chrome' (signed-in system Google Chrome, no ads!), 'inapp' (persistent Electron YT), 'offline' (Synth/Local)
    const isDesktop = Boolean(window.vibeDriveDesktop?.isDesktop);
    const savedMode = localStorage.getItem('vibedrive_music_mode');
    const validModes = ['chrome', 'inapp', 'offline'];
    this.musicMode = validModes.includes(savedMode)
      ? savedMode
      : isDesktop
        ? 'chrome'
        : 'offline';
    this.ytService = localStorage.getItem('vibedrive_yt_service') || 'youtube';
    this.ytPlaying = false;
    this.ytStatusText = 'YouTube';
    this.ytFallbackActive = false;

    // Local audio files discovered in `music/` or user-picked
    this.localMusicIndex = {}; // slug -> path (Electron)
    this.customAudioBuffers = new Map(); // slug -> AudioBuffer
    this.activeBufferSource = null;
    this.activeSourceLabel =
      this.musicMode === 'chrome' ? 'Chrome YT' : this.musicMode === 'inapp' ? 'In-App YT' : 'Chillsynth';

    // Procedural synth sequencer state
    this.synthTimer = null;
    this.stepIndex = 0;
    this.nextNoteTime = 0;
    this.currentPreset = SYNTH_PRESETS.night_ride;

    // Ambient sound nodes
    this.engineOsc = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.waterfallGain = null;

    this.onTrackChange = null;
    this.onStatusNotice = null;
    this._bindDesktopYouTubeEvents();
  }

  _bindDesktopYouTubeEvents() {
    if (!window.vibeDriveDesktop?.onYouTubeStatus) return;
    window.vibeDriveDesktop.onYouTubeStatus((payload) => {
      if (!payload) return;
      if (payload.status === 'loading') {
        this.ytPlaying = false;
        this.ytStatusText = 'Loading YT…';
        if (this.musicMode === 'inapp') {
          this.activeSourceLabel = 'Loading YT…';
          this._notifyTrackChange();
        }
      } else if (payload.status === 'playing') {
        this.ytPlaying = true;
        this.ytFallbackActive = false;
        this.ytStatusText = 'In-App YT';
        if (this.musicMode === 'inapp' && this.activeSourceLabel !== this.ytStatusText) {
          this.activeSourceLabel = this.ytStatusText;
          this._notifyTrackChange();
        }
      } else if (payload.status === 'ended') {
        this.ytPlaying = false;
        if (this.musicMode === 'inapp' && this.started) {
          this.nextTrack();
        }
      } else if (payload.status === 'error') {
        this.ytPlaying = false;
        if (this.musicMode === 'inapp' && this.started && !this.ytFallbackActive) {
          this.ytFallbackActive = true;
          if (this.onStatusNotice) {
            this.onStatusNotice('YouTube unreachable — playing offline Chillsynth');
          }
          this._playOfflineCurrentTrack();
        }
      }
    });
  }

  getMusicMode() {
    return this.musicMode;
  }

  async setMusicMode(mode) {
    const next = ['chrome', 'inapp', 'offline'].includes(mode) ? mode : 'chrome';
    this.musicMode = next;
    this.ytFallbackActive = false;
    localStorage.setItem('vibedrive_music_mode', next);

    if (next === 'offline') {
      this._stopYouTube();
      this.activeSourceLabel = 'Chillsynth';
    } else if (next === 'chrome') {
      this._stopYouTube();
      this.stopOfflinePlayback();
      this.activeSourceLabel = 'Chrome YT';
    } else {
      this.stopOfflinePlayback();
      this.activeSourceLabel = 'In-App YT';
    }

    if (this.started) {
      await this.playCurrentTrack(next === 'chrome');
    } else {
      this._notifyTrackChange();
    }
    return this.musicMode;
  }

  cycleMusicMode() {
    const order = ['chrome', 'inapp', 'offline'];
    const next = order[(order.indexOf(this.musicMode) + 1) % order.length];
    return this.setMusicMode(next);
  }

  toggleYouTubeWindow() {
    const track = this.getCurrentTrack();
    if (this.musicMode === 'chrome') {
      if (track?.youtubeId && window.vibeDriveDesktop?.openInChrome) {
        return window.vibeDriveDesktop.openInChrome({ videoId: track.youtubeId, forceReopen: true });
      }
      if (track?.youtubeId) {
        window.open(`https://www.youtube.com/watch?v=${track.youtubeId}`, '_blank', 'noopener');
      }
      return Promise.resolve({ visible: false });
    }
    if (window.vibeDriveDesktop?.toggleYouTubeWindow) {
      return window.vibeDriveDesktop.toggleYouTubeWindow();
    }
    if (track?.youtubeId) {
      window.open(`https://www.youtube.com/watch?v=${track.youtubeId}`, '_blank', 'noopener');
    }
    return Promise.resolve({ visible: false });
  }

  async initLocalDiscovery() {
    if (window.vibeDriveDesktop?.listLocalMusic) {
      try {
        this.localMusicIndex = (await window.vibeDriveDesktop.listLocalMusic()) || {};
      } catch {
        this.localMusicIndex = {};
      }
    }
  }

  ensureContext() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volume;

    // Warm master tilt lowpass to keep analog tone silky
    const masterFilter = this.ctx.createBiquadFilter();
    masterFilter.type = 'lowpass';
    masterFilter.frequency.value = 10500;
    masterFilter.Q.value = 0.5;

    const compressor = this.ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.ratio.value = 3.5;

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 64;
    this.analyserData = new Uint8Array(this.analyser.frequencyBinCount);

    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = 0.88;

    // Algorithmic lush stereo reverb send
    this.reverbSend = this.ctx.createGain();
    this.reverbSend.gain.value = 0.36;
    const convolver = this.ctx.createConvolver();
    convolver.buffer = this._createReverbImpulse(2.6, 2.4);

    // Stereo tape echo delay send
    this.delaySend = this.ctx.createGain();
    this.delaySend.gain.value = 0.22;
    const delayNode = this.ctx.createDelay(1.0);
    delayNode.delayTime.value = 0.375;
    const delayFeedback = this.ctx.createGain();
    delayFeedback.gain.value = 0.34;
    const delayFilter = this.ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 2600;

    delayNode.connect(delayFilter);
    delayFilter.connect(delayFeedback);
    delayFeedback.connect(delayNode);
    delayFilter.connect(masterFilter);

    this.musicBus.connect(masterFilter);
    this.musicBus.connect(this.reverbSend);
    this.reverbSend.connect(convolver);
    convolver.connect(masterFilter);
    this.musicBus.connect(this.delaySend);
    this.delaySend.connect(delayNode);

    masterFilter.connect(compressor);
    compressor.connect(this.analyser);
    this.analyser.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this._initAmbientNodes();
    this.started = true;
  }

  _createReverbImpulse(duration, decay) {
    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = this.ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.5;
      }
    }
    return impulse;
  }

  _initAmbientNodes() {
    // Subtle warm engine purr (low filtered triangle/saw hum)
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'triangle';
    this.engineOsc.frequency.value = 54;
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 140;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.engineOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    this.engineOsc.start();

    // Subtle waterfall rushing noise (fades in smoothly when near the Waterfall!)
    const noiseLen = this.ctx.sampleRate * 2;
    const noiseBuf = this.ctx.createBuffer(1, noiseLen, this.ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) d[i] = Math.random() * 2 - 1;
    const wfSource = this.ctx.createBufferSource();
    wfSource.buffer = noiseBuf;
    wfSource.loop = true;
    const wfFilter = this.ctx.createBiquadFilter();
    wfFilter.type = 'bandpass';
    wfFilter.frequency.value = 820;
    wfFilter.Q.value = 0.6;
    this.waterfallGain = this.ctx.createGain();
    this.waterfallGain.gain.value = 0;
    wfSource.connect(wfFilter);
    wfFilter.connect(this.waterfallGain);
    this.waterfallGain.connect(this.masterGain);
    wfSource.start();
  }

  getPlaylist() {
    return TIMINGS[this.currentTimingId]?.tracks || [];
  }

  getCurrentTrack() {
    const list = this.getPlaylist();
    return list[this.trackIndex % Math.max(1, list.length)] || null;
  }

  async setTiming(timingId, autoPlay = false) {
    this.currentTimingId = timingId;
    this.trackIndex = 0;
    if (autoPlay && this.started) {
      await this.playCurrentTrack();
    } else {
      this._notifyTrackChange();
    }
  }

  async start() {
    this.ensureContext();
    await this.playCurrentTrack();
  }

  async nextTrack() {
    const list = this.getPlaylist();
    if (!list.length) return;
    this.trackIndex = (this.trackIndex + 1) % list.length;
    if (this.started) await this.playCurrentTrack();
    else this._notifyTrackChange();
  }

  async prevTrack() {
    const list = this.getPlaylist();
    if (!list.length) return;
    this.trackIndex = (this.trackIndex - 1 + list.length) % list.length;
    if (this.started) await this.playCurrentTrack();
    else this._notifyTrackChange();
  }

  async loadCustomAudioFile(name, arrayBuffer) {
    this.ensureContext();
    try {
      const decoded = await this.ctx.decodeAudioData(arrayBuffer.slice(0));
      const track = this.getCurrentTrack();
      const key = track ? track.slug : 'custom';
      this.customAudioBuffers.set(key, { buffer: decoded, fileName: name, explicitUserFile: true });
      await this.playCurrentTrack();
      return true;
    } catch {
      return false;
    }
  }

  stopOfflinePlayback() {
    if (this.synthTimer) {
      clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
    if (this.activeBufferSource) {
      try {
        this.activeBufferSource.stop();
      } catch {
        // already stopped
      }
      this.activeBufferSource.disconnect();
      this.activeBufferSource = null;
    }
  }

  _stopYouTube() {
    this.ytPlaying = false;
    if (window.vibeDriveDesktop?.stopYouTube) {
      window.vibeDriveDesktop.stopYouTube();
    }
  }

  stopPlayback() {
    this.stopOfflinePlayback();
    this._stopYouTube();
  }

  async playCurrentTrack(forceChromeOpen = false) {
    this.ensureContext();
    this.stopOfflinePlayback();

    const track = this.getCurrentTrack();
    if (!track) return;

    // User explicitly dropped/picked a custom audio file for this slot -> always honor it
    const customEntry = this.customAudioBuffers.get(track.slug);
    if (customEntry?.explicitUserFile) {
      this._stopYouTube();
      this._playAudioBuffer(customEntry.buffer, 'Local Track');
      this._notifyTrackChange(customEntry.fileName);
      return;
    }

    // Mode 1: Signed-in System Chrome (uses user's real Chrome profile & YouTube login — zero ads!)
    if (this.musicMode === 'chrome' && track.youtubeId) {
      this._stopYouTube();
      if (!navigator.onLine) {
        if (this.onStatusNotice) {
          this.onStatusNotice('Offline detected — playing built-in Chillsynth');
        }
        await this._playOfflineCurrentTrack();
        return;
      }
      if (window.vibeDriveDesktop?.openInChrome) {
        this.ytFallbackActive = false;
        this.ytPlaying = true;
        this.activeSourceLabel = 'Chrome YT';
        this._notifyTrackChange();
        const res = await window.vibeDriveDesktop.openInChrome({
          videoId: track.youtubeId,
          forceReopen: forceChromeOpen
        });
        if (res?.ok && !res.reused && this.onStatusNotice) {
          this.onStatusNotice(`Opened "${track.title}" in signed-in ${res.browser || 'Chrome'}`);
        }
        return;
      }
    }

    // Mode 2: Persistent In-App Electron YouTube player (click YT button to sign in once, saved!)
    if (this.musicMode === 'inapp' && track.youtubeId) {
      if (window.vibeDriveDesktop?.playYouTube) {
        if (!navigator.onLine) {
          if (this.onStatusNotice) {
            this.onStatusNotice('Offline detected — playing built-in Chillsynth');
          }
          await this._playOfflineCurrentTrack();
          return;
        }
        this.ytFallbackActive = false;
        this.activeSourceLabel = 'Loading YT…';
        this._notifyTrackChange();
        const res = await window.vibeDriveDesktop.playYouTube({
          videoId: track.youtubeId,
          volume: this.volume,
          muted: this.muted,
          service: this.ytService
        });
        if (!res?.ok) {
          if (this.onStatusNotice) {
            this.onStatusNotice('Could not load YouTube — playing offline Chillsynth');
          }
          await this._playOfflineCurrentTrack();
        }
        return;
      }
    }

    this._stopYouTube();
    await this._playOfflineCurrentTrack();
  }

  async _playOfflineCurrentTrack() {
    this.stopOfflinePlayback();
    const track = this.getCurrentTrack();
    if (!track) return;

    // 1. Check already-decoded local buffer
    const customEntry = this.customAudioBuffers.get(track.slug);
    if (customEntry) {
      this._playAudioBuffer(customEntry.buffer, 'Local Track');
      this._notifyTrackChange(customEntry.fileName);
      return;
    }

    // 2. Check Electron `music/` directory for matching filename (e.g., nine.mp3, resonance.mp3)
    const localPath = this.localMusicIndex[track.slug];
    if (localPath && window.vibeDriveDesktop?.readLocalMusicFile) {
      const rawBuf = await window.vibeDriveDesktop.readLocalMusicFile(localPath);
      if (rawBuf) {
        try {
          const decoded = await this.ctx.decodeAudioData(rawBuf);
          this.customAudioBuffers.set(track.slug, { buffer: decoded, fileName: null, explicitUserFile: false });
          this._playAudioBuffer(decoded, 'Local Track');
          this._notifyTrackChange();
          return;
        } catch {
          // Fall back to bespoke chillsynth
        }
      }
    }

    // 3. Built-in bespoke chillsynth composition for this track
    this.currentPreset = SYNTH_PRESETS[track.synthPreset] || SYNTH_PRESETS.resonance;
    this.activeSourceLabel = 'Chillsynth';
    this.stepIndex = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.08;
    this.synthTimer = setInterval(() => this._scheduleSynthSteps(), 45);
    this._notifyTrackChange();
  }

  _playAudioBuffer(audioBuffer, sourceLabel) {
    const src = this.ctx.createBufferSource();
    src.buffer = audioBuffer;
    src.loop = false;
    src.connect(this.musicBus);
    src.onended = () => {
      if (this.activeBufferSource === src) {
        this.nextTrack();
      }
    };
    src.start();
    this.activeBufferSource = src;
    this.activeSourceLabel = sourceLabel;
  }

  _scheduleSynthSteps() {
    if (!this.ctx || !this.currentPreset) return;
    const lookahead = 0.18;
    const eighthDur = 60 / this.currentPreset.bpm / 2;

    while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
      this._triggerStep(this.stepIndex, this.nextNoteTime, eighthDur);
      this.nextNoteTime += eighthDur;
      this.stepIndex = (this.stepIndex + 1) % 32; // 4 bars of 8 eighth-notes
    }
  }

  _triggerStep(step, time, eighthDur) {
    const p = this.currentPreset;
    const bar = Math.floor(step / 8);
    const beatInBar = step % 8;
    const chord = p.chords[bar % p.chords.length];
    const barDur = eighthDur * 8;

    // 1. Lush Juno-style detuned analog pad on start of every bar
    if (beatInBar === 0) {
      this._playAnalogPad(chord, time, barDur * 1.04, p.filterBase);
    }

    // 2. Deep warm sub-analog bass pulsing softly on steps 0, 3, 4, 6
    if (beatInBar === 0 || beatInBar === 3 || beatInBar === 4 || (beatInBar === 6 && p.drums > 0.35)) {
      const bassNote = chord[0] - 12;
      this._playWarmBass(midiToFreq(bassNote), time, eighthDur * 1.45, p.filterBase * 0.45);
    }

    // 3. Signature chillsynth warm arpeggio pluck
    const playArp =
      p.arpStyle === 'sparse' ? beatInBar % 2 === 0 : p.arpStyle === 'dreamy' ? beatInBar !== 5 : true;
    if (playArp) {
      const noteIdx = p.arpPattern[beatInBar % p.arpPattern.length];
      const octaveShift = beatInBar === 6 ? 12 : 0;
      const arpFreq = midiToFreq(chord[noteIdx % chord.length] + 12 + octaveShift);
      const vel = beatInBar % 2 === 0 ? 0.13 : 0.085;
      this._playSynthPluck(arpFreq, time, eighthDur * 1.35, p.filterBase * 1.35, vel);
    }

    // 4. Soft velvety 80s analog drum groove
    if (p.drums > 0.05) {
      if (beatInBar === 0 || (beatInBar === 5 && p.drums > 0.5)) {
        this._playSoftKick(time, p.drums * 0.42);
      }
      if (beatInBar === 4) {
        this._playGatedSnare(time, p.drums * 0.2);
      }
      if (beatInBar % 2 === 1 && p.drums > 0.25) {
        this._playHiHat(time, p.drums * 0.065);
      }
    }
  }

  _playAnalogPad(midiNotes, time, dur, cutoff) {
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(cutoff * 0.45, time);
    filter.frequency.linearRampToValueAtTime(cutoff * 1.15, time + dur * 0.55);
    filter.frequency.linearRampToValueAtTime(cutoff * 0.55, time + dur);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.075, time + Math.min(0.65, dur * 0.25));
    env.gain.setValueAtTime(0.068, time + dur * 0.72);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    filter.connect(env);
    env.connect(this.musicBus);

    for (const note of midiNotes) {
      const freq = midiToFreq(note);
      for (const detune of [-7, 7]) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, time);
        osc.detune.setValueAtTime(detune, time);
        osc.connect(filter);
        osc.start(time);
        osc.stop(time + dur + 0.05);
      }
    }
  }

  _playSynthPluck(freq, time, dur, cutoff, gainVal) {
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq, time);
    osc2.detune.setValueAtTime(5, time);

    const mix2 = this.ctx.createGain();
    mix2.gain.value = 0.42;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 2.0;
    filter.frequency.setValueAtTime(cutoff * 1.45, time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(260, cutoff * 0.35), time + dur);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainVal, time + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc1.connect(filter);
    osc2.connect(mix2);
    mix2.connect(filter);
    filter.connect(env);
    env.connect(this.musicBus);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.04);
    osc2.stop(time + dur + 0.04);
  }

  _playWarmBass(freq, time, dur, cutoff) {
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.max(180, cutoff), time);
    filter.frequency.exponentialRampToValueAtTime(140, time + dur);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.22, time + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(env);
    env.connect(this.musicBus);

    osc.start(time);
    sub.start(time);
    osc.stop(time + dur + 0.04);
    sub.stop(time + dur + 0.04);
  }

  _playSoftKick(time, gainVal) {
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gainVal, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);

    osc.connect(env);
    env.connect(this.musicBus);
    osc.start(time);
    osc.stop(time + 0.26);
  }

  _playGatedSnare(time, gainVal) {
    const len = Math.floor(this.ctx.sampleRate * 0.18);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1400;
    filter.Q.value = 0.85;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gainVal, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.18);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.musicBus);
    src.start(time);
  }

  _playHiHat(time, gainVal) {
    const len = Math.floor(this.ctx.sampleRate * 0.05);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 6500;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gainVal, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.musicBus);
    src.start(time);
  }

  updateAmbient(speedMps, waterfallProximity = 0, isDriving = false) {
    if (!this.ctx || !this.engineGain) return;
    const now = this.ctx.currentTime;
    const normSpeed = Math.min(1, Math.abs(speedMps) / 26);

    const targetEngineVol = isDriving ? 0.025 + normSpeed * 0.045 : 0.0;
    this.engineGain.gain.setTargetAtTime(targetEngineVol, now, 0.12);
    this.engineOsc.frequency.setTargetAtTime(48 + normSpeed * 74, now, 0.1);
    this.engineFilter.frequency.setTargetAtTime(110 + normSpeed * 210, now, 0.1);

    if (this.waterfallGain) {
      this.waterfallGain.gain.setTargetAtTime(waterfallProximity * 0.09, now, 0.25);
    }
  }

  // Synthesize an authentic resonant Indian brass temple bell (Ghanta) + soft warm drone when praying at Parvati Temple!
  playTemplePrayerBell() {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();

      const now = this.ctx.currentTime;
      const out = this.ctx.createGain();
      out.gain.setValueAtTime(this.muted ? 0.08 : 0.24, now);
      out.connect(this.ctx.destination);

      const strikeBell = (t0, ampScale = 1.0) => {
        // Classic bronze temple bell overtone partials
        const partials = [
          [528, 0.42, 3.1],
          [1058, 0.24, 2.2],
          [1414, 0.16, 1.6],
          [2118, 0.09, 1.05],
          [264, 0.28, 3.5]
        ];
        for (const [freq, gainVal, decaySec] of partials) {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t0);
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(gainVal * ampScale, t0 + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + decaySec);
          osc.connect(g);
          g.connect(out);
          osc.start(t0);
          osc.stop(t0 + decaySec + 0.05);
        }
      };

      // Two serene resonant bell chimes
      strikeBell(now + 0.02, 1.0);
      strikeBell(now + 1.35, 0.72);

      // Gentle meditative Sa-Pa Tanpura hum underneath
      for (const [freq, lv] of [[132, 0.09], [198, 0.06], [264, 0.05]]) {
        const drone = this.ctx.createOscillator();
        const dg = this.ctx.createGain();
        drone.type = 'triangle';
        drone.frequency.setValueAtTime(freq, now);
        dg.gain.setValueAtTime(0.0001, now);
        dg.gain.linearRampToValueAtTime(lv, now + 0.65);
        dg.gain.linearRampToValueAtTime(lv * 0.8, now + 2.5);
        dg.gain.exponentialRampToValueAtTime(0.0001, now + 3.8);
        drone.connect(dg);
        dg.connect(out);
        drone.start(now);
        drone.stop(now + 3.9);
      }
    } catch {
      // Ignore Web Audio errors on restricted devices
    }
  }

  // Synthesize crisp residential elevator arrival chime + gentle cabin motor hum
  playElevatorChime(goingUp = true) {
    try {
      this.ensureContext();
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime + 0.02;
      const out = this.masterGain || this.ctx.destination;

      const hum = this.ctx.createOscillator();
      const humGain = this.ctx.createGain();
      hum.type = 'sine';
      hum.frequency.setValueAtTime(goingUp ? 92 : 84, now);
      hum.frequency.linearRampToValueAtTime(goingUp ? 114 : 74, now + 1.55);
      humGain.gain.setValueAtTime(0.0001, now);
      humGain.gain.linearRampToValueAtTime(0.032, now + 0.25);
      humGain.gain.linearRampToValueAtTime(0.025, now + 1.45);
      humGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.85);
      hum.connect(humGain);
      humGain.connect(out);
      hum.start(now);
      hum.stop(now + 1.9);

      const notes = goingUp ? [[659.25, 1.52], [880.0, 1.72]] : [[783.99, 1.52], [587.33, 1.72]];
      for (const [freq, offset] of notes) {
        const t0 = now + offset;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.11, t0 + 0.014);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.9);
        osc.connect(g);
        g.connect(out);
        osc.start(t0);
        osc.stop(t0 + 0.95);
      }
    } catch {
      // Ignore Web Audio errors on restricted devices
    }
  }

  // Crisp tactile plastic switch click for Flat 601 room lights & bedroom table lamp
  playLightSwitchClick(turnedOn = true) {
    try {
      this.ensureContext();
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime + 0.005;
      const out = this.masterGain || this.ctx.destination;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(turnedOn ? 1480 : 980, now);
      osc.frequency.exponentialRampToValueAtTime(turnedOn ? 420 : 280, now + 0.035);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.05);
    } catch {
      // Ignore Web Audio errors on restricted devices
    }
  }

  // Soft wooden door latch & swing sound for Flat 601 main door
  playDoorSound(opening = true) {
    try {
      this.ensureContext();
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime + 0.01;
      const out = this.masterGain || this.ctx.destination;
      // Brass handle click
      const click = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      click.type = 'triangle';
      click.frequency.setValueAtTime(opening ? 760 : 540, now);
      click.frequency.exponentialRampToValueAtTime(220, now + 0.055);
      cg.gain.setValueAtTime(0.001, now);
      cg.gain.linearRampToValueAtTime(0.12, now + 0.006);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
      click.connect(cg);
      cg.connect(out);
      click.start(now);
      click.stop(now + 0.07);
      // Soft wood thud when closing
      if (!opening) {
        const thud = this.ctx.createOscillator();
        const tg = this.ctx.createGain();
        thud.type = 'sine';
        thud.frequency.setValueAtTime(115, now + 0.24);
        thud.frequency.exponentialRampToValueAtTime(48, now + 0.38);
        tg.gain.setValueAtTime(0.001, now + 0.24);
        tg.gain.linearRampToValueAtTime(0.16, now + 0.255);
        tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
        thud.connect(tg);
        tg.connect(out);
        thud.start(now + 0.24);
        thud.stop(now + 0.42);
      }
    } catch {
      // Ignore Web Audio errors on restricted devices
    }
  }

  // Smooth aluminum track glass window slide sound for Flat 601 bedroom window
  playWindowSlideSound(opening = true) {
    try {
      this.ensureContext();
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime + 0.01;
      const out = this.masterGain || this.ctx.destination;
      const len = Math.floor(this.ctx.sampleRate * 0.36);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(opening ? 900 : 1250, now);
      filt.frequency.linearRampToValueAtTime(opening ? 1350 : 820, now + 0.34);
      filt.Q.value = 3.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.05);
      g.gain.linearRampToValueAtTime(0.07, now + 0.26);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      src.connect(filt);
      filt.connect(g);
      g.connect(out);
      src.start(now);
      src.stop(now + 0.38);
    } catch {
      // Ignore Web Audio errors on restricted devices
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.06);
    }
    if (window.vibeDriveDesktop?.setYouTubeAudio) {
      window.vibeDriveDesktop.setYouTubeAudio({ volume: this.volume, muted: this.muted });
    }
    return this.muted;
  }

  adjustVolume(delta) {
    this.volume = Math.max(0, Math.min(1, this.volume + delta));
    if (this.muted && this.volume > 0) this.muted = false;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.06);
    }
    if (window.vibeDriveDesktop?.setYouTubeAudio) {
      window.vibeDriveDesktop.setYouTubeAudio({ volume: this.volume, muted: this.muted });
    }
    return this.volume;
  }

  getVisualizerLevels(barCount = 8) {
    if (this.muted) return new Array(barCount).fill(0.08);
    if ((this.musicMode === 'chrome' || this.musicMode === 'inapp') && this.ytPlaying && !this.ytFallbackActive) {
      // Gentle rhythmic ambient stereo meter while streaming YouTube in background
      const t = performance.now() * 0.0045;
      const out = [];
      for (let i = 0; i < barCount; i++) {
        const wave =
          0.34 +
          0.26 * Math.sin(t * (1.1 + i * 0.23) + i * 0.9) +
          0.18 * Math.sin(t * 2.1 - i * 0.65);
        out.push(Math.max(0.12, Math.min(0.92, wave * (0.45 + 0.55 * this.volume))));
      }
      return out;
    }
    if (!this.analyser || !this.analyserData) {
      return new Array(barCount).fill(0.08);
    }
    this.analyser.getByteFrequencyData(this.analyserData);
    const out = [];
    const stride = Math.max(1, Math.floor(this.analyserData.length / barCount));
    for (let i = 0; i < barCount; i++) {
      const v = this.analyserData[i * stride] / 255;
      out.push(Math.max(0.08, Math.min(1, v * 1.15)));
    }
    return out;
  }

  _notifyTrackChange(customFileName = null) {
    if (this.onTrackChange) {
      const track = this.getCurrentTrack();
      this.onTrackChange({
        title: customFileName || track?.title || 'Chillsynth',
        artist: customFileName ? 'Local Audio File' : track?.artist || 'VibeDrive',
        sourceLabel: this.activeSourceLabel
      });
    }
  }
}
