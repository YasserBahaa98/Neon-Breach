// Scenery kit: buildings, signs, canyon rock, train cars, casino furniture, girders.
// Everything is boxes, prisms and low-poly solids pushed into the World's cells.
import * as THREE from 'three';
import { GeoBuilder, type World } from '../world/neon.ts';
import type { Rail } from '../world/rail.ts';
import type { Rng } from '../engine/math.ts';

export const M = GeoBuilder.mat;
export const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl6: new THREE.CylinderGeometry(1, 1, 1, 6, 1),
  cyl8: new THREE.CylinderGeometry(1, 1, 1, 8, 1),
  cyl12: new THREE.CylinderGeometry(1, 1, 1, 12, 1),
  cone4: new THREE.ConeGeometry(1, 1, 4, 1),
  cone6: new THREE.ConeGeometry(1, 1, 6, 1),
  ico: new THREE.IcosahedronGeometry(1, 0),
  ico1: new THREE.IcosahedronGeometry(1, 1),
  dodec: new THREE.DodecahedronGeometry(1, 0),
  oct: new THREE.OctahedronGeometry(1, 0),
  tetra: new THREE.TetrahedronGeometry(1, 0),
  torus: new THREE.TorusGeometry(1, 0.05, 4, 24),
  plane: new THREE.PlaneGeometry(1, 1),
};

/** Distance from (x, z) to the nearest rail sample, ignoring height. */
export function railDist2D(samples: THREE.Vector3[], x: number, z: number) {
  let best = Infinity;
  for (const p of samples) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) best = d; }
  return Math.sqrt(best);
}

export function railSamples(rail: Rail, step = 4) {
  const out: THREE.Vector3[] = [];
  for (let s = 0; s <= rail.length; s += step) out.push(rail.point(s));
  return out;
}

/** A city block tower: dark body, lit window bands, roof clutter, sometimes a neon sign. */
export function building(w: World, r: Rng, x: number, z: number, bw: number, bd: number, h: number, base: number, accents: string[], o: { body?: string; signs?: boolean; roof?: boolean } = {}) {
  const body = o.body ?? r.pick(['#0d0a1c', '#120c24', '#0a0e1e', '#151027']);
  const cx = x, cz = z, top = base + h;
  w.box(cx, base + h / 2, cz, bw, h, bd, body);
  // window bands on each face
  const floors = Math.floor(h / 3.2);
  const lit = r.pick(accents);
  for (let f = 1; f < floors; f++) {
    const y = base + f * 3.2;
    if (r.chance(0.35)) continue;
    const col = r.chance(0.8) ? lit : r.pick(accents);
    const dim = r.chance(0.5) ? 0.5 : 1.1;
    const seg = r.int(1, 3);
    for (let k = 0; k < seg; k++) {
      const len = (bw * 0.86) / seg - 0.6;
      const ox = -bw * 0.43 + (k + 0.5) * ((bw * 0.86) / seg);
      if (r.chance(0.25)) continue;
      w.box(cx + ox, y, cz + bd / 2 + 0.05, len, 0.7, 0.1, '#05040a', { glow: col, glowScale: dim, edges: false });
      w.box(cx + ox, y, cz - bd / 2 - 0.05, len, 0.7, 0.1, '#05040a', { glow: col, glowScale: dim, edges: false });
    }
    const segz = r.int(1, 3);
    for (let k = 0; k < segz; k++) {
      const len = (bd * 0.86) / segz - 0.6;
      const oz = -bd * 0.43 + (k + 0.5) * ((bd * 0.86) / segz);
      if (r.chance(0.25)) continue;
      w.box(cx + bw / 2 + 0.05, y, cz + oz, 0.1, 0.7, len, '#05040a', { glow: col, glowScale: dim, edges: false });
      w.box(cx - bw / 2 - 0.05, y, cz + oz, 0.1, 0.7, len, '#05040a', { glow: col, glowScale: dim, edges: false });
    }
  }
  if (o.roof !== false) {
    // parapet + clutter
    w.box(cx, top + 0.4, cz + bd / 2 - 0.2, bw, 0.8, 0.4, body);
    w.box(cx, top + 0.4, cz - bd / 2 + 0.2, bw, 0.8, 0.4, body);
    w.box(cx + bw / 2 - 0.2, top + 0.4, cz, 0.4, 0.8, bd, body);
    w.box(cx - bw / 2 + 0.2, top + 0.4, cz, 0.4, 0.8, bd, body);
    for (let i = 0; i < r.int(0, 3); i++) w.box(cx + r.range(-bw / 3, bw / 3), top + 1, cz + r.range(-bd / 3, bd / 3), r.range(1.5, 3), 2, r.range(1.5, 3), '#1c1830');
    if (r.chance(0.4)) {
      const ax = cx + r.range(-bw / 3, bw / 3), az = cz + r.range(-bd / 3, bd / 3), ah = r.range(5, 14);
      w.add(G.cyl6, M(ax, top + ah / 2, az, 0, 0, 0, 0.12, ah, 0.12), '#1c1830');
      w.add(G.ico, M(ax, top + ah, az, 0, 0, 0, 0.3, 0.3, 0.3), '#000', { glow: '#ff2e2e', glowScale: 3 });
    }
  }
  if (o.signs !== false && r.chance(0.45)) {
    // vertical neon sign on a facade
    const face = r.int(0, 3);
    const sh = Math.min(h * 0.5, r.range(6, 16)), sy = base + h * r.range(0.4, 0.8);
    const col = r.pick(accents);
    const [sx, sz, ry] = face === 0 ? [cx + r.range(-bw / 3, bw / 3), cz + bd / 2 + 0.9, 0] : face === 1 ? [cx + r.range(-bw / 3, bw / 3), cz - bd / 2 - 0.9, 0] : face === 2 ? [cx + bw / 2 + 0.9, cz + r.range(-bd / 3, bd / 3), Math.PI / 2] : [cx - bw / 2 - 0.9, cz + r.range(-bd / 3, bd / 3), Math.PI / 2];
    w.box(sx, sy, sz, 1.2, sh, 0.3, '#08060f', { ry });
    for (let k = 0; k < Math.floor(sh / 1.6); k++) w.box(sx, sy - sh / 2 + 0.8 + k * 1.6, sz, 0.9, 1.0, 0.36, '#08060f', { ry, glow: col, glowScale: 2.2, edges: false });
  }
}

