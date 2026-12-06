import type {World} from '../sim/world';
import {Bodies, HEAD_STRIDE, SEG_STRIDE} from './bodies';
import {compile, freeTarget, type Program, type Target, target} from './gl';
import * as S from './shaders';

export type Camera = {x: number; y: number; viewW: number; viewH: number};

export type Effect = {x: number; y: number; radius: number; born: number; duration: number; hue: number; kind: 0 | 1 | 2 | 3};
export const FX_RIPPLE = 0, FX_BIRTH = 1, FX_KILL = 2, FX_SPECIES = 3;

/** Everything that changes from frame to frame besides the world itself. */
export type Frame = {
  alpha: number; // interpolation between the last two simulation ticks
  cam: Camera;
  time: number;
  dt: number;
  selectedId: number;
  effects: Effect[];
  depth: number; // 0 = sunlit surface, 1 = the abyss
  rise: number; // marine snow offset during the descent
  life: number; // brightness of bioluminescence (hidden at the surface)
  fade: number; // fade from black
};

/**
 * WebGL2 renderer. Passes per frame:
 *
 *   life     creatures (MAX blend) + effects (additive) into an HDR buffer
 *   light    13-tap downsample + blur to 1/4, 1/8 and 1/16: the light field and the bloom
 *   scene    water lit by the light field, plankton, then the life buffer on top
 *   final    bloom, filmic curve, grade, chromatic fringe, near motes, vignette, grain
 */
