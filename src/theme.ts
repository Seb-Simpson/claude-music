import type {Hand} from './lib/types';

export type Theme = {
  /** Stage background, top to bottom. */
  bgTop: string;
  bgBottom: string;
  /** Colour of the overhead stage light and the haze it catches. */
  light: string;
  /** Out-of-focus lights in the background. */
  bokeh: string[];
  /** Note colours per hand: [white-key note, black-key note]. */
  hands: Record<Hand, [string, string]>;
  spark: string;
  title: string;
  subtitle: string;
  snow: boolean;
};

export const THEMES: Record<string, Theme> = {
  // Candlelit evening: evergreen-black stage, gold right hand, cranberry left hand, fairy lights.
  christmas: {
    bgTop: '#040706',
    bgBottom: '#0b1512',
    light: '#ffcf8f',
    bokeh: ['#ffc56e', '#ff6f5e', '#ffe7bd', '#ffb347', '#e8495a'],
    hands: {R: ['#ffd27f', '#f0a93c'], L: ['#ff6b6b', '#d93f52']},
    spark: '#fff0c4',
    title: '#fff6e6',
    subtitle: '#d6b27a',
    snow: true,
  },
  // Northern night: blue-black stage, mint and violet.
  aurora: {
    bgTop: '#03060c',
    bgBottom: '#0a1220',
    light: '#9ff5dc',
    bokeh: ['#5ee6c0', '#8b7bff', '#b8fff0', '#4aa8ff'],
    hands: {R: ['#7ff5cf', '#34cfa2'], L: ['#b4a3ff', '#7d68f0']},
    spark: '#e6fff7',
    title: '#f1fbf8',
    subtitle: '#86b8ad',
    snow: false,
  },
  // Late-night jazz club: smoky brown-black, amber and rose.
  ember: {
    bgTop: '#080404',
    bgBottom: '#170c08',
    light: '#ffb070',
    bokeh: ['#ff9a4a', '#ff5f7a', '#ffd9a0'],
    hands: {R: ['#ffc46b', '#f29a38'], L: ['#ff7f9c', '#e0537a']},
    spark: '#fff0c8',
    title: '#fff4e8',
    subtitle: '#c99a78',
    snow: false,
  },
};

export const getTheme = (name: string): Theme => THEMES[name] ?? THEMES.aurora;
