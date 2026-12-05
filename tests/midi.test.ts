import {describe, expect, it} from 'vitest';
import {Midi} from '@tonejs/midi';
import {parseMidi} from '../src/lib/midi';

const build = (tracks: {name?: string; notes: [number, number, number][]; pedal?: [number, number][]}[]) => {
  const m = new Midi();
  for (const t of tracks) {
    const tr = m.addTrack();
    if (t.name) tr.name = t.name;
    for (const [midi, time, duration] of t.notes) tr.addNote({midi, time, duration, velocity: 0.8});
    for (const [time, value] of t.pedal ?? []) tr.addCC({number: 64, time, value});
  }
  return new Uint8Array(m.toArray());
};

describe('parseMidi', () => {
  it('splits a single track by pitch at middle C', () => {
    const {notes} = parseMidi(build([{notes: [[48, 0, 1], [60, 0, 1], [72, 0.5, 1]]}]));
    const byPitch = Object.fromEntries(notes.map((n) => [n.midi, n.hand]));
    expect(byPitch).toEqual({48: 'L', 60: 'R', 72: 'R'});
  });

  it('uses two tracks as hands, higher track = right hand', () => {
    const {notes} = parseMidi(build([{notes: [[76, 0, 1], [55, 1, 1]]}, {notes: [[50, 0, 1], [62, 1, 1]]}]));
    expect(notes.find((n) => n.midi === 55)!.hand).toBe('R');
    expect(notes.find((n) => n.midi === 62)!.hand).toBe('L');
  });

  it('honours left/right track names', () => {
    const {notes} = parseMidi(build([{name: 'Left Hand', notes: [[80, 0, 1]]}, {name: 'Right Hand', notes: [[40, 0, 1]]}]));
    expect(notes.find((n) => n.midi === 80)!.hand).toBe('L');
    expect(notes.find((n) => n.midi === 40)!.hand).toBe('R');
  });

  it('removes leading silence and sorts notes', () => {
    const {notes, duration, pedal} = parseMidi(build([{notes: [[64, 3.5, 0.5], [60, 3, 1]], pedal: [[2.5, 1], [4, 0]]}]));
    expect(notes.map((n) => n.start)).toEqual([0, 0.5]);
    expect(duration).toBeCloseTo(1);
    expect(pedal).toEqual([{time: 0, down: true}, {time: 1, down: false}]);
  });

  it('returns no notes for an empty file', () => {
    expect(parseMidi(build([{notes: []}])).notes).toEqual([]);
  });
});
