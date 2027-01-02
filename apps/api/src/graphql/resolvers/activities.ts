import { GraphQLError } from 'graphql';
import { placeForInput } from './places.js';
import { MAX_PLACES } from '../../places/readPlaces.js';
import type { Resolvers } from '../__generated__/resolvers-types.js';
import { badInput, requireTripRole, forbidden } from '../errors.js';
import type { Context } from '../context.js';
import { Prisma, type Activity, type PartOfDay } from '../../generated/prisma/client.js';
import type { Itinerary } from '../../itinerary/index.js';
import { namesBooking } from '../../itinerary/match.js';
import { publishTripEvent, pubsub, tripTopic } from '../pubsub.js';

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const MONEY_RE = /^\d{1,10}(\.\d{1,2})?$/;

/** A removed plan can come back for a day. */
const undoLimit = () => new Date(Date.now() - 86_400_000);

/** A length in minutes, the same limits as setActivityTiming. */
function minutes(value: number | null | undefined): number | null {
  if (value == null) return null;
  if (value < 5) throw badInput('At least 5 minutes.');
  if (value > 16 * 60) throw badInput('At most 16 hours.');
  return value;
}

/** A web address people can open: "museum.pt/tickets" gets https://, anything but http(s) is refused. */
function webLink(value: string | null | undefined): string | null {
  const text = value?.trim();
  if (!text) return null;
  const bad = () => badInput('Links must be a web address, like https://example.com.');
  if (text.length > 2000 || /\s/.test(text)) throw bad();
  // "example.com:8080" is a host and port, not a scheme
  const url = /^[a-z][a-z\d+.-]*:(?!\d)/i.test(text) ? text : `https://${text}`;
  if (!URL.canParse(url)) throw bad();
  const { protocol, hostname, username, href } = new URL(url);
  // "dana@mail.com" parses as a user name on mail.com
  if (!/^https?:$/.test(protocol) || username || !/^[^.]+(\.[^.]+)+\.?$/.test(hostname))
    throw bad();
  return href;
}

/** Last on its day (or in Unplanned). Counting would tie with a plan after one was removed. */
async function nextPosition(
  db: Pick<Context['db'], 'activity'>,
  tripId: string,
  dayId: string | null,
): Promise<number> {
  const { _max } = await db.activity.aggregate({
    where: { tripId, dayId, status: 'SCHEDULED' },
    _max: { position: true },
  });
  return (_max.position ?? -1) + 1;
}

const MAX_BACKUPS = 5;

/**
 * Holds these activities, and the trip's backups with them, until the transaction ends, so what is
 * read next can't change before it's written. One change to a trip's backups at a time.
 */
async function lockBackups(tx: Prisma.TransactionClient, tripId: string, ids: string[]) {
  await tx.$queryRaw`SELECT 1 FROM "Trip" WHERE "id" = ${tripId} FOR NO KEY UPDATE`;
  await tx.$queryRaw`SELECT 1 FROM "Activity" WHERE "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR NO KEY UPDATE`;
}

/** The plan a backup is for, on this trip and with room for one more; and the backup's place in line. */
export async function backupSlot(
  db: Pick<Context['db'], 'activity'>,
  tripId: string,
  planId: string,
) {
  const plan = await db.activity.findUnique({ where: { id: planId } });
  if (!plan || plan.tripId !== tripId || plan.status !== 'SCHEDULED')
    throw badInput('Only plans on the itinerary can have backups.');
  return { backupForId: planId, position: await requireRoom(db, planId) };
}

/** Refuses a backup too many; gives the next one's place in line. */
async function requireRoom(db: Pick<Context['db'], 'activity'>, planId: string): Promise<number> {
  const { _max, _count } = await db.activity.aggregate({
    where: { backupForId: planId, status: 'BACKUP' },
    _max: { position: true },
    _count: true,
  });
  if (_count >= MAX_BACKUPS) throw badInput('A plan can have at most 5 backups.');
  return (_max.position ?? -1) + 1;
}

/**
 * The time a backup takes from its plan. A plan without one that stands for a booking is shown at
 * the booking's, so that's what the backup gets; switched back, that plan follows its booking again,
 * unless it had a time of its own, which it kept (`startTime`).
 */
