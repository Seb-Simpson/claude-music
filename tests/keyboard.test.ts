import {describe, expect, it} from 'vitest';
import {isBlack, keyRange, layoutKeys} from '../src/lib/keyboard';
import type {Note} from '../src/lib/types';

const n = (midi: number): Note => ({midi, start: 0, duration: 1, velocity: 1, hand: 'R'});

describe('keyboard', () => {
  it('knows black keys', () => {
    expect([60, 61, 62, 63, 64, 65, 66].map(isBlack)).toEqual([false, true, false, true, false, false, true]);
  });

  it('pads range to whole octaves (C to C)', () => {
    expect(keyRange([n(50), n(79)])).toEqual({low: 48, high: 84});
  });

  it('enforces at least three octaves, centred on the music', () => {
    const r = keyRange([n(62), n(67)]);
    expect(r.high - r.low).toBe(36);
    expect(r.low % 12).toBe(0);
    expect(r.low).toBeLessThanOrEqual(62);
    expect(r.high).toBeGreaterThanOrEqual(67);
  });

  it('falls back to full 88 keys for very wide songs', () => {
    expect(keyRange([n(24), n(100)])).toEqual({low: 21, high: 108});
  });

  it('never starts or ends on a black key', () => {
    for (const [a, b] of [[21, 50], [30, 70], [61, 99], [22, 107]]) {
      const r = keyRange([n(a), n(b)]);
      expect(isBlack(r.low) || isBlack(r.high)).toBe(false);
    }
  });

  it('lays out white keys edge to edge across the width', () => {
    const keys = layoutKeys(48, 84, 1080);
    const whites = keys.filter((k) => !k.black);
    expect(whites).toHaveLength(22);
    expect(whites[0].x).toBe(0);
    expect(whites.at(-1)!.x + whites.at(-1)!.width).toBeCloseTo(1080);
    const cs = keys.find((k) => k.midi === 49)!;
    expect(cs.black).toBe(true);
    expect(cs.x).toBeGreaterThan(0);
    expect(cs.x + cs.width).toBeLessThan(2 * whites[0].width);
  });
});
