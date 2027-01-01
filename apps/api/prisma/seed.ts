/**
 * Seeds a demo account so portfolio visitors can explore without signing up.
 *   email: demo@nislope.app   password: nislope-demo
 */
import { randomUUID } from 'node:crypto';
import { config } from 'dotenv';
import { hashPassword } from '../src/auth/passwords.js';
import type { Prisma } from '../src/generated/prisma/client.js';
import { createDb } from '../src/db.js';
import { checkDocumentsKey } from '../src/documents/keyCheck.js';
import { sealDocument } from '../src/documents/sealed.js';
import { vaultFor } from '../src/documents/vault.js';
import { toBookingData, type BookingInputLike } from '../src/bookings/service.js';
import { computeShares, fromCents, toCents } from '../src/lib/money.js';
import { DEMO_PLACES } from '../src/places/demo.js';

config({ path: ['../../.env.local', '.env'], quiet: true });
const db = createDb(process.env.DATABASE_URL!);
const DAY = 24 * 60 * 60 * 1000;

async function main() {
  // Before anything changes: the demo's private documents are encrypted too.
  await checkDocumentsKey(db, process.env);
  const passwordHash = await hashPassword('nislope-demo');
  const people = [
    // Ido also sees amounts in shekels (his home currency), so the demo shows that feature.
    { email: 'demo@nislope.app', name: 'Ido', homeCurrency: 'ILS' },
    { email: 'maya@nislope.app', name: 'Maya' },
    { email: 'noa@nislope.app', name: 'Noa' },
    { email: 'daniel@nislope.app', name: 'Daniel' },
  ];
  // The app was called Tripwise, then Tripkit: move the old demo accounts to the new addresses
  // (once), so their trips are reset below instead of being left behind.
  for (const p of people) {
    if (await db.user.findUnique({ where: { email: p.email } })) continue;
    for (const domain of ['@tripkit.app', '@tripwise.app']) {
      const old = await db.user.findUnique({
        where: { email: p.email.replace('@nislope.app', domain) },
      });
      if (old) {
        await db.user.update({ where: { id: old.id }, data: { email: p.email } });
        break;
      }
    }
  }
  const [ido, maya, noa, daniel] = await Promise.all(
    people.map((p) =>
      db.user.upsert({
        where: { email: p.email },
        // the demo password changed with the name; the name and home currency (both on Settings)
        // are reset with the demo
        update: { passwordHash, name: p.name, homeCurrency: p.homeCurrency ?? null },
        create: { ...p, passwordHash },
      }),
    ),
  );
  if (!ido || !maya || !noa || !daniel) throw new Error('Seed users missing');

  // Reset only the demo account's own sample trips (never other visitors' trips). Porto was the
  // later one until Tel Aviv took its place.
  await db.trip.deleteMany({
    where: {
      name: { in: ['Lisbon with the crew', 'Tel Aviv weekend', 'Porto weekend'] },
      members: { some: { userId: ido.id, role: 'OWNER' } },
    },
  });

  // The demo trip is always under way: it started two days ago (Lisbon time), so whenever the
  // seed runs, today is Day 3 of 6 — the Sintra day — with earlier days done and later ones ahead.
  const todayInLisbon = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(
    new Date(),
  );
  const [y, m, d] = todayInLisbon.split('-').map(Number);
  const start = new Date(Date.UTC(y!, m! - 1, d!) - 2 * DAY);
  /** Wall-clock "YYYY-MM-DDTHH:mm" on trip day `dayIndex` (0 = arrival day). */
  const on = (dayIndex: number, time: string) =>
    `${new Date(start.getTime() + dayIndex * DAY).toISOString().slice(0, 10)}T${time}`;
  const trip = await db.trip.create({
    data: {
      name: 'Lisbon with the crew',
      destination: 'Lisbon, Portugal',
      timeZone: 'Europe/Lisbon',
      startDate: start,
      endDate: new Date(start.getTime() + 5 * DAY),
      // A budget, so the demo (and PR screenshots) show the Budget card and "Left today" on the
      // Overview: with the expenses below, today's share is €27.80 still to spend.
      budget: '2500.00',
      members: {
        create: [
          // The demo trip is fully set up, so its first-run checklist starts hidden.
          // Ido keeps his own budget too, so Mine shows its card and the Overview "Your budget" line.
          {
            userId: ido.id,
            role: 'OWNER',
            setupHiddenAt: new Date(),
            personalBudget: '800.00',
          },
          { userId: maya.id, role: 'EDITOR', setupHiddenAt: new Date() },
          { userId: noa.id, role: 'EDITOR', setupHiddenAt: new Date() },
          { userId: daniel.id, role: 'VIEWER', setupHiddenAt: new Date() },
        ],
      },
      days: {
        create: Array.from({ length: 6 }, (_, i) => ({
          position: i,
          date: new Date(start.getTime() + i * DAY),
        })),
      },
    },
    include: { days: { orderBy: { position: 'asc' } } },
  });
  const day = (i: number) => trip.days[i]!.id;

  type Seed = {
    day?: number;
    by: { id: string };
    title: string;
    location?: string;
    time?: string;
    part?: 'MORNING' | 'AFTERNOON' | 'EVENING';
    cost?: string;
    description?: string;
    link?: string;
    proposed?: boolean;
    /** What the group can do instead, at the same time. */
    backups?: {
      by: { id: string };
      title: string;
      location: string;
      cost?: string;
      description?: string;
      /** The AI suggested it, and nobody has edited it. */
      ai?: boolean;
      /** Google Maps had it open then when it was added. */
      hoursChecked?: boolean;
    }[];
  };
  const activities: Seed[] = [
    {
      day: 0,
      by: ido,
      title: 'Check in · Alfama apartment',
      location: 'Rua dos Remédios',
      time: '14:00',
    },
    {
      day: 0,
      by: maya,
      title: 'Dinner at Taberna da Rua',
      location: 'Alfama',
      time: '19:30',
      cost: '35.00',
    },
    {
      day: 1,
      by: noa,
      title: 'Tram 28 + Castelo de São Jorge',
      location: 'Castelo',
      time: '10:00',
      cost: '15.00',
    },
    // Today has a plan for each part of the day, so at any hour one says "Until …" near the top.
    { day: 2, by: ido, title: 'Coffee at the corner café', location: 'Alfama', part: 'MORNING' },
    { day: 2, by: noa, title: 'Sintra day trip', location: 'Sintra', time: '09:00', cost: '22.00' },
    {
      day: 2,
      by: daniel,
      title: 'Lunch in Sintra village',
      location: 'Sintra',
      time: '13:00',
      cost: '20.00',
      description: 'Ask for a table outside. Cash only, so stop at the ATM by the station first.',
      link: 'https://www.visitlisboa.com/en',
    },
    {
      day: 2,
      by: noa,
      title: 'Presents at Ribeira market',
      location: 'Cais do Sodré',
      part: 'AFTERNOON',
      // in case the stalls are shut
      backups: [{ by: maya, title: 'Shops at LX Factory', location: 'Alcântara' }],
    },
    // The evening's is never folded under "done earlier", whenever the screenshots are taken.
    {
      day: 2,
      by: maya,
      title: 'Petiscos before the show',
      location: 'Bairro Alto',
      part: 'EVENING',
      backups: [
        {
          by: noa,
          title: 'Dinner at Time Out Market',
          location: 'Cais do Sodré',
          cost: '25.00',
          description: 'Indoors, and no reservation needed.',
          ai: true,
          hoursChecked: true,
        },
      ],
    },
    {
      day: 2,
      by: ido,
      title: 'Fado night',
      location: 'Bairro Alto',
      time: '20:00',
      cost: '30.00',
      // it has tickets: the backup says switching doesn't cancel them
      backups: [
        {
          by: daniel,
          title: 'Jazz at a wine bar',
          location: 'Príncipe Real',
          description: 'Live music indoors, at the same hour.',
          ai: true,
        },
      ],
    },
    {
      day: 3,
      by: daniel,
      title: 'Pastéis de Belém + Jerónimos',
      location: 'Belém',
      time: '11:00',
      cost: '12.00',
      description: 'Pastries first, the queue is shorter before noon. Bring the student cards.',
      link: 'https://pasteisdebelem.pt/en/',
      backups: [{ by: ido, title: 'National Tile Museum', location: 'Xabregas', cost: '10.00' }],
    },
    {
      day: 3,
      by: noa,
      title: 'Riverside walk to the tower',
      location: 'Belém',
      part: 'AFTERNOON',
      // In case it rains.
      backups: [
        { by: maya, title: 'MAAT museum', location: 'Belém', cost: '11.00' },
        { by: ido, title: 'Oceanário aquarium', location: 'Parque das Nações', cost: '25.00' },
      ],
    },
    // The group switched to this from what's booked then, so it says the boards are still booked.
    {
      day: 4,
      by: noa,
      title: 'Walk to Boca do Inferno',
      location: 'Cascais',
      time: '10:00',
      description: 'The sea is too rough for surfing.',
      backups: [{ by: noa, title: 'Surfboard hire', location: 'Carcavelos beach' }],
    },
    // Across town from the stop after it: the day plan has something to warn about, and Arrange
    // this day a better order to suggest.
    { day: 3, by: maya, title: 'Lookout by the castle', location: 'Castelo', time: '09:30' },
    {
      day: 1,
      by: maya,
      title: 'Sunset sail on the Tagus',
      location: 'Doca de Alcântara',
      time: '18:30',
      cost: '45.00',
      proposed: true,
      description: 'Two-hour catamaran from Doca de Alcântara. Drinks included, leaves at 18:30.',
    },
    {
      by: daniel,
      title: 'Surf lesson in Ericeira',
      cost: '35.00',
      proposed: true,
      description: 'Beginner group lesson, boards and wetsuits included. 50 min drive from Lisbon.',
    },
    {
      day: 3,
      by: noa,
      title: 'LX Factory brunch + market',
      location: 'Alcântara',
      cost: '18.00',
      proposed: true,
      description: 'Sunday market, bookshops and brunch at a converted factory under the bridge.',
    },
    {
      day: 4,
      by: ido,
      title: 'Bike ride to Cascais',
      location: 'Belém → Cascais',
      cost: '12.00',
      proposed: true,
      description: 'Coastal bike path from Belém, train back. Easy pace, about 3 hours.',
    },
  ];
  const positions = new Map<number, number>();
  const created: { id: string; title: string }[] = [];
  for (const a of activities) {
    const pos = a.day === undefined ? 0 : (positions.get(a.day) ?? 0);
    if (a.day !== undefined && !a.proposed) positions.set(a.day, pos + 1);
    created.push(
      await db.activity.create({
        data: {
          tripId: trip.id,
          dayId: a.day === undefined ? null : day(a.day),
          createdById: a.by.id,
          title: a.title,
          description: a.description ?? null,
          link: a.link ?? null,
          location: a.location ?? null,
          startTime: a.time ?? null,
          partOfDay: a.part ?? null,
          costPerPerson: a.cost ?? null,
          status: a.proposed ? 'PROPOSED' : 'SCHEDULED',
          position: a.proposed ? 0 : pos,
          backups: {
            create: a.backups?.map((b, position) => ({
              tripId: trip.id,
              createdById: b.by.id,
              title: b.title,
              location: b.location,
              costPerPerson: b.cost ?? null,
              description: b.description ?? null,
              suggestedByAi: b.ai ?? false,
              openCheckedFor:
                b.hoursChecked && a.day !== undefined
                  ? `${trip.days[a.day]!.date.toISOString().slice(0, 10)} ${a.time ?? a.part}`
                  : null,
              status: 'BACKUP' as const,
              position,
            })),
          },
        },
      }),
    );
  }
  const byTitle = (t: string) => created.find((c) => c.title === t)!.id;
  await db.vote.createMany({
    data: [
      { activityId: byTitle('Sunset sail on the Tagus'), userId: maya.id },
      { activityId: byTitle('Surf lesson in Ericeira'), userId: daniel.id },
    ],
  });

  // Who's joining: today splits up (Ido sits lunch out), so the cards show faces, one says
  // "You're out" and My plans has a plan to hide. Ido hasn't said about tonight: "You in?".
  const answers: [string, { id: string }[], { id: string }[]][] = [
    ['Dinner at Taberna da Rua', [ido, maya, noa, daniel], []],
    ['Tram 28 + Castelo de São Jorge', [ido, noa], [maya]],
    ['Sintra day trip', [noa, ido, maya], [daniel]],
    ['Lunch in Sintra village', [daniel, maya], [ido]],
    ['Coffee at the corner café', [ido, daniel], []],
    ['Presents at Ribeira market', [noa, ido], []],
    ['Petiscos before the show', [maya, ido], []],
    ['Fado night', [maya, noa, daniel], []],
    ['Pastéis de Belém + Jerónimos', [daniel, noa], []],
  ];
  await db.attendance.createMany({
    data: answers.flatMap(([title, joining, out]) =>
      [...joining, ...out].map((u, i) => ({
        activityId: byTitle(title),
        userId: u.id,
        joining: joining.includes(u),
        answeredAt: new Date(start.getTime() - 7 * DAY + i * 60_000),
      })),
    ),
  });

  // The trip's own categories, beside the usual five: one on group expenses, one only on Ido's.
  await db.tripCategory.createMany({
    data: [
      {
        tripId: trip.id,
        name: 'Groceries',
        nameKey: 'groceries',
        icon: 'GROCERIES',
        color: 'OLIVE',
      },
      { tripId: trip.id, name: 'Souvenirs', nameKey: 'souvenirs', icon: 'GIFT', color: 'PLUM' },
    ],
  });

  const everyone = [ido, maya, noa, daniel].map((u) => ({ userId: u.id }));
  // Day index from the trip's first day; a negative one is dated before the trip, so Spending stats
  // show a "Before the trip" bar (the apartment deposit was paid three weeks ahead).
  const expenses: [string, string, { id: string }, string, number][] = [
    ['Apartment deposit', 'Stay', maya, '200.00', -21],
    ['Apartment balance', 'Stay', maya, '318.40', 0],
    ['Groceries', 'Groceries', ido, '48.50', 0],
    ['Dinner at Taberna da Rua', 'Food', daniel, '184.00', 0],
    ['Tram & castle tickets', 'Activities', noa, '60.00', 1],
    ['Wine & snacks', 'Food', daniel, '71.80', 1],
    ['Fado night tickets', 'Activities', maya, '120.00', 2],
    ['Car rental, 2 days', 'Transport', ido, '161.60', 2],
    ['Sintra train', 'Transport', ido, '88.00', 2],
    ['Airport taxi', 'Transport', ido, '64.00', 0],
    ['Museum passes', 'Activities', noa, '120.00', 3],
    ['Pastelaria + market run', 'Groceries', noa, '43.70', 3],
  ];
  for (const [description, category, payer, amount, dayIndex] of expenses) {
    const shares = computeShares(toCents(amount), 'EQUAL', everyone);
    await db.expense.create({
      data: {
        tripId: trip.id,
        paidById: payer.id,
        description,
        category,
        amount,
        currency: 'EUR',
        tripAmount: amount,
        spentAt: new Date(start.getTime() + dayIndex * DAY + 12 * 60 * 60 * 1000),
        splits: {
          create: shares.map((sh) => ({ userId: sh.userId, amount: fromCents(sh.cents) })),
        },
      },
    });
  }

  // Ido's personal expenses: only he sees them (on the Mine tab), never the group.
  const personalExpenses: [string, string, string, number][] = [
    ['Azulejo tiles for home', 'Souvenirs', '36.00', 1],
    ['Pastéis de nata, solo run', 'Food', '7.40', 2],
    ['Fado CD', 'Other', '18.00', 2],
  ];
  for (const [description, category, amount, dayIndex] of personalExpenses) {
    await db.expense.create({
      data: {
        tripId: trip.id,
        paidById: ido.id,
        personal: true,
        description,
        category,
        amount,
        currency: 'EUR',
        tripAmount: amount,
        splitMethod: 'EXACT',
        spentAt: new Date(start.getTime() + dayIndex * DAY + 10 * 60 * 60 * 1000),
        splits: { create: [{ userId: ido.id, amount }] },
      },
    });
  }
  // A shared flight left out of the budget: it's split and settled, but the budget and "Left today"
  // ignore it, so the list shows its "Not in budget" marker.
  const flightShares = computeShares(toCents('640.00'), 'EQUAL', everyone);
  await db.expense.create({
    data: {
      tripId: trip.id,
      paidById: maya.id,
      description: 'Flights to Lisbon',
      category: 'Transport',
      amount: '640.00',
      currency: 'EUR',
      tripAmount: '640.00',
      excludeFromBudget: true,
      spentAt: new Date(start.getTime() + 8 * 60 * 60 * 1000),
      splits: {
        create: flightShares.map((sh) => ({ userId: sh.userId, amount: fromCents(sh.cents) })),
      },
    },
  });

  // Bookings (times are wall-clock in each place's zone)
  const LIS = 'Europe/Lisbon';
  const book = (
    input: BookingInputLike,
    by: { id: string },
    source: 'MANUAL' | 'EMAIL' | 'PDF' = 'EMAIL',
  ) => {
    const { data, segments } = toBookingData(input, LIS);
    return db.booking.create({
      data: {
        ...data,
        tripId: trip.id,
        createdById: by.id,
        source,
        segments: { create: segments },
      },
    });
  };
  await book(
    {
      type: 'FLIGHT',
      title: 'Tel Aviv ⇄ Lisbon',
      provider: 'TAP Air Portugal',
      confirmationCode: 'K7Q2ZP',
      bookingUrl: 'https://www.flytap.com/en-pt/manage-booking',
      price: '1248.00',
      currency: 'EUR',
      travellers: 4,
      segments: [
        {
          carrier: 'TAP Air Portugal',
          number: 'TP 1394',
          fromCode: 'TLV',
          fromName: 'Tel Aviv',
          toCode: 'LIS',
          toName: 'Lisbon',
          departLocal: on(0, '06:10'),
          departTz: 'Asia/Jerusalem',
          arriveLocal: on(0, '10:05'),
          arriveTz: LIS,
        },
        {
          carrier: 'TAP Air Portugal',
          number: 'TP 1395',
          fromCode: 'LIS',
          fromName: 'Lisbon',
          toCode: 'TLV',
          toName: 'Tel Aviv',
          departLocal: on(5, '17:40'),
          departTz: LIS,
          arriveLocal: on(6, '00:25'),
          arriveTz: 'Asia/Jerusalem',
        },
      ],
    },
    ido,
    'PDF',
  );
  await book(
    {
      type: 'STAY',
      title: 'Casa do Largo, Alfama',
      provider: 'Apartment · 5 nights',
      confirmationCode: 'HMX4-22A9',
      startLocal: on(0, '14:00'),
      endLocal: on(5, '11:00'),
      address: 'Rua dos Remédios 42, Lisbon',
      price: '636.80',
      currency: 'EUR',
      travellers: 4,
      notes: 'Self check-in. Key box code 4471.',
    },
    maya,
  );
  await book(
    {
      type: 'DINING',
      title: 'Taberna da Rua',
      provider: 'Restaurant · table for 4',
      confirmationCode: 'TR-8812',
      startLocal: on(0, '19:30'),
      location: 'Alfama',
      travellers: 4,
    },
    maya,
    'MANUAL',
  );
  await book(
    {
      type: 'TOUR',
      title: 'Sunset sail on the Tagus',
      provider: 'Catamaran tour',
      confirmationCode: 'SAIL-3391',
      startLocal: on(1, '18:30'),
      endLocal: on(1, '20:30'),
      location: 'Doca de Alcântara',
      price: '180.00',
      currency: 'EUR',
      travellers: 4,
    },
    maya,
  );
  await book(
    {
      type: 'TRANSPORT',
      title: 'Sintra train',
      provider: 'Rossio → Sintra · 4 tickets',
      price: '22.00',
      currency: 'EUR',
      travellers: 4,
    },
    noa,
    'MANUAL',
  );
  await book(
    {
      type: 'CAR_RENTAL',
      title: 'Car rental · Drive Example',
      provider: 'Drive Example',
      confirmationCode: 'CR-55120',
      startLocal: on(3, '10:00'),
      endLocal: on(5, '14:00'),
      location: 'Lisbon Oriente Station',
      price: '146.00',
      currency: 'EUR',
      travellers: 4,
    },
    ido,
  );
  await book(
    {
      type: 'ATTRACTION',
      title: 'Pena Palace',
      provider: 'Timed entry · 4 adults',
      confirmationCode: 'PNP-77120',
      startLocal: on(2, '09:30'),
      location: 'Sintra',
      price: '80.00',
      currency: 'EUR',
      travellers: 4,
    },
    noa,
    'PDF',
  );
  await book(
    {
      type: 'EVENT',
      title: 'Fado night',
      provider: 'Casa da Saudade · 4 tickets',
      confirmationCode: 'FD-20491',
      startLocal: on(2, '20:00'),
      endLocal: on(2, '22:30'),
      location: 'Bairro Alto',
      price: '120.00',
      currency: 'EUR',
      travellers: 4,
    },
    ido,
  );

  // Fits no other type, so it shows under the Bookings screen's Other filter.
  await book(
    {
      type: 'OTHER',
      title: 'Surfboard hire, Carcavelos',
      provider: 'Example Surf Shop · 2 boards',
      confirmationCode: 'SB-40718',
      startLocal: on(4, '10:00'),
      endLocal: on(4, '13:00'),
      location: 'Carcavelos beach',
      price: '45.00',
      currency: 'EUR',
      travellers: 2,
    },
    noa,
  );

  // A date without a time: the confirmation gives the day only ("Time not set", never 00:00).
  await book(
    {
      type: 'OTHER',
      title: 'Bike hire, Belém',
      provider: 'Example Bikes · 2 city bikes',
      confirmationCode: 'BH-20655',
      startLocal: on(3, '').slice(0, 10),
      location: 'Belém riverside',
      price: '32.00',
      currency: 'EUR',
      travellers: 2,
    },
    noa,
  );

  // Private documents (ADR 0004): Ido's own, which nobody else on the trip sees, and Maya's policy,
  // which she shares with him, and Noa's passport, which everyone sees. Invented names and numbers. Files can't be seeded: they live in
  // the API's storage, which is in memory in CI.
  const addDocument = (data: Omit<Prisma.PrivateDocumentUncheckedCreateInput, 'id'>) => {
    const id = randomUUID();
    return db.privateDocument.create({
      data: { ...sealDocument(vaultFor(process.env), id, data), id },
    });
  };
  await addDocument({
    tripId: trip.id,
    ownerId: ido.id,
    type: 'INSURANCE',
    issuer: 'Example Travel Cover',
    number: 'ETC-2047-7781',
    phone: '+1 202 555 0143',
    validFrom: start,
    // A day short of the trip, so the Overview, the list and the details warn about it.
    validUntil: new Date(start.getTime() + 4 * DAY),
    notes: 'Call before going to a hospital. Covers lost luggage up to €1,000.',
  });
  await addDocument({
    tripId: trip.id,
    ownerId: ido.id,
    type: 'PASSPORT',
    title: 'Ido',
    issuer: 'Exampleland',
    number: 'X0000000',
    validUntil: new Date(start.getTime() + 1200 * DAY),
  });
  await addDocument({
    tripId: trip.id,
    ownerId: maya.id,
    type: 'INSURANCE',
    issuer: 'Example Mutual',
    number: 'EM-330918',
    phone: '+1 202 555 0178',
    validUntil: new Date(start.getTime() + 6 * DAY),
    shares: { create: { userId: ido.id, tripId: trip.id } },
  });
  // Enough of them for the website to start with a few and offer the rest.
  await addDocument({
    tripId: trip.id,
    ownerId: ido.id,
    type: 'DRIVING_LICENCE',
    issuer: 'Exampleland',
    number: 'D0000000',
    validUntil: new Date(start.getTime() + 900 * DAY),
  });
  await addDocument({
    tripId: trip.id,
    ownerId: ido.id,
    type: 'HEALTH',
    title: 'Allergy letter',
    issuer: 'Example Clinic',
  });
  // Two months after the trip: long enough for it, but worth checking.
  await addDocument({
    tripId: trip.id,
    ownerId: noa.id,
    type: 'PASSPORT',
    title: 'Noa',
    issuer: 'Exampleland',
    number: 'X0000001',
    validUntil: new Date(start.getTime() + 65 * DAY),
    sharedWithAll: true,
  });

  // On a later trip of Ido's own, so Add document on Lisbon offers "Use one from another trip".
  // Its Overview shows another city's scene than Lisbon's.
  const telAviv = await db.trip.create({
    data: {
      name: 'Tel Aviv weekend',
      destination: 'Tel Aviv, Israel',
      timeZone: 'Asia/Jerusalem',
      startDate: new Date(start.getTime() + 90 * DAY),
      endDate: new Date(start.getTime() + 92 * DAY),
      members: { create: { userId: ido.id, role: 'OWNER' } },
      days: {
        create: Array.from({ length: 3 }, (_, i) => ({
          position: i,
          date: new Date(start.getTime() + (90 + i) * DAY),
        })),
      },
    },
  });
  await addDocument({
    tripId: telAviv.id,
    ownerId: ido.id,
    type: 'OTHER',
    title: 'International driving permit',
    issuer: 'Exampleland Auto Club',
    number: 'IDP-000000',
    validUntil: new Date(start.getTime() + 300 * DAY),
  });
  await addDocument({
    tripId: telAviv.id,
    ownerId: ido.id,
    type: 'PASSPORT',
    title: 'Second passport',
    issuer: 'Samplestan',
    number: 'S0000000',
    validUntil: new Date(start.getTime() + 1500 * DAY),
  });

  // Real places, when the API serves the demo ones (PLACES_DRIVER=demo, as CI's screenshots do):
  // the stay anchors the map, and today's Pena Palace and Fado night open their place details.
  // With Google behind the API these ids would mean nothing, so the trip stays free text there.
  if (process.env.PLACES_DRIVER === 'demo') {
    const placeFor = async (googlePlaceId: string) => {
      const p = DEMO_PLACES.find((x) => x.googlePlaceId === googlePlaceId)!;
      const coords = { lat: p.lat, lng: p.lng, coordsAt: new Date() };
      return db.place.upsert({
        where: { googlePlaceId },
        create: { googlePlaceId, ...coords },
        update: coords,
      });
    };
    const bookingPlaces: [string, string][] = [
      ['Casa do Largo, Alfama', 'demo_casa_do_largo'],
      ['Pena Palace', 'demo_pena_palace'],
      ['Fado night', 'demo_casa_da_saudade'],
    ];
    for (const [title, id] of bookingPlaces) {
      const place = await placeFor(id);
      await db.booking.updateMany({
        where: { tripId: trip.id, title },
        data: { placeId: place.id, placeLookupAt: new Date() },
      });
    }
    const activityPlaces: [string, string][] = [
      ['Tram 28 + Castelo de São Jorge', 'demo_castelo_sao_jorge'],
      ['Pastéis de Belém + Jerónimos', 'demo_jeronimos'],
      // three places on one day, so its day plan has ways from one to the next
      ['Lookout by the castle', 'demo_castelo_sao_jorge'],
      ['Riverside walk to the tower', 'demo_torre_de_belem'],
    ];
    for (const [title, id] of activityPlaces) {
      const place = await placeFor(id);
      await db.activity.update({ where: { id: byTitle(title) }, data: { placeId: place.id } });
    }
  }

  console.log('Seeded demo data. Sign in with demo@nislope.app / nislope-demo');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
