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
  | 'desert'
  | 'eastAsia'
  | 'oldCity';

interface City {
  scene: SceneId;
  zone: string;
  names: readonly string[];
  countries: readonly string[];
}

/**
 * Cities with a drawing of their own: their names in English, Hebrew and their own language. A
 * country's first city here also stands for the whole country.
 */
const CITIES: readonly City[] = [
  {
    scene: 'lisbon',
    zone: 'Europe/Lisbon',
    names: ['lisbon', 'lisboa', 'ליסבון'],
    countries: ['portugal', 'פורטוגל'],
  },
  {
    scene: 'paris',
    zone: 'Europe/Paris',
    names: ['paris', 'פריז', 'פריס'],
    countries: ['france', 'צרפת'],
  },
  {
    scene: 'rome',
    zone: 'Europe/Rome',
    names: ['rome', 'roma', 'רומא'],
    countries: ['italy', 'איטליה'],
  },
  {
    scene: 'london',
    zone: 'Europe/London',
    names: ['london', 'לונדון'],
    countries: [
      'united kingdom',
      'england',
      'uk',
      'great britain',
      'אנגליה',
      'בריטניה',
      'הממלכה המאוחדת',
    ],
  },
  {
    scene: 'athens',
    zone: 'Europe/Athens',
    names: ['athens', 'athina', 'αθήνα', 'אתונה'],
    countries: ['greece', 'יוון'],
  },
  {
    scene: 'barcelona',
    zone: 'Europe/Madrid',
    names: ['barcelona', 'ברצלונה'],
    countries: ['spain', 'ספרד'],
  },
  {
    scene: 'amsterdam',
    zone: 'Europe/Amsterdam',
    names: ['amsterdam', 'אמסטרדם'],
    countries: ['netherlands', 'the netherlands', 'holland', 'הולנד'],
  },
  {
    scene: 'prague',
    zone: 'Europe/Prague',
    names: ['prague', 'praha', 'פראג'],
    countries: ['czechia', 'czech republic', "צ'כיה"],
  },
  {
    scene: 'berlin',
    zone: 'Europe/Berlin',
    names: ['berlin', 'ברלין'],
    countries: ['germany', 'גרמניה'],
  },
  {
    scene: 'budapest',
    zone: 'Europe/Budapest',
    names: ['budapest', 'בודפשט'],
    countries: ['hungary', 'הונגריה'],
  },
  {
    scene: 'vienna',
    zone: 'Europe/Vienna',
    names: ['vienna', 'wien', 'וינה'],
    countries: ['austria', 'אוסטריה'],
  },
  {
    scene: 'venice',
    zone: 'Europe/Rome',
    names: ['venice', 'venezia', 'ונציה'],
    countries: ['italy', 'איטליה'],
  },
  {
    scene: 'istanbul',
    zone: 'Europe/Istanbul',
    names: ['istanbul', 'איסטנבול'],
    countries: ['turkey', 'türkiye', 'טורקיה'],
  },
  {
    scene: 'newYork',
    zone: 'America/New_York',
    names: ['new york', 'nyc', 'manhattan', 'brooklyn', 'ניו יורק'],
    countries: ['united states', 'usa', 'us', 'ארצות הברית', 'ארה"ב'],
  },
  {
    scene: 'tokyo',
    zone: 'Asia/Tokyo',
    names: ['tokyo', '東京', 'טוקיו'],
    countries: ['japan', 'יפן'],
  },
  {
    scene: 'dubai',
    zone: 'Asia/Dubai',
    names: ['dubai', 'דובאי'],
    countries: ['united arab emirates', 'uae', 'איחוד האמירויות'],
  },
  {
    scene: 'bangkok',
    zone: 'Asia/Bangkok',
    names: ['bangkok', 'בנגקוק'],
    countries: ['thailand', 'תאילנד'],
  },
  {
    scene: 'sydney',
    zone: 'Australia/Sydney',
    names: ['sydney', 'סידני'],
    countries: ['australia', 'אוסטרליה'],
  },
  { scene: 'singapore', zone: 'Asia/Singapore', names: ['singapore', 'סינגפור'], countries: [] },
  {
    scene: 'sanFrancisco',
    zone: 'America/Los_Angeles',
    names: ['san francisco', 'סן פרנסיסקו'],
    countries: ['united states', 'usa', 'us', 'ארצות הברית', 'ארה"ב'],
  },
];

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

