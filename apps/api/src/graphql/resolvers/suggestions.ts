import {
  suggestBackups,
  suggestionsAi,
  type BackupQuestion,
} from '../../assistant/suggestBackups.js';
import { countTokens, takeAi } from '../../assistant/usage.js';
import type { Activity, Trip } from '../../generated/prisma/client.js';
import type { Entry, ItineraryDay } from '../../itinerary/index.js';
import { placedAt } from '../../itinerary/partOfDay.js';
import { daysBetween, localDate } from '../../lib/time.js';
import { DAYS_AHEAD } from '../../weather/forecast.js';
import type { Resolvers } from '../__generated__/resolvers-types.js';
import type { Context } from '../context.js';
import { badInput, errorWithCode, requireTripRole } from '../errors.js';
import { backupSlot } from './activities.js';

/** The forecast for that hour, or for the day when the plan has no time; null when there's none. */
async function weatherAt(ctx: Context, trip: Trip, date: string, time: string | null) {
  const ahead = daysBetween(localDate(new Date(), trip.timeZone), date);
  if (ahead < 0 || ahead > DAYS_AHEAD) return null;
  try {
    const forecast = await ctx.weather.forecast(trip.destination, trip.timeZone);
    const hour = time && forecast?.hours.find((h) => h.time === `${date}T${time.slice(0, 2)}:00`);
    return (hour || forecast?.days.find((d) => d.date === date))?.condition ?? null;
  } catch (err) {
    console.warn('Weather lookup failed:', err instanceof Error ? err.message : err);
    return null;
  }
}

/** "14:30 Walk (Belém)" */
const inWords = (entry: Entry) => {
  const what = entry.plan ?? entry.booking!;
  const when = entry.time ?? entry.plan?.partOfDay?.toLowerCase() ?? 'any time';
  return `${when} ${what.title}${what.location ? ` (${what.location})` : ''}`;
};

const entryOf = (day: ItineraryDay | null | undefined, plan: Activity) =>
  day?.entries.find((e) => e.plan?.id === plan.id);

const stayOf = (day: ItineraryDay | null | undefined) => {
  const stay = (day?.nextStay ?? day?.stay)?.booking;
  return stay ? (stay.address ?? stay.location ?? stay.title) : null;
};

/** What the AI gets to know about the plan and what's around it. */
async function questionAbout(
  ctx: Context,
  plan: Activity,
  besides: string[],
): Promise<BackupQuestion> {
  const { tripId } = plan;
  const [trip, itinerary, activities, bookings, people] = await Promise.all([
    ctx.loaders.tripById.load(tripId),
    ctx.loaders.itineraryByTrip.load(tripId),
    ctx.db.activity.findMany({
      where: { tripId, status: { not: 'REMOVED' } },
      select: { title: true },
    }),
    ctx.loaders.bookingsByTrip.load(tripId),
    ctx.db.tripMember.count({ where: { tripId } }),
  ]);
  const day = plan.dayId ? itinerary?.day(plan.dayId) : null;
  const entry = entryOf(day, plan);
  const time = entry?.time ?? plan.startTime;
  return {
    destination: trip!.destination,
    date: day?.date ?? null,
    time: time ?? plan.partOfDay?.toLowerCase() ?? null,
    plan: {
      title: plan.title,
      location: plan.location,
      notes: plan.description,
      durationMinutes: plan.durationMinutes,
    },
    people,
    weather: day ? await weatherAt(ctx, trip!, day.date, time ?? placedAt(plan.partOfDay)) : null,
    stay: stayOf(day),
    sameDay: (day?.entries ?? []).filter((e) => e !== entry).map(inWords),
    taken: [
      ...activities.map((a) => a.title),
      ...bookings.filter((b) => b.status !== 'CANCELLED').map((b) => b.title),
      ...besides,
    ],
  };
}

export const suggestionResolvers: Resolvers = {
  Mutation: {
    suggestBackups: async (_p, { planId, besides }, ctx) => {
      const plan = await ctx.db.activity.findUnique({ where: { id: planId } });
      if (!plan) throw badInput('That activity no longer exists.');
      await requireTripRole(ctx, plan.tripId, 'EDITOR');
      // a question that can't lead to a backup isn't asked
      await backupSlot(ctx.db, plan.tripId, planId);
      const itinerary = await ctx.loaders.itineraryByTrip.load(plan.tripId);
      const entry = plan.dayId && entryOf(itinerary?.day(plan.dayId), plan);
      if (entry && entry.booking?.type === 'STAY') throw badInput('A stay can’t have backups.');
      const userId = ctx.viewerId!;
      const ai = suggestionsAi(ctx.env, () => takeAi(ctx.db, ctx.env, userId, 'questions'));
      if (!ai) throw badInput('The assistant is not set up on this server.');
      const shown = (besides ?? []).slice(0, 50).map((title) => title.slice(0, 120));
      const suggestions = await suggestBackups(
        { ...ai, onUsage: (usage) => void countTokens(ctx.db, userId, usage).catch(console.error) },
        await questionAbout(ctx, plan, shown),
        ctx.locale,
      );
      if (suggestions === 'limit')
        throw errorWithCode(
          'You’ve reached today’s assistant limit. Try again tomorrow, or add a backup yourself.',
          'RATE_LIMITED',
        );
      if (!suggestions.length)
        throw badInput("The AI couldn't come up with anything. Please try again.");
      return suggestions;
    },
  },
};
