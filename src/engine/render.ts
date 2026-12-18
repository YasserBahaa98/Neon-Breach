// Renderer and post-processing: bloom, chromatic aberration, vignette, film grain, tone mapping.
import * as THREE from 'three';
import { BlendFunction, BloomEffect, ChromaticAberrationEffect, EffectComposer, EffectPass, NoiseEffect, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';

export type Quality = 'high' | 'medium' | 'low';

export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 1200);
  readonly composer: EffectComposer;
  readonly bloom: BloomEffect;
  readonly chroma: ChromaticAberrationEffect;
  readonly vignette: VignetteEffect;
  readonly grain: NoiseEffect;
  private renderPass: RenderPass;
  quality: Quality = 'high';
  /** Extra chromatic aberration (decays), e.g. when hurt. */
  chromaKick = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance', antialias: false, stencil: false, depth: true });
    this.gl.setClearColor(0x000000, 1);
    this.gl.toneMapping = THREE.NoToneMapping;
    this.composer = new EffectComposer(this.gl, { frameBufferType: THREE.HalfFloatType, multisampling: 4 });
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.55, luminanceSmoothing: 0.25, intensity: 1.35, radius: 0.72 });
    this.chroma = new ChromaticAberrationEffect({ offset: new THREE.Vector2(0.0006, 0.0006), radialModulation: true, modulationOffset: 0.25 });
    this.vignette = new VignetteEffect({ offset: 0.32, darkness: 0.72 });
    this.grain = new NoiseEffect({ premultiply: true, blendFunction: BlendFunction.SCREEN });
    this.grain.blendMode.opacity.value = 0.22;
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.AGX });
    this.composer.addPass(new EffectPass(this.camera, this.bloom, tone, this.vignette));
    this.composer.addPass(new EffectPass(this.camera, this.chroma, this.grain));
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  setQuality(q: Quality) {
    this.quality = q;
    this.composer.multisampling = q === 'high' ? 4 : q === 'medium' ? 2 : 0;
    this.bloom.resolution.preferredHeight = q === 'low' ? 360 : 480;
    this.resize();
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    const pr = Math.min(devicePixelRatio, this.quality === 'high' ? 1.5 : this.quality === 'medium' ? 1.15 : 0.85);
    this.gl.setPixelRatio(pr);
    this.composer.setSize(w, h, true);
    this.gl.setSize(w, h, true);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render(dt: number) {
    this.chromaKick = Math.max(0, this.chromaKick - dt * 2.5);
    const o = 0.0006 + this.chromaKick * 0.012;
    this.chroma.offset.set(o, o * 0.6);
    this.composer.render(dt);
  }
}