/** A flat walkable slab (rooftop, platform) with glowing trim. */
export function slab(w: World, x0: number, x1: number, z0: number, z1: number, y: number, color: string, trim: string, thick = 0.6) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, sx = Math.abs(x1 - x0), sz = Math.abs(z1 - z0);
  w.box(cx, y - thick / 2, cz, sx, thick, sz, color);
  w.box(cx, y + 0.05, z0, sx, 0.1, 0.15, '#000', { glow: trim, glowScale: 1.6, edges: false });
  w.box(cx, y + 0.05, z1, sx, 0.1, 0.15, '#000', { glow: trim, glowScale: 1.6, edges: false });
  w.box(x0, y + 0.05, cz, 0.15, 0.1, sz, '#000', { glow: trim, glowScale: 1.6, edges: false });
  w.box(x1, y + 0.05, cz, 0.15, 0.1, sz, '#000', { glow: trim, glowScale: 1.6, edges: false });
}

/** A billboard: frame, glowing face with stripes, on legs. */
export function billboard(w: World, x: number, y: number, z: number, ry: number, bw: number, bh: number, a: string, b: string) {
  w.add(G.box, M(x, y, z, 0, ry, 0, bw, bh, 0.4), '#0a0812');
  const n = 5;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n - 0.5;
    const off = new THREE.Vector3(t * bw * 0.9, 0, 0.25).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
    w.add(G.box, M(x + off.x, y + Math.sin(i * 1.7) * bh * 0.1, z + off.z, 0, ry, 0.5, bw / n * 0.5, bh * 0.7, 0.05), '#000', { glow: i % 2 ? a : b, glowScale: 1.4, edges: false });
  }
  for (const s of [-1, 1]) {
    const off = new THREE.Vector3(s * bw * 0.4, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
    w.add(G.box, M(x + off.x, y - bh / 2 - 2, z + off.z, 0, ry, 0, 0.4, 4, 0.4), '#1a1628');
  }
}

