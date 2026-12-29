import {
  arches,
  balloonFlight,
  birds,
  box,
  boxes,
  buildings,
  dome,
  dots,
  ferry,
  grove,
  ground,
  hills,
  land,
  line,
  lines,
  pagoda,
  path,
  poly,
  random,
  range,
  sailboat,
  sea,
  shallows,
  SHORE,
  spires,
  water,
  type Scene,
  type Stage,
} from './draw';

export const newYork: Scene = (s) => {
  const { k } = s;
  const steel = k.tone('#7d9aa3');
  const green = k.lit('#6fbfa8');
  const deep = k.tone('#3f8f7c');
  const X = 336;
  const crown = range(7).map((i) => {
    const a = Math.PI * (1 + (i + 0.5) / 7);
    return [
      X + 1 + 5 * Math.cos(a),
      94 + 4 * Math.sin(a),
      X + 1 + 12 * Math.cos(a),
      94 + 11 * Math.sin(a),
    ] as const;
  });
  const still =
    buildings(s, {
      seed: 21,
      w: [14, 28],
      h: [26, 56],
      roof: 'flat',
      walls: [k.far, k.far],
      windows: false,
      gaps: [[284, 400]],
    }) +
    buildings(s, {
      seed: 22,
      w: [18, 26],
      h: [26, 62],
      roof: 'flat',
      gaps: [
        [78, 116],
        [156, 180],
        [268, 400],
      ],
    }) +
    // the Empire State Building and the Chrysler
    boxes(
      [
        [80, 158, 34, 48],
        [84, 138, 26, 68],
        [88, 126, 18, 80],
        [92, 118, 10, 10],
      ],
      k.walls[1],
    ) +
    boxes(
      range(9).flatMap((i) => [90, 95, 100].map((x) => [x, 132 + i * 8, 2.4, 4.5] as const)),
      k.window,
      0.9,
    ) +
    poly(
      [
        [94, 118],
        [96, 114],
        [98, 114],
        [100, 118],
      ],
      steel,
    ) +
    box(96.5, 112, 1, 3, steel) +
    box(158, 146, 20, 60, k.walls[0]) +
    path('M158 147Q159 132 168 112Q177 132 178 147Z', steel) +
    line(
      'M161 144Q168 132 175 144M162.800 136Q168 125 173.200 136M164.600 128Q168 119 171.400 128',
      k.walls[0],
      1,
    ) +
    boxes(
      range(7).flatMap((i) => [161, 167, 173].map((x) => [x, 152 + i * 7.5, 2.4, 4] as const)),
      k.window,
      0.9,
    ) +
    water(s) +
    // the Statue of Liberty holds the torch in her right hand, in Hebrew too
    s.asBuilt(
      X,
      path('M284 216Q300 204 336 204T388 216Z', k.hill) +
        poly(
          [
            [X - 25, 208],
            [X - 20, 196],
            [X + 20, 196],
            [X + 25, 208],
          ],
          k.tone('#a9774b'),
        ) +
        poly(
          [
            [X - 14, 197],
            [X - 11, 160],
            [X + 11, 160],
            [X + 14, 197],
          ],
          k.lit('#e6c391'),
        ) +
        boxes(
          [
            [X - 13, 157, 26, 4.5],
            [X - 12.5, 176, 25, 2],
          ],
          k.lit('#f7e2bd'),
        ) +
        box(X - 4, 164, 8, 10, k.tone('#a9774b')) +
        path(
          `M${X - 12} 157Q${X - 10} 128 ${X - 7.5} 113Q${X - 6} 105 ${X - 1} 104H${X + 3}Q${X + 8} 106 ${X + 8.5} 114Q${X + 10} 134 ${X + 12} 157Z`,
          green,
        ) +
        line(
          `M${X - 6} 154Q${X - 4} 132 ${X + 3} 117M${X} 155Q${X + 1} 138 ${X + 6} 124M${X + 6} 155Q${X + 6} 146 ${X + 8} 138`,
          deep,
          1.3,
        ) +
        path(
          `M${X - 7.5} 113Q${X - 13} 98 ${X - 13.5} 82L${X - 9.5} 81Q${X - 7} 95 ${X} 106Z`,
          green,
        ) +
        boxes(
          [
            [X - 15.5, 78.5, 8, 3],
            [X - 13, 73, 3, 6],
          ],
          deep,
        ) +
        path(
          `M${X - 15} 73Q${X - 15} 67 ${X - 11} 62Q${X - 7} 67 ${X - 8} 73Z`,
          k.night ? '#fff0c9' : '#f7c583',
        ) +
        path(`M${X + 7} 109Q${X + 14} 114 ${X + 12} 126L${X + 5} 126Z`, green) +
        poly(
          [
            [X + 10, 110],
            [X + 18, 112],
            [X + 14, 130],
            [X + 6, 128],
          ],
          deep,
        ) +
        dots([[X + 1, 98.5, 5]], green) +
        box(X - 4.5, 93, 11, 2.8, deep) +
        lines(crown, deep, 1.3),
    );
  return { still, mover: { svg: ferry(s, 176, '#d9702f', '#d9702f'), from: [-110, 0] } };
};

