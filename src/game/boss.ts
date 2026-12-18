// Bosses: one per level, each a hull with glowing weak points that open up phase by phase.
// The hull itself sparks but takes no damage; shoot the weak points. Each phase has its own
// attack pattern of slow orbs and shootable missiles.
import * as THREE from 'three';
import { GeoBuilder, neonMaterial, type NeonMaterial } from '../world/neon.ts';
import { raySphere } from './enemies.ts';
import type { Ctx, Hit } from './ctx.ts';
import type { BossId } from '../levels/types.ts';
import { BOSS, PLAYER } from '../config.ts';

const M = GeoBuilder.mat;
const box = new THREE.BoxGeometry(1, 1, 1);
const ico = new THREE.IcosahedronGeometry(1, 0);
const cyl6 = new THREE.CylinderGeometry(1, 1, 1, 6, 1);
const cyl8 = new THREE.CylinderGeometry(1, 1, 1, 8, 1);
const cone = new THREE.ConeGeometry(1, 1, 6, 1);
const torus = new THREE.TorusGeometry(1, 0.06, 4, 32);

interface WeakPoint { mesh: THREE.Mesh; r: number; hp: number; max: number; alive: boolean; phase: number; points: number }
type Attack = (b: Boss, ctx: Ctx) => void;

interface BossSpec {
  name: string;
  glow: string;
  hull: (g: GeoBuilder, glow: string) => void;
  /** Weak points: local position, radius, hp, phase index. */
  points: { at: [number, number, number]; r: number; hp: number; phase: number; parent?: string }[];
  /** Attacks per phase, and the seconds between them. */
  phases: { attacks: Attack[]; every: number; banner: string }[];
  /** Movement: offset from home at time t. */
  move: (t: number, phase: number, out: THREE.Vector3) => void;
  /** Named child parts that spin (rotation y speed). */
  spin?: { name: string; speed: number; build: (g: GeoBuilder, glow: string) => void }[];
  points_: number;
  /** Faces along the rail (a train beside you) instead of at you. */
  alongside?: boolean;
}

// ---- attack patterns --------------------------------------------------------------------------

/** Your sideways offset from the rail right now (0 = centre, +-leanDist = leaning). */
const lateral = (ctx: Ctx) => ctx.player.pos.clone().sub(ctx.player.railPos).dot(ctx.player.right);
// Every shot of one attack is locked on where you stood when the attack began, so one lean
// at any point after it starts dodges the whole burst (readable, and fair on a phone tilt).
const volley = (n: number, spread: number, speed = 10): Attack => (b, ctx) => {
  const at = lateral(ctx);
  for (let i = 0; i < n; i++) setTimeoutGame(b, i * 0.16, () => ctx.fireOrb(b.muzzle(i), { speed, spread, offset: at - lateral(ctx) }));
  ctx.sound.enemyShot();
};
const missiles = (n: number): Attack => (b, ctx) => {
  const at = lateral(ctx);
  for (let i = 0; i < n; i++) setTimeoutGame(b, i * 0.35, () => { ctx.fireOrb(b.muzzle(i + 3), { speed: 7, missile: true, hp: 2, size: 0.5, spread: 1.6, offset: at - lateral(ctx) }); ctx.sound.whoosh(); });
  ctx.sound.alarm();
};
/** A wall of shots with one safe lane (a lean position you are not in) left open. */
const fan = (n: number, width: number): Attack => (b, ctx) => {
  const cur = lateral(ctx);
  const lanes = [-PLAYER.leanDist, 0, PLAYER.leanDist].filter((l) => Math.abs(l - cur) > 0.6);
  const gap = lanes[Math.floor(Math.random() * lanes.length)] ?? 0;
  for (let i = 0; i < n; i++) {
    const k = n === 1 ? 0 : i / (n - 1) - 0.5;
    if (Math.abs(cur + k * width - gap) < 1.05) continue;
    setTimeoutGame(b, i * 0.07, () => ctx.fireOrb(b.muzzle(i), { speed: 8.5, spread: 0.1, offset: cur + k * width - lateral(ctx) }));
  }
  ctx.sound.enemyShot();
};

