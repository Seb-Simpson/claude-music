import {AbsoluteFill} from 'remotion';
import {HIT_Y} from '../lib/layout';
import {rgba} from '../lib/color';
import {isActive, noteY, visibleNotes} from '../lib/timeline';
import type {KeyLayout} from '../lib/keyboard';
import type {Note} from '../lib/types';
import type {Theme} from '../theme';

/** Notes fade in below the title so they never collide with the text. */
const MASK = 'linear-gradient(to bottom, transparent 0px, transparent 330px, black 560px)';

export const noteColor = (theme: Theme, note: Note, black: boolean) => theme.hands[note.hand][black ? 1 : 0];

export const NoteField: React.FC<{
  notes: Note[];
  t: number;
  speed: number;
  keys: Map<number, KeyLayout>;
  offsetX: number;
  theme: Theme;
}> = ({notes, t, speed, keys, offsetX, theme}) => (
  <AbsoluteFill style={{height: HIT_Y, overflow: 'hidden', maskImage: MASK, WebkitMaskImage: MASK}}>
    {visibleNotes(notes, t, HIT_Y / speed).map((n, i) => {
      const key = keys.get(n.midi);
      if (!key) return null;
      const {top, bottom} = noteY(n, t, HIT_Y, speed);
      const clippedBottom = Math.min(bottom, HIT_Y);
      const pad = key.black ? 1 : 3;
      const color = noteColor(theme, n, key.black);
      const active = isActive(n, t);
      return (
        <div
          key={`${n.midi}-${n.start}-${i}`}
          style={{
            position: 'absolute',
            left: offsetX + key.x + pad,
            width: key.width - pad * 2,
            top,
            height: clippedBottom - top,
            borderRadius: Math.min(10, (key.width - pad * 2) / 2.4),
            background: `linear-gradient(to bottom, ${rgba(color.slice(0, 7), 0.78)}, ${color})`,
            boxShadow: `0 0 ${active ? 30 : 14}px ${rgba(color, active ? 0.75 : 0.45)}, inset 0 0 0 1.5px rgba(255,255,255,${active ? 0.6 : 0.32})`,
            filter: active ? 'brightness(1.22) saturate(1.1)' : undefined,
          }}
        />
      );
    })}
  </AbsoluteFill>
);
