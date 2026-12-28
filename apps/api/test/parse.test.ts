import { describe, expect, it } from 'vitest';
import { parseFile, parseText, sniff } from '../src/bookings/parse/index.js';
import {
  findConfirmationCode,
  findDates,
  findPrice,
  draftFromText,
  findTimes,
  guessType,
  originalDate,
  titleFromLines,
} from '../src/bookings/parse/text.js';
import {
  carBlocksPdf,
  carFormPdf,
  carHeadingsPdf,
  carNoLabelsPdf,
  flightEmail,
  gearHirePdf,
  hotelEmail,
  restaurantEmail,
} from './fixtures/emails.js';
import { makePdf } from './fixtures/makePdf.js';

describe('file sniffing', () => {
  it('detects real types from bytes', () => {
    expect(sniff(makePdf(['hi']))?.kind).toBe('PDF');
    expect(sniff(flightEmail())?.kind).toBe('EMAIL');
    expect(sniff(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))?.kind).toBe(
      'IMAGE',
    );
    expect(sniff(Buffer.from('MZ\u0090\u0000 not allowed'))).toBeNull();
  });
});

describe('schema.org emails', () => {
  it('merges a round-trip flight for several passengers into one booking', async () => {
    const [d, ...rest] = await parseFile(flightEmail(), 'EMAIL', 'tap.eml');
    expect(rest).toHaveLength(0);
    expect(d).toMatchObject({
      type: 'FLIGHT',
      title: 'Tel Aviv ⇄ Lisbon',
      provider: 'TAP Air Portugal',
      confirmationCode: 'K7Q2ZP',
      bookingUrl: 'https://www.flytap.com/manage?pnr=K7Q2ZP',
      price: '1248.00',
      currency: 'EUR',
      travellers: 2,
      startLocal: '2027-05-14T06:10',
      timeZone: '+03:00',
    });
    expect(d!.segments).toHaveLength(2);
    expect(d!.segments[1]).toMatchObject({
      number: 'TP 1395',
      fromCode: 'LIS',
      toCode: 'TLV',
      departLocal: '2027-05-19T17:40',
      departTz: '+01:00',
      arriveLocal: '2027-05-20T00:25',
      arriveTz: '+03:00',
    });
    expect(d!.fromSource).toEqual(
      expect.arrayContaining(['confirmationCode', 'segments', 'price']),
    );
  });

  it('reads hotel and restaurant reservations', async () => {
    const [stay] = await parseFile(hotelEmail(), 'EMAIL', 'stay.eml');
    expect(stay).toMatchObject({
      type: 'STAY',
      title: 'Casa do Largo, Alfama',
      startLocal: '2027-05-14T14:00',
      endLocal: '2027-05-19T11:00',
      address: 'Rua dos Remédios 42, Lisbon, PT',
      travellers: 4,
      price: '636.80',
    });
    const [table] = await parseFile(restaurantEmail(), 'EMAIL', 'table.eml');
    expect(table).toMatchObject({
      type: 'DINING',
      title: 'Taberna da Rua',
      travellers: 4,
      confirmationCode: 'TR-8812',
    });
  });
});

