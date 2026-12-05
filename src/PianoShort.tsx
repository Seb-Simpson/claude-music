import {useMemo} from 'react';
import {AbsoluteFill, Audio, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import './fonts.css';
import {Finish, Snow, Stage} from './components/Background';
import {Impacts, Particles} from './components/Effects';
import {Keyboard} from './components/Keyboard';
import {NoteField, noteColor} from './components/NoteField';
import {Title} from './components/Overlay';
import {isBlack, keyRange, layoutKeys} from './lib/keyboard';
import {KEYBOARD_MARGIN, VIDEO} from './lib/layout';
import {detectKey} from './lib/noteNames';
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
  const {keys, keyMap, musicKey} = useMemo(() => {
    const {low, high} = keyRange(song.notes);
    const keys = layoutKeys(low, high, VIDEO.width - KEYBOARD_MARGIN * 2);
    return {keys, keyMap: new Map(keys.map((k) => [k.midi, k])), musicKey: detectKey(song.notes)};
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

  const fx = {notes: song.notes, t, keys: keyMap, offsetX: KEYBOARD_MARGIN, theme};
  return (
    <AbsoluteFill style={{backgroundColor: '#000'}}>
      <AbsoluteFill style={{opacity: outro}}>
        <Stage theme={theme} keys={keys} offsetX={KEYBOARD_MARGIN} t={videoT} />
        {theme.snow ? <Snow t={videoT} /> : null}
        <NoteField speed={song.speed} musicKey={musicKey} {...fx} />
        <Keyboard keys={keys} pressed={pressed} offsetX={KEYBOARD_MARGIN} musicKey={musicKey} />
        <Impacts {...fx} />
        <Particles {...fx} />
        <Title title={song.title} artist={song.artist} frame={frame} theme={theme} />
        <Finish frame={frame} />
      </AbsoluteFill>
      {withAudio ? <Audio src={staticFile(`songs/${songId}/audio.wav`)} /> : null}
    </AbsoluteFill>
  );
};
