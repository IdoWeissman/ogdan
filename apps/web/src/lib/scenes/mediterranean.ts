import {
  arches,
  birds,
  box,
  boxes,
  buildings,
  camel,
  car,
  dome,
  dots,
  grid,
  grove,
  ground,
  hills,
  land,
  line,
  lines,
  merlons,
  palm,
  path,
  poly,
  range,
  sailboat,
  sea,
  shallows,
  SHORE,
  spires,
  tram,
  water,
  type Scene,
  type Stage,
} from './draw';

/** A cypress standing on `y`. */
const cypress = (s: Stage, x: number, y: number, h: number) =>
  path(
    `M${x} ${y}q${-h * 0.17} ${-h * 0.3} 0 ${-h}q${h * 0.17} ${h * 0.7} 0 ${h}z`,
    s.k.tone('#2f7a66'),
  );

export const milan: Scene = (s) => {
  const { k } = s;
  const marble = k.lit('#f9efe4');
  const rose = k.lit('#ecd3c4');
  const shade = k.tone('#a48f84');
  const X = 326;
  // the front of the cathedral climbs in steps to the middle
  const bays = [
    [-50, 144],
    [-32, 128],
    [-14, 108],
    [14, 108],
    [32, 128],
    [50, 144],
  ] as const;
  const still =
    buildings(s, {
      seed: 270,
      w: [16, 28],
      h: [20, 48],
      roof: 'flat',
      walls: [k.far, k.far],
      windows: false,
    }) +
    // the glass tower with its spire, and the Velasca
    path('M92 206V136Q104 126 116 130V206Z', k.lit('#8fb8c6')) +
    spires([[112, 132, 3, 19]], k.lit('#c3ced2')) +
    boxes(
      range(8).map((i) => [94, 141 + i * 8, 20, 1.8]),
      k.window,
      0.75,
    ) +
    path('M168 206V166L162 160V136H192V160L186 166V206Z', k.lit('#d9a98c')) +
    boxes(
      [...grid(165, 140, 4, 3, 6.6, 6.5, 3, 4), ...grid(171, 170, 2, 4, 7, 8, 3, 4.5)],
      k.window,
      0.85,
    ) +
    buildings(s, {
      seed: 271,
      w: [18, 28],
      h: [18, 34],
      roof: 'hip',
      walls: ['#f3d5a0', '#eec098', '#f8e2c0', '#e6b08c'].map(k.tone),
      gaps: [[260, 390]],
    }) +
    // the Duomo
    poly(
      [
        [X - 58, 208],
        [X - 58, 152],
        [X, 98],
        [X + 58, 152],
        [X + 58, 208],
      ],
      marble,
    ) +
    poly(
      [
        [X - 58, 156],
        [X, 102],
        [X + 58, 156],
        [X + 58, 160],
        [X, 107],
        [X - 58, 160],
      ],
      rose,
    ) +
    boxes(
      [-58, -41, -23, -6, 3, 20, 38, 55].map((d) => [
        X + d,
        98 + Math.abs(d) * 0.8,
        3.4,
        110 - Math.abs(d) * 0.8,
      ]),
      rose,
    ) +
    spires(
      [
        ...[-56, -39, -21, 22, 40, 57].map(
          (d) => [X + d, 101 + Math.abs(d) * 0.8, 2.6, 24] as const,
        ),
        ...bays.map(([d, y]) => [X + d, y + 2, 1.8, 15] as const),
        [X - 5, 104, 2.6, 26] as const,
        [X + 5, 104, 2.6, 26] as const,
      ],
      marble,
    ) +
    // the Madonnina above the crossing
    boxes([[X - 4, 74, 8, 28]], rose) +
    spires([[X, 76, 4.5, 26]], marble) +
    dots([[X, 49, 2]], k.lit('#e2b64a')) +
    arches(
      [
        [X, 208, 13, 32],
        [X - 31, 208, 9, 23],
        [X + 31, 208, 9, 23],
        [X - 49, 208, 8, 19],
        [X + 49, 208, 8, 19],
      ],
      shade,
    ) +
    arches(
      [
        [X, 164, 10, 30],
        [X - 31, 170, 7, 20],
        [X + 31, 170, 7, 20],
        [X - 49, 176, 6, 14],
        [X + 49, 176, 6, 14],
      ],
      k.night ? k.window : shade,
    ) +
    ground(s, k.tone('#b9ada0'), 206);
  return { still, mover: { svg: tram(s, 184, SHORE + 2, '#f2b632'), from: [-110, 0] } };
};

