import {
  tidy,
  clockHands,
  arches,
  at,
  balloonFlight,
  birds,
  box,
  boxes,
  buildings,
  dome,
  dot,
  dots,
  ferry,
  grove,
  grid,
  ground,
  hills,
  land,
  line,
  lines,
  path,
  poly,
  random,
  range,
  sailboat,
  SHORE,
  spires,
  tram,
  water,
  type Scene,
  type Stage,
} from './draw';

const STONE = '#e6c391';
const STONE_LIGHT = '#f7e2bd';
const SLATE = '#5f7f8a';
const COPPER = '#6fb3a0';

export const lisbon: Scene = (s) => {
  const { k } = s;
  const red = k.tone('#c94f35');
  // the 25 de Abril bridge comes in from the left, over the river, with a tower in view on a phone
  const deck = 176;
  const cables = `M-356 ${deck}Q-266 164 -186 132Q-81 206 24 132Q60 156 100 ${deck}`;
  const hangers = range(16).map((i) => {
    const t = (i + 1) / 17;
    const y = (1 - t) ** 2 * 132 + 2 * t * (1 - t) * 206 + t * t * 132;
    const x = -186 + t * 210;
    return [x, y, x, deck] as const;
  });
  const towers = [-186, 24].flatMap((x) => [
    [x - 6, 128, 3.5, SHORE - 128] as const,
    [x + 2.5, 128, 3.5, SHORE - 128] as const,
    ...[136, 150, 164, 188].map((y) => [x - 6, y, 12, 3] as const),
  ]);
  // Alfama climbs the hill to the castle
  const height = (x: number) =>
    56 * Math.exp(-(((x - 282) / 95) ** 2)) +
    34 * Math.exp(-(((x - 520) / 90) ** 2)) +
    44 * Math.exp(-(((x - 680) / 110) ** 2)) +
    30 * Math.exp(-(((x - 900) / 90) ** 2)) +
    16 * Math.min(1, Math.max(0, (x - 40) / 70));
  const r = random(11);
  const houses = range(5).map((tier) => {
    const level = 0.8 - tier * 0.2;
    const walls = k.walls.map(() => [] as [number, number, number, number][]);
    const roofs = ['', ''];
    let snow = '';
    const windows: [number, number, number, number][] = [];
    for (let x = 44 + r() * 12; x < s.x1;) {
      const w = 13 + r() * 13;
      const top = height(x + w / 2) * level;
      const h = (tier === 4 ? 15 : 12) + r() * 11;
      const y = SHORE + 1 - top - h;
      if (top >= 4 || tier === 4) {
        at(walls, r() * 4).push([x, y, w, h + 8]);
        const color = r() < 0.5 ? 0 : 1;
        const gable = r() < 0.55;
        if (k.snow)
          snow += gable
            ? `M${x + w * 0.2} ${y - 2.4}l${w * 0.3} -3.6l${w * 0.3} 3.6Z`
            : `M${x + 0.5} ${y - 1.5}l1.500 -3h${w - 4}l1.500 3Z`;
        roofs[color] += gable
          ? `M${x - 1} ${y}l${w / 2 + 1} -6l${w / 2 + 1} 6Z`
          : `M${x - 1} ${y}l3 -4.500h${w - 4}l3 4.500Z`;
        const across = w > 19 ? 3 : 2;
        for (let line = y + 3; line < y + h - 4; line += 7)
          for (let c = 0; c < across; c++)
            if (!k.night || r() < 0.6)
              windows.push([x + ((c + 0.5) * w) / across - 1.3, line, 2.6, 3.6]);
      }
      x += w;
    }
    return (
      walls.map((list, i) => boxes(list, k.walls[i]!)).join('') +
      roofs.map((d, i) => path(tidy(d), k.roofs[i]!)).join('') +
      path(tidy(snow), k.snow ?? '') +
      boxes(windows, k.window)
    );
  });
  const base = SHORE - height(282) + 8;
  const castle = [
    [246, 72, 14],
    [251, 13, 24],
    [275, 15, 29],
    [303, 12, 22],
  ] as const;
  const wall = k.lit('#e0bd8a');
  const still =
    hills(s) +
    // Cristo Rei, on the far bank
    land(s, k.hill, (x) => 26 * Math.exp(-(((x + 390) / 70) ** 2))) +
    boxes(
      [
        [-393, 154, 3.5, 28],
        [-384, 154, 3.5, 28],
        [-396, 151, 19, 4],
      ],
      k.tone('#d9b98c'),
    ) +
    boxes(
      [
        [-388.5, 134, 4, 18],
        [-397, 137.5, 21, 3],
      ],
      k.walls[0],
    ) +
    dots([[-386.5, 132, 2.6]], k.walls[0]) +
    line(cables, red, 2) +
    lines(hangers, red, 0.8) +
    boxes([...towers, [-356, deck - 2, 456, 4.5]], red) +
    land(s, k.hill, (x) => (x < 34 ? -20 : height(x))) +
    boxes(
      castle.map(([x, w, h]) => [x, base - h, w, h + 4]),
      wall,
    ) +
    boxes(
      castle.flatMap(([x, w, h]) =>
        range(Math.ceil((w - 3) / 6)).map((i) => [x + i * 6, base - h - 3.5, 3.5, 4] as const),
      ),
      wall,
    ) +
    boxes(
      [
        [280, base - 16, 4, 8],
        [255.5, base - 14, 3, 6],
      ],
      k.window,
    ) +
    houses.join('') +
    water(s) +
    box(38, SHORE - 1, s.x1 - 38, 3, k.tone('#e0bd8a')) +
    sailboat(s, -60) +
    sailboat(s, -150, SHORE - 2, 1.2);
  return { still, mover: { svg: tram(s, 136, SHORE, '#f7c02f'), from: [-94, 0] } };
};

