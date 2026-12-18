// One run of one level: builds the world, rides the rail, runs the encounter script, and owns
// the shooting and the game feel (hit-stop, slow-mo, shake, combo). Also drives the title
// screen's flythrough (attract mode: no enemies, no HUD).
import * as THREE from 'three';
import { ENEMIES, FEEL, PLAYER, SCORING, WEAPONS, ARC_UNLOCK_LEVEL } from '../config.ts';
import { DEG, clamp, damp, noise1, smoothstep } from '../engine/math.ts';
import { Renderer } from '../engine/render.ts';
import { shared, World, neonMaterial, reseed, type NeonMaterial } from '../world/neon.ts';
import { Ambient, Sky } from '../world/sky.ts';
import { Rail } from '../world/rail.ts';
import { Fx } from './fx.ts';
import { Enemy, Prop } from './enemies.ts';
import { Boss } from './boss.ts';
import { Orbs } from './orbs.ts';
import { Arsenal, ViewModel } from './weapons.ts';
import { killPoints, multiplierFor, tierFor, type RunStats } from './score.ts';
import { audio } from '../audio/audio.ts';
import { music } from '../audio/music.ts';
import { save } from './save.ts';
import type { Controls } from '../input/controls.ts';
import type { Ctx, Hit, Player } from './ctx.ts';
import type { Beat, LevelDef, Spawn, Stop } from '../levels/types.ts';
import type { Hud } from '../ui/hud.ts';

export interface RunResult { level: LevelDef; cleared: boolean; stats: RunStats; time: number }

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _e = new THREE.Euler();

const params = new URLSearchParams(location.search);
export const AUTOPLAY = params.has('autoplay');
const FAST = Number(params.get('fast') ?? 1) || 1;

export class Session {
  readonly ctx: Ctx;
  readonly rail: Rail;
  readonly level: LevelDef;
  readonly stats: RunStats;
  private r: Renderer;
  private controls: Controls;
  private hud?: Hud;
  private worldMat: NeonMaterial;
  private propMat: NeonMaterial;
  private worldGroup: THREE.Group;
  private dynamic = new THREE.Group();
  private sky = new Sky();
  private ambient = new Ambient();
  private lights = new THREE.Group();
  private fx: Fx;
  private orbs = new Orbs();
  private enemies: Enemy[] = [];
  private props: Prop[] = [];
  private boss?: Boss;
  private arsenal: Arsenal;
  private view?: ViewModel;
  private player: Player;
  readonly attract: boolean;

  // rail + camera
  private s = 0;
  /** Distance along the level's script (a train car, a climb), and how far the rail carried us. s = rel + carried. */
  private rel = 0;
  private carried = 0;
  private v = 0;
  private beatI = -1;
  private beat?: Beat;
  private stop?: { def: Stop; waveI: number; t: number; waveT: number; pending: { sp: Spawn; t: number }[]; ended: boolean; frameS: number };
  private lookQ = new THREE.Quaternion();
  private lookTarget = new THREE.Vector3();
  private leanX = 0;
  private botLean = 0;
  private botLeanT = 0;
  hurtLog: object[] = [];
  private trauma = 0;
  private fov = 70;
  private sway = 0;

  // feel
  private hitstop = 0;
  private slow = { scale: 1, t: 0, cd: 0 };
  private timeScale = 1;
  private combo = 0;
  private comboT = 0;
  private multi: { t: number; n: number } = { t: 0, n: 0 };
  private elapsed = 0;
  private ended = false;
  private endT = -1;
  private paused = false;
  onend?: (r: RunResult) => void;

