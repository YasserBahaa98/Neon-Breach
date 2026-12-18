// Sky dome (gradient + far skyline + sun/planet + stars) and ambient particles (rain, dust,
// bubbles, space debris). Both follow the camera and cost one draw call each.
import * as THREE from 'three';
import { shared } from './neon.ts';

export type Skyline = 'city' | 'mesa' | 'reef' | 'space';

export interface SkyOpts {
  zenith: THREE.ColorRepresentation;
  sun: THREE.ColorRepresentation;
  sunDir: [number, number, number];
  sunSize: number;
  skyline: Skyline;
  skylineColor: THREE.ColorRepresentation;
  windows: THREE.ColorRepresentation;
  stars: number;
}

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vDir = wp.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * wp;
  gl_Position.z = gl_Position.w; // always at the far plane
}`;

const SKY_FRAG = /* glsl */ `
uniform vec3 uFogLow;
uniform vec3 uFogHigh;
uniform vec3 uZenith;
uniform vec3 uSun;
uniform vec3 uSunDir;
uniform float uSunSize;
uniform vec3 uSkyCol;
uniform vec3 uWin;
uniform float uStars;
uniform float uTime;
uniform int uMode;
varying vec3 vDir;
float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 d = normalize(vDir);
  float y = d.y;
  vec3 col = mix(uFogLow, uFogHigh, smoothstep(-0.2, 0.55, y));
  col = mix(col, uZenith, smoothstep(0.35, 1.0, y));
  // stars
  vec2 sp = vec2(atan(d.x, d.z) * 180.0, y * 180.0);
  float st = h2(floor(sp));
  float tw = 0.6 + 0.4 * sin(uTime * 2.0 + st * 40.0);
  col += vec3(step(1.0 - 0.0035 * uStars, st) * smoothstep(0.02, 0.3, y) * tw * 1.4);
  // sun / moon / planet
  float sd = dot(d, normalize(uSunDir));
  float disc = smoothstep(1.0 - uSunSize, 1.0 - uSunSize * 0.92, sd);
  float halo = pow(max(sd, 0.0), 24.0 / uSunSize * 0.02) * 0.0;
  if (uMode == 0 || uMode == 1) {
    // synth sun with horizontal cuts
    float band = step(0.5, fract((y - normalize(uSunDir).y) * 90.0 + uTime * 0.2));
    float lower = step(y, normalize(uSunDir).y);
    disc *= mix(1.0, band, lower * smoothstep(0.0, -0.06, y - normalize(uSunDir).y));
  }
  col = mix(col, uSun * 1.6, disc);
  col += uSun * pow(max(sd, 0.0), 12.0) * 0.35 + halo;
  if (uMode == 3) {
    // planet rim glow + ring
    float rim = smoothstep(1.0 - uSunSize * 1.04, 1.0 - uSunSize, sd) * (1.0 - disc);
    col += uSun * rim * 2.0;
    float bandsP = 0.5 + 0.5 * sin(y * 140.0 + d.x * 30.0);
    col = mix(col, col * (0.75 + 0.25 * bandsP), disc);
  }
  // far skyline silhouette
  float az = atan(d.x, d.z);
  float hgt = 0.0;
  if (uMode == 0) {
    float i = floor(az * 70.0);
    hgt = 0.012 + pow(h1(i), 3.0) * 0.09 + h1(i + 91.0) * 0.015;
    if (y < hgt && y > -0.4) {
      col = uSkyCol;
      vec2 w = vec2(az * 900.0, y * 520.0);
      float lit = step(0.62, h2(floor(w))) * step(0.3, fract(w.x)) * step(0.35, fract(w.y));
      col += uWin * lit * (0.5 + 0.5 * h1(i)) * 1.3;
      col = mix(col, uFogLow, 0.35);
    }
  } else if (uMode == 1) {
    hgt = 0.03 + 0.05 * (0.5 + 0.5 * sin(az * 3.0)) * (0.6 + 0.4 * sin(az * 11.0 + 1.3));
    hgt = floor(hgt * 90.0) / 90.0;
    if (y < hgt) col = mix(uSkyCol, uFogLow, 0.25 + 0.4 * smoothstep(hgt - 0.08, hgt, y));
  } else if (uMode == 2) {
    // caustic shimmer from above
    float c = sin(d.x * 40.0 + uTime) * sin(d.z * 40.0 - uTime * 1.3);
    col += uWin * smoothstep(0.4, 1.0, c) * smoothstep(0.1, 0.9, y) * 0.35;
  }
  gl_FragColor = vec4(col, 1.0);
}`;

export class Sky {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  constructor() {
    this.material = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uFogLow: shared.uFogLow, uFogHigh: shared.uFogHigh, uTime: shared.uTime,
        uZenith: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 0.1, -1) },
        uSunSize: { value: 0.04 }, uSkyCol: { value: new THREE.Color() }, uWin: { value: new THREE.Color() }, uStars: { value: 1 }, uMode: { value: 0 },
      },
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), this.material);
    this.mesh.renderOrder = -10;
    this.mesh.frustumCulled = false;
  }
  set(o: SkyOpts) {
    const u = this.material.uniforms;
    u.uZenith.value.set(o.zenith); u.uSun.value.set(o.sun); u.uSunDir.value.set(...o.sunDir).normalize();
    u.uSunSize.value = o.sunSize; u.uSkyCol.value.set(o.skylineColor); u.uWin.value.set(o.windows); u.uStars.value = o.stars;
    u.uMode.value = ({ city: 0, mesa: 1, reef: 2, space: 3 } as const)[o.skyline];
  }
  update(cam: THREE.Vector3) { this.mesh.position.copy(cam); }
}

export type AmbientKind = 'rain' | 'dust' | 'bubbles' | 'debris' | 'none';

const AMB_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime;
uniform vec3 uCam;
uniform vec3 uVel;
uniform vec3 uBox;
uniform float uStreak;
uniform float uSize;
varying float vA;
void main() {
  vec3 p = aSeed.xyz * uBox - uVel * uTime;
  p = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5 + uCam; // wrap round the camera
  p += uVel * position.y * uStreak;                          // line end
  p.x += sin(uTime * 0.7 + aSeed.w * 30.0) * 0.4 * (1.0 - uStreak * 10.0);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * (0.5 + aSeed.w) * 40.0 / -mv.z;
  vA = (0.4 + 0.6 * aSeed.w) * smoothstep(60.0, 8.0, -mv.z) * smoothstep(0.5, 3.0, -mv.z);
}`;
const AMB_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uRound;
varying float vA;
void main() {
  float a = vA;
  if (uRound > 0.5) { vec2 c = gl_PointCoord - 0.5; float r = length(c); a *= smoothstep(0.5, 0.2, r); if (uRound > 1.5) a *= 0.4 + smoothstep(0.25, 0.45, r); }
  gl_FragColor = vec4(uColor * a, a);
}`;

/** Rain streaks (lines) or drifting points, wrapped in a box that follows the camera. */
export class Ambient {
  readonly group = new THREE.Group();
  private mat?: THREE.ShaderMaterial;
  set(kind: AmbientKind, color: THREE.ColorRepresentation) {
    this.group.clear();
    this.mat?.dispose();
    this.mat = undefined;
    if (kind === 'none') return;
    const rain = kind === 'rain';
    const n = rain ? 2600 : kind === 'debris' ? 1400 : 900;
    const seeds = new Float32Array(n * 4 * (rain ? 2 : 1));
    const pos = new Float32Array(n * 3 * (rain ? 2 : 1));
    for (let i = 0; i < n; i++) {
      const s = [Math.random(), Math.random(), Math.random(), Math.random()];
      for (let k = 0; k < (rain ? 2 : 1); k++) {
        seeds.set(s, (i * (rain ? 2 : 1) + k) * 4);
        pos[(i * (rain ? 2 : 1) + k) * 3 + 1] = k; // 0 = head, 1 = tail
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    const vel = { rain: [3, -38, 4], dust: [-2.5, 0.3, 1.5], bubbles: [0, 1.6, 0], debris: [0, -6, 0], none: [0, 0, 0] }[kind];
    this.mat = new THREE.ShaderMaterial({
      vertexShader: AMB_VERT, fragmentShader: AMB_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: shared.uTime, uCam: shared.uCamPos, uVel: { value: new THREE.Vector3(...vel) },
        uBox: { value: new THREE.Vector3(60, rain ? 40 : 30, 60) }, uStreak: { value: rain ? 0.028 : 0 },
        uSize: { value: kind === 'bubbles' ? 5 : kind === 'debris' ? 3 : 2.2 }, uColor: { value: new THREE.Color(color) },
        uRound: { value: kind === 'bubbles' ? 2 : 1 },
      },
    });
    const obj = rain ? new THREE.LineSegments(g, this.mat) : new THREE.Points(g, this.mat);
    obj.frustumCulled = false;
    this.group.add(obj);
  }
}
