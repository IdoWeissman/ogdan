import { makeFormPdf, makePdf } from './makePdf.js';

const flightLeg = (
  who: string,
  num: string,
  from: string,
  to: string,
  dep: string,
  arr: string,
) => ({
  '@context': 'http://schema.org',
  '@type': 'FlightReservation',
  reservationNumber: 'K7Q2ZP',
  reservationStatus: 'http://schema.org/Confirmed',
  underName: { '@type': 'Person', name: who },
  modifyReservationUrl: 'https://www.flytap.com/manage?pnr=K7Q2ZP',
  totalPrice: '1248.00',
  priceCurrency: 'EUR',
  reservationFor: {
    '@type': 'Flight',
    flightNumber: num,
    airline: { '@type': 'Airline', name: 'TAP Air Portugal', iataCode: 'TP' },
    departureAirport: {
      '@type': 'Airport',
      name: 'Tel Aviv',
      iataCode: from === 'TLV' ? 'TLV' : 'LIS',
    },
    arrivalAirport: { '@type': 'Airport', name: 'Lisbon', iataCode: to },
    departureTime: dep,
    arrivalTime: arr,
  },
});

export const flightEmail = (): Buffer => {
  const ld = [
    flightLeg(
      'Ido W',
      '1394',
      'TLV',
      'LIS',
      '2027-05-14T06:10:00+03:00',
      '2027-05-14T10:05:00+01:00',
    ),
    flightLeg(
      'Maya K',
      '1394',
      'TLV',
      'LIS',
      '2027-05-14T06:10:00+03:00',
      '2027-05-14T10:05:00+01:00',
    ),
    flightLeg(
      'Ido W',
      '1395',
      'LIS',
      'TLV',
      '2027-05-19T17:40:00+01:00',
      '2027-05-20T00:25:00+03:00',
    ),
    flightLeg(
      'Maya K',
      '1395',
      'LIS',
      'TLV',
      '2027-05-19T17:40:00+01:00',
      '2027-05-20T00:25:00+03:00',
    ),
  ];
  ld[2]!.reservationFor.departureAirport = { '@type': 'Airport', name: 'Lisbon', iataCode: 'LIS' };
  ld[2]!.reservationFor.arrivalAirport = { '@type': 'Airport', name: 'Tel Aviv', iataCode: 'TLV' };
  ld[3]!.reservationFor.departureAirport = { '@type': 'Airport', name: 'Lisbon', iataCode: 'LIS' };
  ld[3]!.reservationFor.arrivalAirport = { '@type': 'Airport', name: 'Tel Aviv', iataCode: 'TLV' };
  return Buffer.from(
    [
      'From: TAP Air Portugal <noreply@flytap.com>',
      'To: ido@example.com',
      'Subject: Your booking confirmation K7Q2ZP',
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=utf-8',
      '',
      `<html><head><script type="application/ld+json">${JSON.stringify(ld)}</script></head>`,
      '<body><p>Thanks for flying with us. Booking reference K7Q2ZP.</p></body></html>',
    ].join('\r\n'),
  );
};

export const hotelEmail = (): Buffer =>
  Buffer.from(
    [
      'From: Stays <bookings@example-stays.com>',
      'Subject: Your stay at Casa do Largo is confirmed',
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=utf-8',
      '',
      `<script type="application/ld+json">${JSON.stringify({
        '@context': 'http://schema.org',
        '@type': 'LodgingReservation',
        reservationNumber: 'HMX4-22A9',
        url: 'https://example-stays.com/trips/HMX4-22A9',
        checkinTime: '2027-05-14T14:00:00+01:00',
        checkoutTime: '2027-05-19T11:00:00+01:00',
        price: '636.80',
        priceCurrency: 'EUR',
        numAdults: 4,
        reservationFor: {
          '@type': 'LodgingBusiness',
          name: 'Casa do Largo, Alfama',
          address: {
            '@type': 'PostalAddress',
            streetAddress: 'Rua dos Remédios 42',
            addressLocality: 'Lisbon',
            addressCountry: 'PT',
          },
        },
      })}</script><p>See you soon!</p>`,
    ].join('\r\n'),
  );

