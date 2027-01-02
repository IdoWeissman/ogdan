import type { Translation } from '../translation';

/** Import places: from a text, a screenshot or a Google Maps link to ideas or plans (web and app). */
const en = {
  title: 'Import places',
  intro:
    'Paste a chat’s answer, notes, the words of a post or Google Maps links, or add a screenshot. Ogdan finds the places, and you choose which to add.',
  text: 'Text or Google Maps links',
  textPlaceholder: 'Time Out Market for lunch, then the viewpoint in Graça…',
  screenshot: 'Screenshot',
  addScreenshot: 'Add a screenshot',
  screenshotHint: 'Drop it here, paste it, or choose a PNG or JPG.',
  /** On a touch screen. */
  screenshotHintTouch: 'Choose a PNG or JPG.',
  removeScreenshot: 'Remove the screenshot',
  /** What can't be read yet, and what to do about it. */
  notYet:
    'Links to TikTok, Instagram, other sites and Google Maps lists can’t be opened yet. Their text or a screenshot works.',
  privacy:
    'The AI (Claude) reads the text and the picture, but not Google Maps links. Ogdan doesn’t keep the text or the picture.',
  find: 'Find places',
  finding: 'Finding places…',
  findingLong: 'Reading it and looking up each place on Google Maps…',
  none: 'No places found in that. Try a part that names them, or a clearer screenshot.',
  readFailed: "Couldn't read that. Please try again.",
  tooLarge: 'Pictures can be up to 5 MB.',
  picturesOnly: 'Only PNG and JPG pictures can be read.',
  tooLong: (max: string) =>
    `That’s longer than ${max} characters. Paste only the part with the places.`,
  foundTitle: (n: number) => (n === 1 ? '1 place found' : `${n} places found`),
  choose: 'Check them, and choose which to add.',
  allOnTrip: (n: number) =>
    n === 1 ? 'It’s on the trip already.' : 'They’re all on the trip already.',
  chosen: (n: number, of: number) => `${n} of ${of} chosen`,
  clearAll: 'Clear all',
  selectAll: 'Select all',
  discardAsk: 'Discard this import?',
  /** In the Add activity form. */
  several: 'Have a list or a screenshot? Import places',
  more: 'There are more places in it than these. Import the rest separately.',
  missed: {
    link: 'Some links couldn’t be opened, so their places aren’t here. Paste their text or add a screenshot.',
    limit:
      'Only the Google Maps links were read. You’ve reached today’s limit for the rest, so try again tomorrow.',
    off: 'Only the Google Maps links were read. The rest can’t be read on this server.',
    unanswered: 'Only the Google Maps links were read. Go back and find places again for the rest.',
  },
  places: 'Places found',
  onMaps: (place: string) => `On Google Maps: ${place}`,
  /** When that's another name than the source's. */
  onMapsAs: (name: string) => `Google calls it ${name}`,
  notOnMaps: 'Not on Google Maps, so no pin.',
  see: 'See on Google Maps',
  notThis: 'Not this place',
  noPin: 'Will be added without a pin.',
  putBack: 'Use the pin again',
  /** After one of these buttons, for screen readers: ": Belém Tower". */
  forPlace: (name: string) => `: ${name}`,
  onTrip: 'Already on the trip',
  addAs: 'Add them as',
  asIdeas: 'Ideas to vote on',
  asPlans: 'Plans',
  day: 'Day',
  addNone: 'Add places',
  addAsIdeas: (n: number) => (n === 1 ? 'Add 1 as an idea' : `Add ${n} as ideas`),
  addToday: (n: number) => `Add ${n} to today`,
  addToDay: (n: number, day: number) => `Add ${n} to Day ${day}`,
  addUnplanned: (n: number) => `Add ${n} to Unplanned`,
  adding: 'Adding…',
  addFailed: "Couldn't add them. Please try again.",
  addedIdeas: (n: number) =>
    n === 1 ? '1 idea added to Proposals.' : `${n} ideas added to Proposals.`,
  addedPlans: (n: number, where: string) =>
    n === 1 ? `1 place added: ${where}.` : `${n} places added: ${where}.`,
  /** After the two above. */
  unpinned: (n: number) =>
    n === 1 ? 'One was added without its pin.' : `${n} were added without their pins.`,
  view: 'View',
  /** Phone app only. */
  app: {
    choosePhoto: 'Choose a screenshot',
    /** Share to Ogdan: what the shared thing is. */
    kind: 'What’s in it?',
    booking: 'A booking',
    places: 'Places to go',
  },
};

