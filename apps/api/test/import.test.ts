import { describe, expect, it, vi } from 'vitest';
import { draftsFromAi, extractWithAi } from '../src/bookings/parse/ai.js';
import { draftsFromCalendar, parseCalendar } from '../src/bookings/parse/calendar.js';
import { parseFile, parseText, reconcile } from '../src/bookings/parse/index.js';
import {
  findDates,
  findDurationMinutes,
  findPrice,
  findProvider,
  findTimeSpan,
  findTravellers,
  isNoiseSubject,
  labelValue,
  stripForwardHeaders,
} from '../src/bookings/parse/text.js';
import { flightTitle } from '../src/bookings/parse/title.js';
import { makePdf } from './fixtures/makePdf.js';
import {
  eticketPdf,
  forwardedAirlineEmail,
  forwardedHebrewHotelEmail,
  forwardedHebrewTourEmail,
} from './fixtures/emails.js';

describe('forwarded airline email with calendar attachments', () => {
  it('reads every field without AI', async () => {
    const [d, ...rest] = await parseFile(forwardedAirlineEmail(), 'EMAIL', 'FW booking.eml');
    expect(rest).toEqual([]);
    expect(d).toMatchObject({
      type: 'FLIGHT',
      title: 'Tel Aviv ⇄ Rome',
      provider: 'Example Air',
      confirmationCode: 'QX7MLB',
      bookingUrl: 'https://www.example-air.test/myflights/mmb?ref=QX7MLB',
      price: '324.97',
      currency: 'USD',
      travellers: 1,
    });
    expect(d!.segments).toEqual([
      expect.objectContaining({
        number: 'AZ 815',
        fromCode: 'TLV',
        fromName: 'Ben Gurion Intl Arpt',
        toCode: 'FCO',
        departLocal: '2026-11-17T08:30',
        departTz: '+02:00',
        arriveLocal: '2026-11-17T11:20',
        arriveTz: '+01:00',
      }),
      expect.objectContaining({
        number: 'AZ 810',
        departLocal: '2026-11-19T22:50',
        arriveLocal: '2026-11-20T03:10',
        arriveTz: '+02:00',
      }),
    ]);
    expect(d!.fromSource).not.toContain('fromSource');
  });
});

describe('forwarded Hebrew hotel confirmation', () => {
  it('reads the stay, not the forwarding headers', async () => {
    const [d, ...rest] = await parseFile(forwardedHebrewHotelEmail(), 'EMAIL', 'FW booking.eml');
    expect(rest).toEqual([]);
    expect(d).toMatchObject({
      type: 'STAY',
      title: 'Hotel Aurora',
      provider: 'Superior Double Room · 2 nights',
      confirmationCode: '4821-7730',
      startLocal: '2026-11-17T14:00',
      endLocal: '2026-11-19T11:00',
      address: 'Via Example 12, Rome',
      price: '1396.00',
      currency: 'ILS',
      travellers: 2,
      notes: 'Booked via Sky Travel',
    });
  });

  it('understands Hebrew dates, labels on their own line and forward chains', () => {
    expect(findDates('נוב׳ 17, 2026 · 12 בנוב׳ 2026 · 3 בדצמבר 2026')).toEqual([
      '2026-11-17',
      '2026-11-12',
      '2026-12-03',
    ]);
    expect(labelValue('מספר הזמנה:\n\n4821-1111\n', /מספר הזמנה/)).toBe('4821-1111');
    expect(
      stripForwardHeaders(
        'From: Ann <ann@gmail.com>\nSent: Monday, 7 September 2026 14:43\nCheck-in 15:00',
      ),
    ).toBe('Check-in 15:00');
    // A ticket's own "Date:" line is not a forwarding header.
    expect(stripForwardHeaders('Date: 16 May 2027  Entry: 09:30')).toContain('09:30');
    expect(
      findProvider(
        'From: Ann <ann@gmail.com>\nFrom: Rome Hotels Reservations <noreply@romehotels.test>',
        {
          name: 'Ann',
          address: 'ann@yahoo.com',
        },
      ),
    ).toBe('Rome Hotels');
    expect(findProvider('no headers', { name: 'Ann', address: 'ann@yahoo.com' })).toBeNull();
    expect(
      findProvider('no headers', { name: 'Booking.com', address: 'noreply@booking.com' }),
    ).toBe('Booking.com');
  });
});

describe('forwarded Hebrew tour ticket', () => {
  it('reads the product, time span, meeting point and order number', async () => {
    const [d] = await parseFile(forwardedHebrewTourEmail(), 'EMAIL', 'ticket.eml');
    expect(d).toMatchObject({
      type: 'TOUR',
      title: 'Trastevere street food walk',
      provider: 'Food Walks',
      confirmationCode: 'FW-7770001',
      startLocal: '2026-11-18T10:00',
      endLocal: '2026-11-18T13:30',
      location: 'Caffe Example',
      address: 'Piazza Example 5, 00153 Roma, איטליה',
      travellers: 4,
      price: '60.00',
      currency: 'EUR',
    });
  });

  it('knows when a subject is only a date and a code', () => {
    expect(isNoiseSubject("הזמנה: יום ד׳ 18.נוב׳ '26 @ 10:00 (FW-T5550001)")).toBe(true);
    expect(isNoiseSubject('Booking confirmed: Wed 18 Nov 2026 at 10:00')).toBe(true);
    expect(isNoiseSubject('Your tickets for La Traviata')).toBe(false);
    expect(findDurationMinutes('Duration: 2 hours')).toBe(120);
    expect(findTimeSpan('Wed 18 Nov, 21:00–00:30')).toEqual({ start: '21:00', end: '00:30' });
  });
});

