import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { WeatherCondition } from '../../gql/graphql';
import {
  ALL_SCENES,
  drawScene,
  FALL,
  LEAN,
  lightAt,
  MARGIN,
  sceneFor,
  BLOCK,
  SCENE_HEIGHT,
  firstPicture,
  fitTo,
  settled,
  TEXT,
  withPicture,
  type Light,
  type SceneId,
} from './index';
import { highest, lowest } from './outline';
import { mix } from './palette';

describe('sceneFor', () => {
  it.each([
    ['Lisbon, Portugal', 'Europe/Lisbon', 'lisbon'],
    ['פריז, צרפת', 'Europe/Paris', 'paris'],
    ['New York City', 'America/New_York', 'newYork'],
    ['Rome and Venice', 'Europe/Rome', 'rome'],
    ['Paris, France', 'UTC', 'paris'],
    // a country on its own is known by its capital
    ['Japan', 'Asia/Tokyo', 'tokyo'],
    ['יוון', 'Europe/Athens', 'athens'],
    ['Spain', 'Europe/Madrid', 'barcelona'],
    // typed, so the trip kept the organiser's own time zone
    ['Paris, France', 'Asia/Jerusalem', 'paris'],
    ['paris', 'Asia/Jerusalem', 'paris'],
    // another place with the name, or the name inside a word
    ['Paris, Texas', 'America/Chicago', 'town'],
    ['Romania', 'Europe/Bucharest', 'town'],
    ['Nice, France', 'Europe/Paris', 'town'],
    ['Buffalo, New York', 'America/New_York', 'town'],
    ['Providence, Rhode Island', 'America/New_York', 'town'],
    // the kind of place it is
    ['Koh Samui, Thailand', 'Asia/Bangkok', 'beach'],
    ['Bansko, Bulgaria', 'Europe/Sofia', 'mountains'],
    ['מצפה רמון', 'Asia/Jerusalem', 'desert'],
    ['Nara, Japan', 'Asia/Jerusalem', 'eastAsia'],
    ['האנוי, וייטנאם', 'Asia/Jerusalem', 'eastAsia'],
    ['Luxor, Egypt', 'Africa/Cairo', 'oldCity'],
    ['חיפה', 'Asia/Jerusalem', 'oldCity'],
    ['קטאר', 'Asia/Qatar', 'oldCity'],
    ['Haifa and Nazareth', 'Asia/Jerusalem', 'oldCity'],
    ['Jordan, Minnesota', 'America/Chicago', 'town'],
    ['Cairo, Illinois', 'America/Chicago', 'town'],
    ['China Grove, North Carolina', 'America/New_York', 'town'],
    // a trip to several places shows the first one that has a drawing
    ['Lisbon & Porto', 'Asia/Jerusalem', 'lisbon'],
    ['Rome, Florence', 'Asia/Jerusalem', 'rome'],
    ['Rome and Venice', 'Asia/Jerusalem', 'rome'],
    ['Paris - London', 'Asia/Jerusalem', 'paris'],
    ['Porto and Lisbon', 'Asia/Jerusalem', 'lisbon'],
    ['Naples, Rome & Venice', 'Asia/Jerusalem', 'rome'],
    ['Naples, Italy', 'Asia/Jerusalem', 'town'],
    ['Paris & New York', 'Asia/Jerusalem', 'paris'],
    ['New York, Boston', 'Asia/Jerusalem', 'newYork'],
    ['Italy and Greece', 'Asia/Jerusalem', 'rome'],
    ['רומא ופירנצה', 'Asia/Jerusalem', 'rome'],
    ['פראג, וינה ובודפשט', 'Asia/Jerusalem', 'prague'],
    ['קרקוב ווינה', 'Asia/Jerusalem', 'vienna'],
    ['Krabi and Bangkok', 'Asia/Jerusalem', 'beach'],
    ['קרקוב & וינה', 'Asia/Jerusalem', 'vienna'],
    ['קרקוב וזקופנה', 'Asia/Jerusalem', 'mountains'],
    ['קיוטו ואוסקה', 'Asia/Jerusalem', 'kyoto'],
    ['Boston and Honolulu', 'Asia/Jerusalem', 'city'],
    ['Luxor and Athens', 'Asia/Jerusalem', 'oldCity'],
    ['Paris, New York', 'Asia/Jerusalem', 'paris'],
    ['Paris and London', 'Europe/London', 'paris'],
    ['Rome & Barcelona, Spain', 'Europe/Madrid', 'rome'],
    ['Frankfurt & Berlin', 'UTC', 'city'],
    ['Paris (France)', 'Asia/Jerusalem', 'paris'],
    ['Rome Italy 2027', 'Asia/Jerusalem', 'rome'],
    // the place itself counts before its country
    ['Greece, Crete', 'Asia/Jerusalem', 'beach'],
    ['צרפת, שאמוני', 'Asia/Jerusalem', 'mountains'],
    ['איטליה, ונציה', 'Asia/Jerusalem', 'venice'],
    ['USA, Miami', 'Asia/Jerusalem', 'miami'],
    // a city with a namesake across the ocean
    ['Miami, FL', 'Asia/Jerusalem', 'miami'],
    ['Toronto, Ontario, Canada', 'Asia/Jerusalem', 'toronto'],
    ['Dublin, Ohio', 'Asia/Jerusalem', 'town'],
    ['Florence, SC', 'Asia/Jerusalem', 'town'],
    ['Delhi, Louisiana', 'UTC', 'town'],
    ['Dublin, OH 43017, USA', 'Asia/Jerusalem', 'town'],
    ['Las Vegas, NM', 'Asia/Jerusalem', 'town'],
    ['פירנצה, נבדה', 'Asia/Jerusalem', 'town'],
    // other ways to write a name
    ['ת"א', 'Asia/Jerusalem', 'telAviv'],
    ['TLV', 'Asia/Jerusalem', 'telAviv'],
    ['Kyōto', 'Asia/Jerusalem', 'kyoto'],
    ['Hồ Chí Minh', 'Asia/Saigon', 'hoChiMinhCity'],
    ['לאס ווגאס', 'Asia/Jerusalem', 'lasVegas'],
    // a part of a city, also typed at home
    ['Las Vegas Strip', 'Asia/Jerusalem', 'lasVegas'],
    ['Old Delhi', 'Asia/Calcutta', 'delhi'],
    ['Patong Beach, Phuket', 'Asia/Jerusalem', 'phuket'],
    ['South Beach, Miami', 'Asia/Jerusalem', 'miami'],
    ['חוף ירושלים, תל אביב', 'Asia/Jerusalem', 'telAviv'],
    // a country is known by its best known city
    ['ישראל', 'Asia/Jerusalem', 'jerusalem'],
    ['India', 'Asia/Jerusalem', 'agra'],
    ['China', 'Asia/Jerusalem', 'beijing'],
    // …but a state or a country after a comma can mean a namesake
    ['Paris, Texas', 'Asia/Jerusalem', 'town'],
    ['London, Ontario, Canada', 'Asia/Jerusalem', 'town'],
    ['Paris, Texas', 'UTC', 'town'],
    ['ונציה, קליפורניה', 'Asia/Jerusalem', 'town'],
    ['Athens, GA', 'Asia/Jerusalem', 'town'],
    ['San Francisco, CA', 'Asia/Jerusalem', 'sanFrancisco'],
    ['New York, NY', 'Asia/Jerusalem', 'newYork'],
    ['Dahab, Egypt', 'Asia/Jerusalem', 'beach'],
    ['סיני', 'Asia/Jerusalem', 'beach'],
    ['Amalfi Coast, Italy', 'Asia/Jerusalem', 'beach'],
    ['בודרום, טורקיה', 'Asia/Jerusalem', 'beach'],
    ['Zakopane, Poland', 'Asia/Jerusalem', 'mountains'],
    ['Sedona, Arizona', 'Asia/Jerusalem', 'desert'],
    // typed at home: the organiser's own time zone says nothing about the place
    ['Krakow', 'Asia/Jerusalem', 'town'],
    ['תל־אביב', 'Asia/Jerusalem', 'telAviv'],
    ["לוס אנג'לס", 'America/Los_Angeles', 'losAngeles'],
  ])('%s (%s) shows %s', (destination, zone, scene) =>
    expect(sceneFor(destination, zone)).toBe(scene),
  );
});