/** Timers that run on game time (so slow-mo slows boss attacks too). */
function setTimeoutGame(b: Boss, delay: number, fn: () => void) { b.timers.push({ t: delay, fn }); }

// ---- the four bosses --------------------------------------------------------------------------

const SPECS: Record<BossId, BossSpec> = {
  gunship: {
    name: 'VULTURE-9 GUNSHIP', glow: '#ff2e88', points_: 3000,
    hull: (g, glow) => {
      g.add(box, M(0, 0, 0, 0, 0, 0, 3.2, 1.4, 5.5), '#1b1030');
      g.add(cone, M(0, -0.1, 3.4, Math.PI / 2, 0, 0, 1.2, 1.8, 1.0), '#251840');
      g.add(box, M(0, 0.8, -0.6, 0, 0, 0, 2.2, 0.5, 3), '#251840', { glow, glowScale: 0.2 });
      g.add(box, M(0, 0.2, -3.2, -0.2, 0, 0, 0.4, 1.8, 1.4), '#1b1030');
      for (const s of [-1, 1]) {
        g.add(box, M(2.6 * s, 0.1, 0, 0, 0, 0.08 * s, 2.4, 0.18, 1.6), '#251840');
        g.add(cyl8, M(3.9 * s, 0.1, 0, Math.PI / 2, 0, 0, 0.75, 2.4, 0.75), '#1b1030');
        g.add(box, M(1.62 * s, -0.2, 1.2, 0, 0, 0, 0.05, 0.3, 2.5), '#1b1030', { glow, glowScale: 2 });
        g.add(box, M(1.2 * s, -0.75, 2.4, 0, 0, 0, 0.25, 0.25, 1.2), '#251840');
      }
      g.add(box, M(0, -0.2, 2.8, 0, 0, 0, 1.6, 0.12, 0.05), '#000', { glow: '#ffffff', glowScale: 2 });
    },
    points: [
      { at: [3.9, 0.1, 1.3], r: 0.7, hp: 12, phase: 0 },
      { at: [-3.9, 0.1, 1.3], r: 0.7, hp: 12, phase: 0 },
      { at: [0, -0.4, 3.0], r: 0.75, hp: 18, phase: 1 },
    ],
    phases: [
      { attacks: [volley(4, 0.5), volley(3, 0.3)], every: 2.4, banner: 'TAKE OUT THE ENGINES' },
      { attacks: [missiles(3), volley(6, 0.8, 11)], every: 2.2, banner: 'HIT THE COCKPIT' },
    ],
    move: (t, ph, o) => o.set(Math.sin(t * 0.55) * (5 + ph * 2), Math.sin(t * 1.1) * 0.8, Math.sin(t * 0.35) * 2),
  },
  locomotive: {
    name: 'IRON MULE LOCOMOTIVE', glow: '#ff9f1c', points_: 3200, alongside: true,
    hull: (g, glow) => {
      g.add(box, M(0, 1.5, 0, 0, 0, 0, 3.4, 3.0, 12), '#2a160a');
      g.add(box, M(0, 3.3, -2, 0, 0, 0, 3.0, 0.6, 7), '#3a200e');
      g.add(cone, M(0, 1.3, 6.7, Math.PI / 2, 0, 0, 1.8, 1.6, 1.7), '#3a200e');
      g.add(cyl8, M(0, 4.2, 3.8, 0, 0, 0, 0.45, 1.6, 0.45), '#2a160a', { glow, glowScale: 0.6 });
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) g.add(cyl8, M(1.75 * s, 0.5, -4 + i * 2.6, 0, 0, Math.PI / 2, 0.6, 0.25, 0.6), '#140a04', { glow, glowScale: 0.8 });
        g.add(box, M(1.72 * s, 2.2, 0, 0, 0, 0, 0.05, 0.25, 11), '#000', { glow, glowScale: 2.5 });
      }
      for (let i = 0; i < 3; i++) g.add(cyl6, M(0, 3.8, -4.5 + i * 2.5, 0, 0, 0, 0.8, 0.5, 0.8), '#3a200e');
    },
    points: [
      { at: [0, 4.3, -4.5], r: 0.75, hp: 8, phase: 0 },
      { at: [0, 4.3, -2.0], r: 0.75, hp: 8, phase: 0 },
      { at: [0, 4.3, 0.5], r: 0.75, hp: 8, phase: 0 },
      { at: [-1.75, 1.6, 4.5], r: 1.0, hp: 22, phase: 1 },
    ],
    phases: [
      { attacks: [volley(3, 0.4), volley(4, 0.7)], every: 2.2, banner: 'DESTROY THE TURRETS' },
      { attacks: [missiles(4), volley(4, 0.5, 12)], every: 2.4, banner: 'BLOW THE FURNACE' },
    ],
    move: (t, _p, o) => o.set(0, Math.sin(t * 9) * 0.04, Math.sin(t * 0.4) * 3),
  },
  croupier: {
    name: 'THE CROUPIER', glow: '#ff4fd8', points_: 3500,
    hull: (g, glow) => {
      g.add(cyl6, M(0, 0, 0, 0, 0, 0, 2.2, 5, 1.6), '#1a0a24');
      g.add(box, M(0, 2.9, 0, 0, 0, 0, 3.6, 0.6, 1.8), '#2a1236', { glow, glowScale: 0.3 });
      g.add(ico, M(0, 4.6, 0, 0, 0, 0, 1.4, 1.5, 1.3), '#2a1236');
      g.add(box, M(0, 5.7, 0, 0, 0, 0, 1.6, 0.6, 1.6), '#1a0a24');
      g.add(box, M(0, 6.3, 0, 0, 0, 0, 2.6, 0.12, 2.6), '#1a0a24', { glow, glowScale: 1.2 }); // hat brim
      g.add(box, M(0, 3.9, 1.1, 0, 0, 0, 0.8, 0.12, 0.4), '#000', { glow: '#ffe14d', glowScale: 2 }); // bow tie
      for (const s of [-1, 1]) {
        g.add(box, M(2.6 * s, 2.2, 0.6, 0, 0, 0.5 * s, 0.6, 2.8, 0.6), '#2a1236');
        g.add(box, M(3.5 * s, 0.9, 1.6, 0.6, 0, 0, 0.5, 2.4, 0.5), '#1a0a24');
      }
    },
    points: [
      { at: [3.7, 0.2, 2.6], r: 0.9, hp: 11, phase: 0 },
      { at: [-3.7, 0.2, 2.6], r: 0.9, hp: 11, phase: 0 },
      { at: [0, 4.7, 1.2], r: 0.9, hp: 24, phase: 1 },
    ],
    phases: [
      { attacks: [fan(7, 7), volley(4, 0.4)], every: 2.3, banner: 'BREAK THE DEALER\'S HANDS' },
      { attacks: [fan(9, 9), missiles(3), volley(6, 0.7, 11)], every: 2.0, banner: 'SHOOT THE EYE' },
    ],
    move: (t, ph, o) => o.set(Math.sin(t * 0.5) * (3 + ph * 2), Math.sin(t * 0.9) * 0.6, 0),
    spin: [{ name: 'wheel', speed: 0.8, build: (g, glow) => {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        g.add(box, M(Math.cos(a) * 5, -2.2, Math.sin(a) * 5, 0, -a, 0, 1.2, 0.3, 0.5), i % 2 ? '#3a0a14' : '#0a0a0a', { glow: i % 2 ? glow : '#ffe14d', glowScale: 0.6 });
      }
      g.add(torus, M(0, -2.2, 0, Math.PI / 2, 0, 0, 5.6, 5.6, 5.6), '#2a1236', { glow, glowScale: 1.5 });
    } }],
  },
  warden: {
    name: 'THE WARDEN', glow: '#59f3ff', points_: 5000,
    hull: (g, glow) => {
      g.add(ico, M(0, 0, 0, 0, 0, 0, 3.2, 3.2, 3.2), '#0c1a2c');
      g.add(box, M(0, 0, 3.0, 0, 0, 0, 2.6, 0.3, 0.4), '#0c1a2c', { glow, glowScale: 1 });
      for (const s of [-1, 1]) {
        g.add(box, M(4.5 * s, 0, 0, 0, 0, 0.3 * s, 4.5, 1.1, 1.4), '#13243a');
        g.add(box, M(7.0 * s, -1.2, 1.0, 0.4, 0, 0, 1.0, 3.5, 1.0), '#0c1a2c');
        g.add(cyl8, M(7.0 * s, -3.0, 2.0, Math.PI / 2, 0, 0, 0.5, 2.5, 0.5), '#13243a', { glow, glowScale: 0.6 });
      }
    },
    points: [
      { at: [0, 6, 0], r: 0.8, hp: 8, phase: 0, parent: 'ring' },
      { at: [0, -6, 0], r: 0.8, hp: 8, phase: 0, parent: 'ring' },
      { at: [6, 0, 0], r: 0.8, hp: 8, phase: 0, parent: 'ring' },
      { at: [-6, 0, 0], r: 0.8, hp: 8, phase: 0, parent: 'ring' },
      { at: [7.0, -3.0, 3.3], r: 0.9, hp: 14, phase: 1 },
      { at: [-7.0, -3.0, 3.3], r: 0.9, hp: 14, phase: 1 },
      { at: [0, 0, 3.0], r: 1.3, hp: 34, phase: 2 },
    ],
    phases: [
      { attacks: [volley(5, 0.6), fan(8, 8)], every: 2.1, banner: 'BREAK THE RING NODES' },
      { attacks: [missiles(4), volley(6, 0.6, 12)], every: 2.0, banner: 'DISARM THE CANNONS' },
      { attacks: [fan(12, 12), missiles(2), volley(6, 0.9, 12)], every: 1.9, banner: 'DESTROY THE CORE' },
    ],
    move: (t, ph, o) => o.set(Math.sin(t * 0.45) * (3 + ph), Math.sin(t * 0.7) * 1.5, Math.sin(t * 0.3) * 2),
    spin: [{ name: 'ring', speed: 0.6, build: (g, glow) => {
      g.add(torus, M(0, 0, 0, 0, 0, 0, 6, 6, 6), '#13243a', { glow, glowScale: 1.6 });
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; g.add(box, M(Math.cos(a) * 6, Math.sin(a) * 6, 0, 0, 0, a, 1.6, 0.9, 0.9), '#0c1a2c'); }
    } }],
  },
};

