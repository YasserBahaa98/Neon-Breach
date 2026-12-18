// Enemies: grunts, armoured heavies, dodgers and kamikaze drones. Each one enters with a
// set-piece move (rappel, burst through a wall, drop, run in, rise, fly in, or assemble out
// of polygons), then fights: telegraphed, slow, readable shots you can dodge by leaning.
import * as THREE from 'three';
import { ENEMIES, PLAYER, type EnemyKind } from '../config.ts';
import { GeoBuilder, neonMaterial, type NeonMaterial } from '../world/neon.ts';
import { drone, humanoid, prop } from './models.ts';
import { clamp, easeOutBack, easeOutCubic, lerp } from '../engine/math.ts';
import type { Ctx, Hit } from './ctx.ts';
import type { Entry } from '../levels/types.ts';

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _sphere = new THREE.Sphere();

export function raySphere(ray: THREE.Ray, c: THREE.Vector3, r: number): number | null {
  _sphere.center.copy(c);
  _sphere.radius = r;
  const p = ray.intersectSphere(_sphere, _w);
  return p ? p.distanceTo(ray.origin) : null;
}

export class Enemy {
  readonly kind: EnemyKind;
  readonly def = ENEMIES.grunt;
  readonly root = new THREE.Group();
  private body?: THREE.Mesh;
  private head?: THREE.Mesh;
  private arm?: THREE.Group;
  private ring?: THREE.Mesh;
  readonly mat: NeonMaterial;
  hp: number;
  alive = true;
  /** In the stop's count (blocks the rail until dead). */
  counts = true;
  /** Seconds into its life. */
  age = 0;
  state: 'enter' | 'fight' | 'leave' | 'dead' = 'enter';
  readonly home = new THREE.Vector3();
  readonly start = new THREE.Vector3();
  entry: Entry;
  entryTime = 1;
  strafe = 0;
  private fireT: number;
  private charge = -1;
  private burstLeft = 0;
  private burstT = 0;
  private flash = 0;
  private dodgeT = 0;
  private dodgeCd = 0;
  private aimedAt = 0;
  private strafeX = 0;
  private dive = -1;
  private muzzleLocal = new THREE.Vector3();
  private headY = 1.6;
  private wobble = Math.random() * 10;
  /** A wall panel that shatters as it bursts through (entry 'burst'). */
  wall?: THREE.Mesh;
  ropeTop?: THREE.Vector3;

  constructor(kind: EnemyKind, at: THREE.Vector3, entry: Entry, from: THREE.Vector3 | undefined, ctx: Ctx, strafe = 0) {
    this.kind = kind;
    this.def = ENEMIES[kind];
    this.hp = this.def.hp;
    this.entry = entry;
    this.strafe = strafe;
    this.home.copy(at);
    this.mat = neonMaterial({ selfAssemble: true, edge: this.def.glow, edgeStrength: 1.6, rim: this.def.glow, rimStrength: 0.35, roughness: 0.5, metalness: 0.4 });
    if (kind === 'drone') {
      const g = drone(this.def.color, this.def.glow);
      this.body = new THREE.Mesh(g.body, this.mat);
      this.ring = new THREE.Mesh(g.ring, this.mat);
      this.root.add(this.body, this.ring);
      this.headY = 0;
    } else {
      const p = humanoid(kind as 'grunt', this.def.color, this.def.glow);
      this.body = new THREE.Mesh(p.body, this.mat);
      this.head = new THREE.Mesh(p.head, this.mat);
      this.head.position.y = this.headY = p.headY;
      this.arm = new THREE.Group();
      this.arm.position.copy(p.shoulder);
      this.arm.add(new THREE.Mesh(p.arm, this.mat));
      this.muzzleLocal.copy(p.muzzle);
      this.root.add(this.body, this.head, this.arm);
    }
    this.fireT = lerp(this.def.fireEvery[0], this.def.fireEvery[1], Math.random()) * 0.7 + 0.6;
    // entry start points
    const s = this.start.copy(at);
    switch (entry) {
      case 'rappel': s.y += 9; this.entryTime = 1.4; this.ropeTop = at.clone().setY(at.y + 14); break;
      case 'drop': s.y += 8; this.entryTime = 0.75; break;
      case 'rise': s.y -= 2.6; this.entryTime = 1.0; break;
      case 'run': s.add(from ?? _v.set(8, 0, 0)); this.entryTime = 1.1; break;
      case 'fly': s.add(from ?? _v.set(10, 6, 14)); this.entryTime = 1.6; break;
      case 'burst': this.entryTime = 0.55; s.addScaledVector(_v.copy(ctx.player.pos).sub(at).setY(0).normalize(), -1.6); break;
      default: this.entryTime = 0.8;
    }
    this.root.position.copy(this.start);
    this.mat.uniforms.uSelf.value = entry === 'pop' ? 1 : 0;
    if (entry === 'burst') {
      // a panel between us and the player, in the palette's colours
      const toP = _v.copy(ctx.player.pos).sub(at).setY(0).normalize();
      const wall = new THREE.Mesh(wallGeo(), neonMaterial({ edge: ctx.palette.edge, edgeStrength: 2 }));
      wall.position.copy(at).addScaledVector(toP, -0.6);
      wall.position.y += 1.2;
      wall.lookAt(_w.copy(wall.position).add(toP));
      ctx.scene.add(wall);
      this.wall = wall;
      this.start.copy(at).addScaledVector(toP, -2.2);
      this.root.position.copy(this.start);
      this.age = -0.5; // the wall shakes first
    }
    if (entry === 'pop') ctx.fx.beam(at, 6, this.def.glow, 0.5, 0.6);
    if (this.ropeTop) ctx.fx.beam(this.ropeTop.clone().setY(at.y), 14, this.def.glow, 0.02, this.entryTime + 0.6);
  }

