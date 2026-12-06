/* GLSL for every pass. World space is in simulation units; the camera maps it to clip space,
   wrapping each object to the copy nearest the camera so the torus looks seamless. */

const CAMERA = /* glsl */ `
uniform vec2 uWorld;      // world size
uniform vec2 uCam;        // camera centre (world units)
uniform vec2 uView;       // visible world extent (units)
// Offset from the camera to the nearest wrapped copy of p. Wrap an object's centre once,
// then add its shape: wrapping each vertex separately would tear quads across the screen.
vec2 nearest(vec2 p) {
  vec2 d = p - uCam;
  return d - uWorld * floor(d / uWorld + 0.5);
}
vec2 relToClip(vec2 d) { return d / (uView * 0.5) * vec2(1.0, -1.0); }
vec2 toClip(vec2 p) { return relToClip(nearest(p)); }`;

const HSL = /* glsl */ `
vec3 hsl(float h, float s, float l) {
  vec3 k = mod(vec3(0.0, 8.0, 4.0) + h * 12.0, 12.0);
  float a = s * min(l, 1.0 - l);
  return l - a * clamp(min(k - 3.0, 9.0 - k), -1.0, 1.0);
}`;

const NOISE = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}`;

export const FULLSCREEN_VS = /* glsl */ `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

