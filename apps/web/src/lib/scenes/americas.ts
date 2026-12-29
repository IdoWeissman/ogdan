import {
  bigWheel,
  box,
  boxes,
  buildings,
  car,
  dome,
  ferry,
  grid,
  grove,
  ground,
  hills,
  land,
  line,
  palm,
  path,
  poly,
  range,
  sailboat,
  sea,
  SHORE,
  water,
  type Scene,
} from './draw';

export const cancun: Scene = (s) => {
  const { k } = s;
  const stone = k.lit('#d9c7a2');
  const pale = k.lit('#efe2c4');
  const shade = k.tone('#9c8a68');
  const X = 326;
  const steps = range(8).map((i) => [58 - i * 5.4, 194 - i * 10.5] as const);
  const still =
    sea(s, k.tone('#2fb0b8'), 172) +
    box(s.x0, 172, s.x1 - s.x0, 2.5, k.glint, 0.6) +
    land(s, k.tone('#9fe0da'), (x) => 16 + 4 * Math.sin(x / 50)) +
    land(s, k.tone('#f8e3b8'), (x) => 10 + 5 * Math.sin(x / 50 + 0.4)) +
    grove(s, 256, s.x1, 200, 10, k.tone('#4f9c6a')) +
    // El Castillo, the pyramid at Chichén Itzá
    boxes(
      steps.map(([w, y]) => [X - w, y, w * 2, 12]),
      stone,
    ) +
    boxes(
      steps.map(([w, y]) => [X - w - 1, y, w * 2 + 2, 2.6]),
      pale,
    ) +
    poly(
      [
        [X - 12, 206],
        [X - 9, 120],
        [X + 9, 120],
        [X + 12, 206],
      ],
      pale,
    ) +
    boxes(
      range(16).map((i) => [X - 9.5, 125 + i * 5, 19, 1.3]),
      shade,
      0.6,
    ) +
    boxes([[X - 16, 98, 32, 23]], stone) +
    boxes(
      [
        [X - 18, 96, 36, 4],
        [X - 16, 106, 32, 2],
      ],
      pale,
    ) +
    boxes(
      [
        [X - 4, 109, 8, 12],
        [X - 13, 110, 4, 11],
        [X + 9, 110, 4, 11],
      ],
      shade,
    ) +
    palm(s, 226, 50) +
    palm(s, 248, 36) +
    palm(s, 34, 46) +
    palm(s, -90, 54) +
    palm(s, 470, 52) +
    ground(s, k.tone('#e8cf9c'), 206);
  return { still, mover: { svg: sailboat(s, 142, 182, 1.2), from: [-90, 0] } };
};

export const miami: Scene = (s) => {
  const { k } = s;
  const white = k.lit('#ffffff');
  const pink = k.lit('#f2a0a8');
  const mint = k.lit('#9fd8cc');
  const neon = k.night ? '#ff9db0' : k.tone('#e2577c');
  const X = 324;
  const still =
    buildings(s, {
      seed: 250,
      w: [16, 28],
      h: [34, 78],
      roof: 'flat',
      walls: [k.far, k.far],
      windows: false,
    }) +
    buildings(s, {
      seed: 251,
      w: [30, 46],
      h: [26, 44],
      roof: 'flat',
      walls: ['#f8c9b8', '#bfe6dc', '#fbe6a8', '#cfe0f3'].map(k.tone),
      gaps: [[258, 390]],
    }) +
    // an Art Deco hotel with its fin
    path(`M${X - 58} 206V136q0 -6 6 -6H${X + 52}q6 0 6 6V206Z`, pink) +
    path(`M${X - 30} 206V118q0 -6 6 -6H${X + 24}q6 0 6 6V206Z`, white) +
    path(`M${X - 9} 206V84q0 -9 9 -14q9 5 9 14V206Z`, mint) +
    boxes([[X - 1.5, 62, 3, 60]], white) +
    boxes(
      [
        [X - 60, 146, 120, 3],
        [X - 60, 166, 120, 3],
        [X - 60, 186, 120, 3],
      ],
      neon,
    ) +
    boxes(
      [
        ...[-54, -42, 34, 46].flatMap((d) => [152, 172].map((y) => [X + d, y, 8, 9] as const)),
        ...[-26, 14].flatMap((d) => [120, 133, 152, 172].map((y) => [X + d, y, 12, 8] as const)),
      ],
      k.window,
    ) +
    boxes(
      [
        [X - 5, 128, 10, 2.4],
        [X - 5, 136, 10, 2.4],
        [X - 5, 152, 10, 2.4],
        [X - 5, 160, 10, 2.4],
      ],
      neon,
    ) +
    boxes([[X - 24, 188, 48, 5]], mint) +
    boxes([[X - 7, 193, 14, 14]], k.window) +
    palm(s, 262, 62) +
    palm(s, 386, 74) +
    palm(s, 104, 58) +
    palm(s, 28, 48) +
    palm(s, -90, 58) +
    palm(s, 500, 60) +
    ground(s, k.tone('#9fa9a8'), 206) +
    ground(s, k.tone('#f8e3b8'), 214);
  return { still, mover: { svg: car(s, 176, 210, '#4fb3c0'), from: [-120, 0] } };
};