const shinkansen = (s: Stage, x: number, y: number) =>
  path(`M${x} ${y}v-11h92q10 1 18 8q2 3 -4 3z`, s.k.night ? '#dfe9ea' : s.k.tone('#ffffff')) +
  box(x, y - 4, 102, 1.6, s.k.tone('#1f5fa8')) +
  boxes(
    range(13).map((i) => [x + 4 + i * 6.6, y - 8.5, 3.6, 2.8]),
    s.k.night ? s.k.window : s.k.tone('#37626b'),
  );

export const tokyo: Scene = (s) => {
  const { k } = s;
  const red = k.lit('#d9482b');
  const white = k.walls[0];
  const X = 345;
  const P = 262;
  const r = random(17);
  const blossom = range(Math.ceil((s.x1 - s.x0) / 11)).map(
    () => [s.x0 + r() * (s.x1 - s.x0), 208 + r() * 8, 5 + r() * 5] as const,
  );
  const still =
    // Mount Fuji
    path(
      'M-26 210Q60 176 104 126Q112 120 122 123Q130 119 138 126Q182 178 276 210Z',
      k.tone('#6d93b0'),
    ) +
    path(
      'M104 126Q112 120 122 123Q130 119 138 126L154 147L144 143L137 152L128 142L119 153L110 143L101 150L88 146Z',
      k.tone('#ffffff'),
    ) +
    buildings(s, { seed: 18, w: [13, 29], h: [14, 40], roof: 'flat' }) +
    // the railway, and Tokyo Tower
    box(s.x0, 199, s.x1 - s.x0, 3.5, k.tone('#a9b8bb')) +
    path(
      `M${X - 27} 208Q${X - 11} 172 ${X - 7} 134H${X + 7}Q${X + 11} 172 ${X + 27} 208H${X + 18}Q${X + 9} 186 ${X} 186T${X - 18} 208Z`,
      red,
    ) +
    box(X - 15, 170, 30, 4, white) +
    path(`M${X - 7} 134Q${X - 3} 104 ${X - 1.5} 74H${X + 1.5}Q${X + 3} 104 ${X + 7} 134Z`, red) +
    boxes(
      [
        [X - 10, 129, 20, 8],
        [X - 4.5, 97, 9, 5],
      ],
      white,
    ) +
    box(X - 10, 132, 20, 2.2, k.window) +
    poly(
      [
        [X - 2.9, 92],
        [X + 2.9, 92],
        [X + 2.3, 84],
        [X - 2.3, 84],
      ],
      white,
    ) +
    box(X - 0.8, 48, 1.6, 27, red) +
    box(X - 0.8, 58, 1.6, 7, white) +
    lines(
      range(6).flatMap((i) => {
        const y = 140 + i * 6;
        const w = 6 + i * 1.3;
        return [
          [X - w, y, X + w, y + 6],
          [X + w, y, X - w, y + 6],
        ] as const;
      }),
      k.night ? '#ffc9a6' : k.tone('#f3a78d'),
      0.7,
    ) +
    pagoda(s, P) +
    ground(s, k.hill) +
    dots(
      blossom.filter((_, i) => i % 3),
      k.tone('#f6bccb'),
    ) +
    dots(
      blossom.filter((_, i) => i % 3 === 0),
      k.tone('#ee9db4'),
    );
  return { still, mover: { svg: shinkansen(s, 92, 199), from: [-150, 0] } };
};

export const dubai: Scene = (s) => {
  const { k } = s;
  const glass = k.lit('#8fb8c6');
  const pale = k.lit('#d7e8ec');
  const X = 338;
  // the Burj Khalifa steps in as it climbs
  const steps = [
    [17, 206, 172],
    [14, 172, 148],
    [11, 148, 124],
    [8, 124, 102],
    [5.5, 102, 82],
    [3.2, 82, 64],
    [1.4, 64, 46],
  ] as const;
  const still =
    buildings(s, {
      seed: 33,
      w: [16, 28],
      h: [22, 56],
      roof: 'flat',
      walls: [k.far, k.far],
      windows: false,
    }) +
    buildings(s, {
      seed: 34,
      w: [16, 24],
      h: [24, 66],
      roof: 'flat',
      walls: [glass, pale, k.walls[1], k.walls[3]],
      gaps: [
        [60, 150],
        [306, 368],
      ],
    }) +
    boxes(
      steps.map(([w, y, top]) => [X - w, top, w * 2, y - top]),
      glass,
    ) +
    boxes(
      steps.map(([w, y, top]) => [X, top + 5, w, y - top - 5]),
      pale,
    ) +
    spires([[X, 47, 1.2, 12]], pale) +
    boxes(
      steps
        .slice(0, 5)
        .flatMap(([w, y, top]) =>
          range(Math.floor((y - top) / 7)).map(
            (i) => [X - w + 2, top + 6 + i * 7, w - 3, 1.2] as const,
          ),
        ),
      k.night ? k.window : k.tone('#5f8a92'),
      0.7,
    ) +
    // the Burj Al Arab, a sail on the water
    path('M92 206V122Q126 146 130 206Z', k.lit('#ffffff')) +
    path('M92 206V122L87 116V206Z', k.tone('#5f8a92')) +
    line('M92 138Q112 150 116 206M92 160Q102 168 104 206', k.tone('#a9c8d0'), 1) +
    box(86.4, 112, 1.2, 8, k.tone('#5f8a92')) +
    box(92, 140, 14, 2.5, k.tone('#c98a4a')) +
    ground(s, k.tone('#f0d6a4'), 203) +
    water(s, 209) +
    range(4)
      .map((i) => {
        const x = 20 + i * 62 + (i > 1 ? 40 : 0);
        return (
          line(`M${x} 208q1 -12 3 -20`, k.tone('#7a4b2a'), 2) +
          line(
            `M${x + 3} 188q-8 -5 -12 3M${x + 3} 188q8 -5 12 3M${x + 3} 188q-4 -8 -9 -5M${x + 3} 188q4 -8 9 -5`,
            k.hill,
            2.2,
          )
        );
      })
      .join('');
  return { still, mover: { svg: sailboat(s, 178, 214, 1.4), from: [-80, 0] } };
};