export const madrid: Scene = (s) => {
  const { k } = s;
  const stone = k.lit('#f3e6cf');
  const pale = k.lit('#fffaf0');
  const slate = k.lit('#4a5f68');
  const gold = k.lit('#e2b64a');
  const shade = k.tone('#9c8a72');
  const X = 322;
  const A = 122;
  const still =
    // the four towers far behind
    boxes(
      [
        [196, 132, 9, 74],
        [210, 122, 9, 84],
        [224, 126, 9, 80],
        [238, 118, 9, 88],
      ],
      k.far,
    ) +
    buildings(s, {
      seed: 274,
      w: [20, 32],
      h: [22, 48],
      roof: 'mansard',
      walls: ['#f3d5a0', '#f8e2c0', '#eec8a8', '#fff3df'].map(k.tone),
      gaps: [
        [56, 190],
        [268, 380],
      ],
    }) +
    grove(s, 40, 200, 196, 9, k.tone('#4f9484')) +
    // the Puerta de Alcalá
    boxes(
      [
        [A - 52, 172, 104, 35],
        [A - 17, 158, 34, 16],
      ],
      k.lit('#e3d3b8'),
    ) +
    poly(
      [
        [A - 19, 159],
        [A, 150],
        [A + 19, 159],
      ],
      k.lit('#e3d3b8'),
    ) +
    boxes(
      [
        [A - 54, 170, 108, 3.4],
        [A - 19, 157, 38, 2.6],
      ],
      pale,
    ) +
    arches(
      [
        [A, 207, 12, 28],
        [A - 21, 207, 12, 28],
        [A + 21, 207, 12, 28],
      ],
      k.sky[1],
    ) +
    boxes(
      [
        [A - 45, 186, 10, 21],
        [A + 35, 186, 10, 21],
      ],
      k.sky[1],
    ) +
    // the Metropolis building on its corner
    boxes(
      [
        [X - 46, 146, 92, 62],
        [X - 18, 112, 36, 96],
      ],
      stone,
    ) +
    boxes(
      [
        [X - 48, 144, 96, 3.4],
        [X - 20, 110, 40, 3.6],
        [X - 48, 182, 96, 2.6],
        [X - 20, 138, 40, 2.4],
      ],
      pale,
    ) +
    path(`M${X - 46} 144l5 -12h18v12zM${X + 46} 144l-5 -12h-18v12z`, slate) +
    boxes(
      [-15, -8.5, 6, 12.5].map((d) => [X + d, 114, 2.6, 24]),
      pale,
    ) +
    boxes(
      [
        ...grid(X - 41, 152, 2, 4, 10, 13.5, 5, 8),
        ...grid(X + 26, 152, 2, 4, 10, 13.5, 5, 8),
        ...grid(X - 12, 142, 3, 5, 9.6, 13, 4.6, 8),
      ],
      k.window,
    ) +
    arches([[X, 137, 9, 20]], k.night ? k.window : shade) +
    dome(X, 110, 18, 30, slate) +
    lines(
      [
        [X - 9, 109, X - 5, 86],
        [X, 109, X, 82],
        [X + 9, 109, X + 5, 86],
      ],
      gold,
      1.6,
    ) +
    boxes([[X - 4, 72, 8, 9]], pale) +
    // the winged figure on top
    path(
      `M${X - 1.6} 72V58h3.2v14zM${X} 64q-8 -3 -11 -13q8 1 11 9q3 -8 11 -9q-3 10 -11 13z`,
      gold,
    ) +
    dots([[X, 55.5, 2]], gold) +
    ground(s, k.tone('#aeb0a6'), 206);
  return { still, mover: { svg: car(s, 200, 210, '#ffffff'), from: [-120, 0] } };
};

