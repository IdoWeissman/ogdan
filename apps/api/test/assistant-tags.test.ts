import { describe, expect, it } from 'vitest';
import { cleanTags } from '../src/assistant/tags.js';

/** The text that comes out, whatever the size of the pieces it arrives in. */
function clean(text: string, known: string[] = []) {
  const results = [1, 3, text.length].map((size) => {
    let out = '';
    const tags = cleanTags((t) => (out += t), {
      known: (t) => known.includes(t),
      isSource: (id) => ['S1', 'S2', 'S12'].includes(id),
    });
    for (let i = 0; i < text.length; i += size) tags.push(text.slice(i, i + size));
    tags.flush();
    return out;
  });
  expect(new Set(results).size, text).toBe(1);
  return results[0];
}

describe('tags in an answer', () => {
  it('drops made-up tags with the space before them', () => {
    expect(clean('By 11:00 [itinerary].')).toBe('By 11:00.');
    expect(clean('It was 48.50 EUR [the "Groceries" expense]')).toBe('It was 48.50 EUR');
  });

  it('keeps source ids, and splits a list of them', () => {
    expect(clean('4821 [S1]. Bring ID [S12]')).toBe('4821 [S1]. Bring ID [S12]');
    expect(clean('Yes [S1, S2].')).toBe('Yes [S1] [S2].');
  });

  it('drops ids with words after them, and ids without a source', () => {
    expect(clean('By 11:00 [S1 itinerary].')).toBe('By 11:00.');
    expect(clean('75.30 EUR [S1 not available; figure from expense records].')).toBe('75.30 EUR.');
    expect(clean('Yes [S4]. No [S1, S4].')).toBe('Yes. No [S1].');
  });

  it('takes only the brackets off a whole sentence', () => {
    expect(clean('Done. [Your share is 25 ILS, about 6.25 EUR.]')).toBe(
      'Done. Your share is 25 ILS, about 6.25 EUR.',
    );
  });

  it("keeps brackets from the trip's own text, links, checkboxes and open brackets", () => {
    expect(clean('Tour [VIP] at 10', ['VIP'])).toBe('Tour [VIP] at 10');
    for (const text of [
      'See [the site](https://x.test)',
      '- [ ] Pack\n- [x] Book',
      'a [b\nc] d [e',
    ])
      expect(clean(text)).toBe(text);
  });

  it('changes nothing else', () => {
    const text = 'Two  spaces,\n\n- **bold** and a long line \n';
    expect(clean(text)).toBe(text);
  });
});
