import type {Note} from './types';

export const MIN_NOTE_PX = 14;

/** Vertical extent of a falling note at song time `t`; the hit line is at y = hitY. */
export const noteY = (note: Note, t: number, hitY: number, speed: number) => {
  const bottom = hitY - (note.start - t) * speed;
  const top = bottom - Math.max(note.duration * speed, MIN_NOTE_PX);
  return {top, bottom};
};

export const isActive = (note: Note, t: number) => t >= note.start && t < note.start + note.duration;

/** Notes falling within `fallTime` seconds or currently sounding at song time `t`. */
export const visibleNotes = (notes: Note[], t: number, fallTime: number) =>
  notes.filter((n) => n.start - fallTime <= t && t < n.start + Math.max(n.duration, 0.05));
