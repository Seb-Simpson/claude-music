import {useMemo} from 'react';
import {AbsoluteFill, Audio, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import './fonts.css';
import {Background, Snow} from './components/Background';
import {Beams, Sparks} from './components/Effects';
import {Keyboard} from './components/Keyboard';
import {NoteField, noteColor} from './components/NoteField';
import {Progress, Title} from './components/Overlay';
import {isBlack, keyRange, layoutKeys} from './lib/keyboard';
import {KEYBOARD_MARGIN, VIDEO} from './lib/layout';
import {isActive} from './lib/timeline';
import type {SongData} from './lib/types';
import {getTheme} from './theme';

export type PianoShortProps = {
  songId: string;
  song: SongData | null;
  /** Studio preview plays the WAV; final renders are muxed with ffmpeg instead. */
  withAudio: boolean;
};

export const PianoShort: React.FC<PianoShortProps> = ({songId, song, withAudio}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  if (!song) throw new Error('Song data was not loaded');

  const theme = getTheme(song.theme);
  const {keys, keyMap} = useMemo(() => {
    const {low, high} = keyRange(song.notes);
    const keys = layoutKeys(low, high, VIDEO.width - KEYBOARD_MARGIN * 2);
    return {keys, keyMap: new Map(keys.map((k) => [k.midi, k]))};
  }, [song]);

  const videoT = frame / fps;
  const t = videoT - song.leadIn;

  const pressed = new Map<number, string>();
  for (const n of song.notes) {
    if (n.start > t) break;
    if (isActive(n, t)) pressed.set(n.midi, noteColor(theme, n, isBlack(n.midi)));
  }

  // Fade the scene out over the final second so the loop restarts cleanly.
  const outro = interpolate(frame, [durationInFrames - fps, durationInFrames - 1], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const fx = {t, keys: keyMap, offsetX: KEYBOARD_MARGIN, theme};
  return (
    <AbsoluteFill style={{backgroundColor: theme.bgTop}}>
      <AbsoluteFill style={{opacity: outro}}>
        <Background theme={theme} keys={keys} offsetX={KEYBOARD_MARGIN} />
        {theme.snow ? <Snow t={videoT} /> : null}
        <NoteField notes={song.notes} speed={song.speed} {...fx} />
        <Keyboard keys={keys} pressed={pressed} offsetX={KEYBOARD_MARGIN} />
        <Beams notes={song.notes} {...fx} />
        <Sparks notes={song.notes} {...fx} />
        <Title title={song.title} artist={song.artist} frame={frame} theme={theme} />
        <Progress progress={t / song.duration} theme={theme} />
      </AbsoluteFill>
      {withAudio ? <Audio src={staticFile(`songs/${songId}/audio.wav`)} /> : null}
    </AbsoluteFill>
  );
};
