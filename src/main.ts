// Neon Breach: app shell. Screens, transitions, the title flythrough, and the game loop.
import './ui/style.css';
import QRCode from 'qrcode';
import { Renderer, type Quality } from './engine/render.ts';
import { Controls } from './input/controls.ts';
import { Session, AUTOPLAY, type RunResult } from './game/session.ts';
import { Hud } from './ui/hud.ts';
import { audio } from './audio/audio.ts';
import { music } from './audio/music.ts';
import { save } from './game/save.ts';
import { accuracyOf, gradeOf } from './game/score.ts';
import { LEVELS } from './levels/index.ts';
import { ARC_UNLOCK_LEVEL, WEAPONS } from './config.ts';
import type { LevelDef } from './levels/types.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const params = new URLSearchParams(location.search);

const r = new Renderer($('c') as unknown as HTMLCanvasElement);
const controls = new Controls($('c'));
const hud = new Hud();
let session: Session | undefined;
let mode: 'title' | 'play' | 'pause' | 'results' = 'title';
let current: LevelDef | undefined;
let attractI = 0;
let attractT = 0;
let screen = '';

// ---- settings -> systems ------------------------------------------------------------------------
function applySettings() {
  const s = save.settings;
  audio.setVolumes(s.master, s.sfx, s.music);
  if (s.quality !== 'auto') r.setQuality(s.quality);
}
applySettings();

// ---- screens ------------------------------------------------------------------------------------
function show(id: string) {
  screen = id;
  for (const el of document.querySelectorAll<HTMLElement>('#screens .screen')) el.classList.toggle('on', el.id === id);
  if (id === 'levels') renderLevels();
  if (id === 'scores') renderScores();
  if (id === 'settings') renderSettings();
  if (id === 'pair') renderPair();
}

function wipe(then: () => void) {
  const w = $('wipe');
  w.classList.remove('go');
  void w.offsetWidth;
  w.classList.add('go');
  audio.whoosh();
  setTimeout(then, 420);
}

document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-go]');
  if (b) { audio.ui(b.classList.contains('back') ? 'back' : 'select'); show(b.dataset.go!); }
});
document.addEventListener('pointerover', (e) => { if ((e.target as HTMLElement).closest?.('button, .card')) audio.ui('move'); });

// first click: unlock audio (browsers need a gesture) and go to the title
$('pressStart').onclick = () => {
  audio.unlock();
  audio.ui('start');
  controls.connectPhone();
  music.start(LEVELS[attractI].music);
  wipe(() => show('title'));
};

function renderLevels() {
  const box = $('levelCards');
  box.innerHTML = '';
  LEVELS.forEach((l, i) => {
    const locked = i > 0 && !save.isCleared(LEVELS[i - 1].id) && !params.has('unlock');
    const best = save.best(l.id);
    const card = document.createElement('button');
    card.className = `card${locked ? ' locked' : ''}`;
    card.style.setProperty('--a', l.palette.edge);
    card.style.setProperty('--b', l.palette.accents[1] ?? l.palette.edge);
    card.innerHTML = `<small>OPERATION 0${i + 1}</small><b></b><span></span><div class="best"><div>${best ? best.score.toLocaleString('en-US') : '—'}<br/><small style="color:#fff8">BEST</small></div><strong>${best ? best.grade : ''}</strong></div>`;
    card.querySelector('b')!.textContent = l.name;
    card.querySelector('span')!.textContent = l.tagline;
    card.onclick = () => { if (locked) { audio.ui('back'); return; } audio.ui('start'); startLevel(l); };
    box.append(card);
  });
}

function renderScores() {
  const box = $('scoreTables');
  box.innerHTML = '';
  for (const l of LEVELS) {
    const d = document.createElement('div');
    const h = document.createElement('h3');
    h.textContent = l.name;
    d.append(h);
    const t = document.createElement('table');
    const list = save.scores(l.id);
    if (!list.length) { const p = document.createElement('div'); p.className = 'none'; p.textContent = 'No scores yet'; d.append(p); }
    list.forEach((e, i) => {
      const tr = t.insertRow();
      tr.insertCell().textContent = `${i + 1}. ${e.name}`;
      const g = tr.insertCell(); g.textContent = e.grade; g.className = 'g';
      tr.insertCell().textContent = e.score.toLocaleString('en-US');
    });
    d.append(t);
    box.append(d);
  }
}

