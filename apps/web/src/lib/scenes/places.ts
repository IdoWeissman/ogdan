export type SceneId =
  | 'lisbon'
  | 'paris'
  | 'rome'
  | 'london'
  | 'athens'
  | 'barcelona'
  | 'amsterdam'
  | 'prague'
  | 'berlin'
  | 'budapest'
  | 'vienna'
  | 'venice'
  | 'istanbul'
  | 'newYork'
  | 'tokyo'
  | 'dubai'
  | 'bangkok'
  | 'sydney'
  | 'singapore'
  | 'sanFrancisco'
  | 'town'
  | 'city'
  | 'beach'
  | 'mountains'
  | 'desert';

/** Cities with a drawing of their own: their names in English, Hebrew and their own language. */
const CITIES: readonly { scene: SceneId; zone: string; names: readonly string[] }[] = [
  { scene: 'lisbon', zone: 'Europe/Lisbon', names: ['lisbon', 'lisboa', 'ליסבון'] },
  { scene: 'paris', zone: 'Europe/Paris', names: ['paris', 'פריז', 'פריס'] },
  { scene: 'rome', zone: 'Europe/Rome', names: ['rome', 'roma', 'רומא'] },
  { scene: 'london', zone: 'Europe/London', names: ['london', 'לונדון'] },
  { scene: 'athens', zone: 'Europe/Athens', names: ['athens', 'athina', 'αθήνα', 'אתונה'] },
  { scene: 'barcelona', zone: 'Europe/Madrid', names: ['barcelona', 'ברצלונה'] },
  { scene: 'amsterdam', zone: 'Europe/Amsterdam', names: ['amsterdam', 'אמסטרדם'] },
  { scene: 'prague', zone: 'Europe/Prague', names: ['prague', 'praha', 'פראג'] },
  { scene: 'berlin', zone: 'Europe/Berlin', names: ['berlin', 'ברלין'] },
  { scene: 'budapest', zone: 'Europe/Budapest', names: ['budapest', 'בודפשט'] },
  { scene: 'vienna', zone: 'Europe/Vienna', names: ['vienna', 'wien', 'וינה'] },
  { scene: 'venice', zone: 'Europe/Rome', names: ['venice', 'venezia', 'ונציה'] },
  { scene: 'istanbul', zone: 'Europe/Istanbul', names: ['istanbul', 'איסטנבול'] },
  {
    scene: 'newYork',
    zone: 'America/New_York',
    names: ['new york', 'nyc', 'manhattan', 'brooklyn', 'ניו יורק'],
  },
  { scene: 'tokyo', zone: 'Asia/Tokyo', names: ['tokyo', '東京', 'טוקיו'] },
  { scene: 'dubai', zone: 'Asia/Dubai', names: ['dubai', 'דובאי'] },
  { scene: 'bangkok', zone: 'Asia/Bangkok', names: ['bangkok', 'בנגקוק'] },
  { scene: 'sydney', zone: 'Australia/Sydney', names: ['sydney', 'סידני'] },
  { scene: 'singapore', zone: 'Asia/Singapore', names: ['singapore', 'סינגפור'] },
  { scene: 'sanFrancisco', zone: 'America/Los_Angeles', names: ['san francisco', 'סן פרנסיסקו'] },
];

/** A trip to a whole country shows its best known city, when that has a drawing. */
const COUNTRIES: Readonly<Record<string, SceneId>> = {
  portugal: 'lisbon',
  פורטוגל: 'lisbon',
  france: 'paris',
  צרפת: 'paris',
  italy: 'rome',
  איטליה: 'rome',
  england: 'london',
  'united kingdom': 'london',
  uk: 'london',
  אנגליה: 'london',
  בריטניה: 'london',
  greece: 'athens',
  יוון: 'athens',
  netherlands: 'amsterdam',
  'the netherlands': 'amsterdam',
  holland: 'amsterdam',
  הולנד: 'amsterdam',
  'czech republic': 'prague',
  czechia: 'prague',
  "צ'כיה": 'prague',
  germany: 'berlin',
  גרמניה: 'berlin',
  hungary: 'budapest',
  הונגריה: 'budapest',
  austria: 'vienna',
  אוסטריה: 'vienna',
  turkey: 'istanbul',
  türkiye: 'istanbul',
  טורקיה: 'istanbul',
  japan: 'tokyo',
  יפן: 'tokyo',
  thailand: 'bangkok',
  תאילנד: 'bangkok',
  'united arab emirates': 'dubai',
  uae: 'dubai',
};