export class Renderer {
  readonly gl: WebGL2RenderingContext;
  readonly bodies = new Bodies();
  private hdr: boolean;
  private p: Record<'water' | 'plankton' | 'seg' | 'head' | 'fx' | 'copy' | 'down' | 'blur' | 'composite', Program>;
  private quad: WebGLBuffer;
  private planktonVao: WebGLVertexArrayObject;
  private planktonBuf: WebGLBuffer;
  private planktonData = new Float32Array(4096);
  private segVao: WebGLVertexArrayObject;
  private segBuf: WebGLBuffer;
  private headVao: WebGLVertexArrayObject;
  private headBuf: WebGLBuffer;
  private fxVao: WebGLVertexArrayObject;
  private fxBuf: WebGLBuffer;
  private fxData = new Float32Array(8 * 256);
  private t: Record<'life' | 'scene' | 'q1' | 'q2' | 'e1' | 'e2' | 's1' | 's2', Target> | null = null;
  width = 0;
  height = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'high-performance'});
    if (!gl) throw new Error('WebGL2 is not available in this browser.');
    this.gl = gl;
    this.hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    gl.getExtension('OES_texture_float_linear');
    this.p = {
      water: compile(gl, S.FULLSCREEN_VS, S.WATER_FS),
      plankton: compile(gl, S.PLANKTON_VS, S.PLANKTON_FS),
      seg: compile(gl, S.SEG_VS, S.SEG_FS),
      head: compile(gl, S.HEAD_VS, S.HEAD_FS),
      fx: compile(gl, S.FX_VS, S.FX_FS),
      copy: compile(gl, S.FULLSCREEN_VS, S.COPY_FS),
      down: compile(gl, S.FULLSCREEN_VS, S.DOWN_FS),
      blur: compile(gl, S.FULLSCREEN_VS, S.BLUR_FS),
      composite: compile(gl, S.FULLSCREEN_VS, S.COMPOSITE_FS),
    };

    this.quad = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    this.planktonVao = gl.createVertexArray()!;
    this.planktonBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.planktonVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.planktonBuf);
    const fp = gl.getAttribLocation(this.p.plankton.program, 'aPos');
    gl.enableVertexAttribArray(fp);
    gl.vertexAttribPointer(fp, 2, gl.FLOAT, false, 0, 0);

    this.segBuf = gl.createBuffer()!;
    this.segVao = this.instanced(this.p.seg, this.segBuf, ['aA', 'aB', 'aC', 'aD']);
    this.headBuf = gl.createBuffer()!;
    this.headVao = this.instanced(this.p.head, this.headBuf, ['aA', 'aB', 'aC', 'aD']);
    this.fxBuf = gl.createBuffer()!;
    this.fxVao = this.instanced(this.p.fx, this.fxBuf, ['aA', 'aB']);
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
      if (loc < 0) return;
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
    if (this.t) for (const t of Object.values(this.t)) freeTarget(gl, t);
    const at = (d: number) => target(gl, Math.max(1, Math.ceil(w / d)), Math.max(1, Math.ceil(h / d)), this.hdr);
    this.t = {life: at(1), scene: at(1), q1: at(4), q2: at(4), e1: at(8), e2: at(8), s1: at(16), s2: at(16)};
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

  private tex(unit: number, t: Target) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
  }

  private pass(p: Program, src: Target, dst: Target, setup?: (p: Program) => void) {
    const gl = this.gl;
    this.bind(dst);
    gl.useProgram(p.program);
    this.tex(0, src);
    gl.uniform1i(p.u('uTex'), 0);
    setup?.(p);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Downsample src into a, then blur it (a → b → a), `rounds` times. */
  private lightLevel(src: Target, a: Target, b: Target, rounds: number, spread: number) {
    const gl = this.gl;
    this.pass(this.p.down, src, a, (p) => gl.uniform2f(p.u('uTexel'), 1 / src.w, 1 / src.h));
    for (let i = 0; i < rounds; i++) {
      this.pass(this.p.blur, a, b, (p) => gl.uniform2f(p.u('uDir'), spread / a.w, 0));
      this.pass(this.p.blur, b, a, (p) => gl.uniform2f(p.u('uDir'), 0, spread / a.h));
    }
  }

  render(world: World, f: Frame) {
    const gl = this.gl;
    const t = this.t!;
    const {cam, time} = f;
    const pxSize = cam.viewW / this.width;
    const aspect = this.width / this.height;

    this.bodies.update(world, f.alpha, time, f.dt, f.selectedId, cam);
    const B = this.bodies;

    // 1. Life.
    this.bind(t.life);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.MAX);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (const [p, vao, buf, data, n, stride] of [
      [this.p.seg, this.segVao, this.segBuf, B.segs, B.segCount, SEG_STRIDE],
      [this.p.head, this.headVao, this.headBuf, B.heads, B.headCount, HEAD_STRIDE],
    ] as const) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n * stride), gl.DYNAMIC_DRAW);
      this.camera(p, world, cam);
      gl.uniform1f(p.u('uTime'), time);
      gl.uniform1f(p.u('uPxSize'), pxSize);
      gl.uniform1f(p.u('uLife'), f.life);
      gl.bindVertexArray(vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    }
    gl.blendEquation(gl.FUNC_ADD);
    const live = f.effects.filter((e) => time - e.born < e.duration);
    if (this.fxData.length < (live.length + 1) * 8) this.fxData = new Float32Array((live.length + 1) * 16);
    live.forEach((e, i) => {
      this.fxData.set([e.x, e.y, e.radius, (time - e.born) / e.duration, e.hue, e.kind, (e.born * 977) % 101, 0], i * 8);
    });
    let fxCount = live.length;
    const sel = B.selection;
    if (sel.r > 0) this.fxData.set([sel.x, sel.y, sel.r, 0, 0, 4, time, 0], fxCount++ * 8);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.fxData.subarray(0, fxCount * 8), gl.DYNAMIC_DRAW);
    this.camera(this.p.fx, world, cam);
    gl.uniform1f(this.p.fx.u('uLife'), f.life);
    gl.bindVertexArray(this.fxVao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, fxCount);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);

    // 2. Light field (also the bloom).
    this.lightLevel(t.life, t.q1, t.q2, 1, 1);
    this.lightLevel(t.q1, t.e1, t.e2, 1, 1.5);
    this.lightLevel(t.e1, t.s1, t.s2, 2, 1.5);

    // 3. Scene: water, plankton, life.
    this.bind(t.scene);
    const w = this.p.water;
    this.camera(w, world, cam);
    gl.uniform1f(w.u('uTime'), time);
    gl.uniform1f(w.u('uDepth'), f.depth);
    gl.uniform1f(w.u('uRise'), f.rise);
    gl.uniform1f(w.u('uAspect'), aspect);
    gl.uniform4fv(w.u('uVents'), world.vents().flatMap((v) => [v.x, v.y, 0, 0]));
    this.tex(0, t.s1);
    this.tex(1, t.e1);
    gl.uniform1i(w.u('uLight'), 0);
    gl.uniform1i(w.u('uLightNear'), 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    const food = world.food;
    if (this.planktonData.length < food.count * 2) this.planktonData = new Float32Array(food.count * 4);
    const pd = this.planktonData;
    for (let i = 0; i < food.count; i++) {
      pd[i * 2] = food.x[i];
      pd[i * 2 + 1] = food.y[i];
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.planktonBuf);
    gl.bufferData(gl.ARRAY_BUFFER, pd.subarray(0, food.count * 2), gl.DYNAMIC_DRAW);
    const pp = this.p.plankton;
    this.camera(pp, world, cam);
    gl.uniform1f(pp.u('uPx'), 1 / pxSize);
    gl.uniform1f(pp.u('uTime'), time);
    gl.uniform1f(pp.u('uDepth'), f.depth);
    this.tex(0, t.e1);
    gl.uniform1i(pp.u('uLight'), 0);
    gl.bindVertexArray(this.planktonVao);
    gl.drawArrays(gl.POINTS, 0, food.count);
    gl.bindVertexArray(null);

    gl.useProgram(this.p.copy.program);
    this.tex(0, t.life);
    gl.uniform1i(this.p.copy.u('uTex'), 0);
    gl.uniform1f(this.p.copy.u('uGain'), 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.BLEND);

    // 4. Final image.
    this.bind(null);
    const cp = this.p.composite;
    gl.useProgram(cp.program);
    this.tex(0, t.scene);
    this.tex(1, t.q1);
    this.tex(2, t.e1);
    gl.uniform1i(cp.u('uScene'), 0);
    gl.uniform1i(cp.u('uBloom'), 1);
    gl.uniform1i(cp.u('uBloom2'), 2);
    gl.uniform1f(cp.u('uTime'), time % 1000);
    gl.uniform1f(cp.u('uFade'), f.fade);
    gl.uniform1f(cp.u('uAspect'), aspect);
    gl.uniform2f(cp.u('uDrift'), cam.x, cam.y);
    gl.uniform1f(cp.u('uDepth'), f.depth);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
