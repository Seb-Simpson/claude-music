const parse = (hex: string) => {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
};

export const rgba = (hex: string, a: number) => `rgba(${parse(hex).join(',')},${a})`;

/** Mix two hex colours; t = 0 → a, 1 → b. */
export const mix = (a: string, b: string, t: number) => {
  const [x, y] = [parse(a), parse(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`;
};