export const bangkok: Scene = (s) => {
  const { k } = s;
  const stone = k.lit('#efe0c0');
  const shade = k.tone('#b8976a');
  const gold = k.lit('#e2ab3c');
  // a Khmer prang: stepped base, ribbed corn-cob tower
  const prang = (x: number, base: number, h: number) => {
    const w = h * 0.2;
    return (
      boxes(
        [
          [x - w * 1.5, base - h * 0.14, w * 3, h * 0.14],
          [x - w * 1.2, base - h * 0.27, w * 2.4, h * 0.14],
          [x - w * 0.95, base - h * 0.42, w * 1.9, h * 0.16],
        ],
        stone,
      ) +
      path(
        `M${x - w * 0.62} ${base - h * 0.4}C${x - w * 0.66} ${base - h * 0.7} ${x - w * 0.4} ${base - h * 0.86} ${x} ${base - h * 0.93}C${x + w * 0.4} ${base - h * 0.86} ${x + w * 0.66} ${base - h * 0.7} ${x + w * 0.62} ${base - h * 0.4}Z`.replace(
          /\d+\.\d{2,}/g,
          (v) => Number(v).toFixed(1),
        ),
        stone,
      ) +
      lines(
        [-0.3, 0, 0.3].map((d) => [x + d * w, base - h * 0.43, x + d * w * 0.6, base - h * 0.8]),
        shade,
        h > 80 ? 1.2 : 0.7,
      ) +
      boxes(
        [0.14, 0.27, 0.42].map((d, i) => [
          x - w * [1.5, 1.2, 0.95][i]!,
          base - h * d,
          w * [3, 2.4, 1.9][i]!,
          1.4,
        ]),
        shade,
      ) +
      spires([[x, base - h * 0.92, 1.2, h * 0.1]], gold)
    );
  };
  const boat =
    path('M168 214q26 6 62 2q14 -2 20 -11q0 15 -16 17h-50q-12 0 -16 -8z', k.tone('#7a4b2a')) +
    path('M184 207q16 -8 34 0v2h-34z', k.tone('#e2574c')) +
    lines(
      [
        [187, 208, 187, 216],
        [215, 208, 215, 216],
      ],
      k.tone('#7a4b2a'),
      1.2,
    );
  const wat = (x: number, w: number) =>
    boxes([[x, 184, w, 22]], k.walls[0]) +
    spires([[x + w / 2, 186, w * 0.62, 26]], k.tone('#c9552f')) +
    spires([[x + w / 2, 186, w * 0.44, 18]], k.tone('#2f7a5c')) +
    spires([[x + w / 2, 186, w * 0.26, 11]], gold) +
    boxes(
      range(3).map((i) => [x + w * (0.2 + i * 0.27), 190, 3.5, 16]),
      gold,
    ) +
    line(`M${x + w / 2} 161v-9q0 -4 4 -4`, gold, 1.6);
  const still =
    buildings(s, {
      seed: 44,
      w: [16, 28],
      h: [20, 60],
      roof: 'flat',
      walls: [k.far, k.far],
      windows: false,
    }) +
    buildings(s, { seed: 45, w: [18, 28], h: [12, 24], roof: 'hip', gaps: [[60, 390]] }) +
    grove(s, s.x0, s.x1, 206, 6, k.hill) +
    wat(76, 56) +
    wat(150, 44) +
    wat(440, 56) +
    wat(-120, 56) +
    prang(286, 206, 70) +
    prang(378, 206, 70) +
    prang(332, 206, 158) +
    water(s) +
    box(s.x0, SHORE - 1, s.x1 - s.x0, 3, stone);
  return { still, mover: { svg: boat, from: [-90, 0] } };
};