/** Deep water: gradient, drifting caustics, light shafts from the surface, glowing plankton blooms, marine snow. */
export const BACKGROUND_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform vec2 uWorld, uCam, uView;
uniform float uTime;
uniform vec4 uVents[4];   // xy = bloom centre
${NOISE}
float caustic(vec2 p, float t) {
  float c = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec2 q = p * (1.0 + fi * 0.7) + vec2(t * 0.05 * (fi + 1.0), -t * 0.04);
    float n = vnoise(q) + vnoise(q * 2.1 + 7.0) * 0.5;
    c += pow(1.0 - abs(n - 0.75) * 2.2, 6.0) * (0.6 - fi * 0.15);
  }
  return c;
}
void main() {
  vec2 world = uCam + (vUv - 0.5) * vec2(1.0, -1.0) * uView;
  vec3 deep = vec3(0.004, 0.012, 0.03);
  vec3 shallow = vec3(0.012, 0.05, 0.085);
  vec3 col = mix(shallow, deep, smoothstep(0.0, 1.0, 1.0 - vUv.y));
  // Light shafts slanting down from the surface.
  float x = vUv.x + (1.0 - vUv.y) * 0.25;
  float shafts = 0.0;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    shafts += pow(max(0.0, sin(x * (7.0 + fi * 3.1) + uTime * (0.07 + fi * 0.03) + fi * 1.7)), 14.0) * (0.5 - fi * 0.1);
  }
  col += vec3(0.08, 0.22, 0.3) * shafts * smoothstep(0.1, 1.0, vUv.y) * 0.35;
  // Caustic ripples, strongest near the top.
  col += vec3(0.05, 0.16, 0.2) * caustic(world / 260.0, uTime) * (0.15 + 0.5 * vUv.y);
  // Plankton blooms glow faintly where food is plentiful.
  for (int i = 0; i < 4; i++) {
    vec2 d = world - uVents[i].xy;
    d -= uWorld * floor(d / uWorld + 0.5);
    col += vec3(0.02, 0.09, 0.075) * exp(-dot(d, d) / (2.0 * 140.0 * 140.0)) * 0.9;
  }
  // Marine snow: slow specks drifting down at three depths.
  for (int l = 0; l < 3; l++) {
    float fl = float(l);
    float scale = 38.0 + fl * 22.0;
    vec2 p = world / scale + vec2(fl * 13.1, uTime * (0.05 + fl * 0.025));
    vec2 id = floor(p);
    vec2 f = fract(p) - 0.5;
    float h = hash(id + fl * 7.0);
    vec2 jitter = vec2(hash(id + 1.3), hash(id + 2.7)) - 0.5;
    float d = length(f - jitter * 0.7);
    float speck = smoothstep(0.06 + fl * 0.02, 0.0, d) * step(0.72, h);
    col += vec3(0.25, 0.35, 0.4) * speck * (0.12 + fl * 0.06);
  }
  o = vec4(col, 1.0);
}`;

/** Plankton: tiny twinkling points of green-cyan light. */
export const FOOD_VS = /* glsl */ `#version 300 es
in vec2 aPos;
uniform float uPx;      // device pixels per world unit
uniform float uTime;
out float vTw;
${CAMERA}
void main() {
  gl_Position = vec4(toClip(aPos), 0.0, 1.0);
  float id = float(gl_VertexID);
  vTw = 0.55 + 0.45 * sin(uTime * (1.5 + fract(id * 0.618) * 2.5) + id);
  gl_PointSize = max(2.0, 4.2 * uPx);
}`;
export const FOOD_FS = /* glsl */ `#version 300 es
precision mediump float;
in float vTw;
out vec4 o;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float core = smoothstep(1.0, 0.0, d);
  o = vec4(vec3(0.35, 1.0, 0.78) * core * core * vTw * 0.9, 1.0);
}`;

/** Creatures: one quad each; the fragment shader draws the body procedurally. */
export const CREATURE_VS = /* glsl */ `#version 300 es
in vec2 aCorner;
in vec4 aA;   // x, y, angle, size
in vec4 aB;   // hue, glow, diet, phase
in vec4 aC;   // energy, selected, speed, age
uniform float uScale;  // visual size multiplier
uniform float uHalo;   // extra quad room for the glow
out vec2 vLocal;       // body space: +x forward, units of body radius
out vec4 vB;
out vec4 vC;
${CAMERA}
void main() {
  float s = aA.w * uScale;
  vec2 local = aCorner * vec2(2.4 + uHalo, 1.6 + uHalo);
  vLocal = local;
  float c = cos(aA.z), sn = sin(aA.z);
  gl_Position = vec4(relToClip(nearest(aA.xy) + mat2(c, sn, -sn, c) * (local * s)), 0.0, 1.0);
  vB = aB;
  vC = aC;
}`;
export const CREATURE_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vLocal;
in vec4 vB;
in vec4 vC;
out vec4 o;
uniform float uTime;
uniform float uTrail;   // 1 when drawing into the trail buffer (glow only)
${HSL}
float sdEllipse(vec2 p, vec2 r) {
  float k = length(p / r);
  return (k - 1.0) * min(r.x, r.y);
}
void main() {
  float hue = vB.x, glow = vB.y, diet = vB.z, phase = vB.w;
  float energy = vC.x, selected = vC.y, speed = vC.z, age = vC.w;
  vec2 p = vLocal;
  // Swimming: a travelling wave that grows toward the tail.
  float tail = clamp(-p.x, 0.0, 2.0);
  p.y -= sin(p.x * 2.6 - phase * 5.0) * 0.16 * tail * (0.4 + speed);
  // Shape: grazers are round comb-jellies, hunters long and finned.
  float len = 1.0 + 0.55 * diet;
  float wid = 0.72 - 0.22 * diet;
  float body = sdEllipse(p - vec2(0.05, 0.0), vec2(len, wid));
  // Tail fin (hunters) / trailing filaments (grazers).
  vec2 q = p + vec2(len + 0.15, 0.0);
  float fin = max(abs(q.y) - (0.15 + 0.55 * clamp(-q.x * 0.9 + 0.35, 0.0, 1.0)) * diet, abs(q.x) - 0.45 * diet);
  float d = min(body, fin);
  // Grazers trail three waving filaments, like small comb-jellies.
  if (diet < 0.5) {
    for (int k = 0; k < 3; k++) {
      float fk = float(k) - 1.0;
      vec2 f = p - vec2(-len * 0.75, fk * 0.3 * wid);
      float along = -f.x;
      if (along > 0.0 && along < 1.7) {
        float y = f.y - sin(along * 4.0 - phase * 6.0 + fk * 1.3) * 0.14 * along;
        d = min(d, abs(y) - 0.05 * (1.0 - along / 1.7) - (0.5 - diet) * 0.0 + diet * 0.08);
      }
    }
  }
  vec3 base = hsl(hue, 0.85, 0.58);
  vec3 bright = hsl(hue + 0.04, 0.95, 0.8);
  float lum = 0.35 + 0.65 * glow;
  // Halo: bioluminescence scattered in the water.
  float halo = exp(-max(d, 0.0) * 4.5) * (0.08 + 0.3 * glow);
  if (uTrail > 0.5) {
    // A thin wake: only the body's core leaves light behind.
    o = vec4(base * smoothstep(0.1, -0.25, d) * (0.2 + 0.3 * glow), 1.0);
    return;
  }
  vec3 col = base * halo * 0.5;
  if (d < 0.0) {
    float inside = clamp(-d / wid, 0.0, 1.0);
    // Translucent body with a bright rim (light catching the membrane).
    float rim = smoothstep(0.0, -0.12, d) * (1.0 - smoothstep(-0.12, -0.35, d));
    vec3 c = base * (0.32 + 0.35 * inside) + bright * rim * 0.75;
    // Comb rows: iridescent bands that ripple along grazers.
    float comb = pow(0.5 + 0.5 * sin(p.y * 22.0 + uTime * 9.0 + p.x * 3.0), 6.0) * smoothstep(0.6, 0.0, diet);
    c += hsl(hue + p.x * 0.2 + uTime * 0.1, 1.0, 0.65) * comb * 0.55 * inside;
    // Light organs along the body; brighter when the brain says glow.
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      vec2 spot = vec2(0.45 - fi * 0.55, 0.0) * len;
      float sd = length(p - spot);
      c += bright * exp(-sd * sd * 40.0) * lum * (1.2 - fi * 0.3);
    }
    // Eyes for hunters.
    vec2 e = vec2(len * 0.62, wid * 0.42);
    float eye = exp(-pow(length(vec2(p.x, abs(p.y)) - e), 2.0) * 600.0) * diet;
    c += vec3(1.0, 0.95, 0.9) * eye * 1.5;
    // Starving creatures fade.
    c *= 0.45 + 0.55 * smoothstep(0.0, 0.35, energy);
    float a = smoothstep(0.03, -0.03, d);
    col = mix(col, c, a * 0.92);
  }
  // Selection ring.
  if (selected > 0.5) {
    float r = length(vLocal) - (2.0 + 0.15 * sin(uTime * 4.0));
    col += vec3(0.9, 0.97, 1.0) * smoothstep(0.08, 0.0, abs(r)) * 0.9;
  }
  // Fade in at birth.
  col *= smoothstep(0.0, 0.6, age);
  o = vec4(col, 1.0);
}`;

