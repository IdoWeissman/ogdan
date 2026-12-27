import { describe, expect, it } from 'vitest';
import { buildChunks } from '../src/assistant/chunks.js';
import type { Db } from '../src/db.js';
import { defineTools } from '../src/mcp/tools.js';
import { Prisma } from '../src/generated/prisma/client.js';

const expense = (currency: string, amount: string, tripAmount: string) => ({
  id: 'e1',
  description: 'Duty free',
  category: 'Other',
  amount: new Prisma.Decimal(amount),
  currency,
  tripAmount: new Prisma.Decimal(tripAmount),
  paidById: 'u1',
  spentAt: new Date('2031-05-14T08:00:00Z'),
});

/** The search text of one expense on a trip in euros. */
async function expenseText(row: ReturnType<typeof expense>) {
  const trip = {
    name: 'Trip',
    destination: 'Lisbon',
    startDate: new Date('2031-05-14'),
    endDate: new Date('2031-05-19'),
    timeZone: 'Europe/Lisbon',
    currency: 'EUR',
    voteThreshold: 3,
    members: [{ userId: 'u1', role: 'OWNER', user: { id: 'u1', name: 'Dana' } }],
    days: [],
    bookings: [],
    activities: [],
    attachments: [],
    expenses: [row],
  };
  const db = { trip: { findUnique: async () => trip } } as unknown as Db;
  return (await buildChunks(db, 't')).find((c) => c.kind === 'EXPENSE')!.content;
}

describe('money the assistant reads', () => {
  it('gives an expense paid in another currency that currency, and its value on the trip', async () => {
    const text = await expenseText(expense('ILS', '100', '25'));
    expect(text).toContain('Expense of 100.00 ILS (Other)');
    expect(text).toContain('In the trip currency: 25.00 EUR');
    expect(text).not.toContain('100.00 EUR');
  });

  it('gives an expense in the trip currency once', async () => {
    const text = await expenseText(expense('EUR', '64', '64'));
    expect(text).toContain('Expense of 64.00 EUR (Other)');
    expect(text).not.toContain('In the trip currency');
  });

  it('gives every amount in get_expenses its currency, and the viewer their total share', async () => {
    let query = '';
    const duty = { description: 'Duty free', amount: '100.00', currency: 'ILS' };
    const gql = async (q: string) => {
      query = q;
      return {
        trip: {
          currency: 'EUR',
          expenseSummary: { total: '100.00' },
          mySpending: { groupShare: '25.00' },
          expenses: [{ ...duty, tripAmount: '25.00', viewerShare: '25.00' }],
        },
      };
    };
    const tool = defineTools(gql as never, 'u1').find((t) => t.name === 'get_expenses')!;
    expect(await tool.run({ tripId: 't', limit: 5 })).toEqual({
      currency: 'EUR',
      expenseSummary: { total: '100.00', viewerShare: '25.00' },
      expenses: [
        {
          description: 'Duty free',
          amount: '100.00 ILS',
          tripAmount: '25.00 EUR',
          viewerShare: '25.00 ILS',
        },
      ],
    });
    expect(query).toMatch(/\bamount currency tripAmount\b/);
  });
});
