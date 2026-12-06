export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** CSS colour for a species hue (matches the shader's hsl()). */
export const hueColor = (h: number, s = 85, l = 62, a = 1) => `hsla(${(h * 360).toFixed(1)}, ${s}%, ${l}%, ${a})`;

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Size a canvas to its CSS box at device resolution; returns a 2D context in CSS pixels. */
export const fitCanvas = (c: HTMLCanvasElement) => {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = c.clientWidth, h = c.clientHeight;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  }
  const ctx = c.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return {ctx, w, h};
};

export const fmtAge = (s: number) => (s < 60 ? `${Math.floor(s)}s` : `${Math.floor(s / 60)}m ${Math.floor(s % 60)}s`);
