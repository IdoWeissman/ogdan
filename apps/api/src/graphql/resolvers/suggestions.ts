import {
  suggestBackups,
  suggestionsAi,
  SUGGESTIONS,
  type BackupQuestion,
} from '../../assistant/suggestBackups.js';
import { countTokens, takeAi } from '../../assistant/usage.js';
import type { Activity, PartOfDay, Trip } from '../../generated/prisma/client.js';
import type { Entry, ItineraryDay } from '../../itinerary/index.js';
import { PART_OF_DAY, placedAt } from '../../itinerary/partOfDay.js';
import { daysBetween, localDate, toMinutes } from '../../lib/time.js';
import { checkIdeas, type Visit } from '../../places/checkIdeas.js';
import { DAYS_AHEAD } from '../../weather/forecast.js';
import type {
  BackupWishes,
  Resolvers,
  WeatherCondition,
} from '../__generated__/resolvers-types.js';
import type { Context } from '../context.js';
import { badInput, errorWithCode, requireTripRole } from '../errors.js';
import { backupSlot } from './activities.js';
import { nearDestination } from './places.js';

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

/** The longest note about what they feel like that is sent. */
const NOTE_LENGTH = 200;

function wishesOf(input: BackupWishes | null | undefined): BackupQuestion['wishes'] {
  const kinds = [...new Set(input?.kinds ?? [])];
  const note = input?.note?.trim().slice(0, NOTE_LENGTH) || null;
  return kinds.length || note ? { kinds, note } : null;
}

/** What the AI gets to know about the plan and what's around it. */
async function questionAbout(
  ctx: Context,
  plan: Activity,
  besides: string[],
  wishes: BackupQuestion['wishes'],
  /** What the app said it will be like. */
  weather: WeatherCondition | null | undefined,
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
    weather:
      weather ??
      (day ? await weatherAt(ctx, trip!, day.date, time ?? placedAt(plan.partOfDay)) : null),
    stay: stayOf(day),
    sameDay: (day?.entries ?? []).filter((e) => e !== entry).map(inWords),
    taken: [
      ...activities.map((a) => a.title),
      ...bookings.filter((b) => b.status !== 'CANCELLED').map((b) => b.title),
      ...besides,
    ],
    wishes,
  };
}

/** An hour before a part of the day ends is the last start; any time is from morning to night. */
function startsOf(time: string | null, part: PartOfDay | null): Visit['starts'] {
  if (time) return { from: toMinutes(time), to: toMinutes(time) };
  const { from, until } = part ? PART_OF_DAY[part] : { from: '08:00', until: '23:00' };
  return { from: toMinutes(from), to: toMinutes(until) - 60 };
}

/** When and around where a suggested place has to be open. */
async function visitFor(
  ctx: Context,
  plan: Activity,
  allow: (n: number) => Promise<boolean>,
): Promise<Visit> {
  const { tripId } = plan;
  const [trip, itinerary, onTrip] = await Promise.all([
    ctx.loaders.tripById.load(tripId),
    ctx.loaders.itineraryByTrip.load(tripId),
    ctx.db.place.findMany({
      where: {
        OR: [
          { activities: { some: { tripId, status: { not: 'REMOVED' } } } },
          { bookings: { some: { tripId, status: { not: 'CANCELLED' } } } },
        ],
      },
    }),
  ]);
  const day = plan.dayId ? itinerary?.day(plan.dayId) : null;
  const entry = entryOf(day, plan);
  const placeOf = (e: Entry | undefined) => e?.plan?.placeId ?? e?.booking?.placeId;
  const own = plan.placeId ?? placeOf(entry);
  const index = entry ? day!.entries.indexOf(entry) : -1;
  const pointsOf = (ids: (string | null | undefined)[]) =>
    ids.flatMap((id) => onTrip.find((p) => p.id === id) ?? []);
  const around = entry ? [placeOf(day!.entries[index - 1]), placeOf(day!.entries[index + 1])] : [];
  /** One that is only typed can be far from everything else that day, so it's looked up too. */
  const typed = async () => {
    const query = nearDestination(plan.location!, trip!.destination);
    if (!ctx.places || !(await allow(1).catch(() => false))) return [];
    return (await ctx.places.search(query).catch(() => [])).slice(0, 1);
  };
  const [at] = own ? pointsOf([own]) : plan.location ? await typed() : [];
  const near = () => {
    if (own) return pointsOf([own, ...around]);
    if (plan.location) return at ? [at] : [];
    const beside = pointsOf(around);
    return beside.length ? beside : pointsOf([(day?.nextStay ?? day?.stay)?.booking.placeId]);
  };
  return {
    destination: trip!.destination,
    date: day?.date ?? null,
    starts: startsOf(entry?.time ?? plan.startTime, plan.partOfDay),
    minutes: plan.durationMinutes,
    plan: at ?? null,
    near: near(),
    taken: onTrip.map((p) => p.googlePlaceId),
  };
}

export const suggestionResolvers: Resolvers = {
  Mutation: {
    suggestBackups: async (_p, { planId, besides, wishes, weather }, ctx) => {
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
      const ideas = await suggestBackups(
        { ...ai, onUsage: (usage) => void countTokens(ctx.db, userId, usage).catch(console.error) },
        await questionAbout(ctx, plan, shown, wishesOf(wishes), weather),
        ctx.locale,
      );
      if (ideas === 'limit')
        throw errorWithCode(
          'You’ve reached today’s assistant limit. Try again tomorrow, or add a backup yourself.',
          'RATE_LIMITED',
        );
      if (!ideas.length) throw badInput("The AI couldn't come up with anything. Please try again.");
      const allow = (n: number) => takeAi(ctx.db, ctx.env, userId, 'placeChecks', n);
      const suggestions = await checkIdeas(ideas, await visitFor(ctx, plan, allow), {
        places: ctx.places,
        allow,
        most: SUGGESTIONS,
      });
      if (!suggestions.length)
        throw badInput(
          'Nothing the AI suggested is open then and nearby. Try asking for something else.',
          'NOTHING_FITS',
        );
      return suggestions;
    },
  },
};