export const florence: Scene = (s) => {
  const { k } = s;
  const tile = k.lit('#c9583a');
  const rib = k.lit('#fbf1e0');
  const marble = k.lit('#f6ead6');
  const green = k.lit('#8fae9c');
  const shade = k.tone('#8a6f58');
  const X = 340;
  const B = 283;
  const P = 118;
  const still =
    hills(s, k.far, 48, 1.7) +
    land(s, k.hill, (x) => 26 + 10 * Math.sin(x / 55 + 1)) +
    [30, 48, 214, 236, -60, 470].map((x, i) => cypress(s, x, 192, 26 + (i % 3) * 5)).join('') +
    buildings(s, {
      seed: 278,
      w: [18, 28],
      h: [18, 36],
      roof: 'hip',
      walls: ['#f3d093', '#eec098', '#f8e2c0', '#e6b57c'].map(k.tone),
      gaps: [[270, 396]],
    }) +
    // the nave, and the cathedral's dome with its white ribs
    boxes(
      [
        [288, 164, 96, 43],
        [X - 34, 142, 68, 65],
      ],
      marble,
    ) +
    poly(
      [
        [288, 165],
        [294, 154],
        [X - 36, 154],
        [X - 36, 165],
      ],
      tile,
    ) +
    path(`M${X - 32} 142Q${X - 33} 100 ${X - 5} 80H${X + 5}Q${X + 33} 100 ${X + 32} 142Z`, tile) +
    line(
      `M${X - 31} 142Q${X - 32} 100 ${X - 5} 80M${X - 13} 142Q${X - 13} 104 ${X - 2} 80M${X + 13} 142Q${X + 13} 104 ${X + 2} 80M${X + 31} 142Q${X + 32} 100 ${X + 5} 80`,
      rib,
      1.8,
    ) +
    boxes(
      [
        [X - 5, 68, 10, 13],
        [X - 7, 79, 14, 3],
      ],
      rib,
    ) +
    spires([[X, 68, 5.5, 11]], tile) +
    dots([[X, 56, 2]], k.lit('#e2b64a')) +
    boxes(
      [
        [X - 36, 141, 72, 4],
        [X - 36, 160, 72, 3],
        [288, 163, 60, 2.6],
        [288, 184, 96, 2],
      ],
      green,
    ) +
    dots(
      [
        [X - 20, 152, 4],
        [X, 152, 4],
        [X + 20, 152, 4],
      ],
      shade,
    ) +
    arches(
      [
        [X - 18, 204, 8, 26],
        [X + 18, 204, 8, 26],
        [X, 204, 10, 30],
      ],
      shade,
    ) +
    // Giotto's bell tower
    box(B - 9, 88, 18, 119, marble) +
    boxes(
      [
        [B - 11, 85, 22, 5],
        [B - 9, 112, 18, 2.4],
        [B - 9, 138, 18, 2.4],
        [B - 9, 162, 18, 2.4],
        [B - 9, 184, 18, 2.4],
      ],
      green,
    ) +
    arches(
      [
        [B, 110, 8, 18],
        [B - 3.6, 134, 4, 14],
        [B + 3.6, 134, 4, 14],
        [B - 3.6, 158, 4, 13],
        [B + 3.6, 158, 4, 13],
      ],
      shade,
    ) +
    water(s) +
    // the Ponte Vecchio and its shops
    boxes([[P - 64, 184, 128, 13]], k.tone('#d9a96a')) +
    boxes(
      [
        [P - 60, 174, 24, 14],
        [P - 34, 170, 26, 18],
        [P + 10, 172, 24, 16],
        [P + 36, 175, 24, 13],
      ],
      k.tone('#f0c070'),
    ) +
    path(
      [
        [P - 62, 174, 28],
        [P - 36, 170, 30],
        [P + 8, 172, 28],
        [P + 34, 175, 28],
      ]
        .map(([x, y, w]) => `M${x} ${y}l4 -5h${w! - 8}l4 5z`)
        .join(''),
      k.roofs[0],
    ) +
    boxes(
      [
        ...grid(P - 56, 178, 3, 1, 7, 0, 3.4, 5),
        ...grid(P - 30, 175, 3, 1, 7.5, 0, 3.4, 6),
        ...grid(P + 14, 177, 3, 1, 7, 0, 3.4, 5),
        ...grid(P + 40, 179, 3, 1, 7, 0, 3.4, 5),
      ],
      k.window,
    ) +
    arches([[P, 190, 9, 12]], k.sky[1]) +
    path(
      [-64, -21, 22].map((d) => `M${P + d} 196h42v14h-5q-2 -11 -16 -11t-16 11h-5z`).join(''),
      k.tone('#c08f58'),
    );
  return { still, mover: { svg: birds(s, 200, 134), from: [-90, 10] } };
};

