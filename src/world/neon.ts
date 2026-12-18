// The look: flat-shaded low-poly geometry with glowing neon edges, a height-graded fog, and the
// world assembling out of floating polygons ahead of the player and breaking apart behind them.
//
// Every triangle carries its own centre, a random vector and barycentric coordinates, so the
// vertex shader can fly each one in or out on its own and the fragment shader can draw its edges.
import * as THREE from 'three';

/** Uniforms shared by every neon material (camera, fog, time). Updated once per frame. */
export const shared = {
  uCamPos: { value: new THREE.Vector3() },
  uCamDir: { value: new THREE.Vector3(0, 0, -1) },
  /** Distances ahead of the camera where the world starts assembling (far) and is whole (near). */
  uAsmNear: { value: 70 },
  uAsmFar: { value: 120 },
  uTime: { value: 0 },
  uFogLow: { value: new THREE.Color('#05010d') },
  uFogHigh: { value: new THREE.Color('#1a0630') },
  uFogDensity: { value: 0.012 },
};

export interface NeonOpts {
  /** Fly in/out with the camera (scenery). */
  assemble?: boolean;
  /** Has its own 0..1 scatter (uSelf), for enemies that materialise. */
  selfAssemble?: boolean;
  edge?: THREE.ColorRepresentation;
  edgeStrength?: number;
  roughness?: number;
  metalness?: number;
  /** Fresnel-ish rim glow colour, for enemies. */
  rim?: THREE.ColorRepresentation;
  rimStrength?: number;
  transparent?: boolean;
  opacity?: number;
}

export type NeonMaterial = THREE.MeshStandardMaterial & {
  uniforms: {
    uEdge: { value: THREE.Color };
    uEdgeStrength: { value: number };
    uFlash: { value: number };
    uFlashColor: { value: THREE.Color };
    uSelf: { value: number };
    uRim: { value: THREE.Color };
    uRimStrength: { value: number };
  };
};

const VERT_HEAD = /* glsl */ `
attribute vec3 aCenter;
attribute vec4 aRand;
attribute vec3 aBary;
attribute vec3 aGlow;
uniform vec3 uCamPos;
uniform vec3 uCamDir;
uniform float uAsmNear;
uniform float uAsmFar;
uniform float uTime;
uniform float uSelf;
varying vec3 vBary;
varying vec3 vGlow;
varying float vAsm;
varying vec3 vWPos;
vec3 nbRot(vec3 v, vec3 ax, float a) {
  ax = normalize(ax + vec3(0.001));
  float c = cos(a), s = sin(a);
  return v * c + cross(ax, v) * s + ax * dot(ax, v) * (1.0 - c);
}
`;

const VERT_BEGIN = /* glsl */ `
vec3 transformed = vec3(position);
float asmT = 0.0;
float fall = 1.0;
vec4 rnd = aRand / 127.0;
rnd.w = rnd.w * 0.5 + 0.5;
#ifdef NB_ASSEMBLE
{
  vec3 wc = (modelMatrix * vec4(aCenter, 1.0)).xyz;
  float ahead = dot(wc - uCamPos, uCamDir);
  float tA = smoothstep(uAsmNear, uAsmFar, ahead - rnd.w * 22.0);
  float tB = smoothstep(-5.0, -24.0, ahead + rnd.w * 12.0);
  asmT = max(tA, tB);
  if (tB > tA) fall = -0.6;
}
#endif
#ifdef NB_SELF
  asmT = max(asmT, clamp(uSelf * 1.7 - rnd.w * 0.7, 0.0, 1.0));
#endif
if (asmT > 0.0) {
  float e = asmT * asmT;
  vec3 loc = transformed - aCenter;
  loc = nbRot(loc, rnd.xyz, e * 7.0 + sin(uTime + rnd.w * 6.28) * e) * (1.0 - asmT * 0.8);
  vec3 drift = (rnd.xyz * vec3(11.0, 9.0, 11.0) + vec3(0.0, 7.0 * fall, 0.0)) * e;
  transformed = aCenter + loc + drift;
}
vBary = aBary;
vGlow = aGlow;
vAsm = asmT;
`;

const FRAG_HEAD = /* glsl */ `
uniform vec3 uEdge;
uniform float uEdgeStrength;
uniform vec3 uFogLow;
uniform vec3 uFogHigh;
uniform float uFogDensity;
uniform float uFlash;
uniform vec3 uFlashColor;
uniform vec3 uRim;
uniform float uRimStrength;
varying vec3 vBary;
varying vec3 vGlow;
varying float vAsm;
varying vec3 vWPos;
`;

