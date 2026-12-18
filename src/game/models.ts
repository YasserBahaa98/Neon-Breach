// Low-poly models built in code: enemies, guns, pickups, props. Each part is its own geometry
// so it can be animated; all use the neon material (flat shading + glowing edges).
import * as THREE from 'three';
import { GeoBuilder } from '../world/neon.ts';

const M = GeoBuilder.mat;
const box = new THREE.BoxGeometry(1, 1, 1);
const ico = new THREE.IcosahedronGeometry(1, 0);
const oct = new THREE.OctahedronGeometry(1, 0);
const cyl4 = new THREE.CylinderGeometry(1, 1, 1, 4, 1);
const cyl6 = new THREE.CylinderGeometry(1, 1, 1, 6, 1);
const cyl8 = new THREE.CylinderGeometry(1, 1, 1, 8, 1);
const cone4 = new THREE.ConeGeometry(1, 1, 4, 1);
const tor = new THREE.TorusGeometry(1, 0.08, 4, 16);

export interface HumanoidParts {
  body: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  arm: THREE.BufferGeometry;
  /** Local positions. */
  headY: number;
  shoulder: THREE.Vector3;
  muzzle: THREE.Vector3;
}

const cache = new Map<string, HumanoidParts>();

/** Humanoid enemies. `kind` picks proportions and details. */
export function humanoid(kind: 'grunt' | 'armored' | 'dodger', color: string, glow: string): HumanoidParts {
  const key = `${kind}:${color}:${glow}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const b = new GeoBuilder(), h = new GeoBuilder(), a = new GeoBuilder();
  const dark = new THREE.Color(color), mid = dark.clone().lerp(new THREE.Color('#ffffff'), 0.12);
  let headY = 1.62;
  const shoulder = new THREE.Vector3(0.3, 1.38, 0);
  if (kind === 'grunt') {
    for (const s of [-1, 1]) {
      b.add(box, M(0.13 * s, 0.42, 0, 0, 0, 0, 0.17, 0.84, 0.2), dark);
      b.add(box, M(0.13 * s, 0.05, 0.05, 0, 0, 0, 0.2, 0.1, 0.32), mid);
      b.add(box, M(0.13 * s, 0.5, 0.11, 0, 0, 0, 0.1, 0.12, 0.02), dark, { glow, glowScale: 1 });
    }
    b.add(box, M(0, 0.88, 0, 0, 0, 0, 0.42, 0.16, 0.24), mid);
    b.add(cyl4, M(0, 1.2, 0, 0, Math.PI / 4, 0, 0.36, 0.56, 0.24), dark);
    b.add(box, M(0, 1.22, 0.16, 0, 0, 0, 0.22, 0.05, 0.03), dark, { glow, glowScale: 2 });
    b.add(box, M(-0.3, 1.38, 0, 0, 0, 0.2, 0.18, 0.12, 0.22), mid);
    b.add(box, M(-0.34, 1.12, 0.06, 0.3, 0, 0, 0.1, 0.42, 0.1), dark);
    h.add(ico, M(0, 0, 0, 0, 0, 0, 0.2, 0.22, 0.2), mid);
    h.add(box, M(0, 0.02, 0.16, 0, 0, 0, 0.28, 0.06, 0.06), dark, { glow, glowScale: 3 });
    h.add(box, M(0, 0.2, -0.04, 0, 0, 0, 0.03, 0.14, 0.03), dark, { glow, glowScale: 2 });
  } else if (kind === 'armored') {
    headY = 2.0;
    shoulder.set(0.5, 1.72, 0.05);
    for (const s of [-1, 1]) {
      b.add(box, M(0.2 * s, 0.5, 0, 0, 0, 0, 0.28, 1.0, 0.32), dark);
      b.add(box, M(0.2 * s, 0.55, 0.17, 0, 0, 0, 0.3, 0.4, 0.06), mid);
      b.add(box, M(0.2 * s, 0.06, 0.06, 0, 0, 0, 0.32, 0.12, 0.45), mid);
      b.add(box, M(0.52 * s, 1.75, 0, 0, 0, 0.25 * s, 0.38, 0.26, 0.46), mid, { glow, glowScale: 0.3 });
    }
    b.add(box, M(0, 1.08, 0, 0, 0, 0, 0.64, 0.22, 0.38), mid);
    b.add(cyl4, M(0, 1.5, 0, 0, Math.PI / 4, 0, 0.62, 0.72, 0.42), dark);
    b.add(box, M(0, 1.5, 0.27, 0, 0, 0, 0.6, 0.55, 0.06), mid);
    b.add(box, M(0, 1.52, 0.31, 0, 0, 0, 0.16, 0.16, 0.03), dark, { glow, glowScale: 3 });
    b.add(box, M(-0.55, 1.35, 0.12, 0.2, 0, 0, 0.16, 0.6, 0.16), dark);
    b.add(box, M(-0.62, 1.1, 0.3, 0, 0, 0, 0.08, 0.9, 0.7), mid, { glow, glowScale: 0.4 }); // shield
    h.add(box, M(0, 0, 0, 0, 0, 0, 0.32, 0.3, 0.34), mid);
    h.add(box, M(0, 0.0, 0.18, 0, 0, 0, 0.26, 0.07, 0.04), dark, { glow, glowScale: 3 });
    h.add(cone4, M(0, 0.24, 0, 0, Math.PI / 4, 0, 0.2, 0.16, 0.2), dark);
  } else {
    headY = 1.5;
    shoulder.set(0.26, 1.28, 0.05);
    for (const s of [-1, 1]) {
      b.add(box, M(0.12 * s, 0.38, 0.05, 0.25 * s, 0, 0, 0.13, 0.8, 0.15), dark);
      b.add(box, M(0.12 * s, 0.4, 0.13, 0.25 * s, 0, 0, 0.04, 0.6, 0.02), dark, { glow, glowScale: 2 });
      b.add(cone4, M(0.24 * s, 1.36, -0.12, -0.5, 0, 0.6 * s, 0.1, 0.5, 0.1), mid, { glow, glowScale: 0.6 }); // fins
    }
    b.add(box, M(0, 0.82, 0, 0, 0, 0, 0.34, 0.14, 0.2), mid);
    b.add(cyl4, M(0, 1.12, 0.02, 0.15, Math.PI / 4, 0, 0.3, 0.5, 0.2), dark);
    b.add(box, M(0, 1.14, 0.15, 0.15, 0, 0, 0.04, 0.4, 0.02), dark, { glow, glowScale: 2.5 });
    b.add(box, M(-0.28, 1.0, 0.1, 0.4, 0, 0, 0.08, 0.4, 0.08), dark);
    h.add(oct, M(0, 0, 0, 0, 0, 0, 0.17, 0.22, 0.19), mid);
    h.add(box, M(0, 0.0, 0.13, 0, 0, 0, 0.2, 0.04, 0.06), dark, { glow, glowScale: 3.5 });
  }
  // gun arm: pivot at the shoulder, pointing +z
  a.add(box, M(0, -0.05, 0.12, 0, 0, 0, 0.11, 0.11, 0.42), dark);
  a.add(box, M(0, -0.02, 0.4, 0, 0, 0, 0.09, 0.14, 0.3), mid);
  a.add(box, M(0, -0.02, 0.57, 0, 0, 0, 0.05, 0.05, 0.06), dark, { glow, glowScale: 3 });
  if (kind === 'armored') a.add(cyl6, M(0, -0.02, 0.5, Math.PI / 2, 0, 0, 0.09, 0.5, 0.09), mid);
  const parts = { body: b.build(), head: h.build(), arm: a.build(), headY, shoulder, muzzle: new THREE.Vector3(0, -0.02, kind === 'armored' ? 0.78 : 0.62) };
  cache.set(key, parts);
  return parts;
}

let droneGeo: { body: THREE.BufferGeometry; ring: THREE.BufferGeometry } | undefined;
export function drone(color: string, glow: string) {
  if (droneGeo) return droneGeo;
  const b = new GeoBuilder(), r = new GeoBuilder();
  b.add(oct, M(0, 0, 0, 0, 0, 0, 0.42, 0.32, 0.42), color);
  b.add(ico, M(0, 0, 0.3, 0, 0, 0, 0.12, 0.12, 0.12), color, { glow, glowScale: 3.5 });
  for (const s of [-1, 1]) b.add(box, M(0.5 * s, 0, 0, 0, 0, 0.3 * s, 0.5, 0.04, 0.2), color, { glow, glowScale: 0.6 });
  r.add(tor, M(0, 0, 0, Math.PI / 2, 0, 0, 0.62, 0.62, 0.62), color, { glow, glowScale: 1.5 });
  droneGeo = { body: b.build(), ring: r.build() };
  return droneGeo;
}

export interface GunModel { geo: THREE.BufferGeometry; muzzle: THREE.Vector3 }

/** First-person guns. Local space: barrel along -z, grip down. */
export function gun(id: 'pistol' | 'shotgun' | 'arc', accent: string): GunModel {
  const g = new GeoBuilder();
  const body = '#20223a', dark = '#101120', light = '#3a3d5c';
  if (id === 'pistol') {
    g.add(box, M(0, 0.02, -0.12, 0, 0, 0, 0.06, 0.07, 0.3), light);
    g.add(box, M(0, -0.02, -0.08, 0, 0, 0, 0.055, 0.05, 0.24), body);
    g.add(box, M(0, -0.1, 0.02, -0.25, 0, 0, 0.05, 0.16, 0.07), dark);
    g.add(box, M(0.031, 0.02, -0.14, 0, 0, 0, 0.004, 0.02, 0.22), body, { glow: accent, glowScale: 3 });
    g.add(box, M(-0.031, 0.02, -0.14, 0, 0, 0, 0.004, 0.02, 0.22), body, { glow: accent, glowScale: 3 });
    g.add(box, M(0, 0.065, -0.24, 0, 0, 0, 0.012, 0.018, 0.012), body, { glow: accent, glowScale: 4 });
    return { geo: g.build(), muzzle: new THREE.Vector3(0, 0.02, -0.29) };
  }
  if (id === 'shotgun') {
    g.add(box, M(0, 0.02, -0.2, 0, 0, 0, 0.08, 0.08, 0.52), light);
    g.add(cyl8, M(0, 0.07, -0.3, Math.PI / 2, 0, 0, 0.026, 0.5, 0.026), dark);
    g.add(box, M(0, -0.04, -0.26, 0, 0, 0, 0.07, 0.06, 0.18), body, { glow: accent, glowScale: 1.2 }); // pump
    g.add(box, M(0, -0.08, 0.06, -0.4, 0, 0, 0.06, 0.18, 0.08), dark);
    g.add(box, M(0, -0.03, 0.18, 0.15, 0, 0, 0.06, 0.1, 0.22), body);
    for (let i = 0; i < 3; i++) g.add(box, M(0.042, 0.03, -0.08 - i * 0.05, 0, 0, 0, 0.004, 0.03, 0.02), body, { glow: accent, glowScale: 4 });
    return { geo: g.build(), muzzle: new THREE.Vector3(0, 0.05, -0.56) };
  }
  g.add(box, M(0, 0.02, -0.16, 0, 0, 0, 0.07, 0.09, 0.42), light);
  g.add(box, M(0, 0.08, -0.12, 0, 0, 0, 0.03, 0.03, 0.2), body, { glow: accent, glowScale: 2 });
  for (let i = 0; i < 4; i++) g.add(tor, M(0, 0.02, -0.3 - i * 0.045, 0, 0, 0, 0.05, 0.05, 0.05), body, { glow: accent, glowScale: 3 });
  g.add(box, M(0, -0.1, -0.08, 0.2, 0, 0, 0.05, 0.16, 0.07), body, { glow: accent, glowScale: 0.8 }); // mag
  g.add(box, M(0, -0.09, 0.05, -0.3, 0, 0, 0.05, 0.15, 0.06), dark);
  return { geo: g.build(), muzzle: new THREE.Vector3(0, 0.02, -0.45) };
}

/** Pickups and props. */
export function prop(kind: 'barrel' | 'health' | 'ammo', glow: string) {
  const g = new GeoBuilder();
  if (kind === 'barrel') {
    g.add(cyl8, M(0, 0.5, 0, 0, 0, 0, 0.36, 1, 0.36), '#2a1408');
    for (const y of [0.2, 0.8]) g.add(cyl8, M(0, y, 0, 0, 0, 0, 0.38, 0.06, 0.38), '#2a1408', { glow, glowScale: 2.5 });
    g.add(box, M(0, 0.5, 0.36, 0, 0, 0, 0.2, 0.2, 0.02), '#2a1408', { glow: '#ffffff', glowScale: 1.5 });
  } else if (kind === 'health') {
    g.add(box, M(0, 0, 0, 0, 0, 0, 0.5, 0.16, 0.16), '#0a2a18', { glow, glowScale: 2.5 });
    g.add(box, M(0, 0, 0, 0, 0, 0, 0.16, 0.5, 0.16), '#0a2a18', { glow, glowScale: 2.5 });
    g.add(oct, M(0, 0, 0, 0, 0, 0, 0.42, 0.42, 0.42), '#06140c');
  } else {
    g.add(box, M(0, 0, 0, 0, 0, 0, 0.6, 0.36, 0.36), '#2a2008');
    g.add(box, M(0, 0.19, 0, 0, 0, 0, 0.5, 0.03, 0.2), '#2a2008', { glow, glowScale: 3 });
    for (const s of [-1, 1]) g.add(box, M(0.31 * s, 0, 0, 0, 0, 0, 0.02, 0.3, 0.3), '#2a2008', { glow, glowScale: 1.5 });
  }
  return g.build();
}