function timeToTake(itinerary: Itinerary | null, plan: Activity, backup: Activity): string | null {
  if (!plan.dayId || plan.partOfDay) return plan.startTime;
  if (!plan.startTime)
    return itinerary?.day(plan.dayId)?.entries.find((e) => e.plan?.id === plan.id)?.time ?? null;
  // it has none of its own, and what it stood for is still booked that day, whatever hour the plan
  // done instead has by now
  const freed = [
    itinerary?.replacedEntryOf(plan.id),
    ...(itinerary?.day(plan.dayId)?.entries ?? []).filter((e) => e.booking && !e.plan),
  ];
  const itsBooking = freed.some((e) => e?.booking && namesBooking(backup.title, e.booking));
  return itsBooking && !backup.startTime ? null : plan.startTime;
}

/** A plan has an exact time or a part of the day: setting one clears the other. */
function planTime(input: { startTime?: string | null; partOfDay?: PartOfDay | null }): {
  startTime?: string | null;
  partOfDay?: PartOfDay | null;
} {
  const { startTime, partOfDay } = input;
  if (startTime && !TIME_RE.test(startTime)) throw badInput('Use HH:mm for time.');
  if (startTime && partOfDay) throw badInput('Choose a time or a part of the day, not both.');
  if (startTime) return { startTime, partOfDay: null };
  if (partOfDay) return { startTime: null, partOfDay };
  // An app from before parts of the day sends only `startTime: null`: the part stays.
  return { startTime: startTime === undefined ? undefined : null, partOfDay };
}

/** Undo of adding an idea: gone for good, unless someone else has voted for it. */
async function takeBackIdea(ctx: Context, idea: Activity) {
  if (idea.createdById !== ctx.viewerId)
    throw forbidden('Only the person who added an idea can take it back.');
  const { count } = await ctx.db.activity.deleteMany({
    where: {
      id: idea.id,
      status: 'PROPOSED',
      votes: { none: { userId: { not: idea.createdById } } },
    },
  });
  if (!count) {
    const now = await ctx.db.activity.findUnique({ where: { id: idea.id } });
    if (now?.status === 'PROPOSED' || now?.status === 'SCHEDULED')
      throw badInput('Someone already voted for that idea, so it stays.');
    return; // gone or declined meanwhile
  }
  ctx.loaders.itineraryByTrip.clear(idea.tripId);
  await publishTripEvent(idea.tripId, 'ACTIVITY_UPDATED', {
    activityId: idea.id,
    actorId: ctx.viewerId,
  });
}

const notFound = () =>
  new GraphQLError('Activity not found', { extensions: { code: 'NOT_FOUND' } });