export const losAngeles: Scene = (s) => {
  const { k } = s;
  const white = k.lit('#fbf6ea');
  const copper = k.lit('#6fa89a');
  const X = 322;
  const height = (x: number) =>
    40 +
    22 * Math.exp(-(((x - 150) / 70) ** 2)) +
    26 * Math.exp(-(((x - X) / 70) ** 2)) +
    8 * Math.sin(x / 47);
  const letter: Record<string, string> = {
    H: 'v10m0 -5h5m0 -5v10',
    O: 'm1.500 0h2.500l1.500 2v6l-1.500 2h-2.500l-1.500 -2v-6z',
    L: 'v10h4.500',
    Y: 'l2.700 5v5m0 -5l2.700 -5',
    W: 'l1.700 10l1.700 -7l1.700 7l1.700 -10',
    D: 'v10h2.500l2.500 -3v-4l-2.500 -3z',
  };
  const still =
    hills(s, k.far, 56, 2.6) +
    land(s, k.tone('#9c9a6a'), height) +
    // the white letters on the hill read the same way in Hebrew
    s.asBuilt(
      150,
      line(
        [...'HOLLYWOOD'].map((c, i) => `M${108 + i * 9.6} 141${letter[c]!}`).join(''),
        k.lit('#ffffff'),
        2,
      ),
    ) +
    land(
      s,
      k.tone('#7f9466'),
      (x) => 26 + 30 * Math.exp(-(((x - X) / 66) ** 2)) + 5 * Math.sin(x / 40),
    ) +
    // the Griffith Observatory
    boxes(
      [
        [X - 46, 134, 92, 24],
        [X - 18, 124, 36, 34],
        [X - 54, 130, 16, 28],
        [X + 38, 130, 16, 28],
      ],
      white,
    ) +
    dome(X, 124, 18, 23, copper) +
    dome(X - 46, 130, 8, 11, copper) +
    dome(X + 46, 130, 8, 11, copper) +
    boxes(
      [
        [X - 20, 122, 40, 3],
        [X - 56, 129, 20, 2.4],
        [X + 36, 129, 20, 2.4],
        [X - 60, 157, 120, 5],
      ],
      k.lit('#e3d5b8'),
    ) +
    boxes(
      [
        ...grid(X - 34, 139, 2, 1, 8, 0, 3, 13),
        ...grid(X + 23, 139, 2, 1, 8, 0, 3, 13),
        [X - 5, 136, 10, 22],
      ],
      k.window,
    ) +
    buildings(s, { seed: 254, w: [20, 34], h: [12, 26], roof: 'flat' }) +
    [
      [56, 74],
      [88, 60],
      [240, 72],
      [262, 58],
      [384, 92],
      [-70, 72],
      [-190, 66],
      [470, 80],
      [600, 70],
    ]
      .map(([x, h]) => palm(s, x!, h!))
      .join('') +
    ground(s, k.tone('#8f9896'), 207);
  return { still, mover: { svg: car(s, 176, 210, '#d9573c'), from: [-120, 0] } };
};

