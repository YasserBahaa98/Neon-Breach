// Procedural sound: every gun, hit, shatter and UI blip is synthesised with Web Audio.
// Layers per gun shot: a click transient, a band-passed crack, a pitched body thump and a
// reverberant tail, each slightly randomised so no two shots sound the same.
import type { WeaponId } from '../config.ts';

export class Audio {
  ctx?: AudioContext;
  master!: GainNode;
  sfx!: GainNode;
  music!: GainNode;
  /** Music goes through this, so slow-mo can muffle it. */
  musicFilter!: BiquadFilterNode;
  private verb!: ConvolverNode;
  private verbSend!: GainNode;
  private noise!: AudioBuffer;
  private vol = { master: 0.9, sfx: 0.9, music: 0.6 };

  /** Create the context. Must be called from a user gesture. */
  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running') void this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.18;
    this.master = c.createGain();
    this.master.connect(comp).connect(c.destination);
    this.sfx = c.createGain();
    this.sfx.connect(this.master);
    this.musicFilter = c.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 20000;
    this.music = c.createGain();
    this.music.connect(this.musicFilter).connect(this.master);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Reverb: exponentially decaying stereo noise impulse.
    this.verb = c.createConvolver();
    const len = c.sampleRate * 1.6;
    const ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const x = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    this.verb.buffer = ir;
    this.verbSend = c.createGain();
    this.verbSend.gain.value = 0.28;
    this.verbSend.connect(this.verb).connect(this.master);
    this.setVolumes(this.vol.master, this.vol.sfx, this.vol.music);
  }

  setVolumes(master: number, sfx: number, music: number) {
    this.vol = { master, sfx, music };
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(master, t, 0.03);
    this.sfx.gain.setTargetAtTime(sfx, t, 0.03);
    this.music.gain.setTargetAtTime(music * 0.55, t, 0.03);
  }

  /** Muffle the music (slow-mo, pause). 0 = clear, 1 = very muffled. */
  muffle(amount: number) {
    if (!this.ctx) return;
    this.musicFilter.frequency.setTargetAtTime(20000 * Math.pow(0.02, amount), this.ctx.currentTime, 0.06);
  }

  get now() { return this.ctx?.currentTime ?? 0; }

  // ---- building blocks -----------------------------------------------------------------------

  private out(pan: number, verb: number): AudioNode {
    const c = this.ctx!;
    const p = c.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(this.sfx);
    if (verb > 0) { const s = c.createGain(); s.gain.value = verb; p.connect(s).connect(this.verbSend); }
    return p;
  }

  private env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  /** A filtered noise burst. */
  noiseHit(dest: AudioNode, t: number, o: { type?: BiquadFilterType; f0: number; f1?: number; q?: number; gain: number; attack?: number; decay: number; rate?: number }) {
    const c = this.ctx!;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = o.rate ?? 1;
    const f = c.createBiquadFilter();
    f.type = o.type ?? 'bandpass';
    f.Q.value = o.q ?? 1;
    f.frequency.setValueAtTime(o.f0, t);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + o.decay);
    const g = c.createGain();
    this.env(g, t, o.gain, o.attack ?? 0.001, o.decay);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random() * 1.5);
    src.stop(t + (o.attack ?? 0.001) + o.decay + 0.05);
  }

  /** A pitched tone sweeping f0 -> f1. */
  tone(dest: AudioNode, t: number, o: { wave?: OscillatorType; f0: number; f1?: number; gain: number; attack?: number; decay: number; detune?: number }) {
    const c = this.ctx!;
    const osc = c.createOscillator();
    osc.type = o.wave ?? 'sine';
    osc.detune.value = o.detune ?? 0;
    osc.frequency.setValueAtTime(o.f0, t);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + (o.attack ?? 0.002) + o.decay);
    const g = c.createGain();
    this.env(g, t, o.gain, o.attack ?? 0.002, o.decay);
    osc.connect(g).connect(dest);
    osc.start(t);
    osc.stop(t + (o.attack ?? 0.002) + o.decay + 0.05);
  }

  private ok() { return this.ctx && this.ctx.state === 'running'; }
  private r(spread = 0.06) { return 1 + (Math.random() * 2 - 1) * spread; }

  // ---- game sounds ---------------------------------------------------------------------------

  gun(id: WeaponId, pan = 0.15) {
    if (!this.ok()) return;
    const t = this.now, o = this.out(pan, 0.5), r = this.r();
    if (id === 'pistol') {
      this.tone(o, t, { wave: 'square', f0: 2400 * r, f1: 900, gain: 0.18, decay: 0.012 });
      this.noiseHit(o, t, { f0: 3800 * r, f1: 1200, q: 0.8, gain: 0.9, decay: 0.07 });
      this.tone(o, t, { f0: 190 * r, f1: 48, gain: 0.95, decay: 0.11 });
      this.noiseHit(o, t + 0.01, { type: 'lowpass', f0: 1400, f1: 300, gain: 0.35, decay: 0.22 });
      this.tone(o, t, { wave: 'sawtooth', f0: 880 * r, f1: 220, gain: 0.08, decay: 0.05 });
    } else if (id === 'shotgun') {
      this.tone(o, t, { wave: 'square', f0: 1800 * r, f1: 500, gain: 0.25, decay: 0.015 });
      this.noiseHit(o, t, { f0: 2400 * r, f1: 500, q: 0.6, gain: 1.2, decay: 0.16 });
      this.tone(o, t, { f0: 130 * r, f1: 34, gain: 1.3, decay: 0.24 });
      this.noiseHit(o, t + 0.01, { type: 'lowpass', f0: 900, f1: 120, gain: 0.7, decay: 0.5 });
      // pump: two clacks
      const p = this.out(pan, 0.15);
      this.noiseHit(p, t + 0.32, { f0: 2600, q: 3, gain: 0.35, decay: 0.03 });
      this.tone(p, t + 0.32, { wave: 'square', f0: 600, f1: 300, gain: 0.08, decay: 0.03 });
      this.noiseHit(p, t + 0.43, { f0: 1900, q: 3, gain: 0.4, decay: 0.035 });
      this.tone(p, t + 0.43, { wave: 'square', f0: 420, f1: 200, gain: 0.08, decay: 0.03 });
    } else {
      this.tone(o, t, { wave: 'sawtooth', f0: 1500 * r, f1: 400, gain: 0.2, decay: 0.04 });
      this.noiseHit(o, t, { f0: 5200 * r, f1: 2000, q: 1.2, gain: 0.55, decay: 0.045 });
      this.tone(o, t, { f0: 240 * r, f1: 70, gain: 0.55, decay: 0.06 });
      this.tone(o, t, { wave: 'square', f0: 3200 * r, f1: 1600, gain: 0.05, decay: 0.03 });
    }
  }

  dry() {
    if (!this.ok()) return;
    const t = this.now, o = this.out(0.2, 0);
    this.noiseHit(o, t, { f0: 3000, q: 4, gain: 0.3, decay: 0.02 });
    this.tone(o, t, { wave: 'square', f0: 900, f1: 600, gain: 0.05, decay: 0.02 });
  }

  reload(id: WeaponId, dur: number) {
    if (!this.ok()) return;
    const t = this.now, o = this.out(0.25, 0.1);
    const clack = (at: number, f: number, g = 0.4) => {
      this.noiseHit(o, t + at, { f0: f, q: 4, gain: g, decay: 0.03 });
      this.tone(o, t + at, { wave: 'square', f0: f / 4, f1: f / 8, gain: 0.07, decay: 0.03 });
    };
    if (id === 'shotgun') {
      for (let i = 0; i < 3; i++) clack(0.12 + i * (dur - 0.4) / 3, 1600 + i * 120, 0.3);
      clack(dur - 0.15, 2600, 0.45); clack(dur - 0.05, 1900, 0.5);
    } else {
      clack(0.05, 2200); // mag out
      this.tone(o, t + 0.1, { f0: 400, f1: 900, gain: 0.05, decay: 0.15, wave: 'triangle' }); // whir
      clack(dur * 0.65, 1700, 0.55); // mag in
      clack(dur - 0.04, 3100, 0.45); // slide
    }
  }

  swap() {
    if (!this.ok()) return;
    const t = this.now, o = this.out(0.2, 0.1);
    this.noiseHit(o, t, { f0: 600, f1: 3000, q: 2, gain: 0.25, decay: 0.12 });
    this.noiseHit(o, t + 0.12, { f0: 2400, q: 4, gain: 0.4, decay: 0.03 });
  }

  hit(head: boolean, armor = false, pan = 0) {
    if (!this.ok()) return;
    const t = this.now, o = this.out(pan, 0.1);
    if (armor) {
      this.tone(o, t, { wave: 'triangle', f0: 1650, f1: 1500, gain: 0.25, decay: 0.12 });
      this.tone(o, t, { wave: 'triangle', f0: 2470, f1: 2300, gain: 0.12, decay: 0.08 });
      this.noiseHit(o, t, { f0: 6000, q: 2, gain: 0.25, decay: 0.03 });
    } else if (head) {
      this.tone(o, t, { f0: 1900, gain: 0.32, decay: 0.16 });
      this.tone(o, t, { f0: 2850, gain: 0.18, decay: 0.12 });
      this.noiseHit(o, t, { f0: 7000, q: 1, gain: 0.3, decay: 0.03 });
    } else {
      this.tone(o, t, { wave: 'square', f0: 1300, f1: 700, gain: 0.08, decay: 0.03 });
      this.noiseHit(o, t, { f0: 4000, q: 1.5, gain: 0.35, decay: 0.04 });
    }
  }

  /** The glassy shatter of a kill. Bigger = more grains and a deeper thump. */
  shatter(pan = 0, big = 1) {
    if (!this.ok()) return;
    const t = this.now, o = this.out(pan, 0.6);
    this.tone(o, t, { f0: 140 / big, f1: 40, gain: 0.7 * big, decay: 0.18 * big });
    this.noiseHit(o, t, { type: 'highpass', f0: 3000, gain: 0.35, decay: 0.12 });
    const n = Math.round(10 * big);
    for (let i = 0; i < n; i++) {
      const at = t + Math.random() * 0.25 * big;
      this.tone(o, at, { wave: 'triangle', f0: 2500 + Math.random() * 4500, gain: 0.05 + Math.random() * 0.05, decay: 0.04 + Math.random() * 0.08 });
    }
  }

  explosion(pan = 0, big = 1) {
    if (!this.ok()) return;
    const t = this.now, o = this.out(pan, 0.7);
    this.tone(o, t, { f0: 90, f1: 26, gain: 1.2 * big, decay: 0.6 * big });
    this.noiseHit(o, t, { type: 'lowpass', f0: 3200, f1: 140, gain: 1.0 * big, decay: 0.9 * big });
    this.noiseHit(o, t, { f0: 1800, f1: 300, q: 0.7, gain: 0.5, decay: 0.3 });
  }

  /** The rising whine before an enemy fires. */
  charge(pan = 0, dur = 0.55) {
    if (!this.ok()) return;
    const t = this.now, o = this.out(pan, 0.3);
    this.tone(o, t, { wave: 'sawtooth', f0: 220, f1: 880, gain: 0.05, attack: dur * 0.8, decay: 0.06 });
    this.tone(o, t, { f0: 440, f1: 1760, gain: 0.05, attack: dur * 0.8, decay: 0.06 });
  }

  enemyShot(pan = 0) {
    if (!this.ok()) return;
    const t = this.now, o = this.out(pan, 0.4);
    this.tone(o, t, { wave: 'square', f0: 900, f1: 180, gain: 0.12, decay: 0.18 });
    this.noiseHit(o, t, { f0: 1200, f1: 400, q: 2, gain: 0.25, decay: 0.15 });
  }

  orbPop(pan = 0) {
    if (!this.ok()) return;
    const t = this.now, o = this.out(pan, 0.3);
    this.tone(o, t, { f0: 1200, f1: 2600, gain: 0.15, decay: 0.08 });
    this.noiseHit(o, t, { f0: 5000, q: 2, gain: 0.2, decay: 0.05 });
  }

  whoosh(pan = 0) {
    if (!this.ok()) return;
    const t = this.now, o = this.out(pan, 0.2);
    this.noiseHit(o, t, { f0: 400, f1: 2400, q: 2.5, gain: 0.35, attack: 0.08, decay: 0.2 });
  }

  hurt() {
    if (!this.ok()) return;
    const t = this.now, o = this.out(0, 0.3);
    this.tone(o, t, { wave: 'sawtooth', f0: 160, f1: 45, gain: 0.6, decay: 0.35 });
    this.noiseHit(o, t, { type: 'lowpass', f0: 1200, f1: 100, gain: 0.8, decay: 0.4 });
    this.tone(o, t + 0.02, { f0: 3400, f1: 3000, gain: 0.06, decay: 0.7 }); // ear ring
  }

  heal() {
    if (!this.ok()) return;
    const t = this.now, o = this.out(0, 0.4);
    [523, 659, 784, 1047].forEach((f, i) => this.tone(o, t + i * 0.06, { wave: 'triangle', f0: f, gain: 0.15, decay: 0.25 }));
  }

  ammo() {
    if (!this.ok()) return;
    const t = this.now, o = this.out(0, 0.3);
    [392, 587, 784].forEach((f, i) => this.tone(o, t + i * 0.05, { wave: 'square', f0: f, gain: 0.06, decay: 0.12 }));
    this.noiseHit(o, t + 0.15, { f0: 2400, q: 4, gain: 0.3, decay: 0.04 });
  }

  /** Combo tick: rises in pitch with the combo. */
  combo(n: number, tierUp: boolean) {
    if (!this.ok()) return;
    const t = this.now, o = this.out(0, 0.35);
    const f = 440 * Math.pow(2, Math.min(n, 36) / 12);
    this.tone(o, t, { wave: 'triangle', f0: f, gain: 0.08, decay: 0.12 });
    if (tierUp) {
      [1, 1.25, 1.5, 2].forEach((m, i) => this.tone(o, t + i * 0.05, { wave: 'sawtooth', f0: f * m * 0.5, gain: 0.07, decay: 0.3 }));
      this.noiseHit(o, t, { f0: 800, f1: 6000, q: 1, gain: 0.25, attack: 0.05, decay: 0.3 });
    }
  }

  slowmo() {
    if (!this.ok()) return;
    const t = this.now, o = this.out(0, 0.8);
    this.tone(o, t, { f0: 300, f1: 60, gain: 0.35, decay: 0.7 });
    this.noiseHit(o, t, { f0: 3000, f1: 200, q: 1.2, gain: 0.25, decay: 0.6 });
  }

  ui(kind: 'move' | 'select' | 'back' | 'start') {
    if (!this.ok()) return;
    const t = this.now, o = this.out(0, 0.25);
    if (kind === 'move') this.tone(o, t, { wave: 'square', f0: 1320, gain: 0.03, decay: 0.03 });
    else if (kind === 'select') { this.tone(o, t, { wave: 'square', f0: 880, gain: 0.05, decay: 0.06 }); this.tone(o, t + 0.05, { wave: 'square', f0: 1760, gain: 0.05, decay: 0.08 }); }
    else if (kind === 'back') this.tone(o, t, { wave: 'square', f0: 660, f1: 330, gain: 0.05, decay: 0.1 });
    else {
      this.noiseHit(o, t, { f0: 300, f1: 6000, q: 1, gain: 0.4, attack: 0.25, decay: 0.3 });
      [220, 330, 440, 660].forEach((f, i) => this.tone(o, t + 0.2 + i * 0.04, { wave: 'sawtooth', f0: f, gain: 0.06, decay: 0.5 }));
    }
  }

  alarm() {
    if (!this.ok()) return;
    const t = this.now, o = this.out(0, 0.5);
    for (let i = 0; i < 3; i++) this.tone(o, t + i * 0.42, { wave: 'sawtooth', f0: 560, f1: 380, gain: 0.12, attack: 0.05, decay: 0.33 });
  }

  /** A slam: walls bursting, heavy landings. */
  slam(pan = 0) {
    if (!this.ok()) return;
    const t = this.now, o = this.out(pan, 0.5);
    this.tone(o, t, { f0: 110, f1: 35, gain: 0.8, decay: 0.3 });
    this.noiseHit(o, t, { type: 'lowpass', f0: 2500, f1: 200, gain: 0.6, decay: 0.35 });
  }

  thunder() {
    if (!this.ok()) return;
    const t = this.now, o = this.out((Math.random() - 0.5) * 0.6, 0.9);
    this.noiseHit(o, t, { type: 'lowpass', f0: 2600, f1: 90, gain: 0.7, decay: 2.2, rate: 0.5 });
    this.tone(o, t, { f0: 70, f1: 30, gain: 0.5, decay: 1.6 });
  }
}

export const audio = new Audio();