  constructor(level: LevelDef, r: Renderer, controls: Controls, opts: { attract?: boolean; hud?: Hud } = {}) {
    this.level = level;
    this.r = r;
    this.controls = controls;
    this.hud = opts.hud;
    this.attract = !!opts.attract;
    const pal = level.palette;
    this.rail = new Rail(level.rail);
    this.rail.facing = level.facing;
    // palette -> shared uniforms
    shared.uFogLow.value.set(pal.fogLow);
    shared.uFogHigh.value.set(pal.fogHigh);
    shared.uFogDensity.value = pal.fogDensity;
    this.worldMat = neonMaterial({ assemble: true, edge: pal.edge, edgeStrength: pal.edgeStrength });
    this.propMat = neonMaterial({ edge: '#ffffff', edgeStrength: 1.2 });
    reseed(level.index * 1000 + 7);
    const world = new World(this.worldMat);
    level.build({ world, rail: this.rail, palette: pal, scene: r.scene, dynamic: this.dynamic });
    this.worldGroup = world.finish();
    this.sky.set(pal.sky);
    this.ambient.set(pal.ambient, pal.ambientColor);
    const hemi = new THREE.HemisphereLight(pal.hemiSky, pal.hemiGround, 1.1);
    const key = new THREE.DirectionalLight(pal.key, pal.keyIntensity);
    key.position.set(...pal.keyDir).multiplyScalar(50);
    this.lights.add(hemi, key, new THREE.AmbientLight(pal.hemiSky, 0.25));
    this.fx = new Fx(document.getElementById('pops')!);
    r.scene.add(this.worldGroup, this.dynamic, this.sky.mesh, this.ambient.group, this.lights, this.fx.group, this.orbs.group);
    this.arsenal = new Arsenal(save.isCleared(ARC_UNLOCK_LEVEL));
    if (!this.attract) {
      this.view = new ViewModel(r.camera);
      r.scene.add(r.camera);
    }
    const f0 = this.rail.frame(0);
    this.player = { hp: PLAYER.maxHp, pos: f0.pos.clone(), railPos: f0.pos.clone(), fwd: f0.fwd.clone(), right: f0.right.clone(), lean: 0, invuln: 0, dead: false };
    this.stats = { score: 0, shots: 0, hits: 0, kills: 0, headshots: 0, maxCombo: 0, damageTaken: 0, maxHp: PLAYER.maxHp, par: parOf(level) };
    const self = this;
    this.ctx = {
      scene: r.scene, camera: r.camera, fx: this.fx, rail: this.rail, palette: pal, player: this.player, time: 0, carried: 0, s: 0,
      aimRay: new THREE.Ray(),
      hurt: (n, from, src) => self.hurt(n, from, src),
      shake: (t) => { self.trauma = Math.min(1, self.trauma + t); },
      slowmo: (sc, t) => self.slowmo(sc, t, true),
      fireOrb: (from, o) => self.orbs.spawn(self.ctx, from, o),
      award: (p, at, label) => self.award(p, at, label),
      sound: audio,
    };
    // camera starts looking down the rail
    r.camera.position.copy(f0.pos).addScaledVector(f0.up, level.eye);
    r.camera.lookAt(_v.copy(r.camera.position).add(f0.fwd));
    this.lookQ.copy(r.camera.quaternion);
    if (this.attract) this.s = 10;
    else {
      // test hook: ?beat=N starts at beat N
      const skip = Number(params.get('beat') ?? 0);
      if (skip > 0 && level.beats[skip - 1]) { this.beatI = skip - 1; this.rel = this.s = level.beats[skip - 1].to; }
      this.nextBeat();
    }
    this.hud?.reset(this.stats, this.arsenal, this.player.hp);
  }

  get gameTime() { return this.elapsed; }
  get alive() { return this.enemies.filter((e) => e.alive && e.counts).length + (this.boss?.alive ? 1 : 0); }
  setPaused(p: boolean) { this.paused = p; }

  // ---- script -------------------------------------------------------------------------------

  private nextBeat() {
    this.beatI++;
    this.beat = this.level.beats[this.beatI];
    this.stop = undefined;
    if (!this.beat) { this.finish(true); return; }
    music.intensity(0);
  }

  private startStop(def: Stop) {
    this.stop = { def, waveI: 0, t: 0, waveT: 0, pending: [], ended: false, frameS: this.s };
    music.intensity(def.boss ? 2 : 1);
    if (def.banner) this.hud?.banner(def.banner);
    if (def.boss) {
      const f = this.rail.frame(this.s);
      const look = def.look ?? [0, 4, 30];
      const home = this.rail.local(this.s, look[0], look[1], look[2]);
      this.boss = new Boss(def.boss, home, f.fwd);
      this.boss.onphase = (b) => { this.hud?.banner(b, this.boss!.name); };
      this.r.scene.add(this.boss.root);
      this.hud?.boss(this.boss.name, 1);
      audio.alarm();
      const heal = Math.min(PLAYER.bossHeal, PLAYER.maxHp - this.player.hp);
      if (heal > 0 && !this.attract) {
        this.player.hp += heal;
        this.hud?.hp(this.player.hp, true);
        this.fx.text(this.r.camera.position.clone().addScaledVector(f.fwd, 4).addScaledVector(f.up, -0.6), 'SECOND WIND +' + heal, 'label heal', 1.8);
      }
    }
    this.queueWave();
  }

  private queueWave() {
    const st = this.stop!;
    const w = st.def.waves[st.waveI];
    if (!w) return;
    for (const sp of w.spawns) st.pending.push({ sp, t: sp.delay ?? 0 });
    st.waveI++;
    st.waveT = 0;
  }

