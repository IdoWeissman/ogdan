import {
  tidy,
  clockHands,
  arches,
  birds,
  box,
  boxes,
  buildings,
  cabin,
  dome,
  dots,
  ferry,
  grid,
  grove,
  ground,
  hills,
  land,
  line,
  lines,
  longtail,
  pagoda,
  palm,
  path,
  poly,
  range,
  rickshaw,
  SHORE,
  spires,
  water,
  type Scene,
  type Stage,
} from './draw';

const PINE = '#2f7a66';

export const hongKong: Scene = (s) => {
  const { k } = s;
  const glass = k.lit('#8fb8c6');
  const dark = k.lit('#4f7f92');
  const white = k.lit('#eef5f5');
  const red = k.tone('#c8402f');
  const X = 314;
  // a junk under red sails
  const junk =
    path('M150 200h62q-3 9 -10 10h-42q-7 -2 -10 -10z', k.tone('#6d4128')) +
    path('M158 197Q154 178 170 164Q178 182 174 197Z', red) +
    path('M178 197Q176 172 192 154Q206 178 200 197Z', red) +
    lines(
      [
        [160, 187, 174, 185],
        [159, 178, 173, 176],
        [179, 186, 202, 184],
        [180, 174, 200, 172],
        [184, 164, 196, 163],
      ],
      k.tone('#8f2a20'),
      1,
    );
  const still =
    land(s, k.far, (x) => 58 + 22 * Math.sin(x / 80 + 4.2) + 8 * Math.sin(x / 27)) +
    buildings(s, {
      seed: 201,
      w: [12, 20],
      h: [30, 74],
      roof: 'flat',
      walls: [glass, k.walls[3], k.walls[1], k.walls[2]],
      gaps: [[292, 384]],
    }) +
    buildings(s, { seed: 202, w: [14, 22], h: [16, 40], roof: 'flat', gaps: [[286, 386]] }) +
    // the Bank of China Tower: a quarter falls away at every step
    poly(
      [
        [X - 17, SHORE],
        [X - 17, 122],
        [X, 104],
        [X, SHORE],
      ],
      dark,
    ) +
    poly(
      [
        [X, SHORE],
        [X, 66],
        [X + 17, 84],
        [X + 17, SHORE],
      ],
      glass,
    ) +
    poly(
      [
        [X - 17, 152],
        [X, 134],
        [X, SHORE],
        [X - 17, SHORE],
      ],
      glass,
    ) +
    lines(
      [
        [X - 17, 152, X, 134],
        [X - 17, 152, X + 17, 188],
        [X + 17, 152, X - 17, 188],
        [X, 134, X + 17, 152],
        [X, 104, X + 17, 118],
        [X + 17, 118, X, 134],
        [X, 104, X - 17, 122],
        [X - 17, 122, X, 134],
        [X, 66, X + 17, 84],
        [X + 17, 84, X, 104],
        [X - 17, 122, X - 17, SHORE],
        [X, 66, X, SHORE],
        [X + 17, 84, X + 17, SHORE],
        [X - 17, 188, X + 17, 188],
      ],
      white,
      1.3,
    ) +
    boxes(
      [
        [X + 2, 46, 1.2, 24],
        [X + 6, 50, 1.2, 24],
      ],
      white,
    ) +
    // the International Finance Centre
    path('M346 206V80Q347 66 353 62H367Q373 66 374 80V206Z', k.lit('#a9c6cf')) +
    boxes(
      range(6).map((i) => [350 + i * 4, 59 + Math.abs(i - 2.5), 1.8, 12]),
      k.lit('#d7e8ec'),
    ) +
    boxes(grid(349, 78, 1, 15, 0, 8.4, 22, 2), k.window, 0.75) +
    box(s.x0, SHORE - 2, s.x1 - s.x0, 3, k.walls[0]) +
    water(s);
  return { still, mover: { svg: junk, from: [-90, 0] } };
};

export const macau: Scene = (s) => {
  const { k } = s;
  const stone = k.lit('#ecd5a8');
  const pale = k.lit('#f8eccf');
  const gold = k.lit('#e2ab3c');
  const X = 324;
  const tiers = [
    [50, 166, 30],
    [47, 136, 28],
    [31, 110, 24],
  ] as const;
  const still =
    hills(s, k.far, 30, 1.8) +
    buildings(s, {
      seed: 204,
      w: [14, 24],
      h: [22, 60],
      roof: 'flat',
      walls: [k.far, k.far],
      windows: false,
    }) +
    // the Grand Lisboa opens like a lotus
    path(
      'M100 206Q108 178 104 158Q92 140 90 118Q104 128 112 116Q118 128 124 116Q132 128 146 118Q144 140 132 158Q128 178 136 206Z',
      gold,
    ) +
    line('M108 200Q114 176 110 154M128 200Q122 176 126 154M118 200V126', k.tone('#a9743a'), 1.2) +
    buildings(s, {
      seed: 205,
      w: [18, 28],
      h: [12, 26],
      roof: 'hip',
      walls: ['#f6d98f', '#f3c9b0', '#bfe0cf', '#fdf3dc'].map(k.tone),
      gaps: [
        [88, 148],
        [264, 386],
      ],
    }) +
    // the front of St Paul's, all that the fire left
    boxes(
      tiers.map(([w, y, h]) => [X - w, y, w * 2, h]),
      stone,
    ) +
    path(
      `M${X - 47} 136Q${X - 36} 132 ${X - 31} 114V136ZM${X + 47} 136Q${X + 36} 132 ${X + 31} 114V136Z`,
      stone,
    ) +
    poly(
      [
        [X - 33, 110],
        [X, 84],
        [X + 33, 110],
      ],
      stone,
    ) +
    boxes(
      [
        ...tiers.map(([w, y]) => [X - w - 2, y - 2, w * 2 + 4, 3.5] as const),
        [X - 1, 70, 2, 15],
        [X - 4, 74, 8, 2],
      ],
      pale,
    ) +
    boxes(
      [
        ...[-46, -33, -20, -10, 7, 17, 30, 43].map((d) => [X + d, 168, 3, 28] as const),
        ...[-43, -31, -19, 16, 28, 40].map((d) => [X + d, 138, 3, 26] as const),
        ...[-27, -14, 11, 24].map((d) => [X + d, 112, 3, 22] as const),
      ],
      pale,
    ) +
    // the sky shows through its openings
    boxes(
      [
        [X - 6, 172, 13, 24],
        [X - 30, 176, 9, 20],
        [X + 21, 176, 9, 20],
      ],
      k.sky[1],
    ) +
    arches(
      [
        [X, 162, 9, 20],
        [X - 23, 162, 8, 18],
        [X + 23, 162, 8, 18],
      ],
      k.sky[1],
    ) +
    arches([[X, 132, 9, 16]], k.tone('#a97c4f')) +
    dots([[X, 99, 4]], k.tone('#a97c4f')) +
    boxes(
      range(4).map((i) => [X - 52 - i * 5, 196 + i * 3.4, 104 + i * 10, 3.6]),
      pale,
    ) +
    boxes(
      range(3).map((i) => [X - 54 - i * 5, 199 + i * 3.4, 108 + i * 10, 0.8]),
      k.tone('#c9a878'),
    ) +
    ground(s, k.tone('#e3cba0'), 208);
  return { still, mover: { svg: birds(s, 196, 134), from: [-90, 10] } };
};