let returnTo = 'title';
function renderSettings() {
  const s = save.settings;
  const bind = (id: string, key: 'sensitivity' | 'smoothing' | 'master' | 'sfx' | 'music' | 'shake', fmt: (v: number) => string) => {
    const el = $<HTMLInputElement>(id);
    const out = el.nextElementSibling as HTMLOutputElement;
    el.value = String(s[key]);
    out.textContent = fmt(s[key]);
    el.oninput = () => { s[key] = Number(el.value); out.textContent = fmt(s[key]); applySettings(); save.write(); };
  };
  const pct = (v: number) => `${Math.round(v * 100)}`;
  bind('sSens', 'sensitivity', (v) => v.toFixed(2));
  bind('sSmooth', 'smoothing', pct);
  bind('sMaster', 'master', pct);
  bind('sSfx', 'sfx', pct);
  bind('sMusic', 'music', pct);
  bind('sShake', 'shake', pct);
  const tog = (id: string, get: () => string, flip: () => void) => {
    const el = $(id);
    el.textContent = get();
    el.onclick = (e) => { e.preventDefault(); flip(); el.textContent = get(); save.write(); applySettings(); audio.ui('select'); };
  };
  tog('sAssist', () => (s.aimAssist ? 'ON' : 'OFF'), () => (s.aimAssist = !s.aimAssist));
  tog('sTilt', () => (s.tiltLean ? 'ON' : 'OFF'), () => (s.tiltLean = !s.tiltLean));
  const qs: (Quality | 'auto')[] = ['auto', 'high', 'medium', 'low'];
  tog('sQuality', () => s.quality.toUpperCase(), () => (s.quality = qs[(qs.indexOf(s.quality) + 1) % qs.length]));
  $('sRecenter').onclick = (e) => { e.preventDefault(); controls.recenter(); audio.ui('select'); $('sRecenter').textContent = 'DONE'; setTimeout(() => ($('sRecenter').textContent = 'RECENTER NOW'), 900); };
}
$('settingsBack').onclick = () => { audio.ui('back'); show(returnTo); };
for (const b of document.querySelectorAll<HTMLElement>('[data-go="settings"]')) b.addEventListener('click', () => (returnTo = 'title'));

function renderPair() {
  const remote = controls.connectPhone();
  const box = $('qr');
  if (!box.dataset.room) {
    box.dataset.room = remote.room;
    const img = new Image();
    img.alt = 'Scan to pair your phone';
    QRCode.toDataURL(remote.joinUrl, { margin: 1, width: 480, color: { dark: '#07010f', light: '#ffffff' } }).then((u) => (img.src = u));
    const a = document.createElement('a');
    a.href = remote.joinUrl;
    a.target = '_blank';
    a.append(img);
    const code = document.createElement('span');
    code.className = 'code';
    code.textContent = remote.room;
    box.append(a, code);
  }
  pairStatus();
}
function pairStatus() {
  const p = controls.phone;
  const st = $('pairStatus');
  st.textContent = p ? `PHONE CONNECTED · ${p.path === 'relay' ? 'RELAY' : 'DIRECT'}${Number.isFinite(p.rtt) ? ` · ${p.rtt} MS` : ''}` : 'WAITING FOR A PHONE…';
  st.classList.toggle('ok', !!p);
  $('pairState').textContent = p ? 'connected' : 'not paired';
}
setInterval(pairStatus, 1000);
controls.onphone = (on) => {
  pairStatus();
  $('phoneLost').classList.toggle('on', !on && mode === 'play');
  if (on) audio.ui('start');
};

// ---- title flythrough ---------------------------------------------------------------------------
function startAttract(i: number) {
  session?.dispose();
  attractI = i % LEVELS.length;
  session = new Session(LEVELS[attractI], r, controls, { attract: true });
  attractT = 0;
  if (audio.ctx) music.start(LEVELS[attractI].music);
}

