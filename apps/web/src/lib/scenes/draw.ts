import { mix, type Colors } from './palette';

/**
 * Small helpers that write a scene as SVG text. The website puts the text in the page and the
 * phone app gives it to react-native-svg, so both show the same drawing. Shapes of one colour are
 * joined into one path: a phone draws a few dozen paths, not a thousand windows.
 */

/** What a scene is drawn with: its colours and how far it runs to each side of its 390px block. */
export interface Stage {
  k: Colors;
  /** The scene covers x0 to x1; its landmark stands inside 0 to 390, right of the text. */
  x0: number;
  x1: number;
  /** Hebrew flips the scene; a landmark goes through here to keep its true shape. */
  asBuilt: (centerX: number, svg: string) => string;
}
/** One thing that comes in when the scene opens, from `from` away to where it is drawn. */
export interface Mover {
  svg: string;
  from: readonly [dx: number, dy: number];
}
export type Scene = (s: Stage) => { still: string; mover: Mover };
type Point = readonly [number, number];
type Box = readonly [x: number, y: number, w: number, h: number];

/** Where the ground or the water begins. */
export const SHORE = 206;
export const SCENE_HEIGHT = 230;
/** The part every phone shows; the landmark stands in it. */
export const BLOCK = 390;
/** The text stands left of `right` and above `y`; nothing is drawn there but the sky (a test checks). */
export const TEXT = { right: 266, y: 112 } as const;

const n = (v: number) => String(Math.round(v * 10) / 10);
const alpha = (opacity: number) => (opacity < 1 ? ` opacity="${opacity}"` : '');

/** A computed path without its long decimals. */
export const tidy = (d: string) => d.replace(/\d+\.\d{2,}/g, (v) => Number(v).toFixed(1));

export const path = (d: string, fill: string, opacity = 1) =>
  d && `<path d="${d}" fill="${fill}"${alpha(opacity)}/>`;
export const line = (d: string, stroke: string, width: number) =>
  d &&
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const boxes = (list: readonly Box[], fill: string, opacity = 1) =>
  path(
    list.map(([x, y, w, h]) => `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`).join(''),
    fill,
    opacity,
  );
export const box = (x: number, y: number, w: number, h: number, fill: string, opacity = 1) =>
  boxes([[x, y, w, h]], fill, opacity);
export const poly = (points: readonly Point[], fill: string) =>
  path(`M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`, fill);
export const dot = (x: number, y: number, r: number) =>
  `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(r * 2)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-r * 2)} 0z`;
export const dots = (
  list: readonly (readonly [number, number, number])[],
  fill: string,
  opacity = 1,
) => path(list.map(([x, y, r]) => dot(x, y, r)).join(''), fill, opacity);
export const lines = (
  list: readonly (readonly [number, number, number, number])[],
  stroke: string,
  width: number,
) => line(list.map(([a, b, c, d]) => `M${n(a)} ${n(b)}L${n(c)} ${n(d)}`).join(''), stroke, width);
/** An arch-topped opening standing on `y`. */
export const arches = (list: readonly Box[], fill: string) =>
  path(
    list
      .map(
        ([x, y, w, h]) =>
          `M${n(x - w / 2)} ${n(y)}v${n(w / 2 - h)}a${n(w / 2)} ${n(w / 2)} 0 0 1 ${n(w)} 0v${n(h - w / 2)}z`,
      )
      .join(''),
    fill,
  );
/** A dome of the given half-width standing on `y`, a little pointed at the top. */
export const dome = (x: number, y: number, r: number, h: number, fill: string) =>
  path(
    `M${n(x - r)} ${n(y)}C${n(x - r)} ${n(y - h * 0.62)} ${n(x - r * 0.45)} ${n(y - h * 0.9)} ${n(x)} ${n(y - h)}C${n(x + r * 0.45)} ${n(y - h * 0.9)} ${n(x + r)} ${n(y - h * 0.62)} ${n(x + r)} ${n(y)}Z`,
    fill,
  );
/** A pointed roof or spire standing on `y`. */
export const spires = (
  list: readonly (readonly [x: number, y: number, halfWidth: number, h: number])[],
  fill: string,
) =>
  path(
    list
      .map(([x, y, w, h]) => `M${n(x - w)} ${n(y)}L${n(x)} ${n(y - h)}L${n(x + w)} ${n(y)}Z`)
      .join(''),
    fill,
  );

