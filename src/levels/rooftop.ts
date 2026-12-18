// OPERATION 01 · SKYLINE RUN — a rain-soaked neon rooftop chase that ends on a helipad
// with a gunship. Set pieces: a slow-motion leap between towers, lightning, rappelling squads.
import * as THREE from 'three';
import { building, billboard, girder, G, M, railDist2D, railSamples, slab } from './kit.ts';
import { rng } from '../engine/math.ts';
import { shared } from '../world/neon.ts';
import type { LevelDef } from './types.ts';

let flash = 0;
const FOG_HIGH = new THREE.Color('#2a0c4a');
const FOG_LOW = new THREE.Color('#0b0420');
const WHITE = new THREE.Color('#9a8cff');

export const rooftop: LevelDef = {
  id: 'rooftop',
  index: 0,
  name: 'SKYLINE RUN',
  tagline: 'Rain, rooftops and a gunship that wants you dead.',
  eye: 1.7,
  speed: 8,
  ground: 0,
  palette: {
    fogLow: '#0b0420', fogHigh: '#2a0c4a', fogDensity: 0.0105,
    edge: '#ff2e88', edgeStrength: 1.35,
    hemiSky: '#6a4ab0', hemiGround: '#120a1e', key: '#9fd8ff', keyIntensity: 1.1, keyDir: [0.4, 1, 0.3],
    accents: ['#59f3ff', '#ff2e88', '#ffe14d', '#9b5de5', '#2bff88'],
    orb: '#ffe14d',
    sky: { zenith: '#05010f', sun: '#ff5fb0', sunDir: [0.35, 0.16, -1], sunSize: 0.035, skyline: 'city', skylineColor: '#0a0618', windows: '#ff8fd0', stars: 0.4 },
    ambient: 'rain', ambientColor: '#7f9fff',
  },
  music: { bpm: 112, root: 45, scale: 'minor', chords: [0, 5, 2, 6], drums: 'four', arp: 'updown', seed: 11, bright: 0.6 },
  rail: [[0, 40, 0], [0, 40, -40], [2, 40, -80], [5, 40.5, -100], [8, 43.5, -112], [10, 38, -126], [10, 38, -165], [0, 38, -195], [-25, 38, -212], [-60, 38, -220], [-80, 40, -232], [-90, 46, -258], [-92, 46, -300], [-92, 50, -325], [-92, 50, -372]],

  build({ world: w, rail, palette }) {
    const r = rng(101);
    const acc = palette.accents;
    // the rooftops you run on
    building(w, r, 2, -50, 26, 112, 40, 0, acc, { roof: false, signs: false });
    slab(w, -11, 15, 6, -106, 40.02, '#1a1430', '#59f3ff', 0.3);
    building(w, r, 10, -147, 22, 58, 38, 0, acc, { roof: false, signs: false });
    building(w, r, -30, -203, 86, 50, 38, 0, acc, { roof: false, signs: false });
    slab(w, -1, 21, -118, -176, 38.02, '#1a1430', '#ff2e88', 0.3);
    slab(w, -73, 13, -178, -228, 38.02, '#1a1430', '#ff2e88', 0.3);
    building(w, r, -92, -352, 40, 92, 50, 0, acc, { roof: false, signs: false });
    slab(w, -112, -72, -306, -398, 50.02, '#161226', '#ffe14d', 0.3);
    // helipad
    w.add(G.cyl12, M(-92, 50.08, -384, 0, 0, 0, 9, 0.06, 9), '#221a3a');
    w.add(G.torus, M(-92, 50.15, -384, Math.PI / 2, 0, 0, 8.2, 8.2, 8.2), '#000', { glow: '#ffe14d', glowScale: 2.2 });
    w.box(-92, 50.12, -384, 1, 0.05, 6, '#000', { glow: '#ffe14d', glowScale: 2, edges: false });
    w.box(-94.2, 50.12, -384, 0.8, 0.05, 6, '#000', { glow: '#ffe14d', glowScale: 2, edges: false, ry: 0 });
    w.box(-89.8, 50.12, -384, 0.8, 0.05, 6, '#000', { glow: '#ffe14d', glowScale: 2, edges: false });
    // ramp + catwalk floor that follows the rail
    for (let s = 266; s < 322; s += 2.5) {
      const f = rail.frame(s);
      const ry = Math.atan2(f.fwd.x, f.fwd.z);
      w.add(G.box, M(f.pos.x, f.pos.y - 0.15, f.pos.z, -Math.asin(f.tangent.y) * 0.98, ry, 0, 4, 0.3, 2.7), '#1d1834');
      for (const sd of [-1, 1]) {
        const p = f.pos.clone().addScaledVector(f.right, sd * 2);
        w.add(G.box, M(p.x, p.y + 0.6, p.z, 0, ry, 0, 0.08, 1.2, 0.08), '#2a2244');
        w.add(G.box, M(p.x, p.y + 1.15, p.z, -Math.asin(f.tangent.y), ry, 0, 0.06, 0.06, 2.6), '#000', { glow: '#59f3ff', glowScale: 1.6, edges: false });
      }
      if (Math.round(s) % 10 === 6) girder(w, f.pos.x, f.pos.z, 0, f.pos.y - 0.3, 1.6, '#151026');
    }
    // rooftop clutter on the run (kept off the rail line)
    const props: [number, number, number, number][] = [[-7, 40, -20, 0], [11, 40, -36, 1], [-8, 40, -62, 2], [12, 40, -88, 0], [17, 38, -140, 1], [3, 38, -150, 2], [-18, 38, -190, 0], [-50, 38, -200, 1], [-40, 38, -226, 2], [-104, 50, -330, 0], [-80, 50, -350, 1]];
    for (const [x, y, z, k] of props) {
      if (k === 0) { w.box(x, y + 1.2, z, 3.2, 2.4, 2.6, '#1f1a34'); w.add(G.cyl8, M(x, y + 2.5, z, 0, 0, 0, 0.9, 0.3, 0.9), '#2a2444', { glow: '#59f3ff', glowScale: 0.6 }); }
      else if (k === 1) { w.add(G.cyl12, M(x, y + 4, z, 0, 0, 0, 2.2, 3.6, 2.2), '#1a1630'); w.add(G.cone6, M(x, y + 6.4, z, 0, 0, 0, 2.3, 1.2, 2.3), '#221c3c'); for (const a of [0, 2.1, 4.2]) w.box(x + Math.cos(a) * 1.8, y + 1.1, z + Math.sin(a) * 1.8, 0.2, 2.2, 0.2, '#1a1630'); }
      else { w.box(x, y + 1.6, z, 3.6, 3.2, 3.6, '#18142a'); w.box(x, y + 1.3, z + 1.82, 1.4, 2.4, 0.06, '#000', { glow: acc[r.int(0, 3)], glowScale: 0.8, edges: false }); }
    }
    // access huts that enemies burst out of
    for (const [s, x, z] of [[22, 7, 12], [215, -5, 14]] as const) {
      const p = rail.local(s, x, 0, z + 0.8);
      const f = rail.frame(s);
      const ry = Math.atan2(f.fwd.x, f.fwd.z);
      w.add(G.box, M(p.x, p.y + 1.5, p.z, 0, ry, 0, 3, 3, 1.0), '#18142a');
    }
    // billboards and big neon around the run
    billboard(w, -16, 52, -70, 0.5, 16, 7, '#59f3ff', '#ff2e88');
    billboard(w, 30, 50, -150, -0.9, 18, 8, '#ffe14d', '#ff2e88');
    billboard(w, -40, 50, -250, 0.2, 20, 8, '#9b5de5', '#59f3ff');
    billboard(w, -120, 62, -360, 1.2, 18, 8, '#ff2e88', '#ffe14d');
    // the city: towers all around, kept clear of the rail
    const samples = railSamples(rail, 6);
    for (let gx = -230; gx <= 170; gx += 19) {
      for (let gz = 80; gz >= -560; gz -= 19) {
        const x = gx + r.range(-4, 4), z = gz + r.range(-4, 4);
        const bw = r.range(9, 15), bd = r.range(9, 15);
        const d = railDist2D(samples, x, z);
        if (d < 15 + Math.max(bw, bd) / 2) continue;
        const near = d < 60;
        const h = near ? r.range(18, 75) : r.range(25, 110);
        if (!near && r.chance(0.35)) continue;
        building(w, r, x, z, bw, bd, h, 0, acc, { signs: near });
      }
    }
    // streets far below: glowing traffic lines
    for (let z = 60; z > -560; z -= 40) w.box(-30, 0.2, z, 400, 0.1, 0.4, '#000', { glow: '#ff2e88', glowScale: 0.8, edges: false });
    for (let x = -220; x < 180; x += 57) w.box(x, 0.2, -250, 0.4, 0.1, 640, '#000', { glow: '#59f3ff', glowScale: 0.8, edges: false });
  },

  beats: [
    {
      to: 22,
      stop: {
        banner: 'HOSTILES AHEAD',
        waves: [
          { spawns: [{ kind: 'grunt', at: [-4, 0, 15] }, { kind: 'grunt', at: [3, 0, 17], delay: 0.35 }, { kind: 'grunt', at: [7, 0, 21], delay: 0.7 }] },
          { whenLeft: 1, spawns: [{ kind: 'grunt', at: [7, 0, 12], entry: 'burst' }, { kind: 'grunt', at: [-6, 0, 19], entry: 'rappel', delay: 0.4 }, { kind: 'grunt', at: [6, 0, 23], entry: 'rappel', delay: 0.8 }, { kind: 'barrel', at: [-5, 0, 21] }] },
          { spawns: [{ kind: 'dodger', at: [0, 0, 18], entry: 'run', from: [12, 0, 0], strafe: 2.5 }, { kind: 'grunt', at: [-3, 0, 25] }, { kind: 'grunt', at: [5, 0, 26], delay: 0.5 }] },
        ],
      },
    },
    {
      to: 100,
      events: [{ at: 55, fx: 'lightning' }, { at: 98, fx: 'jump' }],
      spawns: [
        { trigger: 40, kind: 'drone', at: [-4, 4, 30], from: [-14, 8, 10] },
        { trigger: 42, kind: 'drone', at: [4, 5, 34], from: [14, 8, 12] },
        { trigger: 78, kind: 'grunt', at: [8, -2, 52] },
        { trigger: 78, kind: 'grunt', at: [3, -2, 58] },
        { trigger: 80, kind: 'grunt', at: [12, -2, 62] },
      ],
    },
    {
      to: 140,
      stop: {
        look: [-2, 1, 20],
        waves: [
          { spawns: [{ kind: 'armored', at: [0, 0, 19], entry: 'drop' }, { kind: 'grunt', at: [-6, 0, 15] }, { kind: 'grunt', at: [6, 0, 17], delay: 0.4 }, { kind: 'barrel', at: [-4.5, 0, 16] }, { kind: 'health', at: [3, 0, 9] }] },
          { whenLeft: 1, spawns: [{ kind: 'dodger', at: [-3, 0, 16], entry: 'run', from: [-10, 0, 2], strafe: 3 }, { kind: 'dodger', at: [4, 0, 20], entry: 'run', from: [10, 0, 2], strafe: 3 }, { kind: 'drone', at: [0, 4, 22] }] },
        ],
      },
    },
    {
      to: 215,
      events: [{ at: 175, fx: 'lightning' }],
      spawns: [
        { trigger: 168, kind: 'grunt', at: [-5, 0, 30], entry: 'rappel' },
        { trigger: 170, kind: 'grunt', at: [3, 0, 34], entry: 'rappel' },
        { trigger: 185, kind: 'drone', at: [2, 4, 26], from: [12, 6, 6] },
      ],
      stop: {
        waves: [
          { spawns: [{ kind: 'grunt', at: [-5, 0, 16] }, { kind: 'grunt', at: [-5, 0, 14], entry: 'burst' }, { kind: 'grunt', at: [5, 0, 18], delay: 0.4 }, { kind: 'dodger', at: [8, 0, 22], strafe: 3 }] },
          { whenLeft: 1, spawns: [{ kind: 'armored', at: [-2, 0, 22], entry: 'run', from: [-14, 0, 4] }, { kind: 'grunt', at: [4, 0, 17], entry: 'rappel' }, { kind: 'grunt', at: [-6, 0, 19], entry: 'rappel', delay: 0.5 }, { kind: 'barrel', at: [1, 0, 20] }] },
          { spawns: [{ kind: 'drone', at: [-4, 4, 20] }, { kind: 'drone', at: [0, 5, 24], delay: 0.3 }, { kind: 'drone', at: [4, 4, 20], delay: 0.6 }, { kind: 'ammo', at: [-2, 0, 8] }] },
        ],
      },
    },
    {
      to: 300,
      speed: 9,
      events: [{ at: 280, fx: 'lightning' }],
      spawns: [
        { trigger: 250, kind: 'drone', at: [-6, 3, 24], from: [-14, 2, -6] },
        { trigger: 252, kind: 'drone', at: [6, 3, 26], from: [14, 2, -6] },
        { trigger: 275, kind: 'grunt', at: [-3, 4, 40], entry: 'rise' },
        { trigger: 275, kind: 'grunt', at: [4, 4, 44], entry: 'rise' },
      ],
      stop: {
        look: [0, 3, 22],
        waves: [
          { spawns: [{ kind: 'grunt', at: [-1, 0, 12], entry: 'rappel' }, { kind: 'grunt', at: [1, 0, 16], entry: 'rappel', delay: 0.3 }, { kind: 'grunt', at: [-5, 4, 26], delay: 0.6 }, { kind: 'grunt', at: [5, 4, 28], delay: 0.9 }] },
          { whenLeft: 1, spawns: [{ kind: 'armored', at: [0, 4, 30], entry: 'drop' }, { kind: 'dodger', at: [-6, 4, 27], strafe: 2.5 }, { kind: 'dodger', at: [6, 4, 29], strafe: 2.5, delay: 0.4 }, { kind: 'ammo', at: [0, 0, 7] }] },
        ],
      },
    },
    {
      to: 368,
      spawns: [{ trigger: 330, kind: 'drone', at: [0, 5, 30], from: [0, 10, 20] }],
      stop: {
        banner: 'SECURE THE HELIPAD',
        waves: [
          { spawns: [{ kind: 'grunt', at: [-8, 0, 14] }, { kind: 'grunt', at: [8, 0, 15], delay: 0.2 }, { kind: 'grunt', at: [-3, 0, 20], entry: 'rappel', delay: 0.5 }, { kind: 'grunt', at: [3, 0, 21], entry: 'rappel', delay: 0.8 }, { kind: 'barrel', at: [-6, 0, 16] }, { kind: 'barrel', at: [6, 0, 17] }] },
          { whenLeft: 1, spawns: [{ kind: 'armored', at: [0, 0, 19], entry: 'drop' }, { kind: 'dodger', at: [-5, 0, 16], entry: 'run', from: [-12, 0, 0] }, { kind: 'dodger', at: [5, 0, 17], entry: 'run', from: [12, 0, 0] }, { kind: 'health', at: [0, 0, 8] }] },
        ],
      },
    },
    { to: 372, stop: { boss: 'gunship', look: [0, 5, 30], waves: [{ spawns: [{ kind: 'health', at: [-3, 0, 7], delay: 14 }, { kind: 'ammo', at: [3, 0, 7], delay: 14 }] }] } },
  ],

  event(name, ctx) {
    if (name === 'lightning') { flash = 1; ctx.sound.thunder(); }
    if (name === 'jump') {
      // a slow-motion leap across the gap
      ctx.slowmo(0.4, 1.3);
      ctx.sound.whoosh();
    }
  },
  update(_ctx, dt) {
    if (flash > 0) {
      flash = Math.max(0, flash - dt * 1.8);
      const f = flash > 0.7 ? 1 : flash > 0.55 ? 0.2 : flash > 0.4 ? 0.8 : flash * 0.6;
      shared.uFogHigh.value.copy(FOG_HIGH).lerp(WHITE, f * 0.8);
      shared.uFogLow.value.copy(FOG_LOW).lerp(WHITE, f * 0.35);
    }
  },
};