// ---- play ---------------------------------------------------------------------------------------
function startLevel(l: LevelDef) {
  current = l;
  wipe(() => {
    session?.dispose();
    for (const el of document.querySelectorAll('#screens .screen')) el.classList.remove('on');
    show('intro');
    $('iNum').textContent = `OPERATION 0${l.index + 1}`;
    $('iName').textContent = l.name;
    $('iTag').textContent = l.tagline;
    session = new Session(l, r, controls, { hud });
    session.onend = onEnd;
    mode = 'play';
    document.body.classList.add('playing');
    hud.show(true);
    music.start(l.music);
    if (save.isCleared(ARC_UNLOCK_LEVEL) && l.id !== ARC_UNLOCK_LEVEL) setTimeout(() => hud.callout(WEAPONS.arc.name, 'SWAP TO EQUIP', WEAPONS.arc.color), 3200);
    setTimeout(() => { if (screen === 'intro') show(''); }, 2600);
  });
}

function pause(on: boolean) {
  if (!session || session.attract) return;
  if (on && mode === 'play') {
    mode = 'pause';
    session.setPaused(true);
    audio.muffle(1);
    document.body.classList.remove('playing');
    show('pause');
  } else if (!on && mode === 'pause') {
    mode = 'play';
    session.setPaused(false);
    audio.muffle(0);
    document.body.classList.add('playing');
    show('');
  }
}
$('pResume').onclick = () => { audio.ui('select'); pause(false); };
$('pRecenter').onclick = () => { controls.recenter(); audio.ui('select'); pause(false); };
$('pSettings').onclick = () => { returnTo = 'pause'; audio.ui('select'); show('settings'); };
$('pRestart').onclick = () => { audio.ui('select'); mode = 'title'; if (current) startLevel(current); };
$('pQuit').onclick = () => { audio.ui('back'); quitToMenu(); };

function quitToMenu() {
  mode = 'title';
  hud.show(false);
  document.body.classList.remove('playing');
  wipe(() => { startAttract(current?.index ?? 0); show('title'); });
}

// ---- results ------------------------------------------------------------------------------------
let lastResult: RunResult | undefined;
function onEnd(res: RunResult) {
  lastResult = res;
  mode = 'results';
  document.body.classList.remove('playing');
  const s = res.stats;
  const grade = gradeOf(s, res.cleared);
  if (res.cleared) save.clear(res.level.id);
  $('rTitle').textContent = res.cleared ? `${res.level.name} · CLEAR` : 'MISSION FAILED';
  const g = $('grade');
  g.textContent = grade;
  g.dataset.g = grade;
  const rows: [string, string][] = [
    ['ENEMIES DOWN', String(s.kills)],
    ['HEADSHOTS', String(s.headshots)],
    ['ACCURACY', `${Math.round(accuracyOf(s) * 100)}%`],
    ['BEST COMBO', `${s.maxCombo}×`],
    ['DAMAGE TAKEN', String(s.damageTaken)],
    ['TIME', `${Math.floor(res.time / 60)}:${String(Math.floor(res.time % 60)).padStart(2, '0')}`],
  ];
  const t = $<HTMLTableElement>('rStats');
  t.innerHTML = '';
  for (const [k, v] of rows) { const tr = t.insertRow(); tr.insertCell().textContent = k; tr.insertCell().textContent = v; }
  const tot = t.insertRow();
  tot.className = 'total';
  tot.insertCell().textContent = 'SCORE';
  const sc = tot.insertCell();
  // count up
  const t0 = performance.now();
  const tick = () => { const k = Math.min(1, (performance.now() - t0) / 1200); sc.textContent = Math.round(s.score * (1 - Math.pow(1 - k, 3))).toLocaleString('en-US'); if (k < 1) requestAnimationFrame(tick); };
  tick();
  g.classList.remove('stamp');
  setTimeout(() => { void g.offsetWidth; g.classList.add('stamp'); audio.slam(); }, 1250);
  const next = LEVELS[res.level.index + 1];
  $('rNext').style.display = res.cleared && next ? '' : 'none';
  $('rNext').textContent = next ? 'NEXT STAGE' : '';
  // high score entry
  const entry = $('entry');
  const qualifies = save.qualifies(res.level.id, s.score);
  entry.classList.toggle('on', qualifies);
  $('rNav').style.display = qualifies ? 'none' : '';
  if (qualifies) buildLetters(save.data.name);
  if (res.cleared && res.level.id === ARC_UNLOCK_LEVEL) setTimeout(() => hud.callout('ARC REPEATER UNLOCKED', 'NEW WEAPON', WEAPONS.arc.color), 1600);
  hud.show(false);
  show('results');
}

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
let tag = ['A', 'C', 'E'];
function buildLetters(name: string) {
  tag = name.padEnd(3, 'A').slice(0, 3).split('');
  const box = $('letters');
  box.innerHTML = '';
  tag.forEach((_, i) => {
    const d = document.createElement('div');
    d.className = 'let';
    const up = document.createElement('button'); up.textContent = '▲';
    const b = document.createElement('b'); b.textContent = tag[i];
    const dn = document.createElement('button'); dn.textContent = '▼';
    const step = (k: number) => { tag[i] = ABC[(ABC.indexOf(tag[i]) + k + ABC.length) % ABC.length]; b.textContent = tag[i]; audio.ui('move'); };
    up.onclick = () => step(1);
    dn.onclick = () => step(-1);
    d.append(up, b, dn);
    box.append(d);
  });
}
$('eOk').onclick = () => {
  const res = lastResult!;
  const name = tag.join('');
  save.data.name = name;
  save.addScore(res.level.id, { name, score: res.stats.score, grade: gradeOf(res.stats, res.cleared), acc: accuracyOf(res.stats), date: Date.now() });
  audio.ui('select');
  $('entry').classList.remove('on');
  $('rNav').style.display = '';
};
$('rNext').onclick = () => { const n = LEVELS[(lastResult?.level.index ?? 0) + 1]; if (n) startLevel(n); };
$('rRetry').onclick = () => { if (lastResult) startLevel(lastResult.level); };
$('rMenu').onclick = () => { audio.ui('back'); quitToMenu(); };