describe('airline e-ticket receipt PDF', () => {
  it('reads both legs, codes, zones, the round-trip title, passengers and the total', async () => {
    const [d, ...rest] = await parseFile(eticketPdf(), 'PDF', 'QWX4TR.pdf');
    expect(rest).toHaveLength(0);
    expect(d).toMatchObject({
      type: 'FLIGHT',
      title: 'Tel Aviv ⇄ Rome',
      confirmationCode: 'QWX4TR',
      provider: 'EXAMPLE AIR',
      startLocal: '2027-03-03T06:40',
      travellers: 1,
      price: '1450.00',
      currency: 'USD',
    });
    expect(d!.segments).toEqual([
      {
        carrier: 'XQ',
        number: 'XQ 381',
        fromCode: 'TLV',
        fromName: 'Ben Gurion Intl',
        toCode: 'FCO',
        toName: 'Fiumicino',
        departLocal: '2027-03-03T06:40',
        arriveLocal: '2027-03-03T09:55',
        departTz: 'Asia/Jerusalem',
        arriveTz: 'Europe/Rome',
      },
      {
        carrier: 'XQ',
        number: 'XQ 382',
        fromCode: 'FCO',
        fromName: 'Fiumicino',
        toCode: 'TLV',
        toName: 'Ben Gurion Intl',
        departLocal: '2027-03-09T23:10',
        arriveLocal: '2027-03-10T03:35',
        departTz: 'Europe/Rome',
        arriveTz: 'Asia/Jerusalem',
      },
    ]);
  });

  it('reads totals of 1,000 or more written without a thousands separator', () => {
    expect(findPrice('Fare: USD 1310.00\nTotal Amount: USD 1450.00')).toEqual({
      price: '1450.00',
      currency: 'USD',
    });
    expect(findPrice('Total 2450 EUR')).toEqual({ price: '2450.00', currency: 'EUR' });
    expect(findPrice('Total: €1,248.50')).toEqual({ price: '1248.50', currency: 'EUR' });
  });
});

const JSON_HEADERS = { headers: { 'content-type': 'application/json' } };

describe('AI usage reporting', () => {
  it('reports tokens and latency for each call (used by the evals)', async () => {
    const seen: { inputTokens: number; outputTokens: number; model: string }[] = [];
    const fake = (async () =>
      new Response(
        JSON.stringify({
          content: [{ type: 'text', text: JSON.stringify({ bookings: [] }) }],
          stop_reason: 'end_turn',
          usage: { input_tokens: 1200, output_tokens: 90 },
        }),
        JSON_HEADERS,
      )) as unknown as typeof fetch;
    await extractWithAi(
      {
        apiKey: 'k',
        allow: async () => true,
        model: 'test-model',
        fetch: fake,
        onUsage: (u) => seen.push(u),
      },
      { text: 'x' },
    );
    expect(seen).toEqual([
      expect.objectContaining({ model: 'test-model', inputTokens: 1200, outputTokens: 90 }),
    ]);
  });
});