export const paris: Scene = (s) => {
  const { k } = s;
  const X = 336;
  const iron = k.lit('#7a5a44');
  const lace = k.night ? '#fff0c9' : k.tone('#b08c6c');
  const leg = (side: number) =>
    `M${X + side * 33} 206Q${X + side * 17} 178 ${X + side * 11.5} 150L${X + side * 4.5} 150Q${X + side * 9} 178 ${X + side * 19} 206Z`;
  const braces = [
    ...range(4).flatMap((i) => {
      const y = 152 + i * 6;
      return [-1, 1].flatMap((side) => [
        [X + side * (5 + i * 0.9), y, X + side * (12 + i * 1.2), y + 6] as const,
        [X + side * (12 + i * 0.9), y, X + side * (5.5 + i), y + 6] as const,
      ]);
    }),
    ...range(9).flatMap((i) => {
      const y = 140 - i * 8;
      const w = 8 - i * 0.8;
      return [[X - w, y, X + w - 1, y - 6] as const, [X + w, y, X - w + 1, y - 6] as const];
    }),
  ];
  const white = k.tone('#ffffff');
  const slate = k.tone(SLATE);
  const still =
    hills(s, k.far, 34, 1.2) +
    // Sacré-Cœur on Montmartre
    dome(72, 156, 8, 24, white) +
    dome(60, 160, 4, 13, white) +
    dome(84, 160, 4, 13, white) +
    boxes(
      [
        [56, 158, 32, 14],
        [71, 126, 2, 8],
      ],
      white,
    ) +
    buildings(s, {
      seed: 6,
      w: [26, 38],
      h: [26, 34],
      roof: 'mansard',
      roofs: [slate, k.tone('#6d8a94')],
      gaps: [[262, 412]],
    }) +
    grove(s, 252, 300, 202, 9, k.hill) +
    grove(s, 374, 420, 202, 9, k.hill) +
    path(leg(-1) + leg(1), iron) +
    line(`M${X - 19} 205Q${X} 166 ${X + 19} 205`, iron, 2.5) +
    boxes(
      [
        [X - 19, 175, 38, 4.5],
        [X - 13, 147, 26, 4],
        [X - 4.5, 63, 9, 4],
        [X - 0.7, 46, 1.4, 12],
      ],
      iron,
    ) +
    path(
      `M${X - 10} 148Q${X - 4} 108 ${X - 2} 66H${X + 2}Q${X + 4} 108 ${X + 10} 148H${X + 5}Q${X + 1.5} 128 ${X} 104Q${X - 1.5} 128 ${X - 5} 148Z`,
      iron,
    ) +
    spires([[X, 63, 2.5, 8]], iron) +
    lines(braces, lace, 0.6) +
    water(s) +
    // a bridge over the Seine
    boxes([[-70, 203, 272, 4]], k.walls[1]) +
    path(
      range(4)
        .map((i) => `M${-70 + i * 68} 206h68v14h-7q0 -12 -27 -12t-27 12h-7z`)
        .join(''),
      k.walls[2],
    );
  return { still, mover: balloonFlight(s, 214, 131, 0.95, [-64, 14]) };
};

export const rome: Scene = (s) => {
  const { k } = s;
  const stone = k.lit('#e0b377');
  const dark = k.night ? '#4c3a2c' : k.tone('#95603a');
  const edge = k.lit(STONE_LIGHT);
  const L = 200;
  const R = 378;
  const openings = range(3).flatMap((tier) =>
    range(13).flatMap((i) => {
      const t = (i + 0.5) / 13;
      const bow = Math.sin(Math.PI * t);
      const x = (L + R) / 2 - ((R - L) / 2) * Math.cos(Math.PI * t) * 0.985;
      if (tier === 2 && x > L + 104) return [];
      return [
        [
          x,
          [208, 186, 165][tier]! + bow * [5, 1, -2][tier]!,
          Math.max(2.5, 10.5 * bow),
          [17, 15, 14][tier]!,
        ] as const,
      ];
    }),
  );
  const pine = (x: number, y: number, size: number) =>
    box(x - 1.2, y - 34 * size, 2.4, 34 * size, k.tone('#7a4b2a')) +
    path(
      `M${x - 17 * size} ${y - 32 * size}q${3 * size} ${-15 * size} ${17 * size} ${-15 * size}t${17 * size} ${15 * size}q${-17 * size} ${5 * size} ${-34 * size} 0z`,
      k.hill,
    );
  const slate = k.tone('#7793a0');
  const still =
    hills(s) +
    // St Peter's
    boxes(
      [
        [48, 165, 44, 18],
        [58, 154, 24, 12],
      ],
      k.walls[0],
    ) +
    dome(70, 155, 12, 24, slate) +
    boxes(
      [
        [68, 126, 4, 7],
        [69.5, 119, 1, 8],
      ],
      k.walls[0],
    ) +
    boxes(
      [61, 66, 71, 76].map((x) => [x, 157, 2, 7]),
      k.window,
    ) +
    buildings(s, { seed: 8, w: [20, 34], h: [12, 24], roof: 'hip', gaps: [[186, 392]] }) +
    pine(150, 208, 1.2) +
    pine(176, 210, 0.9) +
    pine(430, 208, 1.1) +
    pine(-60, 208, 1.1) +
    ground(s, k.tone('#d9bf8c'), 205) +
    // the Colosseum: the tall outer ring on the left steps down to the inner one
    path(
      `M${L} 210V126Q${L + 42} 115 ${L + 98} 118L${L + 104} 130L${L + 112} 131L${L + 118} 145Q${L + 150} 147 ${R} 154V210Q${(L + R) / 2} 222 ${L} 210Z`,
      stone,
    ) +
    path(
      `M${L + 118} 145Q${L + 150} 147 ${R} 154v4Q${L + 150} 151 ${L + 116} 149ZM${L} 126Q${L + 42} 115 ${L + 98} 118v3Q${L + 42} 118.500 ${L} 129.500Z`,
      edge,
    ) +
    arches(openings, dark) +
    boxes(
      range(6).map((i) => [L + 12 + i * 16, 135 - Math.sin(((i + 1) / 7) * Math.PI) * 5, 3.5, 5]),
      dark,
    ) +
    line(
      `M${L} 190Q${(L + R) / 2} 198 ${R} 190M${L} 169Q${(L + R) / 2} 171 ${R} 172M${L} 148Q${L + 50} 143 ${L + 116} 148`,
      edge,
      1.5,
    ) +
    pine(462, 214, 1.05);
  return { still, mover: { svg: birds(s, 168, 134), from: [-90, 10] } };
};

