// Visual effects pools: glowing shards (kills), sparks (impacts), tracers, flashes, shockwave
// rings and floating score text. Everything is pooled; nothing is allocated per shot.
import * as THREE from 'three';

const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _c = new THREE.Color();

function glowTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,0.6)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export const GLOW_TEX = glowTexture();

interface Shard { life: number; max: number; p: THREE.Vector3; v: THREE.Vector3; axis: THREE.Vector3; spin: number; rot: number; size: number; color: THREE.Color; drag: number; grav: number }

/** Tetrahedron shards that burst from shattered enemies and objects. */
class Shards {
  readonly mesh: THREE.InstancedMesh;
  private list: Shard[] = [];
  private free: number[] = [];
  constructor(readonly max = 2400) {
    const geo = new THREE.TetrahedronGeometry(1, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < max; i++) {
      this.list.push({ life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), axis: new THREE.Vector3(1, 0, 0), spin: 0, rot: 0, size: 0, color: new THREE.Color(), drag: 1, grav: 9 });
      this.free.push(max - 1 - i);
      this.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
    }
  }
  spawn(at: THREE.Vector3, vel: THREE.Vector3, color: THREE.ColorRepresentation, size: number, life: number, grav = 9, intensity = 3) {
    const i = this.free.pop();
    if (i === undefined) return;
    const s = this.list[i];
    s.life = s.max = life * (0.7 + Math.random() * 0.6);
    s.p.copy(at);
    s.v.copy(vel);
    s.axis.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    s.spin = (Math.random() - 0.5) * 24;
    s.rot = Math.random() * 6;
    s.size = size * (0.5 + Math.random());
    s.color.set(color).multiplyScalar(intensity);
    s.drag = 0.6 + Math.random() * 0.8;
    s.grav = grav;
    this.mesh.setColorAt(i, s.color);
  }
  update(dt: number) {
    let any = false;
    for (let i = 0; i < this.max; i++) {
      const s = this.list[i];
      if (s.life <= 0) continue;
      any = true;
      s.life -= dt;
      if (s.life <= 0) { this.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0)); this.free.push(i); continue; }
      s.v.y -= s.grav * dt;
      s.v.multiplyScalar(Math.exp(-s.drag * dt));
      s.p.addScaledVector(s.v, dt);
      s.rot += s.spin * dt;
      const k = s.life / s.max;
      const sc = s.size * Math.min(1, k * 2.5);
      _q.setFromAxisAngle(s.axis, s.rot);
      this.mesh.setMatrixAt(i, _m.compose(s.p, _q, _s.set(sc, sc, sc)));
      _c.copy(s.color).multiplyScalar(0.35 + 0.65 * k);
      this.mesh.setColorAt(i, _c);
    }
    if (any) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; }
  }
}