/** Parts of the world with a town of their own. */
const REGIONS: readonly {
  scene: SceneId;
  countries: readonly string[];
  cities: readonly string[];
}[] = [
  {
    scene: 'eastAsia',
    countries: [
      'japan',
      'china',
      'south korea',
      'korea',
      'taiwan',
      'vietnam',
      'יפן',
      'סין',
      'קוריאה',
      'דרום קוריאה',
      'טאיוואן',
      'וייטנאם',
      'ויאטנם',
    ],
    cities: [
      'kyoto',
      'nara',
      'hiroshima',
      'sapporo',
      'fukuoka',
      'busan',
      "xi'an",
      'chengdu',
      'hangzhou',
      'suzhou',
      'hanoi',
      'hoi an',
      'קיוטו',
      'הירושימה',
      'האנוי',
      'הוי אן',
    ],
  },
  {
    scene: 'oldCity',
    countries: [
      'israel',
      'egypt',
      'jordan',
      'morocco',
      'tunisia',
      'algeria',
      'lebanon',
      'saudi arabia',
      'oman',
      'qatar',
      'kuwait',
      'bahrain',
      'ישראל',
      'מצרים',
      'ירדן',
      'מרוקו',
      'תוניסיה',
      "אלג'יריה",
      'לבנון',
      'ערב הסעודית',
      'סעודיה',
      'עומאן',
      'קטאר',
      'קטר',
      'כווית',
      'בחריין',
    ],
    cities: [
      'jerusalem',
      'haifa',
      'nazareth',
      'tiberias',
      'safed',
      'jaffa',
      'cairo',
      'luxor',
      'amman',
      'fez',
      'casablanca',
      'tunis',
      'muscat',
      'ירושלים',
      'חיפה',
      'נצרת',
      'טבריה',
      'צפת',
      'יפו',
      'עכו',
      'קהיר',
      'לוקסור',
      'עמאן',
      'פאס',
      'קזבלנקה',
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
 * The region whose country ends the destination ("Kyoto, Japan"), or whose places are all it names
 * ("Jerusalem"). Jordan in Minnesota and Cairo in Illinois are in neither.
 */
function regionOf(destination: string): SceneId | undefined {
  const parts = destination
    .split(/,|&|\+|\/|\band\b/i)
    .map(plain)
    .filter(Boolean);
  const last = parts.at(-1);
  return REGIONS.find(
    ({ countries, cities }) =>
      last &&
      (countries.includes(last) ||
        parts.every((part) => countries.includes(part) || cities.includes(part))),
  )?.scene;
}

/**
 * The scene for a trip's destination ("Lisbon, Portugal"). A city's name isn't enough, or Paris in
 * Texas would get the Eiffel Tower: its country is named too, the trip is in its time zone ("UTC"
 * means unknown), or the name is all there is. A typed destination keeps the organiser's own time
 * zone, so the zone alone can't rule a city out.
 */
export function sceneFor(destination: string, timeZone: string): SceneId {
  const text = plain(destination);
  // "Buffalo, New York" is in the state, not the city
  const place = plain(destination.split(',')[0]!);
  const rest = plain(destination.split(',').slice(1).join(','));
  const own = first(
    place,
    CITIES.filter(
      (c) =>
        timeZone === 'UTC' ||
        c.zone === timeZone ||
        c.countries.some((name) => position(rest, name) >= 0) ||
        c.names.some((name) => plain(name) === text),
    ),
  );
  if (own) return own.scene;
  const country = CITIES.find((c) => c.countries.some((name) => plain(name) === text));
  if (country) return country.scene;
  // the state isn't an island
  const kind = text.replace('rhode island', '');
  return KINDS.find((k) => first(kind, [k]))?.scene ?? regionOf(destination) ?? 'town';
}
