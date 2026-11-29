// Every sound in Skyfall Isles is synthesised here with WebAudio: no files, no downloads.
// Blocks thock, gems chime, gravity whooshes, the void whistles.

import { BLOCKS, LANTERN } from './config.js';

export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noise = null;
    this.muted = false;
    this.lastMine = 0;
  }

  ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.42;
      this.master.connect(this.ctx.destination);
      this.noise = this.makeNoise();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  makeNoise() {
    const ctx = this.ctx;
    const length = Math.floor(ctx.sampleRate * 0.7);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = 0.86 * last + 0.14 * white;
      data[i] = last;
    }
    return buffer;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.42;
  }

  /** A pitched blip with an optional glide and a filtered noise tail. */
  tone({ freq, to = freq, dur = 0.12, type = 'sine', gain = 0.22, attack = 0.005, delay = 0, detune = 0 }) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    osc.detune.value = detune;
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  /** A filtered noise burst, for thocks, whooshes and falls. */
  hiss({ dur = 0.2, freq = 900, q = 1.2, gain = 0.16, sweep = 0, delay = 0, type = 'bandpass' }) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t0);
    if (sweep !== 0) filter.frequency.exponentialRampToValueAtTime(Math.max(60, freq + sweep), t0 + dur);
    filter.Q.value = q;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(env).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  mineTick(blockId) {
    const now = performance.now();
    if (now - this.lastMine < 130) return;
    this.lastMine = now;
    const soft = BLOCKS[blockId]?.soft;
    this.hiss({ dur: soft ? 0.09 : 0.06, freq: soft ? 620 : 1500, q: 2.4, gain: 0.08, sweep: -260 });
    this.tone({ freq: soft ? 150 : 260, to: soft ? 96 : 170, dur: 0.05, type: 'triangle', gain: 0.05 });
  }

  breakBlock(blockId) {
    const soft = BLOCKS[blockId]?.soft;
    const metal = blockId === LANTERN;
    this.hiss({ dur: soft ? 0.26 : 0.18, freq: soft ? 520 : 1100, q: 1, gain: 0.16, sweep: -420 });
    this.tone({ freq: metal ? 880 : soft ? 190 : 300, to: metal ? 1320 : soft ? 110 : 190, dur: 0.16, type: metal ? 'sine' : 'triangle', gain: 0.1 });
  }

  place() {
    this.hiss({ dur: 0.07, freq: 1350, q: 1.4, gain: 0.09, sweep: -500 });
    this.tone({ freq: 420, to: 320, dur: 0.07, type: 'square', gain: 0.05 });
  }

  jump() {
    this.tone({ freq: 330, to: 520, dur: 0.1, type: 'sine', gain: 0.07 });
  }

  land() {
    this.hiss({ dur: 0.1, freq: 420, q: 1, gain: 0.08, sweep: -220 });
  }

  flip() {
    this.hiss({ dur: 0.9, freq: 320, q: 0.7, gain: 0.2, sweep: 2200, type: 'lowpass' });
    this.tone({ freq: 120, to: 700, dur: 0.75, type: 'sawtooth', gain: 0.07, detune: 4 });
    this.tone({ freq: 240, to: 95, dur: 0.9, type: 'sine', gain: 0.09, delay: 0.08 });
  }

  warn(step) {
    this.tone({ freq: 600 + step * 60, dur: 0.12, type: 'square', gain: 0.05 });
  }

  gem() {
    [0, 0.09, 0.18, 0.3].forEach((delay, i) => {
      this.tone({ freq: [660, 880, 1100, 1470][i], dur: 0.35, type: 'sine', gain: 0.12, delay });
    });
    this.hiss({ dur: 0.5, freq: 3200, q: 3, gain: 0.05 });
  }

  zap() {
    this.tone({ freq: 1400, to: 120, dur: 0.28, type: 'sawtooth', gain: 0.14 });
    this.hiss({ dur: 0.3, freq: 2400, q: 0.8, gain: 0.12, sweep: -1800 });
  }

  fall() {
    this.tone({ freq: 900, to: 90, dur: 0.85, type: 'sine', gain: 0.11 });
    this.hiss({ dur: 0.8, freq: 1800, q: 0.6, gain: 0.07, sweep: -1300 });
  }

  win() {
    const notes = [523, 659, 784, 1047, 1319];
    notes.forEach((freq, i) => {
      this.tone({ freq, dur: 0.6, type: 'triangle', gain: 0.13, delay: i * 0.13 });
      this.tone({ freq: freq / 2, dur: 0.7, type: 'sine', gain: 0.07, delay: i * 0.13 });
    });
    this.hiss({ dur: 1.4, freq: 4200, q: 2, gain: 0.04, delay: 0.2 });
  }

  lose() {
    [392, 330, 262, 196].forEach((freq, i) => this.tone({ freq, dur: 0.5, type: 'triangle', gain: 0.11, delay: i * 0.16 }));
  }

  ui() {
    this.tone({ freq: 780, to: 980, dur: 0.07, type: 'sine', gain: 0.05 });
  }
}