/** A gear hire voucher: the shop's own block, its opening hours, and a period for each person. */
export const gearHirePdf = (): Buffer =>
  makePdf([
    'KX42QP',
    'Example Rentals s.r.o.',
    'Sample Street 9',
    'BOOKING CONFIRMATION SNOWBOARD HIRE',
    'Please print this confirmation and show it at the shop when you pick up your products.',
    'PLEASE NOTE THAT IT IS POSSIBLE TO CANCEL/MODIFY THIS BOOKING UNTIL 07/02/2028 08:00 LOCAL',
    "TIME. AFTER THIS TIME WE WON'T ACCEPT ANY CHANGES.",
    'Booking No.: KX42QP 03/10/2027',
    'PERSONAL DETAILS',
    'Name: Dana Example',
    'Country: IL',
    'YOUR BOOKING DETAILS',
    'Booking date: 03/10/2027',
    'YOUR SNOWBOARD STORE',
    'Name: Sample Sports',
    'Address: Musterweg 7, 9999 Beispieldorf',
    'Mon-Fri: 9:00-12:00 15:00-18:00',
    'Sat: 8:30-12:00',
    'You can already collect your equipment on 07/02/2028 after 15:30.',
    'YOUR PEOPLE AND THEIR EQUIPMENT',
    'No of people Booked products',
    'Dana Example',
    'Date of Birth : 01-02-1990',
    'Height/Weight/Shoe size : 170cm / 65kg / 40',
    'Snowboard, adult',
    'Booking Period: from 08/02/2028 to 12/02/2028',
    'Noam Example',
    'Date of Birth : 03-04-1991',
    'Height/Weight/Shoe size : 180cm / 75kg / 43',
    'Snowboard, adult',
    'Booking Period: from 08/02/2028 to 12/02/2028',
    'Amount paid online 180.40 USD',
    'To be paid in store 0.00 USD',
    'The general conditions of snowboard rental locally apply.',
  ]);

/**
 * An agency's car voucher: a pick-up and a drop-off block with the same labels, two-digit years, the
 * supplier apart from the agency, and amounts that are fees and the insurance excess, not the price.
 */
export const carBlocksPdf = (): Buffer =>
  makePdf([
    'Pick Up: Thursday, 03/02/28 21:30 Flight: xq 381',
    'Location: Sampleville Airport',
    'Address: Musterweg 18, Sampleville',
    'Tel: +43-5550000 Operating hours: 07:30 - 18:00',
    'Drop Off: Tuesday, 08/02/28 10:15 Rental Days: 5',
    'Location: Sampleville Airport',
    'Address: Musterweg 18, Sampleville',
    'Tel: +43-5550000 Operating hours: 07:30 - 18:00',
    '1 x Out of hours pick up - \x8049 + tax',
    'Pax name: Levi Dana/Mrs',
    'Driver age (min-max): 45 / 45',
    'Voucher no.: 70700001',
    'Supplier: Example Cars Austria',
    'Confirmation: 2227770001',
    'Car details: D1 IWMR Skoda Superb Stw or Similar Manual With a/c',
    '1 additional driver',
    'Vehicle license fee',
    'Young driver [EUR 6.60 + tax per day per driver, maximum EUR 66.00 + tax per rental]',
    'Cancellation Fee [EUR 15.00] after Ticketing Only or [EUR 50.00] 24 hours before pick up',
    'CDW Excess [EUR 1450.00]',
    'Fuel policy [Full to full. In case of missing fuel, a service fee will be charged]',
  ]);

