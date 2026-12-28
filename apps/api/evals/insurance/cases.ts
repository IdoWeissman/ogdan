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
