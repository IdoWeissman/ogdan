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
  removeScreenshot: 'Remove the screenshot',
  /** What can't be read yet, and what to do about it. */
  notYet:
    'Links to TikTok, Instagram, other sites and Google Maps lists can’t be opened yet. Their text or a screenshot works.',
  privacy:
    'The AI (Claude) reads the text and the picture, but not Google Maps links. Ogdan doesn’t keep them.',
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
  more: 'There are more places in it than these. Import the rest separately.',
  missed: {
    link: 'Some links couldn’t be opened, so their places aren’t here. Paste their text or add a screenshot.',
    limit:
      'Only the Google Maps links were read. You’ve reached today’s limit for the rest, so try again tomorrow.',
    off: 'Only the Google Maps links were read. The rest can’t be read on this server.',
    unanswered: 'Only the Google Maps links were read. Go back and find places again for the rest.',
  },
  places: 'Places found',
  onMaps: (name: string) => `On Google Maps: ${name}`,
  notOnMaps: 'Not found on Google Maps. It can be added without a place on the map.',
  onTrip: 'Already on the trip',
  addAs: 'Add them as',
  asIdeas: 'Ideas to vote on',
  asPlans: 'Plans',
  day: 'Day',
  add: (n: number) => (n === 0 ? 'Add places' : n === 1 ? 'Add 1 place' : `Add ${n} places`),
  adding: 'Adding…',
  addFailed: "Couldn't add them. Please try again.",
  addedIdeas: (n: number) =>
    n === 1 ? '1 idea added to Proposals.' : `${n} ideas added to Proposals.`,
  addedPlans: (n: number, where: string) =>
    n === 1 ? `1 place added: ${where}.` : `${n} places added: ${where}.`,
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
  removeScreenshot: 'הסרת צילום המסך',
  notYet:
    'עדיין אי אפשר לפתוח קישורים ל-TikTok, ל-Instagram, לאתרים אחרים ולרשימות של Google Maps. הטקסט שלהם או צילום מסך כן עובדים.',
  privacy:
    'ה-AI ‏(Claude) קורא את הטקסט ואת התמונה, אבל לא קישורי Google Maps. אוגדן לא שומר אותם.',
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
  more: 'יש בזה עוד מקומות חוץ מאלה. אפשר לייבא את השאר בנפרד.',
  missed: {
    link: 'חלק מהקישורים לא נפתחו, ולכן המקומות שלהם לא כאן. אפשר להדביק את הטקסט שלהם או להוסיף צילום מסך.',
    limit: 'נקראו רק קישורי Google Maps. הגעת למכסה היומית לשאר, אז אפשר לנסות שוב מחר.',
    off: 'נקראו רק קישורי Google Maps. את השאר אי אפשר לקרוא בשרת הזה.',
    unanswered: 'נקראו רק קישורי Google Maps. לשאר, חוזרים ומחפשים מקומות שוב.',
  },
  places: 'מקומות שנמצאו',
  onMaps: (name) => `ב-Google Maps: ${name}`,
  notOnMaps: 'לא נמצא ב-Google Maps. אפשר להוסיף בלי מיקום במפה.',
  onTrip: 'כבר בטיול',
  addAs: 'להוסיף בתור',
  asIdeas: 'רעיונות להצבעה',
  asPlans: 'תוכניות',
  day: 'יום',
  add: (n) => (n === 0 ? 'הוספת מקומות' : n === 1 ? 'הוספת מקום אחד' : `הוספת ${n} מקומות`),
  adding: 'מוסיפים…',
  addFailed: 'לא הצלחנו להוסיף אותם. אפשר לנסות שוב.',
  addedIdeas: (n) => (n === 1 ? 'רעיון אחד נוסף להצעות.' : `${n} רעיונות נוספו להצעות.`),
  addedPlans: (n, where) => (n === 1 ? `מקום אחד נוסף: ${where}.` : `${n} מקומות נוספו: ${where}.`),
  view: 'הצגה',
  app: {
    choosePhoto: 'בחירת צילום מסך',
    kind: 'מה יש בזה?',
    booking: 'הזמנה',
    places: 'מקומות לבקר בהם',
  },
};

export default { en, he };
