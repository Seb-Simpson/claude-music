import {PALETTE_GLSL} from './palette';

/* GLSL for every pass. World space is in simulation units; the camera maps it to clip space,
   wrapping each object to the copy nearest the camera so the torus looks seamless.

   The look: the deep sea is dark, and the only light in it comes from the creatures. They are
   drawn into a "life" buffer, which is blurred into a light field; the water's haze, the marine
   snow and the plankton are lit by that field, so you see the ocean only where something lives. */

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
vec2 relToClip(vec2 d) { return d / (uView * 0.5) * vec2(1.0, -1.0); }`;

const NOISE = /* glsl */ `
// GLSL's pow() is undefined for a negative base (NaN on many GPUs, which bloom then smears
// into black boxes), so squares are written out and every other base is clamped.
float sq(float x) { return x * x; }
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

/* ───────────────────────────── water ───────────────────────────── */

/**
 * The water itself. uDepth runs from 0 (sunlit surface, seen on the title screen) to 1 (the
 * abyss). Near the surface: caustics and god rays. In the deep: near-black water whose haze and
 * marine snow are lit only by the light field the creatures make.
 */
export const WATER_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform vec2 uWorld, uCam, uView;
uniform float uTime;
uniform float uDepth;
uniform float uRise;        // how far the snow has risen during the descent (world units)
uniform float uAspect;      // width / height
uniform sampler2D uLight;   // wide light field
uniform sampler2D uLightNear;
uniform vec4 uVents[4];
${NOISE}
float caustic(vec2 p, float t) {
  float c = 0.0;
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    vec2 q = p * (1.0 + fi * 0.9) + vec2(t * 0.06 * (fi + 1.0), -t * 0.05);
    float n = vnoise(q) + vnoise(q * 2.3 + 7.0) * 0.5;
    c += pow(max(0.0, 1.0 - abs(n - 0.75) * 2.0), 7.0) * (0.7 - fi * 0.25);
  }
  return c;
}
void main() {
  vec2 world = uCam + (vUv - 0.5) * vec2(1.0, -1.0) * uView;
  vec3 light = texture(uLight, vUv).rgb;
  vec3 lightNear = texture(uLightNear, vUv).rgb;

  // Ambient: the faintest memory of the surface, far above.
  float up = vUv.y;
  vec3 abyss = mix(vec3(0.0025, 0.006, 0.013), vec3(0.008, 0.024, 0.04), up * up);
  vec3 surface = mix(vec3(0.02, 0.16, 0.22), vec3(0.18, 0.55, 0.62), up);
  float sunlit = 1.0 - smoothstep(0.0, 0.75, uDepth);
  vec3 col = mix(abyss, surface, sunlit);

  // God rays and caustics fade as we sink.
  float x = vUv.x * uAspect + (1.0 - up) * 0.35;
  float rays = 0.0;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    rays += pow(max(0.0, sin(x * (3.0 + fi * 1.7) + uTime * (0.05 + fi * 0.02) + fi * 1.9)), 10.0) * (0.55 - fi * 0.1);
  }
  float rayLevel = mix(0.035, 0.6, sunlit);
  col += vec3(0.25, 0.6, 0.65) * rays * smoothstep(0.0, 1.0, up) * rayLevel * (0.4 + 0.6 * up);
  col += vec3(0.3, 0.7, 0.72) * caustic(world / 120.0, uTime) * sunlit * (0.12 + 0.3 * up);

  // Plankton blooms: a faint green haze where food grows (it, too, glows only a little).
  float bloom = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 d = world - uVents[i].xy;
    d -= uWorld * floor(d / uWorld + 0.5);
    bloom += exp(-dot(d, d) / (2.0 * 150.0 * 150.0));
  }
  col += vec3(0.004, 0.022, 0.02) * bloom * (1.0 - sunlit);

  // Light scattered by the water: the creatures' glow, softened into haze.
  col += light * 0.55 + lightNear * 0.12;

  // Marine snow at three depths. Far layers drift slower (parallax) and are lit more dimly.
  float lum = dot(light + lightNear, vec3(0.3, 0.5, 0.2));
  for (int l = 0; l < 3; l++) {
    float fl = float(l);
    float par = 0.55 + fl * 0.25;
    float scale = 30.0 + fl * 18.0;
    vec2 wp = (vUv - 0.5) * vec2(1.0, -1.0) * uView + uCam * par;
    vec2 p = wp / scale + vec2(fl * 13.1 + sin(uTime * 0.1 + fl) * 0.3, uTime * (0.035 + fl * 0.02) - uRise / scale);
    vec2 id = floor(p);
    vec2 f = fract(p) - 0.5;
    float h = hash(id + fl * 7.0);
    vec2 jitter = vec2(hash(id + 1.3), hash(id + 2.7)) - 0.5;
    float d = length((f - jitter * 0.7) * vec2(1.0, 1.0 / (1.0 + uDepth * 0.0)));
    float speck = smoothstep(0.05 + fl * 0.025, 0.0, d) * step(0.7, h);
    float lit = 0.05 + lum * (3.5 + fl * 2.0) + sunlit * 0.5;
    col += mix(vec3(0.5, 0.62, 0.66), light * 4.0 + 0.1, 0.5) * speck * lit * (0.3 + fl * 0.25);
  }
  o = vec4(col, 1.0);
}`;

/** Plankton: tiny points that glow faintly on their own and brightly where creatures light them. */
export const PLANKTON_VS = /* glsl */ `#version 300 es
in vec2 aPos;
uniform float uPx;      // device pixels per world unit
uniform float uTime;
uniform float uDepth;
uniform sampler2D uLight;
out vec3 vCol;
${CAMERA}
void main() {
  vec2 clip = relToClip(nearest(aPos));
  gl_Position = vec4(clip, 0.0, 1.0);
  float id = float(gl_VertexID);
  float tw = 0.6 + 0.4 * sin(uTime * (1.2 + fract(id * 0.618) * 2.2) + id);
  vec3 light = textureLod(uLight, clip * vec2(0.5, 0.5) + 0.5, 0.0).rgb;
  float lit = dot(light, vec3(0.3, 0.5, 0.2));
  vec3 base = mix(vec3(0.3, 1.0, 0.78), vec3(0.45, 0.9, 1.0), fract(id * 0.37));
  vCol = base * (0.16 * tw + lit * 5.0) * mix(0.35, 1.0, uDepth);
  gl_PointSize = max(2.0, 3.6 * uPx) * (1.0 + lit * 2.0);
}`;
export const PLANKTON_FS = /* glsl */ `#version 300 es
precision mediump float;
in vec3 vCol;
out vec4 o;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float core = 1.0 - smoothstep(0.0, 1.0, d);
  o = vec4(vCol * core * core, 1.0);
}`;

/* ───────────────────────────── life ───────────────────────────── */

const SDF = /* glsl */ `
float cro(vec2 a, vec2 b) { return a.x * b.y - a.y * b.x; }
// Tapered capsule from the origin to (len, 0), radii ra and rb (after Inigo Quilez).
float sdTaper(vec2 p, float len, float ra, float rb) {
  vec2 pb = vec2(len, 0.0);
  float h = len * len;
  vec2 q = vec2(-p.y * len, p.x * len) / h;
  q.x = abs(q.x);
  float b = ra - rb;
  vec2 c = vec2(sqrt(max(h - b * b, 1e-4)), b);
  float k = cro(c, q);
  float m = dot(c, q);
  float n = dot(q, q);
  if (k < 0.0) return sqrt(max(h * n, 0.0)) - ra;
  if (k > c.x) return sqrt(max(h * (n + 1.0 - 2.0 * q.y), 0.0)) - rb;
  return m - ra;
}`;

/**
 * Segments: tapered capsules between spine points. kind 0 = hunter body, 1 = tentacle,
 * 2 = tail fin, 3 = oral arm. Drawn with MAX blending, so overlapping parts never double up
 * and tentacles show through the translucent bells and bodies in front of them.
 */
export const SEG_VS = /* glsl */ `#version 300 es
in vec2 aCorner;
in vec4 aA;   // a.xy, b.xy (world, unwrapped relative to each other)
in vec4 aB;   // ra, rb, t0, t1
in vec4 aC;   // hue, glow, diet, phase
in vec4 aD;   // fade, kind, energy (+2 if selected), dissolve
uniform float uPxSize;   // world units per device pixel
out vec2 vP;             // position in the segment's frame: x along it, y across
flat out vec4 vB;
flat out vec4 vC;
flat out vec4 vD;
flat out float vLen;
${CAMERA}
void main() {
  vec2 a = aA.xy, b = aA.zw;
  vec2 ab = b - a;
  float len = max(length(ab), 1e-3);
  vec2 u = ab / len;
  vec2 n = vec2(-u.y, u.x);
  float r = max(aB.x, aB.y);
  float m = r * (aD.y == 0.0 ? 1.4 : 1.0) + uPxSize * 2.5;   // room for the halo
  float lo = -aB.x - m, hi = len + aB.y + m;
  vec2 local = vec2(mix(lo, hi, aCorner.x * 0.5 + 0.5), aCorner.y * (r + m));
  vP = local;
  vLen = len;
  vB = aB; vC = aC; vD = aD;
  gl_Position = vec4(relToClip(nearest(a) + u * local.x + n * local.y), 0.0, 1.0);
}`;

export const SEG_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vP;
flat in vec4 vB;
flat in vec4 vC;
flat in vec4 vD;
flat in float vLen;
out vec4 o;
uniform float uTime;
uniform float uPxSize;
uniform float uLife;     // overall brightness of life (dim at the sunlit surface)
${PALETTE_GLSL}
${NOISE}
${SDF}
void main() {
  float ra = vB.x, rb = vB.y, t0 = vB.z, t1 = vB.w;
  float hue = vC.x, glow = vC.y, diet = vC.z, phase = vC.w;
  float fade = vD.x, kind = vD.y, dissolve = vD.w;
  float sel = step(1.5, vD.z);
  float energy = vD.z - 2.0 * sel;
  float along = clamp(vP.x / vLen, 0.0, 1.0);
  float t = mix(t0, t1, along);
  float R = mix(ra, rb, along);
  vec3 base = glowColor(hue);
  vec3 hot = mix(base, vec3(1.0), 0.45);
  float px = uPxSize;
  vec3 col = vec3(0.0);

  if (kind < 0.5) {
    // Hunter body: dark, translucent flesh, outlined where light grazes it, with a row of
    // photophores down each flank that flare when the brain asks for light.
    float d = sdTaper(vP, vLen, ra, rb);
    float cover = 1.0 - smoothstep(-px, px, d);
    float edge = exp(min(d, 0.0) / (0.22 * R + px));
    float inner = clamp(-d / R, 0.0, 1.0);
    col = base * (0.05 + 0.08 * inner + 0.5 * edge) + hot * edge * edge * 0.25;
    // Spine: a faint luminous line.
    col += base * exp(-abs(vP.y) / (0.08 * R + px)) * 0.12 * step(0.0, -d);
    // Photophores, evenly spaced along the body.
    float k = fract(t * 11.0 + 0.5) - 0.5;
    float organ = exp(-k * k * 90.0) * exp(-sq(abs(vP.y) - 0.55 * R) / (0.012 * R * R + px * px));
    col += hot * organ * (0.35 + 2.2 * glow) * step(0.06, t) * step(t, 0.82);
    col *= cover;
    col += base * exp(-max(d, 0.0) / (0.7 * R + px)) * (0.04 + 0.1 * glow) * (1.0 - cover);
  } else if (kind < 1.5) {
    // Tentacle: a thin thread of light with pulses that travel down it.
    float d = sdTaper(vP, vLen, ra, rb);
    float thin = clamp(R / px, 0.15, 1.0);               // keep sub-pixel threads from flickering
    float cover = (1.0 - smoothstep(-px, px * 1.5, d)) * thin;
    float pulse = pow(max(0.0, 0.5 + 0.5 * sin(t * 16.0 - uTime * 3.2 + phase)), 10.0);
    float bright = (0.32 + 0.5 * glow) * (1.0 - 0.65 * t) + pulse * (0.6 + glow) * (1.0 - t);
    col = mix(base, hot, pulse * 0.6) * bright * cover;
    col += base * exp(-max(d, 0.0) / (2.5 * R + px)) * 0.06 * (1.0 - t) * (1.0 - cover);
  } else if (kind < 2.5) {
    // Tail fin: a forked, ribbed fan.
    float x = vP.x, y = vP.y;
    float w = mix(ra, rb, clamp(x / vLen, 0.0, 1.0));
    float fork = vLen * (1.0 - 0.38 * (1.0 - abs(y) / rb));
    float d = max(max(abs(y) - w, -x), x - fork);
    float cover = 1.0 - smoothstep(-px, px, d);
    float ribs = pow(abs(sin(atan(y, x + 0.4 * vLen) * 9.0)), 6.0);
    float edge = exp(min(d, 0.0) / (0.1 * rb + px));
    col = (base * (0.05 + 0.3 * edge + 0.1 * ribs) + hot * edge * edge * 0.15) * cover;
  } else {
    // Oral arm: a frilled, curtain-like ribbon, softly lit from within.
    float frill = sin(t * 60.0 + phase * 2.0) * 0.25 * R;
    float d = sdTaper(vP, vLen, ra, rb) - frill;
    float cover = 1.0 - smoothstep(-px, px, d);
    float edge = exp(min(d, 0.0) / (0.3 * R + px));
    col = base * (0.1 + 0.4 * edge) * (0.6 + 0.6 * glow) * (1.0 - 0.6 * t) * cover;
  }

  // Starving creatures dim; the selected one brightens.
  col *= (0.35 + 0.65 * smoothstep(0.0, 0.35, energy)) * (1.0 + 0.5 * sel);
  // The dead dissolve into specks, their edges briefly glowing.
  if (dissolve > 0.0) {
    float n = vnoise(vP / (px * 3.0) + phase * 10.0);
    float keep = smoothstep(dissolve - 0.08, dissolve + 0.08, n);
    col = col * keep + hot * smoothstep(0.1, 0.0, abs(n - dissolve)) * 0.5 * (1.0 - dissolve) * step(0.001, dot(col, col));
  }
  o = vec4(col * fade * uLife, 1.0);
}`;

