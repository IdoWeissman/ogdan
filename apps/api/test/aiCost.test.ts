import { expect, it, vi } from 'vitest';
import { extractWithAi } from '../src/bookings/parse/ai.js';
import { strongerModel, type AiConfig } from '../src/lib/claudeJson.js';

const cfg = (more: Partial<AiConfig> = {}): AiConfig => ({
  apiKey: 'k',
  model: 'fast',
  escalationModel: 'strong',
  ...more,
});

/** A valid PDF of so many empty pages. */
function pdf(pages: number): Buffer {
  const kids = Array.from({ length: pages }, (_, i) => `${i + 3} 0 R`).join(' ');
  const objects = [
    '<</Type/Catalog/Pages 2 0 R>>',
    `<</Type/Pages/Count ${pages}/Kids[${kids}]>>`,
    ...Array.from({ length: pages }, () => '<</Type/Page/Parent 2 0 R/MediaBox[0 0 9 9]>>'),
  ];
  let out = '%PDF-1.4\n';
  const at = objects.map((o, i) => {
    const start = out.length;
    out += `${i + 1} 0 obj${o}endobj\n`;
    return start;
  });
  const xref = out.length;
  const rows = at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${rows}`;
  out += `trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out);
}

it('sends nothing once the day’s limit is reached', async () => {
  const fetch = vi.fn();
  const ai = cfg({ fetch, allow: async () => false });
  expect(await extractWithAi(ai, { text: 'Hotel', context: {} })).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});

it('keeps the expensive model for short files', async () => {
  expect(await strongerModel(cfg(), [])).toBe('strong');
  expect(await strongerModel(cfg(), [pdf(40)])).toBe('strong');
  expect(await strongerModel(cfg(), [pdf(30), pdf(11)])).toBeNull();
  expect(await strongerModel(cfg(), [Buffer.from('not a pdf')])).toBeNull();
  expect(await strongerModel(cfg({ escalationModel: 'none' }), [])).toBeNull();
});