export const kualaLumpur: Scene = (s) => {
  const { k } = s;
  const steel = k.lit('#b9d0d6');
  const pale = k.lit('#e3eef0');
  const steps = [
    [14, 206, 122],
    [12, 122, 100],
    [9.5, 100, 86],
    [6.5, 86, 76],
    [3.5, 76, 68],
  ] as const;
  const tower = (x: number) =>
    boxes(
      steps.map(([w, y, top]) => [x - w, top, w * 2, y - top]),
      steel,
    ) +
    boxes(
      steps.map(([w, y, top]) => [x - w * 0.35, top, w * 0.7, y - top]),
      pale,
    ) +
    spires([[x, 68, 2.6, 24]], pale) +
    dots([[x, 60, 2]], pale) +
    boxes(
      steps.flatMap(([w, y, top]) =>
        range(Math.floor((y - top) / 5)).map((i) => [x - w, top + 2 + i * 5, w * 2, 1.3] as const),
      ),
      k.night ? k.window : k.tone('#6f97a3'),
      0.75,
    );
  const still =
    hills(s, k.far, 34, 2.8) +
    buildings(s, {
      seed: 207,
      w: [16, 28],
      h: [22, 58],
      roof: 'flat',
      walls: [k.far, k.far],
      windows: false,
    }) +
    // the KL Tower
    boxes([[117, 138, 6, 68]], k.walls[0]) +
    path('M106 136h28l-5 8h-18zM109 128h22l3 8h-28z', k.lit('#d9b98a')) +
    spires([[120, 128, 3, 14]], k.walls[0]) +
    buildings(s, {
      seed: 208,
      w: [16, 26],
      h: [18, 48],
      roof: 'flat',
      gaps: [
        [100, 140],
        [276, 384],
      ],
    }) +
    tower(304) +
    tower(352) +
    // the bridge between the Petronas Towers
    box(316, 140, 24, 5, pale) +
    lines(
      [
        [328, 145, 317, 164],
        [328, 145, 339, 164],
      ],
      pale,
      1.4,
    ) +
    boxes([[284, 192, 88, 14]], k.walls[1]) +
    grove(s, s.x0, s.x1, 207, 7, k.tone(PINE)) +
    ground(s, k.hill, 207);
  return { still, mover: { svg: birds(s, 196, 130), from: [-90, 10] } };
};

/** A curved East Asian roof from `x - w` to `x + w` on `y`, its corners turned up. */
const eaves = (x: number, y: number, w: number, h: number) =>
  tidy(
    `M${x - w} ${y - 3}Q${x - w * 0.75} ${y - 2} ${x - w * 0.6} ${y - h}H${x + w * 0.6}Q${x + w * 0.75} ${y - 2} ${x + w} ${y - 3}L${x + w - 4} ${y + 2}H${x - w + 4}Z`,
  );

export const seoul: Scene = (s) => {
  const { k } = s;
  const white = k.lit('#f4f6f3');
  const slate = k.tone('#4f6a73');
  const G = 176;
  const X = 336;
  const still =
    hills(s, k.far, 46, 5) +
    buildings(s, {
      seed: 210,
      w: [14, 24],
      h: [24, 56],
      roof: 'flat',
      walls: [k.far, k.far],
      windows: false,
    }) +
    // Namsan and its tower
    land(s, k.hill, (x) => 62 * Math.exp(-(((x - X) / 62) ** 2))) +
    grove(s, 286, 386, 176, 6, k.tone(PINE)) +
    box(X - 4, 92, 8, 62, white) +
    path(`M${X - 13} 98h26l-3 10h-20zM${X - 10} 86h20l3 12h-26z`, white) +
    boxes(
      [
        [X - 11.5, 92, 23, 3.4],
        [X - 11, 100, 22, 3],
      ],
      k.window,
    ) +
    boxes(
      [
        [X - 3, 74, 6, 12],
        [X - 1.4, 60, 2.8, 14],
        [X - 0.6, 44, 1.2, 16],
      ],
      white,
    ) +
    boxes(
      [
        [X - 1.4, 64, 2.8, 4],
        [X - 0.6, 50, 1.2, 5],
      ],
      k.lit('#d2483a'),
    ) +
    buildings(s, { seed: 211, w: [16, 26], h: [12, 34], roof: 'flat', gaps: [[104, 250]] }) +
    // the cable car up the hill leaves from behind the palace gate
    lines([[214, 190, 324, 124]], k.tone('#37626b'), 1) +
    boxes([[G - 58, 176, 116, 31]], k.lit('#d9cdb8')) +
    arches(
      [
        [G, 207, 15, 22],
        [G - 32, 207, 12, 18],
        [G + 32, 207, 12, 18],
      ],
      k.tone('#6d5a44'),
    ) +
    boxes(
      [
        [G - 38, 158, 76, 18],
        [G - 28, 138, 56, 12],
      ],
      k.lit('#b5432f'),
    ) +
    boxes(
      [...grid(G - 35, 160, 7, 1, 11, 0, 5, 10), ...grid(G - 25, 140, 5, 1, 11, 0, 5, 7)],
      k.lit('#3f8a7a'),
    ) +
    path(eaves(G, 159, 54, 12) + eaves(G, 140, 42, 13), slate) +
    boxes(
      [
        [G - 45, 159, 90, 2],
        [G - 34, 140, 68, 2],
      ],
      k.lit('#3f8a7a'),
    ) +
    ground(s, k.tone('#cdbf9f'), 207);
  return { still, mover: { svg: cabin(s, 288, 146), from: [-40, 24] } };
};

