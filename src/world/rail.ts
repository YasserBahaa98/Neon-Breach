// The rail: a smooth path the camera rides, measured in metres.
import * as THREE from 'three';

export interface Frame {
  pos: THREE.Vector3;
  /** Horizontal forward (where the camera looks by default). */
  fwd: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  /** Raw path tangent (may climb). */
  tangent: THREE.Vector3;
}

const UP = new THREE.Vector3(0, 1, 0);

export class Rail {
  readonly curve: THREE.CatmullRomCurve3;
  readonly length: number;
  /** Optional override for the default facing (e.g. outward from an elevator). */
  facing?: (s: number, tangent: THREE.Vector3, pos: THREE.Vector3) => THREE.Vector3;

  constructor(points: [number, number, number][]) {
    this.curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
    this.curve.arcLengthDivisions = Math.max(200, points.length * 40);
    this.length = this.curve.getLength();
  }

  point(s: number, target = new THREE.Vector3()) {
    return this.curve.getPointAt(THREE.MathUtils.clamp(s / this.length, 0, 1), target);
  }

  frame(s: number): Frame {
    const u = THREE.MathUtils.clamp(s / this.length, 0, 1);
    const pos = this.curve.getPointAt(u);
    const tangent = this.curve.getTangentAt(u);
    let fwd = this.facing ? this.facing(s, tangent, pos).clone() : tangent.clone();
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-4) fwd = new THREE.Vector3(0, 0, -1);
    fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, UP).normalize();
    return { pos, fwd, right, up: UP.clone(), tangent };
  }

  /** A point in the frame at distance s: x right, y up, z forward (metres). */
  local(s: number, x: number, y: number, z: number, target = new THREE.Vector3()) {
    const f = this.frame(s);
    return target.copy(f.pos).addScaledVector(f.right, x).addScaledVector(f.up, y).addScaledVector(f.fwd, z);
  }

  /** Evenly spaced samples along the rail, for building scenery. */
  *walk(step: number, from = 0, to = this.length): Generator<Frame & { s: number }> {
    for (let s = from; s <= to; s += step) yield { ...this.frame(s), s };
  }
}
