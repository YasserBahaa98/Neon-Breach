// Enemy shots: slow, glowing orbs and missiles you can read, dodge by leaning, or shoot down.
// Each one aims at a point beside the rail (where you were, plus a little spread) that keeps
// pace with the camera, so leaning out of the way works while the rail moves.
import * as THREE from 'three';
import { GLOW_TEX } from './fx.ts';
import { raySphere } from './enemies.ts';
import { PLAYER, SCORING } from '../config.ts';
import type { Ctx, Hit, OrbOpts } from './ctx.ts';

interface Orb {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  /** Aim point relative to the player's rail position, in (right, up, forward) metres. */
  off: THREE.Vector3;
  /** Game age at which it stopped homing (0 = still homing). */
  locked: number;
  speed: number;
  size: number;
  hp: number;
  missile: boolean;
  age: number;
  alive: boolean;
  color: THREE.Color;
  nearMiss: boolean;
}

const _v = new THREE.Vector3();
const coreGeo = new THREE.IcosahedronGeometry(1, 1);
const missileGeo = (() => {
  const g = new THREE.ConeGeometry(0.5, 2.2, 6, 1).rotateX(Math.PI / 2);
  return g;
})();

export class Orbs {
  readonly group = new THREE.Group();
  readonly list: Orb[] = [];

  spawn(ctx: Ctx, from: THREE.Vector3, o: OrbOpts = {}) {
    const color = new THREE.Color(o.color ?? ctx.palette.orb);
    const size = o.size ?? 0.26;
    const mesh = new THREE.Group();
    const core = new THREE.Mesh(o.missile ? missileGeo : coreGeo, new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(o.missile ? 2 : 4), toneMapped: false }));
    core.scale.setScalar(o.missile ? 0.4 : size);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW_TEX, color: color.clone().multiplyScalar(2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
    halo.scale.setScalar(size * 6);
    const ringM = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 24), new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(3), transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    ringM.scale.setScalar(size * 2.4);
    ringM.name = 'ring';
    mesh.add(core, halo, ringM);
    mesh.position.copy(from);
    this.group.add(mesh);
    const pl = ctx.player;
    const spread = o.spread ?? 0.15;
    const off = new THREE.Vector3(
      (pl.pos.clone().sub(pl.railPos).dot(pl.right)) + (o.offset ?? 0) + (Math.random() - 0.5) * 2 * spread,
      pl.pos.y - pl.railPos.y + (Math.random() - 0.5) * spread,
      0,
    );
    this.list.push({ mesh, pos: mesh.position, vel: new THREE.Vector3(), off, speed: o.speed ?? 9, size, hp: o.hp ?? 1, missile: !!o.missile, age: 0, alive: true, color, nearMiss: false, locked: 0 });
  }

  private target(ctx: Ctx, o: Orb, out: THREE.Vector3) {
    const pl = ctx.player;
    return out.copy(pl.railPos).addScaledVector(pl.right, o.off.x).add(_v.set(0, o.off.y, 0));
  }

  update(dt: number, ctx: Ctx) {
    const pl = ctx.player;
    const tgt = new THREE.Vector3();
    for (const o of this.list) {
      if (!o.alive) continue;
      o.age += dt;
      this.target(ctx, o, tgt);
      const toT = tgt.clone().sub(o.pos);
      const dist = toT.length();
      // fly at the target point; once very close, keep going straight (so a lean dodges it)
      if (!o.locked && (dist > 2.5 || o.vel.lengthSq() === 0)) o.vel.copy(toT.normalize().multiplyScalar(o.speed));
      else if (!o.locked) o.locked = Math.max(o.age, 1e-3); // committed: a shot that missed never turns back
      o.pos.addScaledVector(o.vel, dt);
      if (o.missile) { o.mesh.children[0].lookAt(_v.copy(o.pos).add(o.vel)); o.mesh.children[0].rotateZ(o.age * 6); }
      const ring = o.mesh.getObjectByName('ring')!;
      ring.lookAt(pl.pos);
      ring.scale.setScalar(o.size * (2.4 + Math.sin(o.age * 14) * 0.4));
      // hit the player?
      const dHead = o.pos.distanceTo(pl.pos);
      if (dHead < PLAYER.hitRadius + o.size * 0.5) {
        o.alive = false;
        ctx.fx.flash(o.pos.clone().addScaledVector(pl.fwd, 1.2), o.color, 1.2, 0.12);
        ctx.hurt(o.missile ? 2 : 1, o.pos, (o.missile ? 'missile ' : 'orb ') + o.off.x.toFixed(2) + ' age ' + o.age.toFixed(1));
        continue;
      }
      // passed the player: remove; a close pass while leaning is a dodge
      const ahead = _v.copy(o.pos).sub(pl.pos).dot(pl.fwd);
      if (!o.nearMiss && ahead < 0.3 && dHead < 2.6 && pl.lean !== 0) {
        o.nearMiss = true;
        ctx.award(SCORING.orbPoints, o.pos.clone(), 'DODGE');
      }
      if (ahead < -3 || o.age > 12 || (o.locked && o.age - o.locked > 1.2)) o.alive = false;
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      if (this.list[i].alive) continue;
      this.disposeOrb(this.list[i]);
      this.list.splice(i, 1);
    }
  }

  raycast(ray: THREE.Ray, ctx: Ctx): Hit | null {
    let best: { d: number; o: Orb } | null = null;
    for (const o of this.list) {
      if (!o.alive) continue;
      const d = raySphere(ray, o.pos, o.missile ? 0.7 : o.size + 0.22);
      if (d !== null && (!best || d < best.d)) best = { d, o };
    }
    if (!best) return null;
    const b = best;
    return {
      dist: b.d, point: b.o.pos.clone(), normal: ray.direction.clone().negate(), part: 'orb',
      apply: () => {
        b.o.hp--;
        if (b.o.hp > 0) return { killed: false, points: 10, kind: 'orb', color: '#' + b.o.color.getHexString() };
        b.o.alive = false;
        ctx.fx.shatter(b.o.pos, b.o.color, b.o.missile ? 30 : 14, b.o.missile ? 6 : 3, 0.07);
        if (b.o.missile) { ctx.sound.explosion(0, 0.5); ctx.shake(0.12); } else ctx.sound.orbPop();
        return { killed: false, points: b.o.missile ? 100 : SCORING.orbPoints, kind: b.o.missile ? 'missile' : 'orb', color: '#' + b.o.color.getHexString() };
      },
    };
  }

  private disposeOrb(o: Orb) {
    this.group.remove(o.mesh);
    o.mesh.traverse((c) => { const m = (c as THREE.Mesh).material as THREE.Material | undefined; m?.dispose(); });
  }

  shift(d: THREE.Vector3) { for (const o of this.list) o.pos.add(d); }

  clear() {
    for (const o of this.list) this.disposeOrb(o);
    this.list.length = 0;
  }
}
