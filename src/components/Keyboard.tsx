import {AbsoluteFill} from 'remotion';
import {BLACK_KEY_HEIGHT, HIT_Y, KEYBOARD_HEIGHT, VIDEO} from '../lib/layout';
import {mix} from '../lib/color';
import {noteName} from '../lib/noteNames';
import type {KeyLayout} from '../lib/keyboard';

export const RAIL_HEIGHT = 6;
export const FELT_HEIGHT = 10;
export const KEYS_TOP = HIT_Y + RAIL_HEIGHT + FELT_HEIGHT;
export const KEYS_BOTTOM = KEYS_TOP + KEYBOARD_HEIGHT;

type Props = {keys: KeyLayout[]; pressed: Map<number, string>; offsetX: number; musicKey: number};

const Keys: React.FC<Props & {top: number}> = ({keys, pressed, offsetX, musicKey, top}) => (
  <>
    {keys
      .filter((k) => !k.black)
      .map((k) => {
        const c = pressed.get(k.midi);
        const isC = k.midi % 12 === 0;
        const label = c ? noteName(k.midi, musicKey) : isC ? `C${k.midi / 12 - 1}` : null;
        return (
          <div
            key={k.midi}
            style={{
              position: 'absolute',
              left: offsetX + k.x + 1,
              top,
              width: k.width - 2,
              height: KEYBOARD_HEIGHT - (c ? 3 : 0),
              borderRadius: '0 0 6px 6px',
              background: c
                ? `linear-gradient(to bottom, ${mix(c, '#000000', 0.12)} 0%, ${c} 35%, ${mix(c, '#fffaf0', 0.45)} 100%)`
                : 'linear-gradient(to bottom, #d9d3c7 0%, #f6f2e9 6%, #fbf8f1 55%, #ece6da 100%)',
              boxShadow: c
                ? 'inset 0 10px 14px -8px rgba(0,0,0,0.45), inset 0 -3px 0 rgba(0,0,0,0.12)'
                : 'inset -1px 0 0 rgba(0,0,0,0.10), inset 1px 0 0 rgba(255,255,255,0.7), inset 0 -10px 0 #d9d1c2, inset 0 -11px 0 rgba(0,0,0,0.10)',
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'center',
            }}
          >
            {label ? (
              <span
                style={{
                  fontFamily: 'Outfit',
                  fontWeight: c ? 700 : 500,
                  fontSize: Math.min(20, k.width * 0.5),
                  paddingBottom: 18,
                  color: c ? mix(c, '#000000', 0.7) : 'rgba(60,52,40,0.45)',
                  letterSpacing: '-0.02em',
                }}
              >
                {label}
              </span>
            ) : null}
          </div>
        );
      })}
    {keys
      .filter((k) => k.black)
      .map((k) => {
        const c = pressed.get(k.midi);
        return (
          <div
            key={k.midi}
            style={{
              position: 'absolute',
              left: offsetX + k.x,
              top,
              width: k.width,
              height: KEYBOARD_HEIGHT * BLACK_KEY_HEIGHT - (c ? 4 : 0),
              borderRadius: '0 0 4px 4px',
              background: c
                ? `linear-gradient(to bottom, ${mix(c, '#000000', 0.5)}, ${c} 80%, ${mix(c, '#ffffff', 0.2)})`
                : 'linear-gradient(to right, #0c0c0f, #26262c 30%, #1a1a1f 70%, #08080a)',
              boxShadow: c
                ? '0 2px 4px rgba(0,0,0,0.6)'
                : 'inset 0 -12px 0 -2px #2e2e35, inset 0 -13px 0 -1px rgba(255,255,255,0.06), 0 5px 8px rgba(0,0,0,0.6)',
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'center',
            }}
          >
            {c ? (
              <span
                style={{
                  fontFamily: 'Outfit',
                  fontWeight: 700,
                  fontSize: Math.min(15, k.width * 0.62),
                  paddingBottom: 12,
                  color: mix(c, '#000000', 0.75),
                  letterSpacing: '-0.04em',
                }}
              >
                {noteName(k.midi, musicKey)}
              </span>
            ) : null}
          </div>
        );
      })}
  </>
);

/** The keyboard: polished black rail, red felt (as inside a grand piano), keys, and their reflection below. */
export const Keyboard: React.FC<Props> = (props) => (
  <>
    {/* Key bed behind the keys shows through the gaps; glossy lacquer surface below reflects them. */}
    <div
      style={{
        position: 'absolute',
        left: 0,
        top: HIT_Y,
        width: VIDEO.width,
        height: VIDEO.height - HIT_Y,
        background: 'linear-gradient(to bottom, #050506, #050506 60%, #000)',
      }}
    />
    <AbsoluteFill
      style={{
        transform: `translateY(${2 * KEYS_BOTTOM + 8}px) scaleY(-1)`,
        transformOrigin: '0 0',
        opacity: 0.22,
        filter: 'blur(1.5px)',
        maskImage: `linear-gradient(to bottom, transparent ${KEYS_TOP + 40}px, black ${KEYS_BOTTOM}px)`,
        WebkitMaskImage: `linear-gradient(to bottom, transparent ${KEYS_TOP + 40}px, black ${KEYS_BOTTOM}px)`,
      }}
    >
      <Keys {...props} top={KEYS_TOP} />
    </AbsoluteFill>
    <Keys {...props} top={KEYS_TOP} />
    {/* Black lacquer rail with a highlight line, then the felt casting a shadow onto the keys. */}
    <div
      style={{
        position: 'absolute',
        left: 0,
        top: HIT_Y,
        width: VIDEO.width,
        height: RAIL_HEIGHT,
        background: 'linear-gradient(to bottom, #3a3a40, #0b0b0d 40%, #000)',
      }}
    />
    <div
      style={{
        position: 'absolute',
        left: 0,
        top: HIT_Y + RAIL_HEIGHT,
        width: VIDEO.width,
        height: FELT_HEIGHT,
        background: 'linear-gradient(to bottom, #8f1b27, #5e0e17)',
        boxShadow: '0 5px 12px rgba(0,0,0,0.6)',
      }}
    />
  </>
);
