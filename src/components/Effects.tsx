import {AbsoluteFill} from 'remotion';
import {HIT_Y} from '../lib/layout';
import {rgba} from '../lib/color';
import {hash} from '../lib/random';
import type {KeyLayout} from '../lib/keyboard';
import type {Note} from '../lib/types';
import type {Theme} from '../theme';
import {noteColor} from './NoteField';

type FxProps = {notes: Note[]; t: number; keys: Map<number, KeyLayout>; offsetX: number; theme: Theme};

const BEAM_HEIGHT = 360;
const RELEASE_FADE = 0.25;
const SPARK_MAX_LIFE = 1.0;
const EMBER_RATE = 16; // per second while a key is held
const EMBER_LIFE = 1.5;
const GRAVITY = 1300;

const seed = (n: Note) => Math.round(n.start * 1000) * 131 + n.midi;

/** Light rising from the felt while a key is held, a flash and lens streak on the strike, and a shock ring. */
export const Impacts: React.FC<FxProps> = ({notes, t, keys, offsetX, theme}) => (
  <AbsoluteFill style={{mixBlendMode: 'screen'}}>
    {notes.map((n, i) => {
      const since = t - n.start;
      const after = t - (n.start + n.duration);
      if (since < 0 || (after > RELEASE_FADE && since > 0.5)) return null;
      const key = keys.get(n.midi);
      if (!key) return null;
      const strike = Math.exp(-since / 0.16); // 1 → 0 just after the hit
      const hold = after > 0 ? Math.max(0, 1 - after / RELEASE_FADE) : 1;
      const level = (0.35 + 0.65 * strike) * hold * (0.6 + 0.4 * n.velocity);
      const color = noteColor(theme, n, key.black);
      const cx = offsetX + key.x + key.width / 2;
      const w = key.width * 1.6;
      const h = BEAM_HEIGHT * (0.65 + 0.35 * strike);
      const ring = Math.min(1, since / 0.45);
      return (
        <div key={i}>
          {level > 0.01 ? (
            <>
              <div
                style={{
                  position: 'absolute',
                  left: cx - w / 2,
                  top: HIT_Y - h,
                  width: w,
                  height: h,
                  background: `linear-gradient(to top, ${rgba(color, 0.7 * level)}, ${rgba(color, 0.15 * level)} 55%, transparent)`,
                  filter: 'blur(10px)',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  left: cx - key.width * 1.5,
                  top: HIT_Y - 26,
                  width: key.width * 3,
                  height: 52,
                  borderRadius: '50%',
                  background: `radial-gradient(closest-side, rgba(255,255,255,${0.95 * level}), ${rgba(color, 0.7 * level)} 45%, transparent)`,
                }}
              />
            </>
          ) : null}
          {/* Anamorphic lens streak on the strike. */}
          {strike > 0.02 ? (
            <div
              style={{
                position: 'absolute',
                left: cx - key.width * 5,
                top: HIT_Y - 2,
                width: key.width * 10,
                height: 4,
                borderRadius: 2,
                opacity: strike * (0.5 + 0.5 * n.velocity),
                background: `linear-gradient(to right, transparent, ${rgba(color, 0.8)} 35%, white 50%, ${rgba(color, 0.8)} 65%, transparent)`,
              }}
            />
          ) : null}
          {/* Shock ring spreading along the felt. */}
          {ring < 1 ? (
            <div
              style={{
                position: 'absolute',
                left: cx - key.width * (0.5 + ring * 2.5),
                top: HIT_Y - key.width * (0.15 + ring * 0.7),
                width: key.width * (1 + ring * 5),
                height: key.width * (0.3 + ring * 1.4),
                borderRadius: '50%',
                border: `2px solid ${rgba(color, (1 - ring) * 0.8)}`,
                boxShadow: `0 0 12px ${rgba(color, (1 - ring) * 0.6)}`,
              }}
            />
          ) : null}
        </div>
      );
    })}
  </AbsoluteFill>
);

