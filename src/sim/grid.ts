/**
 * Uniform spatial hash on a torus, rebuilt every tick with linked lists in typed arrays
 * (no allocation in the hot loop). Answers "who is near (x, y)?" in O(nearby).
 */
export class Grid {
  readonly cols: number;
  readonly rows: number;
  readonly head: Int32Array;
  next: Int32Array;

  constructor(readonly width: number, readonly height: number, readonly cell: number, capacity: number) {
    this.cols = Math.max(1, Math.floor(width / cell));
    this.rows = Math.max(1, Math.floor(height / cell));
    this.head = new Int32Array(this.cols * this.rows);
    this.next = new Int32Array(capacity);
  }

  clear(capacity: number) {
    this.head.fill(-1);
    if (this.next.length < capacity) this.next = new Int32Array(capacity * 2);
  }

  cellOf(x: number, y: number) {
    const cx = Math.min(this.cols - 1, Math.floor((x / this.width) * this.cols));
    const cy = Math.min(this.rows - 1, Math.floor((y / this.height) * this.rows));
    return cy * this.cols + cx;
  }

  insert(i: number, x: number, y: number) {
    const c = this.cellOf(x, y);
    this.next[i] = this.head[c];
    this.head[c] = i;
  }

  private cellBuf = new Int32Array(1024);

  /**
   * Cells overlapping a radius, for allocation-free iteration:
   *   const n = grid.cells(x, y, r); for k < n: for (i = head[buf[k]]; i !== -1; i = next[i])
   */
  cells(x: number, y: number, r: number): number {
    const cw = this.width / this.cols;
    const ch = this.height / this.rows;
    const span = Math.min(Math.ceil(r / Math.min(cw, ch)), Math.floor(Math.min(this.cols, this.rows) / 2));
    const cx = Math.floor((x / this.width) * this.cols);
    const cy = Math.floor((y / this.height) * this.rows);
    const side = 2 * span + 1;
    if (this.cellBuf.length < side * side) this.cellBuf = new Int32Array(side * side);
    let n = 0;
    for (let dy = -span; dy <= span; dy++) {
      const row = (((cy + dy) % this.rows) + this.rows) % this.rows;
      for (let dx = -span; dx <= span; dx++) {
        this.cellBuf[n++] = row * this.cols + ((((cx + dx) % this.cols) + this.cols) % this.cols);
      }
    }
    return n;
  }
  get buf() {
    return this.cellBuf;
  }

  /** Calls fn(index) for every item in cells overlapping the radius (caller checks exact distance). */
  query(x: number, y: number, r: number, fn: (i: number) => void) {
    const cw = this.width / this.cols;
    const ch = this.height / this.rows;
    const span = Math.min(Math.ceil(r / Math.min(cw, ch)), Math.floor(Math.min(this.cols, this.rows) / 2));
    const cx = Math.floor((x / this.width) * this.cols);
    const cy = Math.floor((y / this.height) * this.rows);
    for (let dy = -span; dy <= span; dy++) {
      const row = (((cy + dy) % this.rows) + this.rows) % this.rows;
      for (let dx = -span; dx <= span; dx++) {
        const col = (((cx + dx) % this.cols) + this.cols) % this.cols;
        for (let i = this.head[row * this.cols + col]; i !== -1; i = this.next[i]) fn(i);
      }
    }
  }
}

/** Shortest signed offset from a to b on a ring of length `size`. */
export const wrapDelta = (a: number, b: number, size: number) => {
  let d = b - a;
  if (d > size / 2) d -= size;
  else if (d < -size / 2) d += size;
  return d;
};
