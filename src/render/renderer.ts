import type {World} from '../sim/world';
import {compile, freeTarget, type Program, type Target, target} from './gl';
import * as S from './shaders';

export type Camera = {x: number; y: number; viewW: number; viewH: number};

export type Effect = {x: number; y: number; radius: number; born: number; duration: number; hue: number; kind: 0 | 1 | 2 | 3};
export const FX_RIPPLE = 0, FX_BIRTH = 1, FX_KILL = 2, FX_SPECIES = 3;

const VISUAL_SCALE = 1.7; // bodies are drawn a little larger than their physical radius
const A_STRIDE = 12; // floats per creature instance

/**
 * WebGL2 renderer. Passes per frame:
 *   trails (fade + glow)  →  scene (water, trails, plankton, creatures, effects)
 *   →  bloom (bright pass, blur at 1/4 and 1/8)  →  composite (tone map, vignette).
 */
export class Renderer {
  readonly gl: WebGL2RenderingContext;
  private hdr: boolean;
  private bg: Program;
  private food: Program;
  private creature: Program;
  private fx: Program;
  private fade: Program;
  private copy: Program;
  private bright: Program;
  private blur: Program;
  private composite: Program;
  private quad: WebGLBuffer;
  private foodVao: WebGLVertexArrayObject;
  private foodBuf: WebGLBuffer;
  private creatureVao: WebGLVertexArrayObject;
  private creatureBuf: WebGLBuffer;
  private fxVao: WebGLVertexArrayObject;
  private fxBuf: WebGLBuffer;
  private creatureData = new Float32Array(A_STRIDE * 512);
  private fxData = new Float32Array(8 * 256);
  private scene: Target | null = null;
  private trail: Target | null = null;
  private bloomA: Target | null = null;
  private bloomB: Target | null = null;
  private bloomC: Target | null = null;
  private bloomD: Target | null = null;
  width = 0;
  height = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'high-performance'});
    if (!gl) throw new Error('WebGL2 is not available in this browser.');
    this.gl = gl;
    this.hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    this.bg = compile(gl, S.FULLSCREEN_VS, S.BACKGROUND_FS);
    this.food = compile(gl, S.FOOD_VS, S.FOOD_FS);
    this.creature = compile(gl, S.CREATURE_VS, S.CREATURE_FS);
    this.fx = compile(gl, S.FX_VS, S.FX_FS);
    this.fade = compile(gl, S.FULLSCREEN_VS, S.FADE_FS);
    this.copy = compile(gl, S.FULLSCREEN_VS, S.COPY_FS);
    this.bright = compile(gl, S.FULLSCREEN_VS, S.BRIGHT_FS);
    this.blur = compile(gl, S.FULLSCREEN_VS, S.BLUR_FS);
    this.composite = compile(gl, S.FULLSCREEN_VS, S.COMPOSITE_FS);

    this.quad = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    // Plankton: one vec2 per point.
    this.foodVao = gl.createVertexArray()!;
    this.foodBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.foodVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.foodBuf);
    const fp = gl.getAttribLocation(this.food.program, 'aPos');
    gl.enableVertexAttribArray(fp);
    gl.vertexAttribPointer(fp, 2, gl.FLOAT, false, 0, 0);

    this.creatureBuf = gl.createBuffer()!;
    this.creatureVao = this.instanced(this.creature, this.creatureBuf, ['aA', 'aB', 'aC']);
    this.fxBuf = gl.createBuffer()!;
    this.fxVao = this.instanced(this.fx, this.fxBuf, ['aA', 'aB']);
    gl.bindVertexArray(null);
  }

  private instanced(p: Program, buf: WebGLBuffer, attrs: string[]) {
    const gl = this.gl;
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const corner = gl.getAttribLocation(p.program, 'aCorner');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    attrs.forEach((name, i) => {
      const loc = gl.getAttribLocation(p.program, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, attrs.length * 16, i * 16);
      gl.vertexAttribDivisor(loc, 1);
    });
    return vao;
  }

  resize(w: number, h: number) {
    if (w === this.width && h === this.height) return;
    const gl = this.gl;
    this.width = this.canvas.width = w;
    this.height = this.canvas.height = h;
    for (const t of [this.scene, this.trail, this.bloomA, this.bloomB, this.bloomC, this.bloomD]) freeTarget(gl, t);
    this.scene = target(gl, w, h, this.hdr);
    this.trail = target(gl, Math.ceil(w / 2), Math.ceil(h / 2), this.hdr);
    this.bloomA = target(gl, Math.ceil(w / 4), Math.ceil(h / 4), this.hdr);
    this.bloomB = target(gl, Math.ceil(w / 4), Math.ceil(h / 4), this.hdr);
    this.bloomC = target(gl, Math.ceil(w / 8), Math.ceil(h / 8), this.hdr);
    this.bloomD = target(gl, Math.ceil(w / 8), Math.ceil(h / 8), this.hdr);
  }

  /** Drop the trail history (after the camera jumps). */
  clearTrails() {
    if (!this.trail) return;
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.trail.fbo);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  private camera(p: Program, world: World, cam: Camera) {
    const gl = this.gl;
    gl.useProgram(p.program);
    gl.uniform2f(p.u('uWorld'), world.width, world.height);
    gl.uniform2f(p.u('uCam'), cam.x, cam.y);
    gl.uniform2f(p.u('uView'), cam.viewW, cam.viewH);
  }

  private bind(t: Target | null) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null);
    gl.viewport(0, 0, t ? t.w : this.width, t ? t.h : this.height);
  }

  private pass(p: Program, src: Target, dst: Target | null, setup?: (p: Program) => void) {
    const gl = this.gl;
    this.bind(dst);
    gl.useProgram(p.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, src.tex);
    gl.uniform1i(p.u('uTex'), 0);
    setup?.(p);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  render(world: World, alpha: number, cam: Camera, time: number, dt: number, selectedId: number, effects: Effect[]) {
    const gl = this.gl;
    const scene = this.scene!, trail = this.trail!;
    const pxPerUnit = this.width / cam.viewW;

    // Pack creature instances, interpolating between the last two simulation ticks.
    const cs = world.creatures;
    const n = cs.length;
    if (this.creatureData.length < n * A_STRIDE) this.creatureData = new Float32Array(n * A_STRIDE * 2);
    const d = this.creatureData;
    for (let i = 0; i < n; i++) {
      const c = cs[i];
      let x = c.x, y = c.y;
      const dx = c.x - c.px, dy = c.y - c.py;
      if (Math.abs(dx) < world.width / 2 && Math.abs(dy) < world.height / 2) {
        x = c.px + dx * alpha;
        y = c.py + dy * alpha;
      }
      const o = i * A_STRIDE;
      d[o] = x;
      d[o + 1] = y;
      d[o + 2] = c.angle;
      d[o + 3] = c.genome.size;
      d[o + 4] = c.genome.hue;
      d[o + 5] = c.glow;
      d[o + 6] = c.genome.diet;
      d[o + 7] = c.phase;
      d[o + 8] = c.energy / c.maxEnergy;
      d[o + 9] = c.id === selectedId ? 1 : 0;
      d[o + 10] = Math.min(1, Math.hypot(c.vx, c.vy) / 90);
      d[o + 11] = c.age;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.creatureBuf);
    gl.bufferData(gl.ARRAY_BUFFER, d.subarray(0, n * A_STRIDE), gl.DYNAMIC_DRAW);

    // 1. Trails: fade what is there, then add a soft glow where each creature is now.
    this.bind(trail);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ZERO, gl.SRC_ALPHA);
    gl.useProgram(this.fade.program);
    // Time-based fade: wakes last the same ~0.5 s at any frame rate.
    gl.uniform1f(this.fade.u('uKeep'), Math.max(this.hdr ? 0 : 0.0, Math.pow(0.5, dt / 0.14)));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.blendFunc(gl.ONE, gl.ONE);
    this.drawCreatures(world, cam, time, n, 1, 0.2);

    // 2. Scene.
    this.bind(scene);
    gl.disable(gl.BLEND);
    this.camera(this.bg, world, cam);
    gl.uniform1f(this.bg.u('uTime'), time);
    const vents = world.vents();
    gl.uniform4fv(this.bg.u('uVents'), vents.flatMap((v) => [v.x, v.y, 0, 0]));
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.copy.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, trail.tex);
    gl.uniform1i(this.copy.u('uTex'), 0);
    gl.uniform1f(this.copy.u('uGain'), 0.4);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Plankton.
    const f = world.food;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.foodBuf);
    const pts = new Float32Array(f.count * 2);
    for (let i = 0; i < f.count; i++) {
      pts[i * 2] = f.x[i];
      pts[i * 2 + 1] = f.y[i];
    }
    gl.bufferData(gl.ARRAY_BUFFER, pts, gl.DYNAMIC_DRAW);
    this.camera(this.food, world, cam);
    gl.uniform1f(this.food.u('uPx'), pxPerUnit);
    gl.uniform1f(this.food.u('uTime'), time);
    gl.bindVertexArray(this.foodVao);
    gl.drawArrays(gl.POINTS, 0, f.count);

    // Creatures.
    this.drawCreatures(world, cam, time, n, 0, 1.2);

    // Effects.
    const live = effects.filter((e) => time - e.born < e.duration);
    if (this.fxData.length < live.length * 8) this.fxData = new Float32Array(live.length * 16);
    live.forEach((e, i) => {
      const o = i * 8;
      this.fxData.set([e.x, e.y, e.radius, (time - e.born) / e.duration, e.hue, e.kind, i, 0], o);
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.fxData.subarray(0, live.length * 8), gl.DYNAMIC_DRAW);
    this.camera(this.fx, world, cam);
    gl.bindVertexArray(this.fxVao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, live.length);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);

    // 3. Bloom at two scales.
    this.pass(this.bright, scene, this.bloomA!);
    this.pass(this.blur, this.bloomA!, this.bloomB!, (p) => gl.uniform2f(p.u('uDir'), 1 / this.bloomA!.w, 0));
    this.pass(this.blur, this.bloomB!, this.bloomA!, (p) => gl.uniform2f(p.u('uDir'), 0, 1 / this.bloomA!.h));
    this.pass(this.copy, this.bloomA!, this.bloomC!, (p) => gl.uniform1f(p.u('uGain'), 1));
    this.pass(this.blur, this.bloomC!, this.bloomD!, (p) => gl.uniform2f(p.u('uDir'), 1.5 / this.bloomC!.w, 0));
    this.pass(this.blur, this.bloomD!, this.bloomC!, (p) => gl.uniform2f(p.u('uDir'), 0, 1.5 / this.bloomC!.h));

    // 4. Composite to the screen.
    this.bind(null);
    const cp = this.composite;
    gl.useProgram(cp.program);
    [scene, this.bloomA!, this.bloomC!].forEach((t, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
    });
    gl.uniform1i(cp.u('uScene'), 0);
    gl.uniform1i(cp.u('uBloom'), 1);
    gl.uniform1i(cp.u('uBloom2'), 2);
    gl.uniform1f(cp.u('uTime'), time % 100);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private drawCreatures(world: World, cam: Camera, time: number, n: number, trail: number, halo: number) {
    const gl = this.gl;
    const p = this.creature;
    this.camera(p, world, cam);
    gl.uniform1f(p.u('uTime'), time);
    gl.uniform1f(p.u('uTrail'), trail);
    gl.uniform1f(p.u('uScale'), VISUAL_SCALE);
    gl.uniform1f(p.u('uHalo'), halo);
    gl.bindVertexArray(this.creatureVao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.bindVertexArray(null);
  }
}
