import {AbsoluteFill} from 'remotion';
import {HIT_Y} from '../lib/layout';
import {rgba} from '../lib/color';
import {hash} from '../lib/random';
import type {KeyLayout} from '../lib/keyboard';
import type {Note} from '../lib/types';
import type {Theme} from '../theme';
import {noteColor} from './NoteField';

const BEAM_HEIGHT = 380;
const RELEASE_FADE = 0.25;
const SPARK_LIFE = 0.85;

/** Light rising from the felt while a key is held, with a flash on the strike. */
export const Beams: React.FC<{notes: Note[]; t: number; keys: Map<number, KeyLayout>; offsetX: number; theme: Theme}> = ({
  notes,
  t,
  keys,
  offsetX,
  theme,
}) => (
  <AbsoluteFill style={{mixBlendMode: 'screen'}}>
    {notes.map((n, i) => {
      const since = t - n.start;
      const after = t - (n.start + n.duration);
      if (since < 0 || after > RELEASE_FADE) return null;
      const key = keys.get(n.midi);
      if (!key) return null;
      const strike = Math.exp(-since / 0.18); // 1 → 0 quickly after the hit
      const hold = after > 0 ? 1 - after / RELEASE_FADE : 1;
      const level = (0.4 + 0.6 * strike) * hold * (0.6 + 0.4 * n.velocity);
      const color = noteColor(theme, n, key.black);
      const cx = offsetX + key.x + key.width / 2;
      const w = key.width * 1.5;
      const h = BEAM_HEIGHT * (0.7 + 0.3 * strike);
      return (
        <div key={i}>
          <div
            style={{
              position: 'absolute',
              left: cx - w / 2,
              top: HIT_Y - h,
              width: w,
              height: h,
              background: `linear-gradient(to top, ${rgba(color, 0.8 * level)}, transparent)`,
              filter: 'blur(8px)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              left: cx - key.width * 1.4,
              top: HIT_Y - 22,
              width: key.width * 2.8,
              height: 44,
              borderRadius: '50%',
              background: `radial-gradient(closest-side, rgba(255,255,255,${0.9 * level}), ${rgba(color, 0.6 * level)} 45%, transparent)`,
            }}
          />
        </div>
      );
    })}
  </AbsoluteFill>
);

/** A small burst of sparks from the felt each time a key is struck. */
export const Sparks: React.FC<{notes: Note[]; t: number; keys: Map<number, KeyLayout>; offsetX: number; theme: Theme}> = ({
  notes,
  t,
  keys,
  offsetX,
  theme,
}) => (
  <AbsoluteFill style={{mixBlendMode: 'screen'}}>
    {notes.flatMap((n, ni) => {
      const age = t - n.start;
      if (age < 0 || age > SPARK_LIFE) return [];
      const key = keys.get(n.midi);
      if (!key) return [];
      const cx = offsetX + key.x + key.width / 2;
      const count = 8 + Math.round(n.velocity * 10);
      return Array.from({length: count}, (_, i) => {
        const r = (k: number) => hash(Math.round(n.start * 1000), n.midi, i, k);
        const life = 0.45 + r(1) * 0.4;
        if (age > life) return null;
        const angle = -Math.PI / 2 + (r(2) - 0.5) * 1.9;
        const speed = 220 + r(3) * 480;
        const x = cx + (r(4) - 0.5) * key.width + Math.cos(angle) * speed * age;
        const y = HIT_Y + Math.sin(angle) * speed * age + 0.5 * 1100 * age * age;
        const size = 3 + r(5) * 5;
        const fade = Math.pow(1 - age / life, 1.2);
        const color = r(6) > 0.5 ? theme.spark : noteColor(theme, n, key.black);
        return (
          <div
            key={`${ni}-${i}`}
            style={{
              position: 'absolute',
              left: x - size / 2,
              top: y - size / 2,
              width: size,
              height: size,
              borderRadius: '50%',
              background: color,
              opacity: fade,
              boxShadow: `0 0 ${size * 3}px ${rgba(color, 0.9)}`,
            }}
          />
        );
      });
    })}
  </AbsoluteFill>
);
