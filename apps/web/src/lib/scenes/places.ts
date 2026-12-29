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
  | 'hongKong'
  | 'macau'
  | 'kualaLumpur'
  | 'seoul'
  | 'osaka'
  | 'kyoto'
  | 'taipei'
  | 'beijing'
  | 'shanghai'
  | 'agra'
  | 'delhi'
  | 'mumbai'
  | 'jaipur'
  | 'phuket'
  | 'bali'
  | 'hoChiMinhCity'
  | 'cancun'
  | 'miami'
  | 'losAngeles'
  | 'lasVegas'
  | 'toronto'
  | 'milan'
  | 'florence'
  | 'madrid'
  | 'dublin'
  | 'munich'
  | 'antalya'
  | 'cairo'
  | 'jerusalem'
  | 'telAviv'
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
    names: ['paris', 'פריז', 'פריס', 'פאריז'],
    countries: ['france', 'צרפת'],
  },
  {
    scene: 'rome',
    zone: 'Europe/Rome',
    names: ['rome', 'roma', 'רומא'],
    countries: ['italy', 'italia', 'איטליה'],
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
    countries: ['spain', 'espana', 'ספרד'],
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
    countries: ['germany', 'deutschland', 'גרמניה'],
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
    countries: ['italy', 'italia', 'איטליה'],
  },
  {
    scene: 'istanbul',
    zone: 'Europe/Istanbul',
    names: ['istanbul', 'איסטנבול', 'אסטנבול'],
    countries: ['turkey', 'turkiye', 'טורקיה', 'תורכיה'],
  },
  {
    scene: 'newYork',
    zone: 'America/New_York',
    names: ['new york', 'new york city', 'nyc', 'manhattan', 'brooklyn', 'ניו יורק'],
    countries: ['united states', 'usa', 'us', 'ny', 'ארצות הברית', 'ארה"ב'],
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
    countries: [
      'united states',
      'usa',
      'us',
      'california',
      'ca',
      'קליפורניה',
      'ארצות הברית',
      'ארה"ב',
    ],
  },
  {
    scene: 'hongKong',
    zone: 'Asia/Hong_Kong',
    names: ['hong kong', 'hongkong', 'kowloon', '香港', 'הונג קונג', 'הונגקונג'],
    countries: [],
  },
  {
    scene: 'macau',
    zone: 'Asia/Macau',
    names: ['macau', 'macao', '澳門', 'מקאו', 'מאקאו'],
    countries: [],
  },
  {
    scene: 'kualaLumpur',
    zone: 'Asia/Kuala_Lumpur',
    names: ['kuala lumpur', 'קואלה לומפור'],
    countries: ['malaysia', 'מלזיה'],
  },
  {
    scene: 'seoul',
    zone: 'Asia/Seoul',
    names: ['seoul', '서울', 'סיאול'],
    countries: ['south korea', 'korea', 'דרום קוריאה', 'קוריאה'],
  },
  {
    scene: 'osaka',
    zone: 'Asia/Tokyo',
    names: ['osaka', '大阪', 'אוסקה', 'אוסאקה'],
    countries: ['japan', 'יפן'],
  },
  {
    scene: 'kyoto',
    zone: 'Asia/Tokyo',
    names: ['kyoto', '京都', 'קיוטו'],
    countries: ['japan', 'יפן'],
  },
  {
    scene: 'taipei',
    zone: 'Asia/Taipei',
    names: ['taipei', '台北', 'טאיפיי', 'טייפיי', 'טייפה'],
    countries: ['taiwan', 'טאיוואן', 'טייוואן'],
  },
  {
    scene: 'beijing',
    zone: 'Asia/Shanghai',
    names: ['beijing', 'peking', '北京', "בייג'ינג", "בייג'ין", 'בייגינג'],
    countries: ['china', 'סין'],
  },
  {
    scene: 'shanghai',
    zone: 'Asia/Shanghai',
    names: ['shanghai', '上海', 'שנגחאי', 'שנחאי'],
    countries: ['china', 'סין'],
  },
  {
    scene: 'agra',
    zone: 'Asia/Kolkata',
    names: ['agra', 'taj mahal', 'אגרה', "טאג' מהאל", "טאג' מאהל"],
    countries: ['india', 'הודו'],
  },
  {
    scene: 'delhi',
    zone: 'Asia/Kolkata',
    names: ['delhi', 'new delhi', 'דלהי', 'ניו דלהי'],
    countries: ['india', 'הודו'],
  },
  {
    scene: 'mumbai',
    zone: 'Asia/Kolkata',
    names: ['mumbai', 'bombay', 'מומבאי', 'בומביי'],
    countries: ['india', 'הודו'],
  },
  {
    scene: 'jaipur',
    zone: 'Asia/Kolkata',
    names: ['jaipur', "ג'איפור"],
    countries: ['india', 'הודו'],
  },
  {
    scene: 'phuket',
    zone: 'Asia/Bangkok',
    names: ['phuket', 'phang nga', 'פוקט'],
    countries: ['thailand', 'תאילנד'],
  },
  {
    scene: 'bali',
    zone: 'Asia/Makassar',
    names: ['bali', 'ubud', 'denpasar', 'seminyak', 'canggu', 'באלי', 'אובוד'],
    countries: ['indonesia', 'אינדונזיה'],
  },
  {
    scene: 'hoChiMinhCity',
    zone: 'Asia/Ho_Chi_Minh',
    names: [
      'ho chi minh city',
      'ho chi minh',
      'hcmc',
      'saigon',
      'הו צי מין',
      'הו צי מין סיטי',
      "הו צ'י מין",
      "הו צ'י מין סיטי",
      'סייגון',
    ],
    countries: ['vietnam', 'וייטנאם', 'ויאטנם', 'ויטנאם'],
  },
  {
    scene: 'cancun',
    zone: 'America/Cancun',
    names: ['cancun', 'chichen itza', 'קנקון', "צ'יצ'ן איצה"],
    countries: ['mexico', 'מקסיקו'],
  },
  {
    scene: 'miami',
    zone: 'America/New_York',
    names: ['miami', 'miami beach', 'מיאמי', "מיאמי ביץ'"],
    countries: ['florida', 'fl', 'united states', 'usa', 'us', 'פלורידה', 'ארצות הברית', 'ארה"ב'],
  },
  {
    scene: 'losAngeles',
    zone: 'America/Los_Angeles',
    names: ['los angeles', 'hollywood', 'santa monica', "לוס אנג'לס", 'לוס אנגלס', 'הוליווד'],
    countries: [
      'california',
      'ca',
      'united states',
      'usa',
      'us',
      'קליפורניה',
      'ארצות הברית',
      'ארה"ב',
    ],
  },
  {
    scene: 'lasVegas',
    zone: 'America/Los_Angeles',
    names: ['las vegas', 'vegas', 'לאס וגאס', 'לאס ווגאס'],
    countries: ['nevada', 'nv', 'united states', 'usa', 'us', 'נבדה', 'ארצות הברית', 'ארה"ב'],
  },
  {
    scene: 'toronto',
    zone: 'America/Toronto',
    names: ['toronto', 'טורונטו'],
    countries: ['canada', 'ontario', 'on', 'קנדה', 'אונטריו'],
  },
  {
    scene: 'milan',
    zone: 'Europe/Rome',
    names: ['milan', 'milano', 'מילאנו', 'מילנו'],
    countries: ['italy', 'italia', 'איטליה'],
  },
  {
    scene: 'florence',
    zone: 'Europe/Rome',
    names: ['florence', 'firenze', 'פירנצה'],
    countries: ['italy', 'italia', 'איטליה'],
  },
  {
    scene: 'madrid',
    zone: 'Europe/Madrid',
    names: ['madrid', 'מדריד'],
    countries: ['spain', 'espana', 'ספרד'],
  },
  {
    scene: 'dublin',
    zone: 'Europe/Dublin',
    names: ['dublin', 'דבלין'],
    countries: ['ireland', 'אירלנד'],
  },
  {
    scene: 'munich',
    zone: 'Europe/Berlin',
    names: ['munich', 'munchen', 'מינכן'],
    countries: ['germany', 'deutschland', 'גרמניה'],
  },
  {
    scene: 'antalya',
    zone: 'Europe/Istanbul',
    names: ['antalya', 'אנטליה'],
    countries: ['turkey', 'turkiye', 'טורקיה', 'תורכיה'],
  },
  {
    scene: 'cairo',
    zone: 'Africa/Cairo',
    names: ['cairo', 'giza', 'קהיר', 'גיזה'],
    countries: ['egypt', 'מצרים'],
  },
  {
    scene: 'jerusalem',
    zone: 'Asia/Jerusalem',
    names: ['jerusalem', 'ירושלים'],
    countries: ['israel', 'ישראל'],
  },
  {
    scene: 'telAviv',
    zone: 'Asia/Jerusalem',
    names: [
      'tel aviv',
      'telaviv',
      'tlv',
      'tel aviv yafo',
      'jaffa',
      'ת"א',
      'תל אביב',
      'תל אביב יפו',
      'יפו',
    ],
    countries: ['israel', 'ישראל'],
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
      'koh samui',
      'krabi',
      'koh phangan',
      'maldives',
      'seychelles',
      'mauritius',
      'zanzibar',
      'tulum',
      'punta cana',
      'hawaii',
      'honolulu',
      'maui',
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
      'sinai',
      'dahab',
      'sharm el sheikh',
      'nuweiba',
      'taba',
      'hurghada',
      'marsa alam',
      'bodrum',
      'marmaris',
      'fethiye',
      'alanya',
      'amalfi',
      'positano',
      'capri',
      'sardinia',
      'sicily',
      'cinque terre',
      'french riviera',
      "côte d'azur",
      "cote d'azur",
      'cannes',
      'saint tropez',
      'costa brava',
      'costa del sol',
      'marbella',
      'corsica',
      'malta',
      'gran canaria',
      'lanzarote',
      'fuerteventura',
      'madeira',
      'menorca',
      'formentera',
      'naxos',
      'paros',
      'milos',
      'halkidiki',
      'chalkidiki',
      'limassol',
      'protaras',
      'hvar',
      'budva',
      'varna',
      'burgas',
      'batumi',
      'pattaya',
      'koh tao',
      'koh lanta',
      'koh chang',
      'phi phi',
      'langkawi',
      'lombok',
      'palawan',
      'el nido',
      'siargao',
      'phu quoc',
      'nha trang',
      'okinawa',
      'bora bora',
      'tahiti',
      'gold coast',
      'byron bay',
      'playa del carmen',
      'cozumel',
      'cabo san lucas',
      'bahamas',
      'jamaica',
      'barbados',
      'aruba',
      'puerto rico',
      'key west',
      'חוף',
      'האי',
      'איי',
      'קוסמוי',
      'קראבי',
      'המלדיביים',
      'מלדיביים',
      'סיישל',
      'מאוריציוס',
      'זנזיבר',
      'הוואי',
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
      'סיני',
      'דהב',
      'שארם א שייח',
      'שארם',
      'נואיבה',
      'טאבה',
      'הורגדה',
      'בודרום',
      'מרמריס',
      'פתחייה',
      'אלניה',
      'חוף אמלפי',
      'אמלפי',
      'פוזיטאנו',
      'קפרי',
      'סרדיניה',
      'סיציליה',
      "צ'ינקווה טרה",
      'הריביירה',
      'קאן',
      'קוסטה בראווה',
      'קוסטה דל סול',
      'קורסיקה',
      'מלטה',
      'לנזרוטה',
      'מדיירה',
      'נקסוס',
      'פארוס',
      'חלקידיקי',
      'לימסול',
      'פרוטראס',
      'ורנה',
      'בורגס',
      'בטומי',
      'פטאיה',
      'קו טאו',
      'קופנגן',
      'לנגקאווי',
      'לומבוק',
      'פלאוואן',
      'אוקינאווה',
      'פלאיה דל כרמן',
      'איי הבהאמה',
      "ג'מייקה",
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
      'tyrol',
      'tirol',
      'kitzbühel',
      'kitzbuhel',
      'mayrhofen',
      'sölden',
      'solden',
      'saalbach',
      'zell am see',
      'garmisch partenkirchen',
      'lauterbrunnen',
      'courchevel',
      'méribel',
      'meribel',
      "val d'isère",
      "val d'isere",
      "alpe d'huez",
      'cervinia',
      'livigno',
      'madonna di campiglio',
      'val gardena',
      'zakopane',
      'tatras',
      'borovets',
      'pamporovo',
      'svaneti',
      'mestia',
      'pyrenees',
      'hermon',
      'vail',
      'breckenridge',
      'jackson hole',
      'lake tahoe',
      'yosemite',
      'yellowstone',
      'rocky mountains',
      'rockies',
      'machu picchu',
      'bariloche',
      'el chaltén',
      'el chalten',
      'torres del paine',
      'himalayas',
      'pokhara',
      'annapurna',
      'kilimanjaro',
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
      'טירול',
      'מאיירהופן',
      'זאלבאך',
      'צל אם זה',
      'לאוטרברונן',
      'קורשבל',
      "ואל ד'יזר",
      "צ'רוויניה",
      'ליביניו',
      'זקופנה',
      'הטטרה',
      'בורובץ',
      'פמפורובו',
      'סוונטי',
      'מסטיה',
      'הפירנאים',
      'חרמון',
      'וייל',
      'יוסמיטי',
      'ילוסטון',
      'הרי הרוקי',
      "מאצ'ו פיצ'ו",
      "ברילוצ'ה",
      'ההימלאיה',
      'פוקרה',
      'אנאפורנה',
      "קילימנג'רו",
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
      'arava',
      'timna',
      'masada',
      'ein gedi',
      'siwa',
      'agafay',
      'ouarzazate',
      'zagora',
      'liwa',
      'alula',
      'moab',
      'joshua tree',
      'arizona',
      'antelope canyon',
      'palm springs',
      'alice springs',
      'gobi',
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
      'נגב',
      'הערבה',
      'תמנע',
      'מצדה',
      'עין גדי',
      'סיווה',
      'אריזונה',
      'מואב',
      'אנטילופ קניון',
      'מוניומנט ואלי',
      'עמק המוות',
      'אטקמה',
    ],
  },
  {
    scene: 'city',
    names: [
      'jakarta',
      'manila',
      'melbourne',
      'vancouver',
      'montreal',
      'chicago',
      'boston',
      'seattle',
      'philadelphia',
      'washington',
      'atlanta',
      'dallas',
      'houston',
      'mexico city',
      'sao paulo',
      'são paulo',
      'buenos aires',
      'frankfurt',
      'warsaw',
      'doha',
      'abu dhabi',
      'johannesburg',
      'מלבורן',
      'ונקובר',
      'מונטריאול',
      'שיקגו',
      'בוסטון',
      'סיאטל',
      'וושינגטון',
      'מקסיקו סיטי',
      'סאו פאולו',
      'בואנוס איירס',
      'פרנקפורט',
      'ורשה',
      'וורשה',
      'אבו דאבי',
    ],
  },
];