export const activityResolvers: Resolvers = {
  Mutation: {
    proposeActivity: async (_p, { input }, ctx) => {
      await requireTripRole(ctx, input.tripId, 'EDITOR');
      if (!input.title.trim()) throw badInput('Title is required.');
      const time = planTime(input);
      if (input.backupFor && (input.dayId || time.startTime || time.partOfDay))
        throw badInput('A backup has the day and time of its plan.');
      if (input.costPerPerson && !MONEY_RE.test(input.costPerPerson)) {
        throw badInput('Cost must be a number with up to 2 decimals.');
      }
      if (input.dayId) {
        const day = await ctx.db.day.findUnique({ where: { id: input.dayId } });
        if (!day || day.tripId !== input.tripId)
          throw badInput('That day is not part of this trip.');
      }

      const place = input.googlePlaceId ? await placeForInput(ctx, input.googlePlaceId) : null;

      const planId = input.backupFor;
      const schedule = !planId && input.scheduleNow === true;
      const data = {
        tripId: input.tripId,
        createdById: ctx.viewerId!,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        location: input.location?.trim() || null,
        dayId: input.dayId ?? null,
        ...time,
        costPerPerson: input.costPerPerson || null,
        placeId: place?.id ?? null,
        durationMinutes: minutes(input.durationMinutes),
        link: webLink(input.link),
      };
      const activity = planId
        ? await ctx.db.$transaction(async (tx) => {
            await lockBackups(tx, input.tripId, [planId]);
            const slot = await backupSlot(tx, input.tripId, planId);
            return tx.activity.create({ data: { ...data, status: 'BACKUP', ...slot } });
          })
        : await ctx.db.activity.create({
            data: {
              ...data,
              status: schedule ? 'SCHEDULED' : 'PROPOSED',
              position: schedule ? await nextPosition(ctx.db, input.tripId, data.dayId) : 0,
            },
          });
      ctx.loaders.itineraryByTrip.clear(activity.tripId);
      await publishTripEvent(
        activity.tripId,
        schedule || planId ? 'ACTIVITY_UPDATED' : 'ACTIVITY_PROPOSED',
        {
          activityId: activity.id,
          actorId: ctx.viewerId,
        },
      );
      return activity;
    },

    setActivityPlace: async (_p, { activityId, googlePlaceId }, ctx) => {
      const activity = await ctx.db.activity.findUnique({ where: { id: activityId } });
      if (!activity || activity.status === 'REMOVED')
        throw badInput('That activity no longer exists.');
      await requireTripRole(ctx, activity.tripId, 'EDITOR');
      const place = googlePlaceId ? await placeForInput(ctx, googlePlaceId) : null;
      const updated = await ctx.db.activity.update({
        where: { id: activityId },
        data: { placeId: place?.id ?? null },
      });
      ctx.loaders.itineraryByTrip.clear(updated.tripId);
      await publishTripEvent(updated.tripId, 'ACTIVITY_UPDATED', {
        activityId,
        actorId: ctx.viewerId,
      });
      return updated;
    },

    updateActivity: async (_p, { input }, ctx) => {
      const target = await ctx.db.activity.findUnique({ where: { id: input.activityId } });
      if (!target) throw notFound();
      await requireTripRole(ctx, target.tripId, 'EDITOR');
      const isBackup = target.status === 'BACKUP';
      if (target.status !== 'SCHEDULED' && !isBackup)
        throw badInput('Only plans on the itinerary can be changed.');
      const { title, costPerPerson, dayId } = input;
      if (title !== undefined && !title?.trim()) throw badInput('Title is required.');
      const time = planTime(input);
      if (isBackup && (dayId || time.startTime || time.partOfDay))
        throw badInput('A backup has the day and time of its plan.');
      if (costPerPerson && !MONEY_RE.test(costPerPerson))
        throw badInput('Cost must be a number with up to 2 decimals.');
      if (dayId) {
        const day = await ctx.db.day.findUnique({ where: { id: dayId } });
        if (!day || day.tripId !== target.tripId)
          throw badInput('That day is not part of this trip.');
      }
      const link = input.link === undefined ? undefined : webLink(input.link);
      const durationMinutes =
        input.durationMinutes === undefined ? undefined : minutes(input.durationMinutes);
      const place = input.googlePlaceId ? await placeForInput(ctx, input.googlePlaceId) : null;
      const text = (v: string | null | undefined) =>
        v === undefined ? undefined : v?.trim() || null;
      const moved = !isBackup && dayId !== undefined && dayId !== target.dayId;

      const activity = await ctx.db.activity.update({
        where: { id: target.id },
        data: {
          title: title?.trim(),
          // someone has looked at it
          suggestedByAi: false,
          description: text(input.description),
          location: text(input.location),
          link,
          durationMinutes,
          ...time,
          costPerPerson: costPerPerson === undefined ? undefined : costPerPerson || null,
          placeId: input.googlePlaceId === undefined ? undefined : (place?.id ?? null),
          ...(moved && {
            dayId,
            // last on its new day, like a new plan (its time still decides where it shows)
            position: await nextPosition(ctx.db, target.tripId, dayId),
          }),
        },
      });
      ctx.loaders.itineraryByTrip.clear(activity.tripId);
      await publishTripEvent(activity.tripId, moved ? 'ACTIVITY_MOVED' : 'ACTIVITY_UPDATED', {
        activityId: activity.id,
        actorId: ctx.viewerId,
      });
      return activity;
    },

    removeActivity: async (_p, { activityId }, ctx) => {
      const target = await ctx.db.activity.findUnique({ where: { id: activityId } });
      if (!target) throw notFound();
      await requireTripRole(ctx, target.tripId, 'EDITOR');
      if (target.status === 'REMOVED') return true; // someone else got there first
      if (target.status === 'PROPOSED') {
        await takeBackIdea(ctx, target);
        return true;
      }
      if (target.status !== 'SCHEDULED' && target.status !== 'BACKUP')
        throw badInput('Only plans on the itinerary can be changed.');
      // A plan's backups stay with it: out of sight while it's removed, and back when it is.
      await ctx.db.$transaction([
        ctx.db.activity.update({
          where: { id: activityId },
          data: { status: 'REMOVED', removedAt: new Date() },
        }),
        // Removed plans past their Undo time go for good, on every trip.
        ctx.db.activity.deleteMany({
          where: { status: 'REMOVED', removedAt: { lt: undoLimit() } },
        }),
      ]);
      ctx.loaders.itineraryByTrip.clear(target.tripId);
      await publishTripEvent(target.tripId, 'ACTIVITY_UPDATED', {
        activityId,
        actorId: ctx.viewerId,
      });
      return true;
    },

    restoreActivity: async (_p, { activityId }, ctx) => {
      const target = await ctx.db.activity.findUnique({ where: { id: activityId } });
      if (!target) throw badInput('That plan can no longer be brought back.');
      await requireTripRole(ctx, target.tripId, 'EDITOR');
      if (target.status === 'SCHEDULED' || target.status === 'BACKUP') return target; // already back
      if (target.status !== 'REMOVED' || !target.removedAt || target.removedAt < undoLimit())
        throw badInput('That plan can no longer be brought back.');
      const activity = await ctx.db.$transaction(async (tx) => {
        await lockBackups(tx, target.tripId, [activityId]);
        // its plan may have been switched meanwhile
        const { backupForId } = await tx.activity.findUniqueOrThrow({ where: { id: activityId } });
        if (backupForId) await requireRoom(tx, backupForId);
        return tx.activity.update({
          where: { id: activityId },
          data: { status: backupForId ? 'BACKUP' : 'SCHEDULED', removedAt: null },
        });
      });
      ctx.loaders.itineraryByTrip.clear(activity.tripId);
      await publishTripEvent(activity.tripId, 'ACTIVITY_UPDATED', {
        activityId,
        actorId: ctx.viewerId,
      });
      return activity;
    },

    switchToBackup: async (_p, { activityId }, ctx) => {
      const target = await ctx.db.activity.findUnique({ where: { id: activityId } });
      if (!target) throw notFound();
      await requireTripRole(ctx, target.tripId, 'EDITOR');
      if (target.status === 'SCHEDULED') return target; // someone else got there first
      const gone = 'That backup is no longer on the itinerary.';
      if (target.status !== 'BACKUP' || !target.backupForId) throw badInput(gone);
      const planId = target.backupForId;
      const itinerary = await ctx.loaders.itineraryByTrip.load(target.tripId);

      const activity = await ctx.db.$transaction(async (tx) => {
        await lockBackups(tx, target.tripId, [activityId, planId]);
        const [backup, plan] = await Promise.all([
          tx.activity.findUniqueOrThrow({ where: { id: activityId } }),
          tx.activity.findUniqueOrThrow({ where: { id: planId } }),
        ]);
        if (backup.status !== 'BACKUP') throw badInput(gone);
        // someone else switched first, or removed the plan
        if (backup.backupForId !== planId || plan.status !== 'SCHEDULED')
          throw badInput('That plan just changed. Please try again.');
        const startTime = timeToTake(itinerary, plan, backup);
        await tx.activity.update({
          where: { id: planId },
          data: {
            status: 'BACKUP',
            backupForId: activityId,
            position: backup.position,
            dayId: null,
            // its time stays, to tell on the way back whether it had one of its own (timeToTake)
            partOfDay: null,
          },
        });
        // The other backups follow, removed ones too, so Undo still finds their plan.
        await tx.activity.updateMany({
          where: { backupForId: planId, NOT: { id: activityId } },
          data: { backupForId: activityId },
        });
        return tx.activity.update({
          where: { id: activityId },
          data: {
            status: 'SCHEDULED',
            backupForId: null,
            position: plan.position,
            dayId: plan.dayId,
            startTime,
            partOfDay: plan.partOfDay,
          },
        });
      });
      ctx.loaders.backupsByActivity.clear(activityId).clear(planId);
      ctx.loaders.itineraryByTrip.clear(activity.tripId);
      await publishTripEvent(activity.tripId, 'ACTIVITY_UPDATED', {
        activityId,
        actorId: ctx.viewerId,
      });
      return activity;
    },

    setBackupFor: async (_p, { activityId, planId }, ctx) => {
      const target = await ctx.db.activity.findUnique({ where: { id: activityId } });
      if (!target) throw notFound();
      await requireTripRole(ctx, target.tripId, 'EDITOR');
      if (planId && target.status !== 'PROPOSED')
        throw badInput('Only open ideas can become backups.');
      if (!planId && target.status !== 'BACKUP')
        throw badInput('That backup is no longer on the itinerary.');
      const activity = await ctx.db.$transaction(async (tx) => {
        await lockBackups(tx, target.tripId, planId ? [activityId, planId] : [activityId]);
        const { status } = await tx.activity.findUniqueOrThrow({ where: { id: activityId } });
        if (status !== target.status) throw badInput('That plan just changed. Please try again.');
        return tx.activity.update({
          where: { id: activityId },
          // the idea keeps the day it was suggested for, in case it goes back
          data: planId
            ? { status: 'BACKUP', ...(await backupSlot(tx, target.tripId, planId)) }
            : { status: 'PROPOSED', backupForId: null, position: 0 },
        });
      });
      ctx.loaders.backupsByActivity.clearAll();
      ctx.loaders.itineraryByTrip.clear(activity.tripId);
      await publishTripEvent(activity.tripId, 'ACTIVITY_UPDATED', {
        activityId,
        actorId: ctx.viewerId,
      });
      return activity;
    },

    addSuggestedBackups: async (_p, { planId, backups }, ctx) => {
      const plan = await ctx.db.activity.findUnique({ where: { id: planId } });
      if (!plan) throw notFound();
      const { tripId } = plan;
      await requireTripRole(ctx, tripId, 'EDITOR');
      if (!backups.length) throw badInput('Choose at least one backup to add.');
      if (backups.length > MAX_BACKUPS) throw badInput('A plan can have at most 5 backups.');
      if (backups.some((b) => !b.title.trim())) throw badInput('Title is required.');
      const added = await ctx.db.$transaction(async (tx) => {
        await lockBackups(tx, tripId, [planId]);
        const rows: Activity[] = [];
        // one at a time: each takes the next place in line, and one too many takes them all back
        for (const b of backups)
          rows.push(
            await tx.activity.create({
              data: {
                tripId,
                createdById: ctx.viewerId!,
                title: b.title.trim(),
                description: b.description?.trim() || null,
                location: b.location?.trim() || null,
                durationMinutes: minutes(b.durationMinutes),
                status: 'BACKUP',
                suggestedByAi: true,
                ...(await backupSlot(tx, tripId, planId)),
              },
            }),
          );
        return rows;
      });
      ctx.loaders.backupsByActivity.clearAll();
      ctx.loaders.itineraryByTrip.clear(tripId);
      await publishTripEvent(tripId, 'ACTIVITY_UPDATED', {
        activityId: planId,
        actorId: ctx.viewerId,
      });
      return added;
    },

    importPlaces: async (_p, { tripId, places, scheduleNow, dayId }, ctx) => {
      await requireTripRole(ctx, tripId, 'EDITOR');
      if (!places.length) throw badInput('Choose at least one place to add.');
      if (places.length > MAX_PLACES) throw badInput('At most 15 places at once.');
      if (places.some((p) => !p.title.trim())) throw badInput('Title is required.');
      const schedule = scheduleNow === true;
      const onDay = (schedule && dayId) || null;
      if (onDay) {
        const day = await ctx.db.day.findUnique({ where: { id: onDay } });
        if (!day || day.tripId !== tripId) throw badInput('That day is not part of this trip.');
      }
      // One that Google can't give now is added without its pin: it mustn't stop the others.
      const found = await Promise.all(
        places.map((p) =>
          p.googlePlaceId ? placeForInput(ctx, p.googlePlaceId).catch(() => null) : null,
        ),
      );
      const added = await ctx.db.$transaction(async (tx) => {
        const first = schedule ? await nextPosition(tx, tripId, onDay) : 0;
        return tx.activity.createManyAndReturn({
          data: places.map((p, i) => ({
            tripId,
            createdById: ctx.viewerId!,
            title: p.title.trim(),
            description: p.description?.trim() || null,
            location: p.location?.trim() || null,
            placeId: found[i]?.id ?? null,
            dayId: onDay,
            status: schedule ? 'SCHEDULED' : 'PROPOSED',
            position: schedule ? first + i : 0,
          })),
        });
      });
      ctx.loaders.itineraryByTrip.clear(tripId);
      await publishTripEvent(tripId, schedule ? 'ACTIVITY_UPDATED' : 'ACTIVITY_PROPOSED', {
        activityId: added[0]!.id,
        actorId: ctx.viewerId,
      });
      return added;
    },

    toggleVote: async (_p, { activityId }, ctx) => {
      const target = await ctx.db.activity.findUnique({
        where: { id: activityId },
        include: { trip: { select: { voteThreshold: true } } },
      });
      if (!target) throw notFound();
      await requireTripRole(ctx, target.tripId, 'EDITOR');
      if (target.status !== 'PROPOSED') throw badInput('Voting is closed for this activity.');
      const userId = ctx.viewerId!;

      const activity = await ctx.db.$transaction(async (tx) => {
        const key = { activityId_userId: { activityId, userId } };
        const existing = await tx.vote.findUnique({ where: key });
        if (existing) await tx.vote.delete({ where: key });
        else await tx.vote.create({ data: { activityId, userId } });

        const votes = await tx.vote.count({ where: { activityId } });
        if (votes >= target.trip.voteThreshold) {
          const position = await nextPosition(tx, target.tripId, target.dayId);
          // Voting for it said "I want to do this": the voters start as joining.
          const voters = await tx.vote.findMany({
            where: { activityId },
            orderBy: { createdAt: 'asc' },
          });
          await tx.attendance.createMany({
            data: voters.map((v) => ({
              activityId,
              userId: v.userId,
              joining: true,
              answeredAt: v.createdAt,
            })),
            skipDuplicates: true,
          });
          // unless it just became a backup
          await tx.activity.updateMany({
            where: { id: activityId, status: 'PROPOSED' },
            data: { status: 'SCHEDULED', position },
          });
        }
        return tx.activity.findUniqueOrThrow({ where: { id: activityId } });
      });

      ctx.loaders.voteCountByActivity.clear(activityId);
      ctx.loaders.viewerVoted.clear(activityId);
      ctx.loaders.attendanceByActivity.clear(activityId);
      ctx.loaders.itineraryByTrip.clear(activity.tripId);
      await publishTripEvent(activity.tripId, 'VOTE_CHANGED', { activityId, actorId: userId });
      return activity;
    },

    setJoining: async (_p, { activityId, joining }, ctx) => {
      const target = await ctx.db.activity.findUnique({ where: { id: activityId } });
      if (!target) throw notFound();
      // Only about oneself, so viewers can answer too.
      await requireTripRole(ctx, target.tripId);
      if (target.status !== 'SCHEDULED')
        throw badInput('Only plans on the itinerary can be joined.');
      const userId = ctx.viewerId!;
      if (joining == null) await ctx.db.attendance.deleteMany({ where: { activityId, userId } });
      else
        await ctx.db.attendance.upsert({
          where: { activityId_userId: { activityId, userId } },
          create: { activityId, userId, joining },
          update: { joining, answeredAt: new Date() },
        });
      ctx.loaders.attendanceByActivity.clear(activityId);
      await publishTripEvent(target.tripId, 'ACTIVITY_UPDATED', { activityId, actorId: userId });
      return target;
    },

    declineActivity: async (_p, { activityId }, ctx) => {
      const target = await ctx.db.activity.findUnique({ where: { id: activityId } });
      if (!target) throw notFound();
      await requireTripRole(ctx, target.tripId, 'OWNER');
      if (target.status !== 'PROPOSED') throw badInput('Only open proposals can be declined.');
      const activity = await ctx.db.activity.update({
        where: { id: activityId },
        data: { status: 'DECLINED' },
      });
      ctx.loaders.itineraryByTrip.clear(activity.tripId);
      await publishTripEvent(activity.tripId, 'ACTIVITY_UPDATED', {
        activityId,
        actorId: ctx.viewerId,
      });
      return activity;
    },

    moveActivity: async (_p, { input }, ctx) => {
      const target = await ctx.db.activity.findUnique({ where: { id: input.activityId } });
      if (!target) throw notFound();
      await requireTripRole(ctx, target.tripId, 'EDITOR');
      if (target.status !== 'SCHEDULED') throw badInput('Only scheduled activities can be moved.');
      const toDayId = input.dayId ?? null;
      if (toDayId) {
        const day = await ctx.db.day.findUnique({ where: { id: toDayId } });
        if (!day || day.tripId !== target.tripId)
          throw badInput('That day is not part of this trip.');
      }

      const activity = await ctx.db.$transaction(async (tx) => {
        const siblings = await tx.activity.findMany({
          where: {
            tripId: target.tripId,
            dayId: toDayId,
            status: 'SCHEDULED',
            NOT: { id: target.id },
          },
          orderBy: [{ position: 'asc' }, { startTime: 'asc' }],
          select: { id: true },
        });
        const index = Math.max(0, Math.min(input.position, siblings.length));
        const ordered = [...siblings.map((s) => s.id)];
        ordered.splice(index, 0, target.id);
        for (const [position, id] of ordered.entries()) {
          await tx.activity.update({
            where: { id },
            data: id === target.id ? { position, dayId: toDayId } : { position },
          });
        }

        // Close the gap in the day it came from.
        if (target.dayId !== toDayId) {
          const source = await tx.activity.findMany({
            where: { tripId: target.tripId, dayId: target.dayId, status: 'SCHEDULED' },
            orderBy: { position: 'asc' },
            select: { id: true },
          });
          for (const [position, { id }] of source.entries()) {
            await tx.activity.update({ where: { id }, data: { position } });
          }
        }
        return tx.activity.findUniqueOrThrow({ where: { id: target.id } });
      });

      ctx.loaders.itineraryByTrip.clear(activity.tripId);
      await publishTripEvent(activity.tripId, 'ACTIVITY_MOVED', {
        activityId: activity.id,
        actorId: ctx.viewerId,
      });
      return activity;
    },
  },

  Subscription: {
    tripEvents: {
      subscribe: async (_p, { tripId }, ctx) => {
        await requireTripRole(ctx, tripId);
        return pubsub.asyncIterableIterator(tripTopic(tripId));
      },
    },
  },

  Activity: {
    costPerPerson: (a) => a.costPerPerson?.toFixed(2) ?? null,
    createdBy: async (a, _args, ctx) => {
      const user = await ctx.loaders.userById.load(a.createdById);
      if (!user) throw new Error(`User ${a.createdById} not found`);
      return user;
    },
    voteCount: (a, _args, ctx) => ctx.loaders.voteCountByActivity.load(a.id),
    viewerHasVoted: (a, _args, ctx) => ctx.loaders.viewerVoted.load(a.id),
    voters: (a, _args, ctx) => ctx.loaders.votersByActivity.load(a.id),
    joining: async (a, _args, ctx) =>
      (await ctx.loaders.attendanceByActivity.load(a.id)).flatMap((r) => (r.joining ? r.user : [])),
    notJoining: async (a, _args, ctx) =>
      (await ctx.loaders.attendanceByActivity.load(a.id)).flatMap((r) => (r.joining ? [] : r.user)),
    viewerJoining: async (a, _args, ctx) =>
      (await ctx.loaders.attendanceByActivity.load(a.id)).find((r) => r.user.id === ctx.viewerId)
        ?.joining ?? null,
    backups: (a, _args, ctx) =>
      a.status === 'SCHEDULED' ? ctx.loaders.backupsByActivity.load(a.id) : [],
    booking: async (a, _args, ctx) => {
      if (a.status !== 'BACKUP' && (a.status !== 'SCHEDULED' || !a.dayId)) return null;
      return (await ctx.loaders.itineraryByTrip.load(a.tripId))?.bookingOf(a.id) ?? null;
    },
    replacedBooking: async (a, _args, ctx) => {
      if (a.status !== 'SCHEDULED' || !a.dayId) return null;
      return (
        (await ctx.loaders.itineraryByTrip.load(a.tripId))?.replacedEntryOf(a.id)?.booking ?? null
      );
    },
  },
};