export const antalya: Scene = (s) => {
  const { k } = s;
  const brick = k.lit('#c4694a');
  const stone = k.lit('#ecd9b8');
  const cliff = k.tone('#d9b98a');
  const shade = k.tone('#8a6a4a');
  const X = 330;
  const snow = k.tone('#f4f8f7');
  const still =
    // the Taurus mountains across the bay
    path(
      `M${s.x0} 200V150L-620 158L-540 134L-470 154L-390 126L-310 156L-240 136L-200 150L-150 134L-90 156L-20 128L30 150L84 122L128 146L170 130L232 156L300 128L360 152L430 120L520 158L640 130L730 160L810 136L900 162L${s.x1} 164V200Z`,
      k.far,
    ) +
    path(
      'M-20 128l-10 9l8 -1l5 4l7 -4zM84 122l-12 9l9 -2l5 5l7 -4l6 1zM170 130l-9 7l8 -1l6 3l5 -2zM430 120l-12 9l9 -1l6 4l9 -3z',
      snow,
    ) +
    sea(s, k.tone('#2f9fb0'), 186) +
    // the old town on its cliff
    path(`M196 208Q206 178 226 174L252 166H${s.x1}V208Z`, cliff) +
    line('M214 186Q240 182 262 188M240 198Q280 188 318 198M330 184Q360 178 392 186', shade, 1.1) +
    buildings(s, {
      seed: 282,
      base: 172,
      w: [16, 24],
      h: [12, 22],
      roof: 'hip',
      gaps: [
        [s.x0, 238],
        [302, 364],
      ],
    }) +
    // the Yivli Minare, a fluted brick minaret
    boxes([[X - 11, 142, 22, 30]], stone) +
    boxes([[X - 7, 78, 14, 66]], brick) +
    lines(
      [-4.5, 0, 4.5].map((d) => [X + d, 80, X + d, 142]),
      k.lit('#e09070'),
      1.6,
    ) +
    boxes(
      [
        [X - 11, 74, 22, 5],
        [X - 9, 71, 18, 3.5],
      ],
      stone,
    ) +
    boxes([[X - 4.5, 56, 9, 16]], brick) +
    spires([[X, 57, 6, 15]], k.lit('#5f7f8a')) +
    boxes([[X + 12, 154, 36, 18]], stone) +
    dome(X + 22, 155, 9, 10, k.lit('#c98a6a')) +
    dome(X + 39, 155, 9, 10, k.lit('#c98a6a')) +
    // Hadrian's Gate in the wall below
    boxes([[258, 180, 60, 27]], stone) +
    boxes([[255, 177, 66, 4]], k.lit('#fbf1dc')) +
    arches(
      [
        [270, 207, 11, 21],
        [288, 207, 11, 21],
        [306, 207, 11, 21],
      ],
      shade,
    ) +
    grove(s, 326, s.x1, 206, 6, k.hill) +
    sailboat(s, 34, 194, 0.8) +
    box(196, SHORE - 1, s.x1 - 196, 3, stone) +
    water(s);
  return { still, mover: { svg: sailboat(s, 146, SHORE - 3, 1.5), from: [-90, 0] } };
};

