import type { WeatherCondition } from '../../gql/graphql';
import {
  BLOCK,
  dot,
  dots,
  path,
  random,
  range,
  SCENE_HEIGHT,
  type Mover,
  type Scene,
  type Stage,
} from './draw';
import * as americas from './americas';
import * as asia from './asia';
import * as europe from './europe';
import * as mediterranean from './mediterranean';
import { colorsFor, isWet, type Colors, type Light } from './palette';
import type { SceneId } from './places';
import * as world from './world';

export { lightAt } from './light';
export { sceneFor, type SceneId } from './places';
export { BLOCK, SCENE_HEIGHT, TEXT } from './draw';
export type { Light } from './palette';
export * from './pictures';

const SCENES: Record<SceneId, Scene> = {
  ...americas,
  ...asia,
  ...europe,
  ...mediterranean,
  ...world,
};
export const ALL_SCENES = Object.keys(SCENES) as SceneId[];

export interface SceneRequest {
  scene: SceneId;
  light: Light;
  /** Null when the weather isn't known: a plain sky that promises nothing, no line of text. */
  condition: WeatherCondition | null;
  /** How far the scene runs past its 390px block on each side. */
  before?: number;
  after?: number;
  /** Hebrew reads from the right, so the landmark moves to the left. */
  mirrored?: boolean;
  /** Under 1, the picture is drawn smaller, so that its whole block fits (see `fitTo`). */
  fit?: number;
}

/** How much smaller the picture is on a screen narrower than its block, so nothing is cut off. */
export const fitTo = (width: number) => Math.min(1, width / BLOCK);

export interface Drawing {
  /** Each layer is a whole <svg>, listed from the back to the front. Stars twinkle, clouds drift. */
  stars: string | null;
  /** The sun or the moon; in a storm, lightning. */
  heavens: string | null;
  clouds: string | null;
  scene: string;
  /** Comes in from `from` when the scene opens. */
  mover: Mover;
  /** Bands of fog in front of everything drawn, below the text. */
  mist: string | null;
  /** One tile of rain or snow taller than the scene by `FALL`, so it can loop. */
  falling: string | null;
  sky: readonly [string, string];
}

/** The sky goes on above the scene, for a heading that wraps or grows with the phone's text size. */
export const CANVAS_HEIGHT = SCENE_HEIGHT * 2;
/** The distance the falling layer travels before it repeats. */
export const FALL = 80;
/** Clouds and what falls are drawn this much wider on each side, as they move sideways. */
export const MARGIN = 32;
/** Rain leans this far sideways over one `FALL`. */
export const LEAN = 14.4;

const svg = (from: number, width: number, height: number, content: string, fit = 1) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width * fit}" height="${height * fit}" viewBox="${from} ${SCENE_HEIGHT - height} ${width} ${height}">${content}</svg>`;

/** The sun or the moon, in the corner past the end of a long headline, or low by the horizon. */
function heavens(k: Colors, light: Light): string {
  if (k.night)
    return (
      dots([[366, 26, 20]], k.sun, 0.1) +
      path('M370 15.5a11 11 0 1 0 6.500 14.500a9.500 9.500 0 0 1 -6.500 -14.500z', k.sun)
    );
  const [x, y, r] =
    light === 'day' ? [366, 24, 13] : light === 'morning' ? [232, 134, 14] : [200, 142, 18];
  return dots([[x, y, r * 2.2]], k.sun, 0.3) + dots([[x, y, r]], k.sun);
}

/** One still bolt where the moon would be, past the end of the headline. It never flashes. */
const lightning = (k: Colors) => path('M371 28L359 60h9l-7 29l20 -38h-10l9 -23z', k.sun);

/** Long flat bands, thicker towards the ground, that leave the text and the tall landmarks clear. */
function mist(k: Colors, x0: number, x1: number): string {
  const next = random(21);
  let d = '';
  for (const [y, height] of [
    [126, 7],
    [146, 9],
    [167, 11],
    [189, 13],
  ] as const)
    for (let x = x0 - next() * 120; x < x1;) {
      const w = 110 + next() * 150;
      const r = height / 2;
      d += `M${x.toFixed(0)} ${y}h${w.toFixed(0)}a${r} ${r} 0 0 1 0 ${height}h-${w.toFixed(0)}a${r} ${r} 0 0 1 0 -${height}z`;
      x += w + 24 + next() * 50;
    }
  return path(d, k.cloud, k.night ? 0.5 : 0.62);
}