const blossom = (
  s: Stage,
  y: number,
  color: string,
  gaps: readonly (readonly [number, number])[] = [],
) =>
  dots(
    range(Math.ceil((s.x1 - s.x0) / 13))
      .map((i) => [s.x0 + i * 13, y + ((i * 7) % 5), 6 + ((i * 5) % 4)] as const)
      .filter(([x]) => !gaps.some(([a, b]) => x > a && x < b)),
    s.k.tone(color),
  );

export const osaka: Scene = (s) => {
  const { k } = s;
  const wall = k.lit('#fbf6ea');
  const roof = k.lit('#5f9c8c');
  const gold = k.lit('#e2b64a');
  const X = 326;
  const floors = [
    [40, 160, 20],
    [33, 138, 22],
    [26, 117, 21],
    [18, 97, 20],
  ] as const;
  const still =
    hills(s, k.far, 36, 3.4) +
    buildings(s, {
      seed: 214,
      w: [14, 24],
      h: [22, 54],
      roof: 'flat',
      walls: [k.far, k.far],
      windows: false,
    }) +
    buildings(s, {
      seed: 215,
      w: [16, 26],
      h: [16, 44],
      roof: 'flat',
      gaps: [
        [88, 142],
        [258, 392],
      ],
    }) +
    // the Tsutenkaku tower
    path('M100 206L111 150H119L130 206H123L115 172L107 206Z', k.lit('#a9bcc0')) +
    boxes(
      [
        [106, 144, 18, 8],
        [109, 130, 12, 14],
        [112, 120, 6, 10],
        [114.4, 113, 1.2, 8],
      ],
      k.lit('#a9bcc0'),
    ) +
    boxes(
      [
        [108, 146, 14, 3],
        [111, 133, 8, 2.5],
      ],
      k.window,
    ) +
    // the castle on its stone base
    poly(
      [
        [X - 60, 208],
        [X - 47, 180],
        [X + 47, 180],
        [X + 60, 208],
      ],
      k.lit('#b9ab93'),
    ) +
    lines(
      [
        [X - 52, 190, X + 52, 190],
        [X - 56, 199, X + 56, 199],
      ],
      k.tone('#8f8069'),
      0.9,
    ) +
    boxes(
      floors.map(([w, y, h]) => [X - w, y, w * 2, h]),
      wall,
    ) +
    boxes(
      floors.flatMap(([w, y]) =>
        grid(X - w + 5, y + 8, Math.floor((w * 2 - 6) / 9), 1, 9, 0, 3.4, 7),
      ),
      k.night ? k.window : k.tone('#4f5f62'),
    ) +
    path(floors.map(([w, y]) => eaves(X, y + 2, w + 9, 10)).join(''), roof) +
    spires(
      [
        [X, 160, 14, 14],
        [X - 16, 139, 9, 10],
        [X + 16, 139, 9, 10],
        [X, 98, 10, 16],
      ],
      roof,
    ) +
    spires(
      [
        [X, 160, 7, 7],
        [X, 97, 5, 8],
      ],
      gold,
    ) +
    dots(
      [
        [X - 14, 88, 1.8],
        [X + 14, 88, 1.8],
      ],
      gold,
    ) +
    blossom(s, 206, '#f6bccb') +
    ground(s, k.hill, 211);
  return { still, mover: { svg: birds(s, 190, 132), from: [-90, 10] } };
};

export const kyoto: Scene = (s) => {
  const { k } = s;
  const red = k.lit('#d9492c');
  const black = k.tone('#2c3a3e');
  const torii = (x: number, y: number, z: number) =>
    boxes(
      [
        [x - 34 * z, y - 82 * z, 8 * z, 82 * z],
        [x + 26 * z, y - 82 * z, 8 * z, 82 * z],
        [x - 42 * z, y - 70 * z, 84 * z, 6 * z],
        [x - 4 * z, y - 84 * z, 8 * z, 16 * z],
      ],
      red,
    ) +
    path(
      `M${x - 54 * z} ${y - 99 * z}Q${x} ${y - 88 * z} ${x + 54 * z} ${y - 99 * z}L${x + 48 * z} ${y - 84 * z}Q${x} ${y - 78 * z} ${x - 48 * z} ${y - 84 * z}Z`,
      red,
    ) +
    path(
      `M${x - 56 * z} ${y - 103 * z}Q${x} ${y - 92 * z} ${x + 56 * z} ${y - 103 * z}L${x + 54 * z} ${y - 98 * z}Q${x} ${y - 87 * z} ${x - 54 * z} ${y - 98 * z}Z`,
      black,
    ) +
    boxes(
      [
        [x - 35 * z, y - 7 * z, 10 * z, 7 * z],
        [x + 25 * z, y - 7 * z, 10 * z, 7 * z],
      ],
      black,
    );
  const still =
    hills(s, k.far, 52, 0.4) +
    hills(s, k.hill, 28, 2.1) +
    buildings(s, {
      seed: 218,
      base: 200,
      w: [24, 36],
      h: [10, 18],
      roof: 'hip',
      roofs: [k.tone('#56707a'), k.tone('#475e68')],
      walls: [k.walls[1], k.tone('#c99a6b'), k.walls[0]],
      gaps: [[276, 372]],
    }) +
    pagoda(s, 104, 210) +
    grove(s, s.x0, 80, 204, 8, k.tone('#d2683f')) +
    grove(s, 132, 262, 206, 8, k.tone('#c8502f')) +
    grove(s, 384, s.x1, 204, 9, k.tone('#d2683f')) +
    // gate after gate up the hill
    torii(330, 190, 0.5) +
    torii(330, 197, 0.72) +
    torii(330, 209, 1.04) +
    ground(s, k.tone('#cdb894'), 208);
  return { still, mover: { svg: birds(s, 200, 130), from: [-90, 10] } };
};