export const cairo: Scene = (s) => {
  const { k } = s;
  const lightSide = k.lit('#f0cf94');
  const darkSide = k.lit('#cf9f62');
  const pale = k.lit('#fbeecb');
  const sand = k.tone('#ecca92');
  const X = 304;
  const pyramid = (x: number, y: number, w: number) =>
    poly(
      [
        [x - w, 204],
        [x, y],
        [x + w * 0.3, 204],
      ],
      lightSide,
    ) +
    poly(
      [
        [x, y],
        [x + w * 0.3, 204],
        [x + w, 204],
      ],
      darkSide,
    ) +
    line(
      range(5)
        .map((i) => {
          const t = 0.3 + i * 0.14;
          const h = (204 - y) * t;
          return `M${(x - w * t + 1).toFixed(1)} ${(y + h).toFixed(1)}H${(x + w * 0.3 * t).toFixed(1)}`;
        })
        .join(''),
      darkSide,
      0.8,
    );
  const S = 128;
  const still =
    buildings(s, {
      seed: 286,
      base: 196,
      w: [12, 22],
      h: [10, 26],
      roof: 'flat',
      walls: [k.far, k.far],
      windows: false,
    }) +
    land(s, k.tone('#e0b878'), (x) => 14 + 5 * Math.sin(x / 70)) +
    pyramid(208, 128, 66) +
    pyramid(X, 80, 84) +
    // the casing that is left on the top
    poly(
      [
        [X, 80],
        [X - 12.2, 98],
        [X - 7, 95],
        [X - 2, 100],
        [X + 3.7, 98],
      ],
      pale,
    ) +
    poly(
      [
        [X, 80],
        [X + 3.7, 98],
        [X + 8, 95],
        [X + 12.2, 98],
      ],
      k.lit('#dcb87c'),
    ) +
    pyramid(-150, 130, 80) +
    pyramid(560, 118, 90) +
    land(s, sand, (x) => 4 + 4 * Math.sin(x / 62 + 1)) +
    // the Sphinx
    path(
      `M${S - 46} 206v-14q2 -9 14 -10h38l2 -4l-6 -2l-4 -16q0 -12 14 -13q14 1 14 13l-3 16l-5 3v14l22 2q6 1 6 11z`,
      k.lit('#d9ac6c'),
    ) +
    path(`M${S + 7} 158q1 -6 7 -6q6 0 7 6l-2 11q-5 5 -10 0z`, k.lit('#edc88c')) +
    boxes(
      [
        [S + 9.5, 159, 3, 1.4],
        [S + 15.5, 159, 3, 1.4],
        [S + 11.5, 167, 5, 1.2],
      ],
      k.tone('#7a5532'),
    ) +
    palm(s, 44, 48) +
    palm(s, 62, 36) +
    palm(s, -60, 50) +
    palm(s, 420, 50) +
    ground(s, sand, 206);
  return {
    still,
    mover: { svg: path(camel(206, 209) + camel(238, 209), k.tone('#5b2f22')), from: [-120, 0] },
  };
};