/** The same numbers every time for one seed, so a scene never changes between two draws. */
export function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const range = (count: number) => Array.from({ length: count }, (_, i) => i);
export const at = <T>(list: readonly T[], i: number) => list[Math.floor(i) % list.length]!;

/**
 * Fills a row from the block's left edge outwards, so what a phone shows stays the same however
 * wide the scene is. `place` draws one piece and answers how wide it was asked to be.
 */
function row(
  s: Stage,
  seed: number,
  width: (r: () => number) => number,
  place: (x: number, w: number, r: () => number) => void,
) {
  const right = random(seed);
  for (let x = 0; x < s.x1;) {
    const w = width(right);
    place(x, w, right);
    x += w;
  }
  const left = random(seed + 101);
  for (let x = 0; x > s.x0;) {
    const w = width(left);
    x -= w;
    place(x, w, left);
  }
}

type RoofShape = 'flat' | 'gable' | 'mansard' | 'hip';
/** Snow on the upper part of a roof standing on `y`; the eaves keep their colour. */
const snowOnRoof = (roof: RoofShape, x: number, y: number, w: number) => {
  if (roof === 'flat') return `M${n(x)} ${n(y)}h${n(w)}v2.500h${n(-w)}z`;
  if (roof === 'gable')
    return `M${n(x + w * 0.16)} ${n(y - w * 0.096)}L${n(x + w / 2)} ${n(y - w * 0.3)}L${n(x + w * 0.84)} ${n(y - w * 0.096)}Z`;
  const [low, high, slope] = roof === 'mansard' ? [3, 9, 2] : [2, 5.5, 2.5];
  return `M${n(x + 3 - slope)} ${n(y - low)}l${slope} ${n(low - high)}h${n(w - 6)}l${slope} ${n(high - low)}Z`;
};

interface RowOptions {
  seed: number;
  base?: number;
  w: readonly [number, number];
  h: readonly [number, number];
  roof: RoofShape;
  walls?: readonly string[];
  roofs?: readonly string[];
  windows?: boolean;
  /** Leaves gaps where something else stands. */
  gaps?: readonly (readonly [number, number])[];
}

/** A row of buildings with their roofs and windows. */
export function buildings(s: Stage, o: RowOptions): string {
  const { k } = s;
  const base = o.base ?? SHORE;
  const wallColors = o.walls ?? k.walls;
  const roofColors = o.roofs ?? k.roofs;
  const walls = wallColors.map((): Box[] => []);
  const roofs = roofColors.map(() => '');
  const windows: Box[] = [];
  let snow = '';
  row(
    s,
    o.seed,
    (r) => o.w[0] + r() * (o.w[1] - o.w[0]),
    (x, w, r) => {
      const h = o.h[0] + r() * (o.h[1] - o.h[0]);
      const wall = Math.floor(r() * wallColors.length);
      const roof = Math.floor(r() * roofColors.length);
      if (o.gaps?.some(([a, b]) => x + w > a && x < b)) return;
      const y = base - h;
      walls[wall]!.push([x, y, w + 0.4, h]);
      if (o.roof === 'gable')
        roofs[roof] +=
          `M${n(x - 0.5)} ${n(y)}L${n(x + w / 2)} ${n(y - w * 0.3)}L${n(x + w + 0.5)} ${n(y)}Z`;
      if (o.roof === 'mansard') roofs[roof] += `M${n(x)} ${n(y)}l3 -9h${n(w - 6)}l3 9Z`;
      if (o.roof === 'hip') roofs[roof] += `M${n(x - 1)} ${n(y)}l4 -5.5h${n(w - 6)}l4 5.500Z`;
      // a far row melts into the night sky, so its snow would float
      if (k.snow && !(k.night && o.windows === false)) snow += snowOnRoof(o.roof, x, y, w);
      if (o.windows === false) return;
      const columns = Math.max(1, Math.floor((w - 3) / 6));
      for (let line = y + 4; line < base - 5; line += 7.5)
        for (let c = 0; c < columns; c++)
          if (!k.night || r() < 0.6)
            windows.push([x + ((c + 0.5) * w) / columns - 1.3, line, 2.6, 3.8]);
    },
  );
  return (
    walls.map((list, i) => boxes(list, wallColors[i]!)).join('') +
    roofs.map((d, i) => path(d, roofColors[i]!)).join('') +
    path(snow, k.snow ?? '') +
    boxes(windows, k.window, k.night ? 0.9 : 0.8)
  );
}