/** Streaky sparks drawn as line segments, stretched along their velocity. */
class Sparks {
  readonly lines: THREE.LineSegments;
  private pos: Float32Array;
  private col: Float32Array;
  private p: Float32Array; // x y z vx vy vz life max r g b
  private n = 0;
  constructor(readonly max = 900) {
    this.pos = new Float32Array(max * 6);
    this.col = new Float32Array(max * 6);
    this.p = new Float32Array(max * 11);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.lines.frustumCulled = false;
  }
  spawn(at: THREE.Vector3, vel: THREE.Vector3, color: THREE.ColorRepresentation, life = 0.35) {
    const i = this.n < this.max ? this.n++ : Math.floor(Math.random() * this.max);
    const o = i * 11;
    _c.set(color).multiplyScalar(4);
    this.p.set([at.x, at.y, at.z, vel.x, vel.y, vel.z, life, life, _c.r, _c.g, _c.b], o);
  }
  update(dt: number) {
    const p = this.p;
    let w = 0;
    for (let i = 0; i < this.n; i++) {
      const o = i * 11;
      p[o + 6] -= dt;
      if (p[o + 6] <= 0) continue;
      p[o + 4] -= 12 * dt;
      p[o] += p[o + 3] * dt; p[o + 1] += p[o + 4] * dt; p[o + 2] += p[o + 5] * dt;
      if (w !== i) p.copyWithin(w * 11, o, o + 11);
      const q = w * 11, k = p[q + 6] / p[q + 7];
      const v = w * 6;
      this.pos[v] = p[q]; this.pos[v + 1] = p[q + 1]; this.pos[v + 2] = p[q + 2];
      this.pos[v + 3] = p[q] - p[q + 3] * 0.035; this.pos[v + 4] = p[q + 1] - p[q + 4] * 0.035; this.pos[v + 5] = p[q + 2] - p[q + 5] * 0.035;
      this.col[v] = p[q + 8] * k; this.col[v + 1] = p[q + 9] * k; this.col[v + 2] = p[q + 10] * k;
      this.col[v + 3] = 0; this.col[v + 4] = 0; this.col[v + 5] = 0;
      w++;
    }
    this.n = w;
    const g = this.lines.geometry;
    g.setDrawRange(0, w * 2);
    (g.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (g.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }
}

interface Timed<T> { obj: T; life: number; max: number; active: boolean }

/** A pool of N objects with a lifetime each. */
class Pool<T extends THREE.Object3D> {
  items: Timed<T>[] = [];
  constructor(make: () => T, n: number, readonly parent: THREE.Object3D) {
    for (let i = 0; i < n; i++) {
      const obj = make();
      obj.visible = false;
      parent.add(obj);
      this.items.push({ obj, life: 0, max: 1, active: false });
    }
  }
  take(life: number): T {
    let it = this.items.find((x) => !x.active);
    if (!it) it = this.items.reduce((a, b) => (a.life < b.life ? a : b));
    it.active = true; it.life = it.max = life; it.obj.visible = true;
    return it.obj;
  }
  update(dt: number, fn: (obj: T, k: number) => void) {
    for (const it of this.items) {
      if (!it.active) continue;
      it.life -= dt;
      if (it.life <= 0) { it.active = false; it.obj.visible = false; continue; }
      fn(it.obj, it.life / it.max);
    }
  }
}

export class Fx {
  readonly group = new THREE.Group();
  readonly shards = new Shards();
  readonly sparks = new Sparks();
  private tracers: Pool<THREE.Mesh>;
  private flashes: Pool<THREE.Sprite>;
  private rings: Pool<THREE.Mesh>;
  private beams: Pool<THREE.Mesh>;
  private texts: { el: HTMLDivElement; p: THREE.Vector3; life: number; max: number }[] = [];
  private textLayer: HTMLElement;

  constructor(textLayer: HTMLElement) {
    this.textLayer = textLayer;
    this.group.add(this.shards.mesh, this.sparks.lines);
    const tracerGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
    this.tracers = new Pool(() => new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })), 32, this.group);
    this.flashes = new Pool(() => new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW_TEX, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })), 40, this.group);
    const ringGeo = new THREE.RingGeometry(0.85, 1, 48);
    this.rings = new Pool(() => new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })), 16, this.group);
    const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).translate(0, 0.5, 0);
    this.beams = new Pool(() => new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })), 8, this.group);
  }

  /** A bright streak from `a` to `b`. */
  tracer(a: THREE.Vector3, b: THREE.Vector3, color: THREE.ColorRepresentation, width = 0.03, life = 0.08) {
    const t = this.tracers.take(life);
    t.position.copy(a);
    t.lookAt(b);
    const len = a.distanceTo(b);
    t.scale.set(width, width, len);
    t.userData.w = width;
    (t.material as THREE.MeshBasicMaterial).color.set(color).multiplyScalar(5);
  }

  flash(at: THREE.Vector3, color: THREE.ColorRepresentation, size: number, life = 0.12) {
    const f = this.flashes.take(life);
    f.position.copy(at);
    f.scale.setScalar(size);
    f.userData.size = size;
    f.material.color.set(color).multiplyScalar(3);
    f.material.rotation = Math.random() * 6;
  }

  /** An expanding ring facing `normal`. */
  ring(at: THREE.Vector3, normal: THREE.Vector3, color: THREE.ColorRepresentation, size: number, life = 0.4) {
    const r = this.rings.take(life);
    r.position.copy(at);
    r.lookAt(_v.copy(at).add(normal));
    r.userData.size = size;
    (r.material as THREE.MeshBasicMaterial).color.set(color).multiplyScalar(3);
  }

  /** A vertical light column (rappel lines, teleports). */
  beam(at: THREE.Vector3, height: number, color: THREE.ColorRepresentation, radius = 0.04, life = 1) {
    const b = this.beams.take(life);
    b.position.copy(at);
    b.scale.set(radius, height, radius);
    b.userData.r = radius;
    (b.material as THREE.MeshBasicMaterial).color.set(color).multiplyScalar(2.5);
  }

  /** Shatter: a burst of glowing shards and sparks. */
  shatter(at: THREE.Vector3, color: THREE.ColorRepresentation, n = 40, force = 6, size = 0.12, dir?: THREE.Vector3) {
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).normalize().multiplyScalar(force * (0.3 + Math.random()));
      if (dir) v.addScaledVector(dir, force * 0.6 * Math.random());
      const p = _v.copy(at).add(new THREE.Vector3((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.6));
      this.shards.spawn(p, v, Math.random() < 0.2 ? '#ffffff' : color, size, 1.2 + Math.random() * 0.8);
    }
    for (let i = 0; i < n / 2; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar(force * 2 * Math.random());
      this.sparks.spawn(at, v, color, 0.5);
    }
    this.flash(at, color, 2.2, 0.15);
  }

  /** Small spray at a bullet impact, bouncing off `normal`. */
  impact(at: THREE.Vector3, normal: THREE.Vector3, color: THREE.ColorRepresentation, n = 8) {
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(5).addScaledVector(normal, 4 + Math.random() * 4);
      this.sparks.spawn(at, v, color, 0.25 + Math.random() * 0.2);
    }
    this.flash(at, color, 0.6, 0.07);
  }

  /** Floating text at a world position (score popups). */
  text(at: THREE.Vector3, s: string, cls = '', life = 0.9) {
    const el = document.createElement('div');
    el.className = `pop ${cls}`;
    el.textContent = s;
    this.textLayer.append(el);
    this.texts.push({ el, p: at.clone(), life, max: life });
    if (this.texts.length > 24) { const t = this.texts.shift()!; t.el.remove(); }
  }

  update(dt: number, cam: THREE.Camera) {
    this.shards.update(dt);
    this.sparks.update(dt);
    this.tracers.update(dt, (t, k) => { const w = (t.userData.w as number) * k; t.scale.x = t.scale.y = w; (t.material as THREE.MeshBasicMaterial).opacity = k; });
    this.flashes.update(dt, (f, k) => { f.scale.setScalar((f.userData.size as number) * (0.6 + 0.4 * k)); f.material.opacity = k; });
    this.rings.update(dt, (r, k) => { r.scale.setScalar((r.userData.size as number) * (1.2 - k)); (r.material as THREE.MeshBasicMaterial).opacity = k; });
    this.beams.update(dt, (b, k) => { (b.material as THREE.MeshBasicMaterial).opacity = Math.min(1, k * 3); });
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) { t.el.remove(); this.texts.splice(i, 1); continue; }
      t.p.y += dt * 0.8;
      _v.copy(t.p).project(cam);
      if (_v.z > 1) { t.el.style.opacity = '0'; continue; }
      const k = t.life / t.max;
      t.el.style.transform = `translate(${((_v.x + 1) / 2) * innerWidth}px, ${((1 - _v.y) / 2) * innerHeight}px) translate(-50%, -50%) scale(${0.8 + 0.4 * Math.min(1, (1 - k) * 6)})`;
      t.el.style.opacity = String(Math.min(1, k * 2.5));
    }
  }

  clear() {
    for (const t of this.texts) t.el.remove();
    this.texts = [];
  }
}
