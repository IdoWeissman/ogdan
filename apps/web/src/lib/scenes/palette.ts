import type { WeatherCondition } from '../../gql/graphql';

/** The time of day at the destination, as the sky shows it. */
export type Light = 'morning' | 'day' | 'sunset' | 'night';
type Sky = Light | 'cloudy' | 'rain';

/**
 * The colours of the drawn destination scenes (rules §2 · 10 · Scene). They are illustration, like
 * the logo: nothing else on a screen uses them, and the text on a scene uses the ink tokens.
 */
export interface Palette {
  /** Top and bottom of the sky. */
  sky: readonly [string, string];
  far: string;
  hill: string;
  water: string;
  glint: string;
  walls: readonly [string, string, string, string];
  roofs: readonly [string, string];
  window: string;
  cloud: string;
  sun: string;
}

const SKIES: Record<Sky, Palette> = {
  morning: {
    sky: ['#c4e2e2', '#fbe0b6'],
    far: '#a9cbc8',
    hill: '#6fa79b',
    water: '#5aa7ab',
    glint: '#fdeccd',
    walls: ['#fffaf0', '#fbe6c8', '#f6d3b4', '#eaf1ea'],
    roofs: ['#d07a54', '#c0654a'],
    window: '#7f9ea0',
    cloud: '#ffffff',
    sun: '#fff4d8',
  },
  day: {
    sky: ['#8fd0da', '#eaf3e8'],
    far: '#9ccbcd',
    hill: '#4f9484',
    water: '#2b8d9a',
    glint: '#bfe6e6',
    walls: ['#ffffff', '#fdebcd', '#f8d2b8', '#e6f1ee'],
    roofs: ['#d2683f', '#bd5636'],
    window: '#5f8a92',
    cloud: '#ffffff',
    sun: '#ffe7a8',
  },
  sunset: {
    sky: ['#f9d7a4', '#f3a077'],
    far: '#cf8f7c',
    hill: '#8a6a66',
    water: '#b8746a',
    glint: '#ffdca6',
    walls: ['#ffe6c4', '#f9cda0', '#f0b28c', '#f6dcc6'],
    roofs: ['#a94a35', '#94402f'],
    window: '#8a4b3c',
    cloud: '#ffe9d2',
    sun: '#fff0c4',
  },
  night: {
    sky: ['#03202c', '#125364'],
    far: '#0f4654',
    hill: '#0b3a45',
    water: '#14586a',
    glint: '#f7c583',
    walls: ['#2c5f6b', '#25545f', '#33656c', '#1f4c57'],
    roofs: ['#173f4a', '#12363f'],
    window: '#f7c583',
    cloud: '#2b5a66',
    sun: '#fdf1d8',
  },
  cloudy: {
    sky: ['#b4ccd0', '#e9ece3'],
    far: '#a5bdbf',
    hill: '#6c958d',
    water: '#5b8f97',
    glint: '#cfe0df',
    walls: ['#f7f6f0', '#f0e2cb', '#e8cdb8', '#e0e9e6'],
    roofs: ['#bd6f52', '#a96048'],
    window: '#6f8b90',
    cloud: '#ffffff',
    sun: '#ffffff',
  },
  rain: {
    sky: ['#9bb2b8', '#c9d5d3'],
    far: '#8aa3a8',
    hill: '#54787a',
    water: '#44727c',
    glint: '#a9c4c8',
    walls: ['#dfe5e3', '#d8d0c0', '#cfbbac', '#c9d6d5'],
    roofs: ['#99604f', '#885245'],
    window: '#f7d9a4',
    cloud: '#73909a',
    sun: '#ffffff',
  },
};

/** What each sky does to a colour picked for daylight: the colour it leans to, and how far. */
const CAST: Record<Sky, readonly [string, number]> = {
  morning: ['#fbe0b6', 0.12],
  day: ['#ffffff', 0],
  sunset: ['#a8503c', 0.3],
  night: ['#0d3f4c', 0.66],
  cloudy: ['#b9c6c4', 0.15],
  rain: ['#6d858b', 0.35],
};
/** At night the landmark is floodlit: it leans to lamplight instead. */
const FLOODLIT = ['#e0a457', 0.55] as const;

export function mix(from: string, to: string, amount: number): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2]
    .map((i) =>
      Math.round(channel(from, i) + (channel(to, i) - channel(from, i)) * amount)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

export interface Colors extends Palette {
  night: boolean;
  /** A daylight colour as it looks under this sky. */
  tone: (day: string) => string;
  /** The same for a landmark, which is floodlit at night. */
  lit: (day: string) => string;
}

const WET: readonly WeatherCondition[] = ['RAIN', 'STORM'];

export const isWet = (c: WeatherCondition | null) => c !== null && WET.includes(c);
/** Unknown weather keeps the light's own colours; only a known clear sky gets a sun, moon or stars. */
export const isClear = (c: WeatherCondition | null) => c === null || c === 'CLEAR';

export function colorsFor(light: Light, condition: WeatherCondition | null): Colors {
  // At night bad weather only hides the stars; by day it changes the whole picture.
  const sky: Sky =
    light === 'night' || isClear(condition) ? light : isWet(condition) ? 'rain' : 'cloudy';
  const night = sky === 'night';
  const tone = (day: string) => mix(day, ...CAST[sky]);
  return { ...SKIES[sky], night, tone, lit: night ? (day) => mix(day, ...FLOODLIT) : tone };
}