describe('plain text and PDFs', () => {
  it('reads gear hire as Other, not Dining, whoever it is a reservation for', () => {
    expect(guessType('Ski rental reservation for 3 people\nAlpine Example Shop')).toBe('OTHER');
    expect(guessType('Bike hire\nParty of 2')).toBe('OTHER');
    expect(guessType('השכרת ציוד סקי')).toBe('OTHER');
    expect(guessType('Ski-hire, reservation for 2 people')).toBe('OTHER');
    expect(guessType('Rental skis, party of 2')).toBe('OTHER');
    expect(guessType('Reservation for 4 people at a restaurant')).toBe('DINING');
    // Only mentioned: the hotel and the tour keep their type.
    expect(guessType('Example Hotel\nBike rental available')).toBe('STAY');
    expect(guessType('Sintra day tour\nBike rental included')).toBe('TOUR');
  });

  it('reads a dotted date range whose first day has no year', () => {
    expect(
      draftFromText(
        'Ski rental reservation for 3 people\nAlpine Example Shop\n15.01 - 20.01.2027\nTotal: $210.00',
      ),
    ).toMatchObject({
      type: 'OTHER',
      startLocal: '2027-01-15',
      endLocal: '2027-01-20',
      travellers: 3,
    });
  });

  it('keeps gear hire that has no code or date yet', () => {
    expect(draftFromText('Ski hire for 3 people\nTotal: $210.00')).toMatchObject({
      type: 'OTHER',
      price: '210.00',
    });
  });

  it('does not take a dotted date for a time', () => {
    expect(findTimes('15.01.2027 - 20.01.2027')).toEqual([]);
    expect(findTimes('20.11.2026 20.30')).toEqual(['20:30']);
    expect(findTimes('at 9.30.')).toEqual(['09:30']);
  });

  it('finds codes, dates, prices and type hints', () => {
    expect(findConfirmationCode('Your booking reference: PNP77120 — enjoy')).toBe('PNP77120');
    expect(findConfirmationCode('Booking number: CONFIRMED')).toBeNull();
    expect(findDates('Sun 16 May 2027 and 2027-05-19 and 18/05/2027')).toEqual([
      '2027-05-16',
      '2027-05-19',
      '2027-05-18',
    ]);
    expect(findPrice('Subtotal €60.00 · Total: €80,00')).toEqual({
      price: '80.00',
      currency: 'EUR',
    });
    expect(findPrice('Amount paid 1.248,00 EUR')).toEqual({ price: '1248.00', currency: 'EUR' });
    expect(guessType('Timed entry ticket · Pena Palace · museum admission')).toBe('ATTRACTION');
  });

  it('reads a PDF ticket', async () => {
    const pdf = makePdf([
      'Parques de Sintra - Pena Palace',
      'Timed entry ticket for 4 adults',
      'Date: 16 May 2027  Entry: 09:30',
      'Booking reference: PNP77120',
      'Total: EUR 80.00',
    ]);
    const [d] = await parseFile(pdf, 'PDF', 'Pena Palace tickets.pdf');
    expect(d).toMatchObject({
      type: 'ATTRACTION',
      confirmationCode: 'PNP77120',
      startLocal: '2027-05-16T09:30',
      price: '80.00',
      currency: 'EUR',
      title: 'Parques de Sintra - Pena Palace',
    });
  });

  it('parses pasted text and ignores non-bookings', async () => {
    const [d] = await parseText(
      'Subject: Your booking confirmation for Fado night\n\nTickets x4. Date: 16 May 2027 at 20:00. Order #FD-20491. Total €120.00',
    );
    expect(d).toMatchObject({
      title: 'Fado night',
      confirmationCode: 'FD-20491',
      startLocal: '2027-05-16T20:00',
      price: '120.00',
    });
    expect(await parseText('hello, see you tomorrow!')).toEqual([]);
  });

  it('returns nothing for images (no OCR)', async () => {
    expect(await parseFile(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), 'IMAGE', 'IMG_2041.jpg')).toEqual(
      [],
    );
  });
});

describe('titles for files without a subject', () => {
  it('uses the first line that names the booking', () => {
    expect(
      titleFromLines(
        'Lisboa Card - Booking confirmation\nBooking reference: LBC-55120\nOceanario de Lisboa - Timed entry\nDate: 17 May 2027 at 10:00',
      ),
    ).toBe('Oceanario de Lisboa');
    expect(titleFromLines('Booking reference: X1\n17/05/2027 10:00')).toBeNull();
    expect(
      titleFromLines(
        'Your reservation at Cervejaria Ramiro is confirmed.\nTable for 4 on 18 May 2027 at 21:00',
      ),
    ).toBe('Cervejaria Ramiro');
  });
});

