/**
 * Ocean current: the curl of a moving scalar field, so it is divergence-free
 * (plankton swirls without bunching up) and tiles seamlessly on the torus.
 */
export class Flow {
  private k: [number, number, number, number];
  constructor(readonly width: number, readonly height: number, readonly strength = 16) {
    const kx = (2 * Math.PI) / width;
    const ky = (2 * Math.PI) / height;
    this.k = [kx * 2, ky * 3, kx * 3, ky * 1];
  }

  /** Velocity at (x, y) at time t, written into out[0], out[1]. */
  at(x: number, y: number, t: number, out: Float32Array | number[]) {
    const [a, b, c, d] = this.k;
    // psi = sin(a x + .1t) cos(b y - .07t) + .6 sin(c x + d y + .05t)
    const s1 = Math.sin(a * x + 0.1 * t), c1 = Math.cos(a * x + 0.1 * t);
    const s2 = Math.sin(b * y - 0.07 * t), c2 = Math.cos(b * y - 0.07 * t);
    const c3 = Math.cos(c * x + d * y + 0.05 * t);
    const dpdx = a * c1 * c2 + 0.6 * c * c3;
    const dpdy = -b * s1 * s2 + 0.6 * d * c3;
    const scale = this.strength / Math.max(a, b);
    out[0] = dpdy * scale;
    out[1] = -dpdx * scale;
  }
}
