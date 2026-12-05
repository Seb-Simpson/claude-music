/** Video geometry shared by the composition and the render CLI. */
export const VIDEO = {width: 1080, height: 1920, fps: 60};

/** y of the hit line (top edge of the keyboard). Notes fall from y = 0. */
export const HIT_Y = 1360;
export const KEYBOARD_HEIGHT = 250;
export const BLACK_KEY_HEIGHT = 0.62;
/** Side margin around the keyboard so edge keys are not cut by phone bezels. */
export const KEYBOARD_MARGIN = 24;

export const DEFAULT_SPEED = 430; // px / second
export const TAIL = 3.5; // seconds after the last note

/** Seconds of video before the first note hits: fall time plus a moment for the title. */
export const leadInFor = (speed: number) => Math.round((HIT_Y / speed + 1.2) * 1000) / 1000;