/** Everywhere else gets the kind of place it is. The first list with a match wins. */
const KINDS: readonly { scene: SceneId; names: readonly string[] }[] = [
  {
    scene: 'beach',
    names: [
      'beach',
      'island',
      'islands',
      'phuket',
      'koh samui',
      'krabi',
      'koh phangan',
      'bali',
      'maldives',
      'seychelles',
      'mauritius',
      'zanzibar',
      'cancun',
      'cancún',
      'tulum',
      'punta cana',
      'hawaii',
      'honolulu',
      'maui',
      'miami',
      'ibiza',
      'mallorca',
      'majorca',
      'santorini',
      'mykonos',
      'crete',
      'rhodes',
      'corfu',
      'kos',
      'zakynthos',
      'cyprus',
      'ayia napa',
      'paphos',
      'larnaca',
      'eilat',
      'algarve',
      'tenerife',
      'goa',
      'boracay',
      'fiji',
      'חוף',
      'האי',
      'איי',
      'פוקט',
      'קוסמוי',
      'קראבי',
      'באלי',
      'המלדיביים',
      'מלדיביים',
      'סיישל',
      'מאוריציוס',
      'זנזיבר',
      'קנקון',
      'הוואי',
      'מיאמי',
      'איביזה',
      'מיורקה',
      'סנטוריני',
      'מיקונוס',
      'כרתים',
      'רודוס',
      'קורפו',
      'קוס',
      'זקינתוס',
      'קפריסין',
      'איה נאפה',
      'פאפוס',
      'לרנקה',
      'אילת',
      'טנריף',
      'גואה',
    ],
  },
  {
    scene: 'mountains',
    names: [
      'alps',
      'dolomites',
      'zermatt',
      'chamonix',
      'innsbruck',
      'interlaken',
      'grindelwald',
      'st. moritz',
      'davos',
      'val thorens',
      'les arcs',
      'tignes',
      'ischgl',
      'bansko',
      'gudauri',
      'kazbegi',
      'andorra',
      'aspen',
      'banff',
      'whistler',
      'queenstown',
      'nepal',
      'kathmandu',
      'everest',
      'ladakh',
      'patagonia',
      'cortina',
      'אלפים',
      'האלפים',
      'דולומיטים',
      'הדולומיטים',
      'צרמט',
      'שאמוני',
      'אינסברוק',
      'אינטרלאקן',
      'ואל טורנס',
      'בנסקו',
      'גודאורי',
      'קזבגי',
      'אנדורה',
      'אספן',
      'באנף',
      'קווינסטאון',
      'נפאל',
      'קטמנדו',
      'פטגוניה',
      'החרמון',
    ],
  },
  {
    scene: 'desert',
    names: [
      'desert',
      'sahara',
      'wadi rum',
      'petra',
      'negev',
      'mitzpe ramon',
      'dead sea',
      'merzouga',
      'marrakech',
      'marrakesh',
      'sedona',
      'grand canyon',
      'monument valley',
      'death valley',
      'atacama',
      'namibia',
      'uluru',
      'מדבר',
      'המדבר',
      'סהרה',
      'ואדי רם',
      'פטרה',
      'הנגב',
      'מצפה רמון',
      'ים המלח',
      'מרקש',
      'גרנד קניון',
      'נמיביה',
    ],
  },
  {
    scene: 'city',
    names: [
      'hong kong',
      'shanghai',
      'beijing',
      'seoul',
      'osaka',
      'taipei',
      'kuala lumpur',
      'mumbai',
      'delhi',
      'jakarta',
      'manila',
      'melbourne',
      'toronto',
      'vancouver',
      'montreal',
      'chicago',
      'los angeles',
      'boston',
      'seattle',
      'philadelphia',
      'washington',
      'atlanta',
      'dallas',
      'houston',
      'las vegas',
      'mexico city',
      'sao paulo',
      'são paulo',
      'buenos aires',
      'frankfurt',
      'warsaw',
      'madrid',
      'milan',
      'milano',
      'doha',
      'abu dhabi',
      'tel aviv',
      'tel aviv-yafo',
      'johannesburg',
      'הונג קונג',
      'שנגחאי',
      'בייג׳ינג',
      'סיאול',
      'אוסקה',
      'טאיפיי',
      'קואלה לומפור',
      'מומבאי',
      'דלהי',
      'מלבורן',
      'טורונטו',
      'ונקובר',
      'מונטריאול',
      'שיקגו',
      'לוס אנג׳לס',
      'בוסטון',
      'סיאטל',
      'וושינגטון',
      'לאס וגאס',
      'מקסיקו סיטי',
      'סאו פאולו',
      'בואנוס איירס',
      'פרנקפורט',
      'ורשה',
      'מדריד',
      'מילאנו',
      'אבו דאבי',
      'תל אביב',
    ],
  },
];

/** Straight apostrophes and dashes, one space, lower case: how people type a name varies. */
const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[\u05BE\u2010-\u2015-]/g, ' ')
    .replace(/[\u05F3\u2018\u2019`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

/** Where `name` stands in `text` as whole words, or -1. */
function position(text: string, name: string): number {
  const wanted = plain(name);
  for (let from = 0; ;) {
    const i = text.indexOf(wanted, from);
    if (i < 0) return -1;
    const letter = (c: string | undefined) => c !== undefined && /[\p{L}\p{M}\p{N}]/u.test(c);
    if (!letter(text[i - 1]) && !letter(text[i + wanted.length])) return i;
    from = i + 1;
  }
}

/** The named place that comes first in the text; a trip to two cities shows the first one. */
function first<T extends { names: readonly string[] }>(text: string, list: readonly T[]): T | null {
  let best: T | null = null;
  let where = Infinity;
  for (const entry of list)
    for (const name of entry.names) {
      const i = position(text, name);
      if (i >= 0 && i < where) [best, where] = [entry, i];
    }
  return best;
}

/**
 * The scene for a trip's destination ("Lisbon, Portugal"). A city's own scene also needs the
 * trip's time zone to fit, so Paris in Texas doesn't get the Eiffel Tower; "UTC" means unknown.
 */
export function sceneFor(destination: string, timeZone: string): SceneId {
  const text = plain(destination);
  const own = first(
    text,
    CITIES.filter((c) => timeZone === 'UTC' || c.zone === timeZone),
  );
  if (own) return own.scene;
  if (Object.hasOwn(COUNTRIES, text)) return COUNTRIES[text]!;
  return KINDS.find((kind) => first(text, [kind]))?.scene ?? 'town';
}
