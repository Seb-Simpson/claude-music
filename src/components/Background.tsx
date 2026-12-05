import {AbsoluteFill} from 'remotion';
import {HIT_Y, VIDEO} from '../lib/layout';
import {rgba} from '../lib/color';
import {hash} from '../lib/random';
import type {KeyLayout} from '../lib/keyboard';
import type {Theme} from '../theme';

export const Background: React.FC<{theme: Theme; keys: KeyLayout[]; offsetX: number}> = ({theme, keys, offsetX}) => (
  <AbsoluteFill
    style={{
      background: `radial-gradient(120% 55% at 50% ${HIT_Y}px, ${rgba(theme.bgGlow, 0.55)} 0%, transparent 70%),
        linear-gradient(to bottom, ${theme.bgTop}, ${theme.bgBottom})`,
    }}
  >
    {/* Faint guide lines at every C, so the eye can read octaves. */}
    {keys
      .filter((k) => k.midi % 12 === 0)
      .map((k) => (
        <div
          key={k.midi}
          style={{
            position: 'absolute',
            left: offsetX + k.x,
            top: 0,
            width: 1,
            height: HIT_Y,
            background: `linear-gradient(to bottom, transparent, rgba(255,255,255,0.07) 40%, rgba(255,255,255,0.05))`,
          }}
        />
      ))}
  </AbsoluteFill>
);

const FLAKES = Array.from({length: 90}, (_, i) => {
  const depth = hash(i, 1); // 0 = far, 1 = near
  return {
    x: hash(i, 2) * VIDEO.width,
    y: hash(i, 3) * VIDEO.height,
    size: 2 + depth * 5,
    speed: 25 + depth * 70,
    sway: 10 + hash(i, 4) * 25,
    phase: hash(i, 5) * Math.PI * 2,
    opacity: 0.18 + depth * 0.45,
    blur: depth > 0.75 ? 1.5 : 0,
  };
});

export const Snow: React.FC<{t: number}> = ({t}) => (
  <AbsoluteFill>
    {FLAKES.map((f, i) => {
      const y = (f.y + f.speed * t) % (VIDEO.height + 20) - 10;
      const x = f.x + Math.sin(t * 0.6 + f.phase) * f.sway;
      return (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: x,
            top: y,
            width: f.size,
            height: f.size,
            borderRadius: '50%',
            background: 'white',
            opacity: f.opacity,
            filter: f.blur ? `blur(${f.blur}px)` : undefined,
          }}
        />
      );
    })}
  </AbsoluteFill>
);
