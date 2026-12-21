/**
 * 5 Nights at Shornjays — Custom Uploaded SFX + Stereo-Spatialized Web Audio Engine
 *
 * Uses the 7 embedded custom MP3 sound effects from sfx_assets.js (decoded via Web Audio
 * with stereo panning & pitch variation) plus restrained continuous facility ambience.
 * Fully silenced during Developer Testing Mode (devSilent === true).
 */

import * as THREE from 'three';
import { CUSTOM_SFX } from './sfx_assets.js';
import { SOUNDTRACK_ASSETS } from './music_assets.js';

function base64DataUrlToArrayBuffer(dataUrl) {
  const comma = dataUrl.indexOf(',');
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

export class HorrorAudio {
  constructor() {
    this.acousticRay = new THREE.Raycaster();
    this.up = new THREE.Vector3(0, 1, 0);
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.devSilent = false;
    this.initialized = false;

    // Decoded AudioBuffers for the 7 user-uploaded sound effects (sfx0..sfx6)
    this.clips = {};
    this.clipsReady = false;

    // Continuous ambient nodes
    this.ambience = {
      roomGain: null,
      fluorGain: null,
      coolerGain: null,
      coolerOsc: null,
      ventGain: null,
      carEngineOsc: null,
      carEngineOsc2: null,
      carEngineGain: null,
      carRoadFilter: null,
      carRoadGain: null,
      carRattleGain: null,
      menuHumGain: null,
      menuStaticGain: null,
      heatBeatTimer: 0,
    };

    // Managed Official Soundtrack Channels (Track 1 = Opening Drive, Track 2 = Evening Shift Office)
    this.music = {
      driveEl: null,
      officeEl: null,
      activeKey: null,       // 'drive' | 'office' | null
      driveVol: 0,
      officeVol: 0,
      driveTarget: 0,
      officeTarget: 0,
      fadeRate: 0.65,
      ducked: false,
    };
  }

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.78;
    this.master.connect(this.ctx.destination);

    // Pre-generate 2 seconds of white noise for gentle vent air draft & CCTV static
    const sr = this.ctx.sampleRate;
    this.noiseBuffer = this.ctx.createBuffer(1, sr * 2, sr);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this._setupAmbience();
    this._decodeCustomClips();
    this.initialized = true;
  }

  async _decodeCustomClips() {
    if (!this.ctx || !CUSTOM_SFX) return;
    const entries = Object.entries(CUSTOM_SFX);
    await Promise.all(entries.map(async ([key, dataUrl]) => {
      try {
        const ab = base64DataUrlToArrayBuffer(dataUrl);
        const decoded = await this.ctx.decodeAudioData(ab);
        this.clips[key] = decoded;
      } catch {
        // Silently ignore decode errors and fall back to procedural synth
      }
    }));
    this.clipsReady = Object.keys(this.clips).length > 0;
  }

  /**
   * Plays one of the 7 uploaded custom MP3 clips with stereo panning, volume, pitch & optional slicing.
   * Returns true if the custom clip played, false if not decoded yet (allowing synth fallback).
   */
  // Relative coordinates keep game audio tied to the guard even while viewing CCTV.
  spatial(source, range = 9) {
    const { playerPos, yaw, world, doors } = this.listenerGame;
    const delta = source.clone().sub(playerPos);
    delta.y += .25;
    const d = delta.length();
    if (d >= range || d < .01) return null;
    let gain = (1 - d / range) ** 2;
    if (Math.abs(delta.y) > 2.8) gain *= .15;
    const ray = this.acousticRay;
    ray.set(playerPos, delta.clone().normalize());
    ray.near = .05;
    ray.far = d - .1;
    const surfaces = ray.intersectObjects(world.getActiveOccluders(doors), true);
    if (surfaces.length) gain *= .24 ** Math.min(2, surfaces.length);
    if (gain < .008) return null;
    return { gain, position: delta.applyAxisAngle(this.up, -yaw) };
  }

  movement(agent, distance, oldPhase) {
    if (!this.initialized || this.devSilent || !agent.mesh.visible ||
        distance < .0001 || distance > .45 || agent.aiType === 'silent_flanker') return;
    // Opposite feet plant half a gait cycle apart.
    const beat = phase => Math.floor((phase + Math.PI / 2) / Math.PI);
    if (beat(oldPhase) === beat(agent.walkPhase)) return;
    const at = this.spatial(agent.mesh.position);
    if (!at || this.ctx.currentTime < this.nextStep) return;
    this.nextStep = this.ctx.currentTime + .09;
    const heavy = agent.id === 'bailey' || agent.id === 'shorn';
    const crawl = agent.isCurrentlyInVent?.();
    this._contact(at, heavy, crawl);
  }

  // Short filtered impacts keep door and bird samples out of the walking loop.
  _contact(at, heavy, crawl, pan = 0) {
    const ctx = this.ctx, now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = crawl ? 730 : heavy ? 125 : 210;
    filter.Q.value = .8;
    const gain = ctx.createGain();
    const end = now + (crawl ? .24 : .16);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime((heavy ? .74 : .46) * (at?.gain ?? 1), now + .009);
    gain.gain.exponentialRampToValueAtTime(.0001, end);
    noise.connect(filter).connect(gain).connect(at ? this._point(at) : this._makePanner(pan));
    noise.start(now);
    noise.stop(end);
  }

  _point(at) {
    const out = this.ctx.createPanner();
    out.panningModel = 'HRTF';
    out.rolloffFactor = 0;
    out.positionX.value = at.position.x;
    out.positionY.value = at.position.y;
    out.positionZ.value = at.position.z;
    out.connect(this.master);
    return out;
  }

  _playClip(key, { volume = 0.7, rate = 1.0, pan = 0, offset = 0, duration = null, at } = {}) {
    if (!this.initialized || !this.ctx) return false;
    const buf = this.clips[key];
    if (!buf) return false;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.max(0.35, Math.min(2.6, rate));

    const gain = this.ctx.createGain();
    if (at === null || this.devSilent) return false;
    const now = this.ctx.currentTime;
    const level = Math.min(.75, volume) * (at?.gain ?? 1);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(level, now + .012);
    if (duration) {
      const end = now + duration / src.playbackRate.value;
      gain.gain.setValueAtTime(level, Math.max(now + .012, end - .035));
      gain.gain.linearRampToValueAtTime(0, end);
    }
    const out = at ? this._point(at) : this._makePanner(pan);
    src.connect(gain).connect(out);

    const startOff = Math.max(0, Math.min(buf.duration - 0.02, offset));
    if (duration && duration > 0) {
      src.start(this.ctx.currentTime, startOff, duration);
    } else {
      src.start(this.ctx.currentTime, startOff);
    }
    return true;
  }

  _setupAmbience() {
    const ctx = this.ctx;

    // 1. Restrained industrial sub-drone
    const subOsc = ctx.createOscillator();
    subOsc.type = 'triangle';
    subOsc.frequency.value = 46;
    const subFilter = ctx.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.value = 95;
    const roomGain = ctx.createGain();
    roomGain.gain.value = 0.02;
    subOsc.connect(subFilter).connect(roomGain).connect(this.master);
    subOsc.start();
    this.ambience.roomGain = roomGain;

    // 2. Subtle fluorescent light hum
    const fOsc = ctx.createOscillator();
    fOsc.type = 'sawtooth';
    fOsc.frequency.value = 120;
    const fFilter = ctx.createBiquadFilter();
    fFilter.type = 'bandpass';
    fFilter.frequency.value = 240;
    fFilter.Q.value = 4.0;
    const fluorGain = ctx.createGain();
    fluorGain.gain.value = 0.01;
    fOsc.connect(fFilter).connect(fluorGain).connect(this.master);
    fOsc.start();
    this.ambience.fluorGain = fluorGain;

    // 3. Industrial Cooler Compressor Hum
    const cOsc = ctx.createOscillator();
    cOsc.type = 'sawtooth';
    cOsc.frequency.value = 62;
    const cFilter = ctx.createBiquadFilter();
    cFilter.type = 'lowpass';
    cFilter.frequency.value = 180;
    const coolerGain = ctx.createGain();
    coolerGain.gain.value = 0.0;
    cOsc.connect(cFilter).connect(coolerGain).connect(this.master);
    cOsc.start();
    this.ambience.coolerOsc = cOsc;
    this.ambience.coolerGain = coolerGain;

    // 4. Ventilation Hollow Air Draft
    const vNoise = ctx.createBufferSource();
    vNoise.buffer = this.noiseBuffer;
    vNoise.loop = true;
    const vFilter = ctx.createBiquadFilter();
    vFilter.type = 'bandpass';
    vFilter.frequency.value = 210;
    vFilter.Q.value = 5.5;
    const ventGain = ctx.createGain();
    ventGain.gain.value = 0.0;
    vNoise.connect(vFilter).connect(ventGain).connect(this.master);
    vNoise.start();
    this.ambience.ventGain = ventGain;

    // 5. Layered Everyday Car Engine Rumble (RPM + 2nd harmonic), Road/Tyre Hum & Cabin Rattle!
    const carOsc = ctx.createOscillator();
    carOsc.type = 'sawtooth';
    carOsc.frequency.value = 48;
    const carOsc2 = ctx.createOscillator();
    carOsc2.type = 'triangle';
    carOsc2.frequency.value = 96;
    const carFilt = ctx.createBiquadFilter();
    carFilt.type = 'lowpass';
    carFilt.frequency.value = 148;
    const carGain = ctx.createGain();
    carGain.gain.value = 0.0;
    const carSubGain = ctx.createGain();
    carSubGain.gain.value = 0.45;
    carOsc.connect(carFilt);
    carOsc2.connect(carSubGain).connect(carFilt);
    carFilt.connect(carGain).connect(this.master);
    carOsc.start();
    carOsc2.start();
    this.ambience.carEngineOsc = carOsc;
    this.ambience.carEngineOsc2 = carOsc2;
    this.ambience.carEngineGain = carGain;

    const roadNoise = ctx.createBufferSource();
    roadNoise.buffer = this.noiseBuffer;
    roadNoise.loop = true;
    const roadFilt = ctx.createBiquadFilter();
    roadFilt.type = 'lowpass';
    roadFilt.frequency.value = 340;
    const roadGain = ctx.createGain();
    roadGain.gain.value = 0.0;
    roadNoise.connect(roadFilt).connect(roadGain).connect(this.master);
    roadNoise.start();
    this.ambience.carRoadFilter = roadFilt;
    this.ambience.carRoadGain = roadGain;

    const rattleNoise = ctx.createBufferSource();
    rattleNoise.buffer = this.noiseBuffer;
    rattleNoise.loop = true;
    const rattleFilt = ctx.createBiquadFilter();
    rattleFilt.type = 'bandpass';
    rattleFilt.frequency.value = 115;
    rattleFilt.Q.value = 2.4;
    const rattleGain = ctx.createGain();
    rattleGain.gain.value = 0.0;
    rattleNoise.connect(rattleFilt).connect(rattleGain).connect(this.master);
    rattleNoise.start();
    this.ambience.carRattleGain = rattleGain;

    // 6. Minimal Unsettling Main Menu CRT Static & Sub-Hum (Main Menu ONLY!)
    const menuOsc = ctx.createOscillator();
    menuOsc.type = 'sine';
    menuOsc.frequency.value = 52;
    const menuHumGain = ctx.createGain();
    menuHumGain.gain.value = 0.0;
    menuOsc.connect(menuHumGain).connect(this.master);
    menuOsc.start();
    this.ambience.menuHumGain = menuHumGain;

    const menuNoise = ctx.createBufferSource();
    menuNoise.buffer = this.noiseBuffer;
    menuNoise.loop = true;
    const menuFilt = ctx.createBiquadFilter();
    menuFilt.type = 'bandpass';
    menuFilt.frequency.value = 1850;
    menuFilt.Q.value = 1.4;
    const menuStaticGain = ctx.createGain();
    menuStaticGain.gain.value = 0.0;
    menuNoise.connect(menuFilt).connect(menuStaticGain).connect(this.master);
    menuNoise.start();
    this.ambience.menuStaticGain = menuStaticGain;
  }

  _ensureMusicElements() {
    const driveSrc = SOUNDTRACK_ASSETS?.driveTrack || document.getElementById('shornjaysBgmDrive')?.textContent?.trim();
    const officeSrc = SOUNDTRACK_ASSETS?.officeTrack || document.getElementById('shornjaysBgmOffice')?.textContent?.trim();
    if (!this.music.driveEl && driveSrc) {
      const a1 = new Audio(driveSrc);
      a1.loop = true;
      a1.preload = 'auto';
      a1.volume = 0;
      this.music.driveEl = a1;
    }
    if (!this.music.officeEl && officeSrc) {
      const a2 = new Audio(officeSrc);
      a2.loop = true;
      a2.preload = 'auto';
      a2.volume = 0;
      this.music.officeEl = a2;
    }
  }

  /**
   * Starts either the First Supplied Soundtrack ('drive') for the 3-min Opening Drive
   * or the Second Supplied Soundtrack ('office') for the Evening Shift office atmosphere.
   * Strictly isolated — never plays during Night Shift or Dev Testing Mode.
   */
  playSoundtrack(key, fadeSeconds = 1.6) {
    if (this.devSilent) return;
    this._ensureMusicElements();
    this.music.activeKey = key;
    this.music.fadeRate = 1.0 / Math.max(0.25, fadeSeconds);

    if (key === 'drive') {
      this.music.driveTarget = 0.44;
      this.music.officeTarget = 0.0;
      if (this.music.driveEl) {
        this.music.driveEl.currentTime = 0;
        const p = this.music.driveEl.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } else if (key === 'office') {
      this.music.driveTarget = 0.0;
      this.music.officeTarget = 0.30;
      if (this.music.officeEl) {
        if (this.music.officeEl.paused) {
          this.music.officeEl.currentTime = 0;
          const p = this.music.officeEl.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        }
      }
    }
  }

  setMusicDuck(ducked) {
    this.music.ducked = Boolean(ducked);
  }

  fadeOutMusic(fadeSeconds = 2.0) {
    this.music.activeKey = null;
    this.music.driveTarget = 0.0;
    this.music.officeTarget = 0.0;
    this.music.fadeRate = 1.0 / Math.max(0.2, fadeSeconds);
  }

  /**
   * Abruptly cuts the active soundtrack dead (instant silence — used when Shorn appears on the road!).
   */
  hardCutMusic() {
    this.music.activeKey = null;
    this.music.driveTarget = 0.0;
    this.music.officeTarget = 0.0;
    this.music.driveVol = 0.0;
    this.music.officeVol = 0.0;
    for (const el of [this.music.driveEl, this.music.officeEl]) {
      if (el) {
        try {
          el.volume = 0;
          el.pause();
        } catch { /* ignore */ }
      }
    }
  }

  stopAllMusic() {
    this.music.activeKey = null;
    this.music.driveTarget = 0.0;
    this.music.officeTarget = 0.0;
    this.music.driveVol = 0.0;
    this.music.officeVol = 0.0;
    this.music.ducked = false;
    for (const el of [this.music.driveEl, this.music.officeEl]) {
      if (el) {
        try {
          el.volume = 0;
          el.pause();
          el.currentTime = 0;
        } catch { /* ignore */ }
      }
    }
  }

  updateMusic(dt) {
    const muteScale = (this.muted || this.devSilent) ? 0.0 : 1.0;
    const duckScale = this.music.ducked ? 0.44 : 1.0;
    const rate = Math.max(0.25, this.music.fadeRate);

    const stepVol = (cur, target) => {
      if (Math.abs(target - cur) <= dt * rate) return target;
      return cur + Math.sign(target - cur) * dt * rate;
    };

    const tDrive = this.music.driveTarget * muteScale;
    const tOffice = this.music.officeTarget * muteScale * duckScale;
    this.music.driveVol = stepVol(this.music.driveVol, tDrive);
    this.music.officeVol = stepVol(this.music.officeVol, tOffice);

    if (this.music.driveEl) {
      this.music.driveEl.volume = Math.max(0, Math.min(1, this.music.driveVol));
      if (this.music.driveVol <= 0.002 && this.music.driveTarget === 0 && !this.music.driveEl.paused) {
        this.music.driveEl.pause();
      }
    }
    if (this.music.officeEl) {
      this.music.officeEl.volume = Math.max(0, Math.min(1, this.music.officeVol));
      if (this.music.officeVol <= 0.002 && this.music.officeTarget === 0 && !this.music.officeEl.paused) {
        this.music.officeEl.pause();
      }
    }
  }

  updateMenuAmbience(active, glitchAmt = 0) {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (!active || this.muted || this.devSilent) {
      this.ambience.menuHumGain?.gain.setTargetAtTime(0.0, now, 0.14);
      this.ambience.menuStaticGain?.gain.setTargetAtTime(0.0, now, 0.10);
      return;
    }
    this.ambience.roomGain?.gain.setTargetAtTime(0.0, now, 0.15);
    this.ambience.fluorGain?.gain.setTargetAtTime(0.0, now, 0.15);
    this.ambience.coolerGain?.gain.setTargetAtTime(0.0, now, 0.15);
    this.ambience.ventGain?.gain.setTargetAtTime(0.0, now, 0.15);
    this.ambience.menuHumGain?.gain.setTargetAtTime(0.040, now, 0.25);
    this.ambience.menuStaticGain?.gain.setTargetAtTime(0.011 + glitchAmt * 0.032, now, 0.04);
  }

  updateCarAudio(speedOrState, engineRunning = true, onBridge = false) {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

    let speedMps = 0, rpm = 850, running = engineRunning, bridge = onBridge, rattle = 0, shifting = false;
    if (typeof speedOrState === 'object' && speedOrState !== null) {
      speedMps = speedOrState.speed ?? 0;
      rpm = speedOrState.rpm ?? 850;
      running = Boolean(speedOrState.engineRunning);
      bridge = Boolean(speedOrState.onBridge);
      rattle = speedOrState.rattle ?? 0;
      shifting = Boolean(speedOrState.shifting);
    } else {
      speedMps = Number(speedOrState) || 0;
      rpm = 850 + Math.min(1.2, speedMps / 14.0) * 1900;
    }

    if (this.devSilent || !running) {
      this.ambience.carEngineGain?.gain.setTargetAtTime(0.0, now, 0.16);
      this.ambience.carRoadGain?.gain.setTargetAtTime(0.0, now, 0.14);
      this.ambience.carRattleGain?.gain.setTargetAtTime(0.0, now, 0.10);
      return;
    }
    const spdNorm = Math.max(0, Math.min(1.3, speedMps / 15.0));
    const rpmNorm = Math.max(0, Math.min(1.3, (rpm - 750) / 3200));
    const baseHz = 36 + rpmNorm * 48;
    const shiftDip = shifting ? 0.72 : 1.0;

    this.ambience.carEngineOsc?.frequency.setTargetAtTime(baseHz, now, 0.08);
    this.ambience.carEngineOsc2?.frequency.setTargetAtTime(baseHz * 2.02, now, 0.08);
    this.ambience.carEngineGain?.gain.setTargetAtTime((0.030 + rpmNorm * 0.026) * shiftDip, now, 0.10);
    this.ambience.carRoadFilter?.frequency.setTargetAtTime(bridge ? 195 : (260 + spdNorm * 220), now, 0.12);
    this.ambience.carRoadGain?.gain.setTargetAtTime(spdNorm * (bridge ? 0.056 : 0.032), now, 0.12);
    this.ambience.carRattleGain?.gain.setTargetAtTime(Math.min(0.045, rattle * 0.04 + spdNorm * 0.008), now, 0.07);
  }

  playTurnSignalTick(high = true) {
    if (!this.initialized || !this.ctx || this.devSilent) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(high ? 1120 : 840, t);
    osc.frequency.exponentialRampToValueAtTime(high ? 420 : 320, t + 0.018);
    g.gain.setValueAtTime(0.055, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.022);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.026);
  }

  playWiperSweep() {
    if (!this.initialized || !this.ctx || this.devSilent || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(480, t);
    filt.frequency.linearRampToValueAtTime(760, t + 0.18);
    filt.Q.value = 3.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.028, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    src.connect(filt).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + 0.26);
  }

  playCarBump(pan = 0) {
    if (!this.initialized || !this.ctx || this.devSilent) return;
    if (this._playClip('sfx0', { volume: 0.34, rate: 1.32, pan, offset: 0.45, duration: 0.38 })) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.16);
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g).connect(this._makePanner(pan));
    osc.start(t);
    osc.stop(t + 0.20);
  }

  playPcPowerOn() {
    if (!this.initialized || !this.ctx) return;
    this.playSwitchClick(1.12);
    const t = this.ctx.currentTime + 0.04;
    for (const [idx, hz] of [[0, 440], [1, 554.37], [2, 659.25]]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = hz;
      g.gain.setValueAtTime(0.0005, t + idx * 0.075);
      g.gain.linearRampToValueAtTime(0.032, t + idx * 0.075 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0005, t + idx * 0.075 + 0.26);
      osc.connect(g).connect(this.master);
      osc.start(t + idx * 0.075);
      osc.stop(t + idx * 0.075 + 0.28);
    }
  }

  setMuted(m) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.78, this.ctx.currentTime, 0.05);
    }
    this.updateMusic(0.05);
  }

  setDevSilent(enabled) {
    this.devSilent = Boolean(enabled);
    if (this.devSilent) this.stopAllMusic();
    if (this.initialized && this.ctx && this.devSilent) {
      const now = this.ctx.currentTime;
      this.ambience.roomGain.gain.setTargetAtTime(0, now, 0.05);
      this.ambience.fluorGain.gain.setTargetAtTime(0, now, 0.05);
      this.ambience.coolerGain.gain.setTargetAtTime(0, now, 0.05);
      this.ambience.ventGain.gain.setTargetAtTime(0, now, 0.05);
      this.ambience.carEngineGain?.gain.setTargetAtTime(0, now, 0.05);
      this.ambience.carRoadGain?.gain.setTargetAtTime(0, now, 0.05);
      this.ambience.carRattleGain?.gain.setTargetAtTime(0, now, 0.05);
      this.ambience.menuHumGain?.gain.setTargetAtTime(0, now, 0.05);
      this.ambience.menuStaticGain?.gain.setTargetAtTime(0, now, 0.05);
    }
  }

  updateAmbience(dt, { dayMode, officeLightOn, coolerOn, coolerDamaged, insideVent, wiringBroken, tension }) {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

    if (this.devSilent) {
      this.ambience.fluorGain.gain.setTargetAtTime(0, now, 0.08);
      this.ambience.coolerGain.gain.setTargetAtTime(0, now, 0.08);
      this.ambience.ventGain.gain.setTargetAtTime(0, now, 0.08);
      this.ambience.roomGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    if (dayMode) {
      this.ambience.fluorGain.gain.setTargetAtTime(0.008, now, 0.2);
      this.ambience.coolerGain.gain.setTargetAtTime(0.0, now, 0.2);
      this.ambience.ventGain.gain.setTargetAtTime(insideVent ? 0.08 : 0.022, now, 0.2);
      this.ambience.roomGain.gain.setTargetAtTime(0.015, now, 0.3);
      return;
    }

    const fluorTarget = insideVent ? 0.002 : (officeLightOn ? (wiringBroken ? 0.032 * (0.4 + Math.random() * 0.8) : 0.009) : 0.0);
    this.ambience.fluorGain.gain.setTargetAtTime(fluorTarget, now, 0.08);

    const coolerTarget = coolerOn ? (coolerDamaged ? 0.12 : 0.082) : 0.0;
    this.ambience.coolerGain.gain.setTargetAtTime(coolerTarget, now, 0.15);
    if (coolerOn && coolerDamaged) {
      this.ambience.coolerOsc.frequency.setTargetAtTime(55 + Math.sin(now * 21) * 9, now, 0.05);
    } else {
      this.ambience.coolerOsc.frequency.setTargetAtTime(62, now, 0.1);
    }

    this.ambience.ventGain.gain.setTargetAtTime(insideVent ? 0.095 : 0.004, now, 0.2);
    this.ambience.roomGain.gain.setTargetAtTime(0.018 + tension * 0.042, now, 0.35);

    if (tension > 0.65) {
      this.ambience.heatBeatTimer -= dt;
      if (this.ambience.heatBeatTimer <= 0) {
        this.ambience.heatBeatTimer = Math.max(0.48, 1.25 - tension * 0.68);
        this._playHeartbeat(tension * 0.75);
      }
    }
  }

  _makePanner(pan = 0) {
    const p = this.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(this.master);
    return p;
  }

  _playHeartbeat(intensity) {
    const ctx = this.ctx, t = ctx.currentTime;
    for (const offset of [0, 0.16]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(offset === 0 ? 58 : 48, t + offset);
      osc.frequency.exponentialRampToValueAtTime(28, t + offset + 0.14);
      g.gain.setValueAtTime(0.001, t + offset);
      g.gain.linearRampToValueAtTime(0.18 * intensity, t + offset + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.17);
      osc.connect(g).connect(this.master);
      osc.start(t + offset);
      osc.stop(t + offset + 0.18);
    }
  }

  // =========================================================================
  // CUSTOM UPLOADED SFX MAPPINGS (sfx0 .. sfx6)
  //   sfx0: Deep cinematic whoosh/boom     -> Door Slam, Heavy Steps, Deep Anomaly
  //   sfx1: Heavy metallic crash/smash     -> Door Bang, Strobe Zap, Electrical Spark
  //   sfx2: Visceral monstrous roar/screech-> Jumpscare, Enraged Davud Scream, Shorn Cue
  //   sfx3: Crisp mechanical switch/latch  -> All Switches, Vault Keypad, CCTV Click, Repair Tick
  //   sfx4: Eerie low vocal groan/mutter   -> Distant Whisper Anomaly, Vincent Yell, Dialogue Blip
  //   sfx5: Resonant chime/bell            -> 6:00 AM Chime, Repair Complete, Vault Unlock
  //   sfx6: Rapid rustling/scurrying       -> Vent Crawl, Budgee Rush/Chirp, Light Footsteps
  // =========================================================================

  playSwitchClick(pitch = 1.0) {
    if (!this.initialized) return;
    if (this._playClip('sfx3', { volume: 0.55, rate: 0.92 * pitch, duration: 0.45 })) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520 * pitch, t);
    osc.frequency.exponentialRampToValueAtTime(140 * pitch, t + 0.04);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + 0.05);
  }

  playCamSwitch(staticAmount = 0.25) {
    if (!this.initialized) return;
    this._playClip('sfx3', { volume: .18, rate: 1.18, duration: .23 });
    if (this.devSilent) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 2100;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(.04 * (.5 + staticAmount), t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    src.connect(filt).connect(ng).connect(this.master);
    src.start(t); src.stop(t + 0.15);
  }

  playDialogueBlip() {
    if (!this.initialized) return;
    if (this._playClip('sfx3', { volume: 0.36, rate: 1.35, duration: 0.25 })) return;
  }

  playVincentYell() {
    if (!this.initialized || this.devSilent) return;
    this._playClip('sfx4', { volume: .36, rate: 1.35 });
  }

  playBudgeeChirp(source, scary = false) {
    if (!this.initialized || this.devSilent) return;
    this._playClip('sfx6', { at: this.spatial(source), volume: scary ? .38 : .22, rate: scary ? 1.85 : 1.55, duration: .42 });
  }

  playBudgeeRush(source, inVent = false) {
    if (!this.initialized || this.devSilent) return;
    this._playClip('sfx6', { at: this.spatial(source, 16), volume: inVent ? .58 : .46, rate: inVent ? 1.45 : 1.75, duration: .52 });
  }

  playShornCue(pan = 0, source = null) {
    if (!this.initialized || this.devSilent || this.ctx.currentTime < this.nextCue) return;
    if (this._playClip('sfx2', { at: source ? this.spatial(source, 11) : undefined,
      volume: .32, rate: .65, pan, duration: .85 })) this.nextCue = this.ctx.currentTime + 4;
  }

  playDavudScream() {
    if (!this.initialized || this.devSilent) return;
    this._playClip('sfx2', { volume: .56, rate: 1.28 });
    this.nextCue = this.ctx.currentTime + 4;
  }

  playDoorSlam(closing = true, pan = 0) {
    if (!this.initialized || this.devSilent) return;
    if (this._playClip('sfx0', {
      volume: closing ? 0.72 : 0.48,
      rate: closing ? 1.15 : 1.45,
      pan,
      offset: 0.35,
      duration: 1.35,
    })) return;
  }

  playDoorBang(pan = 0, metalVent = false, source = null) {
    if (!this.initialized || this.devSilent) return;
    if (this._playClip('sfx1', {
      at: source ? this.spatial(source, 15) : undefined, volume: .58,
      rate: metalVent ? 1.30 : 0.92,
      pan,
    })) return;
  }

  playFootstep(pan = 0, distance = 8, heavy = false) {
    if (!this.initialized || this.devSilent) return;
    const vol = Math.max(0.05, Math.min(0.55, (1.0 - distance / 24) * (heavy ? 0.60 : 0.36)));
    if (vol <= 0.055) return;
    if (heavy) {
      if (this._playClip('sfx0', { volume: vol, rate: 0.85 + Math.random() * 0.15, pan, offset: 0.6, duration: 0.45 })) return;
    } else {
      if (this._playClip('sfx6', { volume: vol * 0.75, rate: 0.9 + Math.random() * 0.25, pan, offset: Math.random() * 1.2, duration: 0.32 })) return;
    }
  }

  playVentCrawl(pan = 0, distance = 6, isPlayer = false) {
    if (!this.initialized || this.devSilent) return;
    if (isPlayer) return this._contact(null, false, true);
    const vol = Math.max(0.06, Math.min(0.65, (1.0 - distance / 18) * 0.65));
    if (vol <= 0.06) return;
    if (this._playClip('sfx6', {
      volume: vol,
      rate: isPlayer ? 0.95 : (1.10 + Math.random() * 0.25),
      pan,
      offset: Math.random() * 1.4,
      duration: 0.55,
    })) return;
  }

  playStrobeZap() {
    if (!this.initialized || this.devSilent) return;
    if (this._playClip('sfx1', { volume: 0.70, rate: 1.85, duration: 0.55 })) return;
  }

  playSpark(pan = 0) {
    if (!this.initialized || this.devSilent) return;
    if (this._playClip('sfx1', { volume: 0.45, rate: 2.0, pan, duration: 0.35 })) return;
  }

  playRepairTick(good = true) {
    if (!this.initialized) return;
    if (this._playClip('sfx3', { volume: 0.52, rate: good ? 1.25 : 0.65, duration: 0.38 })) return;
  }

  playRepairDone() {
    if (!this.initialized) return;
    if (this._playClip('sfx5', { volume: 0.68, rate: 1.22 })) return;
  }

  playAnomaly(type = 'creak', pan = 0) {
    if (!this.initialized || this.devSilent) return;
    if (type === 'clang') {
      if (this._playClip('sfx0', { volume: 0.42, rate: 0.78, pan })) return;
    } else if (type === 'creak') {
      if (this._playClip('sfx6', { volume: 0.34, rate: 0.72, pan, duration: 1.4 })) return;
    } else {
      if (this._playClip('sfx4', { volume: 0.48, rate: 0.85, pan })) return;
    }
  }

  playAlarmBeep() {
    if (!this.initialized || this.devSilent) return;
    if (this._playClip('sfx5', { volume: 0.38, rate: 1.75, duration: 0.45 })) return;
  }

  playJumpscare(pitchHz = 180) {
    if (!this.initialized || this.devSilent) return;
    const rate = Math.max(0.75, Math.min(1.45, pitchHz / 165));
    this._playClip('sfx2', { volume: .68, rate });
  }

  playSixAMChime() {
    if (!this.initialized) return;
    if (this._playClip('sfx5', { volume: 0.92, rate: 1.0 })) return;
  }

  playIgniteWhoosh() {
    if (!this.initialized) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(180, t);
    filt.frequency.exponentialRampToValueAtTime(920, t + 0.35);
    filt.frequency.exponentialRampToValueAtTime(240, t + 1.45);
    filt.Q.value = 1.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.01, t);
    g.gain.linearRampToValueAtTime(0.55, t + 0.22);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
    src.connect(filt).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + 1.55);
  }

  updateFireAudio(intensity = 0) {
    if (!this.initialized) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const lvl = Math.max(0, Math.min(1, intensity));
    if (!this.fireNodes && lvl > 0.01) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420;
      const g = ctx.createGain();
      g.gain.value = 0.0001;
      src.connect(lp).connect(g).connect(this.master);
      src.start();
      this.fireNodes = { src, lp, g };
    }
    if (this.fireNodes) {
      this.fireNodes.g.gain.setTargetAtTime(lvl > 0.01 ? 0.32 * lvl : 0.0001, t, 0.14);
      this.fireNodes.lp.frequency.setTargetAtTime(320 + lvl * 580, t, 0.16);
    }
  }
}