export const london: Scene = (s) => {
  const { k } = s;
  const bus =
    box(270, 185, 32, 16, k.lit('#d0342a')) +
    box(270, 192.5, 32, 1.3, k.walls[1]) +
    boxes(
      [273, 279, 285, 291, 296].flatMap(
        (x) =>
          [
            [x, 187, 4, 4],
            [x, 195, 4, 3.5],
          ] as const,
      ),
      '#ffe9c4',
    ) +
    dots(
      [
        [277, 201, 2.3],
        [295, 201, 2.3],
      ],
      '#10191b',
    );
  const steel = k.tone('#7d9aa3');
  const stone = k.lit('#d9bd8a');
  const light = k.lit('#f0dcb4');
  const dark = k.tone('#8d6a45');
  const slate = k.tone(SLATE);
  const X = 62;
  const Y = 160;
  const spoke = (i: number, of: number, r: number) =>
    [X + r * Math.cos((i * 2 * Math.PI) / of), Y + r * Math.sin((i * 2 * Math.PI) / of)] as const;
  const B = 336;
  const still =
    buildings(s, {
      seed: 12,
      w: [16, 34],
      h: [16, 42],
      roof: 'flat',
      walls: [k.far, k.far],
      windows: false,
    }) +
    // the London Eye
    lines(
      [
        [X, Y, X - 18, 206],
        [X, Y, X + 18, 206],
      ],
      steel,
      2.5,
    ) +
    lines(
      range(16).map((i) => [X, Y, ...spoke(i, 16, 37)]),
      steel,
      0.6,
    ) +
    line(dot(X, Y, 37), steel, 2.5) +
    dots(
      range(20).map((i) => [...spoke(i, 20, 40.5), 2.2]),
      k.walls[0],
    ) +
    dots([[X, Y, 3]], steel) +
    // Westminster
    spires([...[168, 214, 258].map((x) => [x + 4.5, 160, 5.5, 16] as const)], slate) +
    spires(
      range(24).map((i) => [138 + i * 7, 172, 1.8, 6]),
      stone,
    ) +
    boxes(
      [
        [134, 172, 172, 36],
        [168, 160, 9, 46],
        [214, 160, 9, 46],
        [258, 160, 9, 46],
        [130, 138, 22, 68],
        [140.5, 122, 1, 16],
      ],
      stone,
    ) +
    spires(
      [
        [132, 138, 2, 10],
        [150, 138, 2, 10],
      ],
      light,
    ) +
    boxes(
      [
        ...range(24).flatMap(
          (i) =>
            [
              [137 + i * 7, 177, 3, 9],
              [137 + i * 7, 190, 3, 9],
            ] as const,
        ),
        ...[146, 160].flatMap(
          (y) =>
            [
              [135, y, 4, 9],
              [143, y, 4, 9],
            ] as const,
        ),
      ],
      k.window,
    ) +
    // Big Ben, never the wrong way round
    s.asBuilt(
      B,
      box(B - 10, 104, 20, 104, stone) +
        boxes(
          [-6.5, -2, 2.5].map((x) => [B + x, 128, 2.2, 74]),
          dark,
          0.55,
        ) +
        box(B - 12, 98, 24, 27, light) +
        dots([[B, 111.5, 9.5]], dark) +
        dots([[B, 111.5, 8]], '#fffaf0') +
        line(`M${B} 111.500V105.500M${B} 111.500L${B + 4} 114`, '#10191b', 1.3) +
        box(B - 13, 95, 26, 3.5, stone) +
        poly(
          [
            [B - 11, 95],
            [B - 6.5, 82],
            [B + 6.5, 82],
            [B + 11, 95],
          ],
          slate,
        ) +
        box(B - 6.5, 75, 13, 7.5, light) +
        boxes(
          [-4, -0.8, 2.4].map((x) => [B + x, 76, 1.7, 5.5]),
          dark,
        ) +
        spires([[B, 75, 7.5, 25]], slate) +
        box(B - 0.6, 43, 1.2, 9, dark),
    ) +
    water(s) +
    // Westminster Bridge
    box(226, 201, s.x1 - 226, 5, k.tone('#3f7f6d')) +
    path(
      range(Math.ceil((s.x1 - 226) / 52))
        .map((i) => `M${226 + i * 52} 205h52v13h-6q-6 -11 -20 -11t-20 11h-6z`)
        .join(''),
      k.tone('#3f7f6d'),
    );
  return { still, mover: { svg: bus, from: [104, 0] } };
};

export const athens: Scene = (s) => {
  const { k } = s;
  const marble = k.lit('#fff6e2');
  const shade = k.tone('#c9a878');
  const L = 276;
  const step = 13.3;
  const W = 8 * step;
  const cypress = (x: number, size: number) =>
    `M${x - 5 * size} 210q0 ${-28 * size} ${5 * size} ${-42 * size}q${5 * size} ${14 * size} ${5 * size} ${42 * size}z`;
  const still =
    hills(s, k.far, 40, 2) +
    // the Acropolis
    poly(
      [
        [190, 210],
        [210, 172],
        [228, 166],
        [240, 152],
        [260, 148],
        [416, 148],
        [428, 160],
        [448, 168],
        [470, 210],
      ],
      k.tone('#c9a577'),
    ) +
    poly(
      [
        [228, 166],
        [240, 152],
        [260, 148],
        [416, 148],
        [424, 155],
        [344, 158],
        [276, 156],
        [250, 164],
      ],
      k.tone('#e0c496'),
    ) +
    lines(
      [
        [256, 166, 250, 182],
        [294, 164, 290, 186],
        [340, 166, 344, 186],
        [384, 164, 390, 182],
      ],
      k.tone('#a88257'),
      2,
    ) +
    box(L - 1, 106, W - 3, 34, shade, 0.55) +
    boxes(
      [
        [L - 8, 143, W + 13, 5],
        [L - 5, 139.5, W + 7, 4],
        [L - 4, 97, W + 4, 8.5],
        [L - 6, 94.5, W + 8, 3],
      ],
      marble,
    ) +
    path(
      range(8)
        .map((i) => {
          const x = L + i * step;
          return `M${x} 139.500l1 -31.500h6.500l1 31.500zM${x - 0.8} 105.500h10v3h-10z`;
        })
        .join(''),
      marble,
    ) +
    lines(
      range(8).flatMap((i) =>
        [3, 5.7].map((d) => [L + i * step + d, 111, L + i * step + d, 138] as const),
      ),
      shade,
      0.7,
    ) +
    boxes(
      range(16).map((i) => [L - 1 + i * 6.7, 99, 2.6, 5]),
      shade,
    ) +
    poly(
      [
        [L - 6, 94.5],
        [L + 34, 82],
        [L + 40, 86],
        [L + 46, 85],
        [L + 50, 94.5],
      ],
      marble,
    ) +
    poly(
      [
        [L + 82, 94.5],
        [L + 86, 88],
        [L + W + 2, 94.5],
      ],
      marble,
    ) +
    buildings(s, { seed: 31, base: 209, w: [15, 27], h: [10, 23], roof: 'hip' }) +
    path(
      [
        [20, 1],
        [32, 0.8],
        [132, 1.1],
        [144, 0.9],
        [206, 1],
        [440, 1.1],
        [454, 0.8],
        [-90, 1],
        [-240, 1.1],
      ]
        .map(([x, z]) => cypress(x!, z!))
        .join(''),
      k.hill,
    ) +
    ground(s, k.tone('#d9bf8c'), 208);
  return { still, mover: { svg: birds(s, 176, 132), from: [-90, 10] } };
};