  get headPos() { return this.root.localToWorld(_v.set(0, this.headY, 0)); }
  center(target = new THREE.Vector3()) { return this.root.localToWorld(target.set(0, this.kind === 'drone' ? 0 : this.def.height * 0.6, 0)); }

  update(dt: number, ctx: Ctx) {
    this.age += dt;
    this.flash = Math.max(0, this.flash - dt * 6);
    this.mat.uniforms.uFlash.value = this.flash;
    const pl = ctx.player;
    if (this.state === 'enter') this.enter(ctx);
    if (this.state === 'fight') this.fight(dt, ctx);
    if (this.state === 'leave') {
      this.mat.uniforms.uSelf.value = Math.min(1, this.mat.uniforms.uSelf.value + dt * 1.5);
      if (this.mat.uniforms.uSelf.value >= 1) this.state = 'dead';
    }
    // face the player (yaw only), point the gun at them
    _v.copy(pl.pos);
    if (this.kind !== 'drone') _v.y = this.root.position.y;
    if (this.state !== 'dead') this.root.lookAt(_v);
    if (this.arm) {
      this.root.updateMatrixWorld();
      this.arm.lookAt(pl.pos);
      const k = this.charge >= 0 ? this.charge : 0;
      this.arm.rotateX(-k * 0.08);
    }
    const bob = Math.sin(this.age * 6 + this.wobble);
    if (this.head) this.head.rotation.z = bob * 0.04;
    if (this.body && this.kind !== 'drone') this.body.rotation.z = (this.root.position.x - this.home.x) * -0.02;
    if (this.ring) this.ring.rotation.z += dt * 8;
  }

  private enter(ctx: Ctx) {
    const t = clamp(this.age / this.entryTime, 0, 1);
    const r = this.root.position;
    switch (this.entry) {
      case 'pop':
        this.mat.uniforms.uSelf.value = 1 - easeOutCubic(t);
        break;
      case 'rappel':
        r.lerpVectors(this.start, this.home, easeOutCubic(t));
        break;
      case 'drop': {
        r.lerpVectors(this.start, this.home, t * t);
        if (t >= 1) { ctx.fx.ring(this.home.clone().setY(this.home.y + 0.05), _v.set(0, 1, 0), this.def.glow, 2.6); ctx.sound.slam(); ctx.shake(0.15); }
        break;
      }
      case 'rise': r.lerpVectors(this.start, this.home, easeOutBack(t)); break;
      case 'run': r.lerpVectors(this.start, this.home, easeOutCubic(t)); r.y = this.home.y + Math.abs(Math.sin(this.age * 14)) * 0.08; break;
      case 'fly': {
        const k = easeOutCubic(t);
        r.lerpVectors(this.start, this.home, k);
        r.y += Math.sin(k * Math.PI) * 2;
        break;
      }
      case 'burst': {
        if (this.wall && this.age < 0) { this.wall.position.x += Math.sin(this.age * 90) * 0.01; return; }
        if (this.wall) {
          ctx.fx.shatter(this.wall.position, ctx.palette.edge, 70, 9, 0.2, _v.copy(ctx.player.pos).sub(this.wall.position).normalize());
          ctx.sound.slam(); ctx.sound.shatter(0, 1.4);
          ctx.shake(0.3);
          ctx.scene.remove(this.wall);
          (this.wall.material as THREE.Material).dispose();
          this.wall = undefined;
        }
        r.lerpVectors(this.start, this.home, easeOutCubic(t));
        r.y = this.home.y + Math.sin(t * Math.PI) * 0.7;
        break;
      }
    }
    if (this.age >= this.entryTime) {
      r.copy(this.home);
      this.mat.uniforms.uSelf.value = 0;
      this.state = 'fight';
    }
  }