export const taipei: Scene = (s) => {
  const { k } = s;
  const glass = k.lit('#7fb3ac');
  const pale = k.lit('#a9d0c8');
  const X = 326;
  const still =
    hills(s, k.far, 54, 1.2) +
    hills(s, k.hill, 26, 3.6) +
    buildings(s, { seed: 221, w: [16, 26], h: [16, 44], roof: 'flat', gaps: [[284, 368]] }) +
    // Taipei 101: eight flared parts on a tapering base
    poly(
      [
        [X - 24, SHORE],
        [X - 15, 166],
        [X + 15, 166],
        [X + 24, SHORE],
      ],
      glass,
    ) +
    path(
      range(8)
        .map(
          (i) =>
            `M${X - 12} ${166 - i * 11}L${X - 17} ${155.5 - i * 11}H${X + 17}L${X + 12} ${166 - i * 11}Z`,
        )
        .join(''),
      glass,
    ) +
    boxes(
      range(8).map((i) => [X - 17, 154.5 - i * 11, 34, 2]),
      pale,
    ) +
    boxes(
      [
        [X - 10, 70, 20, 8],
        [X - 6, 62, 12, 8],
        [X - 3, 54, 6, 8],
      ],
      glass,
    ) +
    spires([[X, 54, 1.8, 14]], pale) +
    boxes(
      [
        ...range(8).map((i) => [X - 12, 159.5 - i * 11, 24, 1.8] as const),
        ...range(4).map((i) => [X - 15 - i * 1.6, 173 + i * 8, 30 + i * 3.2, 1.8] as const),
      ],
      k.window,
      0.85,
    ) +
    dots([[X, 166, 4]], k.lit('#e2b64a')) +
    boxes([[X - 44, 188, 88, 18]], k.walls[3]) +
    boxes(grid(X - 40, 193, 9, 1, 9.5, 0, 5, 7), k.window, 0.8) +
    grove(s, s.x0, s.x1, 208, 6, k.tone(PINE)) +
    ground(s, k.hill, 208) +
    lines([[60, 176, 292, 132]], k.tone('#37626b'), 1);
  return { still, mover: { svg: cabin(s, 206, 148.5), from: [-90, 17] } };
};

export const shanghai: Scene = (s) => {
  const { k } = s;
  const pink = k.lit('#c4577a');
  const grey = k.lit('#c3ced2');
  const glass = k.lit('#8fb8c6');
  const X = 304;
  const still =
    buildings(s, {
      seed: 224,
      w: [14, 24],
      h: [28, 70],
      roof: 'flat',
      walls: [k.far, k.far],
      windows: false,
    }) +
    buildings(s, {
      seed: 225,
      w: [16, 26],
      h: [20, 52],
      roof: 'flat',
      walls: [glass, k.walls[1], k.walls[3]],
      gaps: [[274, 384]],
    }) +
    // the Shanghai Tower, twisting as it climbs
    path('M340 206Q338 120 346 58L364 50Q376 120 374 206Z', glass) +
    line('M362 52Q350 110 356 206M352 56Q344 120 344 200', k.lit('#d7e8ec'), 1.6) +
    boxes(
      range(9).map((i) => [343, 78 + i * 14, 29, 1.6]),
      k.window,
      0.75,
    ) +
    // the Oriental Pearl
    lines(
      [
        [X, 160, X - 20, 206],
        [X, 160, X + 20, 206],
      ],
      grey,
      4,
    ) +
    boxes(
      [
        [X - 7, 100, 3.5, 106],
        [X - 1.8, 100, 3.6, 106],
        [X + 3.5, 100, 3.5, 106],
        [X - 1.5, 66, 3, 30],
        [X - 0.7, 44, 1.4, 24],
      ],
      grey,
    ) +
    dots(
      [
        [X, 164, 16],
        [X, 100, 11],
        [X, 72, 4.5],
      ],
      pink,
    ) +
    dots(
      [
        [X, 118, 3.4],
        [X, 130, 3.4],
        [X, 142, 3.4],
      ],
      pink,
    ) +
    boxes(
      [
        [X - 15.5, 162, 31, 3],
        [X - 10.5, 99, 21, 2.4],
      ],
      k.window,
    ) +
    box(X - 26, 198, 52, 8, k.walls[1]) +
    box(s.x0, SHORE - 2, s.x1 - s.x0, 3, k.walls[0]) +
    water(s);
  return { still, mover: { svg: ferry(s, 150, '#8f2a20', '#e2b64a'), from: [-100, 0] } };
};