describe('gear hire and forwarded mail', () => {
  it.each([
    'Rent skis at Example Sport',
    '2 pairs of skis to rent',
    'Ski equipment, 3 days',
    'Noleggio sci Example',
    'Location de skis Example',
    'Skiverleih Example',
    'Alquiler de bicicletas Example',
  ])('reads "%s" as gear hire', (line) => {
    expect(guessType(`${line}\nBooking number: SK12AB\n15/01/2027`)).toBe('OTHER');
  });

  it('dates a forwarded message by its original header', () => {
    const text =
      'FYI\n---------- Forwarded message ---------\nFrom: Example Stays <hi@example.com>\nDate: Tue, 5 Jan 2027 at 10:00\nSubject: Your stay\n\nArrival 14 May';
    expect(originalDate(text)?.toISOString().slice(0, 10)).toBe('2027-01-05');
    expect(originalDate('Arrival 14 May\nDate: 5 Jan 2027')).toBeNull();
    expect(originalDate('From: Tel Aviv\nTo: Rome\nDate: 17 Nov 2027')).toBeNull();
  });

  it.each([
    ['Sent: 3/12/2027 9:14 AM', '2027-03-12'],
    ['Sent: 3/12/2027 09:14', null],
    ['נשלח: 3/12/2027 09:14', '2027-12-03'],
  ])('reads "%s" as %s', (sent, day) => {
    const at = originalDate(`From: Example <hi@example.com>\n${sent}\nSubject: x`);
    expect(at?.toISOString().slice(0, 10) ?? null).toBe(day);
  });

  it('reads a text padded with thousands of blanks without stalling', () => {
    const booking = 'Dinner reservation\nBooking number: AB1234\n14 May 2027 19:30';
    const started = performance.now();
    for (const blank of [' ', '\n', '\u00a0', ' \n'])
      expect(draftFromText(blank.repeat(10_000) + booking)?.confirmationCode).toBe('AB1234');
    expect(performance.now() - started).toBeLessThan(2_000);
  });
});

