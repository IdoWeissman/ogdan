import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { isUniqueViolation } from '../../db.js';
import { privateFileUrl } from '../../documents/fileRoute.js';
import { openField, openFileName, sealDocument, type TextField } from '../../documents/sealed.js';
import { safeFileName } from '../../fileNames.js';
import {
  documentInclude,
  DocumentInputError,
  filesToDelete,
  MAX_DOCUMENTS,
  ownDocuments,
  toDocumentData,
  visibleDocuments,
} from '../../documents/service.js';
import { vaultFor } from '../../documents/vault.js';
import { deleteStored } from '../../storage.js';
import type { Resolvers } from '../__generated__/resolvers-types.js';
import type { Context } from '../context.js';
import type { PrivateDocumentModel } from '../models.js';
import { badInput, notFound, requireTripRole, requireViewer } from '../errors.js';

/** The viewer's own document. Anyone else's is "not found", shared or not, so nothing leaks. */
async function ownDocument(ctx: Context, id: string) {
  const ownerId = requireViewer(ctx);
  const document = await ctx.db.privateDocument
    .findFirst({ where: { id, ownerId } })
    .catch(() => null);
  if (!document) throw notFound('Document');
  await requireTripRole(ctx, document.tripId);
  return document;
}

type Input = Parameters<typeof toDocumentData>[0];

async function checked(ctx: Context, tripId: string, input: Input) {
  const members = await ctx.loaders.memberIdsByTrip.load(tripId);
  try {
    return toDocumentData(input, requireViewer(ctx), members);
  } catch (err) {
    if (err instanceof DocumentInputError) throw badInput(err.message);
    throw err;
  }
}

/**
 * Changes the fields given and keeps the rest, so a form left open on one device never puts back
 * what was changed on another; above all who sees it.
 */
async function change(ctx: Context, stored: Awaited<ReturnType<typeof ownDocument>>, input: Input) {
  const vault = vaultFor(ctx.env);
  const { id, tripId } = stored;
  const given = Object.fromEntries(
    Object.entries(input).filter(
      ([field, v]) => v !== undefined && !(field === 'type' && v === null),
    ),
  );
  const { data, shareIds } = await checked(ctx, tripId, {
    title: openField(vault, stored, 'title'),
    issuer: openField(vault, stored, 'issuer'),
    number: openField(vault, stored, 'number'),
    phone: openField(vault, stored, 'phone'),
    notes: openField(vault, stored, 'notes'),
    validFrom: stored.validFrom,
    validUntil: stored.validUntil,
    type: stored.type,
    ...given,
  });
  const { sharedWithAll, ...all } = data;
  // Written alone, so a change made at the same moment elsewhere stays.
  const details = Object.fromEntries(Object.entries(all).filter(([field]) => field in given));
  const sharing = (input.sharedWithAll ?? input.sharedWithIds) != null;
  return ctx.db.privateDocument.update({
    where: { id },
    data: {
      ...sealDocument(vault, id, details),
      ...(sharing && {
        sharedWithAll,
        shares: {
          deleteMany: {},
          createMany: { data: shareIds.map((userId) => ({ userId, tripId })) },
        },
      }),
    },
    include: documentInclude,
  });
}

const typed = (field: TextField) => (d: PrivateDocumentModel, _a: unknown, ctx: Context) =>
  openField(vaultFor(ctx.env), d, field);
/** One per encrypted text: a new field without one here doesn't compile. */
const typedTexts = {
  title: typed('title'),
  issuer: typed('issuer'),
  number: typed('number'),
  phone: typed('phone'),
  notes: typed('notes'),
} satisfies Record<TextField, unknown>;

