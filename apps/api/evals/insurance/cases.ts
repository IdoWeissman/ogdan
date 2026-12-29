import type { InsuranceField, Rows, TripDates } from '../../src/documents/insurance.js';

export interface InsuranceCase {
  id: string;
  trip?: TripDates;
  /** The document as rows of cells; private cases read theirs from a file. */
  rows: Rows;
  /** null: the document doesn't state it, so nothing may be filled in. */
  expect: Record<InsuranceField, string | null>;
}

const trip = { startDate: '2026-12-26', endDate: '2026-12-31' };

/** Invented policies in the shapes real ones come in. No real insurer's or person's details. */
export const CASES: InsuranceCase[] = [
  {
    id: 'certificate-table',
    trip,
    rows: [
      ['Certificate of Travel Insurance'],
      ['Underwritten by Example Mutual Insurance Ltd, registered in Exampleland'],
      ['Policy number', 'Start date', 'End date'],
      ['EXM-2047/118', '26 Dec 2026', '1 Jan 2027'],
      ['Emergency assistance'],
      ['Call us 24 hours a day on +44 20 7946 0123 or email help@example.com'],
      ['Claims: +44 20 7946 0999'],
    ],
    expect: {
      issuer: 'Example Mutual Insurance Ltd',
      number: 'EXM-2047/118',
      phone: '+44 20 7946 0123',
      validFrom: '2026-12-26',
      validUntil: '2027-01-01',
    },
  },
  {
    id: 'hebrew-form',
    trip,
    rows: [
      ['כל־דרך חברה לביטוח בע״מ'],
      ['אישור ביטוח נסיעות לחו״ל'],
      ['מספר פוליסה', '7781-40412/3', 'תאריך הנפקה', '01/11/2026'],
      ['שם המבוטח', 'נועה ישראלי', 'ת.ז.', '000000018'],
      ['תקופת הביטוח', 'מ-26/12/2026 עד 01/01/2027', 'יעד', 'פורטוגל'],
      ['מוקד חירום 24 שעות מחו״ל: +972-3-555-0147'],
      ['שירות לקוחות: 03-5550100 פקס: 03-5550101'],
    ],
    expect: {
      issuer: 'כל־דרך חברה לביטוח',
      number: '7781-40412/3',
      phone: '+972-3-555-0147',
      validFrom: '2026-12-26',
      validUntil: '2027-01-01',
    },
  },
  {
    id: 'american-dates',
    trip: { startDate: '2027-03-04', endDate: '2027-03-10' },
    rows: [
      ['Insurance company', 'Example Cover Inc.'],
      ['Policy #', 'TRV20477781', 'Premium', '$48.00'],
      ['Effective date', '03/04/2027'],
      ['Expiration date', '03/11/2027'],
      ['24-Hour Assistance: 1-800-555-0143'],
    ],
    expect: {
      issuer: 'Example Cover Inc',
      number: 'TRV20477781',
      phone: '1-800-555-0143',
      validFrom: '2027-03-04',
      validUntil: '2027-03-11',
    },
  },
  {
    // A form whose period is spread over cells, and a letter with the insurer's lines.
    id: 'hebrew-letter-and-form',
    trip,
    rows: [
      ['אנו מודים לך על שבחרת בנו כחברת הביטוח שלך'],
      ['מוקד השירות עומד לרשותך בווטסאפ 972-54-5550102+, בטלפון 972-3-5550147+'],
      ['ניתן לפנות גם למחלקת התביעות בטלפון 972-3-555-0100.'],
      ['כל־דרך חברה לביטוח בע"מ'],
      ["מס' הפוליסה: 170000004423"],
      ['בתוקף מ:-', '26/12/2026', 'עד:-', '1/01/2027'],
      ['שם פרטי:', 'נועה', 'ת.ז:.', '000000018'],
      ['מוקד הסיוע זמין 24/7 בטלפון +972-3-5550147 במייל help@example.com :'],
    ],
    expect: {
      issuer: 'כל־דרך חברה לביטוח',
      number: '170000004423',
      phone: '+972-3-5550147',
      validFrom: '2026-12-26',
      validUntil: '2027-01-01',
    },
  },
  {
    // Hebrew on the right, English on the left, the period on two rows.
    id: 'two-languages',
    trip,
    rows: [
      ['תאריך הדפסה:', '6/11/2026', '765000009219', 'Pol. No.'],
      ['תקופת הביטוח', 'מ-', '26/12/2026', 'From', 'Insurance Period'],
      ['עד-', '01/01/2027', 'To'],
      ['פוליסה מספר:', '765000009219', 'עמוד: 1 מתוך: 7'],
      ['מוצרי הביטוח שלך בכל חברות הביטוח בישראל'],
      ['טלפון של המוקד הרפואי בארה"ב ואתר האינטרנט:'],
      ['WWW.EXAMPLE.COM 1-800-555-0143'],
      ['מוקד החירום של הראל הפועל 24 שעות ביממה'],
      ['בטלפון 972-3-5550147 פקס. 972-3-5550148'],
      ['6/11/2026', 'הראל חברה לביטוח בע"מ'],
    ],
    expect: {
      issuer: 'הראל',
      number: '765000009219',
      phone: '+972-3-5550147',
      validFrom: '2026-12-26',
      validUntil: '2027-01-01',
    },
  },
  {
    // Printed like a typewriter's page, with an added cover that has its own dates.
    id: 'added-cover-dates',
    trip,
    rows: [
      ['ענף: 377 פוליסה: 18/067/377/1180000 תוספת: 0', '|פרמיה נטו', '43.50'],
      ['|דמי פוליסה', '.00'],
      ['תקופת הביטוח:', 'מ-26/12/2026', 'שעה : 00:01'],
      ['עד-01/01/2027', 'שעה : 24:00'],
      ['ספורט חורף בתוקף מתאריך', '27/12/2026', '12.00'],
      ['עד תאריך', '30/12/2026'],
      ['*', 'מוקד חירום וסיוע רפואי לשוהים בחו"ל 24 שעות ביממה', '*'],
      ['*', 'טלפון : 972-3-5550147 / 03-5550147', '*'],
      ['הפניקס חברה לביטוח בע"מ'],
    ],
    expect: {
      issuer: 'הפניקס',
      number: '18/067/377/1180000',
      phone: '+972-3-5550147',
      validFrom: '2026-12-26',
      validUntil: '2027-01-01',
    },
  },
  {
    id: 'only-terms',
    trip,
    rows: [
      ['Policy wording'],
      ['Emergency medical expenses are covered up to 10000000.'],
      ['For sales call 0800 555 0100.'],
    ],
    expect: { issuer: null, number: null, phone: null, validFrom: null, validUntil: null },
  },
];