export const beijing: Scene = (s) => {
  const { k } = s;
  const blue = k.lit('#2f6f9c');
  const red = k.lit('#b5382a');
  const gold = k.lit('#e2b64a');
  const marble = k.lit('#f8f3e6');
  const X = 326;
  const ridge = (x: number) => 48 + 16 * Math.sin(x / 40 + 1) + 8 * Math.sin(x / 19);
  const wall = range(Math.ceil((262 - s.x0) / 8)).map((i) => 262 - i * 8);
  const roofs = [
    [104, 26, 24],
    [128, 36, 14],
    [150, 46, 14],
  ] as const;
  const still =
    hills(s, k.far, 58, 2) +
    land(s, k.hill, ridge) +
    // the Great Wall along the ridge
    line(
      `M${wall.map((x) => `${x} ${(SHORE - 3 - ridge(x)).toFixed(1)}`).join('L')}`,
      k.tone('#d9c39a'),
      6,
    ) +
    boxes(
      wall.map((x) => [x - 2, SHORE - 9 - ridge(x), 3.4, 4]),
      k.tone('#d9c39a'),
    ) +
    boxes(
      [200, 104, 8, -120, -300].flatMap((x) => [
        [x - 8, 190 - ridge(x), 16, 16] as const,
        ...[-8, -2, 4].map((d) => [x + d, 186 - ridge(x), 4, 5] as const),
      ]),
      k.tone('#c9ad7c'),
    ) +
    grove(s, s.x0, 262, 206, 7, k.tone(PINE)) +
    grove(s, 384, s.x1, 206, 8, k.tone(PINE)) +
    // the Temple of Heaven, three round roofs on three terraces
    boxes(
      [
        [X - 20, 104, 40, 12],
        [X - 28, 128, 56, 10],
        [X - 34, 150, 68, 30],
      ],
      red,
    ) +
    boxes(
      [
        [X - 20, 104, 40, 3],
        [X - 28, 128, 56, 3],
        [X - 34, 150, 68, 4],
      ],
      k.lit('#3f8a7a'),
    ) +
    boxes(grid(X - 30, 157, 7, 1, 9.2, 0, 5, 20), k.night ? k.window : k.lit('#8f2a20')) +
    path(
      roofs
        .map(([y, w, h]) =>
          tidy(
            `M${X - w} ${y + 2}Q${X - w * 0.45} ${y - h * 0.3} ${X - w * 0.12 - (h < 20 ? 14 : 0)} ${y - h}H${X + w * 0.12 + (h < 20 ? 14 : 0)}Q${X + w * 0.45} ${y - h * 0.3} ${X + w} ${y + 2}Z`,
          ),
        )
        .join(''),
      blue,
    ) +
    dots([[X, 78, 4]], gold) +
    box(X - 1, 70, 2, 6, gold) +
    boxes(
      [
        [X - 44, 180, 88, 9],
        [X - 53, 189, 106, 9],
        [X - 62, 198, 124, 11],
      ],
      marble,
    ) +
    boxes(
      [
        [X - 44, 187, 88, 1.4],
        [X - 53, 196, 106, 1.4],
        [X - 9, 180, 18, 29],
      ],
      k.tone('#d5c8ab'),
    ) +
    ground(s, k.tone('#cdb894'), 208);
  return { still, mover: { svg: birds(s, 196, 126), from: [-90, 10] } };
};

export const delhi: Scene = (s) => {
  const { k } = s;
  const stone = k.lit('#e0b67c');
  const pale = k.lit('#f0d3a2');
  const shade = k.tone('#a9774b');
  const white = k.lit('#fbf6ea');
  const X = 326;
  const L = 112;
  const petal = (x: number, w: number, h: number) =>
    `M${x - w} 200Q${x - w * 0.8} ${200 - h * 0.6} ${x} ${200 - h}Q${x + w * 0.8} ${200 - h * 0.6} ${x + w} 200Z`;
  const still =
    hills(s, k.far, 24, 0.9) +
    buildings(s, {
      seed: 228,
      w: [18, 30],
      h: [14, 34],
      roof: 'flat',
      walls: [k.far, k.far],
      windows: false,
    }) +
    // the Lotus Temple
    path(petal(L - 30, 18, 34) + petal(L + 30, 18, 34) + petal(L, 22, 58), k.lit('#dfe6e2')) +
    path(petal(L - 18, 15, 48) + petal(L + 18, 15, 48), white) +
    path(petal(L - 38, 13, 20) + petal(L, 13, 34) + petal(L + 38, 13, 20), white) +
    box(L - 54, 199, 108, 8, k.lit('#d9cdb8')) +
    grove(s, s.x0, 52, 206, 8, k.tone('#4f9484')) +
    grove(s, 172, 268, 206, 8, k.tone('#4f9484')) +
    grove(s, 386, s.x1, 206, 8, k.tone('#4f9484')) +
    // India Gate
    boxes(
      [
        [X - 40, 112, 80, 96],
        [X - 30, 88, 60, 14],
        [X - 20, 80, 40, 8],
      ],
      stone,
    ) +
    boxes(
      [
        [X - 44, 100, 88, 7],
        [X - 42, 107, 84, 5],
        [X - 32, 86, 64, 4],
        [X - 43, 146, 21, 4],
        [X + 22, 146, 21, 4],
        [X - 44, 200, 24, 8],
        [X + 20, 200, 24, 8],
      ],
      pale,
    ) +
    arches([[X, 208, 40, 82]], shade) +
    arches([[X, 208, 32, 77]], k.sky[1]) +
    arches(
      [
        [X - 32, 190, 9, 24],
        [X + 32, 190, 9, 24],
      ],
      shade,
    ) +
    boxes([[X - 26, 93, 52, 2.4]], shade) +
    ground(s, k.tone('#d9c39a'), 207);
  return { still, mover: { svg: rickshaw(s, 196, 208), from: [-110, 0] } };
};