export const lasVegas: Scene = (s) => {
  const { k } = s;
  const white = k.lit('#f4f1e6');
  const gold = k.night ? '#ffd98a' : k.tone('#e2ab3c');
  const red = k.lit('#d2483a');
  const X = 350;
  const P = 292;
  const still =
    land(s, k.tone('#c99a7c'), (x) => 46 + 14 * Math.sin(x / 60 + 1) + 8 * Math.sin(x / 23)) +
    buildings(s, {
      seed: 256,
      w: [20, 34],
      h: [28, 62],
      roof: 'flat',
      walls: [k.lit('#e2b98a'), k.lit('#c9a0b0'), k.lit('#8fb0c6'), k.walls[1]],
      gaps: [
        [72, 172],
        [236, 380],
      ],
    }) +
    bigWheel(122, 160, 38, k.night ? '#ff9db0' : k.tone('#c4577a')) +
    // the black pyramid with its beam of light
    (k.night ? path(`M${P - 2} 128L${P - 9} 30H${P + 9}L${P + 2} 128Z`, '#fdf1d8', 0.25) : '') +
    poly(
      [
        [P - 48, 206],
        [P, 126],
        [P + 48, 206],
      ],
      k.night ? '#1f3f4c' : k.tone('#3f4f5c'),
    ) +
    poly(
      [
        [P, 126],
        [P + 48, 206],
        [P + 14, 206],
      ],
      k.night ? '#2c5563' : k.tone('#5c6f7c'),
    ) +
    line(`M${P - 36} 186H${P + 4}M${P - 24} 166H${P + 2}M${P - 12} 146H${P + 1}`, gold, 1) +
    // the tower at the end of the Strip
    path(
      `M${X - 13} 206Q${X - 4} 150 ${X - 4} 86H${X + 4}Q${X + 4} 150 ${X + 13} 206H${X + 6}Q${X} 160 ${X - 6} 206Z`,
      white,
    ) +
    path(`M${X - 8} 86L${X - 17} 72H${X + 17}L${X + 8} 86Z`, white) +
    boxes([[X - 15, 74, 30, 4]], k.window) +
    boxes(
      [
        [X - 9, 64, 18, 8],
        [X - 1.4, 44, 2.8, 20],
      ],
      red,
    ) +
    // the sign, without its words
    boxes(
      [
        [210, 160, 3, 47],
        [232, 160, 3, 47],
      ],
      k.tone('#7d9aa3'),
    ) +
    path('M194 160L222 142L250 160L222 180Z', gold) +
    path('M201 160L222 147L243 160L222 175Z', white) +
    boxes(
      [
        [211, 156, 22, 2.4],
        [208, 161, 28, 2.4],
      ],
      red,
    ) +
    path('M222 128l2.500 6.500h7l-5.500 4l2 7l-6 -4l-6 4l2 -7l-5.500 -4h7z', red) +
    palm(s, 60, 44) +
    palm(s, 186, 38) +
    palm(s, -50, 50) +
    palm(s, 440, 50) +
    ground(s, k.tone('#7f8a8c'), 206);
  return { still, mover: { svg: car(s, 158, 210, '#f2a0a8'), from: [-110, 0] } };
};

export const toronto: Scene = (s) => {
  const { k } = s;
  const concrete = k.lit('#d9dedb');
  const glass = k.lit('#8fb8c6');
  const X = 312;
  const still =
    buildings(s, {
      seed: 260,
      w: [14, 24],
      h: [30, 72],
      roof: 'flat',
      walls: [k.far, k.far],
      windows: false,
    }) +
    buildings(s, {
      seed: 261,
      w: [16, 26],
      h: [26, 70],
      roof: 'flat',
      walls: [glass, k.walls[0], k.walls[3], k.walls[1]],
      gaps: [[286, 386]],
    }) +
    // the CN Tower
    path(
      `M${X - 11} 206Q${X - 4} 160 ${X - 3.2} 108H${X + 3.2}Q${X + 4} 160 ${X + 11} 206Z`,
      concrete,
    ) +
    line(`M${X} 200V110`, k.tone('#a9b8bb'), 1.4) +
    path(
      `M${X - 7} 108L${X - 14} 100Q${X - 15} 95 ${X - 12} 93H${X + 12}Q${X + 15} 95 ${X + 14} 100L${X + 7} 108Z`,
      concrete,
    ) +
    boxes([[X - 13.5, 96, 27, 3]], k.window) +
    boxes(
      [
        [X - 6, 88, 12, 5],
        [X - 2, 72, 4, 16],
        [X - 3.4, 68, 6.8, 5],
        [X - 0.9, 44, 1.8, 26],
      ],
      concrete,
    ) +
    boxes(
      [
        [X - 0.9, 50, 1.8, 5],
        [X - 0.9, 60, 1.8, 4],
      ],
      k.lit('#d2483a'),
    ) +
    // the stadium's round roof
    path('M328 186Q332 160 358 158Q384 160 388 186Z', k.lit('#f4f6f3')) +
    line('M340 168Q356 176 380 170M334 178Q358 188 386 180', k.tone('#a9b8bb'), 1.2) +
    boxes([[326, 185, 64, 21]], k.lit('#c9bda9')) +
    boxes(grid(330, 190, 8, 1, 7.4, 0, 4.4, 9), k.window, 0.85) +
    grove(s, s.x0, 280, 207, 5, k.tone('#c8683f')) +
    box(s.x0, SHORE - 1, s.x1 - s.x0, 3, k.walls[0]) +
    water(s);
  return { still, mover: { svg: ferry(s, 150, '#f4f6f3', '#d2483a'), from: [-100, 0] } };
};
