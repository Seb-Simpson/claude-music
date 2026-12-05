import {interpolate, spring, useVideoConfig} from 'remotion';
import {HIT_Y, KEYBOARD_HEIGHT, VIDEO} from '../lib/layout';
import type {Theme} from '../theme';
import {FELT_HEIGHT} from './Keyboard';

const MARGIN = 72;

export const Title: React.FC<{title: string; artist: string; frame: number; theme: Theme}> = ({title, artist, frame, theme}) => {
  const {fps} = useVideoConfig();
  const enter = (delay: number) => spring({frame: frame - delay * fps, fps, config: {damping: 200}, durationInFrames: Math.round(fps * 0.9)});
  const a = enter(0.15);
  const b = enter(0.35);
  // Shrink long titles so they stay on one or two lines.
  const size = Math.max(64, Math.min(104, 1700 / Math.max(8, title.length)));
  return (
    <div style={{position: 'absolute', left: MARGIN, right: MARGIN, top: 190}}>
      <div
        style={{
          fontFamily: 'Outfit',
          fontWeight: 700,
          fontSize: size,
          lineHeight: 1.02,
          letterSpacing: '-0.02em',
          color: theme.title,
          opacity: a,
          transform: `translateY(${(1 - a) * 40}px)`,
          textShadow: '0 4px 30px rgba(0,0,0,0.45)',
        }}
      >
        {title}
      </div>
      {artist ? (
        <div
          style={{
            fontFamily: 'Inter',
            fontWeight: 500,
            fontSize: 40,
            marginTop: 18,
            color: theme.subtitle,
            opacity: b,
            transform: `translateY(${(1 - b) * 24}px)`,
          }}
        >
          {artist}
        </div>
      ) : null}
    </div>
  );
};

export const Progress: React.FC<{progress: number; theme: Theme}> = ({progress, theme}) => {
  const p = interpolate(progress, [0, 1], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const width = VIDEO.width - MARGIN * 2;
  return (
    <div
      style={{
        position: 'absolute',
        left: MARGIN,
        top: HIT_Y + FELT_HEIGHT + KEYBOARD_HEIGHT + 40,
        width,
        height: 5,
        borderRadius: 3,
        background: 'rgba(255,255,255,0.12)',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          width: width * p,
          height: '100%',
          borderRadius: 3,
          background: `linear-gradient(to right, ${theme.hands.L[0]}, ${theme.hands.R[0]})`,
        }}
      />
    </div>
  );
};