  private spawn(sp: Spawn, frameS: number) {
    const at = this.rail.local(frameS, sp.at[0], sp.at[1], sp.at[2]);
    if (sp.kind === 'barrel' || sp.kind === 'health' || sp.kind === 'ammo') {
      const p = new Prop(sp.kind, at, this.propMat);
      this.props.push(p);
      this.r.scene.add(p.mesh);
      return;
    }
    let from: THREE.Vector3 | undefined;
    if (sp.from) {
      const f = this.rail.frame(frameS);
      from = new THREE.Vector3().addScaledVector(f.right, sp.from[0]).addScaledVector(f.up, sp.from[1]).addScaledVector(f.fwd, sp.from[2]);
    }
    const e = new Enemy(sp.kind, at, sp.entry ?? (sp.kind === 'drone' ? 'fly' : 'pop'), from, this.ctx, sp.strafe);
    this.enemies.push(e);
    this.r.scene.add(e.root);
    if (sp.entry === 'rappel' || sp.entry === 'drop') audio.whoosh();
  }

  private updateScript(dt: number) {
    const b = this.beat;
    if (!b) return;
    // carried along (moving train, rising lift): everything in the fight moves with us
    const cv = b.carry ?? 0;
    if (cv > 0) {
      const before = this.rail.point(this.s);
      this.carried += cv * dt;
      this.s = Math.min(this.rail.length - 0.5, this.rel + this.carried);
      this.shiftAll(this.rail.point(this.s).sub(before));
    }
    if (!this.stop) {
      // travel
      const remaining = b.to - this.rel;
      const target = b.speed ?? this.level.speed;
      const brake = Math.sqrt(Math.max(0, 2 * 5 * remaining)) + 0.4;
      this.v = Math.min(this.v + 6 * dt, target, brake);
      const before = this.rel;
      this.rel = Math.min(b.to, this.rel + this.v * dt);
      this.s = Math.min(this.rail.length - 0.5, this.rel + this.carried);
      for (const sp of b.spawns ?? []) if (before < sp.trigger && this.rel >= sp.trigger) this.spawn(sp, this.s);
      for (const ev of b.events ?? []) if (before < ev.at && this.rel >= ev.at) this.level.event?.(ev.fx, this.ctx);
      if (b.look) this.rail.local(b.to + this.carried, b.look[0], b.look[1], b.look[2], this.lookTarget);
      if (this.rel >= b.to - 1e-3) {
        this.v = 0;
        if (b.stop) this.startStop(b.stop);
        else this.nextBeat();
      }
      return;
    }
    if (this.stop.def.look) { const l = this.stop.def.look; this.rail.local(this.s, l[0], l[1], l[2], this.lookTarget); }
    const st = this.stop;
    st.t += dt;
    st.waveT += dt;
    for (let i = st.pending.length - 1; i >= 0; i--) {
      const p = st.pending[i];
      p.t -= dt;
      if (p.t <= 0) { this.spawn(p.sp, this.s); st.pending.splice(i, 1); }
    }
    const next = st.def.waves[st.waveI];
    const living = this.enemies.filter((e) => e.alive && e.counts).length;
    if (next && st.pending.length === 0 && living <= (next.whenLeft ?? 0)) {
      if ((next.delay ?? 0.6) <= st.waveT || living < (next.whenLeft ?? 0)) this.queueWave();
    }
    const bossDone = !this.boss || !this.boss.alive;
    const done = !next && st.pending.length === 0 && living === 0 && bossDone;
    const timeout = st.def.timeout ?? (st.def.boss ? 999 : 40);
    if (!st.ended && (done || st.t > timeout)) {
      st.ended = true;
      if (!done) for (const e of this.enemies) e.leave();
      if (this.boss && !this.boss.alive) { this.hud?.boss(null, 0); this.r.scene.remove(this.boss.root); }
      this.hud?.banner(done ? (st.def.boss ? 'TARGET DESTROYED' : 'CLEAR') : 'MOVING ON', '', done);
      if (done) this.award(st.def.boss ? 2000 : 250, this.player.pos.clone().addScaledVector(this.player.fwd, 6), st.def.boss ? 'BOSS BONUS' : 'AREA CLEAR', false);
      setTimeoutGame(this, 0.9, () => this.nextBeat());
    }
  }

  private shiftAll(d: THREE.Vector3) {
    for (const e of this.enemies) e.shift(d);
    for (const p of this.props) p.mesh.position.add(d);
    if (this.boss) this.boss.home.add(d);
    this.orbs.shift(d);
  }

  // ---- shooting -----------------------------------------------------------------------------

  private raycastAll(ray: THREE.Ray): Hit | null {
    let best: Hit | null = null;
    const consider = (h: Hit | null) => { if (h && (!best || h.dist < best.dist)) best = h; };
    for (const e of this.enemies) consider(e.raycast(ray, this.ctx));
    if (this.boss) consider(this.boss.raycast(ray, this.ctx));
    consider(this.orbs.raycast(ray, this.ctx));
    for (const p of this.props) {
      const d = p.raycast(ray);
      if (d !== null) consider({ dist: d, point: ray.at(d, new THREE.Vector3()), normal: ray.direction.clone().negate(), part: 'prop', apply: () => { this.popProp(p); return { killed: false, points: 0, kind: p.kind, color: '#fff' }; } });
    }
    return best;
  }

