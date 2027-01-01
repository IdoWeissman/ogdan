/** For tests: where a drawing's shapes are, read from its SVG text. */

type Point = readonly [number, number];

/** A path's subpaths as points close together. Knows the commands the scenes use: M L H V C Q T A Z. */
function walk(d: string): Point[][] {
  const parts: Point[][] = [];
  let points: Point[] = [];
  let [x, y, startX, startY, controlX, controlY] = [0, 0, 0, 0, 0, 0];
  const lineTo = (toX: number, toY: number) => {
    const steps = Math.max(1, Math.ceil(Math.abs(toX - x) / 2));
    for (let i = 1; i <= steps; i++)
      points.push([x + ((toX - x) * i) / steps, y + ((toY - y) * i) / steps]);
    [x, y] = [toX, toY];
  };
  const curveTo = (at: (t: number) => Point) => {
    const steps = Array.from({ length: 24 }, (_, i) => at((i + 1) / 24));
    points.push(...steps);
    [x, y] = steps.at(-1)!;
  };
  for (const [, command, rest] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const v = (rest!.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
    const c = command!.toUpperCase();
    const size = { M: 2, L: 2, H: 1, V: 1, C: 6, Q: 4, T: 2, A: 7, Z: 0 }[c];
    if (size === undefined) throw new Error(`Unknown path command ${command}`);
    const relative = command !== c;
    if (c === 'Z') {
      lineTo(startX, startY);
      continue;
    }
    for (let i = 0; i < v.length; i += size) {
      const [ox, oy] = relative ? [x, y] : [0, 0];
      const p = v.slice(i, i + size);
      if (c === 'M' && i === 0) {
        points = [[(x = ox + p[0]!), (y = oy + p[1]!)]];
        parts.push(points);
        [startX, startY] = [x, y];
      } else if (c === 'M' || c === 'L') lineTo(ox + p[0]!, oy + p[1]!);
      else if (c === 'H') lineTo(ox + p[0]!, y);
      else if (c === 'V') lineTo(x, oy + p[0]!);
      else if (c === 'A') {
        // small roundings and full circles: the box around the arc is close enough
        const [toX, toY, r] = [ox + p[5]!, oy + p[6]!, p[1]!];
        const top = p[3] || Math.abs(toX - x) > r * 1.9 ? Math.min(y, toY) - r : Math.min(y, toY);
        points.push([(x + toX) / 2, top]);
        lineTo(toX, toY);
      } else if (c === 'C') {
        const [x0, y0] = [x, y];
        const at = (t: number, a: number, b: number, e: number, f: number) =>
          (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * e + t ** 3 * f;
        curveTo((t) => [
          at(t, x0, ox + p[0]!, ox + p[2]!, ox + p[4]!),
          at(t, y0, oy + p[1]!, oy + p[3]!, oy + p[5]!),
        ]);
      } else {
        const [x0, y0] = [x, y];
        [controlX, controlY] =
          c === 'Q' ? [ox + p[0]!, oy + p[1]!] : [2 * x - controlX, 2 * y - controlY];
        const [cx, cy] = [controlX, controlY];
        const [toX, toY] = [ox + p[size - 2]!, oy + p[size - 1]!];
        const at = (t: number, a: number, b: number, e: number) =>
          (1 - t) ** 2 * a + 2 * (1 - t) * t * b + t ** 2 * e;
        curveTo((t) => [at(t, x0, cx, toX), at(t, y0, cy, toY)]);
      }
    }
  }
  return parts;
}

/** The highest y drawn at or left of `right`, strokes included, and the piece that reaches it. */
export function highest(svg: string, right: number): { y: number; piece: string } {
  let best = { y: Infinity, piece: '' };
  for (const [piece, d, attributes] of svg.matchAll(/<path d="([^"]*)"([^>]*)>/g)) {
    const stroke = Number(attributes!.match(/stroke-width="([\d.]+)"/)?.[1] ?? 0) / 2;
    for (const [x, y] of walk(d!).flat())
      if (x - stroke <= right && y - stroke < best.y)
        best = { y: y - stroke, piece: `${x.toFixed(0)},${y.toFixed(0)} ${piece.slice(0, 60)}` };
  }
  return best;
}

/** The lowest y drawn, strokes left out. */
export const lowest = (svg: string): number =>
  Math.max(
    ...[...svg.matchAll(/<path d="([^"]*)"/g)].flatMap(([, d]) =>
      walk(d!)
        .flat()
        .map(([, y]) => y),
    ),
  );