export const barcelona: Scene = (s) => {
  const { k } = s;
  const stone = k.lit('#d8b483');
  const dark = k.tone('#8d6440');
  // Sagrada Família: the honeycombed bell towers and the great central one behind them
  const tower = (x: number, top: number, w: number, base = 176) =>
    `M${x - w} ${base}C${x - w} ${top + 58} ${x - w * 0.55} ${top + 26} ${x - 1.4} ${top}h2.800C${x + w * 0.55} ${top + 26} ${x + w} ${top + 58} ${x + w} ${base}Z`;
  const bells = [
    [296, 76],
    [313, 62],
    [345, 62],
    [362, 76],
  ] as const;
  const still =
    hills(s, k.far, 40, 0.6) +
    // Torre Glòries
    path('M88 206V152Q88 122 99 122T110 152V206Z', k.lit('#4d7fa8')) +
    boxes(
      range(10).map((i) => [89, 138 + i * 7, 20, 1.5]),
      k.tone('#c65a4a'),
    ) +
    buildings(s, {
      seed: 41,
      w: [20, 32],
      h: [18, 34],
      roof: 'flat',
      gaps: [
        [84, 114],
        [276, 386],
      ],
    }) +
    path(tower(329, 46, 12), k.lit('#c39c69')) +
    box(278, 172, 102, 36, stone) +
    spires(
      [
        [329, 176, 28, 44],
        [297, 174, 12, 18],
        [361, 174, 12, 18],
      ],
      stone,
    ) +
    path(bells.map(([x, top]) => tower(x, top, 7.5)).join(''), stone) +
    boxes(
      bells.flatMap(([x, top]) =>
        range(7).flatMap(
          (i) =>
            [
              [x - 3, top + 24 + i * 9, 1.8, 5.5],
              [x + 1.2, top + 24 + i * 9, 1.8, 5.5],
            ] as const,
        ),
      ),
      dark,
    ) +
    dots(
      bells.map(([x, top]) => [x, top - 1, 2.8]),
      k.lit('#e2574c'),
    ) +
    line('M329 47V35M325 39.500h8', k.lit(STONE_LIGHT), 1.8) +
    dots([[329, 158, 6]], k.window) +
    arches(
      [
        [329, 208, 14, 28],
        [300, 208, 10, 22],
        [358, 208, 10, 22],
      ],
      dark,
    ) +
    grove(s, s.x0, 270, 206, 7, k.hill) +
    grove(s, 388, s.x1, 206, 7, k.hill) +
    ground(s, k.tone('#e7d3a8'), 207);
  return { still, mover: { svg: birds(s, 206, 134), from: [-90, 10] } };
};

const cyclist = (s: Stage, x: number, y: number) => {
  const pale = s.k.tone('#fff6e6');
  return (
    line(dot(x, y - 6, 5.5) + dot(x + 20, y - 6, 5.5), pale, 1.6) +
    line(
      `M${x} ${y - 6}l6 -10h10l4 10M${x + 6} ${y - 16}l5 10l5 -10M${x + 16} ${y - 21}v5`,
      pale,
      1.6,
    ) +
    line(`M${x + 6} ${y - 18}l5 11`, s.k.tone('#1f4c57'), 3) +
    line(`M${x + 5} ${y - 19}l4 -12l7 9`, s.k.tone('#f7c02f'), 4.4) +
    dots([[x + 10.5, y - 36, 3.8]], s.k.tone('#e8b48f'))
  );
};

export const amsterdam: Scene = (s) => {
  const { k } = s;
  const brick = ['#8f4336', '#3f5a5f', '#b8694a', '#d9b27c', '#5d3b34'].map(k.tone);
  const white = k.tone('#fff6e6');
  const r = random(52);
  const bodies = brick.map(() => '');
  let trim = '';
  const windows: [number, number, number, number][] = [];
  const doors: [number, number, number, number][] = [];
  const house = (x: number, w: number) => {
    const h = 46 + r() * 20;
    const y = SHORE - h;
    const kind = Math.floor(r() * 3);
    const top =
      kind === 0
        ? `l0 -5h4v-5h4v-5h${w - 16}v5h4v5h4v5` // stepped gable
        : kind === 1
          ? `q${w * 0.2} -1 ${w * 0.25} -11q${w * 0.25} -8 ${w * 0.5} 0q${w * 0.05} 10 ${w * 0.25} 11` // bell gable
          : `l${w * 0.22} -3v-9h${w * 0.56}v9l${w * 0.22} 3`; // neck gable
    bodies[Math.floor(r() * brick.length)] += `M${x} ${SHORE}V${y}${top}V${SHORE}Z`;
    trim += `M${x + w * 0.28} ${y - 15}h${w * 0.44}v2h${w * -0.44}zM${x} ${y}h${w}v1.500h${-w}z`;
    for (let line = y + 5; line < SHORE - 14; line += 12)
      for (let c = 0; c < 3; c++) windows.push([x + ((c + 0.5) * w) / 3 - 2, line, 4, 7.5]);
    doors.push([x + w / 2 - 2.5, SHORE - 11, 5, 11]);
  };
  for (let x = 0; x < 272; x += 24) house(x, 23.5);
  for (let x = 412; x < s.x1; x += 24) house(x, 23.5);
  for (let x = -24; x > s.x0 - 24; x -= 24) house(x, 23.5);
  const X = 336;
  const sail = (turn: number) => {
    const a = (turn * Math.PI) / 180;
    const along = (d: number, side: number) =>
      [
        X + d * Math.cos(a) - side * Math.sin(a),
        112 + d * Math.sin(a) + side * Math.cos(a),
      ] as const;
    return {
      spar: [X, 112, ...along(54, 0)] as const,
      cloth: [along(12, 0), along(53, 0), along(53, 10), along(12, 10)],
    };
  };
  const sails = [28, 118, 208, 298].map(sail);
  const reed = k.lit('#8a6242');
  const still =
    grove(s, s.x0, s.x1, 200, 9, k.far) +
    bodies.map((d, i) => path(tidy(d), brick[i]!)).join('') +
    path(tidy(trim), white) +
    boxes(windows, k.night ? k.window : white, k.night ? 0.9 : 1) +
    boxes(doors, k.tone('#1f4c57')) +
    grove(s, 276, 404, 204, 8, k.hill) +
    // the windmill
    poly(
      [
        [X - 22, 206],
        [X - 11, 122],
        [X + 11, 122],
        [X + 22, 206],
      ],
      reed,
    ) +
    path(`M${X - 13} 123Q${X - 10} 103 ${X} 101T${X + 13} 123Z`, k.tone('#4d3a30')) +
    boxes([[X - 27, 172, 54, 3.5]], white) +
    boxes(
      [
        [X - 3, 140, 6, 9],
        [X - 3, 156, 6, 9],
      ],
      k.window,
    ) +
    box(X - 5, 190, 10, 16, k.tone('#2f6b5c')) +
    sails.map((v) => poly(v.cloth, k.lit('#f6ead2'))).join('') +
    lines(
      sails.map((v) => v.spar),
      k.tone('#5a4030'),
      2,
    ) +
    dots([[X, 112, 3]], k.tone('#5a4030')) +
    water(s) +
    box(s.x0, SHORE - 1, s.x1 - s.x0, 3, k.tone('#b98f6a'));
  return { still, mover: { svg: cyclist(s, 176, SHORE + 1), from: [-116, 0] } };
};