export const sydney: Scene = (s) => {
  const { k } = s;
  const steel = k.tone('#5d7680');
  const white = k.lit('#fffaf0');
  const shade = k.tone('#c9d2cf');
  const arch = (x: number, h: number) => 188 - h * (1 - ((x - 80) / 118) ** 2);
  const ribs = range(19).map((i) => -20 + i * 11);
  // the Opera House shells, each a sail with its dark mouth
  const shell = (x: number, w: number, h: number) =>
    path(
      `M${x} 194Q${x + w * 0.1} ${194 - h * 0.7} ${x + w} ${194 - h}Q${x + w * 0.86} ${194 - h * 0.4} ${x + w * 0.98} 194Z`.replace(
        /\d+\.\d{2,}/g,
        (v) => Number(v).toFixed(1),
      ),
      white,
    ) +
    path(
      `M${x + w} ${194 - h}Q${x + w * 0.86} ${194 - h * 0.4} ${x + w * 0.98} 194H${x + w * 0.78}Q${x + w * 0.74} ${194 - h * 0.5} ${x + w} ${194 - h}Z`.replace(
        /\d+\.\d{2,}/g,
        (v) => Number(v).toFixed(1),
      ),
      shade,
    );
  const still =
    hills(s, k.far, 14, 0.9) +
    buildings(s, { seed: 55, w: [14, 26], h: [18, 52], roof: 'flat', gaps: [[-60, 236]] }) +
    // the Harbour Bridge
    line(`M${ribs.map((x) => `${x} ${Math.round(arch(x, 62))}`).join('L')}`, steel, 3) +
    line(`M${ribs.map((x) => `${x} ${Math.round(arch(x, 48))}`).join('L')}`, steel, 2) +
    lines(
      ribs.slice(1, -1).flatMap(
        (x) =>
          [
            [x, arch(x, 62), x, 186],
            [x, arch(x, 48), x + 11, arch(x + 11, 62)],
          ] as const,
      ),
      steel,
      0.9,
    ) +
    boxes([[-80, 184, 324, 4]], steel) +
    boxes(
      [
        [-34, 158, 12, 50],
        [182, 158, 12, 50],
      ],
      k.tone('#d8c19a'),
    ) +
    boxes(
      [
        [-36, 156, 16, 3],
        [180, 156, 16, 3],
      ],
      k.tone('#c3a87c'),
    ) +
    water(s) +
    // Bennelong Point
    s.asBuilt(
      310,
      boxes([[226, 194, 168, 16]], k.tone('#d9b48e')) +
        boxes(
          [
            [226, 194, 168, 3],
            [234, 201, 152, 2],
          ],
          k.tone('#f0d3b0'),
        ) +
        shell(238, 40, 40) +
        shell(258, 50, 66) +
        shell(284, 58, 94) +
        shell(336, 24, 34) +
        shell(346, 40, 54),
    ) +
    sailboat(s, 30, SHORE + 9, 0.7);
  return { still, mover: { svg: sailboat(s, 150, SHORE + 8, 1.4), from: [-90, 0] } };
};

export const singapore: Scene = (s) => {
  const { k } = s;
  const glass = k.lit('#a9c9d2');
  const pale = k.lit('#eef4f2');
  const X = 306;
  const tree = (x: number, h: number, w: number) => {
    const y = 206 - h;
    const plum = k.lit('#a8527f');
    return (
      path(
        `M${x - 4} 206Q${x - 2} ${y + 20} ${x - w} ${y}H${x + w}Q${x + 2} ${y + 20} ${x + 4} 206Z`,
        plum,
      ) +
      lines(
        range(7).map((i) => [x, y + 16, x + (i - 3) * (w / 3), y - 1]),
        plum,
        1,
      ) +
      box(x - w - 2, y - 2, w * 2 + 4, 2, k.tone('#5fa58c'))
    );
  };
  const still =
    buildings(s, {
      seed: 65,
      w: [14, 24],
      h: [24, 70],
      roof: 'flat',
      walls: [k.far, k.far],
      windows: false,
    }) +
    buildings(s, { seed: 66, w: [16, 24], h: [24, 58], roof: 'flat', gaps: [[118, 386]] }) +
    // the supertrees
    tree(140, 48, 15) +
    tree(172, 64, 19) +
    tree(204, 44, 14) +
    line('M142 172Q172 182 204 174', k.tone('#e2b64a'), 1.6) +
    grove(s, 118, 232, 206, 6, k.hill) +
    // Marina Bay Sands: three towers and the ship across their tops
    range(3)
      .map((i) => {
        const x = X - 58 + i * 46;
        return (
          poly(
            [
              [x - 6, 206],
              [x + 4, 130],
              [x + 14, 130],
              [x + 12, 206],
            ],
            glass,
          ) +
          poly(
            [
              [x + 26, 206],
              [x + 14, 130],
              [x + 24, 130],
              [x + 34, 206],
            ],
            pale,
          ) +
          lines(
            range(9).map((j) => [x + 2 - j * 0.7 + 3, 138 + j * 8, x + 13, 138 + j * 8]),
            k.night ? k.window : k.tone('#5f8a92'),
            0.9,
          )
        );
      })
      .join('') +
    path(
      `M${X - 72} 120Q${X - 60} 130 ${X - 40} 130H${X + 66}Q${X + 76} 128 ${X + 80} 119Z`,
      pale,
    ) +
    box(X - 70, 119, 149, 2.5, k.tone('#5f8a92')) +
    grove(s, X - 54, X + 66, 118, 2.6, k.tone('#4f9484')) +
    water(s) +
    box(s.x0, SHORE - 1, s.x1 - s.x0, 3, k.walls[0]) +
    dome(74, 207, 16, 16, k.lit('#cfe0e2')) +
    dome(48, 207, 12, 11, k.lit('#cfe0e2')) +
    sailboat(s, -80);
  return { still, mover: { svg: birds(s, 176, 128), from: [-90, 8] } };
};