/** Pick-up and drop-off under headings, ISO dates with seconds, and the agent's own address first. */
export const carHeadingsPdf = (): Buffer =>
  makePdf([
    'Car Rental Agent',
    'Issued By: Example Fleet',
    'Address: 99 Sample street, Exampleton,',
    'Israel',
    'Prepaid Tour Voucher To: EXAMPLE CARS AUSTRIA',
    'Voucher Details',
    'Reservation Number: 3338880002',
    'Car Category: CWMR',
    'Vehicle Class: OPEL ASTRA KOMBI or similar',
    'Transmission: Manual drive',
    'Pickup Location',
    'Date and Time: 2028-03-03 10:30:00',
    'Rental Location: Sampleville Airport',
    'Address: Musterweg 18',
    'Sampleville',
    'Austria',
    '6020',
    'Opening Hours:',
    'Drop off Location',
    'Date and Time: 2028-03-08 11:45:00',
    'Rental Location: Beispieldorf Station',
    'Address: Bahnhofplatz 2',
    'Beispieldorf',
    'Austria',
    '6300',
    'Opening Hours:',
    'Contract Tax 5.44 EUR for rental. Unlimited mileage.',
    '10. Excess charge of \x80900.00-\x801700.00 will apply in case of loss or damage to the vehicle.',
  ]);

/** A form in two columns whose labels are drawn first and whose values come later, out of order. */
export const carFormPdf = (): Buffer =>
  makeFormPdf([
    [200, 800, 'Inclusive Tour Car Rental VOUCHER # 445566'],
    [40, 760, 'Customer name:'],
    [300, 740, 'Voucher number:'],
    [300, 720, 'Local car rental supplier:'],
    [40, 700, 'Flight Number:'],
    [120, 760, 'DANA LEVI'],
    [380, 740, '445566'],
    [410, 720, 'ZT- Example Cars'],
    [120, 700, 'XQ381'],
    [40, 660, 'Reservation number:'],
    [40, 640, 'PickUp rental location:'],
    [40, 620, 'PickUp branch address:'],
    [40, 600, 'PickUp date:'],
    [40, 580, 'PickUp time:'],
    [300, 670, 'Car group description: transmition type- Automatic ,'],
    [300, 655, 'Lead model:'],
    [300, 640, 'DropOff rental location:'],
    [300, 620, 'DropOff branch address:'],
    [300, 600, 'DropOff date:'],
    [300, 580, 'DropOff time:'],
    [400, 600, '18/1/2028'],
    [140, 600, '10/1/2028'],
    [140, 580, '10:00'],
    [400, 580, '12:30'],
    [140, 660, 'J5556660003'],
    [360, 655, 'VOLVO XC60 AWD - GPS'],
    [140, 640, 'GENEVA, Switzerland, GVA'],
    [400, 640, 'GENEVA, Switzerland, GVA'],
    [140, 620, 'GENEVA AP'],
    [400, 620, 'GENEVA AP'],
    [300, 540, 'Number of passengers: 5'],
    [300, 520, 'Number of suitcases (large / small): 2 / 2'],
    [40, 520, 'Unlimited mileage'],
    [40, 500, 'Location service charge'],
    [40, 480, 'Vehicle license fee'],
  ]);

/** A pre-printed form: its labels are part of the picture, so the text has only the two columns' values. */
export const carNoLabelsPdf = (): Buffer =>
  makeFormPdf([
    [140, 760, 'LEVI DANA'],
    [400, 740, '35790001'],
    [140, 700, 'K7300001122'],
    [400, 700, '( Fiat Tipo OR SIMILAR )'],
    [260, 700, 'D MANUAL , A/C: Y'],
    [140, 680, 'EUR'],
    [190, 680, '0'],
    [140, 660, 'BARI (BARI CITY)'],
    [400, 660, 'BARI (BARI CITY)'],
    [140, 640, 'BARI AP'],
    [400, 640, 'BARI AP'],
    [140, 620, 'BARI'],
    [400, 620, 'BARI'],
    [140, 600, '0815550000'],
    [400, 600, '0815550000'],
    [140, 580, '9/8/2028'],
    [400, 580, '9/26/2028'],
    [140, 560, '10:00'],
    [400, 560, '11:15'],
    [240, 560, 'XQ381'],
    [460, 560, 'PALESE AIRPORT'],
    [40, 500, 'Collision Damage Waiver , Unlimited Mileage/Kms.'],
    [40, 480, 'A/P Service Charge , Theft Protection , Vehicle license Fee'],
    [40, 440, 'https://www.hertz.com/rentacar/reservation/rentalTerms.jsp?EOAG=BRIT50'],
    [40, 400, '01/09/2028'],
    [40, 380, 'Reservation No. K7300001122'],
  ]);