export const prague: Scene = (s) => {
  const { k } = s;
  const stone = k.lit('#d9bf94');
  const roof = k.tone('#c9603c');
  const slate = k.tone('#566f78');
  const height = (x: number) => 44 * Math.exp(-(((x - 318) / 120) ** 2)) + 10;
  const still =
    hills(s, k.far, 30, 0.4) +
    land(s, k.hill, height) +
    // the castle around St Vitus
    boxes(
      [
        [226, 146, 60, 20],
        [352, 146, 56, 20],
      ],
      k.walls[1],
    ) +
    boxes(
      [
        [224, 141, 64, 6],
        [350, 141, 60, 6],
      ],
      roof,
    ) +
    boxes(
      [
        ...range(9).map((i) => [231 + i * 6, 151, 2.6, 5] as const),
        ...range(8).map((i) => [357 + i * 6, 151, 2.6, 5] as const),
      ],
      k.window,
    ) +
    boxes(
      [
        [288, 124, 62, 40],
        [290, 96, 11, 60],
        [304, 96, 11, 60],
        [334, 88, 14, 70],
      ],
      stone,
    ) +
    poly(
      [
        [312, 124],
        [318, 110],
        [350, 110],
        [352, 124],
      ],
      slate,
    ) +
    spires(
      [
        [295.5, 96, 6.5, 34],
        [309.5, 96, 6.5, 34],
        [326, 112, 3, 18],
      ],
      slate,
    ) +
    dome(341, 88, 8, 15, slate) +
    boxes([[339.5, 62, 3, 13]], slate) +
    spires([[341, 63, 2.5, 13]], slate) +
    boxes(
      [
        [294, 104, 3, 12],
        [308, 104, 3, 12],
        [338, 98, 6, 12],
      ],
      k.tone('#6d5a44'),
    ) +
    arches([[302.5, 158, 9, 22]], k.tone('#6d5a44')) +
    spires(
      range(5).map((i) => [320 + i * 7, 124, 1.8, 8]),
      stone,
    ) +
    buildings(s, {
      seed: 63,
      base: 200,
      w: [18, 30],
      h: [14, 28],
      roof: 'gable',
      roofs: [roof, k.tone('#b5502f')],
    }) +
    grove(s, s.x0, s.x1, 200, 5, k.hill) +
    water(s, 200) +
    // the Charles Bridge and its tower
    boxes([[s.x0, 194, s.x1 - s.x0, 7]], stone) +
    path(
      range(Math.ceil((s.x1 - s.x0) / 46))
        .map((i) => `M${s.x0 + i * 46} 200h46v16h-8q-2 -11 -15 -11t-15 11h-8z`)
        .join(''),
      stone,
    ) +
    boxes([[92, 142, 24, 60]], k.lit('#b3966c')) +
    spires(
      [
        [93, 142, 3, 11],
        [115, 142, 3, 11],
      ],
      slate,
    ) +
    poly(
      [
        [92, 142],
        [98, 122],
        [110, 122],
        [116, 142],
      ],
      slate,
    ) +
    arches([[104, 194, 11, 20]], k.tone('#6d5a44')) +
    boxes(
      [
        [98, 150, 3.5, 8],
        [106, 150, 3.5, 8],
      ],
      k.window,
    ) +
    boxes(
      [-120, -74, -28, 18, 64, 156, 202, 248, 294, 340, 386, 432].map((x) => [x, 187, 2.5, 7]),
      k.tone('#6d5a44'),
    );
  return { still, mover: { svg: birds(s, 188, 138), from: [-90, 10] } };
};

export const berlin: Scene = (s) => {
  const { k } = s;
  const steel = k.lit('#c3ced0');
  const shade = k.tone('#8fa2a6');
  const sand = k.lit('#ecd2a2');
  const dark = k.tone('#ad8653');
  const X = 338;
  const G = 170;
  const still =
    buildings(s, {
      seed: 71,
      w: [20, 36],
      h: [22, 50],
      roof: 'flat',
      walls: [k.far, k.far],
      windows: false,
    }) +
    // the TV tower
    poly(
      [
        [X - 6, 206],
        [X - 2.6, 104],
        [X + 2.6, 104],
        [X + 6, 206],
      ],
      steel,
    ) +
    dots([[X, 94, 13]], steel) +
    box(X - 13, 93, 26, 3, k.night ? k.window : k.tone('#5f7f8a')) +
    path(`M${X - 9} 85a13 13 0 0 1 18 0z`, shade) +
    boxes([[X - 2, 70, 4, 12]], shade) +
    boxes(
      [
        [X - 1, 60, 2, 11],
        [X - 1, 42, 2, 9],
      ],
      k.lit('#d9482b'),
    ) +
    boxes([[X - 1, 51, 2, 9]], k.walls[0]) +
    buildings(s, {
      seed: 72,
      w: [26, 40],
      h: [18, 32],
      roof: 'flat',
      gaps: [
        [G - 62, G + 62],
        [326, 350],
      ],
    }) +
    grove(s, G - 96, G - 50, 204, 9, k.hill) +
    grove(s, G + 52, G + 92, 204, 9, k.hill) +
    // the Brandenburg Gate
    boxes(
      [
        [G - 48, 158, 96, 10],
        [G - 50, 155, 100, 3.5],
        [G - 28, 148, 56, 8],
        [G - 48, 203, 96, 4],
      ],
      sand,
    ) +
    boxes(
      range(6).map((i) => [G - 46 + i * 17, 168, 7, 36]),
      sand,
    ) +
    boxes(
      range(5).map((i) => [G - 39 + i * 17, 168, 10, 35]),
      dark,
      0.45,
    ) +
    boxes(
      range(12).map((i) => [G - 44 + i * 7.6, 161, 3, 4]),
      dark,
    ) +
    path(
      `M${G - 14} 148v-4l4 -5l3 4v5zM${G - 5} 148v-4l4 -5l3 4v5zM${G + 6} 148v-9h8v9zM${G + 9} 139v-9l3 -2v11zM${G + 12} 130l5 -4l-1 6z`,
      k.lit(COPPER),
    ) +
    ground(s, k.tone('#cdbf9f'), SHORE);
  return { still, mover: { svg: tram(s, 82, SHORE + 1, '#f7c02f'), from: [-100, 0] } };
};