export class Boss {
  readonly spec: BossSpec;
  readonly root = new THREE.Group();
  readonly hull: THREE.Mesh;
  readonly mat: NeonMaterial;
  readonly coreMat: NeonMaterial;
  readonly points: WeakPoint[] = [];
  readonly parts = new Map<string, THREE.Object3D>();
  readonly home = new THREE.Vector3();
  phase = 0;
  t = 0;
  attackT = 2.5;
  attackI = 0;
  timers: { t: number; fn: () => void }[] = [];
  alive = true;
  dying = -1;
  flash = 0;
  enter = 0;
  /** Called when a phase starts (banner text). */
  onphase?: (banner: string) => void;
  readonly id: BossId;

  constructor(id: BossId, home: THREE.Vector3, facing: THREE.Vector3) {
    this.id = id;
    this.spec = SPECS[id];
    this.home.copy(home);
    this.mat = neonMaterial({ selfAssemble: true, edge: this.spec.glow, edgeStrength: 1.8, roughness: 0.45, metalness: 0.5 });
    this.coreMat = neonMaterial({ selfAssemble: true, edge: '#ffffff', edgeStrength: 2.5, rim: this.spec.glow, rimStrength: 2 });
    const g = new GeoBuilder();
    this.spec.hull(g, this.spec.glow);
    this.hull = new THREE.Mesh(g.build(), this.mat);
    this.root.add(this.hull);
    for (const sp of this.spec.spin ?? []) {
      const sg = new GeoBuilder();
      sp.build(sg, this.spec.glow);
      const m = new THREE.Mesh(sg.build(), this.mat);
      m.userData.speed = sp.speed;
      this.root.add(m);
      this.parts.set(sp.name, m);
    }
    const coreGeo = new GeoBuilder().add(ico, M(0, 0, 0), '#ffffff', { glow: this.spec.glow, glowScale: 2.5 }).build();
    for (const p of this.spec.points) {
      const mesh = new THREE.Mesh(coreGeo, this.coreMat);
      mesh.position.set(...p.at);
      mesh.scale.setScalar(p.r);
      (p.parent ? this.parts.get(p.parent)! : this.root).add(mesh);
      this.points.push({ mesh, r: p.r, hp: p.hp, max: p.hp, alive: true, phase: p.phase, points: 400 });
    }
    this.root.position.copy(home);
    this.root.lookAt(this.spec.alongside ? home.clone().add(facing) : home.clone().sub(facing));
    this.mat.uniforms.uSelf.value = 1;
    this.coreMat.uniforms.uSelf.value = 1;
  }