describe('calendar files', () => {
  it('keeps zoned times and turns other events into their own bookings', () => {
    const events = parseCalendar(
      [
        'BEGIN:VCALENDAR',
        'BEGIN:VEVENT',
        'DTSTART;TZID=Europe/Rome:20261118T203000',
        'DTEND;TZID=Europe/Rome:20261118T230000',
        'SUMMARY:La Traviata – Teatro dell\\, Opera',
        'LOCATION:Piazza Beniamino Gigli 7\\, Rome',
        'DESCRIPTION:Order FD-77120\\n2 tickets',
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\r\n'),
    );
    expect(draftsFromCalendar(events)).toEqual([
      expect.objectContaining({
        title: 'La Traviata – Teatro dell, Opera',
        startLocal: '2026-11-18T20:30',
        endLocal: '2026-11-18T23:00',
        timeZone: 'Europe/Rome',
        location: 'Piazza Beniamino Gigli 7, Rome',
        confirmationCode: 'FD-77120',
      }),
    ]);
  });

  it('titles trips by their destination, not their connections', () => {
    const leg = (from: string, to: string, dep: string, arr: string) => ({
      fromCode: from,
      toCode: to,
      departLocal: dep,
      arriveLocal: arr,
      departTz: 'UTC',
      arriveTz: 'UTC',
    });
    const legs = [
      leg('TLV', 'ZRH', '2026-11-17T06:00', '2026-11-17T09:00'),
      leg('ZRH', 'FCO', '2026-11-17T10:30', '2026-11-17T12:00'),
      leg('FCO', 'ZRH', '2026-11-22T08:00', '2026-11-22T09:30'),
      leg('ZRH', 'TLV', '2026-11-22T11:00', '2026-11-22T16:00'),
    ];
    expect(flightTitle(legs, { TLV: 'Tel Aviv', FCO: 'Rome' })).toBe('Tel Aviv ⇄ Rome');
    expect(flightTitle(legs.slice(0, 2))).toBe('TLV → FCO');
  });
});

describe('text details', () => {
  it('prefers labelled totals and ignores legal footers', () => {
    expect(
      findPrice('Fare\nUSD 130.00\nFinal price\nUSD  324.97\nShare Capital EUR 792.682.926,83'),
    ).toEqual({
      price: '324.97',
      currency: 'USD',
    });
  });
  it("doesn't borrow the previous line's label for an amount with its own text", () => {
    expect(
      findPrice(
        'Original price: €150.00\nTotal paid: €120.00\nCancellation insurance covers up to €500.00',
      ),
    ).toEqual({ price: '120.00', currency: 'EUR' });
  });
  it('counts travellers without reading across lines', () => {
    expect(findTravellers('USD 130.00\n\nTicket number: 1')).toBeNull();
    expect(findTravellers('Tickets x4')).toBe(4);
    expect(findTravellers('Passengers\nMr Avi Levi\nMs Noa Levi')).toBe(2);
  });
});

describe('AI extraction', () => {
  const aiBooking = {
    type: 'FLIGHT',
    title: 'Tel Aviv ⇄ Rome',
    provider: 'Example Air',
    confirmationCode: null,
    price: '324.97',
    currency: 'usd',
    travellers: 1,
    notes: '1 carry-on (8 kg) and 1 personal item per passenger',
    bookingUrl: 'javascript:alert(1)',
    segments: [
      {
        number: 'AZ 815',
        fromCode: 'TLV',
        toCode: 'FCO',
        departLocal: '2026-11-17T06:30',
        departTz: 'Asia/Jerusalem',
      },
      {
        number: 'AZ810',
        fromCode: 'FCO',
        toCode: 'tlv',
        departLocal: 'Nov 19 22:50',
        departTz: 'Mars/Base',
      },
    ],
  };

  it('validates every field the model returns', () => {
    const [d] = draftsFromAi({ bookings: [aiBooking, { type: 'STAY' }] });
    expect(d).toMatchObject({ currency: 'USD', bookingUrl: null, notes: aiBooking.notes });
    expect(d!.segments).toHaveLength(1); // the leg with an unreadable time is dropped
    expect(draftsFromAi({ nope: true })).toEqual([]);
  });

  it('lets exact calendar times win and fills gaps from the rules', async () => {
    const [rules] = await parseFile(forwardedAirlineEmail(), 'EMAIL', 'x.eml');
    const ai = draftsFromAi({ bookings: [{ ...aiBooking, segments: [aiBooking.segments[0]] }] });
    const [d] = reconcile(ai, [rules!], rules!.segments);
    expect(d!.segments[0]).toMatchObject({
      departLocal: '2026-11-17T08:30',
      departTz: 'Asia/Jerusalem',
      fromName: 'Ben Gurion Intl Arpt',
    });
    expect(d).toMatchObject({
      confirmationCode: 'QX7MLB',
      bookingUrl: 'https://www.example-air.test/myflights/mmb?ref=QX7MLB',
    });
  });

  it('sends the email to Claude with a JSON schema answer and falls back on errors', async () => {
    const fake = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init!.body));
      // Structured outputs, not forced tool use (which the newest models reject).
      expect(body.output_config.format.type).toBe('json_schema');
      expect(body.tool_choice).toBeUndefined();
      expect(body.tools).toBeUndefined();
      expect(body.messages[0].content.at(-1).text).toContain('Subject: FW: Thank you');
      return new Response(
        JSON.stringify({
          content: [{ type: 'text', text: JSON.stringify({ bookings: [aiBooking] }) }],
          stop_reason: 'end_turn',
          usage: { input_tokens: 10, output_tokens: 10 },
        }),
        JSON_HEADERS,
      );
    });
    const drafts = await parseFile(forwardedAirlineEmail(), 'EMAIL', 'x.eml', {
      ai: {
        apiKey: 'test',
        allow: async () => true,
        model: 'test-model',
        fetch: fake as unknown as typeof fetch,
      },
    });
    expect(fake).toHaveBeenCalledOnce();
    expect(drafts[0]).toMatchObject({
      title: 'Tel Aviv ⇄ Rome',
      notes: aiBooking.notes,
      confirmationCode: 'QX7MLB',
    });

    const failing = vi.fn(async () => new Response('overloaded', { status: 529 }));
    const fallback = await parseFile(forwardedAirlineEmail(), 'EMAIL', 'x.eml', {
      ai: {
        apiKey: 'test',
        allow: async () => true,
        model: 'test-model',
        fetch: failing as unknown as typeof fetch,
      },
    });
    expect(fallback[0]).toMatchObject({ price: '324.97', segments: expect.any(Array) });
    expect(
      await extractWithAi(
        {
          apiKey: 'k',
          allow: async () => true,
          model: 'm',
          fetch: (async () => {
            throw new Error('offline');
          }) as typeof fetch,
        },
        { text: 'x' },
      ),
    ).toBeNull();
  });
});