/**
 * Heads: one quad per creature at the front of its spine. Jellies get a pulsing bell with
 * radial canals, glowing gonads and shimmering comb rows; hunters get eyes, pectoral fins and,
 * for the most committed hunters, an angler's lure.
 */
export const HEAD_VS = /* glsl */ `#version 300 es
in vec2 aCorner;
in vec4 aA;   // x, y, heading, body unit s
in vec4 aB;   // hue, glow, diet, phase
in vec4 aC;   // energy, selected, speed, fade
in vec4 aD;   // fish, dissolve, seed, -
uniform float uPxSize;
out vec2 vLocal;       // body space: +x forward, in body units
flat out vec4 vA;
flat out vec4 vB;
flat out vec4 vC;
flat out vec4 vD;
${CAMERA}
void main() {
  float s = aA.w;
  vec2 local = vec2(mix(-1.7, 1.8, aCorner.x * 0.5 + 0.5), aCorner.y * 1.7);
  vLocal = local;
  float c = cos(aA.z), sn = sin(aA.z);
  gl_Position = vec4(relToClip(nearest(aA.xy) + mat2(c, sn, -sn, c) * (local * s)), 0.0, 1.0);
  vA = aA; vB = aB; vC = aC; vD = aD;
}`;

export const HEAD_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vLocal;
flat in vec4 vA;
flat in vec4 vB;
flat in vec4 vC;
flat in vec4 vD;
out vec4 o;
uniform float uTime;
uniform float uPxSize;
uniform float uLife;
${PALETTE_GLSL}
${NOISE}
float sdEllipse(vec2 p, vec2 r) {
  float k = length(p / r);
  return (k - 1.0) * min(r.x, r.y);
}
float sdSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}
void main() {
  float s = vA.w;
  float hue = vB.x, glow = vB.y, diet = vB.z, phase = vB.w;
  float energy = vC.x, sel = vC.y, speed = vC.z, fade = vC.w;
  float fish = vD.x, dissolve = vD.y, seed = vD.z;
  vec2 p = vLocal;
  float px = uPxSize / s;          // one device pixel, in body units
  vec3 base = glowColor(hue);
  vec3 hot = mix(base, vec3(1.0), 0.5);
  vec3 col = vec3(0.0);

  if (fish < 0.5) {
    // Bell: contracts and relaxes; each contraction is a stroke.
    float beat = 0.5 + 0.5 * sin(phase * 1.25);
    vec2 r = vec2(0.72 - 0.1 * beat, 0.86 + 0.14 * beat);
    vec2 q = p - vec2(0.05, 0.0);
    float d = sdEllipse(q, r);
    // Open, scalloped margin at the back.
    float margin = -0.36 - 0.05 * beat + 0.035 * cos(q.y * 24.0);
    d = max(d, margin - q.x);
    float cover = 1.0 - smoothstep(-px, px, d);
    float edge = exp(min(d, 0.0) / (0.12 + px));
    float inner = clamp(-d / 0.6, 0.0, 1.0);
    col = base * (0.07 + 0.55 * edge) + hot * edge * edge * 0.3;
    // Radial canals fanning from the apex.
    float ang = atan(q.y, q.x - r.x);
    float canals = pow(abs(cos(ang * 4.5)), 30.0) * smoothstep(0.0, 0.5, inner);
    col += base * canals * 0.25;
    // Comb rows: bands of iridescence rippling backwards, like a ctenophore's.
    float comb = pow(max(0.0, 0.5 + 0.5 * sin(q.x * 26.0 + uTime * 7.0 + seed)), 8.0);
    float rows = exp(-pow(abs(abs(q.y) - 0.5 * r.y), 2.0) * 300.0);
    col += glowColor(hue + q.x * 0.25 - uTime * 0.15) * comb * rows * 0.9;
    // Gonads: two glowing lobes, the creature's main light organs.
    for (int i = 0; i < 2; i++) {
      float side = float(i) * 2.0 - 1.0;
      vec2 g = q - vec2(0.02, side * 0.3 * r.y);
      float gd = dot(g / vec2(0.22, 0.12), g / vec2(0.22, 0.12));
      col += hot * exp(-gd * 1.6) * (0.25 + 1.6 * glow);
    }
    col *= cover;
    col += base * exp(-max(d, 0.0) / 0.35) * (0.05 + 0.14 * glow) * (1.0 - cover);
  } else {
    float flap = sin(phase * 2.2) * 0.35;
    // Pectoral fins: translucent, ribbed, beating.
    for (int i = 0; i < 2; i++) {
      float side = float(i) * 2.0 - 1.0;
      vec2 f = p - vec2(-0.32, side * 0.34);
      float a = side * (2.3 + flap);
      f = mat2(cos(a), -sin(a), sin(a), cos(a)) * f;
      float fd = sdEllipse(f - vec2(0.22, 0.0), vec2(0.26, 0.09));
      float fc = 1.0 - smoothstep(-px, px, fd);
      float ribs = pow(abs(sin(atan(f.y, f.x) * 12.0)), 4.0);
      col += base * fc * (0.06 + 0.22 * exp(fd / 0.04) + 0.06 * ribs);
    }
    // Eyes: big, reflective, catching the creature's own light.
    for (int i = 0; i < 2; i++) {
      float side = float(i) * 2.0 - 1.0;
      vec2 e = p - vec2(0.1, side * 0.24 * (1.15 - 0.35 * diet));
      float ed = length(e) - 0.085;
      col += vec3(0.9, 0.97, 1.0) * (1.0 - smoothstep(-px, px, ed)) * (0.25 + 0.3 * exp(-length(e - vec2(0.03, 0.0)) * 40.0));
      col += hot * exp(-abs(ed) / (0.02 + px)) * 0.35;
    }
    // The lure: an angler's stalk with a light that twitches to draw prey in.
    float lure = smoothstep(0.62, 0.78, diet);
    if (lure > 0.0) {
      vec2 tip = vec2(1.15 + 0.06 * sin(uTime * 1.3 + seed), 0.18 * sin(uTime * 0.9 + seed * 2.0));
      vec2 mid = vec2(0.75, 0.05 + tip.y * 0.3);
      float stalk = min(sdSeg(p, vec2(0.3, 0.0), mid), sdSeg(p, mid, tip)) - 0.018;
      col += base * (1.0 - smoothstep(-px, px, stalk)) * 0.25 * lure;
      float flick = 0.7 + 0.3 * sin(uTime * 9.0 + seed * 5.0) * sin(uTime * 2.3 + seed);
      float bead = length(p - tip);
      col += hot * (exp(-bead * bead * 900.0) * 3.0 + exp(-bead * 9.0) * 0.4) * (0.5 + glow) * flick * lure;
    }
  }

  col *= (0.35 + 0.65 * smoothstep(0.0, 0.35, energy)) * (1.0 + 0.5 * sel);
  if (dissolve > 0.0) {
    float n = vnoise(p * 9.0 + seed);
    col *= smoothstep(dissolve - 0.08, dissolve + 0.08, n);
  }
  o = vec4(col * fade * uLife, 1.0);
}`;

/** Short-lived light: feeding ripples, birth blooms, kill flashes, new-species rings. */
export const FX_VS = /* glsl */ `#version 300 es
in vec2 aCorner;
in vec4 aA;   // x, y, radius, life (0..1)
in vec4 aB;   // hue, kind, seed, -
out vec2 vLocal;
flat out vec4 vA;
flat out vec4 vB;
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
flat in vec4 vA;
flat in vec4 vB;
out vec4 o;
uniform float uLife;
${PALETTE_GLSL}
${NOISE}
void main() {
  float life = vA.w;          // 0 = just started, 1 = gone
  float kind = vB.y;
  float r = length(vLocal);
  vec3 col = glowColor(vB.x);
  float fade = 1.0 - life;
  float v = 0.0;
  if (kind < 0.5) {
    // Feeding: plankton flash in a spreading ring, the way real dinoflagellates do when disturbed.
    float ease = 1.0 - pow(1.0 - life, 3.0);
    float ring = exp(-sq((r - ease * 0.95) / 0.06));
    float sparks = step(0.72, hash(floor(vLocal * 22.0) + floor(vB.z))) * smoothstep(ease + 0.05, ease - 0.25, r);
    v = (ring * 0.5 + sparks * 0.6) * fade * fade;
    col = vec3(0.4, 1.0, 0.85);
  } else if (kind < 1.5) {
    v = exp(-r * r * 12.0) * fade * fade * 0.45;
  } else if (kind < 2.5) {
    float ease = 1.0 - sq(1.0 - life);
    v = exp(-r * r * 22.0) * pow(fade, 4.0) * 1.3 + exp(-sq((r - ease * 0.9) / 0.035)) * fade * fade * 0.5;
    col = mix(vec3(1.0, 0.9, 0.8), col, 0.65);
  } else if (kind > 3.5) {
    // Selection: a thin ring that breathes slowly around the chosen creature.
    float breathe = 0.5 + 0.5 * sin(vB.z * 2.4);
    v = exp(-sq((r - 0.9 - 0.03 * breathe) / 0.012)) * (0.5 + 0.2 * breathe);
    col = vec3(0.85, 0.97, 1.0);
  } else {
    float ease = 1.0 - pow(1.0 - life, 2.5);
    v = (exp(-sq((r - ease) / 0.018)) + exp(-sq((r - ease * 0.62) / 0.014)) * 0.6) * fade * fade * 0.45;
  }
  o = vec4(col * v * uLife, 1.0);
}`;

/* ───────────────────────────── post ───────────────────────────── */

export const COPY_FS = /* glsl */ `#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uGain;
out vec4 o;
void main() { o = vec4(texture(uTex, vUv).rgb * uGain, 1.0); }`;

/** 13-tap downsample (as in Jimenez's bloom) keeps small bright points from shimmering. */
export const DOWN_FS = /* glsl */ `#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexel;
out vec4 o;
vec3 s(vec2 d) { return texture(uTex, vUv + d * uTexel).rgb; }
void main() {
  vec3 c = s(vec2(0)) * 0.125;
  c += (s(vec2(-1, -1)) + s(vec2(1, -1)) + s(vec2(-1, 1)) + s(vec2(1, 1))) * 0.125;
  c += (s(vec2(-2, 0)) + s(vec2(2, 0)) + s(vec2(0, -2)) + s(vec2(0, 2))) * 0.0625;
  c += (s(vec2(-2, -2)) + s(vec2(2, -2)) + s(vec2(-2, 2)) + s(vec2(2, 2))) * 0.03125;
  o = vec4(c, 1.0);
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

/**
 * Final image: scene plus two scales of bloom, a filmic curve, a cool grade that keeps the
 * blacks deep but never crushed, faint chromatic fringing at the edges, foreground motes
 * drifting out of focus close to the lens, vignette and fine animated grain.
 */
export const COMPOSITE_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform sampler2D uBloom2;
uniform float uTime;
uniform float uFade;       // 0 = black, 1 = full picture
uniform float uAspect;
uniform vec2 uDrift;       // camera position, for the parallax of the near motes
uniform float uDepth;
out vec4 o;
${NOISE}
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec2 c = vUv - 0.5;
  float r2 = dot(c, c);
  // Chromatic fringe, growing toward the edges like a real underwater housing.
  vec2 ca = c * r2 * 0.012;
  vec3 scene = vec3(texture(uScene, vUv + ca).r, texture(uScene, vUv).g, texture(uScene, vUv - ca).b);
  vec3 bloom = texture(uBloom, vUv).rgb * 0.55 + texture(uBloom2, vUv).rgb * 0.75;
  vec3 col = scene + bloom;

  // Near motes: big, soft discs of debris right in front of the lens.
  vec2 sp = vec2(vUv.x * uAspect, vUv.y) * 3.2 + uDrift * vec2(1.0, -1.0) * 0.004 + vec2(uTime * 0.01, uTime * 0.018 + uDepth * 6.0);
  vec2 id = floor(sp);
  vec2 f = fract(sp) - 0.5 - (vec2(hash(id), hash(id + 3.1)) - 0.5) * 0.5;
  float mote = smoothstep(0.22, 0.0, length(f)) * step(0.83, hash(id + 9.7));
  col += (bloom * 1.8 + vec3(0.012, 0.03, 0.035)) * mote * 0.5;

  col = aces(col * 1.35);
  // Grade: cool shadows, a touch of warmth kept in the highlights.
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(col, col * vec3(0.92, 1.02, 1.06), 1.0 - l);
  col = mix(vec3(l), col, 1.08);
  col += vec3(0.002, 0.006, 0.01) * (1.0 - l);   // lifted, tinted blacks
  col *= 1.0 - r2 * 1.1;                          // vignette
  // Grain, stronger in the shadows where film shows it.
  float g = hash(gl_FragCoord.xy + fract(uTime * 13.0) * 100.0) - 0.5;
  col += g * (0.018 * (1.0 - l) + 0.004);
  o = vec4(max(col, 0.0) * uFade, 1.0);
}`;