export const sanFrancisco: Scene = (s) => {
  const { k } = s;
  const red = k.lit('#cf4a2f');
  const near = 326;
  // the far tower is smaller, so both fit beside the text
  const far = 112;
  const deck = 174;
  const [left, right] = [far - 90, near + 150];
  const low = far + (near - far) * 0.42;
  const cable = (x: number) => {
    if (x > near) return 64 + (deck - 70) * ((x - near) / (right - near)) ** 0.8;
    if (x < far) return 118 + (deck - 124) * ((far - x) / (far - left)) ** 0.8;
    const top = x < low ? 118 : 64;
    const side = x < low ? low - far : near - low;
    return deck - 6 - (deck - 6 - top) * ((x - low) / side) ** 2;
  };
  const steps = range(Math.ceil((right - left) / 9) + 1).map((i) => left + i * 9);
  const still =
    hills(s, k.far, 46, 1.4) +
    land(
      s,
      k.hill,
      (x) =>
        30 * Math.exp(-(((x - 40) / 90) ** 2)) +
        40 * Math.exp(-(((x + 210) / 120) ** 2)) +
        34 * Math.exp(-(((x - 560) / 130) ** 2)),
    ) +
    // the city, small across the bay
    buildings(s, {
      seed: 77,
      base: 206,
      w: [9, 15],
      h: [8, 30],
      roof: 'flat',
      windows: false,
      gaps: [
        [s.x0, 176],
        [290, s.x1],
      ],
    }) +
    spires([[226, 206, 7, 58]], k.walls[0]) +
    water(s) +
    // the Golden Gate Bridge
    line(`M${steps.map((x) => `${Math.round(x)} ${Math.round(cable(x))}`).join('L')}`, red, 2.4) +
    lines(
      steps.filter((_, i) => i % 2).map((x) => [x, cable(x), x, deck]),
      red,
      0.8,
    ) +
    boxes([[left, deck, right - left, 5]], red) +
    lines(
      steps
        .filter((_, i) => i % 2)
        .map((x, i) => [x, i % 2 ? deck + 5 : deck + 11, x + 18, i % 2 ? deck + 11 : deck + 5]),
      red,
      0.9,
    ) +
    box(left, deck + 10.5, right - left, 1.6, red) +
    [
      { x: far, top: 114, w: 0.7, bars: [114, 131, 150] },
      { x: near, top: 60, w: 1, bars: [60, 86, 114, 144] },
    ]
      .map(
        ({ x, top, w, bars }) =>
          boxes(
            [
              [x - 9 * w, top, 5.5 * w, 212 - top],
              [x + 3.5 * w, top, 5.5 * w, 212 - top],
              ...bars.map((y) => [x - 9 * w, y, 18 * w, 5 * w] as const),
            ],
            red,
          ) + boxes([[x - 13 * w, 210, 26 * w, 7]], k.tone('#b8976a')),
      )
      .join('') +
    sailboat(s, 236, SHORE + 8, 0.8);
  return { still, mover: { svg: sailboat(s, 168, SHORE + 7, 1.4), from: [-90, 0] } };
};

/** Any other place: houses and trees between hills, with nothing that belongs to one faith or country. */
export const town: Scene = (s) => {
  const { k } = s;
  const tree = (x: number, r: number) =>
    box(x - 1.5, 188, 3, 22, k.tone('#7a4b2a')) +
    dots(
      [
        [x, 184, r],
        [x - r * 0.7, 190, r * 0.7],
        [x + r * 0.7, 190, r * 0.7],
      ],
      k.tone('#4f9484'),
    ) +
    (k.snow
      ? dots(
          [
            [x, 184 - r * 0.42, r * 0.5],
            [x - r * 0.8, 190 - r * 0.3, r * 0.35],
            [x + r * 0.8, 190 - r * 0.3, r * 0.35],
          ],
          k.snow,
        )
      : '');
  const still =
    hills(s, k.far, 44, 0.8) +
    land(s, k.hill, (x) => 26 + 14 * Math.sin(x / 90 + 2.4)) +
    buildings(s, { seed: 88, base: 192, w: [18, 28], h: [12, 20], roof: 'gable' }) +
    buildings(s, {
      seed: 89,
      base: 210,
      w: [20, 32],
      h: [14, 22],
      roof: 'gable',
      gaps: [
        [216, 246],
        [360, 384],
      ],
    }) +
    [230, 372, 470, -90].map((x, i) => tree(x, i % 2 ? 11 : 13)).join('') +
    grove(s, s.x0, s.x1, 212, 6, k.tone('#5f9c80')) +
    ground(s, k.tone('#7fb08e'), 213);
  return { still, mover: balloonFlight(s, 324, 106, 1.5, [-30, 34]) };
};

