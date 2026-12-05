export type Hand = 'L' | 'R';

export type Note = {
  /** MIDI pitch, 21 (A0) – 108 (C8). */
  midi: number;
  /** Seconds from the first note of the song. */
  start: number;
  /** Seconds the key is held (not including sustain pedal). */
  duration: number;
  /** 0–1. */
  velocity: number;
  hand: Hand;
};

export type PedalEvent = {time: number; down: boolean};

export type ParsedMidi = {
  notes: Note[];
  pedal: PedalEvent[];
  /** Seconds until the last note is released. */
  duration: number;
};

/** Everything the video and audio need, written to public/songs/<id>/song.json. */
export type SongData = ParsedMidi & {
  id: string;
  title: string;
  artist: string;
  theme: string;
  /** Pixels per second that notes fall. */
  speed: number;
  /** Seconds of video before song time 0 (audio is delayed by the same amount). */
  leadIn: number;
  /** Seconds of video after the last note ends. */
  tail: number;
};
