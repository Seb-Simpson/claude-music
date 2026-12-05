import {AbsoluteFill, staticFile} from 'remotion';
import {HIT_Y, VIDEO} from '../lib/layout';
import {rgba} from '../lib/color';
import {hash} from '../lib/random';
import type {KeyLayout} from '../lib/keyboard';
import type {Theme} from '../theme';

/** Stage: base wash, overhead light cone, drifting haze, fairy-light bokeh, octave guides. */
export const Stage: React.FC<{theme: Theme; keys: KeyLayout[]; offsetX: number; t: number}> = ({theme, keys, offsetX, t}) => (
  <AbsoluteFill style={{background: `linear-gradient(to bottom, ${theme.bgTop}, ${theme.bgBottom} 70%, ${theme.bgTop})`}}>
    {/* Overhead light: a soft cone from above the frame. */}
    <AbsoluteFill
      style={{
        background: `radial-gradient(70% 55% at 50% -8%, ${rgba(theme.light, 0.22)} 0%, ${rgba(theme.light, 0.06)} 45%, transparent 75%)`,
      }}
    />
    <LightShafts theme={theme} t={t} />
    <Haze t={t} />
    <Bokeh theme={theme} t={t} />
    {/* Faint guide lines at every C so the eye can read octaves. */}
    {keys
      .filter((k) => k.midi % 12 === 0)
      .map((k) => (
        <div
          key={k.midi}
          style={{
            position: 'absolute',
            left: offsetX + k.x,
            top: 380,
            width: 1,
            height: HIT_Y - 380,
            background: `linear-gradient(to bottom, transparent, ${rgba(theme.light, 0.08)} 50%, ${rgba(theme.light, 0.12)})`,
          }}
        />
      ))}
    {/* Warm pool of light where the music lands. */}
    <div
      style={{
        position: 'absolute',
        left: -200,
        width: VIDEO.width + 400,
        top: HIT_Y - 420,
        height: 600,
        background: `radial-gradient(50% 50% at 50% 70%, ${rgba(theme.light, 0.1)}, transparent 70%)`,
      }}
    />
  </AbsoluteFill>
);

const LightShafts: React.FC<{theme: Theme; t: number}> = ({theme, t}) => (
  <AbsoluteFill style={{mixBlendMode: 'screen', opacity: 0.55}}>
    {[-14, 3, 17].map((deg, i) => {
      const sway = Math.sin(t * 0.18 + i * 2.1) * 2.5;
      const pulse = 0.75 + 0.25 * Math.sin(t * 0.33 + i * 1.7);
      return (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: VIDEO.width / 2 - 90 + (i - 1) * 140,
            top: -120,
            width: 180 + i * 40,
            height: 1500,
            transformOrigin: '50% 0%',
            transform: `rotate(${deg + sway}deg)`,
            background: `linear-gradient(to bottom, ${rgba(theme.light, 0.16 * pulse)}, ${rgba(theme.light, 0.04 * pulse)} 60%, transparent)`,
            // Soft sides without a blur filter (blur clips into visible rectangles).
            maskImage: 'linear-gradient(to right, transparent, black 50%, transparent)',
            WebkitMaskImage: 'linear-gradient(to right, transparent, black 50%, transparent)',
          }}
        />
      );
    })}
  </AbsoluteFill>
);

const Haze: React.FC<{t: number}> = ({t}) => (
  <>
    {[
      {size: 1500, speed: 9, opacity: 0.07, y: 0},
      {size: 1100, speed: -14, opacity: 0.05, y: 300},
    ].map((l, i) => (
      <AbsoluteFill
        key={i}
        style={{
          backgroundImage: `url(${staticFile('textures/haze.png')})`,
          backgroundSize: `${l.size}px ${l.size}px`,
          backgroundPosition: `${(t * l.speed) % l.size}px ${l.y + t * 4}px`,
          opacity: l.opacity,
          maskImage: 'linear-gradient(to bottom, black, black 60%, transparent 75%)',
          WebkitMaskImage: 'linear-gradient(to bottom, black, black 60%, transparent 75%)',
        }}
      />
    ))}
  </>
);

const BOKEH = Array.from({length: 26}, (_, i) => {
  const depth = hash(i, 11);
  return {
    x: hash(i, 12) * (VIDEO.width + 200) - 100,
    y: 60 + Math.pow(hash(i, 13), 1.3) * 1150,
    size: 50 + depth * 150,
    color: i,
    drift: 6 + hash(i, 14) * 14,
    phase: hash(i, 15) * 6.28,
    twinkle: 0.4 + hash(i, 16) * 0.9,
    opacity: 0.06 + (1 - depth) * 0.16,
  };
});

const Bokeh: React.FC<{theme: Theme; t: number}> = ({theme, t}) => (
  <AbsoluteFill style={{mixBlendMode: 'screen'}}>
    {BOKEH.map((b, i) => {
      const c = theme.bokeh[b.color % theme.bokeh.length];
      const flicker = 0.7 + 0.3 * Math.sin(t * b.twinkle + b.phase);
      return (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: b.x + Math.sin(t * 0.15 + b.phase) * b.drift,
            top: b.y + Math.cos(t * 0.12 + b.phase) * b.drift,
            width: b.size,
            height: b.size,
            borderRadius: '50%',
            opacity: b.opacity * flicker,
            background: `radial-gradient(closest-side, ${rgba(c, 0.5)}, ${rgba(c, 0.42)} 78%, ${rgba(c, 0.55)} 90%, transparent)`,
          }}
        />
      );
    })}
  </AbsoluteFill>
);

const FLAKES = Array.from({length: 70}, (_, i) => {
  const depth = hash(i, 1); // 0 = far, 1 = near
  return {
    x: hash(i, 2) * VIDEO.width,
    y: hash(i, 3) * VIDEO.height,
    size: 2 + depth * depth * 9,
    speed: 22 + depth * 75,
    sway: 10 + hash(i, 4) * 25,
    phase: hash(i, 5) * Math.PI * 2,
    opacity: 0.15 + depth * 0.4,
    blur: depth > 0.7 ? (depth - 0.7) * 10 : 0,
  };
});

export const Snow: React.FC<{t: number}> = ({t}) => (
  <AbsoluteFill>
    {FLAKES.map((f, i) => {
      const y = ((f.y + f.speed * t) % (VIDEO.height + 40)) - 20;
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
            background: 'radial-gradient(closest-side, white, rgba(255,255,255,0.6) 60%, transparent)',
            opacity: f.opacity,
            filter: f.blur ? `blur(${f.blur.toFixed(1)}px)` : undefined,
          }}
        />
      );
    })}
  </AbsoluteFill>
);

/** Top layer: vignette and moving film grain. */
export const Finish: React.FC<{frame: number}> = ({frame}) => (
  <>
    <AbsoluteFill style={{background: 'radial-gradient(90% 75% at 50% 45%, transparent 55%, rgba(0,0,0,0.55) 100%)'}} />
    <AbsoluteFill
      style={{
        backgroundImage: `url(${staticFile('textures/grain.png')})`,
        backgroundSize: '512px 512px',
        backgroundPosition: `${Math.floor(hash(frame, 1) * 512)}px ${Math.floor(hash(frame, 2) * 512)}px`,
        mixBlendMode: 'overlay',
        opacity: 0.12,
      }}
    />
  </>
);