/** Towns of East Asia: tiled hip roofs, pines and a pagoda under misty hills. */
export const eastAsia: Scene = (s) => {
  const { k } = s;
  const tile = k.tone('#56707a');
  const pine = (x: number, z: number) =>
    line(`M${x} 210q${4 * z} ${-14 * z} ${-2 * z} ${-28 * z}`, k.tone('#7a4b2a'), 3 * z) +
    path(
      [
        [-4, -30, 15],
        [8, -20, 13],
        [-14, -17, 11],
      ]
        .map(
          ([dx, dy, w]) =>
            `M${x + (dx! - w!) * z} ${210 + dy! * z}q${w! * z} ${-15 * z} ${w! * 2 * z} 0z`,
        )
        .join(''),
      k.tone('#2f7a66'),
    );
  const still =
    hills(s, k.far, 48, 2.2) +
    hills(s, k.hill, 22, 0.7) +
    buildings(s, {
      seed: 101,
      base: 196,
      w: [24, 36],
      h: [10, 18],
      roof: 'hip',
      roofs: [tile, k.tone('#475e68')],
    }) +
    pagoda(s, 326, 206) +
    buildings(s, {
      seed: 102,
      base: 211,
      w: [28, 44],
      h: [12, 18],
      roof: 'hip',
      roofs: [tile, k.tone('#475e68')],
      walls: [k.walls[0], k.walls[1], k.tone('#c99a6b'), k.walls[3]],
      gaps: [[296, 356]],
    }) +
    [250, 372, 60, -150, 520].map((x, i) => pine(x, 1 + (i % 2) * 0.25)).join('') +
    ground(s, k.tone('#8fb59a'), 211);
  return { still, mover: { svg: birds(s, 196, 134), from: [-90, 10] } };
};

/** Old towns of the Middle East and North Africa: flat stone houses, palms and a gate in the wall. */
export const oldCity: Scene = (s) => {
  const { k } = s;
  const stone = k.lit('#e3c08a');
  const pale = k.lit('#f3dcae');
  const shade = k.tone('#9a6d42');
  const X = 326;
  const palm = (x: number, h: number) =>
    line(`M${x} 210q3 ${-h / 2} 1 ${-h}`, k.tone('#7a4b2a'), 3) +
    line(
      [
        [-15, 6],
        [-13, -5],
        [-5, -11],
        [6, -11],
        [14, -4],
        [15, 7],
      ]
        .map(
          ([a, b]) =>
            `M${x + 1} ${210 - h}q${(a! * 0.5).toFixed(1)} ${(b! - 6) * 0.7} ${a} ${b! + 3}`,
        )
        .join(''),
      k.tone('#3f8a6a'),
      2.6,
    );
  const merlons = (from: number, to: number, y: number) =>
    range(Math.floor((to - from) / 8)).map((i) => [from + 1 + i * 8, y - 5, 5, 6] as const);
  const walls = [k.walls[1], k.walls[2], k.tone('#ecd2a2'), k.walls[0]];
  const still =
    hills(s, k.tone('#d9b98a'), 34, 1.1) +
    buildings(s, { seed: 111, base: 190, w: [18, 30], h: [16, 36], roof: 'flat', walls }) +
    buildings(s, { seed: 112, base: 204, w: [20, 34], h: [14, 30], roof: 'flat', walls }) +
    [40, 118, 196, -130, 470].map((x) => dome(x, 176, 11, 11, pale)).join('') +
    boxes(
      [40, 118, 196, -130, 470].map((x) => [x - 12, 175, 24, 24]),
      pale,
    ) +
    // the wall with its gate between two towers
    boxes([[s.x0, 190, s.x1 - s.x0, 20], ...merlons(s.x0, s.x1, 190)], stone) +
    boxes(
      [
        [X - 46, 140, 26, 70],
        [X + 20, 140, 26, 70],
        [X - 22, 150, 44, 60],
        ...merlons(X - 47, X - 19, 140),
        ...merlons(X + 19, X + 47, 140),
        ...merlons(X - 21, X + 23, 150),
      ],
      pale,
    ) +
    arches([[X, 210, 28, 46]], shade) +
    arches(
      [
        [X - 33, 166, 6, 14],
        [X + 33, 166, 6, 14],
      ],
      k.window,
    ) +
    lines(
      [
        [X - 46, 178, X - 20, 178],
        [X + 20, 178, X + 46, 178],
      ],
      stone,
      2,
    ) +
    palm(258, 52) +
    palm(240, 38) +
    palm(388, 46) +
    palm(70, 40) +
    palm(-60, 50) +
    ground(s, k.tone('#e8cb98'), 209);
  return { still, mover: { svg: birds(s, 196, 132), from: [-90, 10] } };
};

const plane = (s: Stage, x: number, y: number) => {
  const body = s.k.night ? '#dfe9ea' : s.k.tone('#ffffff');
  return (
    path(`M${x} ${y - 9}h5l7 7h-9z`, s.k.roofs[0]) +
    path(`M${x + 2} ${y - 3}h34q8 1 9 4q-2 3 -9 3h-29q-6 -1 -7 -7z`, body) +
    path(`M${x + 18} ${y + 1}h10l-12 9h-5z`, s.k.tone('#7d9aa3'))
  );
};