export const budapest: Scene = (s) => {
  const { k } = s;
  const stone = k.lit('#f0dcb8');
  const dark = k.tone('#a98257');
  const roof = k.lit('#a5503c');
  const X = 298;
  const bays = range(28).map((i) => X - 82 + i * 6);
  const still =
    hills(s, k.far, 40, 2.6) +
    // Buda Castle, across the river
    boxes([[20, 160, 96, 20]], k.walls[1]) +
    boxes([[18, 156, 100, 5]], k.tone(COPPER)) +
    dome(68, 158, 12, 20, k.tone(COPPER)) +
    boxes(
      range(12).map((i) => [26 + i * 7.5, 166, 3, 6]),
      k.window,
    ) +
    buildings(s, {
      seed: 81,
      w: [22, 36],
      h: [16, 30],
      roof: 'mansard',
      gaps: [[X - 92, X + 92]],
    }) +
    // Parliament
    boxes([[X - 84, 168, 168, 38]], stone) +
    boxes(
      [
        [X - 84, 162, 60, 7],
        [X + 24, 162, 60, 7],
      ],
      roof,
    ) +
    boxes(
      [
        [X - 26, 150, 52, 56],
        [X - 90, 154, 12, 52],
        [X + 78, 154, 12, 52],
      ],
      stone,
    ) +
    spires(
      [
        [X - 84, 154, 7, 22],
        [X + 84, 154, 7, 22],
        [X - 24, 150, 5, 30],
        [X + 24, 150, 5, 30],
        ...range(9).map((i) => [X - 78 + i * 7, 168, 1.5, 11] as const),
        ...range(9).map((i) => [X + 24 + i * 7, 168, 1.5, 11] as const),
      ],
      stone,
    ) +
    box(X - 15, 126, 30, 26, stone) +
    dome(X, 127, 17, 30, roof) +
    box(X - 3, 90, 6, 9, stone) +
    spires([[X, 91, 3.5, 24]], roof) +
    line(
      `M${X - 10} 120Q${X - 8} 106 ${X - 1} 99M${X + 10} 120Q${X + 8} 106 ${X + 1} 99`,
      k.lit(STONE_LIGHT),
      1,
    ) +
    boxes(
      [-10, -4, 2, 8].map((d) => [X + d, 132, 3, 13]),
      dark,
    ) +
    boxes(
      [...bays.map((x) => [x, 175, 3, 8] as const), ...bays.map((x) => [x, 189, 3, 10] as const)],
      k.night ? '#7a4f2c' : dark,
    ) +
    water(s) +
    box(s.x0, SHORE - 1, s.x1 - s.x0, 3, k.tone('#cbb48a'));
  return { still, mover: { svg: tram(s, 148, SHORE, '#f7c02f'), from: [-110, 0] } };
};

export const vienna: Scene = (s) => {
  const { k } = s;
  const stone = k.lit('#d8c19a');
  const dark = k.tone('#8b7050');
  const red = k.tone('#b0402f');
  const X = 340;
  const C = 82;
  const Y = 160;
  const rim = (i: number, r: number) =>
    [C + r * Math.cos((i * Math.PI) / 6), Y + r * Math.sin((i * Math.PI) / 6)] as const;
  // St Stephen's zigzag roof tiles
  const zigzag = (y: number, color: string) =>
    line(
      `M250 ${y}${range(9)
        .map((i) => `l5 ${i % 2 ? 6 : -6}l5 ${i % 2 ? -6 : 6}`)
        .join('')}`,
      color,
      2,
    );
  const still =
    hills(s, k.far, 32, 1.8) +
    // the Riesenrad
    lines(
      [
        [C, Y, C - 20, 206],
        [C, Y, C + 20, 206],
      ],
      red,
      3,
    ) +
    lines(
      range(12).map((i) => [C, Y, ...rim(i, 38)]),
      red,
      0.7,
    ) +
    line(dot(C, Y, 38) + dot(C, Y, 33), red, 1.4) +
    boxes(
      range(12).map((i) => {
        const [x, y] = rim(i, 40);
        return [x - 4, y - 3, 8, 6];
      }),
      red,
    ) +
    dots([[C, Y, 4]], red) +
    buildings(s, {
      seed: 91,
      w: [26, 38],
      h: [22, 34],
      roof: 'mansard',
      roofs: [k.tone(SLATE), k.tone('#7f9a8c')],
      gaps: [
        [C - 46, C + 46],
        [236, 372],
      ],
    }) +
    grove(s, C - 60, C + 58, 205, 7, k.hill) +
    // St Stephen's Cathedral
    boxes([[244, 164, 90, 44]], stone) +
    poly(
      [
        [242, 165],
        [254, 122],
        [328, 122],
        [334, 165],
      ],
      k.tone('#3f5a5f'),
    ) +
    zigzag(134, k.lit('#e2b64a')) +
    zigzag(146, k.lit('#f7e2bd')) +
    zigzag(158, k.lit('#6fb39a')) +
    boxes(
      [
        [240, 142, 9, 66],
        [X - 13, 128, 26, 80],
      ],
      stone,
    ) +
    spires([[244.5, 142, 6, 20]], stone) +
    poly(
      [
        [X - 11, 130],
        [X - 7, 96],
        [X + 7, 96],
        [X + 11, 130],
      ],
      stone,
    ) +
    spires(
      [
        [X, 98, 8, 56],
        [X - 12, 130, 3, 20],
        [X + 12, 130, 3, 20],
        [X - 8, 98, 2.5, 14],
        [X + 8, 98, 2.5, 14],
      ],
      stone,
    ) +
    lines(
      [
        [X - 3, 92, X, 58],
        [X + 3, 92, X, 58],
      ],
      dark,
      0.8,
    ) +
    arches(
      [
        [X, 124, 7, 20],
        [X, 160, 9, 24],
        [262, 200, 8, 24],
        [282, 200, 8, 24],
        [302, 200, 8, 24],
        [320, 200, 6, 24],
        [X, 208, 11, 22],
      ],
      dark,
    ) +
    ground(s, k.tone('#d9c7a3'), 207);
  return { still, mover: { svg: tram(s, 184, SHORE + 1, '#c8372d'), from: [-110, 0] } };
};