  private assist(ray: THREE.Ray) {
    if (!save.settings.aimAssist || !this.controls.usingPhone) return;
    let best = FEEL.aimAssistDeg * DEG, dir: THREE.Vector3 | null = null;
    const tryPoint = (p: THREE.Vector3) => {
      const d = _v.copy(p).sub(ray.origin).normalize();
      const a = d.angleTo(ray.direction);
      if (a < best) { best = a; dir = d.clone(); }
    };
    for (const e of this.enemies) if (e.alive && e.state === 'fight') { tryPoint(e.kind === 'drone' ? e.root.position : e.headPos); tryPoint(e.center()); }
    for (const o of this.orbs.list) if (o.alive) tryPoint(o.pos);
    if (dir) ray.direction.lerp(dir, 0.75).normalize();
  }

  private shoot() {
    const a = this.arsenal;
    const res = a.tryFire();
    if (res === 'busy') return;
    if (res === 'empty') {
      audio.dry();
      this.controls.buzz('empty');
      if (a.reload()) { audio.reload(a.gun.def.id, a.gun.def.reload); this.controls.buzz('reload'); }
      else if (a.gun.reserve <= 0) a.swap();
      return;
    }
    const def = a.gun.def;
    this.stats.shots++;
    const cam = this.r.camera;
    cam.updateMatrixWorld();
    const muzzle = this.view!.muzzleWorld(a.current);
    let anyHit = false, killed = 0, head = false, hitKind: 'hit' | 'head' | 'kill' | 'armor' | '' = '';
    for (let i = 0; i < def.pellets; i++) {
      const ray = this.aimRay(def.spreadDeg * (def.pellets > 1 ? 1 : 0.4) * (i === 0 && def.pellets > 1 ? 0.2 : 1));
      if (def.pellets === 1) this.assist(ray);
      const h = this.raycastAll(ray);
      const end = h ? h.point : ray.at(80, new THREE.Vector3());
      if (i < 4 || def.pellets === 1) this.fx.tracer(muzzle, end, def.color, def.pellets > 1 ? 0.018 : 0.03, 0.07);
      if (!h) { this.groundImpact(ray); continue; }
      const r = h.apply(def.damage, ray.origin);
      if (h.part !== 'prop') anyHit = true;
      const hc = h.part === 'armor' ? '#ffd27d' : r.color;
      this.fx.impact(h.point, h.normal, hc, h.part === 'armor' || h.part === 'shell' ? 12 : 6);
      if (h.part === 'shell') { audio.hit(false, true); continue; }
      if (h.part === 'orb') { this.award(r.points, h.point, r.kind === 'missile' ? 'MISSILE' : ''); hitKind ||= 'hit'; continue; }
      if (h.part === 'prop') continue;
      if (r.killed) {
        killed++;
        if (h.part === 'head') head = true;
        this.onKill(h, r.points, r.kind, h.part === 'head');
        hitKind = 'kill';
      } else {
        if (r.points) this.addScore(r.points);
        audio.hit(h.part === 'head' || h.part === 'weak', h.part === 'armor', this.pan(h.point));
        if (hitKind !== 'kill') hitKind = h.part === 'head' || h.part === 'weak' ? 'head' : h.part === 'armor' ? 'armor' : 'hit';
      }
    }
    if (anyHit) this.stats.hits++;
    if (hitKind) this.hud?.hitMarker(hitKind === 'kill' && head ? 'head' : hitKind);
    if (hitKind) this.controls.buzz(killed ? 'buzz-kill' : 'buzz-hit');
    else this.controls.buzz('buzz-fire');
    audio.gun(def.id);
    this.view!.fire(a.current, def);
    this.trauma = Math.min(1, this.trauma + def.shake * 0.6);
    this.r.chromaKick = Math.max(this.r.chromaKick, def.shake * 0.25);
    this.hud?.ammo(a);
  }