describe('AI-first extraction', () => {
  const doc = [
    'Hotel Voucher',
    'Hotel Name: Example Suites Midtown',
    'Reservation ID: QX-4471',
    'Arrival Date: Mar 3, 2027',
    'Departure Date: Mar 6, 2027',
    'Traveler(s): Dana Levi +1 Guest',
    'Optional Fees: Parking: USD 60 Per Day. Pet Fee: USD 100.00 Per Stay.',
  ].join('\n');

  const stay = (over: Record<string, unknown> = {}) => ({
    type: 'stay', // strict mode may change only the casing of enum values
    title: 'Example Suites Midtown',
    provider: '',
    confirmationCode: 'QX-4471',
    bookingUrl: '',
    startLocal: '2027-03-03',
    endLocal: '2027-03-06',
    timeZone: '',
    location: '',
    address: '',
    price: '',
    currency: '',
    travellers: 2,
    notes: '',
    segments: [],
    evidence: {
      confirmationCode: 'Reservation ID: QX-4471',
      startLocal: 'Arrival Date: Mar 3, 2027',
      endLocal: 'Departure Date: Mar 6, 2027',
      price: '',
    },
    ...over,
  });

  const reply = (bookings: unknown[]) =>
    new Response(
      JSON.stringify({
        stop_reason: 'end_turn',
        content: [{ type: 'text', text: JSON.stringify({ bookings }) }],
        usage: { input_tokens: 10, output_tokens: 10 },
      }),
      JSON_HEADERS,
    );

  it('uses a strict schema with no optional fields or unions', async () => {
    let schema: unknown;
    const fake = vi.fn(async (_u: unknown, init?: RequestInit) => {
      schema = JSON.parse(String(init!.body)).output_config.format.schema;
      return reply([stay()]);
    });
    await extractWithAi(
      { apiKey: 'k', allow: async () => true, model: 'm', fetch: fake as unknown as typeof fetch },
      { text: doc, docText: doc },
    );
    expect(schema).toBeDefined();
    const walk = (node: any): void => {
      if (!node || typeof node !== 'object') return;
      expect(Array.isArray(node.type)).toBe(false);
      expect(node.anyOf).toBeUndefined();
      if (node.type === 'object') {
        expect(node.additionalProperties).toBe(false);
        expect([...node.required].sort()).toEqual(Object.keys(node.properties).sort());
      }
      Object.values(node.properties ?? {}).forEach(walk);
      walk(node.items);
    };
    walk(schema);
  });

  it('trusts values whose quotes are in the document, and flags the rest', () => {
    const [ok] = draftsFromAi({ bookings: [stay()] }, doc);
    expect(ok).toMatchObject({ type: 'STAY', price: null, travellers: 2, toCheck: [] });

    const [made_up] = draftsFromAi(
      {
        bookings: [
          stay({
            confirmationCode: 'QX-4417', // quote doesn't state this code
            price: '100.00',
            currency: 'USD',
            evidence: { ...stay().evidence, price: 'Total paid: USD 100.00' }, // not in the document
          }),
        ],
      },
      doc,
    );
    expect(made_up!.toCheck!.sort()).toEqual(['confirmationCode', 'price']);

    const [backwards] = draftsFromAi(
      {
        bookings: [
          stay({ endLocal: '2027-03-01', evidence: { ...stay().evidence, endLocal: '' } }),
        ],
      },
      doc,
    );
    expect(backwards!.toCheck).toContain('endLocal');
  });

  it('retries with the stronger model when the answer fails verification', async () => {
    const models: string[] = [];
    const fake = vi.fn(async (_u: unknown, init?: RequestInit) => {
      const { model } = JSON.parse(String(init!.body));
      models.push(model);
      return reply([model === 'fast' ? stay({ evidence: {} }) : stay()]);
    });
    const drafts = await extractWithAi(
      {
        apiKey: 'k',
        allow: async () => true,
        model: 'fast',
        escalationModel: 'strong',
        fetch: fake as unknown as typeof fetch,
      },
      { text: doc, docText: doc },
    );
    expect(models).toEqual(['fast', 'strong']);
    expect(drafts![0]!.toCheck).toEqual([]);

    models.length = 0;
    await extractWithAi(
      {
        apiKey: 'k',
        allow: async () => true,
        model: 'fast',
        escalationModel: 'strong',
        fetch: (async (_u: unknown, init?: RequestInit) => {
          models.push(JSON.parse(String(init!.body)).model);
          return reply([stay()]);
        }) as typeof fetch,
      },
      { text: doc, docText: doc },
    );
    expect(models).toEqual(['fast']); // verified on the first try: no second call
  });

  const check = (over: Record<string, unknown>, evidence: Record<string, string>, text: string) =>
    draftsFromAi({ bookings: [stay({ ...over, evidence })] }, text)[0]!.toCheck!;
  const code = { confirmationCode: 'QX-4471' };

  it.each([
    ['another year', '2026-03-03', 'Arrival: Mar 3, 2027', false],
    ['a two-digit year', '2027-03-03', 'Arrival: 03/03/27', true],
    ['a weekday that is not that day', '2026-03-03', 'Arrival: Wed, 3 March', false],
    ['the right weekday', '2027-03-03', 'Arrival: Wed, 3 March', true],
    ['another time', '2027-03-03T05:00', 'Arrival: Mar 3, 2027 15:00', false],
    ['a 12-hour time', '2027-03-03T15:00', 'Arrival: Mar 3, 2027, 3 PM', true],
    ['Hebrew', '2027-03-03', 'הגעה: 3 במרץ 2027', true],
    ['Italian', '2027-03-03', 'Arrivo: 3 marzo 2027', true],
    ['French', '2027-02-03', 'Arrivée : 3 février 2027', true],
    ['another month in French', '2027-03-03', 'Arrivée : 3 février 2027', false],
    ['a dotted date, which is no time', '2027-03-05T15:00', 'Arrival 05.03.2027', false],
    ['time after a colon', '2027-05-14T19:30', '14/05/2027 שעה:19:30', true],
    ['time after a comma', '2027-05-14T19:30', '14.05.2027,19:30', true],
    ['seconds', '2027-05-14T19:30', 'May 14, 2027 7:30:00 PM', true],
    ['a range in PM', '2027-05-14T19:00', '14 May 2027, 7 - 9 PM', true],
    ['Spanish p. m.', '2027-05-14T19:30', '14 de mayo de 2027, 7:30 p. m.', true],
    ['Italian hours', '2027-05-14T19:00', '14 maggio 2027 alle ore 19', true],
    ['Hebrew evening', '2027-05-14T20:00', '14/5/27 בשעה 8:00 בערב', true],
    ['a guessed year', '2024-05-14T19:30', '14 May 19:30', false],
    ['an Italian weekday in another year', '2026-05-14', 'venerdì 14 maggio', false],
    ['an Italian weekday', '2027-05-14', 'venerdì 14 maggio', true],
    ['a German weekday in another year', '2026-05-14', 'Freitag 14. Mai', false],
    ['a Hebrew weekday in another year', '2026-05-14', 'יום שישי 14 במאי', false],
    ['a Hebrew weekday', '2027-05-14', 'יום שישי, 14 במאי', true],
    ['a hotel named like a weekday', '2027-05-14', 'Sun Hotel, 14 May 2027', true],
    ['the word may', '2027-06-14', 'You may arrive 14/06/2027', true],
    ['an Italian Tuesday', '2027-06-15', 'mar. 15/06/2027', true],
    ['a stay over New Year', '2026-12-30', 'Dec 30 - Jan 2, 2027', true],
    ['its wrong year', '2027-12-30', 'Dec 30 - Jan 2, 2027', false],
    ['a range in one month', '2027-05-14', '14-17 May 2027', true],
    ['the hour as the day', '2027-05-19', '14 May 2027 19:30', false],
    ['the hour as the month', '2027-07-14', '14/05/2027 07:30', false],
    ['a US date', '2027-05-14', '05/14/2027', true],
    ['Polish', '2027-05-14', '14 maja 2027', true],
    ['Russian', '2027-05-14', '14 мая 2027', true],
    ['Greek', '2027-05-14', '14 Μαΐου 2027', true],
    ['a second Hebrew March', '2027-03-14', '14 במרס 2027', true],
    ['Japanese', '2027-05-14', '2027年5月14日', true],
    ['French hours', '2027-05-14T09:30', '14 mai 2027 à 9 h 30', true],
    ['Spanish hours', '2027-05-14T21:00', '14 de mayo de 2027 a las 21', true],
    ["o'clock", '2027-05-14T09:00', "14 May 2027, 9 o'clock", true],
    ['a Hebrew evening read as morning', '2027-05-14T08:30', '14/5/2027 8:30 בערב', false],
    ['a Hebrew hour read as morning', '2027-05-14T08:00', '14/5/2027 8 בערב', false],
    ['Hebrew at night', '2027-05-14T23:00', '14/5/2027 11 בלילה', true],
    ['the day it was booked', '2027-02-10', 'Booked on 10 Feb 2027 for 14 May 2027', false],
    [
      'the day beside the day it was booked',
      '2027-05-14',
      'Booked on 10 Feb 2027 for 14 May 2027',
      true,
    ],
    ['dotted days without a year', '2027-05-14', '14.05. - 17.05.2027', true],
    ['a dotted range with nothing between', '2027-05-14', '14.05.-17.05.2027', true],
    ['a slashed range with nothing between', '2027-05-14', '14/05-17/05/2027', true],
    ['an evening written with a dot', '2027-05-14T19:30', '14 May 2027, 19.30.', true],
    ['a reception open all day', '2027-05-14', '14 May 2027 (reception open 24 h)', true],
    ['a cancellation deadline', '2027-05-10', 'Free cancellation until 10 May 2027', false],
    ['a time left out', '2027-05-14', 'Arrival: 14 May 2027, 15:00', false],
  ])('checks a date against its quote: %s', (_name, startLocal, quote, ok) => {
    const text = `QX-4471\n${quote}`;
    const out = check({ startLocal, endLocal: '' }, { ...code, startLocal: quote }, text);
    expect(out.includes('startLocal')).toBe(!ok);
  });

  it('accepts a year the text leaves out only when the trip or the email explains it', () => {
    const quote = 'Arrival: 14 May';
    const flags = (startLocal: string, context?: Parameters<typeof draftsFromAi>[2]) =>
      draftsFromAi(
        {
          bookings: [stay({ startLocal, endLocal: '', evidence: { ...code, startLocal: quote } })],
        },
        `QX-4471\n${quote}`,
        context,
      )[0]!.toCheck;
    const trip = { destination: 'Lisbon', startDate: '2027-05-14', endDate: '2027-05-19' };
    expect(flags('2027-05-14', { trip })).toEqual([]);
    expect(flags('2026-05-14', { trip })).toEqual(['startLocal']);
    const sentAt = new Date('2026-12-01T10:00:00Z');
    expect(flags('2027-05-14', { sentAt })).toEqual([]);
    expect(flags('2026-05-14', { sentAt })).toEqual(['startLocal']);
    expect(flags('2027-05-14')).toEqual(['startLocal']);
  });

  it('finds the time of a date elsewhere in the document', () => {
    const quote = 'Arrival: Mar 3, 2027';
    const at = (startLocal: string) =>
      check(
        { startLocal, endLocal: '' },
        { ...code, startLocal: quote },
        `QX-4471\n${quote}\nCheck-in from 4:00 PM`,
      );
    expect(at('2027-03-03T16:00')).toEqual([]);
    expect(at('2027-03-03T14:00')).toEqual(['startLocal']);
  });

  it.each([
    ['45.00', 'ILS', 'Total: ₪1,450.00', ['price']],
    ['1450.00', 'ILS', 'Total: ₪1,450.00', []],
    ['1450.00', 'EUR', 'Totale 1.450,00 €', []],
    ['1450.00', 'EUR', 'Total 1 450 €', []],
    ['1450.00', 'EUR', 'Total: ₪1,450.00', ['currency']],
    // The document names the dollar elsewhere: "USD 60 Per Day".
    ['1450.00', 'USD', 'Total: $1,450.00', []],
    ['1450.00', 'CAD', 'Total: $1,450.00', ['currency']],
    ['1450.00', 'CAD', 'Total: CA$1,450.00', []],
    ['1450.00', 'USD', 'Total: CA$1,450.00', ['currency']],
    ['1450.00', 'EUR', 'Totale 1 450,00 €', []],
    ['450.00', 'EUR', 'Totale 1 450,00 €', ['price']],
    ['2.00', 'EUR', 'Total for 2 guests: €450.00', ['price']],
    ['45.00', 'EUR', 'Total €450.00 incl. tax €45.00', ['price']],
    ['400.00', 'EUR', 'Subtotal €400.00, total €450.00', ['price']],
    ['450.00', 'EUR', 'Subtotal €400.00, total €450.00', []],
    ['450.00', 'EUR', 'Subtotal €500.00 Discount -€50.00 Total €450.00', []],
    ['450.00', 'EUR', '€450.00 total (incl. €45.00 tax)', []],
    ['45.00', 'EUR', '€450.00 total (incl. €45.00 tax)', ['price']],
    ['450.00', 'EUR', 'EUR 450.00 total, of which EUR 38.00 VAT', []],
    ['100.00', 'EUR', 'Total €450.00. Paid €100.00. Due €350.00', ['price']],
    ['50.00', 'EUR', '€450.00 total, €50.00 deposit', ['price']],
    ['45.50', 'KWD', 'Total KWD 45.500', []],
    ['450.00', 'MXN', 'Total MX$450.00', []],
    ['1450.00', 'USD', 'Total €1,450.00 (about $1,570.00)', ['currency']],
    ['1450.00', 'EUR', 'ALL TAXES INCLUDED 1450.00', ['currency']],
    ['1450.00', 'ILS', 'סה"כ 1,450 שקלים', []],
    ['1450.00', 'ILS', '1450 שח', []],
    ['1450.00', 'TRY', '1.450,00 TL', []],
    ['1450.00', 'AED', '1,450 Dhs', []],
    ['1450.00', 'JPY', '1,450 yen', []],
  ])('checks price %s %s against "%s"', (price, currency, quote, expected) => {
    const text = `${doc}\n${quote}`;
    expect(check({ price, currency }, { ...stay().evidence, price: quote }, text)).toEqual(
      expected,
    );
  });

  it('checks the times and dates of flight legs against the document', () => {
    const ticket = 'QX-4471\nXQ 381  TLV - FCO\nWed 17 Nov 2027  08:30 - 11:20\n© 2026 Example Air';
    const legs = (departLocal: string, arriveLocal: string, text = ticket) =>
      check(
        {
          type: 'FLIGHT',
          startLocal: '',
          endLocal: '',
          segments: [{ number: 'XQ381', fromCode: 'TLV', toCode: 'FCO', departLocal, arriveLocal }],
        },
        code,
        text,
      );
    expect(legs('2027-11-17T08:30', '2027-11-17T11:20')).toEqual([]);
    expect(legs('2027-11-17T06:30', '2027-11-17T11:20')).toEqual(['segments']);
    expect(legs('2027-11-17T08:30', '2027-11-17T13:20')).toEqual(['segments']);
    expect(legs('2026-11-17T08:30', '2026-11-17T11:20')).toEqual(['segments']);
    // A leg with only a date would be saved as leaving at 00:00.
    expect(legs('2027-11-17', '')).toEqual(['segments']);
    expect(
      legs('2027-11-17T08:30', '2027-11-17T11:20', 'QX-4471\nXQ381 TLVFCO 17NOV27 0830 1120'),
    ).toEqual([]);
  });

  it.each([
    ['times after the number', 'XQ 381 TLV - FCO 08:30 - 11:20\nXQ 382 FCO - TLV 18:00 - 22:15'],
    ['times before it', '08:30 - 11:20 TLV - FCO XQ 381\n18:00 - 22:15 FCO - TLV XQ 382'],
    ['times around it', '08:30 TLV\nXQ 381 3h 50m\n11:20 FCO\n18:00 FCO\nXQ 382 3h50\n22:15 TLV'],
    ['bare times', 'XQ 381 TLV FCO 0830 1120\nXQ 382 FCO TLV 1800 2215'],
    [
      'the numbers listed first',
      'Flights: XQ 381 / XQ 382\n08:30 TLV - 11:20 FCO XQ 381\n18:00 FCO - 22:15 TLV XQ 382',
    ],
  ])('keeps the times of two flights apart: %s', (_name, lines) => {
    const text = `QX-4471\nWed 17 Nov 2027\n${lines}`;
    const two = (out: [string, string], back: [string, string]) =>
      check(
        {
          type: 'FLIGHT',
          startLocal: '',
          endLocal: '',
          segments: [
            { number: 'XQ381', fromCode: 'TLV', toCode: 'FCO', times: out },
            { number: 'XQ382', fromCode: 'FCO', toCode: 'TLV', times: back },
          ].map(({ times: [dep, arr], ...s }) => ({
            ...s,
            departLocal: `2027-11-17T${dep}`,
            arriveLocal: arr && `2027-11-17T${arr}`,
          })),
        },
        code,
        text,
      );
    expect(two(['08:30', '11:20'], ['18:00', '22:15'])).toEqual([]);
    expect(two(['08:30', '22:15'], ['11:20', '18:00'])).toContain('segments');
    expect(two(['08:30', '18:00'], ['11:20', '22:15'])).toContain('segments');
    // The document has the arrivals too.
    expect(two(['08:30', ''], ['18:00', ''])).toEqual(['segments']);
  });

  it.each([
    ['a check-in time', 'XQ381 TLV-FCO 17 Nov 2027 departs 08:30. Check-in closes 07:30.'],
    ['the time it was issued', 'Issued 2 Mar 2027 10:12. XQ381 TLV-FCO 17 Nov 2027 departs 08:30.'],
  ])('does not miss an arrival because of %s', (_name, text) => {
    const segments = [
      {
        number: 'XQ381',
        fromCode: 'TLV',
        toCode: 'FCO',
        departLocal: '2027-11-17T08:30',
        arriveLocal: '',
      },
    ];
    const flight = { type: 'FLIGHT', startLocal: '', endLocal: '', segments };
    expect(check(flight, code, `QX-4471\n${text}`)).toEqual([]);
  });

  it('accepts a connection on the day a night flight lands', () => {
    const segments = [
      { number: 'AB221', departLocal: '2027-05-20T19:30', arriveLocal: '2027-05-21T08:55' },
      { number: 'AB101', departLocal: '2027-05-21T11:40', arriveLocal: '2027-05-21T17:10' },
    ].map((s, i) => ({ ...s, fromCode: ['JFK', 'CDG'][i], toCode: ['CDG', 'TLV'][i] }));
    const text =
      'QX-4471\nThu 20 May 2027\nAB221 19:30 JFK - 08:55+1 CDG\nAB101 11:40 CDG - 17:10 TLV';
    const flight = { type: 'FLIGHT', startLocal: '', endLocal: '', segments };
    expect(check(flight, code, text)).toEqual([]);
  });

  it('reads the label before a quoted date in the document', () => {
    const text = 'QX-4471\nBooked on 10 Feb 2027\nCheck-in 14 May 2027';
    const start = (startLocal: string, quote: string) =>
      check({ startLocal, endLocal: '' }, { ...code, startLocal: quote }, text);
    expect(start('2027-02-10', '10 Feb 2027')).toEqual(['startLocal']);
    expect(start('2027-05-14', '14 May 2027')).toEqual([]);
  });

  it('checks the arrival day of a flight', () => {
    const night = (arrive: string, arrival: string) =>
      check(
        {
          type: 'FLIGHT',
          startLocal: '',
          endLocal: '',
          segments: [
            {
              number: 'XQ381',
              fromCode: 'TLV',
              toCode: 'JFK',
              departLocal: '2027-11-17T08:30',
              arriveLocal: arrive,
            },
          ],
        },
        code,
        `QX-4471\nXQ 381 TLV - JFK 17 Nov 2027 08:30 - ${arrival}`,
      );
    expect(night('2027-11-18T11:20', '11:20')).toEqual(['segments']);
    expect(night('2027-11-18T11:20', '11:20 +1')).toEqual([]);
    expect(night('2027-11-18T05:20', '05:20')).toEqual([]);
  });

  it('reads the check-in and check-out hours each from its own label', () => {
    const text = `${doc}\nCheck-in from 15:00. Check-out until 11:00.`;
    const hours = (start: string, end: string) =>
      check(
        { startLocal: `2027-03-03T${start}`, endLocal: `2027-03-06T${end}` },
        stay().evidence,
        text,
      );
    expect(hours('15:00', '11:00')).toEqual([]);
    expect(hours('11:00', '15:00')).toEqual(['startLocal', 'endLocal']);
  });

  it('checks a year the text leaves out against the trip, then the email', () => {
    const quote = 'Arrival: Fri, 14 May';
    const year = (startLocal: string, context: Parameters<typeof draftsFromAi>[2]) =>
      draftsFromAi(
        {
          bookings: [stay({ startLocal, endLocal: '', evidence: { ...code, startLocal: quote } })],
        },
        `QX-4471\n${quote}`,
        context,
      )[0]!.toCheck!.includes('startLocal');
    const trip = { startDate: '2027-05-10', endDate: '2027-05-20', destination: 'Rome' };
    expect(year('2027-05-14', { trip })).toBe(false);
    // 14 May 2032 is a Friday too.
    expect(year('2032-05-14', { trip })).toBe(true);
    expect(year('2032-05-14', { sentAt: new Date('2027-01-05') })).toBe(true);
    expect(year('2027-05-14', { sentAt: new Date('2027-01-05') })).toBe(false);
  });

  const twoModels = async (fast: () => Response, strong: () => Response, docText = doc) => {
    const models: string[] = [];
    const drafts = await extractWithAi(
      {
        apiKey: 'k',
        allow: async () => true,
        model: 'fast',
        escalationModel: 'strong',
        fetch: (async (_u: unknown, init?: RequestInit) => {
          const { model } = JSON.parse(String(init!.body));
          models.push(model);
          return model === 'fast' ? fast() : strong();
        }) as typeof fetch,
      },
      { text: docText, docText },
    );
    return { drafts, models };
  };
  const failed = () => new Response(JSON.stringify({ stop_reason: 'max_tokens', content: [] }));

  it('asks the stronger model when the first found no booking', async () => {
    const { drafts, models } = await twoModels(
      () => reply([]),
      () => reply([stay()]),
    );
    expect(models).toEqual(['fast', 'strong']);
    expect(drafts).toHaveLength(1);
  });

  it('asks the stronger model when a stay has no dates', async () => {
    const { drafts } = await twoModels(
      () => reply([stay({ startLocal: '', endLocal: '' })]),
      () => reply([stay()]),
    );
    expect(drafts![0]!.startLocal).toBe('2027-03-03');
  });

  it("keeps the first model's booking when the stronger one finds none or fails", async () => {
    const flagged = () => reply([stay({ evidence: {} })]);
    expect((await twoModels(flagged, () => reply([]))).drafts).toHaveLength(1);
    expect((await twoModels(flagged, failed)).drafts).toHaveLength(1);
    // Both found nothing: an answer, not a failure.
    expect(
      (
        await twoModels(
          () => reply([]),
          () => reply([]),
        )
      ).drafts,
    ).toEqual([]);
    expect((await twoModels(failed, failed)).drafts).toBeNull();
  });

  it('keeps a booking that only the first model found, flagged', async () => {
    const show = { type: 'event', title: 'Fado night', confirmationCode: 'FN-1', evidence: {} };
    const { drafts } = await twoModels(
      () => reply([stay(), stay(show)]),
      () => reply([stay()]),
    );
    expect(drafts!.map((d) => d.title)).toEqual(['Example Suites Midtown', 'Fado night']);
    expect(drafts![1]!.toCheck).toContain('title');
  });

  it('matches the two answers booking by booking', async () => {
    const tour = (title: string, day: string, evidence = {}) =>
      stay({ type: 'event', title, confirmationCode: '', startLocal: day, endLocal: '', evidence });
    // As many bookings each, but not the same ones.
    const { drafts } = await twoModels(
      () => reply([tour('Castle tour', '2027-03-04'), tour('Harbour tour', '2027-03-04')]),
      () => reply([tour('Castle tour', '2027-03-04'), tour('Museum tour', '2027-03-04')]),
    );
    expect(drafts!.map((d) => d.title)).toEqual(['Castle tour', 'Museum tour', 'Harbour tour']);
    expect(drafts![2]!.toCheck).toContain('title');
  });

  it('keeps two bookings with one name on different nights', async () => {
    const show = (day: number, quote: string) =>
      stay({
        type: 'event',
        title: 'Fado night',
        confirmationCode: '',
        startLocal: `2027-05-${day}T20:00`,
        endLocal: '',
        evidence: { startLocal: quote },
      });
    const { drafts } = await twoModels(
      () => reply([show(14, '14 May 2027 at 20:00')]),
      () => reply([show(15, '15 May 2027 20:00')]),
      'Fado night 14 May 2027 20:00\nFado night 15 May 2027 20:00',
    );
    expect(drafts!.map((d) => d.startLocal)).toEqual(['2027-05-15T20:00', '2027-05-14T20:00']);
  });

  it('keeps the return flight that the stronger model left out', async () => {
    const segments = [
      { number: 'XQ381', departLocal: '2027-11-17T08:30', arriveLocal: '2027-11-17T11:20' },
      { number: 'XQ382', departLocal: '2027-11-24T18:00', arriveLocal: '2027-11-24T22:15' },
    ].map((s, i) => ({ ...s, fromCode: ['TLV', 'FCO'][i], toCode: ['FCO', 'TLV'][i] }));
    const trip = (legs: unknown[], evidence = {}) =>
      stay({ type: 'flight', startLocal: '', endLocal: '', segments: legs, evidence });
    const { drafts } = await twoModels(
      () => reply([trip(segments)]),
      () => reply([trip(segments.slice(0, 1), code)]),
      'QX-4471\nXQ381 17 Nov 2027 TLV 08:30 FCO 11:20\nXQ382 24 Nov 2027 FCO 18:00 TLV 22:15',
    );
    expect(drafts!.map((d) => d.segments.length)).toEqual([2]);
  });

  it("keeps the first model's reading of a booking the stronger one read worse", async () => {
    const show = { type: 'event', title: 'Fado night', confirmationCode: '', evidence: {} };
    const { drafts } = await twoModels(
      () => reply([stay(), stay(show)]),
      () => reply([stay({ startLocal: '', endLocal: '' }), stay(show)]),
    );
    expect(drafts).toHaveLength(2);
    expect(drafts![0]!.startLocal).toBe('2027-03-03');
  });

  it('tells the model when the email was sent and which trip it is for', async () => {
    let sent = '';
    const ai = {
      apiKey: 'k',
      allow: async () => true,
      model: 'm',
      fetch: (async (_u: unknown, init?: RequestInit) => {
        sent = JSON.parse(String(init!.body)).messages[0].content.at(-1).text;
        return reply([stay()]);
      }) as typeof fetch,
    };
    const trip = { destination: 'New York', startDate: '2027-03-01', endDate: '2027-03-08' };
    const eml = [
      'From: stay@example.com',
      'Subject: Your stay',
      'Date: Tue, 05 Jan 2027 10:00:00 +0000',
      'Content-Type: text/plain; charset=utf-8',
      '',
      doc,
    ].join('\r\n');
    await parseFile(Buffer.from(eml), 'EMAIL', 'stay.eml', { ai, trip });
    expect(sent).toContain('Email sent: 2027-01-05');
    expect(sent).toContain('Being added to a trip to New York, 2027-03-01 to 2027-03-08');
    await parseText(doc, { ai });
    expect(sent).not.toContain('Context');
  });

  it("sends PDFs as documents and never lets rule guesses fill the model's answer", async () => {
    let content: { type: string }[] = [];
    const fake = vi.fn(async (_u: unknown, init?: RequestInit) => {
      content = JSON.parse(String(init!.body)).messages[0].content;
      return reply([stay({ title: 'Example Suites Midtown' })]);
    });
    const pdf = makePdf(doc.split('\n'));
    const [d] = await parseFile(pdf, 'PDF', 'voucher.pdf', {
      ai: {
        apiKey: 'k',
        allow: async () => true,
        model: 'm',
        fetch: fake as unknown as typeof fetch,
      },
    });
    expect(content.map((c) => c.type)).toContain('document');
    // The voucher states no price; the pet fee must not become one.
    expect(d).toMatchObject({ title: 'Example Suites Midtown', price: null, toCheck: [] });
  });

  it('treats a refusal or a cut-off answer as a failed call', async () => {
    const cut = vi.fn(
      async () => new Response(JSON.stringify({ stop_reason: 'max_tokens', content: [] })),
    );
    expect(
      await extractWithAi(
        { apiKey: 'k', allow: async () => true, model: 'm', fetch: cut as unknown as typeof fetch },
        { text: doc },
      ),
    ).toBeNull();
  });
});
