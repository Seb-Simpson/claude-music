/**
 * Bioluminescence is not a rainbow. Real deep-sea light sits mostly in blues and greens, with
 * rarer violets, pinks and the dragonfish's amber. A species' hue gene (0..1) is mapped onto
 * this closed ramp, so every lineage glows in a colour the deep sea could plausibly make, and
 * the interface uses exactly the same colours as the water.
 */
export const STOPS = ['#3df2ff', '#5cffc8', '#b4ff9a', '#ffc46b', '#ff6fa8', '#c47dff', '#7d8bff'];

const rgb = STOPS.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255));

/** Linear 0..1 RGB for a hue gene, matching the shader's `glowColor()`. */
export const glowRgb = (hue: number): [number, number, number] => {
  const x = (((hue % 1) + 1) % 1) * rgb.length;
  const i = Math.floor(x), f = x - i;
  const a = rgb[i % rgb.length], b = rgb[(i + 1) % rgb.length];
  const s = f * f * (3 - 2 * f);
  return [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s];
};

/** CSS colour for a hue gene, optionally dimmed (l < 1) and with alpha. */
export const glowCss = (hue: number, l = 1, a = 1) => {
  const [r, g, b] = glowRgb(hue);
  return `rgba(${Math.round(r * 255 * l)}, ${Math.round(g * 255 * l)}, ${Math.round(b * 255 * l)}, ${a})`;
};

const n = STOPS.length;
export const PALETTE_GLSL = /* glsl */ `
const vec3 STOPS[${n}] = vec3[${n}](${rgb.map((c) => `vec3(${c.map((v) => v.toFixed(4)).join(', ')})`).join(', ')});
vec3 glowColor(float hue) {
  float x = fract(hue) * ${n}.0;
  int i = int(floor(x));
  float f = x - floor(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(STOPS[i % ${n}], STOPS[(i + 1) % ${n}], f);
}`;