  /** A ray through the crosshair, jittered by `spreadDeg`. */
  private aimRay(spreadDeg = 0): THREE.Ray {
    const cam = this.r.camera;
    const { x, y } = this.controls.aim;
    const ray = new THREE.Ray();
    ray.origin.setFromMatrixPosition(cam.matrixWorld);
    ray.direction.set(clamp(x, -1, 1), clamp(y, -1, 1), 0.5).unproject(cam).sub(ray.origin).normalize();
    if (spreadDeg > 0) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * spreadDeg * DEG;
      const up = _w.set(0, 1, 0).applyQuaternion(cam.quaternion);
      const right = _v.crossVectors(ray.direction, up).normalize();
      up.crossVectors(right, ray.direction).normalize();
      ray.direction.addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
    }
    return ray;
  }

  private groundImpact(ray: THREE.Ray) {
    const y = this.player.railPos.y + this.level.ground;
    if (ray.direction.y >= -0.02) return;
    const d = (y - ray.origin.y) / ray.direction.y;
    if (d > 0 && d < 70) this.fx.impact(ray.at(d, _v).clone(), _w.set(0, 1, 0), this.level.palette.edge, 5);
  }

  private onKill(h: Hit, base: number, kind: string, headshot: boolean) {
    this.stats.kills++;
    if (headshot) this.stats.headshots++;
    const prevTier = tierFor(this.combo);
    this.combo++;
    this.comboT = SCORING.comboWindow;
    this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
    const tier = tierFor(this.combo);
    const pts = kind === 'weakpoint' ? Math.round(base * multiplierFor(this.combo)) : killPoints(base, headshot, this.combo);
    this.addScore(pts);
    this.fx.text(h.point.clone().addScaledVector(this.player.right, 0.4), `+${pts}`, headshot ? 'head' : '');
    if (headshot) this.fx.text(h.point.clone().add(_v.set(0, 0.9, 0)), 'HEADSHOT', 'label head');
    audio.shatter(this.pan(h.point), kind === 'armored' ? 1.5 : kind === 'weakpoint' ? 1.8 : 1);
    audio.combo(this.combo, tier !== prevTier);
    if (tier !== prevTier && tier.label) { this.hud?.tier(tier); this.controls.buzz('buzz-big'); }
    this.hud?.combo(this.combo, tier, this.comboT / SCORING.comboWindow);
    // feel
    this.hitstop = Math.max(this.hitstop, headshot ? FEEL.hitStopHeadshot : FEEL.hitStopKill);
    this.trauma = Math.min(1, this.trauma + (kind === 'armored' ? 0.3 : 0.14));
    // multi-kills
    if (this.multi.t > 0) this.multi.n++;
    else this.multi.n = 1;
    this.multi.t = FEEL.multiWindow;
    if (this.multi.n === 2 || this.multi.n === 3 || this.multi.n === 5) {
      const label = this.multi.n === 2 ? 'DOUBLE KILL' : this.multi.n === 3 ? 'TRIPLE KILL' : 'MASSACRE';
      this.addScore(SCORING.multiKillBonus * (this.multi.n - 1));
      this.hud?.callout(label, `+${SCORING.multiKillBonus * (this.multi.n - 1)}`);
      this.slowmo(FEEL.slowmoMulti.scale, FEEL.slowmoMulti.time, true);
    } else if (headshot) this.slowmo(FEEL.slowmoHeadshot.scale, FEEL.slowmoHeadshot.time, false);
  }

  private slowmo(scale: number, time: number, force: boolean) {
    if (!force && this.slow.cd > 0) return;
    this.slow.scale = Math.min(this.slow.t > 0 ? this.slow.scale : 1, scale);
    this.slow.t = Math.max(this.slow.t, time);
    this.slow.cd = 1.4;
    this.r.chromaKick = Math.max(this.r.chromaKick, 0.35);
    if (force) audio.slowmo();
  }

  private addScore(p: number) {
    this.stats.score += p;
    this.hud?.score(this.stats.score);
  }

  private award(points: number, at: THREE.Vector3, label = '', mult = true) {
    const p = Math.round((points * (mult ? multiplierFor(this.combo) : 1)) / 10) * 10;
    this.addScore(p);
    this.fx.text(at, label ? `${label} +${p}` : `+${p}`, label ? 'label' : 'small');
  }

  private popProp(p: Prop) {
    if (!p.alive) return;
    p.alive = false;
    this.r.scene.remove(p.mesh);
    const at = p.mesh.position.clone();
    if (p.kind === 'health') {
      this.player.hp = Math.min(PLAYER.maxHp, this.player.hp + 1);
      this.hud?.hp(this.player.hp, true);
      audio.heal();
      this.fx.shatter(at, '#2bff88', 30, 4, 0.1);
      this.fx.text(at, 'REPAIR +1', 'label heal');
    } else if (p.kind === 'ammo') {
      this.arsenal.addAmmo();
      this.hud?.ammo(this.arsenal);
      audio.ammo();
      this.fx.shatter(at, '#ffd400', 30, 4, 0.1);
      this.fx.text(at, 'AMMO', 'label ammo');
    } else {
      // explosive barrel: kills everything nearby, chains into other barrels
      at.y += 0.5;
      this.fx.shatter(at, '#ff5a1c', 80, 12, 0.22);
      this.fx.flash(at, '#ffb15a', 9, 0.25);
      this.fx.ring(at, _v.set(0, 1, 0), '#ff9f1c', 9, 0.5);
      audio.explosion(this.pan(at), 1.2);
      this.trauma = Math.min(1, this.trauma + 0.5);
      for (const e of this.enemies) {
        if (!e.alive || e.state === 'leave') continue;
        if (e.center(_v).distanceTo(at) < 5) {
          const pt = e.center();
          e.die(this.ctx, pt);
          this.onKill({ dist: 0, point: pt, normal: _w.set(0, 1, 0), part: 'body', apply: () => ({ killed: true, points: 0, kind: '', color: '' }) }, ENEMIES[e.kind].points, e.kind, false);
        }
      }
      for (const q of this.props) if (q.alive && q.kind === 'barrel' && q.mesh.position.distanceTo(at) < 5) setTimeoutGame(this, 0.12, () => this.popProp(q));
    }
  }

  private hurt(n: number, from: THREE.Vector3, src = "") {
    if (this.attract || this.player.invuln > 0 || this.player.dead || this.ended) return;
    if (AUTOPLAY) this.hurtLog.push({ t: Math.round(this.gameTime), n, src, lean: this.leanX.toFixed(2), side: _v.copy(from).sub(this.player.railPos).dot(this.player.right).toFixed(2), boss: this.boss?.phase ?? -1 });
    n = Math.min(n, this.player.hp);
    this.player.hp -= n;
    this.player.invuln = PLAYER.invuln;
    this.stats.damageTaken += n;
    this.combo = 0;
    this.comboT = 0;
    this.hud?.combo(0, tierFor(0), 0);
    this.hud?.hp(this.player.hp, false);
    this.hud?.hurt(this.screenSide(from));
    this.trauma = Math.min(1, this.trauma + FEEL.shakeHurt);
    this.r.chromaKick = 1;
    audio.hurt();
    this.controls.buzz('buzz-hurt-big');
    if (this.player.hp <= 0) {
      this.player.dead = true;
      this.slow.scale = 0.2; this.slow.t = 1.6;
      setTimeoutGame(this, 0.7, () => this.finish(false));
    }
  }

  private screenSide(p: THREE.Vector3) { return clamp(_v.copy(p).sub(this.player.pos).dot(this.player.right) / 3, -1, 1); }
  private pan(p: THREE.Vector3) { return this.screenSide(p) * 0.7; }

  private finish(cleared: boolean) {
    if (this.ended) return;
    this.ended = true;
    this.endT = 0;
    music.intensity(0);
    if (cleared) this.hud?.banner('STAGE CLEAR', this.level.name, true);
    else this.hud?.banner('SYSTEM FAILURE', 'You were taken down', false);
  }

  // ---- frame --------------------------------------------------------------------------------

  timers: { t: number; fn: () => void }[] = [];

  update(realDt: number) {
    const c = this.controls;
    realDt = Math.min(realDt, 1 / 20) * FAST;
    if (this.paused) { this.render(0); return; }
    // time scale: hit-stop freezes, slow-mo eases back to 1
    if (this.hitstop > 0) { this.hitstop -= realDt; this.timeScale = 0.03; }
    else {
      if (this.slow.t > 0) this.slow.t -= realDt;
      const want = this.slow.t > 0 ? this.slow.scale : 1;
      this.timeScale = damp(this.timeScale, want, want < this.timeScale ? 0.02 : 0.12, realDt);
    }
    this.slow.cd = Math.max(0, this.slow.cd - realDt);
    audio.muffle(smoothstep(1, 0.3, this.timeScale) * 0.7);
    const dt = realDt * this.timeScale;
    this.elapsed += dt;
    this.ctx.time += dt;
    shared.uTime.value += dt;
    for (let i = this.timers.length - 1; i >= 0; i--) {
      this.timers[i].t -= dt;
      if (this.timers[i].t <= 0) { const f = this.timers[i].fn; this.timers.splice(i, 1); f(); }
    }

    if (this.attract) {
      this.s += dt * this.level.speed * 0.9;
      if (this.s > this.rail.length - 30) this.s = 10;
    } else if (!this.ended) {
      if (AUTOPLAY) this.autoplay();
      this.updateScript(dt);
      this.combat(dt, realDt);
    } else {
      this.endT += realDt;
      if (this.endT > 2.6 && this.onend) {
        const f = this.onend; this.onend = undefined;
        if (this.stats.score > 0 || this.player.hp <= 0 || true) f({ level: this.level, cleared: this.player.hp > 0, stats: this.stats, time: this.elapsed });
      }
    }
    for (const e of this.enemies) e.update(dt, this.ctx);
    for (let i = this.enemies.length - 1; i >= 0; i--) if (this.enemies[i].state === 'dead') { this.enemies[i].dispose(this.r.scene); this.enemies.splice(i, 1); }
    for (const p of this.props) p.update(dt);
    this.props = this.props.filter((p) => p.alive);
    this.boss?.update(dt, this.ctx);
    if (this.boss) this.hud?.boss(this.boss.alive ? this.boss.name : null, this.boss.totalHp / this.boss.maxHp);
    this.orbs.update(dt, this.ctx);
    this.ctx.carried = this.carried;
    this.ctx.s = this.s;
    this.level.update?.(this.ctx, dt, this.s);
    this.camera(dt, realDt);
    this.fx.update(dt, this.r.camera);
    if (this.view) this.view.update(dt, this.arsenal, c.aim, this.leanX / PLAYER.leanDist);
    this.render(realDt);
    c.endFrame();
  }

  private combat(dt: number, realDt: number) {
    const c = this.controls;
    const a = this.arsenal;
    this.player.invuln = Math.max(0, this.player.invuln - dt);
    a.update(dt);
    if (this.player.dead) return;
    const offscreen = Math.abs(c.aim.x) > 1.03 || Math.abs(c.aim.y) > 1.03;
    if (c.reloadPressed || (c.firePressed && offscreen)) {
      if (a.reload()) { audio.reload(a.gun.def.id, a.gun.def.reload); c.buzz('reload'); this.hud?.ammo(a); }
    } else if (c.swapPressed) {
      if (a.swap()) { audio.swap(); this.hud?.weapon(a, true); }
    } else if (c.firePressed || (c.fire && a.gun.def.auto)) this.shoot();
    if (a.reloading <= 0 && a.gun.mag === 0 && a.gun.reserve > 0 && !a.busy && a.cooldown <= 0) {
      if (a.reload()) audio.reload(a.gun.def.id, a.gun.def.reload);
    }
    this.hud?.ammo(a);
    // combo timer
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) { this.combo = 0; this.hud?.combo(0, tierFor(0), 0); }
      else this.hud?.comboTime(this.comboT / SCORING.comboWindow);
    }
    this.multi.t -= realDt;
    this.player.lean = c.lean;
  }

  private camera(dt: number, realDt: number) {
    const cam = this.r.camera;
    const f = this.rail.frame(this.s);
    const eye = this.level.eye;
    this.player.railPos.copy(f.pos).addScaledVector(f.up, eye);
    this.player.fwd.copy(f.fwd);
    this.player.right.copy(f.right);
    // lean
    this.leanX = damp(this.leanX, (this.attract ? 0 : this.player.lean) * PLAYER.leanDist, 0.07, realDt);
    // sway & walk bob
    this.sway += dt;
    const t = this.sway;
    const bob = this.attract ? 0 : Math.sin(t * 9) * 0.035 * Math.min(1, this.v / 6);
    const pos = _v.copy(this.player.railPos).addScaledVector(f.right, this.leanX + noise1(t * 0.3, 1) * 0.06).addScaledVector(f.up, bob + noise1(t * 0.4, 2) * 0.05 - Math.abs(this.leanX) * 0.12);
    this.player.pos.copy(pos);
    cam.position.copy(pos);
    // where to look: stop/beat look point, else down the rail (with look-ahead)
    let target: THREE.Vector3;
    if (this.attract) {
      target = this.rail.point(this.s + 25, _w).add(_v.set(Math.sin(t * 0.13) * 8, eye + 1 + Math.sin(t * 0.21) * 2, 0));
    } else if ((this.stop && this.stop.def.look) || this.beat?.look) {
      target = this.lookTarget;
    } else {
      target = this.rail.point(Math.min(this.rail.length, this.s + 14), _w).addScaledVector(f.up, eye * 0.9);
      if (this.stop || this.level.facing) target = _w.copy(this.player.railPos).addScaledVector(f.fwd, 20);
    }
    _m.lookAt(cam.position, target, f.up);
    _q.setFromRotationMatrix(_m);
    this.lookQ.slerp(_q, 1 - Math.pow(2, -realDt / 0.28));
    cam.quaternion.copy(this.lookQ);
    // aim follow (look a little towards the crosshair), lean roll, sway, shake, recoil
    const c = this.controls;
    const shakeAmt = this.trauma * this.trauma * save.settings.shake;
    this.trauma = Math.max(0, this.trauma - realDt * 1.6);
    const kick = this.view ? this.view.kick : 0;
    _e.set(
      (this.attract ? 0 : clamp(c.aim.y, -1, 1) * 3.5 * DEG) + noise1(t * 0.5, 3) * 0.6 * DEG + shakeAmt * noise1(t * 40, 4) * 3.2 * DEG + kick * DEG * 0.35,
      (this.attract ? 0 : -clamp(c.aim.x, -1, 1) * 5 * DEG) + noise1(t * 0.45, 5) * 0.7 * DEG + shakeAmt * noise1(t * 40, 6) * 3.2 * DEG,
      -this.leanX * 6 * DEG + noise1(t * 0.35, 7) * 0.5 * DEG + shakeAmt * noise1(t * 40, 8) * 2 * DEG,
      'YXZ',
    );
    cam.quaternion.multiply(_q.setFromEuler(_e));
    // FOV: a touch wider with speed, tighter in slow-mo
    const wantFov = 70 + this.v * 0.35 - (1 - this.timeScale) * 6;
    this.fov = damp(this.fov, wantFov, 0.15, realDt);
    cam.fov = this.fov;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    // aim ray for enemies (dodgers watch it)
    this.ctx.aimRay.copy(this.attract ? new THREE.Ray() : this.aimRay());
    // shared uniforms for the assembling world
    shared.uCamPos.value.copy(f.pos);
    shared.uCamDir.value.copy(this.attract ? f.fwd : f.tangent).normalize();
    this.sky.update(cam.position);
  }

  private render(dt: number) {
    if (this.hud && !this.attract) {
      const p = this.controls.screen();
      this.hud.crosshair(p.x, p.y, this.arsenal, this.controls.usingPhone);
    }
    this.r.render(dt);
  }

  /** Test helper: aims at the nearest threat and fires, leans out of the way of shots. */
  private autoplay() {
    const c = this.controls;
    const cam = this.r.camera;
    let target: THREE.Vector3 | null = null, best = Infinity;
    const consider = (p: THREE.Vector3, w = 1) => { const d = p.distanceTo(cam.position) * w; if (d < best) { best = d; target = p.clone(); } };
    for (const o of this.orbs.list) if (o.alive && o.pos.distanceTo(cam.position) < 14) consider(o.pos, 0.5);
    for (const e of this.enemies) if (e.alive && e.state !== 'enter') consider(e.kind === 'drone' ? e.root.position : Math.random() < 0.5 ? e.headPos.clone() : e.center());
    if (this.boss?.alive && this.boss.enter >= 1) for (const p of this.boss.points) if (p.alive && p.phase === this.boss.phase) consider(p.mesh.getWorldPosition(new THREE.Vector3()), 1.2);
    for (const p of this.props) if (p.alive && p.kind !== 'barrel') consider(p.mesh.position, 2);
    if (target) {
      const ndc = (target as THREE.Vector3).clone().project(cam);
      c.aim.x = clamp(ndc.x, -1, 1);
      c.aim.y = clamp(ndc.y, -1, 1);
      if (Math.abs(ndc.x) < 1 && Math.abs(ndc.y) < 1) c.firePressed = true;
    }
    c.fire = c.firePressed;
    if (this.arsenal.gun.mag === 0) c.reloadPressed = true;
    // pick the lean lane that the fewest incoming shots will cross
    const incoming = this.orbs.list.filter((o) => o.alive && o.pos.distanceTo(cam.position) < 12);
    if (incoming.length) {
      let bestL = this.botLean, bestCost = Infinity;
      for (const L of [this.botLean, -1, 0, 1]) {
        let cost = L === this.botLean ? 0 : 0.05;
        for (const o of incoming) if (Math.abs(o.off.x - L * PLAYER.leanDist) < 0.95) cost += 1 / Math.max(1, o.pos.distanceTo(cam.position));
        if (cost < bestCost) { bestCost = cost; bestL = L; }
      }
      if (bestL !== this.botLean && this.gameTime - this.botLeanT > 0.4) { this.botLean = bestL; this.botLeanT = this.gameTime; }
    } else if (this.gameTime - this.botLeanT > 0.6) this.botLean = 0;
    c.lean = this.botLean;
  }

  dispose() {
    const sc = this.r.scene;
    for (const e of this.enemies) e.dispose(sc);
    for (const p of this.props) sc.remove(p.mesh);
    this.boss?.dispose(sc);
    this.orbs.clear();
    this.fx.clear();
    sc.remove(this.worldGroup, this.dynamic, this.sky.mesh, this.ambient.group, this.lights, this.fx.group, this.orbs.group);
    this.worldGroup.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
    this.dynamic.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
    this.worldMat.dispose();
    this.propMat.dispose();
    if (this.view) { this.r.camera.remove(this.view.group); }
    this.r.camera.clear();
  }
}

function setTimeoutGame(s: Session, t: number, fn: () => void) { s.timers.push({ t, fn }); }

/** Level par: what a solid run scores (base points of every scripted enemy x a combo factor). */
export function parOf(level: LevelDef): number {
  let sum = 0;
  const add = (sp: Spawn) => { if (sp.kind in ENEMIES) sum += ENEMIES[sp.kind as keyof typeof ENEMIES].points; };
  for (const b of level.beats) {
    for (const sp of b.spawns ?? []) add(sp);
    for (const w of b.stop?.waves ?? []) for (const sp of w.spawns) add(sp);
    if (b.stop?.boss) sum += 2500;
    if (b.stop) sum += 250;
  }
  return Math.round(sum * SCORING.parFactor);
}

export { WEAPONS };