/**
 * States, provinces and countries with a town named after one of the cities above. After a comma
 * they say which one is meant ("Paris, Texas"); any other name there is the trip's next stop.
 */
const NAMESAKES: readonly string[] = (
  'alabama|al|arkansas|ar|california|ca|colorado|co|connecticut|ct|delaware|de|florida|fl|georgia|ga|' +
  'idaho|id|illinois|il|indiana|in|iowa|ia|kansas|ks|kentucky|ky|louisiana|la|maine|me|maryland|md|' +
  'massachusetts|ma|michigan|mi|minnesota|mn|mississippi|ms|missouri|mo|montana|mt|nebraska|ne|nevada|nv|' +
  'new hampshire|nh|new jersey|nj|new mexico|nm|az|ny|north carolina|nc|north dakota|nd|ohio|oh|oklahoma|ok|' +
  'oregon|or|pennsylvania|pa|south carolina|sc|south dakota|sd|tennessee|tn|texas|tx|vermont|vt|' +
  'virginia|va|west virginia|wv|wisconsin|wi|wyoming|wy|usa|us|united states|' +
  'ontario|on|quebec|qc|nova scotia|ns|new brunswick|nb|manitoba|saskatchewan|canada|' +
  'venezuela|philippines|colombia|south africa|' +
  "אלבמה|ארקנסו|קליפורניה|קולורדו|קונטיקט|דלאוור|פלורידה|ג'ורג'יה|איידהו|אילינוי|אינדיאנה|" +
  "איווה|קנזס|קנטקי|לואיזיאנה|מיין|מרילנד|מסצ'וסטס|מישיגן|מינסוטה|מיסיסיפי|מיזורי|מונטנה|נברסקה|נבדה|" +
  "ניו המפשייר|ניו ג'רזי|ניו מקסיקו|צפון קרוליינה|אוהיו|אוקלהומה|אורגון|פנסילבניה|דרום קרוליינה|טנסי|טקסס|" +
  'ורמונט|וירג\'יניה|ויסקונסין|ויומינג|ארצות הברית|ארה"ב|אונטריו|קוויבק|נובה סקוטיה|קנדה|ונצואלה|' +
  'הפיליפינים|קולומביה|דרום אפריקה'
).split('|');