/** Changes publish no trip event: others would learn that a private document exists. */
export const documentResolvers: Resolvers = {
  Query: {
    myPrivateDocuments: (_p, _a, ctx) =>
      ctx.db.privateDocument.findMany({
        where: ownDocuments(requireViewer(ctx)),
        include: documentInclude,
        orderBy: { createdAt: 'desc' },
      }),
  },

  Mutation: {
    createPrivateDocument: async (_p, { tripId, input, id: givenId }, ctx) => {
      await requireTripRole(ctx, tripId);
      const ownerId = requireViewer(ctx);
      if (givenId && !z.uuid().safeParse(givenId).success) throw notFound('Document');
      const id = givenId ?? randomUUID();
      /** The same document sent again: its first answer was lost. */
      const again = async () => {
        const stored = givenId && (await ctx.db.privateDocument.findUnique({ where: { id } }));
        if (!stored) return null;
        if (stored.ownerId !== ownerId || stored.tripId !== tripId) throw notFound('Document');
        return change(ctx, stored, { sharedWithAll: false, ...input });
      };
      const { data, shareIds } = await checked(ctx, tripId, input);
      const changed = await again();
      if (changed) return changed;
      if ((await ctx.db.privateDocument.count({ where: { tripId, ownerId } })) >= MAX_DOCUMENTS)
        throw badInput(`You can add up to ${MAX_DOCUMENTS} private documents to a trip.`);
      try {
        return await ctx.db.privateDocument.create({
          data: {
            ...sealDocument(vaultFor(ctx.env), id, data),
            id,
            tripId,
            ownerId,
            shares: { createMany: { data: shareIds.map((userId) => ({ userId, tripId })) } },
          },
          include: documentInclude,
        });
      } catch (err) {
        // Both arrived together: the other one added it.
        const added = isUniqueViolation(err) && (await again());
        if (added) return added;
        throw err;
      }
    },

    updatePrivateDocument: async (_p, { id, input }, ctx) =>
      change(ctx, await ownDocument(ctx, id), input),

    seePrivateDocument: async (_p, { id }, ctx) => {
      const viewerId = requireViewer(ctx);
      const find = async () => {
        const stored = await ctx.db.privateDocument
          .findUnique({ where: { id }, select: { tripId: true } })
          .catch(() => null);
        const members = stored && (await ctx.loaders.memberIdsByTrip.load(stored.tripId));
        if (!members?.has(viewerId)) throw notFound('Document');
        const found = await ctx.db.privateDocument.findFirst({
          where: { id, ...visibleDocuments(stored!.tripId, viewerId) },
          include: documentInclude,
        });
        if (!found) throw notFound('Document');
        return found;
      };
      await find();
      await ctx.db.privateDocumentSeen.createMany({
        data: [{ documentId: id, userId: viewerId }],
        skipDuplicates: true,
      });
      return find();
    },

    deletePrivateDocument: async (_p, { id }, ctx) => {
      await ownDocument(ctx, id);
      const files = await ctx.db.$transaction(async (tx) => {
        const stored = await filesToDelete(tx, { id });
        await tx.privateDocument.deleteMany({ where: { id } });
        return stored;
      });
      await deleteStored(ctx.storage, files);
      return true;
    },

    deletePrivateDocumentFile: async (_p, { id }, ctx) => {
      const ownerId = requireViewer(ctx);
      const file = await ctx.db.privateDocumentFile
        .findFirst({ where: { id, document: { ownerId } }, include: { document: true } })
        .catch(() => null);
      if (!file) throw notFound('Document');
      await requireTripRole(ctx, file.document.tripId);
      await ctx.db.privateDocumentFile.deleteMany({ where: { id } });
      await deleteStored(ctx.storage, [file]);
      return true;
    },
  },

  Trip: {
    privateDocuments: async (trip, _a, ctx) => {
      await requireTripRole(ctx, trip.id);
      const viewerId = requireViewer(ctx);
      const rows = await ctx.db.privateDocument.findMany({
        where: visibleDocuments(trip.id, viewerId),
        include: documentInclude,
        orderBy: { createdAt: 'asc' },
      });
      const mine = (d: { ownerId: string }) => Number(d.ownerId === viewerId);
      return rows.sort((a, b) => mine(b) - mine(a));
    },
  },

  PrivateDocument: {
    ...typedTexts,
    trip: async (d, _a, ctx) => {
      const trip = await ctx.loaders.tripById.load(d.tripId);
      if (!trip) throw notFound('Trip');
      return trip;
    },
    owner: async (d, _a, ctx) => {
      const user = await ctx.loaders.userById.load(d.ownerId);
      if (!user) throw notFound('User');
      return user;
    },
    isMine: (d, _a, ctx) => d.ownerId === ctx.viewerId,
    isNew: (d, _a, ctx) =>
      d.ownerId !== ctx.viewerId && !d.seen.some((s) => s.userId === ctx.viewerId),
    sharedWith: async (d, _a, ctx) => {
      if (d.ownerId !== ctx.viewerId) return [];
      const users = await Promise.all(d.shares.map((s) => ctx.loaders.userById.load(s.userId)));
      return users.filter((u) => u !== null);
    },
  },

  PrivateDocumentFile: {
    fileName: (f, _a, ctx) => safeFileName(openFileName(vaultFor(ctx.env), f), f.mimeType),
    url: (f, _a, ctx) => privateFileUrl(ctx.env, f.id, requireViewer(ctx)),
  },
};
