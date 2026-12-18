// Phone orientation -> aim angles. Pure maths, no DOM, so it can be unit-tested.
//
// The phone sends its rotation since the last recenter (q, in the recentered pose's screen axes:
// x right, y up, z towards you) and, from newer controllers, world up in those same axes.
// From those we get yaw (turn about world up), pitch (elevation) and roll (twist about the
// pointing direction), whichever way the phone is held: upright like a camera viewfinder,
// flat like a remote, or anything between.

export type V3 = [number, number, number];
export type Q = [number, number, number, number];

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const clamp1 = (x: number) => Math.max(-1, Math.min(1, x));

/** Rotate vector v by unit quaternion q (q v q*). */
export function rotate(q: Q, v: V3): V3 {
  const [x, y, z, w] = q;
  // t = 2 * cross(q.xyz, v); v' = v + w t + cross(q.xyz, t)
  const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + (y * tz - z * ty), v[1] + w * ty + (z * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)];
}

/** The horizontal "pointing" axis of the recentered pose: the mix of the back of the phone (-z) and its top edge (+y). */
export function pointingAxis(up: V3): V3 {
  const h = (v: V3) => sub(v, scale(up, dot(v, up)));
  const f = add(h([0, 0, -1]), h([0, 1, 0]));
  return len(f) < 1e-3 ? [0, 0, -1] : norm(f);
}

export interface Aim { yaw: number; pitch: number; roll: number }

/**
 * Yaw (+ = right), pitch (+ = up) and roll (+ = clockwise, i.e. leaning right) in radians,
 * relative to the recentered pose. Without `up` (older controller or relay), assumes the
 * phone was held upright at recenter.
 */
export function aimFrom(q: Q, up?: V3): Aim {
  const u: V3 = up && len(up) > 0.5 ? norm(up) : [0, 1, 0];
  const fwd = pointingAxis(u);
  const right = cross(fwd, u);
  const f = rotate(q, fwd);
  const pitch = Math.asin(clamp1(dot(f, u)));
  const yaw = Math.atan2(dot(f, right), dot(f, fwd));
  const r = rotate(q, right);
  const roll = -Math.asin(clamp1(dot(r, u)));
  return { yaw, pitch, roll };
}

/** Wrap an angle to -PI..PI. */
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * One Euro filter (Casiez et al. 2012): heavy smoothing when the hand is still (no jitter),
 * light smoothing when it moves fast (no lag). minCutoff in Hz, beta = speed coefficient.
 */
export class OneEuro {
  private x?: number;
  private dx = 0;
  minCutoff: number;
  beta: number;
  dCutoff: number;
  constructor(minCutoff = 1.2, beta = 0.02, dCutoff = 1.0) {
    this.minCutoff = minCutoff; this.beta = beta; this.dCutoff = dCutoff;
  }
  private static alpha(cutoff: number, dt: number) {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }
  reset(v?: number) { this.x = v; this.dx = 0; }
  filter(v: number, dt: number): number {
    if (this.x === undefined || dt <= 0) { this.x = v; return v; }
    const d = (v - this.x) / dt;
    this.dx += OneEuro.alpha(this.dCutoff, dt) * (d - this.dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += OneEuro.alpha(cutoff, dt) * (v - this.x);
    return this.x;
  }
}

/**
 * Aim angles -> crosshair position in normalised device coordinates (-1..1 is on screen).
 * `halfRangeDeg` is how far you turn the phone to reach the screen's left/right edge at sensitivity 1.
 */
export function aimToNdc(yaw: number, pitch: number, aspect: number, sensitivity: number, halfRangeDeg = 24): [number, number] {
  const rx = (halfRangeDeg * Math.PI) / 180 / Math.max(0.1, sensitivity);
  const ry = rx / aspect;
  return [yaw / rx, pitch / ry];
}
