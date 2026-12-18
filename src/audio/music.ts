// Procedural synthwave: each level gets its own tempo, key, chord loop and drum feel.
// Layers fade with intensity (0 = travelling, 1 = firefight, 2 = boss). Gameplay is not
// tied to the beat: this is a backing track, scheduled a little ahead with Web Audio's clock.
import { audio } from './audio.ts';
import { rng } from '../engine/math.ts';

export interface MusicDef {
  bpm: number;
  /** MIDI note of the key's root (e.g. 45 = A2). */
  root: number;
  scale: 'minor' | 'phrygian' | 'dorian' | 'harmonic';
  /** Chord roots as scale degrees (0-based), one per bar. */
  chords: number[];
  drums: 'four' | 'break' | 'half' | 'drive';
  arp: 'up' | 'updown' | 'random' | 'pulse';
  seed: number;
  /** Lead brightness 0..1. */
  bright: number;
}

const SCALES: Record<MusicDef['scale'], number[]> = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  harmonic: [0, 2, 3, 5, 7, 8, 11],
};

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class Music {
  private def?: MusicDef;
  private timer?: ReturnType<typeof setInterval>;
  private step = 0;
  private nextT = 0;
  private bus?: GainNode;
  private delay?: DelayNode;
  private layer = [1, 0, 0]; // pad/arp, drums+bass, lead
  private target = 0;
  private melody: number[] = [];
  playing = false;

  start(def: MusicDef) {
    this.stop();
    const c = audio.ctx;
    if (!c) return;
    this.def = def;
    this.bus = c.createGain();
    this.bus.gain.value = 0;
    this.bus.gain.setTargetAtTime(1, c.currentTime, 0.6);
    this.bus.connect(audio.music);
    // ping-pong-ish delay for the arp and lead
    this.delay = c.createDelay(1);
    this.delay.delayTime.value = (60 / def.bpm) * 0.75;
    const fb = c.createGain();
    fb.gain.value = 0.38;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3000;
    this.delay.connect(lp).connect(fb).connect(this.delay);
    lp.connect(this.bus);
    const r = rng(def.seed);
    this.melody = Array.from({ length: 32 }, () => (r.chance(0.35) ? -1 : r.int(0, 7)));
    this.step = 0;
    this.nextT = c.currentTime + 0.1;
    this.playing = true;
    this.timer = setInterval(() => this.schedule(), 25);
  }

  stop(fade = 0.4) {
    clearInterval(this.timer);
    this.playing = false;
    const c = audio.ctx;
    if (this.bus && c) {
      const b = this.bus;
      b.gain.setTargetAtTime(0, c.currentTime, fade / 3);
      setTimeout(() => b.disconnect(), fade * 1000 + 200);
    }
    this.bus = undefined;
  }

  /** 0 travelling, 1 firefight, 2 boss. Layers crossfade over a couple of bars. */
  intensity(level: number) { this.target = level; }

  private schedule() {
    const c = audio.ctx, d = this.def;
    if (!c || !d || !this.bus) return;
    const stepDur = 60 / d.bpm / 4;
    // ease layers towards the target intensity
    const want = [1, this.target >= 1 ? 1 : 0.0, this.target >= 2 ? 1 : 0];
    for (let i = 0; i < 3; i++) this.layer[i] += (want[i] - this.layer[i]) * 0.02;
    while (this.nextT < c.currentTime + 0.12) {
      this.playStep(this.step, this.nextT, d, stepDur);
      this.nextT += stepDur;
      this.step++;
    }
  }

  private chordNotes(d: MusicDef, bar: number): number[] {
    const sc = SCALES[d.scale];
    const deg = d.chords[bar % d.chords.length];
    const note = (k: number) => d.root + sc[(deg + k) % 7] + 12 * Math.floor((deg + k) / 7);
    return [note(0), note(2), note(4), note(6)];
  }

  private playStep(step: number, t: number, d: MusicDef, sd: number) {
    const bus = this.bus!;
    const s16 = step % 16, bar = Math.floor(step / 16);
    const chord = this.chordNotes(d, bar);
    const [lPad, lDrum, lLead] = this.layer;
    // pad: new chord every bar
    if (s16 === 0) this.pad(bus, t, chord, sd * 16, 0.05 * lPad);
    // arp
    const arpGain = 0.045 * lPad;
    if (d.arp === 'pulse' ? s16 % 2 === 0 : true) {
      let k = 0;
      const i = step % 8;
      if (d.arp === 'up' || d.arp === 'pulse') k = i % 4;
      else if (d.arp === 'updown') k = [0, 1, 2, 3, 2, 1, 0, 1][i];
      else k = (step * 7 + bar * 3) % 4;
      this.pluck(t, mtof(chord[k] + 24 + (i >= 4 && d.arp !== 'pulse' ? 12 : 0)), sd * 1.4, arpGain);
    }
    if (lDrum > 0.02) {
      const g = lDrum;
      const kick = d.drums === 'four' || d.drums === 'drive' ? s16 % 4 === 0 : d.drums === 'half' ? s16 === 0 || s16 === 10 : [0, 6, 10].includes(s16);
      const snare = d.drums === 'half' ? s16 === 8 : s16 === 4 || s16 === 12;
      if (kick) this.kick(bus, t, 0.9 * g);
      if (snare) this.snare(bus, t, 0.45 * g);
      if (s16 % 2 === 1 || d.drums === 'drive') this.hat(bus, t, (s16 % 4 === 2 ? 0.12 : 0.06) * g, s16 % 8 === 6);
      // bass: off-beat driving eighths or sixteenths
      const pat = d.drums === 'drive' ? true : d.drums === 'half' ? s16 % 4 === 2 || s16 % 4 === 3 : s16 % 2 === 0;
      if (pat) this.bass(bus, t, mtof(chord[0] - 12 + (s16 % 8 === 6 ? 12 : 0)), sd * 0.9, 0.22 * g);
    }
    if (lLead > 0.02 && step % 2 === 0) {
      const m = this.melody[(step / 2) % 32];
      if (m >= 0) {
        const sc = SCALES[d.scale];
        const n = d.root + 24 + sc[m % 7] + (m >= 7 ? 12 : 0);
        this.lead(t, mtof(n), sd * 2.2, 0.05 * lLead, d.bright);
      }
    }
  }

  private pad(bus: AudioNode, t: number, notes: number[], dur: number, gain: number) {
    if (gain < 0.002) return;
    const c = audio.ctx!;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(500, t);
    f.frequency.linearRampToValueAtTime(1600, t + dur * 0.5);
    f.frequency.linearRampToValueAtTime(700, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + dur * 0.25);
    g.gain.linearRampToValueAtTime(0.0001, t + dur * 1.05);
    f.connect(g).connect(bus);
    for (const n of notes) for (const det of [-9, 9]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = mtof(n + 12);
      o.detune.value = det;
      o.connect(f);
      o.start(t);
      o.stop(t + dur * 1.1);
    }
  }

  private pluck(t: number, f: number, dur: number, gain: number) {
    if (gain < 0.002) return;
    const c = audio.ctx!;
    const o = c.createOscillator();
    o.type = 'square';
    o.frequency.value = f;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(4000, t);
    lp.frequency.exponentialRampToValueAtTime(400, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp).connect(g);
    g.connect(this.bus!);
    g.connect(this.delay!);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private lead(t: number, f: number, dur: number, gain: number, bright: number) {
    const c = audio.ctx!;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1500 + bright * 3500;
    lp.Q.value = 4;
    for (const det of [-6, 6]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = det;
      o.connect(lp);
      o.start(t);
      o.stop(t + dur + 0.02);
    }
    lp.connect(g);
    g.connect(this.bus!);
    g.connect(this.delay!);
  }

  private bass(bus: AudioNode, t: number, f: number, dur: number, gain: number) {
    const c = audio.ctx!;
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = f;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 6;
    lp.frequency.setValueAtTime(1400, t);
    lp.frequency.exponentialRampToValueAtTime(160, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp).connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private kick(bus: AudioNode, t: number, gain: number) {
    const c = audio.ctx!;
    const o = c.createOscillator();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + 0.35);
  }

  private snare(bus: AudioNode, t: number, gain: number) {
    audio.noiseHit(bus, t, { f0: 1800, q: 0.7, gain, decay: 0.18 });
    audio.tone(bus, t, { wave: 'triangle', f0: 240, f1: 160, gain: gain * 0.6, decay: 0.1 });
  }

  private hat(bus: AudioNode, t: number, gain: number, open: boolean) {
    audio.noiseHit(bus, t, { type: 'highpass', f0: 8000, gain, decay: open ? 0.16 : 0.035 });
  }
}

export const music = new Music();
