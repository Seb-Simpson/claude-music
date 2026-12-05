import {describe, expect, it} from 'vitest';
import {isActive, noteY, visibleNotes} from '../src/lib/timeline';
import type {Note} from '../src/lib/types';

const note: Note = {midi: 60, start: 2, duration: 0.5, velocity: 1, hand: 'R'};

describe('timeline', () => {
  it('note bottom touches the hit line exactly at its start time', () => {
    expect(noteY(note, 2, 1000, 400).bottom).toBeCloseTo(1000);
    expect(noteY(note, 1, 1000, 400).bottom).toBeCloseTo(600);
  });

  it('note height equals duration times speed', () => {
    const y = noteY(note, 1, 1000, 400);
    expect(y.bottom - y.top).toBeCloseTo(200);
  });

  it('gives very short notes a minimum height', () => {
    const y = noteY({...note, duration: 0.01}, 1, 1000, 400);
    expect(y.bottom - y.top).toBeGreaterThanOrEqual(14);
  });

  it('is active only while held', () => {
    expect([1.99, 2, 2.4, 2.5].map((t) => isActive(note, t))).toEqual([false, true, true, false]);
  });

  it('lists notes that are on screen or sounding', () => {
    const notes = [note, {...note, start: 10}];
    expect(visibleNotes(notes, 0, 2.5)).toEqual([note]);
    expect(visibleNotes(notes, 2.6, 2.5)).toEqual([]);
  });
});
