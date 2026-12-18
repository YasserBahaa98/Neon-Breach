// Every gameplay number in one place. Tune here, not in the systems.

export type WeaponId = 'pistol' | 'shotgun' | 'arc';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  /** Rounds per magazine. */
  mag: number;
  /** Spare rounds at the start of a level (Infinity = never runs out). */
  reserve: number;
  /** Most spare rounds you can carry. */
  maxReserve: number;
  /** Seconds between shots. */
  cooldown: number;
  /** Holding the trigger keeps firing. */
  auto: boolean;
  pellets: number;
  /** Cone half-angle in degrees for pellets / bloom. */
  spreadDeg: number;
  damage: number;
  /** Seconds to reload a full magazine. */
  reload: number;
  /** Screen shake added per shot (0..1 trauma). */
  shake: number;
  /** Camera kick in degrees. */
  kick: number;
  color: string;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pistol: { id: 'pistol', name: 'VOLT-9', mag: 10, reserve: Infinity, maxReserve: Infinity, cooldown: 0.11, auto: false, pellets: 1, spreadDeg: 0, damage: 1, reload: 0.85, shake: 0.12, kick: 0.6, color: '#59f3ff' },
  shotgun: { id: 'shotgun', name: 'BREACHER', mag: 6, reserve: 18, maxReserve: 36, cooldown: 0.55, auto: false, pellets: 9, spreadDeg: 4.2, damage: 0.75, reload: 1.25, shake: 0.42, kick: 2.6, color: '#ff9f1c' },
  arc: { id: 'arc', name: 'ARC REPEATER', mag: 32, reserve: 96, maxReserve: 192, cooldown: 0.075, auto: true, pellets: 1, spreadDeg: 0.9, damage: 0.8, reload: 1.1, shake: 0.07, kick: 0.35, color: '#c77dff' },
};

/** The Arc Repeater unlocks when this level is cleared. */
export const ARC_UNLOCK_LEVEL = 'canyon';

export type EnemyKind = 'grunt' | 'armored' | 'dodger' | 'drone';

export interface EnemyDef {
  hp: number;
  /** Body hits deal this fraction of damage (armour). */
  bodyArmor: number;
  points: number;
  /** Seconds between attacks: min, max. */
  fireEvery: [number, number];
  /** Orbs per attack. */
  burst: number;
  orbSpeed: number;
  /** Metres from rail centre line: body hit radius, head radius. */
  bodyR: number;
  headR: number;
  height: number;
  color: string;
  glow: string;
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  grunt: { hp: 1, bodyArmor: 1, points: 100, fireEvery: [2.6, 4.4], burst: 1, orbSpeed: 9, bodyR: 0.42, headR: 0.24, height: 1.8, color: '#1a1030', glow: '#ff2e88' },
  armored: { hp: 7, bodyArmor: 0.45, points: 300, fireEvery: [3.2, 4.6], burst: 3, orbSpeed: 8, bodyR: 0.62, headR: 0.22, height: 2.3, color: '#141a2a', glow: '#ffb000' },
  dodger: { hp: 1, bodyArmor: 1, points: 200, fireEvery: [2.0, 3.2], burst: 1, orbSpeed: 11, bodyR: 0.36, headR: 0.2, height: 1.65, color: '#0c1d20', glow: '#2bff88' },
  drone: { hp: 1, bodyArmor: 1, points: 150, fireEvery: [99, 99], burst: 0, orbSpeed: 0, bodyR: 0.45, headR: 0, height: 0, color: '#10121c', glow: '#59f3ff' },
};

export const PLAYER = {
  maxHp: 6,
  /** Metres the camera slides sideways when leaning. */
  leanDist: 1.25,
  /** Roll in degrees past which a phone tilt counts as a lean (with hysteresis). */
  leanTiltOn: 24,
  leanTiltOff: 15,
  /** An orb closer than this to your head hits you. */
  hitRadius: 0.55,
  /** Invulnerable after a hit, seconds. */
  invuln: 0.9,
  /** Drones that reach this distance explode on you. */
  droneReach: 1.6,
  /** Health restored when a boss arrives ("second wind"), capped at maxHp. */
  bossHeal: 2,
};

export const BOSS = {
  /** Multiplies every boss phase's time between attacks (higher = gentler). */
  cadence: 1.2,
};

export const FEEL = {
  hitStopKill: 0.045,
  hitStopHeadshot: 0.07,
  slowmoHeadshot: { scale: 0.35, time: 0.32 },
  slowmoMulti: { scale: 0.25, time: 0.85 },
  /** Kills within this window count as one multi-kill. */
  multiWindow: 0.35,
  shakeHurt: 0.65,
  aimAssistDeg: 1.6,
};

export const SCORING = {
  /** Seconds after a kill before the combo drops. */
  comboWindow: 3.2,
  headshotMult: 2,
  orbPoints: 30,
  multiKillBonus: 250,
  tiers: [
    { at: 0, mult: 1, label: '', color: '#59f3ff' },
    { at: 4, mult: 1.5, label: 'HOT', color: '#7dffb0' },
    { at: 9, mult: 2, label: 'BLAZING', color: '#ffe14d' },
    { at: 16, mult: 3, label: 'OVERDRIVE', color: '#ff9f1c' },
    { at: 26, mult: 4, label: 'SUPERNOVA', color: '#ff2e88' },
    { at: 40, mult: 5, label: 'NEON GOD', color: '#ffffff' },
  ],
  gradeWeights: { score: 0.6, accuracy: 0.25, health: 0.15 },
  grades: [['S', 0.86], ['A', 0.74], ['B', 0.6], ['C', 0.45], ['D', 0]] as [import('./game/score.ts').Grade, number][],
  /** Par = sum of base points x this (a decent combo run). */
  parFactor: 2.1,
};

export const AIM = {
  /** Degrees of phone turn from centre to the screen's edge at sensitivity 1. */
  halfRangeDeg: 24,
  oneEuroMinCutoff: 1.4,
  oneEuroBeta: 0.9,
};
