import {
  suggestBackups,
  suggestionsAi,
  type BackupQuestion,
} from '../../assistant/suggestBackups.js';
import { countQuestion, questionsLeft } from '../../assistant/usage.js';
import type { Activity, Trip } from '../../generated/prisma/client.js';
import type { Entry, ItineraryDay } from '../../itinerary/index.js';
import { placedAt } from '../../itinerary/partOfDay.js';
import { daysBetween, localDate } from '../../lib/time.js';
import { DAYS_AHEAD } from '../../weather/forecast.js';
import type { Resolvers } from '../__generated__/resolvers-types.js';
import type { Context } from '../context.js';
import { badInput, requireTripRole } from '../errors.js';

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
  const entry = day?.entries.find((e) => e.plan?.id === plan.id);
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
      if (plan.status !== 'SCHEDULED')
        throw badInput('Only plans on the itinerary can have backups.');
      const ai = suggestionsAi(ctx.env);
      if (!ai) throw badInput('The assistant is not set up on this server.');
      const userId = ctx.viewerId!;
      if ((await questionsLeft(ctx.db, ctx.env, userId)) <= 0)
        throw badInput('You’ve reached today’s assistant limit.');
      const countTokens = await countQuestion(ctx.db, userId);
      const shown = (besides ?? []).slice(0, 50).map((title) => title.slice(0, 120));
      const suggestions = await suggestBackups(
        { ...ai, onUsage: (usage) => void countTokens(usage).catch(console.error) },
        await questionAbout(ctx, plan, shown),
        ctx.locale,
      );
      if (!suggestions.length)
        throw badInput("The AI couldn't come up with anything. Please try again.");
      return suggestions;
    },
  },
};
