import type {Hand} from './lib/types';

export type Theme = {
  /** Background: top and bottom of the vertical wash, plus a soft glow colour behind the keys. */
  bgTop: string;
  bgBottom: string;
  bgGlow: string;
  /** Note colours per hand: [white-key note, black-key note]. */
  hands: Record<Hand, [string, string]>;
  spark: string;
  title: string;
  subtitle: string;
  snow: boolean;
};

export const THEMES: Record<string, Theme> = {
  // Midnight blue and frost, cranberry left hand, warm gold sparks.
  christmas: {
    bgTop: '#08111c',
    bgBottom: '#132235',
    bgGlow: '#2b4a6b',
    hands: {R: ['#bfe7ff', '#7cc3ee'], L: ['#ff6b6b', '#d8434f']},
    spark: '#ffd88a',
    title: '#f4f8fc',
    subtitle: '#9fb6cc',
    snow: true,
  },
  // Deep night with aurora mint and violet.
  aurora: {
    bgTop: '#070b16',
    bgBottom: '#0f1a2b',
    bgGlow: '#1f4f57',
    hands: {R: ['#7ff5cf', '#3fcfa6'], L: ['#ae9cff', '#7d68f0']},
    spark: '#d9fff2',
    title: '#f2f7f6',
    subtitle: '#8fb3ad',
    snow: false,
  },
  // Warm dusk: amber and rose.
  ember: {
    bgTop: '#140b0b',
    bgBottom: '#24130f',
    bgGlow: '#5a2a18',
    hands: {R: ['#ffc46b', '#f29a38'], L: ['#ff7f9c', '#e0537a']},
    spark: '#fff0c8',
    title: '#fff6ec',
    subtitle: '#c9a58f',
    snow: false,
  },
};

export const getTheme = (name: string): Theme => THEMES[name] ?? THEMES.aurora;
