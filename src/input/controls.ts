// One set of controls from two sources: the phone (Wii-Phone) or mouse + keyboard.
// The phone: gyro aims (smoothed with a One Euro filter), Fire button shoots, a flick reloads,
// tilting or the lean buttons dodge, and it buzzes and clicks when you fire and hit.
import { ThreeRemote, type Layout, type Player } from 'remote-three';
import { aimFrom, aimToNdc, OneEuro, wrap, type Q, type V3 } from './aim.ts';
import { AIM, PLAYER } from '../config.ts';
import { save } from '../game/save.ts';
import { clamp } from '../engine/math.ts';

export const SERVER: string = import.meta.env.VITE_SERVER ?? 'wss://wii-phone-server.yasserb9898.workers.dev';
/** The controller page is built from the wii-phone submodule and served next to the game. */
export const CONTROLLER: string = import.meta.env.VITE_CONTROLLER ?? new URL('controller/', location.href).href;

const LAYOUT: Layout = {
  buttons: [
    { b: 'recenter', label: 'RECENTER', x: 2, y: 4, w: 21, h: 26, color: '#2a2440' },
    { b: 'camera', label: 'PAUSE', x: 25, y: 4, w: 16, h: 26, color: '#2a2440' },
    { b: 'drift', label: '◀ LEAN', x: 2, y: 34, w: 19.5, h: 62, color: '#183a52' },
    { b: 'item', label: 'LEAN ▶', x: 22.5, y: 34, w: 19.5, h: 62, color: '#183a52' },
    { b: 'gas', label: 'FIRE', x: 57, y: 4, w: 41, h: 60, color: '#d81b6a' },
    { b: 'brake', label: 'RELOAD', x: 57, y: 67, w: 20, h: 29, color: '#4a3a10' },
    { b: 'action', label: 'SWAP', x: 78, y: 67, w: 20, h: 29, color: '#3a2450' },
  ],
  sounds: {
    'buzz-fire': [{ wave: 'square', f0: 900, f1: 120, ms: 60, gain: 0.35 }, { wave: 'noise', f0: 2500, f1: 400, ms: 70, gain: 0.5 }],
    'buzz-hit': [{ wave: 'sine', f0: 1800, f1: 1700, ms: 70, gain: 0.35 }],
    'buzz-kill': [{ wave: 'triangle', f0: 2400, f1: 900, ms: 140, gain: 0.35 }, { wave: 'noise', f0: 6000, f1: 2000, ms: 120, gain: 0.25 }],
    'buzz-hurt-big': [{ wave: 'sawtooth', f0: 160, f1: 50, ms: 320, gain: 0.5 }],
    reload: [{ wave: 'noise', f0: 2500, f1: 2500, ms: 30, gain: 0.5 }, { wave: 'noise', f0: 1700, f1: 1700, ms: 35, gain: 0.6, delay: 380 }],
    empty: [{ wave: 'square', f0: 700, f1: 600, ms: 30, gain: 0.25 }],
  },
};

export type Source = 'mouse' | 'phone';

export class Controls {
  /** Crosshair in normalised device coordinates (-1..1 on screen; can go past the edge). */
  readonly aim = { x: 0, y: 0 };
  fire = false;
  firePressed = false;
  reloadPressed = false;
  swapPressed = false;
  pausePressed = false;
  /** -1 left, 0 none, 1 right. */
  lean = 0;
  source: Source = 'mouse';
  remote?: ThreeRemote;
  /** Called when a phone joins or leaves. */
  onphone?: (connected: boolean) => void;

  private keys = new Set<string>();
  private mouseDown = false;
  private mouse = { x: 0, y: 0 };
  private fx = new OneEuro(AIM.oneEuroMinCutoff, AIM.oneEuroBeta);
  private fy = new OneEuro(AIM.oneEuroMinCutoff, AIM.oneEuroBeta);
  private offset = { yaw: 0, pitch: 0 };
  private rawAim = { yaw: 0, pitch: 0, roll: 0 };
  private tiltLean = 0;
  private wasIdentity = false;
  private phoneMovedAt = -1e9;
  private mouseMovedAt = 0;

