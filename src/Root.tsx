import {CalculateMetadataFunction, Composition, staticFile} from 'remotion';
import {PianoShort, type PianoShortProps} from './PianoShort';
import {VIDEO} from './lib/layout';
import type {SongData} from './lib/types';

const calculateMetadata: CalculateMetadataFunction<PianoShortProps> = async ({props, abortSignal}) => {
  const res = await fetch(staticFile(`songs/${props.songId}/song.json`), {signal: abortSignal});
  if (!res.ok) throw new Error(`No prepared song "${props.songId}". Run: npm run render -- songs/<file>.mid`);
  const song = (await res.json()) as SongData;
  return {
    durationInFrames: Math.ceil((song.leadIn + song.duration + song.tail) * VIDEO.fps),
    props: {...props, song},
  };
};

export const Root = () => (
  <Composition
    id="PianoShort"
    component={PianoShort}
    width={VIDEO.width}
    height={VIDEO.height}
    fps={VIDEO.fps}
    durationInFrames={VIDEO.fps * 10}
    defaultProps={{songId: 'deck-the-halls', song: null, withAudio: true}}
    calculateMetadata={calculateMetadata}
  />
);