export const midnightHotelEmail = (): Buffer =>
  Buffer.from(
    [
      'From: Stays <bookings@example-stays.com>',
      'Subject: Your stay is confirmed',
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=utf-8',
      '',
      `<script type="application/ld+json">${JSON.stringify({
        '@context': 'http://schema.org',
        '@type': 'LodgingReservation',
        reservationNumber: 'QX-4471',
        checkinTime: '2027-05-14T00:00:00',
        checkoutTime: '2027-05-17T00:00:00',
        price: '420.00',
        priceCurrency: 'EUR',
        reservationFor: { '@type': 'LodgingBusiness', name: 'Example Suites' },
      })}</script><p>See you soon!</p>`,
    ].join('\r\n'),
  );

export const restaurantEmail = (): Buffer =>
  Buffer.from(
    [
      'From: Taberna <hello@taberna.example>',
      'Subject: Table confirmed',
      'Content-Type: text/html; charset=utf-8',
      '',
      `<script type="application/ld+json">${JSON.stringify({
        '@context': 'http://schema.org',
        '@type': 'FoodEstablishmentReservation',
        reservationNumber: 'TR-8812',
        startTime: '2027-05-14T19:30:00+01:00',
        partySize: 4,
        reservationFor: {
          '@type': 'FoodEstablishment',
          name: 'Taberna da Rua',
          address: 'Rua da Rosa 18, Lisbon',
        },
      })}</script>`,
    ].join('\r\n'),
  );