// ---- phone pointer for menus --------------------------------------------------------------------
let hot: HTMLElement | null = null;
function menuPointer() {
  const ptr = $('pointer');
  const usePhone = controls.usingPhone && mode !== 'play';
  ptr.classList.toggle('on', usePhone);
  if (!usePhone) { hot?.classList.remove('hot'); hot = null; return; }
  const p = controls.screen();
  const x = Math.max(0, Math.min(innerWidth - 1, p.x)), y = Math.max(0, Math.min(innerHeight - 1, p.y));
  ptr.style.transform = `translate(${x}px, ${y}px)`;
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('button, .card, input[type=range]') ?? null;
  if (el !== hot) { hot?.classList.remove('hot'); hot = el; hot?.classList.add('hot'); if (el) audio.ui('move'); }
  if (controls.firePressed && el) {
    if (el instanceof HTMLInputElement) {
      const rc = el.getBoundingClientRect();
      const k = Math.max(0, Math.min(1, (x - rc.left) / rc.width));
      el.value = String(Number(el.min) + k * (Number(el.max) - Number(el.min)));
      el.dispatchEvent(new Event('input'));
    } else el.click();
  }
}

// ---- loop ---------------------------------------------------------------------------------------
let last = performance.now();
let fpsAcc = 0, fpsN = 0, autoQ = 0, autoT = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  controls.update(dt);
  if (controls.pausePressed) { if (mode === 'play') pause(true); else if (mode === 'pause') pause(false); }
  menuPointer();
  if (session) {
    session.update(dt);
    if (session.attract) {
      attractT += dt;
      if (attractT > 28) wipe(() => startAttract(attractI + 1));
    } else hud.tick(dt);
  }
  controls.endFrame();
  // fps + automatic quality
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 1) {
    const fps = fpsN / fpsAcc;
    if (params.has('fps')) $('fps').textContent = `${fps.toFixed(0)} fps · ${r.quality}`;
    fpsAcc = 0; fpsN = 0;
    if (save.settings.quality === 'auto' && mode === 'play') {
      autoT++;
      if (fps < 48 && autoT > 3) { autoQ++; autoT = 0; if (r.quality === 'high') r.setQuality('medium'); else if (r.quality === 'medium' && autoQ > 2) r.setQuality('low'); }
    }
  }
}

// boot
startAttract(Number(params.get('attract') ?? 0));
show('press');
requestAnimationFrame(frame);

// Test hooks: ?level=N starts a level straight away (audio needs a click first).
if (params.has('level')) {
  const l = LEVELS[Number(params.get('level'))];
  if (l) setTimeout(() => { if (!params.has('nophone')) controls.connectPhone(); startLevel(l); }, 300);
}
(window as unknown as { __nb: unknown }).__nb = { get session() { return session; }, controls, LEVELS, startLevel, save, AUTOPLAY };