  private fight(dt: number, ctx: Ctx) {
    const r = this.root.position;
    const pl = ctx.player;
    if (this.kind === 'dodger') {
      // strafe and dodge when aimed at
      this.strafeX = Math.sin(this.age * 1.3 + this.wobble) * (this.strafe || 2.2);
      const d = ctx.aimRay.distanceSqToPoint(this.center(_v));
      this.aimedAt = d < 1.1 ? this.aimedAt + dt : 0;
      this.dodgeCd -= dt;
      if (this.aimedAt > 0.22 && this.dodgeCd <= 0) { this.dodgeT = 0.28; this.dodgeCd = 1.5; this.wobble += Math.PI; ctx.sound.whoosh(); }
      if (this.dodgeT > 0) this.dodgeT -= dt;
      const side = _v.copy(pl.right);
      const target = _w.copy(this.home).addScaledVector(side, this.strafeX);
      r.lerp(target, 1 - Math.exp(-(this.dodgeT > 0 ? 18 : 3) * dt));
      r.y = this.home.y + (this.dodgeT > 0 ? Math.sin((this.dodgeT / 0.28) * Math.PI) * 0.6 : 0);
    } else if (this.kind === 'armored') {
      // advance slowly
      const toP = _v.copy(pl.railPos).sub(r).setY(0);
      if (toP.length() > 8) r.addScaledVector(toP.normalize(), dt * 0.45);
    } else if (this.kind === 'drone') {
      if (this.dive < 0) {
        r.y = this.home.y + Math.sin(this.age * 2.2 + this.wobble) * 0.35;
        r.x = this.home.x + Math.sin(this.age * 0.9 + this.wobble) * (this.strafe || 1.2);
        if (this.age > this.entryTime + 1.6 + (this.wobble % 2)) { this.dive = 0; ctx.sound.charge(0, 0.4); }
      } else {
        this.dive += dt;
        const speed = 5 + this.dive * 6;
        const toP = _v.copy(pl.pos).sub(r);
        const dist = toP.length();
        r.addScaledVector(toP.normalize(), Math.min(dist, speed * dt));
        if (dist < PLAYER.droneReach) {
          ctx.hurt(1, r, 'drone');
          ctx.fx.shatter(r, this.def.glow, 30, 5);
          ctx.sound.explosion(0, 0.6);
          this.alive = false;
          this.state = 'dead';
        }
      }
      return;
    } else {
      r.x = this.home.x + Math.sin(this.age * 0.8 + this.wobble) * 0.25;
    }
    // attack: telegraph, then a burst of slow orbs
    if (this.burstLeft > 0) {
      this.burstT -= dt;
      if (this.burstT <= 0) { this.shoot(ctx); this.burstLeft--; this.burstT = 0.22; }
      return;
    }
    if (this.charge >= 0) {
      this.charge += dt / 0.6;
      this.mat.uniforms.uFlash.value = Math.max(this.flash, this.charge * 0.35);
      this.mat.uniforms.uFlashColor.value.set(this.def.glow);
      if (this.charge >= 1) { this.charge = -1; this.burstLeft = this.def.burst; this.burstT = 0; this.mat.uniforms.uFlashColor.value.set('#ffffff'); }
      return;
    }
    this.fireT -= dt;
    if (this.fireT <= 0) {
      this.fireT = lerp(this.def.fireEvery[0], this.def.fireEvery[1], Math.random());
      this.charge = 0;
      ctx.sound.charge(this.pan(ctx));
    }
  }

  private pan(ctx: Ctx) { return clamp(_v.copy(this.root.position).sub(ctx.player.pos).dot(ctx.player.right) / 8, -1, 1); }

  private shoot(ctx: Ctx) {
    if (!this.arm) return;
    const muzzle = this.arm.localToWorld(this.muzzleLocal.clone());
    ctx.fx.flash(muzzle, this.def.glow, 0.8, 0.1);
    ctx.fireOrb(muzzle, { speed: this.def.orbSpeed, spread: this.kind === 'armored' ? 0.5 : 0.15 });
    ctx.sound.enemyShot(this.pan(ctx));
  }