const FRAG_EMISSIVE = /* glsl */ `
#include <emissivemap_fragment>
{
  float bm = min(min(vBary.x, vBary.y), vBary.z);
  float fw = max(fwidth(bm), 1e-4);
  float edge = 1.0 - smoothstep(fw * 0.6, fw * 2.0, bm);
  totalEmissiveRadiance += vGlow * 4.25 * (1.0 + vAsm * 2.0);
  totalEmissiveRadiance += uEdge * edge * uEdgeStrength * (1.0 + vAsm * 5.0);
  totalEmissiveRadiance += uFlashColor * uFlash;
  float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.5);
  totalEmissiveRadiance += uRim * rim * uRimStrength;
}
`;

const FRAG_FOG = /* glsl */ `
{
  vec3 fdir = vWPos - cameraPosition;
  float fdist = length(fdir);
  float ff = 1.0 - exp(-uFogDensity * uFogDensity * fdist * fdist);
  vec3 fcol = mix(uFogLow, uFogHigh, smoothstep(-0.2, 0.55, fdir.y / max(fdist, 1e-3)));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fcol, ff);
}
`;

/** A flat-shaded MeshStandardMaterial with neon edges, glow attributes, custom fog and optional assembly. */
export function neonMaterial(o: NeonOpts = {}): NeonMaterial {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: o.roughness ?? 0.72,
    metalness: o.metalness ?? 0.15,
    fog: false,
    transparent: o.transparent ?? false,
    opacity: o.opacity ?? 1,
  }) as NeonMaterial;
  m.uniforms = {
    uEdge: { value: new THREE.Color(o.edge ?? '#ff2e88') },
    uEdgeStrength: { value: o.edgeStrength ?? 1.4 },
    uFlash: { value: 0 },
    uFlashColor: { value: new THREE.Color('#ffffff') },
    uSelf: { value: 0 },
    uRim: { value: new THREE.Color(o.rim ?? '#000000') },
    uRimStrength: { value: o.rimStrength ?? 0 },
  };
  const defines: string[] = [];
  if (o.assemble) defines.push('NB_ASSEMBLE');
  if (o.selfAssemble) defines.push('NB_SELF');
  m.defines = Object.fromEntries(defines.map((d) => [d, '']));
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared, m.uniforms);
    sh.vertexShader = VERT_HEAD + sh.vertexShader
      .replace('#include <begin_vertex>', VERT_BEGIN)
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = FRAG_HEAD + sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vAsm > 0.985) discard;')
      .replace('#include <emissivemap_fragment>', FRAG_EMISSIVE)
      .replace('#include <fog_fragment>', FRAG_FOG);
  };
  m.customProgramCacheKey = () => `neon:${defines.join(',')}`;
  return m;
}

// ---------------------------------------------------------------------------------------------
// Geometry builder: merges many primitives into one non-indexed geometry with the per-triangle
// attributes the shader needs. Colours are bytes to keep memory down.

export interface PieceOpts {
  /** Emissive colour for the whole piece (neon tubes, signs, windows). */
  glow?: THREE.ColorRepresentation;
  glowScale?: number;
  /** Draw this piece's edges (default true). */
  edges?: boolean;
}

const _c = new THREE.Color();
const _v = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();

let seed = 1;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

export class GeoBuilder {
  private pos: number[] = [];
  private col: number[] = [];
  private glow: number[] = [];
  private bary: number[] = [];
  private cen: number[] = [];
  private rnd: number[] = [];

  get triangles() { return this.pos.length / 9; }