export const venice: Scene = (s) => {
  const { k } = s;
  const brick = k.lit('#c4694a');
  const white = k.lit('#fbeedb');
  const lead = k.tone('#9fb7ba');
  const X = 344;
  const gondola =
    path('M176 199q4 7 14 7h34q12 0 17 -13q-3 17 -17 19h-36q-13 -3 -12 -13z', '#10191b') +
    line('M226 204L238 175', k.tone('#7a4b2a'), 1.4) +
    dots([[227, 184, 3]], k.tone('#f0c7a0')) +
    path('M223 204l2 -17h5l2 17z', k.walls[0]) +
    box(222.5, 180.5, 9, 1.8, k.tone('#e8cf8d'));
  const post = (x: number) =>
    boxes([[x, 186, 3, 32]], k.tone('#5a4030')) +
    boxes(
      [
        [x, 189, 3, 4],
        [x, 197, 3, 4],
      ],
      k.tone('#f6ead2'),
    );
  const still =
    hills(s, k.far, 16, 0.3) +
    // Santa Maria della Salute
    dome(84, 158, 25, 34, lead) +
    box(81, 116, 6, 9, white) +
    spires([[84, 117, 4, 5]], lead) +
    dome(122, 166, 13, 19, lead) +
    boxes(
      [
        [58, 157, 52, 14],
        [50, 170, 86, 38],
        [110, 165, 24, 8],
      ],
      white,
    ) +
    spires([[84, 178, 18, 14]], k.walls[0]) +
    boxes(
      range(6).map((i) => [62 + i * 8, 160, 3, 8]),
      k.window,
    ) +
    arches(
      [
        [84, 206, 13, 24],
        [61, 206, 7, 16],
        [107, 206, 7, 16],
        [126, 206, 6, 14],
      ],
      k.tone('#a98257'),
    ) +
    buildings(s, {
      seed: 95,
      w: [18, 30],
      h: [22, 40],
      roof: 'hip',
      walls: ['#e79a78', '#f3c9a0', '#d9785a', '#f8e2c0'].map(k.tone),
      gaps: [
        [46, 140],
        [208, 370],
      ],
    }) +
    // the Doge's Palace
    box(210, 160, 116, 48, k.lit('#f3cdb6')) +
    box(208, 156, 120, 5, white) +
    box(210, 180, 116, 28, white) +
    spires(
      range(20).map((i) => [212.5 + i * 6, 156, 2, 5]),
      white,
    ) +
    arches(
      range(6).map((i) => [222 + i * 18.5, 176, 7, 12]),
      k.window,
    ) +
    arches(
      range(16).map((i) => [214.5 + i * 7.2, 192, 5, 9]),
      k.tone('#a98257'),
    ) +
    arches(
      range(9).map((i) => [217 + i * 12.8, 207, 9, 12]),
      k.tone('#a98257'),
    ) +
    // the Campanile
    box(X - 10, 100, 20, 108, brick) +
    boxes(
      [-5.5, -0.8, 4].map((d) => [X + d, 106, 1.6, 98]),
      k.tone('#a14f36'),
    ) +
    boxes(
      [
        [X - 12, 96, 24, 4],
        [X - 10, 84, 20, 13],
        [X - 12, 81, 24, 3.5],
      ],
      white,
    ) +
    arches(
      [-6, 0, 6].map((d) => [X + d, 96, 4, 10]),
      k.tone('#6d5a44'),
    ) +
    box(X - 9, 73, 18, 9, brick) +
    spires([[X, 73, 10, 28]], k.tone('#7fae9a')) +
    dots([[X, 44, 1.8]], k.lit('#f7c583')) +
    water(s) +
    box(s.x0, SHORE - 1, s.x1 - s.x0, 3, white) +
    // poles for the gondola
    [160, 252, 300, -40, -160].map(post).join('');
  return { still, mover: { svg: gondola, from: [-86, 0] } };
};

export const istanbul: Scene = (s) => {
  const { k } = s;
  const stone = k.lit('#ecd9b8');
  const lead = k.lit('#8fa9ad');
  const dark = k.tone('#8d7a62');
  const X = 306;
  const minaret = (x: number, top: number) =>
    boxes(
      [
        [x - 2.6, top + 20, 5.2, SHORE - top - 20],
        [x - 4.4, top + 38, 8.8, 2.5],
        [x - 4.4, top + 58, 8.8, 2.5],
      ],
      stone,
    ) + spires([[x, top + 20, 3.4, 22]], lead);
  const still =
    hills(s, k.far, 34, 3.1) +
    // the Galata Tower on its hill
    land(s, k.hill, (x) => 30 * Math.exp(-(((x - 70) / 90) ** 2))) +
    box(60, 138, 20, 46, k.lit('#d9bf94')) +
    box(58, 136, 24, 4, k.lit(STONE)) +
    spires([[70, 136, 11, 24]], k.tone('#566f78')) +
    boxes(
      [
        [64, 144, 3, 7],
        [72, 144, 3, 7],
        [68, 160, 3, 7],
      ],
      k.window,
    ) +
    buildings(s, { seed: 97, w: [16, 28], h: [14, 30], roof: 'hip', gaps: [[222, 392]] }) +
    minaret(238, 114) +
    minaret(374, 114) +
    minaret(271, 88) +
    minaret(341, 88) +
    // the Blue Mosque's domes, one on another
    boxes(
      [
        [242, 172, 128, 36],
        [262, 156, 88, 20],
        [280, 138, 52, 22],
      ],
      stone,
    ) +
    dome(X, 139, 27, 32, lead) +
    dome(274, 158, 15, 17, lead) +
    dome(338, 158, 15, 17, lead) +
    dome(252, 173, 10, 12, lead) +
    dome(360, 173, 10, 12, lead) +
    dome(X, 160, 20, 15, lead) +
    boxes([[X - 0.7, 98, 1.4, 10]], k.lit('#e2b64a')) +
    arches(
      [
        ...range(8).map((i) => [284.5 + i * 6.2, 146, 3, 6] as const),
        ...range(7).map((i) => [269 + i * 12.3, 172, 5, 9] as const),
        ...range(9).map((i) => [250 + i * 14, 206, 8, 20] as const),
      ],
      k.night ? k.window : dark,
    ) +
    grove(s, 224, 392, 207, 5, k.hill) +
    water(s);
  return { still, mover: { svg: ferry(s, 120, '#1f4c57', '#e2a13a'), from: [-96, 0] } };
};

