import { touchDevice } from './device.js';

const sounds = [
  ['shortwaveScan', 'shortwave_scan'],
  ['shortwaveStatic', 'shortwave_static'],
  ['fireplace', 'fireplace_loop'],
  ['winterWind', 'winter_wind'],
  ['snowSleet', 'snow_sleet'],
  ['nightOwl', 'night_owl'],
  ['tapeOpen', 'tape_open'],
  ['cassetteSwap', 'cassette_swap'],
  ['lampClick', 'lamp_click'],
  ['logThrow', 'log_throw'],
  ['humidorOpen', 'humidor_open'],
  ['humidorClose', 'humidor_close'],
  ['clockTick', 'clock_tick'],
  ['pageFlip', 'page_flip'],
  ['paperTwist', 'paper_twist'],
  ['bookShelf', 'book_shelf'],
  ['roomTransition', 'room_transition'],
  ['pinPush', 'pin_push'],
  ['pinPull', 'pin_pull'],
];

const radioSounds = new Set(['shortwaveScan', 'shortwaveStatic']);
const mobileLoops = new Set([...radioSounds, 'fireplace', 'winterWind', 'snowSleet']);

/**
 * 4-Layer Ambient Cabin Soundscape & Multi-Genre Cassette/Radio Synth Engine
 * Inspired by felixrieseberg.com's 4-layer ambient sound architecture:
 *   Layer 1: Crackling Log Fireplace (hearth rumble + flame breath + realistic timber snaps)
 *   Layer 2: Alpine Forest Wind & Blizzard (modulated stereo-feeling winter gusts — scales with Blizzard mode)
 *   Layer 3: Soft Snow Sleet on Window Glass + Occasional Distant Night Owl & Timber Creak
 *   Layer 4: Cassette/Radio Music Bus — switchable live between:
 *            - 'rhodes'  : Midnight Rhodes Lo-Fi (Fmaj7 -> Em7 -> Dm9 -> Cmaj7)
 *            - 'garage'  : Kerri Chandler Deep House / UK Garage 2-step groove (warm organ bass + Rhodes stabs + shuffled hats)
 *            - 'pluggnb' : Nocturnal Underground (1oneam / Summrs dreamy synth pads + glossy bell arps)
 */