/** The colour of ground that snow lies on. */
const snowed = (s: Stage, fill: string) => (s.k.snow ? mix(fill, s.k.snow, 0.7) : fill);

function slope(s: Stage, fill: string, height: (x: number) => number, base: number): string {
  let d = `M${s.x0} ${SCENE_HEIGHT}`;
  for (let x = s.x0; x <= s.x1 + 12; x += 12) d += `L${n(x)} ${n(base - height(x))}`;
  return path(`${d}L${s.x1 + 12} ${SCENE_HEIGHT}Z`, fill);
}
/** Rolling ground from side to side: `height(x)` above the shore. */
export const land = (s: Stage, fill: string, height: (x: number) => number, base = SHORE) =>
  slope(s, snowed(s, fill), height, base);
/** Shallow water along a beach, which no snow lies on. */
export const shallows = (s: Stage, fill: string, height: (x: number) => number) =>
  slope(s, fill, height, SHORE);
export const hills = (s: Stage, fill = s.k.far, size = 26, phase = 0) =>
  land(
    s,
    fill,
    (x) => size * (0.75 + 0.45 * Math.sin(x / 74 + phase) + 0.25 * Math.sin(x / 31 + phase * 2)),
  );

export const ground = (s: Stage, fill: string, y = SHORE) =>
  box(s.x0, y, s.x1 - s.x0, SCENE_HEIGHT - y, snowed(s, fill));
/** Open water from `y` down, which no snow lies on. */
export const sea = (s: Stage, fill: string, y: number) =>
  box(s.x0, y, s.x1 - s.x0, SCENE_HEIGHT - y, fill);
export function water(s: Stage, y = SHORE): string {
  const glints: Box[] = [];
  row(
    s,
    4,
    (r) => 22 + r() * 34,
    (x, _w, r) => glints.push([x, y + 4 + r() * (SCENE_HEIGHT - y - 6), 8 + r() * 18, 1.3]),
  );
  return sea(s, s.k.water, y) + boxes(glints, s.k.glint, 0.5);
}
/** A row of trees from `from` to `to`. */
export const grove = (s: Stage, from: number, to: number, y: number, r: number, fill: string) => {
  const crowns = range(Math.ceil((to - from) / (r * 1.3))).map(
    (i) => [from + i * r * 1.3, y - (i % 2) * 2, r + (i % 3)] as const,
  );
  const snow = s.k.snow;
  return (
    dots(crowns, fill) +
    (snow
      ? dots(
          crowns.map(([x, top, size]) => [x, top - size * 0.42, size * 0.5]),
          snow,
        )
      : '')
  );
};
export const sailboat = (s: Stage, x: number, y = SHORE - 1, size = 1) =>
  path(
    `M${n(x - 11 * size)} ${n(y)}h${n(22 * size)}l${n(-4 * size)} ${n(5 * size)}h${n(-14 * size)}z`,
    s.k.tone('#7a4b2a'),
  ) +
  spires([[x - 4 * size, y - 2, 5.5 * size, 22 * size]], s.k.walls[0]) +
  spires([[x + 5 * size, y - 2, 4.5 * size, 17 * size]], s.k.roofs[0]);

/** A tram standing on `y`, from `x`. */
export const tram = (s: Stage, x: number, y: number, color: string) =>
  box(x + 2, y - 15, 27, 12, s.k.lit(color)) +
  boxes(
    [[x, y - 17, 31, 3], ...[5, 12, 19].map((d) => [x + d, y - 13, 5, 5] as const)],
    s.k.night ? '#fff1c2' : s.k.tone('#37626b'),
  ) +
  dots(
    [
      [x + 8, y - 2.5, 2],
      [x + 23, y - 2.5, 2],
    ],
    '#10191b',
  );

/** A low passenger boat, `x` to `x + 84`, close to the shore: the buttons cover the water. */
export const ferry = (s: Stage, x: number, hull: string, funnel: string) =>
  path(`M${x} 200h84l-7 10h-70z`, s.k.tone(hull)) +
  boxes(
    [
      [x + 12, 192, 58, 8],
      [x + 24, 186, 32, 7],
    ],
    s.k.walls[0],
  ) +
  box(x + 38, 176, 7, 11, s.k.tone(funnel)) +
  boxes(
    range(8).map((i) => [x + 15 + i * 7, 194, 4, 4]),
    s.k.window,
  );