const vcs = (
  n: number,
  from: string,
  to: string,
  num: string,
  startZ: string,
  endZ: string,
  dep: [string, string],
  arr: [string, string],
) =>
  [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'BEGIN:VEVENT',
    `UID:${n}-1000@example-air.test`,
    `DTSTART:${startZ}`,
    `DTEND:${endZ}`,
    `SUMMARY:Your flight from ${from} to ${to}`,
    `DESCRIPTION:Booking reference: QX7MLB  \\n \\n Operated by: Example Air  \\n Flight number: ${num} \\n Total travel time: 3h 50m \\n\\n Departure - Date: ${dep[0]} \\n Time: ${dep[1]} \\n From: Ben Gurion Intl Arpt (${from}) \\n\\n Arrival \\n Date: ${arr[0]} \\n Time: ${arr[1]} \\n At: Fiumicino (${to})`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

/**
 * A forwarded airline confirmation without structured data: plain text + one .vcs per leg,
 * a per-person fare before the real total, and a legal footer with a huge amount.
 * Modelled on a real ITA Airways email (all details invented).
 */
export const forwardedAirlineEmail = (): Buffer => {
  const text = [
    '-----Original Message-----',
    'From: Example Air Booking <booking@example-air.test>',
    'Subject: Thank you for booking with us | From Tel Aviv to Rome on 17 November 2026',
    '',
    'Dear Ms Cohen,',
    'Departure IATA Code TLV',
    'Arrival IATA Code FCO',
    'Departure City Tel Aviv',
    'Arrival City Rome',
    'Final price',
    'USD  324.97',
    '(incl. taxes, fees and surcharges)',
    'Manage your booking: https://www.example-air.test/myflights/mmb?ref=QX7MLB',
    'Passenger',
    'Ms Dana Cohen',
    'Price details',
    'Fare',
    'USD 130.00',
    'Ticket number: 1234567890123',
    'Example Air S.p.A. Share Capital EUR 792.682.926,83 fully paid-up',
  ].join('\r\n');
  const b = 'BOUNDARY42';
  return Buffer.from(
    [
      'From: Dana <dana@example.test>',
      'Subject: FW: Thank you for booking with us | From Tel Aviv to Rome on 17 November 2026',
      'MIME-Version: 1.0',
      `Content-Type: multipart/mixed; boundary="${b}"`,
      '',
      `--${b}`,
      'Content-Type: text/plain; charset=utf-8',
      '',
      text,
      `--${b}`,
      'Content-Type: text/X-vCalendar; name="1_TLV-FCO.ics"',
      'Content-Disposition: attachment; filename="1_TLV-FCO.ics"',
      '',
      vcs(
        1,
        'TLV',
        'FCO',
        'AZ 815',
        '20261117T063000Z',
        '20261117T102000Z',
        ['17 Nov 2026', '08:30'],
        ['17 Nov 2026', '11:20'],
      ),
      `--${b}`,
      'Content-Type: text/X-vCalendar; name="2_FCO-TLV.ics"',
      'Content-Disposition: attachment; filename="2_FCO-TLV.ics"',
      '',
      vcs(
        2,
        'FCO',
        'TLV',
        'AZ 810',
        '20261119T215000Z',
        '20261120T011000Z',
        ['19 Nov 2026', '22:50'],
        ['20 Nov 2026', '03:10'],
      ),
      `--${b}--`,
      '',
    ].join('\r\n'),
  );
};

/**
 * A Hebrew hotel confirmation from a travel agency, forwarded twice (the forward headers carry
 * their own dates and times). Modelled on a real email; every detail is invented.
 */
export const forwardedHebrewHotelEmail = (): Buffer => {
  const maps = (q: string) =>
    `<https://www.google.com/maps/search/${encodeURIComponent(q)}?entry=gmail&source=g>`;
  const text = [
    'From: Noa Levi <noa.levi@gmail.com>',
    'Sent: Monday, 7 September 2026 14:43',
    'Subject: Fwd: הזמנתך אושרה - Hotel Aurora',
    '---------- Forwarded message ---------',
    'From: Sky Travel Bookings <noreply@sky-travel.test <mailto:noreply@sky-travel.test> >',
    'Date: Mon, 7 Sept 2026, 14:28',
    '‪Subject: הזמנתך אושרה - Hotel Aurora',
    'שלום Dan, תודה שביצעת הזמנה דרך Sky Travel. ההזמנה שלך אושרה.',
    'Hotel Aurora ★★★★',
    `Via Example 12, Rome ${maps('Via Example 12, Rome')}`,
    'מספר הזמנה:',
    '4821-7730',
    'צ׳ק-אין:',
    ` ${maps('נוב׳ 17, 2026')} נוב׳ 17, 2026`,
    'צ׳ק-אאוט:',
    ` ${maps('נוב׳ 19, 2026')} נוב׳ 19, 2026 (2-לילות)`,
    'שעת צ׳ק-אין:',
    'החל מהשעה 14:00 (זמן מקומי)',
    'שעת צ׳ק-אאוט:',
    'עד השעה 11:00 (זמן מקומי)',
    'מספר חדרים:',
    '1',
    'חדר:',
    'Superior Double Room',
    'סה״כ:',
    '1396 ILS',
    'תשלום במלון:',
    '€15',
    'נוסעים',
    'Dan Levi',
    'Noa Levi',
    'תנאי ביטול',
    'ביטול בחינם לפני 12 בנוב׳ 2026 23:59 (GMT).',
  ].join('\r\n');
  return Buffer.from(
    [
      'From: Noa Levi <noa.levi@yahoo.com>',
      'Subject: =?UTF-8?B?' +
        Buffer.from('FW: הזמנתך אושרה - Hotel Aurora').toString('base64') +
        '?=',
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=utf-8',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(text).toString('base64').replace(/.{76}/g, '$&\r\n'),
    ].join('\r\n'),
  );
};

/**
 * A Hebrew tour ticket from a booking platform, forwarded: the subject is only a date and a
 * code, the product line carries the ticket code, and the meeting point has a Maps link.
 * Modelled on a real email; every detail is invented.
 */
export const forwardedHebrewTourEmail = (): Buffer => {
  const text = [
    'From: Food Walks <vendor-1234@bokun.test>',
    'Sent: Sunday, 1 November 2026 10:49',
    "Subject: הזמנה: יום ד׳ 18.נוב׳ '26 @ 10:00 (FW-T5550001)",
    'www.foodwalks.test',
    'תודה על הזמנתך!',
    'Trastevere street food walk',
    '4 food walk',
    'מתי',
    'יום רביעי 18 נוב׳ 2026',
    '10:00 - 13:30',
    'משך 3.5 שעות',
    'נקודת מפגש  <https://www.google.com/maps/dir/?api=1&destination=41.88,12.47> ניווט ליעד',
    'Caffe Example',
    'Piazza Example 5, 00153 Roma, איטליה',
    'Trastevere street food walk (FW-T5550001)',
    'food walk (4)',
    '€15.00',
    'סה"כ',
    '\t€60.00',
    'ראו בזאת אישור להזמנתכם אשר מספרה: FW-7770001',
  ].join('\r\n');
  return Buffer.from(
    [
      'From: Dana <dana@yahoo.com>',
      'Subject: =?UTF-8?B?' +
        Buffer.from("FW: הזמנה: יום ד׳ 18.נוב׳ '26 @ 10:00 (FW-T5550001)").toString('base64') +
        '?=',
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=utf-8',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(text).toString('base64').replace(/.{76}/g, '$&\r\n'),
    ].join('\r\n'),
  );
};

/**
 * An airline e-ticket receipt PDF (Amadeus-style layout), invented values. Lines follow the order
 * a PDF text layer gives them: labels after their values ("02FEB2027Date:"), each leg as four
 * place lines then "XQ381 06:40" / date / arrival time / date, footnote markers like "(2)",
 * a baggage table headed by code pairs ("TLVFCO"), and a total above 1,000 with no separator.
 */
export const eticketPdf = (): Buffer =>
  makePdf([
    '_Issuing officeINTERNET BOOKING,EXAMPLE AIR',
    'AIRWAYS,HEAD OFFICE, AIRPORT CITY',
    'ISRAEL',
    'Telephone: 972 3 5550000',
    '02FEB2027Date:',
    'Passenger: Levi Dana Ms (ADT)',
    'XQ Booking code: QWX4TR',
    '1239990001111Ticket number:',
    'TICKET RECEIPT',
    'Please note this document is your ticket receipt. For your Boarding Pass, please contact the check-in counters.',
    'FlightTo Departure Arrival Last check-inFrom',
    'TEL AVIV YAFO',
    'BEN GURION INTL',
    'ROME',
    'FIUMICINO',
    'XQ381 06:40',
    '03MAR2027',
    '09:55',
    '03MAR2027',
    '____',
    '3Terminal: 1Terminal:',
    'Operated by:',
    'EXAMPLE AIR',
    'Seat: Marketed by:',
    'EXAMPLE AIR 03MAR2027 (2)',
    'NVA:Booking status:',
    'OK (1)1PC (4)',
    '_',
    'ROME',
    'FIUMICINO',
    'TEL AVIV YAFO',
    'BEN GURION INTL',
    'XQ382 23:10',
    '09MAR2027',
    '03:35',
    '10MAR2027',
    '____',
    'Operated by:',
    'EXAMPLE AIR',
    'EXAMPLE AIR 09MAR2027 (2)',
    'OK (1)1PC (4)',
    '(1) OK = Confirmed (2) NVB = Not valid before (3) NVA = Not valid after',
    'Baggage Policy',
    'TLVFCO',
    'Free of Charge UPTO50LB 23KG1st Checked Bag:',
    'FCOTLV',
    'Free of Charge UPTO50LB 23KG1st Checked Bag:',
    'PAYMENT DETAILS FARE DETAILS',
    'Fare: USD 1310.00',
    'Taxes/Fees/Charges: USD 24.00AP',
    'USD 116.00IL',
    'Total Amount: USD 1450.00',
  ]);