/** A big city without a drawing of its own. */
export const city: Scene = (s) => {
  const { k } = s;
  const glass = k.lit('#9cc3cd');
  const still =
    buildings(s, {
      seed: 5,
      w: [18, 30],
      h: [34, 74],
      roof: 'flat',
      walls: [k.far, k.far],
      windows: false,
    }) +
    buildings(s, { seed: 7, w: [20, 30], h: [28, 66], roof: 'flat', gaps: [[262, 366]] }) +
    boxes(
      [
        [268, 112, 26, 94],
        [272, 104, 18, 10],
        [334, 122, 28, 84],
      ],
      k.walls[1],
    ) +
    boxes([[298, 86, 30, 120]], glass) +
    poly(
      [
        [298, 86],
        [328, 70],
        [328, 87],
      ],
      glass,
    ) +
    box(312.5, 60, 1.2, 20, k.tone('#5f8a92')) +
    boxes(
      [
        ...range(10).flatMap((i) =>
          [272, 279, 286].map((x) => [x, 118 + i * 8.5, 3, 4.5] as const),
        ),
        ...range(9).flatMap((i) => [338, 346, 354].map((x) => [x, 128 + i * 8.5, 3, 4.5] as const)),
        ...range(13).map((i) => [301, 94 + i * 8.5, 24, 2.2] as const),
      ],
      k.window,
      0.85,
    ) +
    water(s) +
    box(s.x0, SHORE - 1, s.x1 - s.x0, 3, k.walls[0]) +
    sailboat(s, 120);
  return { still, mover: { svg: plane(s, 196, 125), from: [-150, 7] } };
};

export const beach: Scene = (s) => {
  const { k } = s;
  const trunk = k.tone('#7a4b2a');
  const palm = (x: number, y: number, h: number, size: number, lean: number) => {
    const X = x + lean;
    const Y = y - h;
    const frond = ([a, b]: readonly [number, number]) =>
      `M${X} ${Y}Q${X + a * 0.5 * size} ${Y + (b - 16) * 0.9 * size} ${X + a * size} ${Y + b * size}Q${X + a * 0.5 * size} ${Y + (b - 7) * 0.6 * size} ${X} ${Y}Z`.replace(
        /\d+\.\d{2,}/g,
        (v) => Number(v).toFixed(1),
      );
    return (
      line(
        `M${x} ${y}Q${Math.round(x + lean * 0.2)} ${Math.round(y - h * 0.6)} ${X} ${Y}`,
        trunk,
        5 * size,
      ) +
      path(
        (
          [
            [-34, 8],
            [35, 9],
            [-20, 20],
            [20, 21],
          ] as const
        )
          .map(frond)
          .join(''),
        k.tone('#1d6f5f'),
      ) +
      path(
        (
          [
            [-30, -8],
            [-14, -18],
            [12, -19],
            [30, -8],
          ] as const
        )
          .map(frond)
          .join(''),
        k.tone('#2a8a70'),
      ) +
      dots(
        [
          [X - 2, Y + 3, 2.6 * size],
          [X + 3, Y + 4, 2.6 * size],
        ],
        trunk,
      )
    );
  };
  const shoreline = (up: number) => (x: number) => up + 8 * Math.sin(x / 70 + 0.6);
  const still =
    land(
      s,
      k.far,
      (x) =>
        40 * Math.exp(-(((x - 90) / 80) ** 2)) +
        30 * Math.exp(-(((x + 330) / 110) ** 2)) +
        24 * Math.exp(-(((x - 620) / 90) ** 2)),
      162,
    ) +
    sea(s, k.tone('#2f9fb0'), 156) +
    box(s.x0, 156, s.x1 - s.x0, 2.5, k.glint, 0.6) +
    shallows(s, k.tone('#a9dfdc'), shoreline(18)) +
    land(s, k.tone('#f6d9a6'), shoreline(12)) +
    palm(352, 212, 96, 1.05, -22) +
    palm(330, 217, 62, 0.8, -18) +
    palm(-120, 214, 80, 0.95, 20) +
    palm(560, 214, 84, 1, 18) +
    line('M205 218L198 178', k.walls[0], 2.5) +
    // the parasol, closed when nobody sits under it
    (k.wet || k.snow
      ? path('M196 166L193 199Q200 204 206 197Z', k.lit('#d2683f')) +
        path('M196 166L198 202Q201 202 203 200Z', k.walls[0])
      : path('M172 186Q178 164 197 166Q219 164 226 178Z', k.lit('#d2683f')) +
        path('M189 182Q190 167 197 166Q207 168 210 180Z', k.walls[0])) +
    path('M214 217l26 -5l12 -9l2 3l-11 10l-29 5z', k.tone('#006d78'));
  return { still, mover: { svg: sailboat(s, 150, 166, 1.2), from: [-90, 0] } };
};

const cabin = (s: Stage, x: number, y: number) =>
  lines([[x, y, x, y + 7]], s.k.tone('#37626b'), 1.4) +
  box(x - 8, y + 7, 16, 11, s.k.lit('#d9482b')) +
  boxes(
    [
      [x - 6, y + 9, 5, 4.5],
      [x + 1, y + 9, 5, 4.5],
    ],
    s.k.night ? s.k.window : s.k.tone('#e6f1ee'),
  );