/** Stars keep clear of the text, on the left of the block. */
function stars(k: Colors, x0: number, x1: number): string {
  const next = random(3);
  const all = range(Math.ceil((x1 - x0) / 7))
    .map(() => [x0 + next() * (x1 - x0), next() * 120 - 10, 0.5 + next() * 0.9] as const)
    .filter(([x, y]) => x > 346 || y < 12);
  return dots(all, k.sun, 0.7);
}

const CLOUD =
  'M-46 14Q-58 14 -56 3Q-54 -7 -42 -6Q-38 -22 -20 -20Q-6 -34 12 -22Q32 -24 34 -7Q52 -8 52 4Q52 14 40 14Z';

function clouds(k: Colors, condition: WeatherCondition, x0: number, x1: number): string {
  if (condition === 'CLEAR') {
    return `<g transform="translate(92 132) scale(.6)">${path(CLOUD, k.cloud, 0.6)}</g>`;
  }
  const next = random(9);
  const low = isWet(condition) ? 8 : 16;
  return range(Math.ceil((x1 - x0) / 165))
    .map((i) => {
      const x = x0 + 60 + i * 165 + next() * 40;
      const y = low + next() * 12;
      const size = 1 + next() * 0.7;
      return `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${size.toFixed(2)})">${path(CLOUD, k.cloud, 0.6)}</g>`;
    })
    .join('');
}

function falling(
  condition: WeatherCondition | null,
  night: boolean,
  x0: number,
  x1: number,
): string | null {
  // fainter at night: white on dark, it would hide the white text it falls behind
  const snow = condition === 'SNOW';
  if (!snow && !isWet(condition)) return null;
  const next = random(14);
  const width = x1 - x0;
  const top = SCENE_HEIGHT - CANVAS_HEIGHT - FALL;
  const rows = Math.ceil((CANVAS_HEIGHT + FALL) / FALL);
  let d = '';
  for (let i = 0; i < width / 12; i++) {
    const x = x0 + next() * (width + 80);
    const y = next() * FALL;
    const size = 1.2 + next();
    for (let j = 0; j < rows; j++) {
      const px = (x - j * (snow ? 0 : LEAN)).toFixed(1);
      const py = (top + y + j * FALL).toFixed(1);
      d += snow ? dot(Number(px), Number(py), size) : `M${px} ${py}l-2 11`;
    }
  }
  const content = snow
    ? path(d, '#ffffff', night ? 0.22 : 0.9)
    : `<path d="${d}" fill="none" stroke="#f2f7f7" stroke-width="1.3" stroke-linecap="round" opacity="${night ? 0.25 : 0.45}"/>`;
  return svg(x0, width, CANVAS_HEIGHT + FALL, content);
}

export function drawScene({
  scene,
  light,
  condition,
  before = 0,
  after = 0,
  mirrored = false,
  fit = 1,
}: SceneRequest): Drawing {
  const k = colorsFor(light, condition);
  const x0 = -before;
  const x1 = BLOCK + after;
  const flip = (content: string, center: number) =>
    `<g transform="translate(${2 * center} 0) scale(-1 1)">${content}</g>`;
  const stage: Stage = {
    k,
    x0,
    x1,
    asBuilt: (center, content) => (mirrored ? flip(content, center) : content),
  };
  // Mirrored, the block's right edge becomes its left one, so the drawing runs the other way round.
  const width = x1 - x0;
  // clouds and rain, drawn with a margin, fill the sky at any size
  const frame = (content: string, margin = 0) =>
    svg(
      (mirrored ? BLOCK - x1 : x0) - margin,
      width + 2 * margin,
      CANVAS_HEIGHT,
      mirrored ? flip(content, BLOCK / 2) : content,
      margin ? 1 : fit,
    );
  // a sun or a starry night says the weather is fine, so it waits until that's known
  const clear = condition === 'CLEAR';
  const storm = condition === 'STORM';
  const { still, mover } = SCENES[scene](stage);
  return {
    stars: clear && k.night ? frame(stars(k, x0, x1)) : null,
    heavens: clear ? frame(heavens(k, light)) : storm ? frame(lightning(k)) : null,
    // fog has no edges in the sky: it lies in bands over the scene
    clouds:
      condition === null || (clear && k.night) || condition === 'FOG'
        ? null
        : frame(clouds(k, condition, x0 - MARGIN, x1 + MARGIN), MARGIN),
    scene: frame(still),
    mover: {
      svg: frame(mover.svg),
      from: [mirrored ? -mover.from[0] : mover.from[0], mover.from[1]],
    },
    mist: condition === 'FOG' ? frame(mist(k, x0, x1)) : null,
    falling: falling(condition, k.night, x0 - MARGIN, x1 + MARGIN),
    sky: k.sky,
  };
}