  constructor(readonly canvas: HTMLElement) {
    addEventListener('pointermove', (e) => {
      this.mouse.x = (e.clientX / innerWidth) * 2 - 1;
      this.mouse.y = -((e.clientY / innerHeight) * 2 - 1);
      if (e.pointerType === 'mouse' || e.pointerType === 'pen') { this.mouseMovedAt = performance.now(); this.source = 'mouse'; }
    });
    addEventListener('pointerdown', (e) => {
      if (e.button === 0) { this.mouseDown = true; if (this.canvasTarget(e)) this.firePressed = true; }
      if (e.button === 2) this.reloadPressed = true;
      this.mouse.x = (e.clientX / innerWidth) * 2 - 1;
      this.mouse.y = -((e.clientY / innerHeight) * 2 - 1);
      this.source = 'mouse';
    });
    addEventListener('pointerup', (e) => { if (e.button === 0) this.mouseDown = false; });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', () => { this.swapPressed = true; }, { passive: true });
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'KeyR') this.reloadPressed = true;
      if (e.code === 'KeyQ' || e.code === 'Tab') { this.swapPressed = true; e.preventDefault(); }
      if (e.code === 'Escape' || e.code === 'KeyP') this.pausePressed = true;
      if (e.code === 'Space') { this.firePressed = true; e.preventDefault(); }
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.mouseDown = false; });
  }

  private canvasTarget(e: Event) {
    return e.target === this.canvas || (e.target as HTMLElement)?.closest?.('#hud') != null;
  }

  /** Start listening for phones. One room for the whole session. */
  connectPhone(): ThreeRemote {
    if (this.remote) return this.remote;
    const r = (this.remote = new ThreeRemote({ server: SERVER, controller: CONTROLLER, layout: LAYOUT }));
    r.onjoin = (p) => { if (p.slot === 1) { this.source = 'phone'; this.phoneMovedAt = performance.now(); this.recenter(true); this.onphone?.(true); } };
    r.onleave = (p) => { if (p.slot === 1) this.onphone?.(false); };
    r.onpress = (p, b) => {
      if (p.slot !== 1) return;
      this.source = 'phone';
      this.phoneMovedAt = performance.now();
      if (b === 'gas') this.firePressed = true;
      else if (b === 'brake' || b === 'flick') this.reloadPressed = true;
      else if (b === 'action') this.swapPressed = true;
      else if (b === 'camera') this.pausePressed = true;
    };
    return r;
  }

  get phone(): Player | undefined {
    const p = this.remote?.players[0];
    return p?.connected ? p : undefined;
  }

  /** Make the current phone direction the screen centre. `hard` also forgets the filter state. */
  recenter(hard = false) {
    this.offset.yaw = hard ? 0 : this.rawAim.yaw;
    this.offset.pitch = hard ? 0 : this.rawAim.pitch;
    this.fx.reset(); this.fy.reset();
  }

  /** Play a named phone sound (and buzz, for buzz-* names). */
  buzz(name: string) {
    if (this.phone && this.source === 'phone') this.remote!.sfx(1, name);
  }

  update(dt: number) {
    const s = save.settings;
    const p = this.phone;
    if (p && this.source === 'phone') {
      const q = p.quaternion as Q;
      // The phone's own Recenter button re-zeroes q: drop our offset too.
      const ident = Math.abs(q[3]) > 0.99999;
      if (ident && !this.wasIdentity) this.recenter(true);
      this.wasIdentity = ident;
      const a = aimFrom(q, p.up as V3 | undefined);
      this.rawAim = a;
      const yaw = wrap(a.yaw - this.offset.yaw), pitch = a.pitch - this.offset.pitch;
      const cutoff = 3.2 * Math.pow(0.15, s.smoothing); // smoothing 0 -> 3.2 Hz, 1 -> 0.5 Hz
      this.fx.minCutoff = this.fy.minCutoff = cutoff;
      const fy = this.fx.filter(yaw, dt), fp = this.fy.filter(pitch, dt);
      const [nx, ny] = aimToNdc(fy, fp, innerWidth / innerHeight, s.sensitivity, AIM.halfRangeDeg);
      this.aim.x = clamp(nx, -1.25, 1.25);
      this.aim.y = clamp(ny, -1.25, 1.25);
      this.fire = p.gas || this.keys.has('Space');
      // Tilt to lean, with hysteresis so it doesn't flicker at the threshold.
      const roll = (a.roll * 180) / Math.PI;
      if (s.tiltLean) {
        if (this.tiltLean === 0 && Math.abs(roll) > PLAYER.leanTiltOn) this.tiltLean = Math.sign(roll);
        else if (this.tiltLean !== 0 && Math.abs(roll) < PLAYER.leanTiltOff) this.tiltLean = 0;
      } else this.tiltLean = 0;
      this.lean = p.drift ? -1 : p.item ? 1 : this.tiltLean;
    } else {
      this.aim.x = this.mouse.x;
      this.aim.y = this.mouse.y;
      this.fire = this.mouseDown || this.keys.has('Space');
      const l = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.keys.has('ShiftLeft');
      const r = this.keys.has('KeyD') || this.keys.has('ArrowRight');
      this.lean = l ? -1 : r ? 1 : 0;
    }
  }

  /** Clear the one-frame presses. Call at the end of each frame. */
  endFrame() {
    this.firePressed = this.reloadPressed = this.swapPressed = this.pausePressed = false;
  }

  /** Crosshair in CSS pixels. */
  screen() {
    return { x: ((this.aim.x + 1) / 2) * innerWidth, y: ((1 - this.aim.y) / 2) * innerHeight };
  }

  /** True when the phone was the last thing used and it's connected. */
  get usingPhone() { return this.source === 'phone' && !!this.phone; }
  get idleMs() { return performance.now() - Math.max(this.mouseMovedAt, this.phoneMovedAt); }
}