/** A few birds around (x, y). */
export const birds = (s: Stage, x: number, y: number) =>
  line(
    [
      [0, 0, 1],
      [-17, 6, 0.8],
      [-15, -8, 0.8],
      [-33, 11, 0.65],
      [-31, -11, 0.65],
    ]
      .map(([dx, dy, z]) => {
        const wing = `q${n(4 * z!)} ${n(-5 * z!)} ${n(8 * z!)} 0`;
        return `M${n(x + dx!)} ${n(y + dy!)}${wing}${wing}`;
      })
      .join(''),
    s.k.night ? s.k.walls[2] : s.k.tone('#37626b'),
    1.7,
  );

/** A hot-air balloon whose middle is at (x, y). */
export const balloon = (s: Stage, x: number, y: number, size = 1) => {
  const r = 17 * size;
  const bottom = y + r * 1.5;
  const drop = (w: number) =>
    `M${n(x)} ${n(y - r)}C${n(x + w)} ${n(y - r)} ${n(x + w * 1.15)} ${n(y + r * 0.5)} ${n(x + w * 0.22)} ${n(bottom)}H${n(x - w * 0.22)}C${n(x - w * 1.15)} ${n(y + r * 0.5)} ${n(x - w)} ${n(y - r)} ${n(x)} ${n(y - r)}Z`;
  return (
    path(drop(r * 1.3), s.k.lit('#d9573c')) +
    path(drop(r * 0.85), s.k.lit('#f7c583')) +
    path(drop(r * 0.4), s.k.lit('#d9573c')) +
    lines(
      [
        [x - r * 0.25, bottom, x - r * 0.2, bottom + r * 0.4],
        [x + r * 0.25, bottom, x + r * 0.2, bottom + r * 0.4],
      ],
      s.k.tone('#7a4b2a'),
      0.8,
    ) +
    box(x - r * 0.25, bottom + r * 0.4, r * 0.5, r * 0.4, s.k.tone('#7a4b2a'))
  );
};

/** A balloon that comes in from `from`; in rain it stays down and birds come instead. */
export const balloonFlight = (
  s: Stage,
  x: number,
  y: number,
  size: number,
  from: Mover['from'],
): Mover =>
  s.k.wet ? { svg: birds(s, x, y + 6), from: [-70, 10] } : { svg: balloon(s, x, y, size), from };

/** A pagoda standing on `base`, a little smaller with every floor. */
export const pagoda = (s: Stage, x: number, base = 209) => {
  const { k } = s;
  const slate = k.tone('#5f7f8a');
  const floors = range(5).map((i) => ({ y: base - 75 + i * 14.3, w: 17 + i * 2.5 }));
  return (
    box(x - 1, base - 97, 2, 20, slate) +
    boxes(
      floors.map(({ y, w }) => [x - w * 0.52, y + 4, w * 1.04, 11.5]),
      k.lit('#b23a2a'),
    ) +
    boxes(
      floors.map(({ y, w }) => [x - w * 0.52 + 3, y + 7, w * 1.04 - 6, 5]),
      k.night ? k.window : k.walls[1],
    ) +
    path(
      floors
        .map(
          ({ y, w }) =>
            `M${n(x - w)} ${n(y + 5)}Q${n(x - w * 0.6)} ${n(y + 2)} ${n(x - w * 0.4)} ${n(y - 3)}H${n(x + w * 0.4)}Q${n(x + w * 0.6)} ${n(y + 2)} ${n(x + w)} ${n(y + 5)}Z`,
        )
        .join(''),
      slate,
    )
  );
};

/** A slender palm standing on `y`. */
export const palm = (s: Stage, x: number, h: number, y = 210) =>
  line(`M${x} ${y}q3 ${-h / 2} 1 ${-h}`, s.k.tone('#7a4b2a'), 3) +
  line(
    (
      [
        [-15, 6],
        [-13, -5],
        [-5, -11],
        [6, -11],
        [14, -4],
        [15, 7],
      ] as const
    )
      .map(([a, b]) => `M${x + 1} ${y - h}q${n(a * 0.5)} ${n((b - 6) * 0.7)} ${a} ${b + 3}`)
      .join(''),
    s.k.tone('#3f8a6a'),
    2.6,
  );

