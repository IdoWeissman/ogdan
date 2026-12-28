/** Reads a PDF as it looks on the page, for forms whose text is stored in another order. */
export interface Piece {
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
}

const HEBREW = /[\u0590-\u05ff]/;

/**
 * pdf.js takes a mostly numeric piece for left-to-right text, so "פוליסה: 12/345" comes out as
 * "12/345 :פוליסה". Its Hebrew part is in order; what surrounds it changes sides.
 */
export function rightToLeft(text: string): string {
  const m =
    /^([^\u0590-\u05ff]*?)([^\p{L}\d]*)([\u0590-\u05ff].*[\u0590-\u05ff]|[\u0590-\u05ff])(.*)$/u.exec(
      text,
    );
  if (!m) return text;
  const [, before, between, hebrew, after] = m as unknown as [
    string,
    string,
    string,
    string,
    string,
  ];
  // With Latin words it may well be an English sentence that quotes a Hebrew name.
  if (!/\d/.test(before) || /\p{L}/u.test(before + after)) return text;
  return `${after.trim()} ${hebrew}${[...between].reverse().join('')}${before}`.trim();
}

/** Two pieces so close that they are one word. */
const touches = (gap: number, height: number) => gap <= (height || 8) * 0.15;
/** Part of a number or a code: "18/067/", "EX", "0147". */
const CODE = /^(?=.*[A-Z\d])[A-Z\d/.-]+$/i;

/** A number or code stored in touching pieces reads from the left, in a Hebrew row too. */
function joinCodes(row: Piece[]): Piece[] {
  const out: Piece[] = [];
  for (const p of [...row].sort((a, b) => a.x - b.x)) {
    const last = out.at(-1);
    if (
      last &&
      CODE.test(last.text) &&
      CODE.test(p.text) &&
      touches(p.x - (last.x + last.width), p.height)
    )
      out[out.length - 1] = {
        ...last,
        text: last.text + p.text,
        width: p.x + p.width - last.x,
      };
    else out.push(p);
  }
  return out;
}

/**
 * The cells of each visual row, in reading order. Pieces closer than a wide space are one cell.
 * With `rtl`, a row with Hebrew in it reads from the right.
 */
export function rowsOf(pieces: Piece[], rtl = false): string[][] {
  const rows: Piece[][] = [];
  for (const p of [...pieces].sort((a, b) => b.y - a.y)) {
    const row = rows.at(-1);
    if (row && row[0]!.y - p.y < Math.max(2, p.height * 0.4)) row.push(p);
    else rows.push([p]);
  }
  return rows.map((row) => {
    const cells: { text: string; end: number }[] = [];
    // Mirrored, a row that reads from the right is one that reads from the left.
    const fromRight = rtl && row.some((p) => HEBREW.test(p.text));
    const placed = fromRight ? joinCodes(row).map((p) => ({ ...p, x: -(p.x + p.width) })) : row;
    for (const p of placed.sort((a, b) => a.x - b.x)) {
      const last = cells.at(-1);
      const gap = last ? p.x - last.end : Infinity;
      const size = p.height || 8;
      if (last && gap < size * 0.9) {
        last.text += (touches(gap, size) ? '' : ' ') + p.text;
        last.end = p.x + p.width;
      } else cells.push({ text: p.text, end: p.x + p.width });
    }
    return cells.map((c) => c.text.replace(/\s+/g, ' ').trim()).filter(Boolean);
  });
}

/**
 * The first pages' text by position, one cell to a line. A label and the value beside it share a
 * line ("PickUp date: 10/1/2028") although the file may store all its labels before the values. A row
 * without labels stays together, so that two columns of values can be compared.
 */
export async function pdfLayoutText(buf: Buffer): Promise<string> {
  const out: string[] = [];
  for (const cells of await pdfRows(buf, { pages: 3 })) {
    if (!cells.some((c) => /\p{L}[^:]*:/u.test(c))) {
      out.push(cells.join(' '));
      continue;
    }
    cells.forEach((cell, i) => {
      if (i && cells[i - 1]!.endsWith(':') && !/^\p{L}[^:]*:/u.test(cell))
        out.push(`${out.pop()} ${cell}`);
      else out.push(cell);
    });
  }
  return out.join('\n').slice(0, 100_000);
}

/** The visual rows of a PDF's first pages, each a list of cells. */
export async function pdfRows(
  buf: Buffer,
  { pages, rtl }: { pages: number; rtl?: boolean },
): Promise<string[][]> {
  const { getDocumentProxy } = await import('unpdf');
  const doc = await getDocumentProxy(new Uint8Array(buf));
  const rows: string[][] = [];
  for (let n = 1; n <= Math.min(doc.numPages, pages); n++) {
    const { items } = await (await doc.getPage(n)).getTextContent();
    const pieces = items.flatMap((i) =>
      'str' in i && i.str.trim()
        ? [
            {
              x: i.transform[4] as number,
              y: i.transform[5] as number,
              width: i.width,
              height: i.height,
              text: rtl && i.dir === 'ltr' ? rightToLeft(i.str) : i.str,
            },
          ]
        : [],
    );
    rows.push(...rowsOf(pieces, rtl));
  }
  return rows;
}
