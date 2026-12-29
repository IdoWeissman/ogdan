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

  it.each([
    'This policy is valid if issued on 01/11/2026 and paid by 05/11/2026',
    'Winter sports valid from 27/12/2026 to 30/12/2026',
    'תקופת הביטוח להרחבה ספורט חורף: 27/12/2026 - 30/12/2026',
    'תקופת הביטוח\tמיום\t26/12/2026\tתוקף הדרכון\t20/08/2029',
  ])('takes no dates from "%s"', (text) => {
    expect(read(text)).toMatchObject({ validFrom: null, validUntil: null });
  });

  const own = 'תחילת הביטוח\t26/12/2026\nסיום הביטוח\t01/01/2027';
  it.each([
    `סקי וסנובורד בתוקף מתאריך\t27/12/2026\nעד תאריך\t30/12/2026\n${own}`,
    `כיסוי ספורט חורף\nבתוקף\tמ-27/12/2026\nעד 30/12/2026\n${own}`,
    'Travel insurance incl. sports. Valid from 26/12/2026 to 01/01/2027',
    'Valid once paid: 26/12/2026 - 01/01/2027',
    'Start date: 26/12/2026\tPlan: Sport\nEnd date: 01/01/2027',
  ])('reads the policy’s own dates beside others: %s', (text) => {
    expect(read(text)).toMatchObject({ validFrom: '2026-12-26', validUntil: '2027-01-01' });
  });

  it.each(['בעל פוליסה: 000000018', 'סוכן פוליסה: 445566', 'מהדורת פוליסה: 01/2026'])(
    'takes no policy number from "%s"',
    (text) => expect(read(text).number).toBeNull(),
  );

  it('leaves the next words out of an Israeli number', () => {
    expect(read('מוקד חירום: 972-3-5550147 7 ימים בשבוע').phone).toBe('+972-3-5550147');
  });

  it('takes no claims line from under an emergency heading', () => {
    expect(read('מוקד חירום 24 שעות\n972-3-5550147 תביעות').phone).toBeNull();
  });

  it('keeps an American number that starts with 972', () => {
    expect(read('Emergency: 972-555-0143').phone).toBe('972-555-0143');
  });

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

  describe('takes no value that is someone else’s', () => {
    it.each([
      'Emergency contact: Dana Levi 054-1234567',
      'Emergency contact: Dana Levi +972 52 123 4567',
      'טלפון לשעת חירום (בן משפחה): 052-1234567',
      'In case of emergency notify\tDana Levi\t+972 52 123 4567',
      'In an emergency quote member no 0123456789',
      '24 hours before departure call 03-5550100',
      'Emergency assistance is provided by X. Complaints: +44 20 7946 0009',
      'Emergency assistance is provided by Acme Assist, company no. 01234567',
      '24 hour assistance. Quote policy 0123 4567 8901',
      'ביטוח חירום ת.ז. 012345678',
      'Notify us within 24 hours on +44 20 7946 0009',
      'יש להודיע תוך 24 שעות לטלפון 03-1234567',
      'Roadside assistance +44 20 7946 0009',
      'מוקד שירות: 03-1234567',
      'סיוע משפטי: 03-1234567',
      'Emergency assistance number +44 20 7946 0001 (claims)',
    ])('phone: %s', (text) => {
      expect(read(text).phone).toBeNull();
    });

    it.each([
      'Previous policy number: 11112222',
      'Replaces policy number: 11112222',
      'Master policy number: 11112222',
    ])('number: %s', (text) => {
      expect(read(text).number).toBeNull();
    });

    it.each([
      'Insurer\nPolicy holder: Noa Israeli',
      'Insured by Noa Israeli',
      'המבטח: כמפורט בדף פרטי הביטוח',
      'חברת הביטוח תשלם למבוטח',
      'Insurer: The company named in the Schedule',
    ])('insurer: %s', (text) => {
      expect(read(text).issuer).toBeNull();
    });

    it.each([
      'Passport valid until 01/02/2030',
      'Visa **** 1234 expiry date 30/11/2029',
      'הצעה בתוקף מ-01/02/2027 עד 15/02/2027',
      'Previous policy period: 01/01/2026 - 31/12/2026',
    ])('dates: %s', (text) => {
      expect(read(text)).toMatchObject({ validFrom: null, validUntil: null });
    });
  });

  it.each([
    ['Emergency: 1-800-555-0143 or +1 202 555 0143', '+1 202 555 0143'],
    [
      'Emergency help: see below. +44 20 7946 0001 (claims) +44 20 7946 0000 (emergency)',
      '+44 20 7946 0000',
    ],
    ['In an emergency contact us on +44 20 7946 0123', '+44 20 7946 0123'],
    ['מוקד סיוע רפואי 24 שעות ביממה: +972-3-555-0147', '+972-3-555-0147'],
  ])('finds the phone in "%s"', (text, phone) => {
    expect(read(text)).toMatchObject({ phone, toCheck: [] });
  });

  it.each([
    ['Policy number: 123456 2 adults', '123456'],
    ['AB123456 2 travellers', null],
    ['Policy number: AB123456 2 travellers', 'AB123456'],
    ['Policy number 1234 5678 01/03/2027 to 09/03/2027', '1234 5678'],
    ['מספר פוליסה: 12345678 01/03/2027', '12345678'],
  ])('ends the policy number where it ends: %s', (text, number) => {
    expect(read(text).number).toBe(number);
  });

  it('marks what the document says in two ways', () => {
    expect(read('Policy number: 11112222\nPolicy number: 33334444').toCheck).toEqual(['number']);
    expect(read('Insurer: Dan Travel').toCheck).toEqual(['issuer']);
  });

  it('takes the cover’s dates before the trip’s', () => {
    expect(
      read('Trip dates: 03/03/2027 - 17/03/2027\nPolicy period: 01/01/2027 - 31/12/2027'),
    ).toMatchObject({ validFrom: '2027-01-01', validUntil: '2027-12-31' });
    expect(read('Trip dates: 13/03/2027 - 17/03/2027').toCheck).toEqual([
      'validFrom',
      'validUntil',
    ]);
  });

  it('prefers the reading closest to the trip when both orders meet it', () => {
    const april = { startDate: '2027-04-02', endDate: '2027-04-09' };
    expect(read('Policy period: 04/02/2027 - 04/09/2027', april)).toMatchObject({
      validFrom: '2027-04-02',
      validUntil: '2027-04-09',
      toCheck: ['validFrom', 'validUntil'],
    });
  });
});