export const agra: Scene = (s) => {
  const { k } = s;
  const marble = k.lit('#fdf8ee');
  const shade = k.lit('#e3d8c6');
  const dark = k.tone('#a99a88');
  const X = 326;
  const onion = (x: number, y: number, r: number) =>
    tidy(
      `M${x - r * 0.8} ${y}C${x - r * 1.35} ${y - r * 0.9} ${x - r * 0.7} ${y - r * 1.5} ${x} ${y - r * 2.1}C${x + r * 0.7} ${y - r * 1.5} ${x + r * 1.35} ${y - r * 0.9} ${x + r * 0.8} ${y}Z`,
    );
  const minaret = (x: number) =>
    path(`M${x - 3.4} 190L${x - 2.4} 112H${x + 2.4}L${x + 3.4} 190Z`, marble) +
    boxes(
      [
        [x - 4.4, 112, 8.8, 2.4],
        [x - 4.6, 137, 9.2, 2.2],
        [x - 4.8, 163, 9.6, 2.2],
      ],
      shade,
    ) +
    path(onion(x, 112, 3), marble);
  const still =
    hills(s, k.far, 20, 2.2) +
    grove(s, s.x0, 262, 200, 9, k.tone('#4f9484')) +
    grove(s, 392, s.x1, 200, 9, k.tone('#4f9484')) +
    // a red sandstone gate beside the garden
    boxes(
      [
        [96, 164, 44, 42],
        [88, 158, 8, 48],
        [140, 158, 8, 48],
      ],
      k.lit('#c4694a'),
    ) +
    arches([[118, 206, 22, 34]], k.lit('#f3dcc0')) +
    arches([[118, 206, 14, 26]], k.tone('#7a3f2c')) +
    path(onion(92, 158, 5) + onion(144, 158, 5), marble) +
    minaret(272) +
    minaret(380) +
    // the Taj Mahal
    path(onion(X, 126, 22), marble) +
    boxes([[X - 18, 124, 36, 12]], shade) +
    box(X - 0.8, 68, 1.6, 13, k.lit('#e2b64a')) +
    path(onion(X - 26, 138, 7.5) + onion(X + 26, 138, 7.5), marble) +
    boxes(
      [
        [X - 32, 137, 12, 6],
        [X + 20, 137, 12, 6],
      ],
      shade,
    ) +
    poly(
      [
        [X - 44, 190],
        [X - 44, 148],
        [X - 38, 142],
        [X + 38, 142],
        [X + 44, 148],
        [X + 44, 190],
      ],
      marble,
    ) +
    box(X - 16, 134, 32, 56, marble) +
    line(`M${X - 16} 190V134H${X + 16}V190`, shade, 1.4) +
    arches([[X, 190, 22, 48]], shade) +
    arches(
      [
        [X, 190, 12, 30],
        ...[-34, -24, 24, 34].flatMap((d) => [
          [X + d, 165, 7, 15] as const,
          [X + d, 187, 7, 15] as const,
        ]),
      ],
      dark,
    ) +
    box(X - 62, 189, 124, 8, shade) +
    ground(s, k.tone('#8fb58a'), 196) +
    // the long pool before it
    box(X - 13, 197, 26, 33, k.water) +
    boxes(
      [
        [X - 15, 197, 2, 33],
        [X + 13, 197, 2, 33],
      ],
      shade,
    ) +
    spires(
      [
        [X - 26, 210, 4, 18],
        [X + 26, 210, 4, 18],
        [X - 44, 210, 4, 16],
        [X + 44, 210, 4, 16],
        [212, 210, 4, 18],
        [234, 210, 4, 18],
        [170, 210, 4, 18],
      ],
      k.tone(PINE),
    );
  return { still, mover: { svg: birds(s, 196, 134), from: [-90, 10] } };
};

export const mumbai: Scene = (s) => {
  const { k } = s;
  const stone = k.lit('#e0b46e');
  const pale = k.lit('#f1d49c');
  const shade = k.tone('#9a6a3c');
  const X = 324;
  const turret = (x: number) =>
    boxes([[x - 6, 104, 12, 102]], pale) +
    dome(x, 104, 6, 11, stone) +
    arches([[x, 122, 5, 12]], shade) +
    box(x - 7, 103, 14, 3, stone) +
    box(x - 7, 128, 14, 3, stone);
  const still =
    buildings(s, {
      seed: 232,
      w: [14, 24],
      h: [28, 66],
      roof: 'flat',
      walls: [k.far, k.far],
      windows: false,
    }) +
    // the Taj Mahal Palace hotel
    boxes([[60, 164, 124, 42]], k.lit('#f3e3c8')) +
    boxes([...grid(66, 170, 13, 3, 9.2, 12, 4, 7)], k.window, 0.85) +
    boxes([[106, 148, 32, 18]], k.lit('#f3e3c8')) +
    dome(122, 149, 16, 27, k.lit('#c4533c')) +
    dome(66, 164, 7, 12, k.lit('#c4533c')) +
    dome(178, 164, 7, 12, k.lit('#c4533c')) +
    arches([[122, 162, 8, 10]], k.window) +
    buildings(s, {
      seed: 233,
      w: [18, 28],
      h: [18, 40],
      roof: 'hip',
      gaps: [
        [52, 192],
        [262, 388],
      ],
    }) +
    // the Gateway of India
    boxes(
      [
        [X - 50, 126, 100, 80],
        [X - 28, 114, 56, 14],
      ],
      stone,
    ) +
    boxes(
      [
        [X - 52, 123, 104, 5],
        [X - 30, 111, 60, 4],
        [X - 52, 198, 104, 8],
      ],
      pale,
    ) +
    arches([[X, 206, 34, 66]], shade) +
    arches([[X, 206, 26, 60]], k.sky[1]) +
    arches(
      [
        [X - 37, 198, 11, 34],
        [X + 37, 198, 11, 34],
      ],
      shade,
    ) +
    [-50, -23, 23, 50].map((d) => turret(X + d)).join('') +
    box(s.x0, SHORE - 2, s.x1 - s.x0, 4, k.tone('#cdb48c')) +
    water(s);
  return { still, mover: { svg: ferry(s, 168, '#2f6f9c', '#e2574c'), from: [-100, 0] } };
};