describe('car rental vouchers', () => {
  it.each([
    [
      'a pick-up and a drop-off block with the same labels, and two-digit years',
      carBlocksPdf,
      {
        title: 'Car rental · Example Cars Austria',
        provider: 'Example Cars Austria',
        confirmationCode: '2227770001',
        startLocal: '2028-02-03T21:30',
        endLocal: '2028-02-08T10:15',
        location: 'Sampleville Airport',
        address: 'Musterweg 18, Sampleville',
        price: null,
        carRental: {
          car: 'Skoda Superb Stw or Similar',
          gearbox: 'MANUAL',
          drivers: ['Levi Dana'],
          dropOffLocation: null,
          dropOffAddress: null,
        },
      },
    ],
    [
      'headings over each place, another drop-off, and the agent’s own address first',
      carHeadingsPdf,
      {
        provider: 'Example Cars Austria',
        confirmationCode: '3338880002',
        startLocal: '2028-03-03T10:30',
        endLocal: '2028-03-08T11:45',
        location: 'Sampleville Airport',
        address: 'Musterweg 18, Sampleville, Austria, 6020',
        price: null,
        carRental: {
          car: 'OPEL ASTRA KOMBI or similar',
          gearbox: 'MANUAL',
          dropOffLocation: 'Beispieldorf Station',
          dropOffAddress: 'Bahnhofplatz 2, Beispieldorf, Austria, 6300',
        },
      },
    ],
    [
      'a form that stores its labels before its values',
      carFormPdf,
      {
        provider: 'Example Cars',
        confirmationCode: 'J5556660003',
        startLocal: '2028-01-10T10:00',
        endLocal: '2028-01-18T12:30',
        location: 'GENEVA, Switzerland, GVA',
        address: 'GENEVA AP',
        travellers: null,
        price: null,
        carRental: {
          car: 'VOLVO XC60 AWD - GPS',
          gearbox: 'AUTOMATIC',
          drivers: ['DANA LEVI'],
          dropOffLocation: null,
        },
      },
    ],
    [
      'two columns of values without labels, with US dates',
      carNoLabelsPdf,
      {
        title: 'Car rental · Hertz',
        confirmationCode: 'K7300001122',
        startLocal: '2028-09-08T10:00',
        endLocal: '2028-09-26T11:15',
        location: 'BARI AP',
        price: null,
        carRental: { car: 'Fiat Tipo OR SIMILAR', gearbox: 'MANUAL' },
      },
    ],
  ])('reads %s', async (_about, file, expected) => {
    const drafts = await parseFile(file(), 'PDF', 'voucher.pdf');
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({ type: 'CAR_RENTAL', ...expected });
  });

  it('reads a Hebrew voucher', () => {
    const d = draftFromText(
      [
        'שובר השכרת רכב',
        'מספר הזמנה: CR-55120',
        'תאריך איסוף: 14/05/2027',
        'שעת איסוף: 09:30',
        'סניף איסוף: שדה התעופה לדוגמה',
        'תאריך החזרה: 18/05/2027',
        'שעת החזרה: 17:00',
        'סניף החזרה: מרכז העיר לדוגמה',
      ].join('\n'),
    );
    expect(d).toMatchObject({
      type: 'CAR_RENTAL',
      startLocal: '2027-05-14T09:30',
      endLocal: '2027-05-18T17:00',
      location: 'שדה התעופה לדוגמה',
      carRental: { dropOffLocation: 'מרכז העיר לדוגמה' },
    });
  });

  it.each([
    ['day first', '9/8/2028', '12/8/2028', '2028-08-09', '2028-08-12'],
    ['month first, as the return shows', '9/8/2028', '9/26/2028', '2028-09-08', '2028-09-26'],
    ['the order that returns the car last', '12/1/2028', '1/2/2029', '2028-01-12', '2029-02-01'],
    ['the named weekday', 'Fri 9/8/2028', 'Mon 9/11/2028', '2028-09-08', '2028-09-11'],
  ])('reads numeric dates %s', (_about, from, to, start, end) => {
    const d = draftFromText(
      `Car rental voucher\nBooking number: CR55120\nPick-up date: ${from}\nReturn date: ${to}`,
    );
    expect(d).toMatchObject({ startLocal: start, endLocal: end });
  });

  it.each([
    ['a total beside the excess', 'Total: €310.00\nCDW excess €1,500.00', '310.00'],
    ['a total that can be cancelled', 'Total price €310.00, free cancellation', '310.00'],
    ['its only amount', 'Prepaid €310.00\nExcess €1,500.00', '310.00'],
    ['several fees and no total', 'Baby seat €50.00\nSnow chains €37.00', null],
  ])('finds the price: %s', (_about, lines, price) => {
    const d = draftFromText(
      `Car rental voucher\nBooking number: CR55120\nPick-up date: 14/05/2027\n${lines}`,
    );
    expect(d?.price ?? null).toBe(price);
  });
});

