import { expect, it } from 'vitest';
import { defineTools } from '../src/mcp/tools.js';

it("saves a booking's price in the trip's currency when none was given", async () => {
  const saved: unknown[] = [];
  const tools = defineTools(
    (async (query: string, variables: { i?: unknown }) => {
      if (!query.includes('createBooking'))
        return { trip: { currency: 'ILS', members: [], days: [] } };
      saved.push(variables.i);
      return { createBooking: {} };
    }) as never,
    'u1',
  );
  const add = tools.find((t) => t.name === 'add_booking')!;
  const booking = { tripId: 't1', type: 'STAY', title: 'Hotel' };
  await add.run({ ...booking, price: '120' });
  await add.run({ ...booking, price: '120', currency: 'USD' });
  await add.run(booking);
  expect(saved).toEqual([
    { type: 'STAY', title: 'Hotel', price: '120', currency: 'ILS' },
    { type: 'STAY', title: 'Hotel', price: '120', currency: 'USD' },
    { type: 'STAY', title: 'Hotel' },
  ]);
});
