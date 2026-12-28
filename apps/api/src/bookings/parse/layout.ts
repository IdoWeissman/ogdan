/** Reads a PDF as it looks on the page, for forms whose text is stored in another order. */
interface Piece {
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
}

const HEBREW = /[\u0590-\u05ff]/;

/**
 * The cells of each visual row, in reading order. Pieces closer than a wide space are one cell.
 * With `rtl`, a row with Hebrew in it reads from the right.
 */
function rowsOf(pieces: Piece[], rtl = false): string[][] {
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
    const placed = fromRight ? row.map((p) => ({ ...p, x: -(p.x + p.width) })) : row;
    for (const p of placed.sort((a, b) => a.x - b.x)) {
      const last = cells.at(-1);
      const gap = last ? p.x - last.end : Infinity;
      const size = p.height || 8;
      if (last && gap < size * 0.9) {
        last.text += (gap > size * 0.15 ? ' ' : '') + p.text;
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
              text: i.str,
            },
          ]
        : [],
    );
    rows.push(...rowsOf(pieces, rtl));
  }
  return rows;
}
