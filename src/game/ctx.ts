// What every gameplay system can see: the shared state of one level run.
import type * as THREE from 'three';
import type { Fx } from './fx.ts';
import type { Rail } from '../world/rail.ts';
import type { Palette } from '../levels/types.ts';

export interface Player {
  hp: number;
  /** Camera (head) position in the world. */
  pos: THREE.Vector3;
  /** Rail position under the camera, without lean and sway. */
  railPos: THREE.Vector3;
  fwd: THREE.Vector3;
  right: THREE.Vector3;
  lean: number;
  invuln: number;
  dead: boolean;
}

export interface Hit {
  dist: number;
  point: THREE.Vector3;
  normal: THREE.Vector3;
  part: 'head' | 'body' | 'armor' | 'weak' | 'shell' | 'orb' | 'prop';
  /** Apply damage. Returns points scored and whether it died. */
  apply(damage: number, from: THREE.Vector3): { killed: boolean; points: number; kind: string; color: string };
}

export interface OrbOpts {
  speed?: number;
  color?: string;
  size?: number;
  /** Random miss radius around the player (metres). */
  spread?: number;
  /** Fixed sideways offset of the aim point (fans of shots). */
  offset?: number;
  missile?: boolean;
  hp?: number;
}

export interface Ctx {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  fx: Fx;
  rail: Rail;
  palette: Palette;
  player: Player;
  /** Game time in seconds (slows with slow-mo). */
  time: number;
  /** Rail distance under the camera, and how much of it was carried (moving train, lift). */
  s: number;
  carried: number;
  /** Damage the player (0 if dodged / invulnerable). */
  hurt(amount: number, from: THREE.Vector3, src?: string): void;
  shake(trauma: number): void;
  /** Slow time down: scale (0..1) for t seconds. */
  slowmo(scale: number, t: number): void;
  /** Screen-space crosshair ray. */
  aimRay: THREE.Ray;
  /** Enemy shots spawn through this. */
  fireOrb(from: THREE.Vector3, opts?: OrbOpts): void;
  /** Called when something the player didn't shoot dies (barrel chains) or for points from props. */
  award(points: number, at: THREE.Vector3, label?: string): void;
  sound: typeof import('../audio/audio.ts').audio;
}