  /** Add any geometry, transformed by `m`. */
  add(geo: THREE.BufferGeometry, m: THREE.Matrix4, color: THREE.ColorRepresentation, o: PieceOpts = {}): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    _c.set(color);
    const cr = Math.round(_c.r * 255), cg = Math.round(_c.g * 255), cb = Math.round(_c.b * 255);
    let gr = 0, gg = 0, gb = 0;
    if (o.glow !== undefined) {
      _c.set(o.glow).multiplyScalar((o.glowScale ?? 1.5) * 60); // the shader multiplies by 4.25: up to ~4x bright
      gr = Math.min(255, Math.round(_c.r)); gg = Math.min(255, Math.round(_c.g)); gb = Math.min(255, Math.round(_c.b));
    }
    const edges = o.edges ?? true;
    const tri = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < p.count; i += 3) {
      for (let k = 0; k < 3; k++) tri[k].fromBufferAttribute(p, i + k).applyMatrix4(m);
      const cx = (tri[0].x + tri[1].x + tri[2].x) / 3, cy = (tri[0].y + tri[1].y + tri[2].y) / 3, cz = (tri[0].z + tri[1].z + tri[2].z) / 3;
      // Hide the diagonal of quads: the longest edge of a right triangle.
      let hide = -1;
      if (!edges) hide = 3;
      else {
        const l = [tri[1].distanceToSquared(tri[2]), tri[0].distanceToSquared(tri[2]), tri[0].distanceToSquared(tri[1])];
        const k = l[0] >= l[1] && l[0] >= l[2] ? 0 : l[1] >= l[2] ? 1 : 2;
        const others = l[0] + l[1] + l[2] - l[k];
        if (Math.abs(others - l[k]) < l[k] * 0.02) hide = k;
      }
      const rx = (rnd() * 2 - 1) * 127, ry = (rnd() * 2 - 1) * 127, rz = (rnd() * 2 - 1) * 127, rw = (rnd() * 2 - 1) * 127;
      for (let k = 0; k < 3; k++) {
        this.pos.push(tri[k].x, tri[k].y, tri[k].z);
        this.cen.push(cx, cy, cz);
        this.col.push(cr, cg, cb);
        this.glow.push(gr, gg, gb);
        this.rnd.push(rx, ry, rz, rw);
        const b = [k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0];
        if (hide === 3) { b[0] += 1; b[1] += 1; b[2] += 1; } else if (hide >= 0) b[hide] += 1;
        this.bary.push(b[0], b[1], b[2]);
      }
    }
    if (g !== geo) g.dispose();
    return this;
  }

  /** Transform helper: position, Euler rotation (radians), scale. */
  static mat(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    return _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz)).clone();
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: THREE.ColorRepresentation, o: PieceOpts & { ry?: number; rx?: number; rz?: number } = {}) {
    return this.add(UNIT_BOX, GeoBuilder.mat(x, y, z, o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, w, h, d), color, o);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('aCenter', new THREE.Float32BufferAttribute(this.cen, 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(this.col), 3, true));
    g.setAttribute('aGlow', new THREE.BufferAttribute(new Uint8Array(this.glow), 3, true));
    g.setAttribute('aRand', new THREE.BufferAttribute(new Int8Array(this.rnd), 4, false));
    g.setAttribute('aBary', new THREE.BufferAttribute(new Uint8Array(this.bary), 3, false));
    g.computeBoundingSphere();
    return g;
  }
}

export const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

/**
 * Scenery, bucketed into 3D cells so each cell is one draw call that the camera frustum can cull.
 * Cells are padded because scattered triangles fly well outside their resting place.
 */
export class World {
  readonly group = new THREE.Group();
  private cells = new Map<string, GeoBuilder>();
  constructor(readonly material: THREE.Material, readonly cell = 48) {}

  /** The builder for the cell containing (x, y, z). */
  at(x: number, y: number, z: number): GeoBuilder {
    const c = this.cell;
    const k = `${Math.floor(x / c)},${Math.floor(y / c)},${Math.floor(z / c)}`;
    let b = this.cells.get(k);
    if (!b) this.cells.set(k, (b = new GeoBuilder()));
    return b;
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: THREE.ColorRepresentation, o: PieceOpts & { ry?: number; rx?: number; rz?: number } = {}) {
    this.at(x, y, z).box(x, y, z, w, h, d, color, o);
  }

  add(geo: THREE.BufferGeometry, m: THREE.Matrix4, color: THREE.ColorRepresentation, o: PieceOpts = {}) {
    _v.setFromMatrixPosition(m);
    this.at(_v.x, _v.y, _v.z).add(geo, m, color, o);
  }

  /** Turn every cell into a mesh. */
  finish(): THREE.Group {
    let tris = 0;
    for (const b of this.cells.values()) {
      tris += b.triangles;
      const g = b.build();
      g.boundingSphere!.radius += 28;
      const mesh = new THREE.Mesh(g, this.material);
      mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
    }
    this.cells.clear();
    this.group.userData.triangles = tris;
    return this.group;
  }
}

/** Reset the per-triangle random sequence so a level always builds the same. */
export const reseed = (s: number) => { seed = Math.max(1, Math.floor(s) % 2147483646); };