export const dublin: Scene = (s) => {
  const { k } = s;
  const white = k.lit('#f7faf9');
  const stone = k.lit('#ddd5c2');
  const D = 118;
  // the pylon of the Samuel Beckett Bridge leans back like a harp
  const pylon = (t: number) => [350 - 62 * t + 58 * t * t, 194 - 136 * t] as const;
  const deck = 193;
  const still =
    hills(s, k.far, 26, 1.2) +
    buildings(s, {
      seed: 300,
      w: [17, 23],
      h: [28, 40],
      roof: 'flat',
      walls: ['#b8604a', '#a9523f', '#c97a5c', '#e3c9a0'].map(k.tone),
      gaps: [[56, 182]],
    }) +
    // the Custom House
    boxes(
      [
        [D - 58, 178, 116, 29],
        [D - 12, 154, 24, 26],
      ],
      stone,
    ) +
    poly(
      [
        [D - 20, 179],
        [D, 168],
        [D + 20, 179],
      ],
      k.lit('#efe8d8'),
    ) +
    boxes(
      [
        [D - 60, 176, 120, 3],
        ...[-17, -10, -3, 4, 11, 16].map((d) => [D + d, 180, 2, 26] as const),
      ],
      k.lit('#efe8d8'),
    ) +
    boxes(
      [...grid(D - 53, 184, 4, 2, 8.6, 11, 4, 6.5), ...grid(D + 24, 184, 4, 2, 8.6, 11, 4, 6.5)],
      k.window,
      0.85,
    ) +
    boxes([[D - 9, 143, 18, 12]], stone) +
    dome(D, 144, 11, 18, k.lit(COPPER)) +
    boxes([[D - 1.5, 119, 3, 9]], k.lit(COPPER)) +
    grove(s, s.x0, 54, 207, 6, k.hill) +
    water(s) +
    // the bridge
    lines(
      range(17).map((i) => {
        const [x, y] = pylon(0.34 + i * 0.041);
        return [x, y, 226 + i * 5.6, deck];
      }),
      white,
      0.8,
    ) +
    lines(
      [0.55, 0.75, 0.97].map((t, i) => [...pylon(t), 386 - i * 6, deck] as const),
      white,
      1.4,
    ) +
    line(
      `M${range(21)
        .map((i) =>
          pylon(i / 20)
            .map((v) => v.toFixed(1))
            .join(' '),
        )
        .join('L')}`,
      white,
      5,
    ) +
    boxes([[210, deck, s.x1 - 210, 5]], white) +
    boxes(
      [
        [340, deck + 4, 20, 14],
        [214, deck + 4, 8, 14],
      ],
      k.tone('#a9b8bb'),
    );
  return { still, mover: { svg: ferry(s, 116, '#2f6f5c', '#e2b64a'), from: [-100, 0] } };
};

export const munich: Scene = (s) => {
  const { k } = s;
  const brick = k.lit('#c9785a');
  const light = k.lit('#e3a384');
  const copper = k.lit(COPPER);
  const stone = k.lit('#d9ccb0');
  const T = 124;
  const tower = (x: number) =>
    boxes([[x - 11, 92, 22, 115]], brick) +
    boxes(
      [
        [x - 12, 90, 24, 3],
        [x - 11, 112, 22, 2],
        [x - 11, 134, 22, 2],
        [x - 11, 158, 22, 2],
      ],
      light,
    ) +
    path(
      `M${x - 11} 91Q${x - 14} 78 ${x - 6} 72Q${x - 2} 69 ${x - 1.5} 63H${x + 1.5}Q${x + 2} 69 ${x + 6} 72Q${x + 14} 78 ${x + 11} 91Z`,
      copper,
    ) +
    dots([[x, 61, 2.2]], k.lit('#e2b64a')) +
    box(x - 0.5, 52, 1, 8, k.lit('#e2b64a')) +
    dots([[x, 102, 5.5]], k.lit('#fbf6ea')) +
    clockHands(s, x, 102) +
    arches(
      [
        [x - 4, 131, 4, 13],
        [x + 4, 131, 4, 13],
        [x - 4, 155, 4, 14],
        [x + 4, 155, 4, 14],
        [x, 186, 6, 20],
      ],
      k.night ? k.window : k.tone('#6d3f30'),
    );
  const peaks = range(Math.ceil((s.x1 - s.x0) / 62) + 1).map(
    (i) => [s.x0 + i * 62, 134 + ((i * 17) % 23)] as const,
  );
  const still =
    // the Alps on a clear horizon
    poly(
      [
        [s.x0, SHORE],
        ...peaks.flatMap(
          ([x, y]) =>
            [
              [x, y],
              [x + 31, y + 22],
            ] as const,
        ),
        [s.x1, SHORE],
      ],
      k.far,
    ) +
    path(peaks.map(([x, y]) => `M${x} ${y}l-10 9l7 -1l4 4l6 -4l6 1z`).join(''), k.tone('#f4f8f7')) +
    buildings(s, {
      seed: 304,
      w: [20, 30],
      h: [22, 38],
      roof: 'gable',
      walls: ['#f3d093', '#f8e2c0', '#e9b8a0', '#dfe6d2'].map(k.tone),
      gaps: [
        [62, 188],
        [268, 376],
      ],
    }) +
    // the New Town Hall
    boxes(
      [
        [T - 58, 176, 116, 31],
        [T - 8, 142, 16, 40],
      ],
      stone,
    ) +
    spires(
      [[T, 143, 8, 24], ...[-54, -36, -18, 18, 36, 54].map((d) => [T + d, 177, 4, 13] as const)],
      stone,
    ) +
    boxes(
      [
        [T - 60, 174, 120, 2.6],
        [T - 10, 141, 20, 2.4],
      ],
      k.lit('#efe6d0'),
    ) +
    dots([[T, 151, 4]], k.lit('#fbf6ea')) +
    arches(
      [
        ...range(12).map((i) => [T - 52 + i * 9.45, 205, 6, 11] as const),
        ...range(12).map((i) => [T - 52 + i * 9.45, 189, 4, 9] as const),
        [T, 172, 6, 13] as const,
      ],
      k.night ? k.window : k.tone('#8f7f62'),
    ) +
    // the Frauenkirche
    boxes([[318, 156, 56, 51]], brick) +
    poly(
      [
        [314, 158],
        [326, 128],
        [376, 128],
        [376, 158],
      ],
      k.lit('#b5482f'),
    ) +
    arches(
      [
        [350, 200, 6, 32],
        [364, 200, 6, 32],
      ],
      k.night ? k.window : k.tone('#6d3f30'),
    ) +
    boxes([[284, 144, 40, 63]], brick) +
    arches([[304, 207, 10, 24]], k.tone('#6d3f30')) +
    tower(283) +
    tower(325) +
    grove(s, s.x0, 62, 207, 7, k.hill) +
    grove(s, 192, 268, 207, 6, k.hill) +
    ground(s, k.tone('#b8b5a4'), 206);
  return { still, mover: { svg: tram(s, 196, SHORE + 2, '#2f6fa8'), from: [-110, 0] } };
};
