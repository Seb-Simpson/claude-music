import {describe, expect, it} from 'vitest';
import {detectKey, noteName} from '../src/lib/noteNames';
import type {Note} from '../src/lib/types';

const scale = (pcs: number[]): Note[] => pcs.map((pc, i) => ({midi: 60 + pc, start: i, duration: 1, velocity: 1, hand: 'R'}));

describe('note names', () => {
  it('names white keys', () => {
    expect([60, 62, 64, 65, 67, 69, 71].map((m) => noteName(m, 0))).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'B']);
  });

  it('uses sharps in sharp keys and flats in flat keys', () => {
    expect(noteName(66, 7)).toBe('F♯'); // G major
    expect(noteName(70, 3)).toBe('B♭'); // E♭ major
    expect(noteName(61, 8)).toBe('D♭'); // A♭ major
  });

  it('uses common spellings in C major', () => {
    expect([61, 63, 66, 68, 70].map((m) => noteName(m, 0))).toEqual(['C♯', 'E♭', 'F♯', 'A♭', 'B♭']);
  });

  it('detects the key from the notes', () => {
    expect(detectKey(scale([0, 2, 4, 5, 7, 9, 11]))).toBe(0); // C major
    expect(detectKey(scale([3, 5, 7, 8, 10, 0, 2, 3, 10, 7]))).toBe(3); // E♭ major
    expect(detectKey(scale([7, 9, 11, 0, 2, 4, 6, 7, 2, 11]))).toBe(7); // G major
  });

  it('defaults to C for no notes', () => {
    expect(detectKey([])).toBe(0);
  });
});