export const jerusalem: Scene = (s) => {
  const { k } = s;
  const stone = k.lit('#ecd2a0');
  const pale = k.lit('#f8e8c6');
  const deep = k.lit('#d3b27c');
  const gold = k.lit('#e8b23c');
  const shade = k.tone('#8f6f48');
  const X = 336;
  const D = 142;
  const walls = [k.walls[1], k.tone('#f3e0b8'), k.tone('#ecd2a2'), k.walls[0]];
  const still =
    hills(s, k.tone('#b9c4a0'), 42, 2.7) +
    buildings(s, {
      seed: 290,
      base: 188,
      w: [16, 26],
      h: [12, 28],
      roof: 'flat',
      walls,
      gaps: [[104, 182]],
    }) +
    [40, 70, 214, 246, -90, 470]
      .map(
        (x, i) =>
          dome(x, 172 - (i % 2) * 4, 9, 9, pale) + box(x - 9, 171 - (i % 2) * 4, 18, 22, pale),
      )
      .join('') +
    // the golden dome in the skyline
    boxes([[D - 34, 166, 68, 26]], k.lit('#5f97a8')) +
    boxes(
      [
        [D - 34, 164, 68, 3],
        [D - 34, 180, 68, 2],
      ],
      pale,
    ) +
    arches(
      [-26, -13, 0, 13, 26].map((d) => [D + d, 180, 7, 11]),
      pale,
    ) +
    boxes([[D - 18, 152, 36, 13]], k.lit('#3f8296')) +
    dome(D, 153, 20, 26, gold) +
    path(`M${D - 12} 151Q${D - 14} 138 ${D - 3} 130Q${D - 9} 140 ${D - 8} 151Z`, k.lit('#f8d98a')) +
    boxes([[D - 0.6, 120, 1.2, 8]], gold) +
    [24, 92, 196, 262, -30, -160, 430]
      .map((x, i) => cypress(s, x, 194, 30 + (i % 3) * 6))
      .join('') +
    // the city wall
    boxes([[s.x0, 186, s.x1 - s.x0, 22], ...merlons(s.x0, s.x1, 186)], stone) +
    boxes(
      range(Math.ceil((s.x1 - s.x0) / 46)).map((i) => [s.x0 + i * 46, 194 + (i % 2) * 5, 16, 1.4]),
      deep,
    ) +
    // the Tower of David
    boxes(
      [
        [X - 56, 148, 34, 60],
        ...merlons(X - 57, X - 20, 148),
        [X + 14, 156, 40, 52],
        ...merlons(X + 13, X + 55, 156),
        [X - 24, 166, 40, 42],
        ...merlons(X - 25, X + 17, 166),
      ],
      pale,
    ) +
    boxes(
      [
        [X - 60, 206, 30, 2],
        [X - 56, 168, 34, 2],
        [X + 14, 176, 40, 2],
      ],
      deep,
    ) +
    path(`M${X - 9} 168L${X - 7} 94H${X + 7}L${X + 9} 168Z`, stone) +
    boxes(
      [
        [X - 10, 90, 20, 5],
        [X - 9, 122, 18, 2.4],
        [X - 5, 74, 10, 17],
      ],
      pale,
    ) +
    dome(X, 75, 6, 10, k.lit('#8fa9ad')) +
    boxes([[X - 0.5, 58, 1, 8]], shade) +
    arches(
      [
        [X - 39, 184, 6, 12],
        [X + 34, 186, 6, 11],
        [X, 116, 5, 12],
        [X, 146, 5, 12],
        [X, 88, 4, 9],
      ],
      k.night ? k.window : shade,
    ) +
    arches([[X - 4, 207, 15, 27]], shade) +
    grove(s, s.x0, 262, 208, 5, k.tone('#7f9c6c')) +
    ground(s, k.tone('#d9c294'), 207);
  return { still, mover: { svg: birds(s, 206, 132), from: [-90, 10] } };
};

