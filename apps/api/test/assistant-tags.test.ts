import { describe, expect, it } from 'vitest';
import { cleanTags } from '../src/assistant/tags.js';

/** The text that comes out, whatever the size of the pieces it arrives in. */
function clean(text: string, known: string[] = []) {
  const results = [1, 3, text.length].map((size) => {
    let out = '';
    const tags = cleanTags(
      (t) => (out += t),
      (t) => known.includes(t),
    );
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

  it('keeps source ids, and tidies the ones with extra text', () => {
    expect(clean('4821 [S1]. Bring ID [S12]')).toBe('4821 [S1]. Bring ID [S12]');
    expect(clean('By 11:00 [S1 itinerary].')).toBe('By 11:00 [S1].');
    expect(clean('Yes [S1, S2].')).toBe('Yes [S1] [S2].');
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