const he: Translation<typeof en> = {
  title: 'ייבוא מקומות',
  intro:
    'מדביקים תשובה מצ׳אט, הערות, טקסט של פוסט או קישורי Google Maps, או מוסיפים צילום מסך. אוגדן מוצא את המקומות, ואתם בוחרים מה להוסיף.',
  text: 'טקסט או קישורי Google Maps',
  textPlaceholder: 'צהריים ב-Time Out Market, ואז התצפית בגראסה…',
  screenshot: 'צילום מסך',
  addScreenshot: 'הוספת צילום מסך',
  screenshotHint: 'גוררים לכאן, מדביקים, או בוחרים PNG או JPG.',
  screenshotHintTouch: 'בוחרים PNG או JPG.',
  removeScreenshot: 'הסרת צילום המסך',
  notYet:
    'עדיין אי אפשר לפתוח קישורים ל-TikTok, ל-Instagram, לאתרים אחרים ולרשימות של Google Maps. הטקסט שלהם או צילום מסך כן עובדים.',
  privacy:
    'ה-AI ‏(Claude) קורא את הטקסט ואת התמונה, אבל לא קישורי Google Maps. אוגדן לא שומר את הטקסט ולא את התמונה.',
  find: 'חיפוש מקומות',
  finding: 'מחפשים מקומות…',
  findingLong: 'קוראים ומחפשים כל מקום ב-Google Maps…',
  none: 'לא נמצאו בזה מקומות. אפשר לנסות חלק שמזכיר אותם בשם, או צילום מסך ברור יותר.',
  readFailed: 'לא הצלחנו לקרוא את זה. אפשר לנסות שוב.',
  tooLarge: 'תמונות יכולות להיות עד 5MB.',
  picturesOnly: 'אפשר לקרוא רק תמונות PNG ו-JPG.',
  tooLong: (max) => `הטקסט ארוך מ-${max} תווים. מדביקים רק את החלק עם המקומות.`,
  foundTitle: (n) => (n === 1 ? 'נמצא מקום אחד' : `נמצאו ${n} מקומות`),
  choose: 'כדאי לבדוק אותם ולבחור מה להוסיף.',
  allOnTrip: (n) => (n === 1 ? 'הוא כבר בטיול.' : 'כולם כבר בטיול.'),
  chosen: (n, of) => (n === 1 ? `נבחר מקום אחד מתוך ${of}` : `נבחרו ${n} מתוך ${of}`),
  clearAll: 'ניקוי הבחירה',
  selectAll: 'בחירת הכול',
  discardAsk: 'לוותר על הייבוא?',
  several: 'יש לכם רשימה או צילום מסך? ייבוא מקומות',
  more: 'יש בזה עוד מקומות חוץ מאלה. אפשר לייבא את השאר בנפרד.',
  missed: {
    link: 'חלק מהקישורים לא נפתחו, ולכן המקומות שלהם לא כאן. אפשר להדביק את הטקסט שלהם או להוסיף צילום מסך.',
    limit: 'נקראו רק קישורי Google Maps. הגעת למכסה היומית לשאר, אז אפשר לנסות שוב מחר.',
    off: 'נקראו רק קישורי Google Maps. את השאר אי אפשר לקרוא בשרת הזה.',
    unanswered: 'נקראו רק קישורי Google Maps. לשאר, חוזרים ומחפשים מקומות שוב.',
  },
  places: 'מקומות שנמצאו',
  onMaps: (place) => `ב-Google Maps: ${place}`,
  onMapsAs: (name) => `ב-Google Maps זה נקרא ${name}`,
  notOnMaps: 'לא נמצא ב-Google Maps, אז בלי סימון במפה.',
  see: 'הצגה ב-Google Maps',
  notThis: 'זה לא המקום',
  noPin: 'יתווסף בלי סימון במפה.',
  putBack: 'להחזיר את הסימון',
  forPlace: (name) => `: ${name}`,
  onTrip: 'כבר בטיול',
  addAs: 'להוסיף בתור',
  asIdeas: 'רעיונות להצבעה',
  asPlans: 'תוכניות',
  day: 'יום',
  addNone: 'הוספת מקומות',
  addAsIdeas: (n) => (n === 1 ? 'הוספת רעיון אחד' : `הוספת ${n} כרעיונות`),
  addToday: (n) => (n === 1 ? 'הוספת מקום אחד להיום' : `הוספת ${n} מקומות להיום`),
  addToDay: (n, day) => (n === 1 ? `הוספת מקום אחד ליום ${day}` : `הוספת ${n} מקומות ליום ${day}`),
  addUnplanned: (n) => (n === 1 ? 'הוספת מקום אחד בלי יום' : `הוספת ${n} מקומות בלי יום`),
  adding: 'מוסיפים…',
  addFailed: 'לא הצלחנו להוסיף אותם. אפשר לנסות שוב.',
  addedIdeas: (n) => (n === 1 ? 'רעיון אחד נוסף להצעות.' : `${n} רעיונות נוספו להצעות.`),
  addedPlans: (n, where) => (n === 1 ? `מקום אחד נוסף: ${where}.` : `${n} מקומות נוספו: ${where}.`),
  unpinned: (n) => (n === 1 ? 'אחד נוסף בלי סימון במפה.' : `${n} נוספו בלי סימון במפה.`),
  view: 'הצגה',
  app: {
    choosePhoto: 'בחירת צילום מסך',
    kind: 'מה יש בזה?',
    booking: 'הזמנה',
    places: 'מקומות לבקר בהם',
  },
};

export default { en, he };