/** Short-lived effects: feeding ripples, birth sparkles, kill flashes, new-species bursts. */
export const FX_VS = /* glsl */ `#version 300 es
in vec2 aCorner;
in vec4 aA;   // x, y, radius, life (0..1)
in vec4 aB;   // hue, kind, seed, -
out vec2 vLocal;
out vec4 vA;
out vec4 vB;
${CAMERA}
void main() {
  vLocal = aCorner;
  gl_Position = vec4(relToClip(nearest(aA.xy) + aCorner * aA.z), 0.0, 1.0);
  vA = aA;
  vB = aB;
}`;
export const FX_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vLocal;
in vec4 vA;
in vec4 vB;
out vec4 o;
${HSL}
void main() {
  float life = vA.w;          // 0 = just started, 1 = gone
  float kind = vB.y;
  float r = length(vLocal);
  vec3 col = hsl(vB.x, 0.9, 0.65);
  float fade = 1.0 - life;
  float v = 0.0;
  if (kind < 0.5) {            // ripple
    v = smoothstep(0.05, 0.0, abs(r - life)) * fade * 0.8;
    col = vec3(0.4, 1.0, 0.85);
  } else if (kind < 1.5) {     // birth: soft bloom
    v = exp(-r * r * 9.0) * fade * fade * 0.9;
  } else if (kind < 2.5) {     // kill: hot flash and a sharp ring
    v = exp(-r * r * 14.0) * pow(fade, 3.0) * 2.0 + smoothstep(0.04, 0.0, abs(r - life * 0.9)) * fade;
    col = mix(vec3(1.0, 0.5, 0.35), col, 0.35);
  } else {                     // new species: two expanding rings
    v = (smoothstep(0.03, 0.0, abs(r - life)) + smoothstep(0.03, 0.0, abs(r - life * 0.6)) * 0.6) * fade;
  }
  o = vec4(col * v, 1.0);
}`;

export const FADE_FS = /* glsl */ `#version 300 es
precision mediump float;
uniform float uKeep;
out vec4 o;
void main() { o = vec4(0.0, 0.0, 0.0, uKeep); }`;

export const COPY_FS = /* glsl */ `#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uGain;
out vec4 o;
void main() { o = vec4(texture(uTex, vUv).rgb * uGain, 1.0); }`;

/** Bloom: keep only what is bright, then blur it in two separable passes. */
export const BRIGHT_FS = /* glsl */ `#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uTex;
out vec4 o;
void main() {
  vec3 c = texture(uTex, vUv).rgb;
  float l = max(c.r, max(c.g, c.b));
  o = vec4(c * smoothstep(0.38, 1.0, l), 1.0);
}`;
export const BLUR_FS = /* glsl */ `#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
out vec4 o;
void main() {
  vec3 c = texture(uTex, vUv).rgb * 0.227;
  c += texture(uTex, vUv + uDir * 1.385).rgb * 0.316;
  c += texture(uTex, vUv - uDir * 1.385).rgb * 0.316;
  c += texture(uTex, vUv + uDir * 3.231).rgb * 0.070;
  c += texture(uTex, vUv - uDir * 3.231).rgb * 0.070;
  o = vec4(c, 1.0);
}`;

/** Final image: scene + bloom, filmic tone curve, vignette, dither. */
export const COMPOSITE_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform sampler2D uBloom2;
uniform float uTime;
out vec4 o;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec3 c = texture(uScene, vUv).rgb;
  c += texture(uBloom, vUv).rgb * 0.7 + texture(uBloom2, vUv).rgb * 0.5;
  c = aces(c * 1.25);
  vec2 v = vUv - 0.5;
  c *= 1.0 - dot(v, v) * 0.9;
  float n = fract(sin(dot(gl_FragCoord.xy + uTime, vec2(12.9898, 78.233))) * 43758.5453);
  c += (n - 0.5) / 255.0;
  o = vec4(pow(c, vec3(1.0 / 1.0)), 1.0);
}`;