describe('sceneFor a city in either language', () => {
  it.each([
    ['Hong Kong', 'הונג קונג', 'hongKong'],
    ['Macau', 'מקאו', 'macau'],
    ['Kuala Lumpur, Malaysia', 'קואלה לומפור', 'kualaLumpur'],
    ['Seoul, South Korea', 'סיאול', 'seoul'],
    ['Osaka, Japan', 'אוסקה', 'osaka'],
    ['Kyoto, Japan', 'קיוטו', 'kyoto'],
    ['Taipei, Taiwan', 'טאיפיי', 'taipei'],
    ['Shanghai, China', 'שנגחאי', 'shanghai'],
    ['Beijing, China', "בייג'ינג", 'beijing'],
    ['New Delhi, India', 'דלהי', 'delhi'],
    ['Agra, India', 'אגרה', 'agra'],
    ['Mumbai, India', 'מומבאי', 'mumbai'],
    ['Jaipur, India', "ג'איפור", 'jaipur'],
    ['Phuket, Thailand', 'פוקט', 'phuket'],
    ['Ubud, Bali', 'באלי', 'bali'],
    ['Ho Chi Minh City, Vietnam', "הו צ'י מין סיטי", 'hoChiMinhCity'],
    ['Cancún, Mexico', 'קנקון', 'cancun'],
    ['Miami Beach, Florida', 'מיאמי', 'miami'],
    ['Los Angeles, California', "לוס אנג'לס", 'losAngeles'],
    ['Las Vegas, Nevada', 'לאס וגאס', 'lasVegas'],
    ['Toronto, Canada', 'טורונטו', 'toronto'],
    ['Milan, Italy', 'מילאנו', 'milan'],
    ['Madrid, Spain', 'מדריד', 'madrid'],
    ['Florence, Italy', 'פירנצה', 'florence'],
    ['Dublin, Ireland', 'דבלין', 'dublin'],
    ['Munich, Germany', 'מינכן', 'munich'],
    ['Antalya, Turkey', 'אנטליה', 'antalya'],
    ['Cairo, Egypt', 'קהיר', 'cairo'],
    ['Jerusalem, Israel', 'ירושלים', 'jerusalem'],
    ['Tel Aviv-Yafo, Israel', 'תל אביב-יפו', 'telAviv'],
  ])('%s and %s show %s', (english, hebrew, scene) =>
    // typed at home, so only the name says where it is
    expect([english, hebrew].map((name) => sceneFor(name, 'Asia/Jerusalem'))).toEqual([
      scene,
      scene,
    ]),
  );
});