export const telAviv: Scene = (s) => {
  const { k } = s;
  const glass = k.lit('#a9cbd6');
  const pale = k.lit('#e3eef0');
  const white = k.lit('#ffffff');
  const stone = k.lit('#ecd2a0');
  const shade = k.tone('#8f6f48');
  const still =
    buildings(s, {
      seed: 294,
      base: 184,
      w: [14, 24],
      h: [22, 46],
      roof: 'flat',
      walls: [k.far, k.far],
      windows: false,
      gaps: [[s.x0, 96]],
    }) +
    // the three Azrieli towers: round, triangular and square
    box(278, 92, 26, 96, pale) +
    boxes(grid(281, 97, 3, 11, 7.4, 7.8, 5, 4.6), k.window, 0.8) +
    boxes([[312, 64, 30, 124]], glass) +
    path('M312 65Q327 58 342 65Z', white) +
    boxes([[312, 64, 7, 124]], k.lit('#c9dfe6')) +
    boxes(
      range(15).map((i) => [312, 70 + i * 7.6, 30, 2.4]),
      k.night ? k.window : white,
      0.8,
    ) +
    poly(
      [
        [350, 188],
        [350, 80],
        [378, 74],
        [378, 188],
      ],
      k.lit('#8fb5c4'),
    ) +
    poly(
      [
        [350, 188],
        [350, 80],
        [360, 78],
        [360, 188],
      ],
      k.lit('#b9d3dc'),
    ) +
    boxes(
      range(12).map((i) => [351, 86 + i * 8, 26, 2]),
      k.window,
      0.7,
    ) +
    // white houses with long balconies along the beach
    buildings(s, {
      seed: 295,
      base: 192,
      w: [24, 36],
      h: [16, 30],
      roof: 'flat',
      walls: [white, k.walls[0], k.tone('#fbf3e2'), white],
      gaps: [[s.x0, 104]],
    }) +
    // old Jaffa on its hill, with the church's tower
    land(
      s,
      k.tone('#cdb283'),
      (x) => 18 + 24 * Math.exp(-(((x - 36) / 52) ** 2)) + 20 * Math.exp(-(((x + 150) / 90) ** 2)),
    ) +
    boxes(
      [
        [14, 152, 24, 20],
        [38, 160, 22, 20],
        [-8, 158, 22, 18],
        [60, 168, 20, 16],
        [80, 176, 18, 12],
        [2, 170, 26, 14],
        [30, 174, 26, 12],
      ],
      stone,
    ) +
    boxes(
      [
        [20, 134, 11, 40],
        [18, 146, 15, 2.4],
      ],
      k.lit('#dba67c'),
    ) +
    dome(25.5, 134, 6, 9, k.lit('#c98a6a')) +
    arches(
      [
        [25.5, 145, 4.5, 8],
        [46, 178, 5, 9],
        [4, 174, 5, 9],
        [70, 184, 5, 8],
        [38, 185, 5, 8],
        [14, 184, 5, 8],
      ],
      k.night ? k.window : shade,
    ) +
    dome(48, 160, 8, 8, stone) +
    palm(s, 126, 34, 200) +
    palm(s, 172, 40, 200) +
    palm(s, 246, 42, 200) +
    palm(s, 416, 40, 200) +
    palm(s, 470, 44, 200) +
    land(s, k.tone('#f6d9a6'), (x) => 12 + 3 * Math.sin(x / 44)) +
    // parasols, closed when nobody sits under them
    [206, 226, 300, 322, 344]
      .map(
        (x, i) =>
          line(`M${x} 203v-12`, white, 1.3) +
          (k.wet || k.snow
            ? spires([[x, 202, 2.2, 12]], k.lit('#d2683f'))
            : path(`M${x - 8} 193q8 -9 16 0z`, k.lit(i % 2 ? '#006d78' : '#d2683f'))),
      )
      .join('') +
    shallows(s, k.tone('#a9dfdc'), (x) => 1 + 2 * Math.sin(x / 40)) +
    water(s, 208);
  return { still, mover: { svg: sailboat(s, 140, SHORE - 2, 1.4), from: [-90, 0] } };
};