export const mountains: Scene = (s) => {
  const { k } = s;
  const snow = k.tone('#ffffff');
  const peak = (x: number, y: number, w: number, fill: string) =>
    poly(
      [
        [x - w, 214],
        [x - w * 0.42, y + (214 - y) * 0.42],
        [x, y],
        [x + w * 0.5, y + (214 - y) * 0.46],
        [x + w, 214],
      ],
      fill,
    ) +
    poly(
      [
        [x, y],
        [x - w * 0.24, y + (214 - y) * 0.24],
        [x - w * 0.13, y + (214 - y) * 0.2],
        [x - w * 0.05, y + (214 - y) * 0.31],
        [x + w * 0.04, y + (214 - y) * 0.2],
        [x + w * 0.14, y + (214 - y) * 0.29],
        [x + w * 0.26, y + (214 - y) * 0.24],
      ],
      snow,
    );
  const pine = (x: number, y: number, size: number) => ({
    green: range(3).map((i) => [x, y - i * 10 * size, (13 - i * 3) * size, 18 * size] as const),
    white: range(3).map((i) => [x, y - (12 + i * 10) * size, 4 * size, 6 * size] as const),
  });
  const r = random(26);
  const pines = range(Math.ceil((s.x1 - s.x0) / 26))
    .map((i) => s.x0 + i * 26 + r() * 12)
    .filter((x) => x < 178 || x > 262)
    .map((x) => pine(x, 210 + r() * 6, 0.7 + r() * 0.5));
  const wood = k.tone('#8a5534');
  const still =
    peak(60, 134, 90, k.tone('#a9c3cc')) +
    peak(-180, 134, 130, k.tone('#a9c3cc')) +
    peak(480, 118, 130, k.tone('#a9c3cc')) +
    peak(390, 128, 90, k.tone('#8aadb9')) +
    peak(290, 92, 130, k.tone('#6f98a6')) +
    peak(-60, 126, 100, k.tone('#8aadb9')) +
    peak(660, 108, 130, k.tone('#6f98a6')) +
    peak(-330, 134, 120, k.tone('#6f98a6')) +
    land(s, k.tone('#f4f8f7'), (x) => 12 + 7 * Math.sin(x / 60 + 1)) +
    spires(
      pines.flatMap((p) => p.green),
      k.tone('#1f5f5c'),
    ) +
    spires(
      pines.flatMap((p) => p.white),
      snow,
    ) +
    // a chalet
    box(200, 180, 44, 24, wood) +
    poly(
      [
        [190, 183],
        [222, 160],
        [254, 183],
      ],
      k.tone('#5e3822'),
    ) +
    poly(
      [
        [190, 183],
        [222, 159],
        [254, 183],
        [250, 183],
        [222, 166],
        [194, 183],
      ],
      snow,
    ) +
    boxes(
      [
        [208, 187, 8, 8],
        [228, 187, 8, 8],
      ],
      '#f7c583',
    ) +
    land(s, k.tone('#dfeaec'), (x) => -8 + 4 * Math.sin(x / 80)) +
    // the cable car's line, up to the ridge
    lines([[120, 196, 300, 116]], k.tone('#37626b'), 1.2);
  return { still, mover: { svg: cabin(s, 264, 132), from: [-90, 40] } };
};

export const desert: Scene = (s) => {
  const { k } = s;
  const rock = k.tone('#c0674c');
  const top = k.tone('#d98561');
  const mesa = (x: number, w: number, y: number) =>
    poly(
      [
        [x - 14, 190],
        [x, y],
        [x + w, y],
        [x + w + 16, 190],
      ],
      rock,
    ) +
    poly(
      [
        [x, y],
        [x + w, y],
        [x + w + 1, y + 6],
        [x - 1, y + 6],
      ],
      top,
    );
  const camel = (x: number, y: number) =>
    `M${x} ${y}v-12q2 -6 6 -5q3 -8 7 0q3 -7 7 0q4 2 5 4l4 -1l2 -9l6 0v3l-4 1l-2 9l-6 3l-1 7h-2l-1 -8h-16l-2 8z`;
  const still =
    mesa(44, 58, 144) +
    mesa(276, 72, 128) +
    mesa(-170, 90, 134) +
    mesa(500, 80, 138) +
    ground(s, rock, 180) +
    land(s, k.tone('#e59a5e'), (x) => 26 + 9 * Math.sin(x / 62)) +
    path(
      [262, 304, 346]
        .map((x) => camel(x, 188 - 9 * Math.sin((x + 12) / 62) - 2))
        .join('')
        .replace(/\d+\.\d{2,}/g, (v) => Number(v).toFixed(1)),
      k.tone('#5b2f22'),
    ) +
    land(s, k.tone('#f0b673'), (x) => 10 + 12 * Math.sin(x / 85 + 2)) +
    land(s, k.tone('#d98a52'), (x) => -4 + 12 * Math.sin(x / 95 + 4.6));
  return { still, mover: balloonFlight(s, 196, 134, 1.1, [-60, 16]) };
};
