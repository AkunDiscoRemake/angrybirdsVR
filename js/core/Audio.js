/* ============================================================
   Audio.js — fully procedural WebAudio sound design.
   No audio files are shipped: every SFX and the whole music
   loop are synthesised, which keeps the download tiny and the
   load instant (important on Oculus Go).
   ============================================================ */

import { clamp, clamp01, rand, randInt, pick } from './Util.js';

const MAX_VOICES = 18;

export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.muted = false;
    this.sfxVolume = 0.85;
    this.musicVolume = 0.4;
    this.activeVoices = 0;
    this.musicOn = true;
    this._musicTimer = null;
    this._step = 0;
    this._nextNoteTime = 0;
    this._stretchNode = null;
  }

  /* ---------------- lifecycle ---------------- */

  init() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      this.ctx = new AC();
    } catch (e) {
      console.warn('[audio] unavailable', e);
      return null;
    }
    const c = this.ctx;

    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : 1;
    // gentle bus compression keeps explosions from clipping the mix
    if (c.createDynamicsCompressor) {
      this.comp = c.createDynamicsCompressor();
      this.comp.threshold.value = -14;
      this.comp.knee.value = 22;
      this.comp.ratio.value = 6;
      this.comp.attack.value = 0.004;
      this.comp.release.value = 0.22;
      this.master.connect(this.comp);
      this.comp.connect(c.destination);
    } else {
      this.master.connect(c.destination);
    }

    this.sfxBus = c.createGain();
    this.sfxBus.gain.value = this.sfxVolume;
    this.sfxBus.connect(this.master);

    this.musicBus = c.createGain();
    this.musicBus.gain.value = this.musicVolume * 0.5;
    this.musicBus.connect(this.master);

    // shared white-noise buffer (1 second)
    const len = c.sampleRate;
    this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    this.ready = true;
    return c;
  }

  resume() {
    const c = this.init();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.02);
  }

  setSfxVolume(v) {
    this.sfxVolume = clamp01(v);
    if (this.sfxBus) this.sfxBus.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.05);
  }

  setMusicVolume(v) {
    this.musicVolume = clamp01(v);
    if (this.musicBus) this.musicBus.gain.setTargetAtTime(this.musicVolume * 0.5, this.ctx.currentTime, 0.05);
  }

  /* ---------------- primitives ---------------- */

  _voice() {
    if (!this.ready || this.muted) return false;
    if (this.activeVoices >= MAX_VOICES) return false;
    this.activeVoices++;
    return true;
  }

  _free() { this.activeVoices = Math.max(0, this.activeVoices - 1); }

  _t(offset = 0) { return this.ctx.currentTime + offset; }

  _noise(dur, opts = {}) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    src.playbackRate.value = opts.rate || 1;

    const filt = c.createBiquadFilter();
    filt.type = opts.type || 'bandpass';
    filt.frequency.value = opts.freq || 900;
    filt.Q.value = opts.q === undefined ? 1.1 : opts.q;

    const g = c.createGain();
    const t0 = this._t(opts.delay || 0);
    const peak = opts.gain === undefined ? 0.4 : opts.gain;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + (opts.attack || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    if (opts.freqTo) filt.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqTo), t0 + dur);

    src.connect(filt); filt.connect(g); g.connect(opts.bus || this.sfxBus);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
    src.onended = () => this._free();
    return { src, filt, gain: g };
  }

  _tone(type, f0, f1, dur, peak, opts = {}) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = type;
    const t0 = this._t(opts.delay || 0);
    o.frequency.setValueAtTime(Math.max(20, f0), t0);
    if (f1 && f1 !== f0) {
      if (opts.linear) o.frequency.linearRampToValueAtTime(Math.max(20, f1), t0 + dur);
      else o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    }
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + (opts.attack || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    let node = o;
    if (opts.filterFreq) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = opts.filterFreq; f.Q.value = opts.filterQ || 1;
      o.connect(f); node = f;
    }
    node.connect(g);
    g.connect(opts.bus || this.sfxBus);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
    o.onended = () => this._free();
    return { osc: o, gain: g };
  }

  /* ---------------- UI ---------------- */

  hover() {
    if (!this.ready || !this._voice()) return;
    this._tone('sine', 880, 1180, 0.06, 0.05);
  }

  click() {
    if (!this.ready || !this._voice()) return;
    this._tone('triangle', 620, 940, 0.09, 0.16);
    this._noise(0.05, { freq: 2600, gain: 0.06, q: 0.8 });
  }

  back() {
    if (!this.ready || !this._voice()) return;
    this._tone('triangle', 560, 300, 0.12, 0.14);
  }

  confirm() {
    if (!this.ready || !this._voice()) return;
    this._tone('triangle', 660, 660, 0.09, 0.14);
    this._tone('triangle', 990, 990, 0.16, 0.13, { delay: 0.08 });
  }

  error() {
    if (!this.ready || !this._voice()) return;
    this._tone('sawtooth', 220, 120, 0.24, 0.1, { filterFreq: 900 });
  }

  /* ---------------- slingshot ---------------- */

  grabBird() {
    if (!this.ready || !this._voice()) return;
    this._tone('sine', 300, 520, 0.1, 0.1);
    this._noise(0.09, { freq: 1400, gain: 0.07 });
  }

  /** Starts a looping rubber-band creak whose pitch tracks the pull. */
  stretchStart() {
    if (!this.ready) return;
    this.stopStretch();
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf; src.loop = true; src.playbackRate.value = 0.55;
    const filt = c.createBiquadFilter();
    filt.type = 'bandpass'; filt.frequency.value = 420; filt.Q.value = 7;
    const g = c.createGain(); g.gain.value = 0.0001;
    src.connect(filt); filt.connect(g); g.connect(this.sfxBus);
    src.start();
    this._stretchNode = { src, filt, gain: g };
  }

  /** power 0..1 */
  stretchUpdate(power) {
    const n = this._stretchNode;
    if (!n || !this.ready) return;
    const t = this.ctx.currentTime;
    n.filt.frequency.setTargetAtTime(360 + power * 780, t, 0.05);
    n.gain.gain.setTargetAtTime(0.008 + power * 0.075, t, 0.06);
    n.src.playbackRate.setTargetAtTime(0.5 + power * 0.9, t, 0.06);
  }

  stopStretch() {
    const n = this._stretchNode;
    if (!n) return;
    this._stretchNode = null;
    try {
      n.gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.02);
      n.src.stop(this.ctx.currentTime + 0.12);
    } catch (e) { /* already stopped */ }
  }

  launch(power) {
    if (!this.ready || !this._voice()) return;
    this.stopStretch();
    const p = clamp01(power);
    this._noise(0.26, { freq: 2200, freqTo: 320, gain: 0.22 + p * 0.18, q: 0.7 });
    this._tone('sawtooth', 420 + p * 260, 90, 0.24, 0.1, { filterFreq: 1400 });
    // little feather fluff
    this._noise(0.16, { freq: 5200, gain: 0.05, q: 0.5, delay: 0.03 });
  }

  whoosh(speed01) {
    if (!this.ready || !this._voice()) return;
    this._noise(0.34, { freq: 500 + speed01 * 900, freqTo: 2400, gain: 0.05 + speed01 * 0.09, q: 0.6 });
  }

  /* ---------------- bird voices ---------------- */

  squawk(birdId) {
    if (!this.ready || !this._voice()) return;
    const preset = {
      red:     [520, 780, 0.22, 'square'],
      chuck:   [700, 1150, 0.16, 'square'],
      bomb:    [300, 420, 0.3, 'sawtooth'],
      blues:   [900, 1500, 0.14, 'triangle'],
      silver:  [620, 900, 0.24, 'triangle'],
      matilda: [440, 700, 0.28, 'square'],
      terence: [170, 240, 0.42, 'sawtooth'],
    }[birdId] || [520, 780, 0.22, 'square'];
    this._tone(preset[3], preset[0], preset[1], preset[2], 0.09, { filterFreq: 2400 });
    this._tone(preset[3], preset[0] * 1.5, preset[1] * 0.8, preset[2] * 0.7, 0.05, { delay: 0.04, filterFreq: 1800 });
  }

  /* ---------------- abilities ---------------- */

  ability(id) {
    if (!this.ready) return;
    switch (id) {
      case 'force':
        if (!this._voice()) return;
        this._noise(0.4, { freq: 1800, freqTo: 180, gain: 0.3, q: 0.6 });
        this._tone('sine', 300, 60, 0.45, 0.22);
        break;
      case 'dash':
        if (!this._voice()) return;
        this._noise(0.42, { freq: 400, freqTo: 4200, gain: 0.22, q: 0.8 });
        this._tone('sawtooth', 300, 1400, 0.3, 0.1, { filterFreq: 3000 });
        break;
      case 'split':
        if (!this._voice()) return;
        for (let i = 0; i < 3; i++) this._tone('triangle', 900 + i * 260, 1500 + i * 300, 0.12, 0.1, { delay: i * 0.045 });
        this._noise(0.2, { freq: 3600, gain: 0.1, q: 0.6 });
        break;
      case 'dive':
        if (!this._voice()) return;
        this._tone('sine', 900, 180, 0.5, 0.16);
        this._noise(0.5, { freq: 2600, freqTo: 300, gain: 0.16, q: 0.7 });
        break;
      case 'egg':
        if (!this._voice()) return;
        this._tone('sine', 700, 240, 0.2, 0.14);
        this._noise(0.16, { freq: 1200, gain: 0.08 });
        break;
      default: break;
    }
  }

  /* ---------------- impacts & destruction ---------------- */

  impact(material, force01) {
    if (!this.ready) return;
    const f = clamp01(force01);
    if (f < 0.04) return;
    if (!this._voice()) return;
    const preset = {
      wood:  { freq: 320, q: 3.2, dur: 0.14, type: 'bandpass', tone: [180, 90, 'triangle'] },
      stone: { freq: 220, q: 2.2, dur: 0.18, type: 'lowpass', tone: [120, 60, 'square'] },
      glass: { freq: 4200, q: 1.4, dur: 0.14, type: 'highpass', tone: [2600, 1600, 'sine'] },
      ice:   { freq: 3400, q: 1.8, dur: 0.16, type: 'highpass', tone: [2000, 1200, 'sine'] },
      tnt:   { freq: 260, q: 1.2, dur: 0.12, type: 'bandpass', tone: [140, 70, 'square'] },
      pig:   { freq: 700, q: 2.0, dur: 0.16, type: 'bandpass', tone: [420, 220, 'sawtooth'] },
      ground:{ freq: 150, q: 0.9, dur: 0.2, type: 'lowpass', tone: [90, 45, 'sine'] },
      metal: { freq: 1800, q: 4.0, dur: 0.22, type: 'bandpass', tone: [900, 500, 'sine'] },
    }[material] || { freq: 400, q: 1.4, dur: 0.14, type: 'bandpass', tone: [200, 100, 'triangle'] };

    this._noise(preset.dur + f * 0.12, {
      freq: preset.freq, q: preset.q, type: preset.type,
      gain: 0.05 + f * 0.34,
    });
    this._tone(preset.tone[2], preset.tone[0] * (0.85 + f * 0.4), preset.tone[1], preset.dur + 0.06,
      0.03 + f * 0.16, { filterFreq: 1600 });
  }

  breakBlock(material, size = 1) {
    if (!this.ready) return;
    if (material === 'glass' || material === 'ice') {
      if (!this._voice()) return;
      const n = randInt(5, 8);
      for (let i = 0; i < n; i++) {
        const f = rand(1800, 5200);
        this._tone('sine', f, f * 0.6, rand(0.08, 0.2), 0.05, { delay: i * rand(0.008, 0.03) });
      }
      this._noise(0.32, { freq: 5200, gain: 0.13, q: 0.5, type: 'highpass' });
      return;
    }
    if (material === 'stone') {
      if (!this._voice()) return;
      this._noise(0.34, { freq: 380, freqTo: 140, gain: 0.26 * size, q: 0.9, type: 'lowpass' });
      this._tone('square', 130, 55, 0.26, 0.11 * size);
      return;
    }
    if (material === 'tnt') { return; }
    // wood default
    if (!this._voice()) return;
    this._noise(0.24, { freq: 900, freqTo: 260, gain: 0.2 * size, q: 1.4 });
    this._tone('triangle', 260, 110, 0.2, 0.1 * size, { filterFreq: 1500 });
    for (let i = 0; i < 3; i++) {
      this._noise(0.07, { freq: rand(1200, 2600), gain: 0.05, q: 2, delay: rand(0.02, 0.16) });
    }
  }

  explosion(big = true) {
    if (!this.ready || !this._voice()) return;
    const g = big ? 1 : 0.55;
    this._noise(big ? 0.9 : 0.5, { freq: 1400, freqTo: 60, gain: 0.42 * g, q: 0.4, type: 'lowpass' });
    this._tone('sine', 130 * g + 40, 28, big ? 0.85 : 0.45, 0.42 * g);
    this._tone('sawtooth', 220, 40, 0.3, 0.12 * g, { filterFreq: 700 });
    // crackle tail
    for (let i = 0; i < (big ? 7 : 3); i++) {
      this._noise(rand(0.05, 0.14), { freq: rand(700, 3000), gain: rand(0.02, 0.07) * g, q: 1.2, delay: rand(0.12, 0.6) });
    }
  }

  /* ---------------- pigs ---------------- */

  pigHurt() {
    if (!this.ready || !this._voice()) return;
    const f0 = rand(560, 780);
    this._tone('sawtooth', f0, f0 * 0.55, 0.2, 0.09, { filterFreq: 1600, filterQ: 3 });
    this._noise(0.12, { freq: 1200, gain: 0.05, q: 1.6 });
  }

  pigOink() {
    if (!this.ready || !this._voice()) return;
    const f0 = rand(240, 340);
    this._tone('sawtooth', f0, f0 * 1.35, 0.09, 0.055, { filterFreq: 1200, filterQ: 5 });
    this._tone('sawtooth', f0 * 0.8, f0 * 0.6, 0.11, 0.045, { delay: 0.1, filterFreq: 900, filterQ: 5 });
  }

  pigPop() {
    if (!this.ready || !this._voice()) return;
    const f0 = rand(700, 980);
    this._tone('sawtooth', f0, f0 * 0.22, 0.26, 0.13, { filterFreq: 2200, filterQ: 2 });
    this._noise(0.22, { freq: 900, freqTo: 260, gain: 0.14, q: 1 });
    this._tone('sine', 180, 60, 0.18, 0.08, { delay: 0.02 });
  }

  pigLaugh() {
    if (!this.ready) return;
    for (let i = 0; i < 4; i++) {
      if (!this._voice()) return;
      this._tone('sawtooth', 420 + i * 20, 320, 0.09, 0.05, { delay: i * 0.13, filterFreq: 1500, filterQ: 4 });
    }
  }

  /* ---------------- scoring / progression ---------------- */

  scorePing(pitch = 0) {
    if (!this.ready || !this._voice()) return;
    this._tone('sine', 620 * Math.pow(1.12, pitch), 620 * Math.pow(1.12, pitch), 0.14, 0.07);
  }

  star(index) {
    if (!this.ready || !this._voice()) return;
    const notes = [784, 988, 1319];
    const f = notes[clamp(index, 0, 2)];
    this._tone('triangle', f, f, 0.5, 0.16);
    this._tone('sine', f * 2, f * 2, 0.36, 0.06, { delay: 0.01 });
    this._noise(0.3, { freq: 6000, gain: 0.05, q: 0.6, type: 'highpass' });
  }

  birdBonus() {
    if (!this.ready || !this._voice()) return;
    this._tone('triangle', 520, 1040, 0.22, 0.12);
    this.squawk(pick(['red', 'chuck', 'blues']));
  }

  levelWin() {
    if (!this.ready) return;
    const seq = [523, 659, 784, 1047, 1319];
    seq.forEach((f, i) => {
      if (!this._voice()) return;
      this._tone('triangle', f, f, 0.42, 0.14, { delay: i * 0.1 });
      this._tone('sine', f * 2, f * 2, 0.24, 0.05, { delay: i * 0.1 + 0.01 });
    });
  }

  levelFail() {
    if (!this.ready) return;
    const seq = [392, 349, 294, 233];
    seq.forEach((f, i) => {
      if (!this._voice()) return;
      this._tone('sawtooth', f, f * 0.98, 0.4, 0.09, { delay: i * 0.16, filterFreq: 900 });
    });
  }

  unlock() {
    if (!this.ready) return;
    const seq = [659, 784, 988, 1319];
    seq.forEach((f, i) => {
      if (!this._voice()) return;
      this._tone('square', f, f, 0.3, 0.09, { delay: i * 0.09, filterFreq: 3000 });
    });
  }

  /* ---------------- ambience ---------------- */

  startAmbience(kind) {
    if (!this.ready) return;
    this.stopAmbience();
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf; src.loop = true;
    const filt = c.createBiquadFilter();
    const g = c.createGain();
    if (kind === 'wind') {
      filt.type = 'bandpass'; filt.frequency.value = 420; filt.Q.value = 0.6;
      g.gain.value = 0.03;
      src.playbackRate.value = 0.4;
    } else if (kind === 'sea') {
      filt.type = 'lowpass'; filt.frequency.value = 520; filt.Q.value = 0.5;
      g.gain.value = 0.05;
      src.playbackRate.value = 0.3;
    } else {
      filt.type = 'lowpass'; filt.frequency.value = 900; filt.Q.value = 0.5;
      g.gain.value = 0.022;
      src.playbackRate.value = 0.5;
    }
    // slow LFO on the filter for a living wind/wave bed
    const lfo = c.createOscillator(); lfo.frequency.value = kind === 'sea' ? 0.14 : 0.08;
    const lfoG = c.createGain(); lfoG.gain.value = kind === 'sea' ? 260 : 130;
    lfo.connect(lfoG); lfoG.connect(filt.frequency);
    src.connect(filt); filt.connect(g); g.connect(this.master);
    src.start(); lfo.start();
    this._amb = { src, lfo, gain: g };
  }

  stopAmbience() {
    const a = this._amb;
    if (!a) return;
    this._amb = null;
    try {
      a.gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.3);
      a.src.stop(this.ctx.currentTime + 1.2);
      a.lfo.stop(this.ctx.currentTime + 1.2);
    } catch (e) { /* ignore */ }
  }

  /* ---------------- music ----------------
     A light, upbeat 4-chord loop: plucked lead, soft bass and
     brushed percussion. Fully scheduled ahead of time so it does
     not wobble when the frame rate dips.
  ---------------------------------------- */

  startMusic() {
    if (!this.ready || this._musicTimer || !this.musicOn) return;
    this._step = 0;
    this._nextNoteTime = this.ctx.currentTime + 0.1;
    this._musicTimer = setInterval(() => this._schedule(), 90);
  }

  stopMusic() {
    if (this._musicTimer) { clearInterval(this._musicTimer); this._musicTimer = null; }
  }

  setMusicEnabled(on) {
    this.musicOn = !!on;
    if (on) this.startMusic(); else this.stopMusic();
  }

  _schedule() {
    if (!this.ready || !this.musicBus) return;
    const spb = 60 / 116 / 2; // eighth notes at 116 bpm
    while (this._nextNoteTime < this.ctx.currentTime + 0.35) {
      this._playStep(this._step, this._nextNoteTime);
      this._nextNoteTime += spb;
      this._step = (this._step + 1) % 64;
    }
  }

  _playStep(step, time) {
    const c = this.ctx;
    const bar = Math.floor(step / 8) % 8;
    const beat = step % 8;

    // Am – F – C – G  (i – VI – III – VII): heroic but cosy
    const roots = [220.0, 174.61, 261.63, 196.0, 220.0, 174.61, 261.63, 196.0];
    const root = roots[bar];
    const third = root * (bar === 0 || bar === 4 ? 6 / 5 : 5 / 4);
    const fifth = root * 3 / 2;

    // bass
    if (beat === 0 || beat === 5) {
      this._mNote('triangle', root / 2, time, beat === 0 ? 0.34 : 0.2, 0.16);
    }
    // plucked arpeggio
    const arp = [root, third, fifth, third * 2, fifth * 2, third * 2, fifth, third];
    const idx = (beat + bar) % arp.length;
    if (beat % 2 === 0 || bar % 2 === 1) {
      this._mNote('triangle', arp[idx], time, 0.18, 0.075);
      if (beat === 3) this._mNote('sine', arp[(idx + 2) % arp.length] * 2, time, 0.14, 0.035);
    }
    // melody only every other bar so it never gets nagging
    if (bar % 2 === 1 && (beat === 0 || beat === 3 || beat === 6)) {
      const mel = [root * 2, third * 2, fifth * 2, root * 3];
      this._mNote('sine', mel[(beat + bar) % mel.length], time, 0.5, 0.06);
    }
    // brushed percussion
    if (beat % 4 === 0) this._mNoise(time, 0.09, 180, 0.1);
    if (beat % 2 === 1) this._mNoise(time, 0.05, 6200, 0.028);
  }

  _mNote(type, freq, time, dur, peak) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(freq, time);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(peak, time + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 3200;
    o.connect(f); f.connect(g); g.connect(this.musicBus);
    o.start(time); o.stop(time + dur + 0.02);
  }

  _mNoise(time, dur, freq, peak) {
    const c = this.ctx;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = c.createBiquadFilter(); f.type = freq > 2000 ? 'highpass' : 'lowpass'; f.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(peak, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    s.connect(f); f.connect(g); g.connect(this.musicBus);
    s.start(time); s.stop(time + dur + 0.02);
  }

  dispose() {
    this.stopMusic();
    this.stopAmbience();
    this.stopStretch();
    if (this.ctx && this.ctx.close) this.ctx.close().catch(() => {});
    this.ctx = null;
    this.ready = false;
  }
}

export const Audio = new AudioSystem();
