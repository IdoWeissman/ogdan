import { describe, expect, it } from 'vitest';
import { readInsurance, rowsOfText, type TripDates } from '../src/documents/insurance.js';

const trip: TripDates = { startDate: '2026-12-26', endDate: '2026-12-31' };
const read = (text: string, t: TripDates | null = trip) => readInsurance(rowsOfText(text), t);

describe('readInsurance', () => {
  it('reads a policy laid out as a table', () => {
    const rows = [
      ['Certificate of Travel Insurance'],
      ['Underwritten by Example Mutual Insurance Ltd, registered in Exampleland'],
      ['Policy number', 'Start date', 'End date'],
      ['EXM-2047/118', '26 Dec 2026', '1 Jan 2027'],
      ['Emergency assistance'],
      ['Call us 24 hours a day on +44 20 7946 0123 or email help@example.com'],
      ['Claims: +44 20 7946 0999'],
    ];
    expect(readInsurance(rows, trip)).toEqual({
      issuer: 'Example Mutual Insurance Ltd',
      number: 'EXM-2047/118',
      phone: '+44 20 7946 0123',
      validFrom: '2026-12-26',
      validUntil: '2027-01-01',
      toCheck: [],
    });
  });

  it('reads a Hebrew policy, and takes no ID number, fax or service line', () => {
    const rows = [
      ['אישור ביטוח נסיעות לחו״ל'],
      ['שם המבטח', 'כל־דרך חברה לביטוח בע״מ'],
      ['מספר פוליסה', '7781-40412/3', 'תאריך הנפקה', '01/11/2026'],
      ['שם המבוטח', 'נועה ישראלי', 'ת.ז.', '000000018'],
      ['תקופת הביטוח', 'מ-26/12/2026 עד 01/01/2027', 'יעד', 'פורטוגל'],
      ['מוקד חירום 24 שעות מחו״ל: +972-3-555-0147'],
      ['שירות לקוחות: 03-5550100 פקס: 03-5550101'],
    ];
    expect(readInsurance(rows, trip)).toMatchObject({
      issuer: 'כל־דרך חברה לביטוח בע״מ',
      number: '7781-40412/3',
      phone: '+972-3-555-0147',
      validFrom: '2026-12-26',
      validUntil: '2027-01-01',
      toCheck: [],
    });
  });

  it('reads labels and values on one line', () => {
    expect(
      read(
        'Insurer: Example Cover\nPolicy No.: TRV 2047 7781\nCoverage dates: 26 Dec - 1 Jan 2027\n24/7 emergency line: 1-800-555-0143',
      ),
    ).toMatchObject({
      issuer: 'Example Cover',
      number: 'TRV 2047 7781',
      phone: '1-800-555-0143',
      validFrom: '2026-12-26',
      validUntil: '2027-01-01',
    });
  });

  describe('dates written in numbers', () => {
    it('are read in the order that fits the trip', () => {
      const march = { startDate: '2027-03-04', endDate: '2027-03-10' };
      const text = 'Period of insurance: 03/04/2027 to 03/11/2027';
      expect(read(text, march)).toMatchObject({
        validFrom: '2027-03-04',
        validUntil: '2027-03-11',
        toCheck: [],
      });
    });
    it('ask for a check when both orders fit', () => {
      const text = 'Period of insurance: 01/02/2027 to 01/02/2028';
      const r = read(text, { startDate: '2027-05-01', endDate: '2027-05-09' });
      expect(r).toMatchObject({ validFrom: '2027-02-01', validUntil: '2028-02-01' });
      expect(r.toCheck).toEqual(['validFrom', 'validUntil']);
    });
    it('leave out the issue date and a birthday', () => {
      expect(read('Date of issue: 01/11/2026\nDate of birth: 02/03/1990')).toMatchObject({
        validFrom: null,
        validUntil: null,
      });
    });
  });

  describe('the emergency phone', () => {
    it('prefers the one that works from abroad', () => {
      expect(
        read('Emergency (within Israel): 03-555-0147\nEmergency from abroad: +972 3 555 0148')
          .phone,
      ).toBe('+972 3 555 0148');
    });
    it('is found under its heading', () => {
      expect(read('In an emergency\nPhone: +44 20 7946 0123').phone).toBe('+44 20 7946 0123');
    });
    it('asks for a check when there are several', () => {
      const r = read('Emergency: +44 20 7946 0123\nEmergency: +1 202 555 0143');
      expect(r).toMatchObject({ phone: '+44 20 7946 0123', toCheck: ['phone'] });
    });
    it.each([
      'Customer service: +44 20 7946 0100',
      'Emergency fax: +44 20 7946 0100',
      'Emergency medical cover up to 10000000',
      'Phone: 054-555-0199',
    ])('is left out when only this is there: %s', (text) => {
      expect(read(text).phone).toBeNull();
    });
  });

  it.each([
    'Policy number: 01/02/2027',
    'Policy number',
    'Policy number: see page 2',
    'Passport number: 12345678',
  ])('takes no policy number from "%s"', (text) => expect(read(text).number).toBeNull());

  it('knows an insurer that no label names', () => {
    expect(read('Your World Nomads policy\nThank you').issuer).toBe('World Nomads');
  });

  it('takes a Hebrew insurer from its heading', () => {
    expect(read('כל־דרך חברה לביטוח בע״מ\nפוליסה').issuer).toBe('כל־דרך חברה לביטוח');
  });

  it('finds nothing in a paper that is no policy', () => {
    expect(read('Dinner for two\nTable 4, 19:30\n+351 21 000 0000')).toEqual({
      issuer: null,
      number: null,
      phone: null,
      validFrom: null,
      validUntil: null,
      toCheck: [],
    });
  });
});