/**
 * Particles: a burst of streaking sparks thrown up from the felt on every strike,
 * then glowing embers that drift upward for as long as the key is held.
 */
export const Particles: React.FC<FxProps> = ({notes, t, keys, offsetX, theme}) => {
  const out: React.ReactNode[] = [];
  notes.forEach((n, ni) => {
    const since = t - n.start;
    if (since < 0 || since > n.duration + EMBER_LIFE + SPARK_MAX_LIFE) return;
    const key = keys.get(n.midi);
    if (!key) return;
    const cx = offsetX + key.x + key.width / 2;
    const color = noteColor(theme, n, key.black);
    const s = seed(n);

    // Burst sparks, drawn as short streaks along their direction of travel (motion blur).
    if (since <= SPARK_MAX_LIFE) {
      const count = 12 + Math.round(n.velocity * 14);
      for (let i = 0; i < count; i++) {
        const r = (k: number) => hash(s, i, k);
        const life = 0.45 + r(1) * 0.55;
        if (since > life) continue;
        const angle = -Math.PI / 2 + (r(2) - 0.5) * 2.4;
        const speed = 300 + r(3) * 650;
        const vx = Math.cos(angle) * speed;
        const vy = Math.sin(angle) * speed + GRAVITY * since;
        const x = cx + (r(4) - 0.5) * key.width + Math.cos(angle) * speed * since;
        const y = HIT_Y - 4 + Math.sin(angle) * speed * since + 0.5 * GRAVITY * since * since;
        const size = 2 + r(5) * 2.5;
        const len = Math.min(34, Math.hypot(vx, vy) * 0.028) + size;
        const fade = Math.pow(1 - since / life, 1.1);
        const c = r(6) > 0.45 ? theme.spark : color;
        out.push(
          <div
            key={`s${ni}-${i}`}
            style={{
              position: 'absolute',
              left: x - len / 2,
              top: y - size / 2,
              width: len,
              height: size,
              borderRadius: size,
              transform: `rotate(${Math.atan2(vy, vx)}rad)`,
              background: `linear-gradient(to right, transparent, ${c})`,
              opacity: fade,
              boxShadow: `0 0 ${size * 4}px ${rgba(c, 0.85)}`,
            }}
          />,
        );
      }
    }

    // Embers rising from the key while it is held.
    const held = Math.min(since, n.duration);
    const emitted = Math.floor(held * EMBER_RATE * (0.5 + n.velocity));
    for (let k = 0; k <= emitted; k++) {
      const born = k / (EMBER_RATE * (0.5 + n.velocity));
      const age = since - born;
      if (age < 0 || age > EMBER_LIFE) continue;
      const r = (j: number) => hash(s, 1000 + k, j);
      const life = EMBER_LIFE * (0.55 + r(1) * 0.45);
      if (age > life) continue;
      const rise = 70 + r(2) * 120;
      const x = cx + (r(3) - 0.5) * key.width * 0.9 + Math.sin(age * 3 + r(4) * 6) * 10 * age;
      const y = HIT_Y - 6 - rise * age - 30 * age * age;
      const size = 2 + r(5) * 3;
      const p = age / life;
      const fade = Math.min(1, p * 6) * Math.pow(1 - p, 1.5);
      const c = r(6) > 0.5 ? theme.spark : color;
      out.push(
        <div
          key={`e${ni}-${k}`}
          style={{
            position: 'absolute',
            left: x - size / 2,
            top: y - size / 2,
            width: size,
            height: size,
            borderRadius: '50%',
            background: c,
            opacity: fade * 0.9,
            boxShadow: `0 0 ${size * 3}px ${rgba(c, 0.9)}`,
          }}
        />,
      );
    }
  });
  return <AbsoluteFill style={{mixBlendMode: 'screen'}}>{out}</AbsoluteFill>;
};