export class CabinAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.layers = {
      fire: { gain: null, level: 0.88, on: true },
      wind: { gain: null, level: 0.16, on: true },
      snow: { gain: null, level: 0.14, on: true },
      music: { gain: null, level: 0.05, on: true },
    };
    this.windFilter = null;
    this.noiseBuffer = null;
    this.whiteBuffer = null;

    // Real CC0 Freesound.org decoded AudioBuffers
    this.buffers = {
      shortwaveScan: null,
      shortwaveStatic: null,
      fireplace: null,
      winterWind: null,
      snowSleet: null,
      nightOwl: null,
      tapeOpen: null,
      cassetteSwap: null,
      lampClick: null,
      logThrow: null,
      humidorOpen: null,
      humidorClose: null,
      clockTick: null,
      pageFlip: null,
      paperTwist: null,
      bookShelf: null,
      roomTransition: null,
      roomTransitionReverse: null,
      pinPush: null,
      pinPull: null,
    };
    this.fireSynthGain = null;
    this.windSynthGain = null;
    this.realFireGain = null;
    this.realWindGain = null;
    this.realSnowGain = null;
    this.clockTickGain = null;

    // Live interactive shortwave receiver bus (active in 4 Contact)
    this.radioFocused = false;
    this.radioSignalStrength = 1;
    this.radioMasterGain = null;
    this.radioStaticGain = null;
    this.radioScanBedGain = null;
    this.radioStaticFilter = null;
    this.radioBedStarted = false;

    this.enabled = false;
    this.recordingsRequested = false;
    this.initialized = false;
    this.blizzard = false;
    this.externalMusicActive = true; // SoundCloud streams real cassette music on Layer 4
    this.musicMode = 'rhodes'; // Fallback synth mode if external stream unavailable

    this.crackleTimer = null;
    this.owlTimer = null;
    this.sleetTimer = null;
    this.musicTimer = null;
    this.step = 0;
  }

  _init() {
    if (this.initialized) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.0001;
    this.masterGain.connect(this.ctx.destination);

    const sr = this.ctx.sampleRate;
    // Brownian warm noise buffer (3s)
    const len = sr * 3;
    this.noiseBuffer = this.ctx.createBuffer(1, len, sr);
    const bData = this.noiseBuffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.036 * w) / 1.036;
      bData[i] = last * 3.1;
    }

    // Crisp pink/white noise buffer (2s) for sleet, snow wind, and hi-hats
    const wLen = sr * 2;
    this.whiteBuffer = this.ctx.createBuffer(1, wLen, sr);
    const wData = this.whiteBuffer.getChannelData(0);
    for (let i = 0; i < wLen; i++) {
      wData[i] = Math.random() * 2 - 1;
    }

    // Create 4 independent layer gain buses
    for (const key of Object.keys(this.layers)) {
      const g = this.ctx.createGain();
      g.gain.value = this.layers[key].level;
      g.connect(this.masterGain);
      this.layers[key].gain = g;
    }

    // ---- LAYER 1: CRACKLING LOG FIREPLACE (Real Freesound CC0 + warm sub-hearth fallback) ----
    this.fireSynthGain = this.ctx.createGain();
    this.fireSynthGain.gain.value = 1.0;
    this.fireSynthGain.connect(this.layers.fire.gain);

    const fireSrc = this.ctx.createBufferSource();
    fireSrc.buffer = this.noiseBuffer;
    fireSrc.loop = true;
    const fireLP = this.ctx.createBiquadFilter();
    fireLP.type = 'lowpass';
    fireLP.frequency.value = 170;
    fireLP.Q.value = 1.15;
    const fireSubG = this.ctx.createGain();
    fireSubG.gain.value = 0.42;
    fireSrc.connect(fireLP);
    fireLP.connect(fireSubG);
    fireSubG.connect(this.fireSynthGain);
    fireSrc.start();

    const flameSrc = this.ctx.createBufferSource();
    flameSrc.buffer = this.noiseBuffer;
    flameSrc.loop = true;
    const flameBP = this.ctx.createBiquadFilter();
    flameBP.type = 'bandpass';
    flameBP.frequency.value = 540;
    flameBP.Q.value = 0.9;
    const flameSubG = this.ctx.createGain();
    flameSubG.gain.value = 0.09;
    flameSrc.connect(flameBP);
    flameBP.connect(flameSubG);
    flameSubG.connect(this.fireSynthGain);
    flameSrc.start();

    // ---- LAYER 2: WINTER FOREST WIND & BLIZZARD (Real Freesound CC0 + synth fallback) ----
    this.windSynthGain = this.ctx.createGain();
    this.windSynthGain.gain.value = 1.0;
    this.windSynthGain.connect(this.layers.wind.gain);

    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 310;
    this.windFilter.Q.value = 3.8;
    const windLfo = this.ctx.createOscillator();
    windLfo.frequency.value = 0.12;
    const windLfoG = this.ctx.createGain();
    windLfoG.gain.value = 115;
    windLfo.connect(windLfoG);
    windLfoG.connect(this.windFilter.frequency);
    windLfo.start();
    const windSubG = this.ctx.createGain();
    windSubG.gain.value = 0.16;
    windSrc.connect(this.windFilter);
    this.windFilter.connect(windSubG);
    windSubG.connect(this.windSynthGain);
    windSrc.start();

    // High airy pine-needle snow hiss
    const pineSrc = this.ctx.createBufferSource();
    pineSrc.buffer = this.whiteBuffer;
    pineSrc.loop = true;
    const pineBP = this.ctx.createBiquadFilter();
    pineBP.type = 'bandpass';
    pineBP.frequency.value = 1850;
    pineBP.Q.value = 1.4;
    const pineG = this.ctx.createGain();
    pineG.gain.value = 0.018;
    pineSrc.connect(pineBP);
    pineBP.connect(pineG);
    pineG.connect(this.windSynthGain);
    pineSrc.start();

    // ---- INTERACTIVE SHORTWAVE RECEIVER BUS (4 Contact) ----
    this.radioMasterGain = this.ctx.createGain();
    this.radioMasterGain.gain.value = 0.0001;
    this.radioMasterGain.connect(this.masterGain);

    this.radioStaticFilter = this.ctx.createBiquadFilter();
    this.radioStaticFilter.type = 'bandpass';
    this.radioStaticFilter.frequency.value = 1450;
    this.radioStaticFilter.Q.value = 1.25;
    this.radioStaticGain = this.ctx.createGain();
    this.radioStaticGain.gain.value = 0.0001;
    this.radioStaticFilter.connect(this.radioStaticGain);
    this.radioStaticGain.connect(this.radioMasterGain);

    this.radioScanBedGain = this.ctx.createGain();
    this.radioScanBedGain.gain.value = 0.0001;
    this.radioScanBedGain.connect(this.radioMasterGain);

    this.initialized = true;
    this.ctx.addEventListener('statechange', () => {
      if (this._ready()) this._loadFreesoundAssets();
    });
    document.addEventListener('visibilitychange', () => {
      if (!this.enabled) return;
      if (!document.hidden) return this.resume();
      // A quick tab switch can return before WebKit finishes suspending.
      // Recheck the current visibility and mute choice when it completes.
      this.ctx.suspend().then(() => this.resume()).catch(() => {});
    });
    this._scheduleCrackle();
    this._scheduleSnowSleet();
    this._scheduleForestOwl();
    if (!this.externalMusicActive) this._startMusicSequencer();
  }

  async _loadFreesoundAssets() {
    // Bound peak decoder memory. Re-evaluate the queue between files so a
    // mute, background tab or station change also stops unnecessary work.
    if (!this.recordingsRequested || this.loading || !this._ready()) return;
    this.loading = true;
    const failed = new Set();
    try {
      while (this._ready() && !document.hidden) {
        const next = sounds.find(([key]) => !this.buffers[key] && !failed.has(key) &&
          (!radioSounds.has(key) || this.radioFocused));
        if (!next) break;
        const [key, file] = next;
        const folder = touchDevice && mobileLoops.has(key) ? 'mobile/' : '';
        try {
          const response = await fetch('./assets/audio/' + folder + file + '.mp3', { priority: 'low' });
          if (!response.ok) throw new Error('HTTP ' + response.status);
          const decoded = await this.ctx.decodeAudioData(await response.arrayBuffer());
          if (radioSounds.has(key) && !this.radioFocused) continue;
          this.buffers[key] = decoded;
          this._attachDecodedBuffer(key, decoded);
        } catch (error) {
          failed.add(key);
          console.warn('[CabinAudio] Using fallback for ' + key, error);
        }
      }
    } finally {
      this.loading = false;
    }
  }

  _attachDecodedBuffer(key, buffer) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    if (key === 'fireplace' && !this.realFireGain) {
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.85, now + 1.1);
      src.connect(g);
      g.connect(this.layers.fire.gain);
      src.start(now);
      this.realFireGain = g;
      // Gently duck procedural noise down to subtle hearth sub-bass warmth
      if (this.fireSynthGain) {
        this.fireSynthGain.gain.setTargetAtTime(0.18, now, 0.5);
      }
    } else if (key === 'winterWind' && !this.realWindGain) {
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      // Soft window-glass low-pass so outside wind feels authentically behind closed cabin glass
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1350;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.55, now + 1.2);
      src.connect(lp);
      lp.connect(g);
      g.connect(this.layers.wind.gain);
      src.start(now);
      this.realWindGain = g;
      if (this.windSynthGain) {
        this.windSynthGain.gain.setTargetAtTime(0.04, now, 0.5);
      }
    } else if (key === 'snowSleet' && !this.realSnowGain) {
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      // Soft window-glass low-pass so sleet on glass sounds muffled & distant outside
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1650;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.5, now + 1.2);
      src.connect(lp);
      lp.connect(g);
      g.connect(this.layers.snow.gain);
      src.start(now);
      this.realSnowGain = g;
    } else if (key === 'roomTransition') {
      // Pre-compute reversed AudioBuffer for pulling back out to Cabin Overview
      const rev = this.ctx.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
      for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
        const srcData = buffer.getChannelData(ch);
        const dstData = rev.getChannelData(ch);
        const len = srcData.length;
        for (let i = 0; i < len; i++) {
          dstData[i] = srcData[len - 1 - i];
        }
      }
      this.buffers.roomTransitionReverse = rev;
    } else if (key === 'clockTick' && !this.clockTickGain) {
      // Soft, cozy audible distant mantel clock ticking continuously in the background (daveincamas #27086)
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3800;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.045, now + 1.2);
      src.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      this.clockTickGain = g;
      this.clockTickFilter = lp;
    } else if ((key === 'shortwaveStatic' || key === 'shortwaveScan') && !this.radioBedStarted) {
      if (this.buffers.shortwaveStatic && this.buffers.shortwaveScan) {
        this.radioBedStarted = true;
        // Real looping shortwave static bed
        const stSrc = this.ctx.createBufferSource();
        stSrc.buffer = this.buffers.shortwaveStatic;
        stSrc.loop = true;
        stSrc.connect(this.radioStaticFilter);
        stSrc.start(now);

        // Real looping shortwave scan texture (subtle background band activity)
        const scSrc = this.ctx.createBufferSource();
        scSrc.buffer = this.buffers.shortwaveScan;
        scSrc.loop = true;
        const scBP = this.ctx.createBiquadFilter();
        scBP.type = 'bandpass';
        scBP.frequency.value = 1550;
        scBP.Q.value = 1.1;
        scSrc.connect(scBP);
        scBP.connect(this.radioScanBedGain);
        scSrc.start(now);
        this.radioSources = [stSrc, scSrc];

        this._applyRadioBedLevels();
      }
    }
  }

  _applyRadioBedLevels() {
    if (!this.ctx || !this.radioMasterGain) return;
    const now = this.ctx.currentTime;
    const targetMaster = this.radioFocused ? 0.95 : 0.0001;
    this.radioMasterGain.gain.setTargetAtTime(targetMaster, now, 0.14);

    // Between stations: crisp real shortwave static & atmospheric scan hiss.
    // Locked onto a station: static squelches cleanly to an audible warm analog floor!
    const s = this.radioSignalStrength;
    const staticLvl = Math.max(0.14, (1 - s * 0.78) * 0.68);
    const scanLvl = Math.max(0.08, (1 - s * 0.82) * 0.42);
    if (this.radioStaticGain) {
      this.radioStaticGain.gain.setTargetAtTime(staticLvl, now, 0.09);
    }
    if (this.radioScanBedGain) {
      this.radioScanBedGain.gain.setTargetAtTime(scanLvl, now, 0.09);
    }
  }

  setClockFocus(focused) {
    if (!this.ctx || !this.clockTickGain) return;
    const now = this.ctx.currentTime;
    this.clockTickGain.gain.setTargetAtTime(focused ? 0.12 : 0.045, now, 0.25);
    if (this.clockTickFilter) {
      this.clockTickFilter.frequency.setTargetAtTime(focused ? 5400 : 3800, now, 0.25);
    }
  }

  setRadioFocus(focused, mhz = 88.5, signalStrength = 1) {
    this.radioFocused = Boolean(focused);
    clearTimeout(this.radioRelease);
    if (this.radioFocused) {
      this._loadFreesoundAssets();
    } else if (this.buffers.shortwaveScan || this.buffers.shortwaveStatic) {
      // Let the focus fade finish before freeing both radio loops.
      this.radioRelease = setTimeout(() => {
        for (const source of this.radioSources || []) {
          source.stop();
          source.disconnect();
        }
        this.radioSources = null;
        this.radioBedStarted = false;
        this.buffers.shortwaveScan = this.buffers.shortwaveStatic = null;
      }, 900);
    }
    this.radioSignalStrength = Math.max(0, Math.min(1, signalStrength));
    if (this.radioStaticFilter && this.ctx) {
      this.radioStaticFilter.frequency.setTargetAtTime(
        820 + Math.max(0, Math.min(1, (mhz - 86) / 24)) * 1650,
        this.ctx.currentTime,
        0.1
      );
    }
    this._applyRadioBedLevels();
  }

  updateRadioSignal(mhz, signalStrength) {
    this.radioSignalStrength = Math.max(0, Math.min(1, signalStrength));
    if (this.radioStaticFilter && this.ctx) {
      this.radioStaticFilter.frequency.setTargetAtTime(
        820 + Math.max(0, Math.min(1, (mhz - 86) / 24)) * 1650,
        this.ctx.currentTime,
        0.07
      );
    }
    if (this.radioFocused) this._applyRadioBedLevels();
  }

  _scheduleCrackle() {
    if (this.crackleTimer) clearTimeout(this.crackleTimer);
    const delay = 160 + Math.random() * 540;
    this.crackleTimer = setTimeout(() => {
      if (this._ready() && this.layers.fire.on && !this.realFireGain) {
        this._spawnCrackle(0.05 + Math.random() * 0.11);
      }
      this._scheduleCrackle();
    }, delay);
  }

  _spawnCrackle(volume = 0.1) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dur = 0.014 + Math.random() * 0.024;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.5);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1400 + Math.random() * 2600;
    bp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.layers.fire.gain);
    src.start(now);
  }

  // Layer 3a: Soft sleet/snow crystals fallback when real snow_sleet.mp3 hasn't decoded yet
  _scheduleSnowSleet() {
    if (this.sleetTimer) clearTimeout(this.sleetTimer);
    const baseDelay = this.blizzard ? 70 : 280;
    const delay = baseDelay + Math.random() * (this.blizzard ? 140 : 520);
    this.sleetTimer = setTimeout(() => {
      if (this._ready() && this.layers.snow.on && !this.realSnowGain) {
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(3400 + Math.random() * 2600, now);
        osc.frequency.exponentialRampToValueAtTime(1200, now + 0.018);
        g.gain.setValueAtTime((this.blizzard ? 0.025 : 0.012) * (0.6 + Math.random() * 0.6), now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);
        osc.connect(g);
        g.connect(this.layers.snow.gain);
        osc.start(now);
        osc.stop(now + 0.026);
      }
      this._scheduleSnowSleet();
    }, delay);
  }

  // Layer 3b: Real CC0 distant night owl hoot in the snowy pines (first call after ~8-13s, then every ~16-28s)
  _scheduleForestOwl(first = true) {
    if (this.owlTimer) clearTimeout(this.owlTimer);
    const delay = first ? 7500 + Math.random() * 5500 : 16000 + Math.random() * 14000;
    this.owlTimer = setTimeout(() => {
      if (this._ready() && this.layers.snow.on) {
        const now = this.ctx.currentTime;
        if (this.buffers.nightOwl) {
          const src = this.ctx.createBufferSource();
          src.buffer = this.buffers.nightOwl;
          src.playbackRate.value = 0.96 + Math.random() * 0.08;
          const lp = this.ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 2800;
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.38, now);
          src.connect(lp);
          lp.connect(g);
          g.connect(this.layers.snow.gain);
          src.start(now);
        } else {
          [0, 0.34, 0.56].forEach((offset, idx) => {
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'sine';
            const base = idx === 2 ? 330 : 392;
            osc.frequency.setValueAtTime(base, now + offset);
            osc.frequency.exponentialRampToValueAtTime(base * 0.88, now + offset + 0.22);
            g.gain.setValueAtTime(0.0001, now + offset);
            g.gain.linearRampToValueAtTime(0.04, now + offset + 0.04);
            g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.28);
            osc.connect(g);
            g.connect(this.layers.snow.gain);
            osc.start(now + offset);
            osc.stop(now + offset + 0.3);
          });
        }
      }
      this._scheduleForestOwl(false);
    }, delay);
  }

  // ---- LAYER 4: MULTI-GENRE CASSETTE & RADIO MUSIC ENGINE ----
  _startMusicSequencer() {
    if (this.musicTimer) clearInterval(this.musicTimer);
    // 16th-note grid at ~122 BPM (122.9ms per 16th) — works cleanly for Garage/House, Rhodes, & Pluggnb!
    const stepMs = 124;
    this.musicTimer = setInterval(() => {
      if (!this._ready() || !this.layers.music.on || this.externalMusicActive) return;
      const s = this.step;
      this.step = (this.step + 1) % 64;

      if (this.musicMode === 'rhodes') {
        this._tickRhodes(s);
      } else if (this.musicMode === 'garage') {
        this._tickGarageHouse(s);
      } else if (this.musicMode === 'pluggnb') {
        this._tickPluggnb(s);
      }
    }, stepMs);
  }

  _tickRhodes(s) {
    // Cozy midnight jazz-lofi Rhodes chords every 16 steps (~2 seconds)
    if (s % 16 !== 0) return;
    const chords = [
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [164.81, 196.0, 246.94, 293.66], // Em7
      [146.83, 174.61, 220.0, 261.63, 329.63], // Dm9
      [130.81, 196.0, 246.94, 329.63], // Cmaj7
    ];
    const notes = chords[(s / 16) % 4];
    const now = this.ctx.currentTime;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(860, now);
    lp.frequency.exponentialRampToValueAtTime(340, now + 2.6);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.0001, now);
    cg.gain.linearRampToValueAtTime(0.085, now + 0.18);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);
    lp.connect(cg);
    cg.connect(this.layers.music.gain);

    notes.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f * (1 + (Math.random() - 0.5) * 0.003), now + idx * 0.035);
      osc.connect(lp);
      osc.start(now + idx * 0.035);
      osc.stop(now + 2.9);
    });
  }

  _tickGarageHouse(s) {
    // Kerri Chandler deep house / UK Garage 2-step warm nocturnal groove
    const now = this.ctx.currentTime;
    const barStep = s % 16;

    // 2-step syncopated soft kick (beats 0 and 10)
    if (barStep === 0 || barStep === 10) {
      const k = this.ctx.createOscillator();
      const kg = this.ctx.createGain();
      k.type = 'sine';
      k.frequency.setValueAtTime(118, now);
      k.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      kg.gain.setValueAtTime(0.16, now);
      kg.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      k.connect(kg);
      kg.connect(this.layers.music.gain);
      k.start(now);
      k.stop(now + 0.17);
    }

    // Crisp muffled rimshot/clap on 4 and 12
    if (barStep === 4 || barStep === 12) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1450;
      bp.Q.value = 1.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.055, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.layers.music.gain);
      src.start(now);
      src.stop(now + 0.075);
    }

    // Shuffled UK Garage off-beat hi-hats
    if (barStep % 2 === 0 || barStep === 7 || barStep === 15) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 6500;
      const g = this.ctx.createGain();
      const accent = barStep % 4 === 2 ? 0.028 : 0.013;
      g.gain.setValueAtTime(accent, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
      src.connect(hp);
      hp.connect(g);
      g.connect(this.layers.music.gain);
      src.start(now);
      src.stop(now + 0.036);
    }

    // Deep warm house bassline (F1 -> G1 -> A1 -> D1)
    const bassNotes = [87.31, 98.0, 110.0, 73.42];
    if (barStep === 0 || barStep === 6 || barStep === 10 || barStep === 14) {
      const bf = bassNotes[Math.floor(s / 16) % 4] * (barStep === 14 ? 1.122 : 1.0);
      const b = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 260;
      const bg = this.ctx.createGain();
      b.type = 'triangle';
      b.frequency.setValueAtTime(bf, now);
      bg.gain.setValueAtTime(0.11, now);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      b.connect(lp);
      lp.connect(bg);
      bg.connect(this.layers.music.gain);
      b.start(now);
      b.stop(now + 0.3);
    }

    // Warm Kerri Chandler Rhodes/Organ chord stabs on syncopated 2-step hits
    if (barStep === 0 || barStep === 3 || barStep === 10) {
      const stabs = [
        [220.0, 261.63, 329.63, 392.0], // Am7
        [246.94, 293.66, 349.23, 440.0], // Bm7b5 / G9
        [261.63, 329.63, 392.0, 493.88], // Cmaj7
        [196.0, 246.94, 293.66, 349.23], // G7
      ];
      const chord = stabs[Math.floor(s / 16) % 4];
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1100, now);
      lp.frequency.exponentialRampToValueAtTime(420, now + 0.45);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.048, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
      lp.connect(g);
      g.connect(this.layers.music.gain);
      chord.forEach((f) => {
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now);
        osc.connect(lp);
        osc.start(now);
        osc.stop(now + 0.5);
      });
    }
  }

  _tickPluggnb(s) {
    // Dreamy nocturnal underground (1oneam / Summrs vibe): lush high-9th synth pad + crystal bell plucks
    const now = this.ctx.currentTime;
    const barStep = s % 16;

    if (barStep === 0) {
      const pads = [
        [261.63, 329.63, 392.0, 493.88, 587.33], // Cmaj9
        [220.0, 261.63, 329.63, 392.0, 493.88],  // Am9
        [174.61, 220.0, 261.63, 329.63, 392.0],  // Fmaj9
        [196.0, 246.94, 293.66, 392.0, 440.0],   // G6/9
      ];
      const notes = pads[Math.floor(s / 16) % 4];
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1250;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.055, now + 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.3);
      lp.connect(g);
      g.connect(this.layers.music.gain);
      notes.forEach((f) => {
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now);
        osc.connect(lp);
        osc.start(now);
        osc.stop(now + 2.4);
      });
    }

    // Sparkling crystal bell arpeggio plucks
    const bellScale = [523.25, 659.25, 783.99, 987.77, 1174.66, 783.99, 659.25, 587.33];
    if (barStep === 2 || barStep === 5 || barStep === 8 || barStep === 11 || barStep === 14) {
      const f = bellScale[(s + barStep) % bellScale.length];
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.032, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      osc.connect(g);
      g.connect(this.layers.music.gain);
      osc.start(now);
      osc.stop(now + 0.45);
    }
  }

  // ---- LAYER CONTROLS ----
  setLayerLevel(layerKey, val) {
    const layer = this.layers[layerKey];
    if (!layer) return;
    layer.level = Math.max(0, Math.min(1, val));
    layer.on = layer.level > 0.01;
    if (layer.gain && this.ctx) {
      layer.gain.gain.setTargetAtTime(layer.level, this.ctx.currentTime, 0.08);
    }
  }

  setMusicMode(mode) {
    if (!['rhodes', 'garage', 'pluggnb'].includes(mode)) return;
    this.musicMode = mode;
    this.step = 0;
  }

  setBlizzard(on) {
    this.blizzard = Boolean(on);
    if (this.windFilter && this.ctx) {
      this.windFilter.frequency.setTargetAtTime(this.blizzard ? 520 : 310, this.ctx.currentTime, 0.35);
      this.windFilter.Q.setTargetAtTime(this.blizzard ? 2.2 : 3.8, this.ctx.currentTime, 0.35);
    }
    if (this.layers.wind.gain && this.ctx && this.layers.wind.on) {
      this.layers.wind.gain.gain.setTargetAtTime(
        this.blizzard ? Math.min(1, this.layers.wind.level * 1.65) : this.layers.wind.level,
        this.ctx.currentTime,
        0.35
      );
    }
  }

  enable({ autoplay = false } = {}) {
    try {
      this._init();
    } catch (error) {
      this.ctx?.close().catch(() => {});
      this.ctx = null;
      console.warn('[CabinAudio] Audio unavailable', error);
      return false;
    }
    if (!this.ctx) return false;
    clearTimeout(this.suspendTimer);
    this.enabled = true;
    if (!autoplay) this.recordingsRequested = true;
    if (this._ready()) this._loadFreesoundAssets();
    else this.resume();
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.78, now, 0.22);
    return true;
  }

  disable() {
    this.enabled = false;
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.0001, now, 0.14);
    // Allow the fade to finish, then stop mixing muted loops.
    clearTimeout(this.suspendTimer);
    this.suspendTimer = setTimeout(() => {
      if (!this.enabled) this.ctx.suspend().catch(() => {});
    }, 1000);
  }

  resume() {
    if (this.enabled && !document.hidden && this.ctx.state !== 'running') {
      this.ctx.resume().catch(() => {});
    }
  }

  // Start with the existing synthesized cabin ambience. Blend in the recorded
  // loops and effects once the visitor interacts with the scene.
  activate() {
    this.resume();
    if (this.recordingsRequested) return;
    this.recordingsRequested = true;
    this._loadFreesoundAssets();
  }

  _ready() {
    return this.enabled && this.ctx && this.ctx.state === 'running';
  }

  // ---- FOLEY & EASTER EGG SFX ----
  playHoverTick() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(600, now);
    osc.frequency.exponentialRampToValueAtTime(360, now + 0.03);
    g.gain.setValueAtTime(0.028, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.034);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.038);
  }

  // Reversed subtle air-whoosh transition when pulling back out to Cabin Overview (Freesound #241146 reversed)
  playBackClick() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const buf = this.buffers.roomTransitionReverse || this.buffers.roomTransition;
    if (buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = 0.96 + Math.random() * 0.05;
      const g = this.ctx.createGain();
      g.gain.value = 0.16;
      src.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      return;
    }
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(125, now + 0.075);
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  // Subtle organic air-whoosh transition when gliding to a different part of the cabin (Freesound #241146)
  playFocusChime() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    if (this.buffers.roomTransition) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers.roomTransition;
      src.playbackRate.value = 0.98 + Math.random() * 0.06;
      const g = this.ctx.createGain();
      g.gain.value = 0.18;
      src.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      return;
    }
  }

  playDeviceSelect() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(460, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.042);
    g.gain.setValueAtTime(0.085, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.052);
  }

  playSecretChime() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const t = now + i * 0.07;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.085, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.42);
    });
  }

  playRetroBeep(freq = 640, dur = 0.055) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  // Heavy wooden firewood plank landing in the hearth (TheLittleCrow #589866) + coal scatter
  playLogThud() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    if (this.buffers.logThrow) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers.logThrow;
      src.playbackRate.value = 0.96 + Math.random() * 0.08;
      const g = this.ctx.createGain();
      g.gain.value = 0.82;
      src.connect(g);
      g.connect(this.masterGain);
      src.start(now);
    } else {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.16);
    }

    // Quick scatter of coal snaps on landing
    for (let i = 0; i < 4; i++) {
      setTimeout(() => {
        if (this._ready()) this._spawnCrackle(0.12 + Math.random() * 0.1);
      }, 45 + i * 36);
    }
  }

  playStokeBurst() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(160, now);
    bp.frequency.exponentialRampToValueAtTime(480, now + 0.24);
    bp.frequency.exponentialRampToValueAtTime(180, now + 0.8);
    bp.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.25, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.9);
    for (let i = 0; i < 7; i++) {
      setTimeout(() => {
        if (this._ready()) this._spawnCrackle(0.14 + Math.random() * 0.16);
      }, i * 55 + Math.random() * 35);
    }
  }

  // Real lamp switch click (whorn1 #71583)
  playLanternToggle(isOn) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    if (this.buffers.lampClick) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers.lampClick;
      src.playbackRate.value = isOn ? 1.02 : 0.86;
      const g = this.ctx.createGain();
      g.gain.value = 0.78;
      src.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      return;
    }
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(isOn ? 620 : 410, now);
    osc.frequency.exponentialRampToValueAtTime(isOn ? 920 : 210, now + 0.04);
    g.gain.setValueAtTime(0.048, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  // Real wooden cigar humidor lid open & close foley (Benjamin152 #445149)
  playHumidorToggle(isOpen) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const buf = isOpen ? this.buffers.humidorOpen : this.buffers.humidorClose;
    if (buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = 0.97 + Math.random() * 0.06;
      const g = this.ctx.createGain();
      g.gain.value = isOpen ? 0.82 : 0.88;
      src.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      return;
    }
    this.playDeviceSelect();
  }

  playRadioTune() {
    this.playRadioSweep(92, 98);
  }

  // Authentic shortwave RF static sweep using REAL Freesound CC0 shortwave scan recordings
  playRadioSweep(fromMhz = 88.5, toMhz = 94.2, isSecret = false) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const dist = Math.min(1, Math.abs(toMhz - fromMhz) / 22);
    const dur = 0.24 + dist * 0.34;

    if (this.buffers.shortwaveScan) {
      // Slice directly out of real analog shortwave dial-scanning recording (mapped by target MHz!)
      const scanBuf = this.buffers.shortwaveScan;
      const normPos = Math.max(0, Math.min(0.95, (toMhz - 86) / 24));
      const offset = Math.max(0, Math.min(scanBuf.duration - dur - 0.1, normPos * (scanBuf.duration - 2.0) + Math.random() * 1.1));
      const src = this.ctx.createBufferSource();
      src.buffer = scanBuf;
      src.playbackRate.setValueAtTime(0.94 + dist * 0.22, now);

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(900 + Math.max(0, Math.min(1, (fromMhz - 86) / 24)) * 1600, now);
      bp.frequency.exponentialRampToValueAtTime(900 + Math.max(0, Math.min(1, (toMhz - 86) / 24)) * 1600, now + dur);
      bp.Q.value = 1.45;

      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.001, now);
      sg.gain.linearRampToValueAtTime(0.82, now + 0.035);
      sg.gain.setValueAtTime(0.74, now + dur * 0.72);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + dur + 0.04);

      src.connect(bp);
      bp.connect(sg);
      sg.connect(this.masterGain);
      src.start(now, offset, dur + 0.05);
    } else {
      // Fallback synth sweep while MP3 decodes
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(700 + ((fromMhz - 76) / 34) * 1900, now);
      bp.frequency.exponentialRampToValueAtTime(700 + ((toMhz - 76) / 34) * 1900, now + dur);
      bp.Q.value = 3.4;
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.001, now);
      sg.gain.linearRampToValueAtTime(0.085, now + 0.03);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(bp);
      bp.connect(sg);
      sg.connect(this.masterGain);
      src.start(now);
      src.stop(now + dur + 0.02);
    }

    // Subtle analog receiver lock detent click when needle settles on the station
    const lock = this.ctx.createOscillator();
    const lg = this.ctx.createGain();
    lock.type = 'triangle';
    lock.frequency.setValueAtTime(isSecret ? 820 : 580, now + dur * 0.86);
    lg.gain.setValueAtTime(0.0001, now + dur * 0.86);
    lg.gain.linearRampToValueAtTime(0.065, now + dur * 0.86 + 0.01);
    lg.gain.exponentialRampToValueAtTime(0.0001, now + dur + 0.08);
    lock.connect(lg);
    lg.connect(this.masterGain);
    lock.start(now + dur * 0.86);
    lock.stop(now + dur + 0.1);
  }

  // Real-time scrubbing audio burst while dragging the continuous MHz shortwave dial
  playRadioScrub(mhz, signalStrength = 0) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    this.updateRadioSignal(mhz, signalStrength);

    if (this.buffers.shortwaveScan) {
      // Map the MHz band directly across the real Freesound shortwave recording so every dial spot has its own authentic RF texture!
      const scanBuf = this.buffers.shortwaveScan;
      const norm = Math.max(0, Math.min(0.97, (mhz - 86) / 24));
      const offset = norm * Math.max(0.5, scanBuf.duration - 0.4);
      const grainDur = 0.13;

      const src = this.ctx.createBufferSource();
      src.buffer = scanBuf;
      src.playbackRate.setValueAtTime(1.0 + (1 - signalStrength) * 0.14, now);

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 950 + norm * 1600;
      bp.Q.value = 1.2 + signalStrength * 1.8;

      const g = this.ctx.createGain();
      const vol = Math.max(0.22, (1 - signalStrength * 0.48) * 0.78);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(vol, now + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, now + grainDur);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(now, offset, grainDur + 0.02);
    } else {
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 650 + ((mhz - 76) / 34) * 2100;
      bp.Q.value = 2.8 + signalStrength * 4.0;
      const g = this.ctx.createGain();
      const staticVol = Math.max(0.012, (1 - signalStrength * 0.78) * 0.075);
      g.gain.setValueAtTime(staticVol, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.08);
    }

    // Subtle carrier lock tone blooming right as you land on a station!
    if (signalStrength > 0.35) {
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(460 + (1 - signalStrength) * 780, now);
      og.gain.setValueAtTime(signalStrength * 0.07, now);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
      osc.connect(og);
      og.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.09);
    }
  }

  // Authentic CW Morse telegraph key tap (720 Hz)
  playMorseTap(dur = 0.09) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(720, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.008);
    g.gain.setValueAtTime(0.18, now + Math.max(0.015, dur - 0.012));
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  // Rhythmic CW Morse code transmission ("U B W") synced to physical 3D Morse key!
  playMorseSequence(onKeyState = () => {}) {
    // U (..-)  B (-...)  W (.--)
    const pattern = [1, 1, 3, 0, 3, 1, 1, 1, 0, 1, 3, 3];
    const unitMs = 95;
    let cursor = 0;
    for (const sym of pattern) {
      if (sym === 0) {
        cursor += unitMs * 2.4;
        continue;
      }
      const durMs = sym * unitMs;
      const startAt = cursor;
      setTimeout(() => {
        onKeyState(true);
        this.playMorseTap(durMs / 1000);
      }, startAt);
      setTimeout(() => {
        onKeyState(false);
      }, startAt + durMs);
      cursor += durMs + unitMs * 0.85;
    }
  }

  // Vintage courtside basketball arena organ riff for 89.1 MHz Raptors station
  playRaptorsOrgan() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const notes = [
      { f: 392.0, t: 0.0, d: 0.14 },  // G4
      { f: 523.25, t: 0.14, d: 0.14 }, // C5
      { f: 659.25, t: 0.28, d: 0.14 }, // E5
      { f: 783.99, t: 0.42, d: 0.34 }, // G5
      { f: 659.25, t: 0.78, d: 0.14 }, // E5
      { f: 783.99, t: 0.94, d: 0.48 }, // G5!
    ];
    for (const n of notes) {
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1650;
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc2.type = 'triangle';
      osc.frequency.setValueAtTime(n.f, now + n.t);
      osc2.frequency.setValueAtTime(n.f * 2, now + n.t);
      g.gain.setValueAtTime(0.0001, now + n.t);
      g.gain.linearRampToValueAtTime(0.042, now + n.t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d);
      osc.connect(lp);
      osc2.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      osc.start(now + n.t);
      osc2.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.02);
      osc2.stop(now + n.t + n.d + 0.02);
    }
  }

  playBottlePop() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.065);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  // Real cassette case-open -> insert -> latch shut foley (Fats Million #187788)
  playCassetteSwap() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    if (this.buffers.cassetteSwap) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers.cassetteSwap;
      src.playbackRate.value = 0.98 + Math.random() * 0.04;
      const g = this.ctx.createGain();
      g.gain.value = 0.86;
      src.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      return;
    }

    if (this.buffers.tapeOpen) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers.tapeOpen;
      const g = this.ctx.createGain();
      g.gain.value = 0.65;
      src.connect(g);
      g.connect(this.masterGain);
      src.start(now);

      // Slightly higher-pitched mechanical snap when the cassette flap shuts on seat
      const shut = this.ctx.createBufferSource();
      shut.buffer = this.buffers.tapeOpen;
      shut.playbackRate.value = 1.28;
      const sg = this.ctx.createGain();
      sg.gain.value = 0.48;
      shut.connect(sg);
      sg.connect(this.masterGain);
      shut.start(now + 0.88, 0.05, 0.28);
      return;
    }

    // Fallback mechanical synth while MP3 decodes
    const ej = this.ctx.createOscillator();
    const ejG = this.ctx.createGain();
    ej.type = 'triangle';
    ej.frequency.setValueAtTime(240, now);
    ej.frequency.exponentialRampToValueAtTime(95, now + 0.06);
    ejG.gain.setValueAtTime(0.14, now);
    ejG.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    ej.connect(ejG);
    ejG.connect(this.masterGain);
    ej.start(now);
    ej.stop(now + 0.08);

    // 2. Soft plastic tape rustle mid-swap
    const rustle = this.ctx.createBufferSource();
    rustle.buffer = this.whiteBuffer;
    const rBP = this.ctx.createBiquadFilter();
    rBP.type = 'bandpass';
    rBP.frequency.setValueAtTime(1600, now + 0.14);
    rBP.Q.value = 1.8;
    const rG = this.ctx.createGain();
    rG.gain.setValueAtTime(0.001, now + 0.14);
    rG.gain.linearRampToValueAtTime(0.04, now + 0.22);
    rG.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
    rustle.connect(rBP);
    rBP.connect(rG);
    rG.connect(this.masterGain);
    rustle.start(now + 0.14);
    rustle.stop(now + 0.38);

    // 3. Satisfying mechanical flap-door snap shut when new tape seats
    const snap = this.ctx.createOscillator();
    const snapG = this.ctx.createGain();
    snap.type = 'square';
    snap.frequency.setValueAtTime(420, now + 0.96);
    snap.frequency.exponentialRampToValueAtTime(140, now + 1.02);
    snapG.gain.setValueAtTime(0.075, now + 0.96);
    snapG.gain.exponentialRampToValueAtTime(0.0001, now + 1.04);
    snap.connect(snapG);
    snapG.connect(this.masterGain);
    snap.start(now + 0.96);
    snap.stop(now + 1.05);
  }

  // Heavy vintage Bakelite rotary TV dial detent clunk (Channel / Volume knobs)
  playTvKnobClick(isChannel = true) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    const clunk = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    clunk.type = 'triangle';
    clunk.frequency.setValueAtTime(isChannel ? 310 : 250, now);
    clunk.frequency.exponentialRampToValueAtTime(78, now + 0.048);
    cg.gain.setValueAtTime(0.22, now);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.058);
    clunk.connect(cg);
    cg.connect(this.masterGain);
    clunk.start(now);
    clunk.stop(now + 0.065);

    // Crisp mechanical detent snap transient
    const snap = this.ctx.createBufferSource();
    snap.buffer = this.whiteBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = isChannel ? 2200 : 1650;
    bp.Q.value = 2.2;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.11, now);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);
    snap.connect(bp);
    bp.connect(sg);
    sg.connect(this.masterGain);
    snap.start(now);
    snap.stop(now + 0.03);
  }

  // Classic 1980s CRT push-button latch + subtle tube degauss/flyback thump
  playTvPowerSwitch(turningOn) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    this.playTvKnobClick(false);

    const hum = this.ctx.createOscillator();
    const hg = this.ctx.createGain();
    hum.type = 'sine';
    hum.frequency.setValueAtTime(turningOn ? 95 : 190, now + 0.02);
    hum.frequency.exponentialRampToValueAtTime(turningOn ? 180 : 48, now + 0.24);
    hg.gain.setValueAtTime(0.001, now + 0.02);
    hg.gain.linearRampToValueAtTime(0.12, now + 0.06);
    hg.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    hum.connect(hg);
    hg.connect(this.masterGain);
    hum.start(now + 0.02);
    hum.stop(now + 0.3);
  }

  // Tactile mechanical cassette deck piano-key clack (Play latch, Stop release double-clack, Rew/FF skip)
  playCassetteButton(kind = 'play') {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    // Mechanical plastic key depression clunk
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const f0 = kind === 'stop' ? 340 : kind === 'skip' ? 290 : 240;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.052);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.062);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.07);

    // Crisp microswitch latch snap
    const snap = this.ctx.createBufferSource();
    snap.buffer = this.whiteBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = kind === 'stop' ? 2600 : 1950;
    bp.Q.value = 2.0;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.12, now);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
    snap.connect(bp);
    bp.connect(sg);
    sg.connect(this.masterGain);
    snap.start(now);
    snap.stop(now + 0.032);

    // Stop key produces a classic second spring-release pop as the latched Play key kicks back up!
    if (kind === 'stop') {
      const pop = this.ctx.createOscillator();
      const pg = this.ctx.createGain();
      pop.type = 'triangle';
      pop.frequency.setValueAtTime(420, now + 0.055);
      pop.frequency.exponentialRampToValueAtTime(145, now + 0.095);
      pg.gain.setValueAtTime(0.15, now + 0.055);
      pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.105);
      pop.connect(pg);
      pg.connect(this.masterGain);
      pop.start(now + 0.055);
      pop.stop(now + 0.11);
    }

    // Brief high-speed tape transport whirr on Rewind / Fast-Forward skip
    if (kind === 'skip') {
      const whirr = this.ctx.createOscillator();
      const wg = this.ctx.createGain();
      whirr.type = 'sawtooth';
      const wlp = this.ctx.createBiquadFilter();
      wlp.type = 'bandpass';
      wlp.frequency.value = 1150;
      wlp.Q.value = 2.4;
      whirr.frequency.setValueAtTime(220, now + 0.03);
      whirr.frequency.exponentialRampToValueAtTime(640, now + 0.14);
      whirr.frequency.exponentialRampToValueAtTime(260, now + 0.24);
      wg.gain.setValueAtTime(0.001, now + 0.03);
      wg.gain.linearRampToValueAtTime(0.038, now + 0.07);
      wg.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
      whirr.connect(wlp);
      wlp.connect(wg);
      wg.connect(this.masterGain);
      whirr.start(now + 0.03);
      whirr.stop(now + 0.26);
    }
  }

  // Real Freesound (Frostnox #849822) book & page-turning sound
  playPageFlip(direction = 1) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    if (this.buffers.pageFlip) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers.pageFlip;
      src.playbackRate.value = direction >= 0 ? 0.96 + Math.random() * 0.08 : 1.03 + Math.random() * 0.08;
      const g = this.ctx.createGain();
      g.gain.value = 0.85;
      src.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      return;
    }
    // Soft paper rustle fallback while MP3 decodes
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1350, now);
    bp.frequency.exponentialRampToValueAtTime(2400, now + 0.18);
    bp.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.07, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.26);
  }

  // Real Freesound (Valenspire #699356) paper twist/handling sound for all non-book paper interactions
  playPaperTwist(direction = 1, volume = 0.78) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    if (this.buffers.paperTwist) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers.paperTwist;
      src.playbackRate.value = direction >= 0 ? 0.96 + Math.random() * 0.08 : 1.03 + Math.random() * 0.08;
      const g = this.ctx.createGain();
      g.gain.value = volume;
      src.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      return;
    }
    this.playPageFlip(direction);
  }

  // Real Freesound (SholeColtis #683413) wooden bookshelf book slide foley
  playBookShelf(pickingUp = true) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    if (this.buffers.bookShelf) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers.bookShelf;
      src.playbackRate.value = (pickingUp ? 1.02 : 0.9) + (Math.random() - 0.5) * 0.05;
      const g = this.ctx.createGain();
      g.gain.value = 0.84;
      src.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      return;
    }
    this.playPageFlip(pickingUp ? 1 : -1);
  }

  // Crisp crystal rocks glass ice-cube clink
  playGlassClink() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const hits = [
      { t: 0, f1: 2480, f2: 3920, vol: 0.065 },
      { t: 0.11, f1: 2640, f2: 4180, vol: 0.042 },
    ];
    for (const h of hits) {
      for (const freq of [h.f1, h.f2]) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + h.t);
        g.gain.setValueAtTime(h.vol, now + h.t);
        g.gain.exponentialRampToValueAtTime(0.0001, now + h.t + 0.28);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now + h.t);
        osc.stop(now + h.t + 0.3);
      }
    }
  }

  // Real Freesound (lmbubec #119798, 1.3s-end) corkboard thumbtack pull-out sound
  playPinPull() {
    if (!this._ready() || !this.buffers.pinPull) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers.pinPull;
    src.playbackRate.value = 0.97 + Math.random() * 0.06;
    const g = this.ctx.createGain();
    g.gain.value = 0.85;
    src.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }

  // Real Freesound (lmbubec #119798, 0.0-1.3s) corkboard thumbtack push-in sound
  playPinPush() {
    if (!this._ready() || !this.buffers.pinPush) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers.pinPush;
    src.playbackRate.value = 0.97 + Math.random() * 0.06;
    const g = this.ctx.createGain();
    g.gain.value = 0.9;
    src.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }
}
