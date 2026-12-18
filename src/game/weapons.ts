// The player's guns: ammo, reloads, swapping, and the first-person model with recoil,
// muzzle flash and reload animation. Shots are hit-scan; Session does the hit tests.
import * as THREE from 'three';
import { WEAPONS, type WeaponDef, type WeaponId } from '../config.ts';
import { neonMaterial } from '../world/neon.ts';
import { gun } from './models.ts';
import { GLOW_TEX } from './fx.ts';
import { damp } from '../engine/math.ts';

export interface GunState { def: WeaponDef; mag: number; reserve: number; owned: boolean }

export class Arsenal {
  readonly guns: GunState[];
  current = 0;
  cooldown = 0;
  reloading = 0;
  swapping = 0;
  private pendingSwap = -1;

  constructor(arcOwned: boolean) {
    this.guns = (['pistol', 'shotgun', 'arc'] as WeaponId[]).map((id) => ({ def: WEAPONS[id], mag: WEAPONS[id].mag, reserve: WEAPONS[id].reserve, owned: id !== 'arc' || arcOwned }));
  }

  get gun() { return this.guns[this.current]; }
  get busy() { return this.reloading > 0 || this.swapping > 0; }

  update(dt: number) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.reloading > 0) {
      this.reloading -= dt;
      if (this.reloading <= 0) {
        const g = this.gun;
        const need = g.def.mag - g.mag;
        const take = Math.min(need, g.reserve);
        g.mag += take;
        if (Number.isFinite(g.reserve)) g.reserve -= take;
        this.reloading = 0;
      }
    }
    if (this.swapping > 0) {
      const before = this.swapping;
      this.swapping -= dt;
      if (before > 0.16 && this.swapping <= 0.16 && this.pendingSwap >= 0) { this.current = this.pendingSwap; this.pendingSwap = -1; }
      if (this.swapping < 0) this.swapping = 0;
    }
  }

  /** Can fire now? Consumes a round if so. */
  tryFire(): 'fired' | 'empty' | 'busy' {
    if (this.busy || this.cooldown > 0) return 'busy';
    const g = this.gun;
    if (g.mag <= 0) return 'empty';
    g.mag--;
    this.cooldown = g.def.cooldown;
    return 'fired';
  }

  canReload() { const g = this.gun; return !this.busy && g.mag < g.def.mag && g.reserve > 0; }
  reload(): boolean {
    if (!this.canReload()) return false;
    this.reloading = this.gun.def.reload;
    return true;
  }

  /** Next owned gun, skipping empty ones. */
  swap(to?: number): boolean {
    if (this.swapping > 0) return false;
    let next = to ?? this.current;
    if (to === undefined) {
      for (let i = 1; i <= this.guns.length; i++) {
        const k = (this.current + i) % this.guns.length;
        const g = this.guns[k];
        if (g.owned && (g.mag > 0 || g.reserve > 0)) { next = k; break; }
      }
    }
    if (next === this.current || !this.guns[next].owned) return false;
    this.reloading = 0;
    this.pendingSwap = next;
    this.swapping = 0.32;
    return true;
  }

  addAmmo() {
    for (const g of this.guns) if (g.owned && Number.isFinite(g.reserve)) g.reserve = Math.min(g.def.maxReserve, g.reserve + g.def.mag * 2);
  }
}

/** The gun in your hand: points at the crosshair, kicks, flashes, dips to reload. */
export class ViewModel {
  readonly group = new THREE.Group();
  private models: THREE.Group[] = [];
  private muzzles: THREE.Vector3[] = [];
  private flash: THREE.Sprite;
  private light: THREE.PointLight;
  private recoil = 0;
  private recoilV = 0;
  private flashT = 0;
  private sway = new THREE.Vector2();
  private pitchKick = 0;
  private aim = new THREE.Vector2();

  constructor(camera: THREE.Camera) {
    camera.add(this.group);
    this.group.scale.setScalar(0.72);
    for (const id of ['pistol', 'shotgun', 'arc'] as const) {
      const m = gun(id, WEAPONS[id].color);
      const mat = neonMaterial({ edge: WEAPONS[id].color, edgeStrength: 1.1, roughness: 0.35, metalness: 0.6 });
      const mesh = new THREE.Mesh(m.geo, mat);
      const holder = new THREE.Group();
      holder.add(mesh);
      holder.visible = false;
      this.group.add(holder);
      this.models.push(holder);
      this.muzzles.push(m.muzzle);
    }
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW_TEX, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false }));
    this.flash.renderOrder = 10;
    this.group.add(this.flash);
    this.light = new THREE.PointLight(0xffffff, 0, 8, 2);
    this.group.add(this.light);
  }

  /** World position of the current muzzle. */
  muzzleWorld(i: number, target = new THREE.Vector3()) {
    return this.models[i].children[0].localToWorld(target.copy(this.muzzles[i]));
  }

  fire(i: number, def: WeaponDef) {
    this.recoilV += def.kick * 0.6;
    this.pitchKick += def.kick;
    this.flashT = 1;
    this.flash.material.color.set(def.color).multiplyScalar(4);
    this.flash.material.rotation = Math.random() * Math.PI;
    this.light.color.set(def.color);
    this.flash.scale.setScalar(i === 1 ? 0.5 : 0.28);
  }

  update(dt: number, a: Arsenal, aimNdc: { x: number; y: number }, lean: number) {
    const i = a.current;
    this.models.forEach((m, k) => (m.visible = k === i));
    // spring recoil
    for (let t = dt; t > 0; t -= 1 / 120) {
      const h = Math.min(t, 1 / 120);
      this.recoilV += (-this.recoil * 260 - this.recoilV * 22) * h;
      this.recoil += this.recoilV * h;
    }
    this.pitchKick = damp(this.pitchKick, 0, 0.08, dt);
    this.aim.x = damp(this.aim.x, aimNdc.x, 0.05, dt);
    this.aim.y = damp(this.aim.y, aimNdc.y, 0.05, dt);
    this.sway.x = damp(this.sway.x, lean * 0.08, 0.1, dt);
    const holder = this.models[i];
    const reload = a.reloading > 0 ? Math.sin(Math.min(1, 1 - a.reloading / a.gun.def.reload) * Math.PI) : 0;
    const swap = a.swapping > 0 ? Math.sin((1 - a.swapping / 0.32) * Math.PI) : 0;
    // rest pose lower right; drift towards the crosshair so the barrel follows your aim
    holder.position.set(0.3 + this.aim.x * 0.1 - this.sway.x, -0.21 + this.aim.y * 0.06 - reload * 0.12 - swap * 0.3, -0.42 + this.recoil * 0.06);
    holder.rotation.set(this.aim.y * 0.35 + this.recoil * 0.4 + reload * 0.9, -this.aim.x * 0.45 + 0.05, reload * 0.5 + this.sway.x * 1.5);
    this.flashT = Math.max(0, this.flashT - dt * 22);
    this.flash.material.opacity = this.flashT;
    this.flash.position.copy(this.muzzles[i]).applyEuler(holder.rotation).add(holder.position);
    this.light.position.copy(this.flash.position);
    this.light.intensity = this.flashT * 30;
  }

  get kick() { return this.pitchKick; }
}
