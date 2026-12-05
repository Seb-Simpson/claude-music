import {interpolate, useVideoConfig} from 'remotion';
import {Easing} from 'remotion';
import type {Theme} from '../theme';

/** Title comes into focus as the video opens: blur to sharp, tracking settling in. */
export const Title: React.FC<{title: string; artist: string; frame: number; theme: Theme}> = ({title, artist, frame, theme}) => {
  const {fps} = useVideoConfig();
  const ease = (from: number, to: number) =>
    interpolate(frame, [from * fps, to * fps], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  const a = ease(0.1, 1.4);
  const b = ease(0.7, 1.7);
  const size = Math.max(66, Math.min(118, 2000 / Math.max(9, title.length)));
  return (
    <div style={{position: 'absolute', left: 60, right: 60, top: 170, textAlign: 'center'}}>
      <div
        style={{
          fontFamily: 'Fraunces',
          fontWeight: 600,
          fontSize: size,
          lineHeight: 1.0,
          letterSpacing: `${0.06 * (1 - a) - 0.015}em`,
          color: theme.title,
          opacity: a,
          filter: `blur(${(1 - a) * 14}px)`,
          textShadow: `0 0 40px rgba(0,0,0,0.6), 0 0 60px ${theme.subtitle}33`,
        }}
      >
        {title}
      </div>
      {artist ? (
        <div
          style={{
            fontFamily: 'Fraunces',
            fontStyle: 'italic',
            fontWeight: 600,
            fontSize: 40,
            marginTop: 20,
            color: theme.subtitle,
            opacity: b,
            transform: `translateY(${(1 - b) * 16}px)`,
          }}
        >
          {artist}
        </div>
      ) : null}
    </div>
  );
};