export const jaipur: Scene = (s) => {
  const { k } = s;
  const pink = k.lit('#dd8468');
  const deep = k.lit('#c4664c');
  const white = k.lit('#fdeedd');
  const X = 326;
  const tiers = [
    [56, 184, 24],
    [54, 162, 22],
    [44, 140, 22],
    [30, 118, 22],
    [16, 98, 20],
  ] as const;
  const bays = tiers.flatMap(([w, y, h]) =>
    range(Math.floor((w * 2) / 11)).map(
      (i) => [X - w + ((i + 0.5) * w * 2) / Math.floor((w * 2) / 11), y + h - 4] as const,
    ),
  );
  const still =
    land(s, k.tone('#c9b48c'), (x) => 44 + 18 * Math.sin(x / 70 + 0.4)) +
    // Amber Fort on the hills behind
    boxes(
      [
        [84, 142, 74, 18],
        [100, 130, 14, 14],
        [134, 132, 12, 12],
      ],
      k.tone('#e8c48c'),
    ) +
    dome(107, 130, 7, 9, k.tone('#e8c48c')) +
    dome(140, 132, 6, 8, k.tone('#e8c48c')) +
    buildings(s, {
      seed: 236,
      w: [20, 32],
      h: [18, 36],
      roof: 'flat',
      walls: ['#e8987c', '#dd8468', '#f0b094', '#e6a386'].map(k.tone),
      gaps: [[264, 386]],
    }) +
    // the Hawa Mahal, a wall of small bay windows
    boxes(
      tiers.map(([w, y, h]) => [X - w, y, w * 2, h + 2]),
      pink,
    ) +
    boxes(
      tiers.map(([w, y]) => [X - w - 1.5, y - 1, w * 2 + 3, 2.4]),
      white,
    ) +
    boxes(
      bays.map(([x, y]) => [x - 4, y - 11, 8, 12]),
      deep,
    ) +
    path(
      bays.map(([x, y]) => `M${(x - 4.6).toFixed(1)} ${y - 11}q4.600 -7 9.200 0z`).join(''),
      white,
    ) +
    arches(
      bays.map(([x, y]) => [x, y, 4.4, 9]),
      k.night ? k.window : k.tone('#7a3f34'),
    ) +
    boxes(
      tiers
        .slice(0, 4)
        .flatMap(([w, y]) => [[X - w, y - 7, 2, 7] as const, [X + w - 2, y - 7, 2, 7] as const]),
      white,
    ) +
    path(`M${X - 12} 98q12 -14 24 0z`, pink) +
    box(X - 0.7, 80, 1.4, 11, k.lit('#e2b64a')) +
    ground(s, k.tone('#d9b98a'), 208);
  return { still, mover: { svg: rickshaw(s, 186, 209), from: [-100, 0] } };
};

export const phuket: Scene = (s) => {
  const { k } = s;
  const rock = k.lit('#b3a48d');
  const shade = k.tone('#8f7f6a');
  const green = k.tone('#3f8a6a');
  const X = 324;
  const isle = (x: number, y: number, w: number) =>
    path(
      `M${x - w} 200Q${x - w * 1.05} ${y + 30} ${x - w * 0.6} ${y + 10}Q${x - w * 0.2} ${y - 6} ${x + w * 0.3} ${y + 4}Q${x + w * 0.9} ${y + 16} ${x + w} 200Z`,
      rock,
    ) +
    path(
      `M${x - w * 0.98} ${y + 34}Q${x - w * 0.8} ${y + 6} ${x - w * 0.2} ${y - 4}Q${x + w * 0.5} ${y - 6} ${x + w * 0.9} ${y + 30}Q${x + w * 0.5} ${y + 16} ${x + w * 0.2} ${y + 28}Q${x - w * 0.3} ${y + 14} ${x - w * 0.6} ${y + 38}Z`,
      green,
    ) +
    line(`M${x - w * 0.4} ${y + 44}V190M${x + w * 0.35} ${y + 36}V186`, shade, 1.6);
  const still =
    hills(s, k.far, 34, 4.4) +
    ground(s, k.tone('#3fa9ae'), 188) +
    isle(76, 138, 40) +
    isle(168, 156, 26) +
    isle(-120, 134, 56) +
    isle(-300, 146, 44) +
    isle(520, 128, 60) +
    isle(720, 140, 50) +
    // Ko Tapu, the rock that is narrow at its foot
    path(
      `M${X - 9} 202Q${X - 12} 178 ${X - 22} 150Q${X - 32} 118 ${X - 22} 88Q${X - 12} 64 ${X + 6} 66Q${X + 26} 74 ${X + 28} 104Q${X + 30} 140 ${X + 18} 164Q${X + 10} 184 ${X + 11} 202Z`,
      rock,
    ) +
    path(
      `M${X - 25} 98Q${X - 16} 60 ${X + 6} 60Q${X + 30} 66 ${X + 30} 106Q${X + 20} 88 ${X + 12} 98Q${X + 2} 82 ${X - 8} 96Q${X - 16} 90 ${X - 25} 98Z`,
      green,
    ) +
    line(
      `M${X - 12} 108Q${X - 14} 140 ${X - 4} 176M${X + 8} 106Q${X + 12} 138 ${X + 6} 168M${X + 20} 112Q${X + 22} 134 ${X + 14} 154`,
      shade,
      1.8,
    ) +
    dots(
      [
        [X - 18, 126, 5],
        [X + 20, 132, 5],
      ],
      green,
    ) +
    box(s.x0, 201, s.x1 - s.x0, 2, k.glint, 0.5) +
    water(s, 203);
  return { still, mover: { svg: longtail(s, 176), from: [-100, 0] } };
};