/** The path of a camel walking to the end of the scene. */
export const camel = (x: number, y: number) =>
  `M${n(x)} ${n(y)}v-12q2 -6 6 -5q3 -8 7 0q3 -7 7 0q4 2 5 4l4 -1l2 -9l6 0v3l-4 1l-2 9l-6 3l-1 7h-2l-1 -8h-16l-2 8z`;

/** A cable car's cabin, hanging from (x, y). */
export const cabin = (s: Stage, x: number, y: number) =>
  lines([[x, y, x, y + 7]], s.k.tone('#37626b'), 1.4) +
  box(x - 8, y + 7, 16, 11, s.k.lit('#d9482b')) +
  boxes(
    [
      [x - 6, y + 9, 5, 4.5],
      [x + 1, y + 9, 5, 4.5],
    ],
    s.k.night ? s.k.window : s.k.tone('#e6f1ee'),
  );

/** A long wooden boat with a sunshade, `x` to `x + 82`. */
export const longtail = (s: Stage, x: number) =>
  path(`M${x} 201q26 6 62 2q14 -2 20 -11q0 15 -16 17h-50q-12 0 -16 -8z`, s.k.tone('#7a4b2a')) +
  path(`M${x + 16} 194q16 -8 34 0v2h-34z`, s.k.tone('#e2574c')) +
  lines(
    [
      [x + 19, 195, x + 19, 203],
      [x + 47, 195, x + 47, 203],
    ],
    s.k.tone('#7a4b2a'),
    1.2,
  );

/** A car standing on `y`, from `x` to `x + 34`. */
export const car = (s: Stage, x: number, y: number, color: string) =>
  path(`M${x} ${y - 3}v-5q1 -3 6 -3l5 -6h12l6 6q5 1 5 4v4z`, s.k.lit(color)) +
  path(`M${x + 8} ${y - 11}l4 -4.500h4v4.500zM${x + 18} ${y - 11}v-4.500h5l4 4.500z`, s.k.window) +
  dots(
    [
      [x + 8, y - 3, 3.2],
      [x + 26, y - 3, 3.2],
    ],
    '#10191b',
  );

/** A three-wheeled taxi standing on `y`, from `x` to `x + 28`. */
export const rickshaw = (s: Stage, x: number, y: number) =>
  path(`M${x} ${y - 4}v-14q0 -4 5 -4h12q4 0 6 5l3 7q2 1 2 6z`, s.k.lit('#f2b632')) +
  box(x, y - 9, 26, 4, s.k.lit('#2f8a5c')) +
  path(`M${x + 4} ${y - 10}v-8h7v8zM${x + 13} ${y - 10}v-8h4l4 8z`, s.k.window) +
  dots(
    [
      [x + 6, y - 3, 3],
      [x + 22, y - 3, 3],
    ],
    '#10191b',
  );

/** Rows of equal boxes, for windows: `columns` by `rows`, `dx` and `dy` apart. */
export const grid = (
  x: number,
  y: number,
  columns: number,
  rows: number,
  dx: number,
  dy: number,
  w: number,
  h: number,
): Box[] => range(columns).flatMap((c) => range(rows).map((r) => [x + c * dx, y + r * dy, w, h]));

/** Battlements on top of a wall at `y`. */
export const merlons = (from: number, to: number, y: number): Box[] =>
  range(Math.floor((to - from) / 8)).map((i) => [from + 1 + i * 8, y - 5, 5, 6]);

/** A big wheel around (x, y). */
export const bigWheel = (x: number, y: number, r: number, color: string) => {
  const rim = range(12).map((i) => {
    const angle = (i * Math.PI) / 6;
    return [x + r * Math.cos(angle), y + r * Math.sin(angle)] as const;
  });
  return (
    line(`${dot(x, y, r)}${dot(x, y, r - 4)}`, color, 1.6) +
    lines(
      rim.map(([a, b]) => [x, y, a, b]),
      color,
      0.8,
    ) +
    lines(
      [
        [x, y, x - r * 0.45, SHORE],
        [x, y, x + r * 0.45, SHORE],
      ],
      color,
      2.6,
    ) +
    dots(
      rim.map(([a, b]) => [a, b, 2.4]),
      color,
    )
  );
};

/** The hands of a clock at x, y, which reads the same time in a turned scene. */
export const clockHands = (s: Stage, x: number, y: number) =>
  s.asBuilt(
    x,
    lines(
      [
        [x, y, x, y - 4],
        [x, y, x + 2.8, y + 1],
      ],
      '#10191b',
      1,
    ),
  );
