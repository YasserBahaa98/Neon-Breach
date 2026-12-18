// OPERATION 04 · ASCENSION — fight through a launch hangar, then ride an open cargo platform
// up an orbital elevator, out of the atmosphere, to the Warden guarding the top.
import * as THREE from 'three';
import { G, M, girder } from './kit.ts';
import { rng } from '../engine/math.ts';
import { GeoBuilder, neonMaterial, shared } from '../world/neon.ts';
import type { LevelDef } from './types.ts';

const CLIMB_FROM = 136;
let platform: THREE.Mesh | undefined;
const LOW = { a: new THREE.Color('#030618'), b: new THREE.Color('#000004') };
const HIGH = { a: new THREE.Color('#0c2058'), b: new THREE.Color('#05030c') };

export const orbital: LevelDef = {
  id: 'orbital',
  index: 3,
  name: 'ASCENSION',
  tagline: 'Ride the orbital elevator to the top. Something is waiting there.',
  eye: 1.7,
  speed: 8,
  ground: 0,
  palette: {
    fogLow: '#030618', fogHigh: '#0c2058', fogDensity: 0.0085,
    edge: '#59f3ff', edgeStrength: 1.3,
    hemiSky: '#6a8aff', hemiGround: '#0a0418', key: '#ffffff', keyIntensity: 1.3, keyDir: [0.5, 0.8, 0.6],
    accents: ['#59f3ff', '#ffffff', '#9b5de5', '#ff2e88'],
    orb: '#ff2e88',
    sky: { zenith: '#000000', sun: '#3a7aff', sunDir: [0, -0.42, 1], sunSize: 0.38, skyline: 'space', skylineColor: '#000', windows: '#fff', stars: 1.6 },
    ambient: 'debris', ambientColor: '#9fc8ff',
  },
  music: { bpm: 132, root: 38, scale: 'harmonic', chords: [0, 5, 3, 4], drums: 'four', arp: 'up', seed: 41, bright: 0.9 },
  rail: [[0, 0, 10], [0, 0, -40], [0, 0, -90], [0, 0.5, -116], [0, 6, -127], [0, 24, -130], [0, 200, -130], [0, 600, -130], [0, 1100, -130]],
  facing: (s, tangent) => (s > CLIMB_FROM ? new THREE.Vector3(0, 0, 1) : tangent),

  build({ world: w, rail, dynamic }) {
    const r = rng(404);
    // hangar: floor, walls with light strips, parked shuttles, crates, cranes
    for (let z = 16; z > -128; z -= 6) {
      w.box(0, -0.3, z, 44, 0.6, 6.1, (z / 6) % 2 ? '#0a0e1e' : '#0d1226', { edges: false });
      w.box(0, 0.02, z, 0.3, 0.04, 4, '#000', { glow: '#59f3ff', glowScale: 1.2, edges: false });
      for (const sd of [-1, 1]) {
        w.box(sd * 22, 9, z, 1, 18, 6.1, '#080b18', { edges: Math.round(z) % 12 === 4 });
        w.box(sd * 21.4, 4, z, 0.1, 0.3, 5, '#000', { glow: '#59f3ff', glowScale: 1.5, edges: false });
        w.box(sd * 21.4, 12, z, 0.1, 0.3, 5, '#000', { glow: '#9b5de5', glowScale: 1.5, edges: false });
      }
      if (Math.round(z) % 12 === 4) w.box(0, 18.5, z, 44, 1, 1, '#10162a', { glow: '#59f3ff', glowScale: 0.3 });
    }
    const shuttle = (x: number, z: number, ry: number) => {
      w.add(G.box, M(x, 2.2, z, 0, ry, 0, 4, 2.6, 12), '#1a2038');
      w.add(G.cone4, M(x + Math.sin(ry) * 7.5, 2.2, z + Math.cos(ry) * 7.5, Math.PI / 2, ry, Math.PI / 4, 2.6, 3, 1.8), '#222a48');
      for (const sd of [-1, 1]) w.add(G.box, M(x + Math.cos(ry) * sd * 4, 1.6, z - Math.sin(ry) * sd * 4, 0, ry, sd * 0.1, 5, 0.3, 4), '#141a30', { glow: '#ff2e88', glowScale: 0.3 });
      w.add(G.box, M(x - Math.sin(ry) * 6, 2.2, z - Math.cos(ry) * 6, 0, ry, 0, 3, 1.6, 0.3), '#000', { glow: '#59f3ff', glowScale: 2.5, edges: false });
    };
    shuttle(-12, -20, 0.3);
    shuttle(13, -58, -0.4);
    shuttle(-13, -95, 0.2);
    for (let i = 0; i < 26; i++) {
      const x = r.chance(0.5) ? r.range(-18, -6) : r.range(6, 18), z = r.range(-120, 10);
      const h = r.int(1, 3);
      for (let k = 0; k < h; k++) w.box(x, 0.8 + k * 1.6, z, 1.6, 1.6, 1.6, r.pick(['#1a1630', '#14203a', '#2a1630']), k === h - 1 && r.chance(0.4) ? { glow: '#ffe14d', glowScale: 0.3 } : {});
    }
    for (const z of [-30, -80]) { girder(w, -18, z, 0, 17, 1.2, '#141a30'); girder(w, 18, z, 0, 17, 1.2, '#141a30'); w.box(0, 16.5, z, 36, 1, 1.2, '#1a2038', { glow: '#ffe14d', glowScale: 0.2 }); }
    // the elevator gate at the end of the hangar
    w.add(G.torus, M(0, 10, -126, 0, 0, 0, 14, 14, 14), '#000', { glow: '#59f3ff', glowScale: 2.4 });
    // the tether and its structure, all the way up
    const top = 1250;
    for (let y = -20; y < top; y += 20) {
      w.add(G.cyl8, M(0, y + 10, -142, 0, 0, 0, 4.2, 20, 4.2), '#0a1024', { edges: false });
      w.add(G.cyl8, M(0, y, -142, 0, 0, 0, 4.4, 0.6, 4.4), '#000', { glow: y % 60 === 0 ? '#ff2e88' : '#59f3ff', glowScale: 1.5 });
      for (const [x, z] of [[-14, -142], [14, -142], [-14, -118], [14, -118]]) w.box(x, y + 10, z, 0.8, 20, 0.8, '#10162a', { edges: y % 40 === 0 });
      if (y % 60 === 0 && y > 20) {
        w.add(G.torus, M(0, y, -130, Math.PI / 2, 0, 0, 19, 19, 19), '#000', { glow: '#59f3ff', glowScale: 1.6 });
        for (const [x, z, ww, dd] of [[0, -142, 30, 1], [0, -118, 30, 1], [-14, -130, 1, 25], [14, -130, 1, 25]] as const) w.box(x, y, z, ww, 0.8, dd, '#151c34');
      }
    }
    // stations on the way up: platforms and lights
    for (const y of [260, 520, 800, 1080]) {
      for (const sd of [-1, 1]) {
        w.box(sd * 28, y, -126, 22, 1.2, 26, '#121830');
        w.box(sd * 28, y + 0.7, -113, 22, 0.2, 0.3, '#000', { glow: '#ffe14d', glowScale: 2, edges: false });
        w.box(sd * 34, y + 4, -134, 8, 7, 8, '#0e1428', { glow: '#59f3ff', glowScale: 0.15 });
        girder(w, sd * 22, -120, y - 40, y, 1.4, '#10162a');
      }
    }
    // debris and satellites drifting out in the void
    for (let i = 0; i < 140; i++) {
      const y = r.range(150, top), a = r.range(-1.2, 1.2), d = r.range(40, 160);
      const x = Math.sin(a) * d, z = -130 + Math.cos(a) * d;
      if (r.chance(0.3)) { w.add(G.box, M(x, y, z, r.range(0, 3), r.range(0, 3), 0, 2, 0.8, 0.8), '#1a2038'); w.add(G.box, M(x, y, z, r.range(0, 3), 0, 0, 7, 0.1, 2), '#0a1a40', { glow: '#2a5aff', glowScale: 0.4 }); }
      else w.add(G.tetra, M(x, y, z, r.range(0, 3), r.range(0, 3), 0, r.range(0.5, 3), r.range(0.5, 3), r.range(0.5, 3)), '#141a30');
    }
    // the platform you ride up on
    const pg = new GeoBuilder();
    pg.add(G.cyl12, M(0, -0.25, 0, 0, 0, 0, 12, 0.5, 12), '#121a32');
    pg.add(G.torus, M(0, 0.05, 0, Math.PI / 2, 0, 0, 11.6, 11.6, 11.6), '#000', { glow: '#59f3ff', glowScale: 2 });
    pg.add(G.torus, M(0, 1.1, 0, Math.PI / 2, 0, 0, 11.8, 11.8, 11.8), '#000', { glow: '#ff2e88', glowScale: 1.4 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; pg.add(G.box, M(Math.cos(a) * 11.8, 0.55, Math.sin(a) * 11.8, 0, 0, 0, 0.15, 1.1, 0.15), '#2a3458'); }
    pg.add(G.box, M(0, -0.2, -9, 0, 0, 0, 6, 0.6, 6), '#1a2240', { glow: '#59f3ff', glowScale: 0.2 });
    platform = new THREE.Mesh(pg.build(), neonMaterial({ edge: '#59f3ff', edgeStrength: 1.2 }));
    dynamic.add(platform);
  },

  update(ctx) {
    if (platform) {
      ctx.rail.point(Math.max(ctx.s, CLIMB_FROM - 4), platform.position);
      platform.position.y -= 0.02;
    }
    // climbing out of the atmosphere: the fog thins and darkens to space
    const k = THREE.MathUtils.smoothstep(ctx.player.pos.y, 40, 700);
    shared.uFogHigh.value.copy(HIGH.a).lerp(HIGH.b, k);
    shared.uFogLow.value.copy(LOW.a).lerp(LOW.b, k);
    shared.uFogDensity.value = 0.0085 * (1 - k) + 0.0032 * k;
  },

  beats: [
    {
      to: 24,
      stop: {
        banner: 'SECURE THE HANGAR',
        waves: [
          { spawns: [{ kind: 'grunt', at: [-6, 0, 14] }, { kind: 'grunt', at: [6, 0, 16], delay: 0.3 }, { kind: 'grunt', at: [0, 0, 22], entry: 'drop', delay: 0.6 }, { kind: 'barrel', at: [-4, 0, 17] }] },
          { whenLeft: 1, spawns: [{ kind: 'dodger', at: [-3, 0, 15], entry: 'run', from: [-12, 0, 2], strafe: 3 }, { kind: 'dodger', at: [3, 0, 17], entry: 'run', from: [12, 0, 2], strafe: 3, delay: 0.3 }, { kind: 'grunt', at: [-8, 0, 22], entry: 'rappel' }, { kind: 'grunt', at: [8, 0, 24], entry: 'rappel', delay: 0.4 }] },
          { spawns: [{ kind: 'armored', at: [0, 0, 24], entry: 'drop' }, { kind: 'armored', at: [-6, 0, 26], entry: 'drop', delay: 1.5 }, { kind: 'health', at: [2, 0, 8] }] },
        ],
      },
    },
    {
      to: 88,
      spawns: [
        { trigger: 40, kind: 'drone', at: [-5, 5, 24], from: [-10, 10, 10] },
        { trigger: 42, kind: 'drone', at: [5, 5, 26], from: [10, 10, 10] },
        { trigger: 60, kind: 'grunt', at: [-6, 0, 24], entry: 'burst' },
        { trigger: 62, kind: 'grunt', at: [6, 0, 26], entry: 'burst' },
      ],
      stop: {
        waves: [
          { spawns: [{ kind: 'grunt', at: [-7, 0, 14], entry: 'rappel' }, { kind: 'grunt', at: [-2, 0, 17], entry: 'rappel', delay: 0.2 }, { kind: 'grunt', at: [3, 0, 18], entry: 'rappel', delay: 0.4 }, { kind: 'grunt', at: [8, 0, 15], entry: 'rappel', delay: 0.6 }, { kind: 'barrel', at: [0, 0, 16] }] },
          { whenLeft: 1, spawns: [{ kind: 'armored', at: [-3, 0, 22], entry: 'run', from: [-14, 0, 0] }, { kind: 'dodger', at: [4, 0, 18], entry: 'pop', strafe: 3 }, { kind: 'drone', at: [0, 6, 22] }, { kind: 'ammo', at: [-2, 0, 8] }] },
          { spawns: [{ kind: 'dodger', at: [-5, 0, 18], entry: 'pop', strafe: 3 }, { kind: 'dodger', at: [5, 0, 20], entry: 'pop', strafe: 3 }, { kind: 'grunt', at: [0, 0, 26], entry: 'drop' }] },
        ],
      },
    },
    { to: CLIMB_FROM - 2, events: [{ at: 120, fx: 'ascend' }] },
    {
      to: CLIMB_FROM + 30, carry: 7, speed: 9,
      spawns: [{ trigger: CLIMB_FROM + 10, kind: 'drone', at: [-6, 6, 18], from: [-20, 2, 10] }, { trigger: CLIMB_FROM + 12, kind: 'drone', at: [6, 6, 18], from: [20, 2, 10] }],
      stop: {
        banner: 'ASCENDING',
        waves: [
          { spawns: [{ kind: 'grunt', at: [-4, 0, 8], entry: 'drop' }, { kind: 'grunt', at: [4, 0, 9], entry: 'drop', delay: 0.3 }, { kind: 'drone', at: [0, 5, 18], delay: 0.6 }] },
          { whenLeft: 1, spawns: [{ kind: 'drone', at: [-8, 3, 14] }, { kind: 'drone', at: [8, 3, 14], delay: 0.2 }, { kind: 'drone', at: [-4, 7, 20], delay: 0.4 }, { kind: 'drone', at: [4, 7, 20], delay: 0.6 }] },
          { spawns: [{ kind: 'armored', at: [0, 0, 9], entry: 'drop' }, { kind: 'dodger', at: [-5, 0, 8], entry: 'drop', strafe: 2 }, { kind: 'health', at: [0, 0, 5] }] },
        ],
      },
    },
    {
      to: CLIMB_FROM + 100, carry: 7, speed: 12,
      spawns: [{ trigger: CLIMB_FROM + 60, kind: 'drone', at: [0, 4, 20], from: [0, 20, 10] }],
      stop: {
        waves: [
          { spawns: [{ kind: 'dodger', at: [-6, 0, 8], entry: 'drop', strafe: 2.5 }, { kind: 'dodger', at: [6, 0, 9], entry: 'drop', strafe: 2.5, delay: 0.3 }, { kind: 'grunt', at: [0, 0, 10], entry: 'rappel' }, { kind: 'barrel', at: [-2, 0, 6] }] },
          { whenLeft: 1, spawns: [{ kind: 'drone', at: [-10, 2, 12] }, { kind: 'drone', at: [10, 2, 12], delay: 0.15 }, { kind: 'drone', at: [-6, 6, 18], delay: 0.3 }, { kind: 'drone', at: [6, 6, 18], delay: 0.45 }, { kind: 'drone', at: [0, 9, 22], delay: 0.6 }] },
          { spawns: [{ kind: 'armored', at: [-4, 0, 9], entry: 'drop' }, { kind: 'armored', at: [4, 0, 9], entry: 'drop', delay: 1 }, { kind: 'ammo', at: [0, 0, 5] }] },
        ],
      },
    },
    {
      to: CLIMB_FROM + 180, carry: 7, speed: 12,
      stop: {
        banner: 'LEAVING THE ATMOSPHERE',
        waves: [
          { spawns: [{ kind: 'grunt', at: [-7, 0, 7], entry: 'rappel' }, { kind: 'grunt', at: [-2, 0, 9], entry: 'rappel', delay: 0.2 }, { kind: 'grunt', at: [3, 0, 9], entry: 'rappel', delay: 0.4 }, { kind: 'grunt', at: [7, 0, 7], entry: 'rappel', delay: 0.6 }] },
          { whenLeft: 2, spawns: [{ kind: 'dodger', at: [0, 0, 9], entry: 'pop', strafe: 3 }, { kind: 'drone', at: [-7, 5, 16] }, { kind: 'drone', at: [7, 5, 16], delay: 0.3 }, { kind: 'health', at: [0, 0, 5] }] },
        ],
      },
    },
    { to: CLIMB_FROM + 200, carry: 4, speed: 10, stop: { boss: 'warden', look: [0, 7, 30], banner: 'THE WARDEN', waves: [{ spawns: [{ kind: 'health', at: [-3, 0, 5], delay: 18 }, { kind: 'ammo', at: [3, 0, 5], delay: 18 }, { kind: 'health', at: [0, 0, 6], delay: 40 }] }] } },
  ],

  event(name, ctx) {
    if (name === 'ascend') { ctx.sound.alarm(); ctx.shake(0.25); }
  },
};
