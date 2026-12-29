import { formatMoney, toNumber } from './format';

/** "€12.00 pp" or "Free", for a plan with a cost; nothing without one. */
export function costText(
  cost: string | null | undefined,
  currency: string,
  t: { free: string; perPerson: (amount: string) => string },
): string | null {
  if (!cost) return null;
  const amount = toNumber(cost);
  return amount === 0 ? t.free : t.perPerson(formatMoney(amount, currency));
}
