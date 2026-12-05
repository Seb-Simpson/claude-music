import {BLACK_KEY_HEIGHT, HIT_Y, KEYBOARD_HEIGHT, VIDEO} from '../lib/layout';
import {mix} from '../lib/color';
import type {KeyLayout} from '../lib/keyboard';

export const FELT_HEIGHT = 12;

/** pressed: midi → colour of the hand holding it. */
export const Keyboard: React.FC<{keys: KeyLayout[]; pressed: Map<number, string>; offsetX: number}> = ({keys, pressed, offsetX}) => {
  const top = HIT_Y + FELT_HEIGHT;
  return (
    <>
      {/* Key bed behind the keys shows through the gaps. */}
      <div style={{position: 'absolute', left: 0, top: HIT_Y, width: VIDEO.width, height: FELT_HEIGHT + KEYBOARD_HEIGHT + 10, background: '#050507'}} />
      {keys
        .filter((k) => !k.black)
        .map((k) => {
          const c = pressed.get(k.midi);
          return (
            <div
              key={k.midi}
              style={{
                position: 'absolute',
                left: offsetX + k.x + 1,
                top,
                width: k.width - 2,
                height: KEYBOARD_HEIGHT - (c ? 2 : 0),
                borderRadius: '0 0 7px 7px',
                background: c
                  ? `linear-gradient(to bottom, ${mix(c, '#ffffff', 0.05)} 0%, ${mix(c, '#fbf9f4', 0.25)} 60%, ${mix(c, '#fbf9f4', 0.45)} 100%)`
                  : 'linear-gradient(to bottom, #fdfcf8 0%, #f3efe6 70%, #e4ded2 100%)',
                boxShadow: c ? `inset 0 -3px 0 rgba(0,0,0,0.12), inset 0 24px 30px -12px rgba(255,255,255,0.65)` : 'inset 0 -9px 0 #d4cdbf, inset 0 -10px 0 rgba(0,0,0,0.08)',
              }}
            />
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
                height: KEYBOARD_HEIGHT * BLACK_KEY_HEIGHT - (c ? 3 : 0),
                borderRadius: '0 0 5px 5px',
                background: c
                  ? `linear-gradient(to bottom, ${mix(c, '#000000', 0.25)}, ${c})`
                  : 'linear-gradient(to bottom, #232329 0%, #141418 75%, #2c2c33 100%)',
                boxShadow: c
                  ? 'inset 0 -3px 0 rgba(0,0,0,0.3), 0 3px 6px rgba(0,0,0,0.5)'
                  : 'inset 1px 0 0 rgba(255,255,255,0.08), inset 0 -10px 0 #34343c, 0 4px 8px rgba(0,0,0,0.55)',
              }}
            />
          );
        })}
      {/* Red felt strip, as inside a grand piano, with a shadow cast onto the keys. */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: HIT_Y,
          width: VIDEO.width,
          height: FELT_HEIGHT,
          background: 'linear-gradient(to bottom, #a3222f, #6e1019)',
          boxShadow: '0 4px 10px rgba(0,0,0,0.55)',
        }}
      />
    </>
  );
};
