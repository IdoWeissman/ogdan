import { describe, expect, it, vi } from 'vitest';
import { isMapsLink, linksIn, placeInLink, readMapsLink } from '../src/places/mapsLinks.js';

const PLACE =
  'https://www.google.com/maps/place/Past%C3%A9is+de+Bel%C3%A9m/@38.6975,-9.2058,17z/data=!3m1!4b1!4m6!3m5!1s0xd1ec:0x1!8m2!3d38.69751!4d-9.20323';
const leadsTo = (map: Record<string, string>) =>
  vi.fn<typeof fetch>(async (url) => {
    const location = map[String(url)];
    return new Response(null, location ? { status: 302, headers: { location } } : { status: 404 });
  });

describe('Google Maps links', () => {
  it('finds the links in a text, without the punctuation around them', () => {
    expect(linksIn('Go (https://maps.app.goo.gl/Ab1), then https://example.com/x.')).toEqual([
      'https://maps.app.goo.gl/Ab1',
      'https://example.com/x',
    ]);
  });

  it.each([
    ['https://maps.app.goo.gl/Ab1', true],
    ['https://goo.gl/maps/Ab1', true],
    ['https://goo.gl/Ab1', false],
    [PLACE, true],
    ['https://maps.google.co.il/?q=Dizengoff', true],
    ['https://www.google.com/search?q=lisbon', false],
    ['https://google.com.evil.example/maps/place/X', false],
    ['https://maps.app.goo.gl.evil.example/x', false],
  ])('%s: %s', (link, is) => expect(isMapsLink(link)).toBe(is));

  it('reads the place and its pin', () => {
    expect(placeInLink(PLACE)).toEqual({
      query: 'Pastéis de Belém',
      near: { lat: 38.69751, lng: -9.20323 },
      id: null,
    });
    expect(placeInLink('https://maps.google.com/?q=LX+Factory,+Lisboa&ftid=0x1')).toEqual({
      query: 'LX Factory, Lisboa',
      near: null,
      id: null,
    });
    expect(
      placeInLink('https://www.google.com/maps/search/?api=1&query=Time+Out&query_place_id=C1')
        ?.query,
    ).toBe('Time Out');
  });

  it('gives nothing for directions, a list, a bare map or a dropped pin', () => {
    for (const path of ['dir/A/B', '@38.7,-9.1,12z', '@38.7,-9.1,12z/data=!4m2!11m1!2sAbc'])
      expect(placeInLink(`https://www.google.com/maps/${path}`)).toBeNull();
    expect(placeInLink('https://www.google.com/maps?q=38.7,-9.1')).toBeNull();
  });

  it('follows a short link, also through the cookie question', async () => {
    const ask = `https://consent.google.com/m?continue=${encodeURIComponent(PLACE)}&gl=PT`;
    const fetch = leadsTo({ 'https://maps.app.goo.gl/Ab1': ask });
    const linked = await readMapsLink('https://maps.app.goo.gl/Ab1?g_st=ic', fetch);
    expect(linked?.query).toBe('Pastéis de Belém');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('never fetches where a link leads, only Google’s shorteners', async () => {
    const fetch = leadsTo({ 'https://maps.app.goo.gl/Ab1': 'http://169.254.169.254/latest' });
    expect(await readMapsLink('https://maps.app.goo.gl/Ab1', fetch)).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
    const loop = leadsTo({ 'https://maps.app.goo.gl/L': 'https://maps.app.goo.gl/L' });
    expect(await readMapsLink('https://maps.app.goo.gl/L', loop)).toBeNull();
    expect(loop.mock.calls.length).toBeLessThanOrEqual(3);
  });
});
