// OPERATION 03 · LUCKY DEEP — a sunken retro-future casino on the sea floor. Slot halls,
// card rooms and a flooded atrium where the house itself comes for you.
import * as THREE from 'three';
import { G, M, slot } from './kit.ts';
import { rng } from '../engine/math.ts';
import { GeoBuilder, neonMaterial } from '../world/neon.ts';
import type { LevelDef } from './types.ts';

let chandeliers: THREE.Mesh[] = [];
let wheel: THREE.Mesh | undefined;

export const casino: LevelDef = {
  id: 'casino',
  index: 2,
  name: 'LUCKY DEEP',
  tagline: 'A drowned casino where the house always wins. Until now.',
  eye: 1.7,
  speed: 7,
  ground: 0,
  palette: {
    fogLow: '#010d14', fogHigh: '#032a33', fogDensity: 0.0175,
    edge: '#ff4fd8', edgeStrength: 1.3,
    hemiSky: '#2bd8d8', hemiGround: '#14061e', key: '#7affea', keyIntensity: 0.9, keyDir: [0.2, 1, 0.4],
    accents: ['#ffe14d', '#2bffd8', '#ff3b5c', '#ff4fd8', '#9b5de5'],
    orb: '#ff3b5c',
    sky: { zenith: '#04464c', sun: '#7affea', sunDir: [0, 1, 0.1], sunSize: 0.2, skyline: 'reef', skylineColor: '#010d14', windows: '#7affea', stars: 0 },
    ambient: 'bubbles', ambientColor: '#7affea',
  },
  music: { bpm: 96, root: 43, scale: 'dorian', chords: [0, 3, 4, 2], drums: 'half', arp: 'random', seed: 37, bright: 0.45 },
  rail: [[0, 0, 10], [0, 0, -30], [2, 0, -70], [18, 0, -95], [50, 0, -108], [80, 0, -120], [95, 0, -150], [96, 0, -190], [92, -4, -215], [80, -4, -245], [55, -4, -268], [30, -4, -280], [10, -4, -284]],

  build({ world: w, rail, dynamic, palette }) {
    const r = rng(303);
    const acc = palette.accents;
    // floor, walls, columns and a broken ceiling that follow the rail
    for (let s = -10; s < rail.length; s += 4) {
      const f = rail.frame(Math.max(0, s));
      const ry = Math.atan2(f.fwd.x, f.fwd.z);
      const p = f.pos.clone().addScaledVector(f.fwd, Math.min(0, s));
      const inAtrium = s > 300;
      const halfW = inAtrium ? 30 : 13;
      w.add(G.box, M(p.x, p.y - 0.25, p.z, 0, ry, 0, halfW * 2, 0.5, 4.2), Math.round(s / 4) % 2 ? '#14061e' : '#1a0828', { edges: false });
      // carpet runner
      w.add(G.box, M(p.x, p.y + 0.02, p.z, 0, ry, 0, 3.2, 0.04, 4.1), '#3a0a24', { edges: false });
      for (const sd of [-1.7, 1.7]) { const q = p.clone().addScaledVector(f.right, sd); w.add(G.box, M(q.x, q.y + 0.05, q.z, 0, ry, 0, 0.08, 0.05, 4.1), '#000', { glow: '#ffe14d', glowScale: 1.3, edges: false }); }
      if (inAtrium) continue;
      for (const sd of [-1, 1]) {
        const q = p.clone().addScaledVector(f.right, sd * halfW);
        w.add(G.box, M(q.x, q.y + 7, q.z, 0, ry, 0, 1, 14, 4.2), '#10061a', { edges: Math.round(s) % 8 === 0 });
        if (Math.round(s) % 16 === 0) {
          const c = p.clone().addScaledVector(f.right, sd * (halfW - 1.5));
          w.add(G.cyl8, M(c.x, c.y + 6, c.z, 0, 0, 0, 0.7, 12, 0.7), '#1c0a2a');
          w.add(G.box, M(c.x, c.y + 11.6, c.z, 0, ry, 0, 2.2, 0.6, 2.2), '#2a0f3a', { glow: '#ff4fd8', glowScale: 0.4 });
          w.add(G.box, M(c.x, c.y + 3, c.z, 0, ry, 0, 0.1, 5, 1.6), '#000', { glow: r.pick(acc), glowScale: 1.6, edges: false });
        }
      }
      if (r.chance(0.6)) w.add(G.box, M(p.x + r.range(-4, 4), p.y + 13, p.z, r.range(-0.3, 0.3), ry, r.range(-0.4, 0.4), halfW * 2 * r.range(0.4, 1), 0.6, 4.2), '#0c0414');
    }
    // lobby: chandeliers, reception, a big sign
    chandeliers = [];
    const chMat = neonMaterial({ edge: '#ffe14d', edgeStrength: 2 });
    const chGeo = (() => {
      const g = new GeoBuilder();
      g.add(G.ico1, M(0, 0, 0, 0, 0, 0, 1.4, 1.0, 1.4), '#2a1a08', { glow: '#ffe14d', glowScale: 0.9 });
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.add(G.oct, M(Math.cos(a) * 2, -0.6, Math.sin(a) * 2, 0, 0, 0, 0.25, 0.6, 0.25), '#2a1a08', { glow: '#fff4c0', glowScale: 2.5 }); }
      g.add(G.torus, M(0, -0.4, 0, Math.PI / 2, 0, 0, 2, 2, 2), '#2a1a08', { glow: '#ffe14d', glowScale: 2 });
      g.add(G.box, M(0, 4, 0, 0, 0, 0, 0.06, 8, 0.06), '#2a1a08');
      return g.build();
    })();
    for (const s of [20, 55, 130, 175, 230]) {
      const p = rail.point(s);
      const m = new THREE.Mesh(chGeo, chMat);
      m.position.set(p.x, p.y + 8.5, p.z);
      dynamic.add(m);
      chandeliers.push(m);
    }
    const sign = rail.local(78, 0, 8, 16);
    w.box(sign.x, sign.y, sign.z, 16, 4, 0.6, '#12041c', { ry: Math.atan2(rail.frame(78).fwd.x, rail.frame(78).fwd.z) });
    for (let i = 0; i < 9; i++) {
      const q = rail.local(78, -6.4 + i * 1.6, 8 + Math.sin(i * 1.3) * 0.3, 15.6);
      w.box(q.x, q.y, q.z, 1.0, 2.4, 0.3, '#000', { glow: i % 3 === 0 ? '#ffe14d' : '#ff4fd8', glowScale: 2.4, edges: false, ry: Math.atan2(rail.frame(78).fwd.x, rail.frame(78).fwd.z), rz: 0.15 });
    }
    for (const [s, x] of [[30, -7], [32, 7]] as const) { const q = rail.local(s, x, 0, 0); w.box(q.x, 0.6, q.z, 2, 1.2, 6, '#2a0f3a', { glow: '#2bffd8', glowScale: 0.3 }); }
    // slot hall: rows of machines facing the aisle
    for (let s = 92; s < 205; s += 2.2) {
      const f = rail.frame(s);
      const ry = Math.atan2(f.fwd.x, f.fwd.z);
      for (const sd of [-1, 1]) for (const row of [6.5, 10]) {
        const q = f.pos.clone().addScaledVector(f.right, sd * row);
        slot(w, q.x, q.y, q.z, ry + (sd > 0 ? -Math.PI / 2 : Math.PI / 2), r.pick(acc), r.pick(acc));
      }
    }
    // card hall: tables, giant cards and dice
    for (let s = 210; s < 300; s += 9) {
      const f = rail.frame(s);
      const ry = Math.atan2(f.fwd.x, f.fwd.z);
      for (const sd of [-1, 1]) {
        const q = f.pos.clone().addScaledVector(f.right, sd * r.range(6, 9));
        w.add(G.cyl12, M(q.x, q.y + 0.5, q.z, 0, 0, 0, 1.8, 1, 1.8), '#06281a', { glow: '#0a4a2a', glowScale: 0.3 });
        w.add(G.torus, M(q.x, q.y + 1.02, q.z, Math.PI / 2, 0, 0, 1.8, 1.8, 1.8), '#000', { glow: '#ffe14d', glowScale: 1.2 });
        for (let c = 0; c < 4; c++) { const a = (c / 4) * Math.PI * 2 + 0.4; w.box(q.x + Math.cos(a) * 2.4, q.y + 0.5, q.z + Math.sin(a) * 2.4, 0.6, 1, 0.6, '#2a0a1a'); }
        if (r.chance(0.5)) {
          const k = f.pos.clone().addScaledVector(f.right, sd * 11);
          w.add(G.box, M(k.x, k.y + 3, k.z, 0, ry + r.range(-0.4, 0.4), sd * 0.15, 3.6, 5.2, 0.15), '#f0e8f0', { glow: '#ffffff', glowScale: 0.1 });
          w.add(G.box, M(k.x, k.y + 3, k.z, 0, ry, 0, 1.2, 1.2, 0.3), '#000', { glow: r.chance(0.5) ? '#ff3b5c' : '#9b5de5', glowScale: 2, edges: false });
        }
      }
      if (r.chance(0.5)) { const d = rail.local(s + 4, r.range(-10, 10), 1.2, 0); w.add(G.box, M(d.x, d.y, d.z, 0.3, r.range(0, 3), 0.2, 2.4, 2.4, 2.4), '#f4f0ff', { glow: '#ffffff', glowScale: 0.15 }); }
    }
    // the atrium: a vast flooded hall with chip towers and a pool
    const atr = new THREE.Vector3(14, -4, -284);
    w.add(G.cyl12, M(atr.x, atr.y - 0.2, atr.z, 0, 0, 0, 32, 0.4, 32), '#0e0418', { edges: false });
    w.add(G.cyl12, M(atr.x - 4, atr.y - 0.1, atr.z, 0, 0, 0, 11, 0.3, 11), '#022a36', { glow: '#2bffd8', glowScale: 0.35 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const x = atr.x + Math.cos(a) * 31, z = atr.z + Math.sin(a) * 31;
      w.add(G.cyl8, M(x, atr.y + 10, z, 0, 0, 0, 1.4, 20, 1.4), '#1c0a2a');
      w.add(G.box, M(x, atr.y + 20.5, z, 0, -a, 0, 6, 1, 3), '#2a0f3a', { glow: '#ff4fd8', glowScale: 0.6 });
      if (i % 2 === 0) for (let k = 0; k < r.int(4, 9); k++) w.add(G.cyl12, M(x * 0.82 + atr.x * 0.18, atr.y + 0.3 + k * 0.6, z * 0.82 + atr.z * 0.18, 0, 0, 0, 1.6, 0.5, 1.6), k % 2 ? '#3a0a14' : '#0a1a3a', { glow: k % 2 ? '#ff3b5c' : '#2bffd8', glowScale: 0.4 });
    }
    w.add(G.torus, M(atr.x, atr.y + 22, atr.z, Math.PI / 2, 0, 0, 31, 31, 31), '#000', { glow: '#ffe14d', glowScale: 2 });
    // a giant spinning wheel set into the floor of the atrium
    const wg = new GeoBuilder();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      wg.add(G.box, M(Math.cos(a) * 9, 0, Math.sin(a) * 9, 0, -a, 0, 2.8, 0.25, 3.0), i % 2 ? '#3a0a14' : '#0a0a14', { glow: i % 2 ? '#ff3b5c' : '#ffe14d', glowScale: 0.5 });
    }
    wg.add(G.torus, M(0, 0.15, 0, Math.PI / 2, 0, 0, 10.6, 10.6, 10.6), '#000', { glow: '#ffe14d', glowScale: 2 });
    wg.add(G.cone6, M(0, 1.2, 0, 0, 0, 0, 2.5, 2.4, 2.5), '#2a1a08', { glow: '#ffe14d', glowScale: 0.6 });
    wheel = new THREE.Mesh(wg.build(), neonMaterial({ edge: '#ffe14d', edgeStrength: 1.6 }));
    wheel.position.set(atr.x - 4, atr.y + 0.05, atr.z);
    dynamic.add(wheel);
    // kelp and coral clinging to the ruins
    for (let i = 0; i < 160; i++) {
      const s = r.range(0, rail.length);
      const f = rail.frame(s);
      const side = r.chance(0.5) ? -1 : 1;
      const q = f.pos.clone().addScaledVector(f.right, side * r.range(11, 13));
      const h = r.range(2, 6);
      w.add(G.cone4, M(q.x, q.y + h / 2, q.z, r.range(-0.2, 0.2), r.range(0, 3), r.range(-0.2, 0.2), 0.35, h, 0.35), '#05221a', { glow: '#2bffd8', glowScale: 0.25 });
    }
  },

  update(ctx, dt) {
    for (let i = 0; i < chandeliers.length; i++) chandeliers[i].rotation.y += dt * 0.15 * (i % 2 ? 1 : -1);
    for (let i = 0; i < chandeliers.length; i++) chandeliers[i].position.y += Math.sin(ctx.time * 0.8 + i) * dt * 0.08;
    if (wheel) wheel.rotation.y += dt * 0.5;
  },

  beats: [
    {
      to: 26,
      stop: {
        banner: 'THE HOUSE IS OPEN',
        waves: [
          { spawns: [{ kind: 'grunt', at: [-4, 0, 14], entry: 'rise' }, { kind: 'grunt', at: [4, 0, 16], entry: 'rise', delay: 0.3 }, { kind: 'grunt', at: [0, 0, 22], delay: 0.6 }] },
          { whenLeft: 1, spawns: [{ kind: 'dodger', at: [-3, 0, 15], entry: 'run', from: [-9, 0, 0], strafe: 3 }, { kind: 'dodger', at: [3, 0, 17], entry: 'run', from: [9, 0, 0], strafe: 3, delay: 0.3 }, { kind: 'grunt', at: [-7, 0, 22], entry: 'drop' }, { kind: 'grunt', at: [7, 0, 23], entry: 'drop', delay: 0.4 }] },
          { spawns: [{ kind: 'armored', at: [0, 0, 22], entry: 'rise' }, { kind: 'barrel', at: [-3, 0, 19] }, { kind: 'barrel', at: [3, 0, 20] }, { kind: 'grunt', at: [-4, 0, 21] }, { kind: 'grunt', at: [4, 0, 22] }] },
        ],
      },
    },
    {
      to: 92,
      spawns: [
        { trigger: 45, kind: 'grunt', at: [-5, 0, 22], entry: 'rise' },
        { trigger: 47, kind: 'grunt', at: [5, 0, 24], entry: 'rise' },
        { trigger: 62, kind: 'drone', at: [0, 5, 22], from: [0, 8, 10] },
        { trigger: 72, kind: 'dodger', at: [0, 0, 20], entry: 'drop', strafe: 3 },
      ],
      stop: {
        look: [2, 1.5, 20],
        waves: [
          { spawns: [{ kind: 'grunt', at: [-3, 0, 14], entry: 'burst' }, { kind: 'grunt', at: [3, 0, 16], entry: 'burst', delay: 0.4 }, { kind: 'grunt', at: [0, 0, 24], entry: 'drop', delay: 0.8 }, { kind: 'health', at: [0, 0, 8] }] },
          { whenLeft: 1, spawns: [{ kind: 'drone', at: [-5, 5, 18] }, { kind: 'drone', at: [5, 5, 18], delay: 0.2 }, { kind: 'drone', at: [0, 7, 24], delay: 0.4 }, { kind: 'armored', at: [0, 0, 26], entry: 'run', from: [8, 0, 4] }] },
        ],
      },
    },
    {
      to: 160,
      events: [{ at: 120, fx: 'jackpot' }],
      spawns: [
        { trigger: 110, kind: 'grunt', at: [-3, 0, 24], entry: 'rise' },
        { trigger: 112, kind: 'grunt', at: [3, 0, 26], entry: 'rise' },
        { trigger: 125, kind: 'dodger', at: [0, 0, 24], entry: 'rise', strafe: 2.5 },
      ],
      stop: {
        banner: 'JACKPOT',
        waves: [
          { spawns: [{ kind: 'grunt', at: [-4, 0, 13], entry: 'rise' }, { kind: 'grunt', at: [4, 0, 14], entry: 'rise', delay: 0.15 }, { kind: 'grunt', at: [-4, 0, 19], entry: 'rise', delay: 0.3 }, { kind: 'grunt', at: [4, 0, 20], entry: 'rise', delay: 0.45 }, { kind: 'barrel', at: [0, 0, 16] }] },
          { whenLeft: 2, spawns: [{ kind: 'dodger', at: [-2, 0, 18], entry: 'drop', strafe: 3 }, { kind: 'dodger', at: [2, 0, 22], entry: 'drop', strafe: 3, delay: 0.3 }, { kind: 'grunt', at: [0, 0, 28], delay: 0.6 }] },
          { spawns: [{ kind: 'armored', at: [-2, 0, 22], entry: 'rise' }, { kind: 'armored', at: [3, 0, 26], entry: 'rise', delay: 1.2 }, { kind: 'ammo', at: [0, 0, 8] }] },
        ],
      },
    },
    {
      to: 240,
      spawns: [
        { trigger: 185, kind: 'drone', at: [-4, 5, 22], from: [-10, 8, -4] },
        { trigger: 187, kind: 'drone', at: [4, 5, 22], from: [10, 8, -4] },
        { trigger: 215, kind: 'grunt', at: [-5, -4, 30], entry: 'pop' },
        { trigger: 216, kind: 'grunt', at: [5, -4, 32], entry: 'pop' },
      ],
      stop: {
        waves: [
          { spawns: [{ kind: 'dodger', at: [-4, 0, 14], entry: 'pop', strafe: 3 }, { kind: 'dodger', at: [4, 0, 15], entry: 'pop', strafe: 3, delay: 0.2 }, { kind: 'grunt', at: [-7, 0, 20], entry: 'rise' }, { kind: 'grunt', at: [7, 0, 21], entry: 'rise' }] },
          { whenLeft: 1, spawns: [{ kind: 'armored', at: [0, 0, 20], entry: 'drop' }, { kind: 'grunt', at: [-3, 0, 25], entry: 'rappel' }, { kind: 'grunt', at: [3, 0, 26], entry: 'rappel', delay: 0.3 }, { kind: 'health', at: [-2, 0, 8] }] },
          { spawns: [{ kind: 'drone', at: [-6, 4, 16] }, { kind: 'drone', at: [6, 4, 16], delay: 0.2 }, { kind: 'drone', at: [-3, 6, 22], delay: 0.4 }, { kind: 'drone', at: [3, 6, 22], delay: 0.6 }] },
        ],
      },
    },
    {
      to: 330,
      spawns: [
        { trigger: 270, kind: 'grunt', at: [-6, 0, 26], entry: 'rise' },
        { trigger: 272, kind: 'grunt', at: [6, 0, 28], entry: 'rise' },
        { trigger: 300, kind: 'dodger', at: [0, 0, 24], entry: 'rise', strafe: 3 },
      ],
      stop: {
        waves: [
          { spawns: [{ kind: 'grunt', at: [-8, 0, 14], entry: 'rise' }, { kind: 'grunt', at: [8, 0, 16], entry: 'rise', delay: 0.2 }, { kind: 'armored', at: [0, 0, 22], entry: 'rise', delay: 0.4 }, { kind: 'barrel', at: [-6, 0, 17] }, { kind: 'barrel', at: [6, 0, 18] }] },
          { whenLeft: 1, spawns: [{ kind: 'dodger', at: [-4, 0, 16], entry: 'pop', strafe: 3 }, { kind: 'dodger', at: [4, 0, 18], entry: 'pop', strafe: 3 }, { kind: 'grunt', at: [0, 0, 26], entry: 'drop' }, { kind: 'ammo', at: [0, 0, 8] }] },
        ],
      },
    },
    { to: 352, stop: { boss: 'croupier', look: [0, 0, 24], banner: 'THE HOUSE WANTS ITS CUT', waves: [{ spawns: [{ kind: 'health', at: [-3, 0, 7], delay: 15 }, { kind: 'ammo', at: [3, 0, 7], delay: 15 }] }] } },
  ],

  event(name, ctx) {
    if (name === 'jackpot') { ctx.sound.alarm(); ctx.shake(0.2); }
  },
};