/** A rocky canyon wall chunk: stacked faceted boulders. */
export function rock(w: World, r: Rng, x: number, y: number, z: number, size: number, colors: string[]) {
  w.add(G.dodec, M(x, y, z, r.range(0, 3), r.range(0, 3), r.range(0, 3), size * r.range(0.8, 1.3), size * r.range(0.7, 1.6), size * r.range(0.8, 1.3)), r.pick(colors));
}

/** A train car (boxcar or flatbed). Local +z is forward. */
export function trainCar(g: GeoBuilder, z: number, len: number, kind: 'box' | 'tank' | 'flat', body: string, trim: string) {
  g.add(G.box, M(0, 0.6, z, 0, 0, 0, 2.9, 0.5, len), '#140c08');
  for (const s of [-1, 1]) for (const k of [-1, 1]) g.add(G.cyl8, M(1.2 * s, 0.35, z + k * (len / 2 - 1.5), 0, 0, Math.PI / 2, 0.45, 0.3, 0.45), '#0a0604', { glow: trim, glowScale: 0.5 });
  if (kind === 'box') {
    g.add(G.box, M(0, 2.1, z, 0, 0, 0, 3.0, 2.6, len - 0.3), body);
    g.add(G.box, M(0, 3.45, z, 0, 0, 0, 2.6, 0.12, len - 0.6), body);
    for (const s of [-1, 1]) g.add(G.box, M(1.52 * s, 2.6, z, 0, 0, 0, 0.04, 0.12, len - 1), '#000', { glow: trim, glowScale: 1.8, edges: false });
  } else if (kind === 'tank') {
    g.add(G.cyl12, M(0, 2.0, z, Math.PI / 2, 0, 0, 1.35, len - 1, 1.35), body);
    g.add(G.box, M(0, 3.4, z, 0, 0, 0, 0.8, 0.2, len - 2), '#1a0f08', { glow: trim, glowScale: 0.8 });
  } else {
    g.add(G.box, M(0, 1.0, z, 0, 0, 0, 3.0, 0.3, len - 0.3), body);
    for (let i = 0; i < 2; i++) g.add(G.box, M(0, 1.9, z - len / 4 + i * len / 2, 0, 0.1 * i, 0, 2.2, 1.5, len / 2 - 1.2), '#2a1c10', { glow: trim, glowScale: 0.4 });
  }
}

/** A slot machine. */
export function slot(w: World, x: number, y: number, z: number, ry: number, a: string, b: string) {
  w.add(G.box, M(x, y + 0.9, z, 0, ry, 0, 0.9, 1.8, 0.8), '#1c0a2a');
  const f = new THREE.Vector3(0, 0, 0.42).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
  w.add(G.box, M(x + f.x, y + 1.2, z + f.z, 0, ry, 0, 0.7, 0.5, 0.05), '#000', { glow: a, glowScale: 1.8, edges: false });
  w.add(G.box, M(x + f.x, y + 1.75, z + f.z, 0, ry, 0, 0.8, 0.22, 0.05), '#000', { glow: b, glowScale: 2.4, edges: false });
  w.add(G.ico, M(x, y + 2.05, z, 0, 0, 0, 0.18, 0.18, 0.18), '#000', { glow: b, glowScale: 3 });
}

/** A steel girder lattice column between y0 and y1. */
export function girder(w: World, x: number, z: number, y0: number, y1: number, size: number, color: string, trim?: string) {
  const h = y1 - y0;
  for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) w.box(x + dx * size / 2, y0 + h / 2, z + dz * size / 2, 0.25, h, 0.25, color);
  for (let y = y0 + size; y < y1; y += size * 1.2) {
    w.box(x, y, z - size / 2, size, 0.18, 0.18, color, trim ? { glow: trim, glowScale: 0.5 } : {});
    w.box(x, y, z + size / 2, size, 0.18, 0.18, color);
    w.box(x - size / 2, y, z, 0.18, 0.18, size, color);
    w.box(x + size / 2, y, z, 0.18, 0.18, size, color);
  }
}
