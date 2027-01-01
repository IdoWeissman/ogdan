import { expect, it, vi } from 'vitest';
import { extractWithAi } from '../src/bookings/parse/ai.js';
import { askForJson, strongerModel, type AiConfig } from '../src/lib/claudeJson.js';

const cfg = (more: Partial<AiConfig> = {}): AiConfig => ({
  apiKey: 'k',
  allow: async () => true,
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

it('reads by the rules alone when the limit can’t be checked', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const fetch = vi.fn();
  const allow = () => Promise.reject(new Error('no database'));
  expect(await extractWithAi(cfg({ fetch, allow }), { text: 'Hotel', context: {} })).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  log.mockRestore();
});

it('doesn’t send a file with too many pages, and doesn’t count it', async () => {
  const fetch = vi.fn();
  const allow = vi.fn(async () => true);
  expect(await extractWithAi(cfg({ fetch, allow }), { pdfs: [pdf(101)], context: {} })).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  expect(allow).not.toHaveBeenCalled();
});

it('asks how long a PDF is first: one page can hold a book', async () => {
  const asked: string[] = [];
  const fetch = vi.fn(async (url: unknown, init?: RequestInit) => {
    const { model } = JSON.parse(String(init?.body)) as { model: string };
    asked.push(`${model} ${String(url).split('/v1/')[1]}`);
    return Response.json({ input_tokens: 250_001 });
  });
  const ai = cfg({ fetch: fetch as never });
  expect(await extractWithAi(ai, { pdfs: [pdf(1)], context: {} })).toBeNull();
  expect(asked).toEqual([
    `${ai.model} messages/count_tokens`,
    `${ai.escalationModel} messages/count_tokens`,
  ]);
});

it('keeps the expensive model for short files', async () => {
  expect(await strongerModel(cfg(), [])).toBe('strong');
  expect(await strongerModel(cfg(), [pdf(40)])).toBe('strong');
  expect(await strongerModel(cfg(), [pdf(30), pdf(11)])).toBeNull();
  expect(await strongerModel(cfg(), [Buffer.from('not a pdf')])).toBeNull();
  expect(await strongerModel(cfg({ escalationModel: 'none' }), [])).toBeNull();
});

it('can’t ask before it was counted', async () => {
  const fetch = vi.fn();
  const question = { system: '', schema: {}, content: [] };
  await expect(askForJson(cfg({ fetch }), 'fast', question)).rejects.toThrow('counted');
  expect(fetch).not.toHaveBeenCalled();
});