  /** Hit test along the crosshair ray. */
  raycast(ray: THREE.Ray, ctx: Ctx): Hit | null {
    if (!this.alive || this.state === 'leave' || this.state === 'dead' || (this.state === 'enter' && this.entry === 'pop' && this.age < 0.3)) return null;
    if (this.wall) return null;
    let best: { d: number; part: Hit['part'] } | null = null;
    const test = (c: THREE.Vector3, r: number, part: Hit['part']) => {
      const d = raySphere(ray, c, r);
      if (d !== null && (!best || d < best.d)) best = { d, part };
    };
    if (this.kind === 'drone') test(this.root.position, this.def.bodyR + 0.15, 'body');
    else {
      test(this.headPos.clone(), this.def.headR + 0.05, 'head');
      const bodyPart = this.def.bodyArmor < 1 ? 'armor' : 'body';
      const h = this.def.height;
      test(this.root.localToWorld(new THREE.Vector3(0, h * 0.66, 0)), this.def.bodyR, bodyPart);
      test(this.root.localToWorld(new THREE.Vector3(0, h * 0.42, 0)), this.def.bodyR * 0.85, 'body');
      test(this.root.localToWorld(new THREE.Vector3(0, h * 0.18, 0)), this.def.bodyR * 0.7, 'body');
    }
    const b = best as { d: number; part: Hit['part'] } | null;
    if (!b) return null;
    const point = ray.at(b.d, new THREE.Vector3());
    const normal = point.clone().sub(this.center()).normalize();
    return {
      dist: b.d, point, normal, part: b.part,
      apply: (dmg) => {
        const mult = b.part === 'head' ? 3 : b.part === 'armor' ? this.def.bodyArmor : 1;
        this.hp -= dmg * mult;
        this.flash = 1;
        this.aimedAt = 0;
        if (this.kind === 'armored' && this.charge >= 0) this.charge = Math.max(0, this.charge - 0.4); // staggers
        if (this.hp <= 0) { this.die(ctx, point); return { killed: true, points: this.def.points, kind: this.kind, color: this.def.glow }; }
        return { killed: false, points: b.part === 'armor' ? 10 : 20, kind: this.kind, color: this.def.glow };
      },
    };
  }

  die(ctx: Ctx, at?: THREE.Vector3) {
    this.alive = false;
    this.state = 'dead';
    const c = this.center();
    const away = _v.copy(c).sub(ctx.player.pos).normalize();
    const big = this.kind === 'armored' ? 1.6 : 1;
    ctx.fx.shatter(c, this.def.glow, Math.round(55 * big), 6.5 * big, 0.13 * big, away);
    ctx.fx.shatter(at ?? c, '#ffffff', 10, 4, 0.06, away);
    ctx.fx.ring(c, away.clone().negate(), this.def.glow, 2.2 * big, 0.35);
  }

  /** Move with the carried rail (train, lift). */
  shift(d: THREE.Vector3) {
    this.root.position.add(d); this.home.add(d); this.start.add(d);
    this.ropeTop?.add(d);
    if (this.wall) this.wall.position.add(d);
  }

  /** Withdraw without dying (the stop timed out). */
  leave() { if (this.alive) { this.state = 'leave'; this.alive = false; } }

  dispose(scene: THREE.Scene) {
    scene.remove(this.root);
    this.mat.dispose();
    if (this.wall) { scene.remove(this.wall); (this.wall.material as THREE.Material).dispose(); }
  }
}

const wallGeo = once(() => {
  const g = new GeoBuilder();
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) g.box(-0.87 + i * 0.87, -0.87 + j * 0.87, 0, 0.85, 0.85, 0.25, j === 1 && i === 1 ? '#1a1a28' : '#24243a');
  return g.build();
});

// ---------------------------------------------------------------------------------------------

export type PropKind = 'barrel' | 'health' | 'ammo';

/** Shootable props: explosive barrels and floating pickups. */
export class Prop {
  readonly mesh: THREE.Mesh;
  alive = true;
  private age = 0;
  constructor(readonly kind: PropKind, at: THREE.Vector3, material: NeonMaterial) {
    this.mesh = new THREE.Mesh(PROP_GEO[kind](), material);
    this.mesh.position.copy(at);
    if (kind !== 'barrel') this.mesh.position.y += 1.2;
  }
  update(dt: number) {
    this.age += dt;
    if (this.kind !== 'barrel') {
      this.mesh.rotation.y += dt * 1.8;
      this.mesh.position.y += Math.sin(this.age * 3) * dt * 0.25;
    }
  }
  raycast(ray: THREE.Ray): number | null {
    if (!this.alive) return null;
    const c = this.mesh.position.clone();
    if (this.kind === 'barrel') c.y += 0.5;
    return raySphere(ray, c, this.kind === 'barrel' ? 0.55 : 0.5);
  }
}

const PROP_GEO: Record<PropKind, () => THREE.BufferGeometry> = {
  barrel: once(() => prop('barrel', '#ff5a1c')),
  health: once(() => prop('health', '#2bff88')),
  ammo: once(() => prop('ammo', '#ffd400')),
};
function once<T>(f: () => T) { let v: T | undefined; return () => (v ??= f()); }