describe('car rental emails', () => {
  const ends =
    'Pick-up: Rome Airport, Fri 14 May 2027 09:30\nDrop-off: Rome Airport, Tue 18 May 2027 17:00';
  const read = (lines: string, sender?: string) =>
    draftFromText(`Your car rental is confirmed\nBooking number: CR55120\n${lines}`, {
      sender: sender ? { name: sender, address: 'hello@example.test' } : null,
    });

  it.each([
    ['a comparison site', 'Rentals Example', 'We compare Hertz, Avis and Europcar for you'],
    ['a partner’s advert', 'Drive Example', 'Partner discount: Hertz members save'],
    ['a supplier it does not name', 'Drive Example', 'Supplier: See voucher'],
    ['a billing company', 'Drive Example', 'Company: Acme Widgets Ltd'],
  ])('keeps the sender as the provider beside %s', (_about, sender, line) => {
    expect(read(`${ends}\n${line}`, sender)?.provider).toBe(sender);
  });

  it.each([
    ['Car: Fiat 500\nYou will get the car shown or similar.', 'Fiat 500'],
    ['Car: Kia Picanto\nVehicle type: Small car', 'Kia Picanto'],
    ['The rental company will give you the car shown or similar.', null],
  ])('reads the car: %s', (lines, car) => {
    expect(read(`${ends}\nFuel policy: Full to full\n${lines}`)?.carRental?.car).toBe(car);
  });

  it.each([
    'Supplier: Example Cars\nAddress: Example Cars HQ, 1 Sample Road, London',
    'Price: €300\nCustomer service\nAddress: 1 Sample Road, London',
  ])('does not take another address as the drop-off: %s', (lines) => {
    expect(read(`${ends}\nCar: Fiat 500\n${lines}`)?.carRental?.dropOffAddress).toBeNull();
  });

  it('ends a drop-off block at the next section', () => {
    const d = read(
      'Pick Up\nDate and Time: 14 May 2027 09:30\nDrop Off\nDate and Time: 18 May 2027 17:00\nCar: Fiat 500\nNeed help?\nAddress: 1 Sample Road, London',
    );
    expect(d).toMatchObject({ startLocal: '2027-05-14T09:30', endLocal: '2027-05-18T17:00' });
    expect(d?.carRental?.dropOffAddress).toBeNull();
  });

  it.each([
    ['Driver: Dana Levi / Ron Levi', ['Dana Levi', 'Ron Levi']],
    ['Customer name: Dana Levi\nDriver: Ron Levi', ['Ron Levi']],
    ['Customer name: MR LEVI/RON', ['LEVI RON']],
  ])('reads the drivers: %s', (lines, drivers) => {
    expect(read(`${ends}\n${lines}`)?.carRental?.drivers).toEqual(drivers);
  });

  it.each([
    ['Price: €310.00 (incl. VAT)', '310.00'],
    ['Price: €310.00, free cancellation', '310.00'],
    ['Free cancellation. Price: €310.00', '310.00'],
    ['סה"כ לתשלום: 1,200 ₪ ביטול חינם', '1200.00'],
    ['מחיר: 1,200 ₪, ביטול חינם\nהשתתפות עצמית: 5,000 ₪', '1200.00'],
    ['Prepaid: €310.00\nPay at desk: €45.00', '310.00'],
    ['Rental €310.00\nYou pay now €62.00', '310.00'],
    ['Excess amount: €1,500.00', null],
    ['מסירת הרכב לבית הלקוח באישור מראש ובעלות של €20.00\nשרשראות שלג: €37.00', null],
  ])('reads the price: %s', (lines, price) => {
    expect(read(`${ends}\n${lines}`)?.price ?? null).toBe(price);
  });

  it.each([
    ['Pick-up date: Fri, 14 May 2027\n09:30', '2027-05-14T09:30', null],
    ['Pick-up:\nFri, 14 May 2027\n09:30\nRome Airport', '2027-05-14T09:30', null],
    ['Pick-up date: 14 May 2027\nPick-up hour: 09:30', '2027-05-14T09:30', null],
    [
      'Pick-up date: 14 May 2027\nPick-up time: 9 AM\nDrop-off date: 18 May 2027\nDrop-off time: 5:00 p.m.',
      '2027-05-14T09:00',
      '2027-05-18T17:00',
    ],
    [
      'Pick-up date: 05/08/2027\nPick-up time: 10:00 AM\nReturn date: 05/12/2027\nReturn time: 10:00 AM',
      '2027-05-08T10:00',
      '2027-05-12T10:00',
    ],
  ])('reads the hours: %s', (lines, startLocal, endLocal) => {
    expect(read(lines)).toMatchObject({ startLocal, endLocal });
  });

  it.each([
    ['Flight XQ 381\nPassengers: 2\nBags: 1 x 23kg', 2],
    ['Bus ticket\n3 passengers\nDoors close 5 minutes before departure', 3],
  ])('still counts the passengers of other bookings: %s', (lines, travellers) => {
    expect(draftFromText(`${lines}\nBooking number: AB1234`)?.travellers).toBe(travellers);
  });
});