/** The city and the state: after a comma, as in "Buffalo, New York", it isn't a stop. */
const NEW_YORK: readonly string[] = ['new york', 'ניו יורק'];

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
      'haifa',
      'nazareth',
      'tiberias',
      'safed',
      'luxor',
      'amman',
      'fez',
      'casablanca',
      'tunis',
      'muscat',
      'חיפה',
      'נצרת',
      'טבריה',
      'צפת',
      'עכו',
      'לוקסור',
      'עמאן',
      'פאס',
      'קזבלנקה',
    ],
  },
];

/** "Kyōto" as "Kyoto". */
const unaccented = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');

/** No accents, straight apostrophes and dashes, one space, lower case: how people type varies. */
const plain = (text: string) =>
  unaccented(text)
    .toLowerCase()
    .replace(/[\u05BE\u2010-\u2015-]/g, ' ')
    .replace(/[\u05F3\u2018\u2019`]/g, "'")
    .replace(/[\u05F4\u201C\u201D]/g, '"')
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

interface Stop {
  name: string;
  /** A comma leads to it: "Paris, Texas" can be one place, "Paris & Texas" is two. */
  comma: boolean;
}

const COMMA = /^[,(]$/;
/** A Hebrew "and" is a letter on the next word, which can itself begin with it, as Vegas does. */
const BETWEEN =
  /([,(;&+/\u2192]|\s[-\u2013\u2014]\s|\band\b|\bto\b|(?<=[^\s,(;&+/\u2192])\s+ו(?!ו?גאס)[-\u05BE\s]?(?=[א-ת]{2}))/i;

/** The places a destination names, in order, without the year of "Tokyo 2027" or a ZIP code. */
function stopsOf(destination: string): Stop[] {
  const pieces = unaccented(destination)
    .replace(/\b(20\d\d|\d{5})\b|\)/g, ' ')
    .split(BETWEEN);
  return pieces
    .map((piece, i) => ({ name: plain(piece), comma: COMMA.test(pieces[i - 1] ?? '') }))
    .filter(({ name }, i) => i % 2 === 0 && name);
}

const named = (names: readonly string[], name: string) => names.some((n) => plain(n) === name);
const mentioned = (names: readonly string[], text: string) =>
  names.some((name) => position(text, name) >= 0);

/** Whether a comma puts the stop at `i` in a state or country with namesakes: "Paris, Texas". */
const inNamesake = (stops: readonly Stop[], i: number) => {
  const next = stops[i + 1];
  return !!next?.comma && named(NAMESAKES, next.name);
};

/** The city with a drawing that the stop at `i` is, and not another place with its name. */
function cityAt(stops: readonly Stop[], i: number, timeZone: string): SceneId | undefined {
  const { name, comma } = stops[i]!;
  if (comma && named(NEW_YORK, name)) return undefined;
  // New York itself has no namesake: "New York, Florida" is two stops
  const elsewhere = inNamesake(stops, i) && !named(NEW_YORK, name);
  const text = stops.map((stop) => stop.name).join(', ');
  return CITIES.find((c) => {
    if (elsewhere && !named(c.countries, stops[i + 1]!.name)) return false;
    if (named(c.names, name)) return true;
    // more than the name, as in "Central London": its country or time zone has to fit
    return (
      mentioned(c.names, name) &&
      (timeZone === 'UTC' || c.zone === timeZone || mentioned(c.countries, text))
    );
  })?.scene;
}

const SHORE_NAMES = ['beach', 'island', 'חוף', 'אי'];

/** What the stop at `i` shows by its own name: its drawing, or the kind of place or town it is. */
function sceneAt(stops: readonly Stop[], i: number, timeZone: string): SceneId | undefined {
  const { name, comma } = stops[i]!;
  // "Patong Beach, Phuket" is a part of the city after its comma
  const partOf =
    stops[i + 1]?.comma && mentioned(SHORE_NAMES, name)
      ? cityAt(stops, i + 1, timeZone)
      : undefined;
  return (
    partOf ??
    cityAt(stops, i, timeZone) ??
    // the state isn't an island
    KINDS.find((kind) => name !== 'rhode island' && mentioned(kind.names, name))?.scene ??
    // Cairo in Illinois isn't
    (inNamesake(stops, i) || (comma && named(NEW_YORK, name))
      ? undefined
      : (REGIONS.find((region) => named(region.cities, name))?.scene ??
        // "Las Vegas Strip" typed at home, where the time zone says nothing
        CITIES.find((c) => mentioned(c.names, name))?.scene))
  );
}

/**
 * The scene for a trip's destination ("Lisbon, Portugal"): the first of its stops that has one,
 * then its country's. A city's name isn't enough, or Paris in Texas would get the Eiffel Tower. A
 * typed destination keeps the organiser's own time zone ("UTC" means unknown), so the zone alone
 * can't rule a city out.
 */
export function sceneFor(destination: string, timeZone: string): SceneId {
  const stops = stopsOf(destination);
  for (const i of stops.keys()) {
    const scene = sceneAt(stops, i, timeZone);
    if (scene) return scene;
  }
  // a whole country, but not the one after the comma of "Nice, France"
  for (const [i, { name, comma }] of stops.entries()) {
    if (comma || inNamesake(stops, i)) continue;
    const country = [...CITIES, ...REGIONS].find((c) => named(c.countries, name));
    if (country) return country.scene;
  }
  const last = stops.at(-1);
  return REGIONS.find((region) => last && named(region.countries, last.name))?.scene ?? 'town';
}