export const bali: Scene = (s) => {
  const { k } = s;
  const stone = k.lit('#9c8f80');
  const pale = k.lit('#c9bba6');
  const brick = k.lit('#b8664a');
  const X = 326;
  // one half of the split gate; the other is its mirror image
  const half = (d: 1 | -1) => {
    const steps = [
      [52, 206, 184],
      [44, 184, 164],
      [36, 164, 142],
      [28, 142, 120],
      [20, 120, 100],
      [12, 100, 84],
    ] as const;
    const side = (w: number) => (d > 0 ? X + 8 : X - 8 - w);
    return (
      boxes(
        steps.map(([w, y, top]) => [side(w), top, w, y - top]),
        brick,
      ) +
      boxes(
        steps.map(([w, , top]) => [side(w + 3), top, w + 3, 4]),
        pale,
      ) +
      boxes(
        steps.map(([w, y]) => [side(w), y - 5, w, 3]),
        stone,
      ) +
      path(
        steps
          .map(
            ([w, , top]) =>
              `M${X + d * (w + 11)} ${top + 1}q${d * 4} -4 ${d * 2} -10q${-d * 6} 2 ${-d * 9} 10z`,
          )
          .join(''),
        stone,
      ) +
      poly(
        [
          [X + d * 8, 84],
          [X + d * 8, 66],
          [X + d * 16, 84],
        ],
        stone,
      )
    );
  };
  const still =
    // Mount Agung
    path('M-60 206Q50 178 104 124L116 121L128 125Q180 182 290 206Z', k.far) +
    hills(s, k.far, 20, 3) +
    // rice terraces
    land(s, k.tone('#4f9c6a'), (x) => 32 + 10 * Math.sin(x / 60)) +
    land(s, k.tone('#8fc274'), (x) => 25 + 9 * Math.sin(x / 60 + 0.2)) +
    land(s, k.tone('#5fa86e'), (x) => 19 + 8 * Math.sin(x / 60 + 0.4)) +
    land(s, k.tone('#9fcb7c'), (x) => 13 + 7 * Math.sin(x / 60 + 0.6)) +
    land(s, k.tone('#5fa86e'), (x) => 7 + 5 * Math.sin(x / 60 + 0.8)) +
    palm(s, 60, 52) +
    palm(s, 82, 38) +
    palm(s, 236, 44) +
    palm(s, -80, 50) +
    palm(s, 450, 60) +
    palm(s, 640, 48) +
    half(-1) +
    half(1) +
    boxes(
      range(3).map((i) => [X - 10 - i * 4, 199 + i * 3.4, 20 + i * 8, 3.4]),
      pale,
    ) +
    ground(s, k.tone('#cdb894'), 208);
  return { still, mover: { svg: birds(s, 196, 128), from: [-90, 10] } };
};

/** A rider in a straw hat on a scooter, standing on `y`. */
const scooter = (s: Stage, x: number, y: number) =>
  dots(
    [
      [x + 5, y - 4, 4],
      [x + 27, y - 4, 4],
    ],
    '#10191b',
  ) +
  path(`M${x} ${y - 8}q2 -6 10 -6h7l3 6h4l-2 -14h4l3 16h-4l-2 1h-19z`, s.k.lit('#d9573c')) +
  path(`M${x + 8} ${y - 14}l2 -13q5 -3 8 1l6 7l-1 2l-8 -4l-1 7z`, s.k.lit('#f7f2e4')) +
  path(`M${x + 6} ${y - 30}l8 -7l8 7z`, s.k.lit('#e8cf8d')) +
  dots([[x + 14, y - 29, 3]], s.k.tone('#c98f66'));

export const hoChiMinhCity: Scene = (s) => {
  const { k } = s;
  const glass = k.lit('#7fb0c0');
  const pale = k.lit('#d7e8ec');
  const cream = k.lit('#f3dfb4');
  const X = 312;
  const M = 128;
  const still =
    buildings(s, {
      seed: 240,
      w: [14, 26],
      h: [26, 62],
      roof: 'flat',
      walls: [k.far, k.far],
      windows: false,
    }) +
    buildings(s, {
      seed: 241,
      w: [12, 18],
      h: [22, 44],
      roof: 'flat',
      gaps: [
        [62, 194],
        [284, 382],
      ],
    }) +
    // Landmark 81, a bundle of towers
    boxes(
      [
        [344, 128, 34, 78],
        [348, 104, 26, 30],
        [352, 84, 18, 24],
        [356, 70, 10, 18],
      ],
      k.lit('#a9c6cf'),
    ) +
    boxes([[360.2, 48, 1.6, 24]], pale) +
    boxes(
      [
        ...range(9).map((i) => [347, 134 + i * 8, 28, 1.8] as const),
        [351, 110, 20, 1.8],
        [351, 118, 20, 1.8],
        [355, 90, 12, 1.8],
        [355, 97, 12, 1.8],
      ],
      k.window,
      0.8,
    ) +
    // the Bitexco tower and its helipad
    path(
      `M${X - 18} 206Q${X - 22} 130 ${X - 6} 80Q${X} 62 ${X + 8} 56Q${X + 20} 110 ${X + 18} 206Z`,
      glass,
    ) +
    path(`M${X + 2} 206Q${X + 4} 120 ${X + 8} 56Q${X + 20} 110 ${X + 18} 206Z`, pale) +
    boxes(
      range(14).map((i) => [
        X - 15 + Math.max(0, 5 - i) * 1.3,
        96 + i * 7.6,
        28 - Math.max(0, 5 - i) * 1.3,
        1.6,
      ]),
      k.window,
      0.75,
    ) +
    path(`M${X + 10} 104h20q4 0 3 3q-2 4 -12 4h-11z`, pale) +
    // Ben Thanh market
    boxes([[M - 62, 184, 124, 23]], cream) +
    poly(
      [
        [M - 66, 185],
        [M - 54, 172],
        [M + 54, 172],
        [M + 66, 185],
      ],
      k.lit('#c4694a'),
    ) +
    box(M - 13, 150, 26, 57, cream) +
    poly(
      [
        [M - 17, 151],
        [M - 9, 138],
        [M + 9, 138],
        [M + 17, 151],
      ],
      k.lit('#c4694a'),
    ) +
    dots([[M, 163, 6.5]], k.lit('#ffffff')) +
    clockHands(s, M, 163) +
    arches(
      [[M, 207, 13, 24], ...[-48, -34, 34, 48].map((d) => [M + d, 207, 9, 15] as const)],
      k.tone('#8a6a4a'),
    ) +
    palm(s, 218, 36) +
    palm(s, 46, 40) +
    palm(s, -70, 42) +
    palm(s, 430, 44) +
    ground(s, k.tone('#a9b3ac'), 207);
  return { still, mover: { svg: scooter(s, 220, 209), from: [-120, 0] } };
};
