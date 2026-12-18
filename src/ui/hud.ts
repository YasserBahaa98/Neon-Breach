// In-game HUD: score, combo, health, ammo, crosshair with hit markers, boss bar, banners.
// Plain DOM, updated only when values change.
import type { RunStats, ComboTier } from '../game/score.ts';
import type { Arsenal } from '../game/weapons.ts';
import { PLAYER } from '../config.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export class Hud {
  private root = $('hud');
  private scoreEl = $('score');
  private comboEl = $('combo');
  private comboN = $('comboN');
  private comboLabel = $('comboLabel');
  private comboBar = $('comboBar');
  private hpEl = $('hp');
  private ammoEl = $('ammo');
  private weaponEl = $('weapon');
  private reserveEl = $('reserve');
  private reloadEl = $('reloadHint');
  private cross = $('cross');
  private marker = $('marker');
  private bannerEl = $('banner');
  private calloutEl = $('callout');
  private bossEl = $('bossbar');
  private hurtEl = $('hurt');
  private shown = { score: -1, mag: -1, reserve: '', weapon: '', hp: -1, boss: '' as string | null };
  private markerT?: ReturnType<typeof setTimeout>;
  private bannerT?: ReturnType<typeof setTimeout>;
  private calloutT?: ReturnType<typeof setTimeout>;
  private scoreShown = 0;
  private scoreTarget = 0;

  show(on: boolean) { this.root.classList.toggle('on', on); }

  reset(stats: RunStats, a: Arsenal, hp: number) {
    this.shown = { score: -1, mag: -1, reserve: '', weapon: '', hp: -1, boss: '' };
    this.scoreShown = this.scoreTarget = stats.score;
    this.scoreEl.textContent = '0';
    this.hpEl.innerHTML = '';
    for (let i = 0; i < PLAYER.maxHp; i++) this.hpEl.append(Object.assign(document.createElement('i'), {}));
    this.hp(hp, false);
    this.weapon(a, false);
    this.ammo(a);
    this.combo(0, { at: 0, mult: 1, label: '', color: '#59f3ff' }, 0);
    this.boss(null, 0);
    this.bannerEl.className = '';
    this.calloutEl.className = '';
  }

  /** Counts the score up smoothly. Call every frame. */
  tick(dt: number) {
    if (this.scoreShown === this.scoreTarget) return;
    const step = Math.max(10, Math.abs(this.scoreTarget - this.scoreShown) * Math.min(1, dt * 12));
    this.scoreShown = this.scoreShown < this.scoreTarget ? Math.min(this.scoreTarget, this.scoreShown + step) : this.scoreTarget;
    this.scoreEl.textContent = Math.round(this.scoreShown).toLocaleString('en-US');
  }

  score(n: number) {
    this.scoreTarget = n;
    this.scoreEl.classList.remove('bump');
    void this.scoreEl.offsetWidth;
    this.scoreEl.classList.add('bump');
  }

  combo(n: number, tier: ComboTier, frac: number) {
    this.comboEl.classList.toggle('on', n >= 2);
    this.comboN.textContent = `${n}`;
    this.comboLabel.textContent = tier.label ? `${tier.label} ×${tier.mult}` : n >= 2 ? 'COMBO' : '';
    this.comboEl.style.setProperty('--c', tier.color);
    this.comboEl.style.setProperty('--s', String(1 + Math.min(n, 40) * 0.012));
    this.comboN.classList.remove('bump');
    void this.comboN.offsetWidth;
    if (n > 0) this.comboN.classList.add('bump');
    this.comboTime(frac);
  }

  comboTime(frac: number) { this.comboBar.style.transform = `scaleX(${Math.max(0, frac)})`; }

  tier(t: ComboTier) {
    this.callout(t.label, `×${t.mult} MULTIPLIER`, t.color);
  }

  callout(text: string, sub = '', color = '#ffffff') {
    this.calloutEl.innerHTML = '';
    const a = document.createElement('b');
    a.textContent = text;
    const b = document.createElement('span');
    b.textContent = sub;
    this.calloutEl.append(a, b);
    this.calloutEl.style.setProperty('--c', color);
    this.calloutEl.className = '';
    void this.calloutEl.offsetWidth;
    this.calloutEl.className = 'on';
    clearTimeout(this.calloutT);
    this.calloutT = setTimeout(() => (this.calloutEl.className = 'out'), 1300);
  }

  hp(hp: number, healed: boolean) {
    const pips = this.hpEl.children;
    for (let i = 0; i < pips.length; i++) pips[i].className = i < hp ? 'full' : 'empty';
    this.hpEl.classList.toggle('low', hp <= 2);
    if (healed) { this.hpEl.classList.remove('heal'); void this.hpEl.offsetWidth; this.hpEl.classList.add('heal'); }
  }

  hurt(side: number) {
    this.hurtEl.style.setProperty('--x', `${50 + side * 30}%`);
    this.hurtEl.classList.remove('on');
    void this.hurtEl.offsetWidth;
    this.hurtEl.classList.add('on');
  }

  weapon(a: Arsenal, anim: boolean) {
    const g = a.gun;
    if (this.shown.weapon === g.def.id && !anim) return;
    this.shown.weapon = g.def.id;
    this.weaponEl.textContent = g.def.name;
    this.root.style.setProperty('--wc', g.def.color);
    this.shown.mag = -1;
    if (anim) { this.weaponEl.classList.remove('swap'); void this.weaponEl.offsetWidth; this.weaponEl.classList.add('swap'); }
  }

  ammo(a: Arsenal) {
    const g = a.gun;
    if (this.shown.weapon !== g.def.id) this.weapon(a, false);
    const reserve = Number.isFinite(g.reserve) ? String(g.reserve) : '∞';
    const key = g.mag * 1000 + (a.reloading > 0 ? 1 : 0);
    if (this.shown.mag !== key || this.shown.reserve !== reserve) {
      this.shown.mag = key;
      this.shown.reserve = reserve;
      if (this.ammoEl.children.length !== g.def.mag) {
        this.ammoEl.innerHTML = '';
        for (let i = 0; i < g.def.mag; i++) this.ammoEl.append(document.createElement('i'));
        this.ammoEl.dataset.n = String(g.def.mag);
      }
      const pips = this.ammoEl.children;
      for (let i = 0; i < pips.length; i++) pips[i].className = i < g.mag ? 'full' : '';
      this.reserveEl.textContent = reserve;
    }
    const empty = g.mag === 0 && a.reloading <= 0;
    this.reloadEl.classList.toggle('on', empty || a.reloading > 0);
    this.reloadEl.textContent = a.reloading > 0 ? 'RELOADING' : g.reserve > 0 ? 'RELOAD!' : 'NO AMMO · SWAP';
  }

  crosshair(x: number, y: number, a: Arsenal, phone: boolean) {
    this.cross.style.transform = `translate(${x}px, ${y}px)`;
    const spread = a.gun.def.spreadDeg;
    this.cross.style.setProperty('--gap', `${8 + spread * 5 + (a.cooldown > 0 ? 4 : 0)}px`);
    this.cross.classList.toggle('busy', a.reloading > 0);
    this.cross.classList.toggle('phone', phone);
    const off = x < 0 || y < 0 || x > innerWidth || y > innerHeight;
    this.cross.classList.toggle('off', off);
  }

  hitMarker(kind: 'hit' | 'head' | 'kill' | 'armor') {
    this.marker.className = '';
    void this.marker.offsetWidth;
    this.marker.className = `on ${kind}`;
    clearTimeout(this.markerT);
    this.markerT = setTimeout(() => (this.marker.className = ''), kind === 'kill' || kind === 'head' ? 260 : 140);
  }

  banner(text: string, sub = '', good = true) {
    this.bannerEl.innerHTML = '';
    const a = document.createElement('b');
    a.textContent = text;
    a.dataset.t = text;
    this.bannerEl.append(a);
    if (sub) { const s = document.createElement('span'); s.textContent = sub; this.bannerEl.append(s); }
    this.bannerEl.className = '';
    void this.bannerEl.offsetWidth;
    this.bannerEl.className = `on ${good ? '' : 'bad'}`;
    clearTimeout(this.bannerT);
    this.bannerT = setTimeout(() => (this.bannerEl.className = 'out'), 1900);
  }

  boss(name: string | null, frac: number) {
    if (name !== this.shown.boss) {
      this.shown.boss = name;
      this.bossEl.classList.toggle('on', !!name);
      if (name) this.bossEl.querySelector('b')!.textContent = name;
    }
    if (name) (this.bossEl.querySelector('i') as HTMLElement).style.transform = `scaleX(${frac})`;
  }

  /** Follow the crosshair element so hit markers sit on it. */
  syncMarker() { this.marker.style.transform = this.cross.style.transform; }
}
