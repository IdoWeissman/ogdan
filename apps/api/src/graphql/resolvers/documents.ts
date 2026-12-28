import { randomUUID } from 'node:crypto';
import { privateFileUrl } from '../../documents/fileRoute.js';
import { openField, openFileName, sealDocument, type TextField } from '../../documents/sealed.js';
import {
  documentInclude,
  DocumentInputError,
  filesToDelete,
  MAX_DOCUMENTS,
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
  Mutation: {
    createPrivateDocument: async (_p, { tripId, input }, ctx) => {
      await requireTripRole(ctx, tripId);
      const ownerId = requireViewer(ctx);
      const { data, shareIds } = await checked(ctx, tripId, input);
      if ((await ctx.db.privateDocument.count({ where: { tripId, ownerId } })) >= MAX_DOCUMENTS)
        throw badInput(`You can add up to ${MAX_DOCUMENTS} private documents to a trip.`);
      const id = randomUUID();
      return ctx.db.privateDocument.create({
        data: {
          ...sealDocument(vaultFor(ctx.env), id, data),
          id,
          tripId,
          ownerId,
          shares: { createMany: { data: shareIds.map((userId) => ({ userId, tripId })) } },
        },
        include: documentInclude,
      });
    },

    updatePrivateDocument: async (_p, { id, input }, ctx) => {
      const { tripId } = await ownDocument(ctx, id);
      const { data, shareIds } = await checked(ctx, tripId, input);
      return ctx.db.privateDocument.update({
        where: { id },
        data: {
          ...sealDocument(vaultFor(ctx.env), id, data),
          shares: {
            deleteMany: {},
            createMany: { data: shareIds.map((userId) => ({ userId, tripId })) },
          },
        },
        include: documentInclude,
      });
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
    owner: async (d, _a, ctx) => {
      const user = await ctx.loaders.userById.load(d.ownerId);
      if (!user) throw notFound('User');
      return user;
    },
    isMine: (d, _a, ctx) => d.ownerId === ctx.viewerId,
    sharedWith: async (d, _a, ctx) => {
      if (d.ownerId !== ctx.viewerId) return [];
      const users = await Promise.all(d.shares.map((s) => ctx.loaders.userById.load(s.userId)));
      return users.filter((u) => u !== null);
    },
  },

  PrivateDocumentFile: {
    fileName: (f, _a, ctx) => openFileName(vaultFor(ctx.env), f),
    url: (f, _a, ctx) => privateFileUrl(ctx.env, f.id, requireViewer(ctx)),
  },
};
