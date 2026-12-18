// OPERATION 02 · DUST DEVIL — a desert canyon train heist at dusk. You fight forward car by
// car along a speeding train while the canyon assembles itself ahead of you; raiders climb
// aboard, hover-drones swarm, and an armoured locomotive pulls alongside for the finale.
import * as THREE from 'three';
import { G, M, rock, trainCar } from './kit.ts';
import { GeoBuilder, neonMaterial } from '../world/neon.ts';
import { rng } from '../engine/math.ts';
import type { LevelDef, V } from './types.ts';

const RAIL: V[] = [];
for (let i = 0; i <= 36; i++) {
  const z = -i * 100;
  RAIL.push([Math.sin(i * 0.33) * 38 + Math.sin(i * 0.11) * 60, 0, z]);
}

const CAR_LEN = 12, CAR_GAP = 1.2;
const CARS = 22;
/** Train car offsets along the rail relative to the carried distance (the rear car at -8). */
const carOffset = (i: number) => -8 + i * (CAR_LEN + CAR_GAP);
let train: THREE.Mesh[] = [];
const SPEED = 16;

export const canyon: LevelDef = {
  id: 'canyon',
  index: 1,
  name: 'DUST DEVIL',
  tagline: 'Rob a speeding train through a canyon that builds itself ahead of you.',
  eye: 5.3,
  speed: 6,
  ground: -5.3,
  palette: {
    fogLow: '#1c0710', fogHigh: '#4a1626', fogDensity: 0.0085,
    edge: '#ff9f1c', edgeStrength: 1.2,
    hemiSky: '#ff9a6a', hemiGround: '#2a0c18', key: '#ffb37a', keyIntensity: 1.6, keyDir: [-0.6, 0.35, -1],
    accents: ['#2bffd8', '#ff5a1c', '#ffe14d', '#ff9f1c'],
    orb: '#2bffd8',
    sky: { zenith: '#0b0420', sun: '#ff7a2a', sunDir: [-0.35, 0.06, -1], sunSize: 0.09, skyline: 'mesa', skylineColor: '#1a0610', windows: '#ff9f1c', stars: 0.6 },
    ambient: 'dust', ambientColor: '#ffb070',
  },
  music: { bpm: 124, root: 40, scale: 'phrygian', chords: [0, 1, 0, 6], drums: 'drive', arp: 'pulse', seed: 23, bright: 0.75 },
  rail: RAIL,

  build({ world: w, rail, dynamic }) {
    const r = rng(202);
    const rockCols = ['#2a0e14', '#34121a', '#1e0a10', '#3e1a16'];
    // the track: sleepers and glowing rails, plus a parallel track for the locomotive
    for (let s = 0; s < rail.length; s += 3) {
      const f = rail.frame(s);
      const ry = Math.atan2(f.fwd.x, f.fwd.z);
      for (const off of [0, 9]) {
        const p = f.pos.clone().addScaledVector(f.right, off);
        w.add(G.box, M(p.x, p.y + 0.08, p.z, 0, ry, 0, 3.2, 0.16, 0.5), '#1a0c08', { edges: false });
        if (Math.round(s) % 9 === 0) for (const sd of [-0.75, 0.75]) {
          const q = p.clone().addScaledVector(f.right, sd);
          w.add(G.box, M(q.x, q.y + 0.25, q.z, 0, ry, 0, 0.12, 0.14, 9.2), '#000', { glow: '#ff9f1c', glowScale: 0.9, edges: false });
        }
      }
      // ground strip under the tracks
      if (Math.round(s) % 12 === 0) {
        const p = f.pos.clone().addScaledVector(f.right, 4);
        w.add(G.box, M(p.x, p.y - 0.3, p.z, 0, ry, 0, 70, 0.5, 12.4), r.pick(['#24100c', '#2a1410', '#1e0c0a']), { edges: false });
      }
    }
    // canyon walls: faceted rock stacks both sides, with gaps, arches and a tunnel
    for (let s = 0; s < rail.length; s += 8) {
      const f = rail.frame(s);
      const tunnel = s > 1450 && s < 1620;
      for (const side of [-1, 1]) {
        const dist = (side > 0 ? 30 : 22) + r.range(0, 14) + Math.sin(s * 0.01) * 6;
        const p = f.pos.clone().addScaledVector(f.right, side * dist);
        const h = r.range(12, 40) * (0.6 + 0.4 * Math.abs(Math.sin(s * 0.004)));
        for (let k = 0; k < 2; k++) rock(w, r, p.x + r.range(-4, 4), h * (k / 2) + r.range(0, 4), p.z + r.range(-4, 4), r.range(7, 12) * (1 - k * 0.2), rockCols);
        if (r.chance(0.08)) { // glowing crystal veins
          const q = p.clone().addScaledVector(f.right, -side * 4);
          w.add(G.oct, M(q.x, r.range(2, 10), q.z, r.range(0, 1), r.range(0, 3), 0.3, 0.8, 3, 0.8), '#08201c', { glow: '#2bffd8', glowScale: 1.6 });
        }
      }
      if (tunnel) {
        const ry = Math.atan2(f.fwd.x, f.fwd.z);
        const c = f.pos.clone().addScaledVector(f.right, 4.5);
        w.add(G.box, M(c.x, 14, c.z, 0, ry, 0, 26, 6, 7.4), '#1a0a0c');
        for (const sd of [-1, 1]) { const q = c.clone().addScaledVector(f.right, sd * 11); w.add(G.box, M(q.x, 6, q.z, 0, ry, 0, 4, 12, 7.4), '#1a0a0c'); }
        if (Math.round(s) % 21 === 0) { const q = c.clone(); w.add(G.box, M(q.x, 10.8, q.z, 0, ry, 0, 14, 0.3, 0.4), '#000', { glow: '#2bffd8', glowScale: 2.5, edges: false }); }
      }
    }
    // natural arches over the track
    for (const s of [520, 980, 2100, 2650]) {
      const f = rail.frame(s);
      const c = f.pos.clone().addScaledVector(f.right, 4.5);
      for (let k = 0; k <= 8; k++) {
        const a = (k / 8) * Math.PI;
        const p = c.clone().addScaledVector(f.right, Math.cos(a) * 22).setY(Math.sin(a) * 22);
        rock(w, r, p.x, p.y, p.z, 5.5, rockCols);
      }
    }
    // telegraph poles and mesas further out
    for (let s = 0; s < rail.length; s += 30) {
      const f = rail.frame(s);
      const p = f.pos.clone().addScaledVector(f.right, -6.5);
      w.add(G.cyl6, M(p.x, 4, p.z, 0, 0, 0, 0.15, 8, 0.15), '#140a08');
      w.add(G.box, M(p.x, 7.6, p.z, 0, Math.atan2(f.fwd.x, f.fwd.z), 0, 2.4, 0.15, 0.15), '#140a08');
      w.add(G.ico, M(p.x, 7.8, p.z, 0, 0, 0, 0.12, 0.12, 0.12), '#000', { glow: '#ffe14d', glowScale: 3 });
      if (r.chance(0.6)) {
        const side = r.chance(0.5) ? -1 : 1;
        const q = f.pos.clone().addScaledVector(f.right, side * r.range(90, 180));
        const h = r.range(30, 80), wd = r.range(25, 60);
        w.add(G.cyl6, M(q.x, h / 2, q.z, 0, r.range(0, 3), 0, wd, h, wd * 0.8), r.pick(rockCols));
        w.add(G.cyl6, M(q.x, h + 1, q.z, 0, r.range(0, 3), 0, wd * 1.05, 2, wd * 0.85), '#3e1a16', { glow: '#ff5a1c', glowScale: 0.25 });
      }
    }
    // the train: dynamic cars, positioned every frame
    train = [];
    const mat = neonMaterial({ edge: '#ff9f1c', edgeStrength: 1.4, roughness: 0.6, metalness: 0.4 });
    const kinds: ('box' | 'tank' | 'flat')[] = ['box', 'box', 'tank', 'box', 'flat', 'tank'];
    const geos = new Map<string, THREE.BufferGeometry>();
    for (let i = 0; i < CARS; i++) {
      const k = kinds[i % kinds.length];
      const body = ['#3a1a0e', '#2a1a2a', '#1a2430'][i % 3];
      const key = `${k}:${body}`;
      let geo = geos.get(key);
      if (!geo) {
        const g = new GeoBuilder();
        trainCar(g, 0, CAR_LEN, k, body, i % 2 ? '#2bffd8' : '#ff9f1c');
        if (k === 'flat') g.add(G.box, M(0, 2.3, 0, 0, 0, 0, 2.8, 2.6, CAR_LEN - 1), '#2a1c10', { glow: '#ffe14d', glowScale: 0.2 });
        if (k === 'tank') g.add(G.box, M(0, 3.45, 0, 0, 0, 0, 1.6, 0.1, CAR_LEN - 1.5), '#2a1a12');
        geos.set(key, (geo = g.build()));
      }
      const m = new THREE.Mesh(geo, mat);
      train.push(m);
      dynamic.add(m);
    }
    // a flash of the engine at the very front
    const eng = new GeoBuilder();
    eng.add(G.box, M(0, 2.2, 0, 0, 0, 0, 3.2, 3.6, CAR_LEN), '#2a0e08');
    eng.add(G.cone6, M(0, 1.8, CAR_LEN / 2 + 0.9, Math.PI / 2, 0, 0, 1.7, 1.8, 1.7), '#3a160a');
    eng.add(G.ico, M(0, 3, CAR_LEN / 2 + 1.5, 0, 0, 0, 0.5, 0.5, 0.5), '#000', { glow: '#ffffff', glowScale: 3 });
    const engine = new THREE.Mesh(eng.build(), mat);
    train.push(engine);
    dynamic.add(engine);
  },

  update(ctx) {
    const rail = ctx.rail;
    const t = new THREE.Vector3();
    for (let i = 0; i < train.length; i++) {
      const d = ctx.carried + carOffset(i);
      const m = train[i];
      rail.point(Math.max(0, d), m.position);
      rail.curve.getTangentAt(Math.min(1, Math.max(0, d / rail.length)), t);
      m.position.y += Math.sin(ctx.time * 11 + i) * 0.02;
      m.lookAt(t.add(m.position));
    }
  },

  beats: [
    {
      to: 6, carry: SPEED,
      stop: {
        banner: 'BOARD THE TRAIN',
        waves: [
          { spawns: [{ kind: 'grunt', at: [-2.6, 3.5, 12], entry: 'rise' }, { kind: 'grunt', at: [2.6, 3.5, 15], entry: 'rise', delay: 0.4 }, { kind: 'grunt', at: [0, 3.5, 22], delay: 0.8 }] },
          { whenLeft: 1, spawns: [{ kind: 'drone', at: [-7, 6, 16], from: [-20, 4, -10] }, { kind: 'drone', at: [8, 6, 18], from: [20, 4, -10], delay: 0.3 }, { kind: 'grunt', at: [1, 3.5, 19], entry: 'drop' }] },
          { spawns: [{ kind: 'dodger', at: [0, 3.5, 17], entry: 'drop', strafe: 1.2 }, { kind: 'grunt', at: [-2, 3.5, 27], entry: 'rise' }, { kind: 'grunt', at: [2, 3.5, 29], entry: 'rise', delay: 0.3 }] },
        ],
      },
    },
    {
      to: 45, carry: SPEED,
      spawns: [
        { trigger: 14, kind: 'grunt', at: [0, 3.5, 26] },
        { trigger: 20, kind: 'drone', at: [9, 5, 16], from: [24, 6, -14] },
        { trigger: 24, kind: 'drone', at: [-9, 5, 16], from: [-24, 6, -14] },
      ],
      stop: {
        waves: [
          { spawns: [{ kind: 'armored', at: [0, 3.5, 20], entry: 'drop' }, { kind: 'barrel', at: [-1, 3.5, 14] }, { kind: 'grunt', at: [-2.4, 3.5, 16], entry: 'rise' }, { kind: 'grunt', at: [2.4, 3.5, 17], entry: 'rise' }] },
          { whenLeft: 1, spawns: [{ kind: 'dodger', at: [0, 3.5, 15], entry: 'drop', strafe: 1.3 }, { kind: 'dodger', at: [0, 3.5, 24], entry: 'drop', strafe: 1.3, delay: 0.6 }, { kind: 'health', at: [1, 3.5, 8] }] },
          { spawns: [{ kind: 'drone', at: [-6, 5, 14] }, { kind: 'drone', at: [6, 5, 14], delay: 0.2 }, { kind: 'drone', at: [0, 7, 20], delay: 0.4 }, { kind: 'grunt', at: [0, 3.5, 28], entry: 'rise' }] },
        ],
      },
    },
    {
      to: 95, carry: SPEED,
      spawns: [
        { trigger: 60, kind: 'grunt', at: [-2.5, 3.5, 22], entry: 'rise' },
        { trigger: 62, kind: 'grunt', at: [2.5, 3.5, 24], entry: 'rise' },
        { trigger: 75, kind: 'drone', at: [0, 7, 18], from: [0, 14, -20] },
      ],
      stop: {
        banner: 'RAIDERS INBOUND',
        waves: [
          { spawns: [{ kind: 'drone', at: [-10, 4, 10], from: [-30, 4, -20] }, { kind: 'drone', at: [10, 4, 12], from: [30, 4, -20], delay: 0.3 }, { kind: 'drone', at: [-8, 6, 20], from: [-30, 6, 0], delay: 0.6 }, { kind: 'drone', at: [8, 6, 22], from: [30, 6, 0], delay: 0.9 }] },
          { whenLeft: 1, spawns: [{ kind: 'grunt', at: [0, 3.5, 14], entry: 'drop' }, { kind: 'armored', at: [0, 3.5, 24], entry: 'drop', delay: 0.5 }, { kind: 'barrel', at: [1.2, 3.5, 20] }, { kind: 'barrel', at: [-1.2, 3.5, 21] }, { kind: 'ammo', at: [0, 3.5, 7] }] },
          { spawns: [{ kind: 'dodger', at: [-1, 3.5, 16], entry: 'rise', strafe: 1.2 }, { kind: 'dodger', at: [1, 3.5, 21], entry: 'rise', strafe: 1.2 }, { kind: 'grunt', at: [0, 3.5, 30], entry: 'drop' }] },
        ],
      },
    },
    {
      to: 150, carry: SPEED,
      spawns: [
        { trigger: 110, kind: 'grunt', at: [0, 3.5, 22], entry: 'drop' },
        { trigger: 125, kind: 'drone', at: [-8, 5, 14], from: [-25, 8, 0] },
        { trigger: 128, kind: 'drone', at: [8, 5, 14], from: [25, 8, 0] },
      ],
      stop: {
        waves: [
          { spawns: [{ kind: 'grunt', at: [-2.5, 3.5, 13], entry: 'rise' }, { kind: 'grunt', at: [2.5, 3.5, 15], entry: 'rise', delay: 0.2 }, { kind: 'grunt', at: [-2.5, 3.5, 19], entry: 'rise', delay: 0.4 }, { kind: 'grunt', at: [2.5, 3.5, 21], entry: 'rise', delay: 0.6 }] },
          { whenLeft: 1, spawns: [{ kind: 'armored', at: [0, 3.5, 18], entry: 'drop' }, { kind: 'armored', at: [0, 3.5, 29], entry: 'drop', delay: 1 }, { kind: 'health', at: [0, 3.5, 8] }] },
        ],
      },
    },
    {
      to: 205, carry: SPEED,
      spawns: [{ trigger: 170, kind: 'dodger', at: [0, 3.5, 20], entry: 'drop', strafe: 1.2 }],
      stop: {
        boss: 'locomotive', look: [9, 1, 14],
        banner: 'IT\'S PULLING ALONGSIDE',
        waves: [
          { spawns: [{ kind: 'drone', at: [-6, 5, 12], delay: 10 }, { kind: 'drone', at: [-3, 6, 16], delay: 10.5 }, { kind: 'ammo', at: [0, 3.5, 7], delay: 3 }, { kind: 'health', at: [-1, 3.5, 9], delay: 16 }] },
        ],
      },
    },
  ],
};
