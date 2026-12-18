// How a level is described: palette, rail, scenery builder and a hand-authored encounter script.
import type * as THREE from 'three';
import type { EnemyKind } from '../config.ts';
import type { MusicDef } from '../audio/music.ts';
import type { SkyOpts } from '../world/sky.ts';
import type { AmbientKind } from '../world/sky.ts';
import type { World } from '../world/neon.ts';
import type { Rail } from '../world/rail.ts';
import type { Ctx } from '../game/ctx.ts';

export interface Palette {
  fogLow: string;
  fogHigh: string;
  fogDensity: number;
  /** Neon edge colour of the scenery. */
  edge: string;
  edgeStrength: number;
  hemiSky: string;
  hemiGround: string;
  key: string;
  keyIntensity: number;
  keyDir: [number, number, number];
  /** Accent colours for signs, windows and props. */
  accents: string[];
  /** Enemy shot colour. */
  orb: string;
  sky: SkyOpts;
  ambient: AmbientKind;
  ambientColor: string;
}

export type Entry = 'pop' | 'rappel' | 'burst' | 'drop' | 'run' | 'rise' | 'fly';
export type V = [number, number, number];

export interface Spawn {
  kind: EnemyKind | 'barrel' | 'health' | 'ammo';
  /** Position in the frame: x right, y up (from the rail), z forward (metres). */
  at: V;
  entry?: Entry;
  /** Seconds after the wave starts. */
  delay?: number;
  /** Start point for run/fly entries, relative to `at`. */
  from?: V;
  /** Strafe distance for dodgers and drones (metres either side). */
  strafe?: number;
}

export interface Wave {
  spawns: Spawn[];
  /** Start when at most this many enemies of the stop are still alive (default 0). */
  whenLeft?: number;
  /** Extra seconds to wait after the condition holds. */
  delay?: number;
}

export type BossId = 'gunship' | 'locomotive' | 'croupier' | 'warden';

export interface Stop {
  waves: Wave[];
  /** Point the camera turns to, in the stop's frame. */
  look?: V;
  /** Seconds before the survivors withdraw and the rail moves on. */
  timeout?: number;
  boss?: BossId;
  /** Big text when the stop begins. */
  banner?: string;
}

export interface Beat {
  /** Rail distance (metres) to travel to. */
  to: number;
  /** Travel speed in m/s (default the level's). */
  speed?: number;
  /** The rail keeps moving at this speed during the beat and its stop (a train, a lift); `to` and triggers then count along it. */
  carry?: number;
  /** Camera look point while travelling, in the frame of `to`. */
  look?: V;
  /** Enemies that appear while travelling: `trigger` is the rail distance; `at` is in that frame. */
  spawns?: (Spawn & { trigger: number })[];
  /** Named set-piece events at rail distances. */
  events?: { at: number; fx: string }[];
  stop?: Stop;
}

export interface BuildCtx {
  world: World;
  rail: Rail;
  palette: Palette;
  scene: THREE.Scene;
  /** Dynamic objects the level animates itself (trains, roulette wheels). */
  dynamic: THREE.Group;
}

export interface LevelDef {
  id: string;
  index: number;
  name: string;
  tagline: string;
  palette: Palette;
  music: MusicDef;
  rail: V[];
  /** Eye height above the rail. */
  eye: number;
  /** Default travel speed m/s. */
  speed: number;
  /** Ground height under the rail, for bullet impacts (relative to the rail). */
  ground: number;
  build(b: BuildCtx): void;
  beats: Beat[];
  /** Per-frame animation of the level's own objects. */
  update?(ctx: Ctx, dt: number, s: number): void;
  /** Set-piece events. */
  event?(name: string, ctx: Ctx): void;
  /** Override the default facing (e.g. outward from the elevator). */
  facing?: (s: number, tangent: THREE.Vector3, pos: THREE.Vector3) => THREE.Vector3;
}