describe('lightAt', () => {
  const sun = { sunrise: '07:20', sunset: '17:20' };

  it.each([
    ['07:19', 'night'],
    ['07:20', 'morning'],
    ['09:20', 'day'],
    ['16:20', 'sunset'],
    ['17:49', 'sunset'],
    ['17:50', 'night'],
  ])('%s is %s', (now, light) => expect(lightAt(now, sun)).toBe(light));

  it('goes by usual hours when the sun times are unknown', () => {
    expect(lightAt('12:00', null)).toBe('day');
    expect(lightAt('23:00', null)).toBe('night');
  });

  it('is night all day in the polar night, and never in the midnight sun', () => {
    expect(lightAt('12:00', { sunrise: '00:00', sunset: '00:00' })).toBe('night');
    expect(lightAt('13:00', { sunrise: '00:00', sunset: '24:00' })).toBe('day');
    expect(lightAt('23:30', { sunrise: '00:00', sunset: '24:00' })).toBe('sunset');
  });

  it('stays day when the sun sets after midnight', () => {
    const far = { sunrise: '02:50', sunset: '00:10' };
    expect(lightAt('23:30', far)).toBe('day');
    expect(lightAt('01:00', far)).toBe('night');
  });
});

/** WCAG contrast of two hex colours. */
function contrast(a: string, b: string) {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const LIGHTS: Light[] = ['morning', 'day', 'sunset', 'night'];
const CONDITIONS: (WeatherCondition | null)[] = [
  null,
  'CLEAR',
  'CLOUDY',
  'FOG',
  'RAIN',
  'SNOW',
  'STORM',
];

describe('drawScene', () => {
  it('keeps the text readable on every sky (4.5:1)', () => {
    for (const light of LIGHTS)
      for (const condition of CONDITIONS) {
        const { sky } = drawScene({ scene: 'town', light, condition });
        // surface and ink, as in styles.css
        for (const color of sky)
          expect(
            contrast(light === 'night' ? '#ffffff' : '#10191b', color),
            `${light} ${condition}`,
          ).toBeGreaterThan(4.5);
      }
  });

  it.each(ALL_SCENES)('%s stays clear of the text, on wide screens too', (scene) => {
    const drawn = drawScene({
      scene,
      light: 'day',
      condition: 'CLEAR',
      before: 1600,
      after: 900,
    });
    const [dx, dy] = drawn.mover.from;
    const still = highest(drawn.scene, TEXT.right);
    expect(still.y, still.piece).toBeGreaterThanOrEqual(TEXT.y - 0.5);
    const mover = highest(drawn.mover.svg, TEXT.right - Math.min(0, dx));
    expect(mover.y + Math.min(0, dy), mover.piece).toBeGreaterThanOrEqual(TEXT.y - 0.5);
  });

  it('shows the whole block on a narrow phone, smaller, under a sky of full width', () => {
    const request = { scene: 'lisbon', light: 'day', condition: 'RAIN' } as const;
    const size = (svg: string | null) => /width="([\d.]+)" height="([\d.]+)"/.exec(svg!)!.slice(1);
    const small = drawScene({ ...request, fit: fitTo(312) });
    const full = drawScene({ ...request, fit: fitTo(430) });
    expect(size(small.scene)).toEqual(['312', '368']);
    expect(size(small.mover.svg)).toEqual(['312', '368']);
    expect(size(full.scene)).toEqual(['390', '460']);
    expect(small.clouds).toBe(full.clouds);
    expect(small.falling).toBe(full.falling);
  });

  it.each(ALL_SCENES)('%s brings its boat, tram or bird in above the buttons', (scene) => {
    const { mover } = drawScene({ scene, light: 'day', condition: 'CLEAR' });
    // the buttons and panels cover the bottom 22px; a wheel or a keel may touch them
    expect(lowest(mover.svg)).toBeLessThanOrEqual(SCENE_HEIGHT - 22 + 4);
  });

  it('promises no fine weather while the weather is unknown', () => {
    for (const light of LIGHTS) {
      const drawn = drawScene({ scene: 'city', light, condition: null });
      expect([drawn.heavens, drawn.stars, drawn.clouds]).toEqual([null, null, null]);
    }
    const sky = (light: Light, condition: WeatherCondition | null) =>
      drawScene({ scene: 'city', light, condition }).sky;
    for (const light of ['morning', 'day', 'sunset'] as const)
      expect(sky(light, null)).not.toEqual(sky(light, 'CLEAR'));
  });

  it('keeps the text readable on the clouds behind it (4.5:1)', () => {
    for (const condition of ['CLOUDY', 'RAIN', 'SNOW', 'STORM'] as const)
      for (const light of ['day', 'night'] as const) {
        const { sky, clouds } = drawScene({ scene: 'town', light, condition });
        const cloud = /fill="(#\w{6})" opacity="0.6"/.exec(clouds!)![1]!;
        expect(
          contrast(light === 'night' ? '#ffffff' : '#10191b', mix(sky[0], cloud, 0.6)),
          `${light} ${condition}`,
        ).toBeGreaterThan(4.5);
      }
  });

  it('draws bad weather as what it is', () => {
    const at = (condition: WeatherCondition, scene: SceneId = 'town') =>
      drawScene({ scene, light: 'day', condition });
    // lightning and a darker sky in a storm, not only more rain
    expect(at('STORM').heavens).not.toBeNull();
    expect(at('RAIN').heavens).toBeNull();
    expect(at('STORM').sky).not.toEqual(at('RAIN').sky);
    const night = (condition: WeatherCondition) =>
      drawScene({ scene: 'town', light: 'night', condition }).sky;
    expect(night('STORM')).not.toEqual(night('RAIN'));
    // fog lies over the scene and has no clouds with edges
    expect(CONDITIONS.filter((c) => c && at(c).mist)).toEqual(['FOG']);
    expect(at('FOG').clouds).toBeNull();
    // snow lies on the roofs
    expect(at('SNOW').scene).toContain('#fbfdfd');
    expect(at('CLOUDY').scene).not.toContain('#fbfdfd');
    // …but not on the water
    const shallows = /fill="#abdbd8"/;
    expect(at('SNOW', 'beach').scene).toMatch(shallows);
    // no open parasol and no balloon in the rain
    expect(at('RAIN', 'beach').scene).not.toBe(at('CLOUDY', 'beach').scene);
    expect(at('STORM').mover.svg).not.toBe(at('CLOUDY').mover.svg);
    expect(at('STORM').mover.from).toEqual([-70, 10]);
  });

  it('keeps fog and lightning off the text', () => {
    const wide = { scene: 'town', light: 'day', before: 1600, after: 900 } as const;
    const { mist } = drawScene({ ...wide, condition: 'FOG' });
    expect(highest(mist!, TEXT.right).y).toBeGreaterThanOrEqual(TEXT.y);
    const { heavens } = drawScene({ ...wide, condition: 'STORM' });
    expect(highest(heavens!, BLOCK - 36).y).toBe(Infinity);
  });

  it('has something falling only in rain, storms and snow', () => {
    const falls = CONDITIONS.filter(
      (condition) => drawScene({ scene: 'city', light: 'day', condition }).falling,
    );
    expect(falls).toEqual(['RAIN', 'SNOW', 'STORM']);
  });

  it('loops by the same distances as the CSS', () => {
    const css = readFileSync('src/styles.css', 'utf8');
    expect(css).toContain(`transform: translate(-${LEAN}px, ${FALL}px);`);
    expect(css).toContain(`transform: translateY(${FALL}px);`);
    expect(css).toContain(`margin-inline-end: -${MARGIN}px;`);
    // the text's end, on the narrowest layout's 16px margins
    expect(css).toContain(`min(100% - ${BLOCK - TEXT.right - 16}px, 28rem)`);
  });

  it('twinkles only on clear nights', () => {
    expect(drawScene({ scene: 'city', light: 'night', condition: 'CLEAR' }).stars).not.toBeNull();
    expect(drawScene({ scene: 'city', light: 'night', condition: 'RAIN' }).stars).toBeNull();
    expect(drawScene({ scene: 'city', light: 'day', condition: 'CLEAR' }).stars).toBeNull();
  });

  it('turns the scene around for Hebrew, but never the clock face', () => {
    const drawn = drawScene({
      scene: 'london',
      light: 'day',
      condition: null,
      mirrored: true,
      before: 100,
    });
    expect(drawn.mover.from[0]).toBeLessThan(0); // the bus comes from the other side
    // the whole scene, then Big Ben back
    expect(drawn.scene.match(/scale\(-1 1\)/g)).toHaveLength(2);
    expect(drawn.scene).toContain('viewBox="0 ');
  });
});

describe('the pictures of a scene', () => {
  const plain = { scene: 'paris', light: 'day', condition: null } as const;

  it('puts a new one on top, and keeps the list when nothing changed', () => {
    const one = firstPicture(plain);
    expect(withPicture(one, { ...plain })).toBe(one);
    const two = withPicture(one, { ...plain, condition: 'RAIN' });
    expect(two.map((p) => [p.id, p.news])).toEqual([
      [0, true],
      [1, true],
    ]);
    expect(withPicture(two, { ...plain, condition: 'RAIN', light: 'sunset' }).at(-1)!.news).toBe(
      false,
    );
  });

  it('drops only what a picture covers when changes come quickly', () => {
    const back = withPicture(
      withPicture(firstPicture(plain), { ...plain, condition: 'RAIN' }),
      plain,
    );
    expect(settled(back, 1).map((p) => p.id)).toEqual([1, 2]);
    expect(settled(back, 2).map((p) => p.id)).toEqual([2]);
  });
});