  get name() { return this.spec.name; }
  get totalHp() { return this.points.reduce((a, p) => a + Math.max(0, p.hp), 0); }
  get maxHp() { return this.points.reduce((a, p) => a + p.max, 0); }

  /** A firing point: weak points of the current phase, else the hull. */
  muzzle(i: number): THREE.Vector3 {
    const open = this.points.filter((p) => p.alive && p.phase === this.phase);
    const src = open.length ? open[i % open.length].mesh : this.hull;
    return src.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3((Math.random() - 0.5) * 0.5, 0, 0));
  }

  update(dt: number, ctx: Ctx) {
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt * 5);
    this.mat.uniforms.uFlash.value = this.flash * 0.3;
    if (this.enter < 1) {
      this.enter = Math.min(1, this.enter + dt / 2.2);
      this.mat.uniforms.uSelf.value = 1 - this.enter;
      this.coreMat.uniforms.uSelf.value = 1 - this.enter;
      if (this.enter >= 1) this.onphase?.(this.spec.phases[0].banner);
    }
    const o = new THREE.Vector3();
    this.spec.move(this.t, this.phase, o);
    const q = this.root.quaternion;
    this.root.position.copy(this.home).add(o.applyQuaternion(q));
    for (const m of this.parts.values()) m.rotation.z += dt * (m.userData.speed as number);
    // weak points pulse; closed ones are dim and small
    for (const p of this.points) {
      if (!p.alive) continue;
      const open = p.phase === this.phase;
      p.mesh.scale.setScalar(p.r * (open ? 1 + Math.sin(this.t * 6) * 0.08 : 0.55));
      p.mesh.visible = true;
    }
    this.coreMat.uniforms.uFlash.value = Math.max(0, this.coreMat.uniforms.uFlash.value - dt * 4);
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const tm = this.timers[i];
      tm.t -= dt;
      if (tm.t <= 0) { this.timers.splice(i, 1); if (this.alive) tm.fn(); }
    }
    if (this.dying >= 0) { this.die(dt, ctx); return; }
    if (this.enter < 1) return;
    this.attackT -= dt;
    if (this.attackT <= 0) {
      const ph = this.spec.phases[this.phase];
      ph.attacks[this.attackI++ % ph.attacks.length](this, ctx);
      this.attackT = ph.every * BOSS.cadence * (0.85 + Math.random() * 0.3);
    }
  }

  raycast(ray: THREE.Ray, ctx: Ctx): Hit | null {
    if (!this.alive || this.enter < 1 || this.dying >= 0) return null;
    let best: { d: number; p?: WeakPoint } | null = null;
    for (const p of this.points) {
      if (!p.alive || p.phase !== this.phase) continue;
      const d = raySphere(ray, p.mesh.getWorldPosition(new THREE.Vector3()), p.r * 1.15);
      if (d !== null && (!best || d < best.d)) best = { d, p };
    }
    // the hull: a rough sphere, blocks shots and sparks
    const hb = this.hull.geometry.boundingSphere!;
    const hc = this.hull.localToWorld(hb.center.clone());
    const hd = raySphere(ray, hc, hb.radius * 0.6);
    if (hd !== null && !best) best = { d: hd }; // weak points always win: forgiving, and the hull only sparks
    if (!best) return null;
    const b = best;
    const point = ray.at(b.d, new THREE.Vector3());
    const normal = ray.direction.clone().negate();
    return {
      dist: b.d, point, normal, part: b.p ? 'weak' : 'shell',
      apply: (dmg) => {
        if (!b.p) { this.flash = 0.5; return { killed: false, points: 0, kind: 'boss', color: this.spec.glow }; }
        b.p.hp -= dmg;
        this.coreMat.uniforms.uFlash.value = 1;
        if (b.p.hp <= 0) {
          b.p.alive = false;
          b.p.mesh.visible = false;
          const at = b.p.mesh.getWorldPosition(new THREE.Vector3());
          ctx.fx.shatter(at, this.spec.glow, 60, 9, 0.2);
          ctx.fx.ring(at, normal, '#ffffff', 5, 0.5);
          ctx.sound.explosion(0, 1);
          ctx.shake(0.5);
          if (!this.points.some((p) => p.alive && p.phase === this.phase)) this.nextPhase(ctx);
          return { killed: true, points: b.p.points, kind: 'weakpoint', color: this.spec.glow };
        }
        return { killed: false, points: 15, kind: 'boss', color: this.spec.glow };
      },
    };
  }

  private nextPhase(ctx: Ctx) {
    this.phase++;
    this.timers = [];
    this.attackT = 2.2;
    if (this.phase >= this.spec.phases.length) {
      this.dying = 0;
      ctx.sound.alarm();
      return;
    }
    this.onphase?.(this.spec.phases[this.phase].banner);
    ctx.sound.alarm();
  }

  /** The finale: a chain of explosions, then the whole hull shatters. */
  private die(dt: number, ctx: Ctx) {
    const before = this.dying;
    this.dying += dt;
    this.root.position.y -= dt * 0.6;
    this.root.rotation.z += dt * 0.15;
    for (let k = 0; k < 8; k++) {
      const at = k * 0.3;
      if (before < at && this.dying >= at) {
        const p = this.hull.localToWorld(new THREE.Vector3((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 5));
        ctx.fx.shatter(p, k % 2 ? '#ffffff' : this.spec.glow, 40, 8, 0.25);
        ctx.fx.flash(p, '#ffffff', 6, 0.2);
        ctx.sound.explosion((Math.random() - 0.5), 0.8);
        ctx.shake(0.35);
      }
    }
    this.mat.uniforms.uSelf.value = Math.max(0, (this.dying - 1.6) / 1.2);
    if (before < 2.4 && this.dying >= 2.4) {
      const c = this.root.position.clone();
      ctx.fx.shatter(c, this.spec.glow, 300, 16, 0.4);
      ctx.fx.shatter(c, '#ffffff', 120, 20, 0.25);
      ctx.fx.ring(c, ctx.player.pos.clone().sub(c).normalize(), '#ffffff', 22, 0.9);
      ctx.sound.explosion(0, 1.8);
      ctx.shake(1);
    }
    if (this.dying > 3.0) { this.alive = false; this.root.visible = false; }
  }

  dispose(scene: THREE.Scene) {
    scene.remove(this.root);
    this.mat.dispose();
    this.coreMat.dispose();
  }
}