describe('gear hire voucher', () => {
  it('reads the hire period and the shop, not the deadline and the opening hours', async () => {
    const [d, ...rest] = await parseFile(gearHirePdf(), 'PDF', 'gear.pdf');
    expect(rest).toHaveLength(0);
    expect(d).toMatchObject({
      type: 'OTHER',
      title: 'Snowboard hire · Sample Sports',
      provider: 'Sample Sports',
      location: 'Sample Sports',
      address: 'Musterweg 7, 9999 Beispieldorf',
      confirmationCode: 'KX42QP',
      startLocal: '2028-02-08',
      endLocal: '2028-02-12',
      travellers: 2,
      price: '180.40',
      currency: 'USD',
    });
  });

  it('keeps the times of a hire period that has them', () => {
    const d = draftFromText(
      'Bike rental\nBooking number: BK77XA\nRental period: 14 May 2027 09:00 - 16 May 2027 18:00',
    );
    expect(d).toMatchObject({ startLocal: '2027-05-14T09:00', endLocal: '2027-05-16T18:00' });
  });

  it('starts a booking on its own date, not the day it was booked', () => {
    const d = draftFromText(
      'Museum ticket\nBooking date: 02/03/2027\nBooking number: AB1234\n14/05/2027 10:00',
    );
    expect(d?.startLocal).toBe('2027-05-14T10:00');
  });

  it.each([
    [
      'a hotel that can be cancelled until the first day',
      'Example Hotel, 3 nights\n14 May 2027 - 17 May 2027\nFree cancellation before 14 May 2027',
      { startLocal: '2027-05-14', endLocal: '2027-05-17' },
    ],
    [
      'a table booked for a day',
      'Restaurant Example\nA table for 4 is booked for 14 May 2027 at 19:30.\nSent 3 March 2027',
      { type: 'DINING', startLocal: '2027-05-14T19:30' },
    ],
    [
      'nights booked, with the dates below',
      'Example Hotel\n3 nights booked\n14 May 2027 - 17 May 2027\nPayment due 1 May 2027',
      { startLocal: '2027-05-14', endLocal: '2027-05-17' },
    ],
    [
      'a car with a rental period and a drop-off time',
      'Car rental\nRental period: 14/05/2027 - 17/05/2027\nPick-up: 14 May 2027 10:00\nDrop-off: 17 May 2027 09:00',
      { type: 'CAR_RENTAL', startLocal: '2027-05-14T10:00', endLocal: '2027-05-17T09:00' },
    ],
    [
      'a concert near a bike hire',
      'Concert in the park\n14 May 2027 20:00\nBike hire is next to the gate.',
      { type: 'EVENT', startLocal: '2027-05-14T20:00' },
    ],
    ['a show on a named day', 'Magic show this Friday\n14 May 2027 20:00', { type: 'EVENT' }],
    [
      'the birthday of one of four',
      'Harbour cruise (4)\n14 May 2027 10:00\nLead traveller\nDate of birth: 01-02-1990',
      { travellers: 4 },
    ],
    [
      'a title with "born" in it',
      'Theatre performance: A Star Is Born\n14 May 2027 20:00\nSeason runs to 30 June 2027',
      { startLocal: '2027-05-14T20:00' },
    ],
  ])('still reads %s', (_name, text, expected) => {
    expect(draftFromText(text)).toMatchObject(expected);
  });
});
