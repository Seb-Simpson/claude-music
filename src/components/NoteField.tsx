import {AbsoluteFill} from 'remotion';
import {HIT_Y} from '../lib/layout';
import {mix, rgba} from '../lib/color';
import {noteName} from '../lib/noteNames';
import {isActive, noteY, visibleNotes} from '../lib/timeline';
import type {KeyLayout} from '../lib/keyboard';
import type {Note} from '../lib/types';
import type {Theme} from '../theme';

/** Notes fade in below the title so they never collide with the text. */
const MASK = 'linear-gradient(to bottom, transparent 0px, transparent 380px, black 600px)';

export const noteColor = (theme: Theme, note: Note, black: boolean) => theme.hands[note.hand][black ? 1 : 0];

export const NoteField: React.FC<{
  notes: Note[];
  t: number;
  speed: number;
  keys: Map<number, KeyLayout>;
  offsetX: number;
  theme: Theme;
  musicKey: number;
}> = ({notes, t, speed, keys, offsetX, theme, musicKey}) => (
  <AbsoluteFill style={{height: HIT_Y, overflow: 'hidden', maskImage: MASK, WebkitMaskImage: MASK}}>
    {visibleNotes(notes, t, HIT_Y / speed).map((n, i) => {
      const key = keys.get(n.midi);
      if (!key) return null;
      const {top, bottom} = noteY(n, t, HIT_Y, speed);
      const clippedBottom = Math.min(bottom, HIT_Y);
      const pad = key.black ? 1 : 3;
      const width = key.width - pad * 2;
      const color = noteColor(theme, n, key.black);
      const active = isActive(n, t);
      const fontSize = Math.max(13, Math.min(24, width * 0.62));
      // Lit from the front: bright leading (bottom) edge, glass bevel down the left side.
      const bevel = 'linear-gradient(to right, rgba(255,255,255,0.38), rgba(255,255,255,0) 28%, rgba(0,0,0,0) 72%, rgba(0,0,0,0.22))';
      const body = `linear-gradient(to bottom, ${mix(color, '#000000', 0.28)}, ${color} 65%, ${mix(color, '#ffffff', 0.25)})`;
      return (
        <div
          key={`${n.midi}-${n.start}-${i}`}
          style={{
            position: 'absolute',
            left: offsetX + key.x + pad,
            width,
            top,
            height: clippedBottom - top,
            borderRadius: Math.min(7, width / 3),
            background: `${bevel}, ${body}`,
            boxShadow: [
              `0 0 ${active ? 34 : 16}px ${rgba(color, active ? 0.85 : 0.4)}`,
              `inset 0 0 0 1px rgba(255,255,255,${active ? 0.7 : 0.35})`,
              'inset 0 -8px 12px -6px rgba(255,255,255,0.55)',
            ].join(', '),
            filter: active ? 'brightness(1.18)' : undefined,
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {clippedBottom - top >= fontSize + 8 ? (
            <span
              style={{
                fontFamily: 'Outfit',
                fontWeight: 700,
                fontSize,
                lineHeight: 1,
                paddingBottom: Math.max(5, fontSize * 0.35),
                color: mix(color, '#000000', 0.72),
                textShadow: `0 1px 0 ${rgba('#ffffff', 0.35)}`,
                whiteSpace: 'nowrap',
                letterSpacing: '-0.02em',
              }}
            >
              {noteName(n.midi, musicKey)}
            </span>
          ) : null}
        </div>
      );
    })}
  </AbsoluteFill>
);
