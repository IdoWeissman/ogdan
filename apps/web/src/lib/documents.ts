import type { PrivateDocumentInput, PrivateDocumentType } from '../gql/graphql';
import { fileProblem, MAX_UPLOAD_BYTES } from './bookings';
import { codeFromError } from './errors';
import { getLocale, intlLocale } from './i18n/locale';
import { messagesFor } from './i18n/messages';

/**
 * Private documents (rules §2 · 08, ADR 0004), shared by the web and phone app. A new type is a
 * value in the API's PrivateDocumentType, an entry here and its words in the `documents` area.
 */
export const DOCUMENT_CODES: Record<PrivateDocumentType, string> = {
  INSURANCE: 'INS',
  PASSPORT: 'ID',
  VISA: 'VISA',
  DRIVING_LICENCE: 'LIC',
  HEALTH: 'MED',
  OTHER: 'DOC',
};
/** The order the form offers them in. */
export const DOCUMENT_TYPE_ORDER = Object.keys(DOCUMENT_CODES) as PrivateDocumentType[];

interface DocumentLike {
  type: PrivateDocumentType;
  isMine: boolean;
  title?: string | null;
  issuer?: string | null;
  number?: string | null;
  phone?: string | null;
  validFrom?: string | null;
  validUntil?: string | null;
  notes?: string | null;
  sharedWithAll: boolean;
  sharedWith: { id: string; name: string }[];
  owner: { id: string | number; name: string };
}

export type Audience = 'ME' | 'SOME' | 'ALL';

export interface DocumentFormState {
  /** Null until the person says what it is. */
  type: PrivateDocumentType | null;
  title: string;
  issuer: string;
  number: string;
  phone: string;
  validFrom: string;
  validUntil: string;
  notes: string;
  audience: Audience;
  sharedWithIds: string[];
}

/** The form once it is known what the document is. */
export type TypedForm = DocumentFormState & { type: PrivateDocumentType };

export const newDocument = (): DocumentFormState => ({
  type: null,
  title: '',
  issuer: '',
  number: '',
  phone: '',
  validFrom: '',
  validUntil: '',
  notes: '',
  audience: 'ME',
  sharedWithIds: [],
});

/** The name and notes few need stay out of the way until asked for, never once they hold something. */
export const showsExtras = (f: DocumentFormState): boolean =>
  !!f.notes || (f.type !== 'OTHER' && !!f.title);

/**
 * Anything but the type of a new document, which is one tap to choose again; also what was typed
 * under a type chosen before (`aside`).
 */
export const somethingTyped = (
  f: DocumentFormState,
  from: DocumentFormState,
  aside: SetAside,
): boolean =>
  f !== from &&
  (from.type !== null ||
    JSON.stringify({ ...f, type: null }) !== JSON.stringify(from) ||
    Object.values(aside).some((left) => Object.values(left).some((v) => v.trim())));

/** Who the owner shares it with now. */
export const audienceOf = (d: Pick<DocumentLike, 'sharedWithAll' | 'sharedWith'>): Audience =>
  d.sharedWithAll ? 'ALL' : d.sharedWith.length ? 'SOME' : 'ME';

export const documentFormFrom = (d: DocumentLike): DocumentFormState => ({
  type: d.type,
  title: d.title ?? '',
  issuer: d.issuer ?? '',
  number: d.number ?? '',
  phone: d.phone ?? '',
  validFrom: d.validFrom ?? '',
  validUntil: d.validUntil ?? '',
  notes: d.notes ?? '',
  audience: audienceOf(d),
  sharedWithIds: d.sharedWith.map((u) => u.id),
});

type Reusable = DocumentLike & { id: string; trip: { id: string; name: string } };

/**
 * The person's own documents on their other trips that could go on this one (newest first): each
 * paper once, none this trip has already, and none that ends before it.
 */
export function fromOtherTrips<D extends Reusable>(
  documents: readonly D[],
  trip: TripDates & { id: string },
): D[] {
  const paper = (d: D) =>
    // Without a number, only the same words in every field make it the same paper.
    d.number
      ? JSON.stringify([d.type, d.number, d.issuer ?? ''])
      : JSON.stringify([d.type, toDocumentInput(copyOf(d))]);
  const seen = new Set(documents.filter((d) => d.trip.id === trip.id).map(paper));
  return documents.filter((d) => {
    if (d.trip.id === trip.id || seen.has(paper(d))) return false;
    if (d.validUntil && d.validUntil.slice(0, 10) < trip.startDate.slice(0, 10)) return false;
    seen.add(paper(d));
    return true;
  });
}

/** Another trip's document as a new one here: private again, whoever could see it there. */
export const copyOf = (d: DocumentLike): DocumentFormState => ({
  ...documentFormFrom(d),
  audience: 'ME',
  sharedWithIds: [],
});

/** What still stops the form from being saved, or null. */
export function documentProblem(
  f: DocumentFormState,
  fileCount: number,
): 'type' | 'title' | 'empty' | 'phone' | 'dates' | 'people' | null {
  if (!f.type) return 'type';
  const d = toDocumentInput(f);
  if (f.type === 'OTHER' && !d.title) return 'title';
  if (!d.issuer && !d.number && !d.phone && fileCount === 0) return 'empty';
  if (d.phone && !phoneToCall(d.phone)) return 'phone';
  if (d.validFrom && d.validUntil && d.validUntil < d.validFrom) return 'dates';
  if (f.audience === 'SOME' && f.sharedWithIds.length === 0) return 'people';
  return null;
}

export const toDocumentInput = (f: DocumentFormState): PrivateDocumentInput => ({
  type: f.type,
  title: f.title.trim() || null,
  issuer: f.issuer.trim() || null,
  number: f.number.trim() || null,
  phone: f.phone.trim() || null,
  validFrom: f.validFrom || null,
  validUntil: f.validUntil || null,
  notes: f.notes.trim() || null,
  sharedWithAll: f.audience === 'ALL',
  // People picked before switching back to "Only me" must not be shared with.
  sharedWithIds: f.audience === 'SOME' ? f.sharedWithIds : [],
});

/** The same choice of who sees it: people picked before going back to Everyone don't count. */
const sameSharing = (a: Sharing, b: Sharing) =>
  a.audience === b.audience &&
  (a.audience !== 'SOME' ||
    [...a.sharedWithIds].sort().join() === [...b.sharedWithIds].sort().join());

/** `f` with each field that `keep` doesn't hold for taken from `other`; who sees it is one field. */
function takeFrom(
  f: DocumentFormState,
  other: DocumentFormState,
  keep: (same: (a: DocumentFormState, b: DocumentFormState) => boolean) => boolean,
): DocumentFormState {
  const { audience, sharedWithIds } = other;
  /** As it is stored. */
  const text = (v: DocumentFormState[keyof DocumentFormState]) => (v ? String(v).trim() : '');
  const next = keep(sameSharing) ? { ...f } : { ...f, audience, sharedWithIds };
  const take = <K extends keyof DocumentFormState>(k: K) => {
    if (!keep((a, b) => text(a[k]) === text(b[k]))) next[k] = other[k];
  };
  for (const k of Object.keys(f) as (keyof DocumentFormState)[])
    if (k !== 'audience' && k !== 'sharedWithIds') take(k);
  return next;
}

/** The form over what is stored now: what was changed in it stays, the rest is taken from there. */
export const onTopOf = (
  f: DocumentFormState,
  from: DocumentFormState,
  latest: DocumentFormState,
): DocumentFormState => takeFrom(f, latest, (same) => !same(f, from));

/** Who a document is shared with, as the form keeps it. */
export type Sharing = Pick<DocumentFormState, 'audience' | 'sharedWithIds'>;

const sharingOf = (d: Pick<DocumentLike, 'sharedWithAll' | 'sharedWith'>): Sharing => ({
  audience: audienceOf(d),
  sharedWithIds: d.sharedWith.map((u) => u.id),
});

/**
 * Only what changed in the form since `from`: the document may have changed on another device since
 * the form opened, and saving a new number there must never share it again.
 */
export function changedInput(f: TypedForm, from: DocumentFormState): PrivateDocumentInput {
  const now = toDocumentInput(f);
  const { sharedWithAll, sharedWithIds, ...details } = now;
  const was = toDocumentInput(from);
  const changed = Object.entries(details).filter(([k, v]) => v !== was[k as keyof typeof details]);
  const people = (ids?: readonly (string | number)[] | null) => [...(ids ?? [])].sort().join();
  const sameSharing =
    sharedWithAll === was.sharedWithAll && people(sharedWithIds) === people(was.sharedWithIds);
  return {
    ...Object.fromEntries(changed),
    ...(!sameSharing && { sharedWithAll, sharedWithIds }),
  };
}

/** An id for a new document, made here so that saving it twice can't add it twice. */
export const newDocumentId = (): string =>
  globalThis.crypto?.randomUUID?.() ??
  // Not a secret, only unique: the app's engine has no crypto.
  'xxxxxxxx-xxxx-4xxx-axxx-xxxxxxxxxxxx'.replace(/x/g, () =>
    Math.floor(Math.random() * 16).toString(16),
  );

/** The details whose meaning goes with the type: an insurer is not an issuing country. */
const TYPED_FIELDS = ['issuer', 'number', 'phone'] as const;
type TypedField = (typeof TYPED_FIELDS)[number];
/** What was typed under each type chosen before, to put back when it is chosen again. */
export type SetAside = Partial<Record<PrivateDocumentType, Pick<DocumentFormState, TypedField>>>;

/** A passport and a licence come from the same kind of issuer; nothing else means the same. */
const ISSUED_BY_COUNTRY: PrivateDocumentType[] = ['PASSPORT', 'DRIVING_LICENCE'];
const meansTheSame = (field: TypedField, a: PrivateDocumentType, b: PrivateDocumentType) =>
  field === 'issuer' && ISSUED_BY_COUNTRY.includes(a) && ISSUED_BY_COUNTRY.includes(b);

/** Chooses another type: details that would mean something else are set aside, and come back with theirs. */
export function changeType(f: DocumentFormState, type: PrivateDocumentType, aside: SetAside) {
  const from = f.type;
  if (!from || from === type) return { form: { ...f, type }, aside };
  const form = { ...f, type };
  const left = { issuer: '', number: '', phone: '' };
  for (const field of TYPED_FIELDS) {
    if (meansTheSame(field, from, type)) continue;
    left[field] = f[field];
    form[field] = aside[type]?.[field] ?? '';
  }
  return { form, aside: { ...aside, [from]: left } };
}

/** What Save would leave out, a line per type it was typed under. */
export function setAsideLines(type: PrivateDocumentType | null, aside: SetAside): string[] {
  const t = messagesFor().documents;
  return DOCUMENT_TYPE_ORDER.filter((other) => other !== type).flatMap((other) => {
    const words = t.types[other];
    const fields = TYPED_FIELDS.filter((x) => aside[other]?.[x].trim()).map((x) => words[x]);
    return fields.length ? [t.setAside(fields.join(', '), words.name)] : [];
  });
}

/** What to say once it is saved: who sees it now, when that is new. */
export function savedText(
  before: Pick<DocumentLike, 'sharedWithAll' | 'sharedWith'> | undefined,
  f: Sharing,
  people: { id: string; name: string }[],
): string {
  const t = messagesFor().documents;
  const ids = f.audience === 'SOME' ? f.sharedWithIds : [];
  const same =
    before &&
    audienceOf(before) === f.audience &&
    before.sharedWith.length === ids.length &&
    before.sharedWith.every((u) => ids.includes(u.id));
  if (same) return t.updated;
  const words = before ? t.savedFor : t.addedFor;
  if (f.audience !== 'SOME') return words[f.audience];
  const names = people.filter((u) => ids.includes(u.id)).map((u) => u.name);
  return words.SOME(names.join(', '));
}

/** What it is: "Travel insurance", "Passport or ID · Maya", or for an other document just its name. */
export function documentName(d: Pick<DocumentLike, 'type' | 'title'>): string {
  const type = messagesFor().documents.types[d.type].name;
  if (!d.title) return type;
  return d.type === 'OTHER' ? d.title : `${type} · ${d.title}`;
}

/** Its name in the list: two policies with no name of their own are told apart by who issued them. */
export function listName<D extends Pick<DocumentLike, 'type' | 'title' | 'issuer'>>(
  d: D,
  documents: readonly D[],
): { name: string; hasIssuer: boolean } {
  const twin = documents.some((x) => x !== d && x.type === d.type && !x.title);
  const hasIssuer = !d.title && !!d.issuer && twin;
  return { name: documentName(hasIssuer ? { ...d, title: d.issuer } : d), hasIssuer };
}

/** What the delete question says: which document, and how much goes with it. */
export function deleteQuestion(
  d: Pick<DocumentLike, 'type' | 'title' | 'issuer' | 'number' | 'sharedWithAll' | 'sharedWith'> & {
    files: readonly unknown[];
  },
): { title: string; body: string } {
  const t = messagesFor().documents;
  // Its number tells it from another passport of the same country.
  const which = [d.issuer, d.number].filter(Boolean).join(', ');
  const gone = d.files.length ? t.deleteWithFiles(t.fileCount(d.files.length)) : t.deleteDetails;
  return {
    title: t.deleteTitle(documentName(d)),
    body: [which, audienceOf(d) === 'ME' ? gone : `${gone} ${t.deleteShared}`]
      .filter(Boolean)
      .join('\n'),
  };
}

/** With its year: a policy can run for one. */
const fullDate = (iso: string) =>
  new Intl.DateTimeFormat(intlLocale(), {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(iso));

/** "Mar 1, 2027 – Mar 9, 2027", "Until Mar 9, 2027", "From Mar 1, 2027", or null without dates. */
export function validityText(d: Pick<DocumentLike, 'validFrom' | 'validUntil'>): string | null {
  const t = messagesFor().documents;
  if (d.validFrom && d.validFrom === d.validUntil) return fullDate(d.validFrom);
  if (d.validFrom && d.validUntil) return `${fullDate(d.validFrom)} – ${fullDate(d.validUntil)}`;
  if (d.validUntil) return t.until(fullDate(d.validUntil));
  return d.validFrom ? t.from(fullDate(d.validFrom)) : null;
}

interface TripDates {
  startDate: string;
  endDate: string;
}

/**
 * Why its dates don't cover the trip: "Expired Dec 1, 2026", "Ends Dec 28, 2026, before the trip
 * does", "Starts Dec 28, 2026, after the trip does", or both in one. Null when they do, and for a late start that
 * has come; once the trip is over, one that lasted it says nothing more.
 */
export function validityWarning(
  d: Pick<DocumentLike, 'validFrom' | 'validUntil'>,
  trip: TripDates,
  today: string,
): string | null {
  const t = messagesFor().documents;
  const from = d.validFrom?.slice(0, 10);
  const until = d.validUntil?.slice(0, 10);
  const tripEnd = trip.endDate.slice(0, 10);
  const late = !!from && from > today && from > trip.startDate.slice(0, 10);
  if (until && until < tripEnd) {
    if (until < today) return t.expired(fullDate(until));
    return late
      ? t.onlyPart(from === until ? fullDate(from) : `${fullDate(from)} – ${fullDate(until)}`)
      : t.endsEarly(fullDate(until));
  }
  return late && today <= tripEnd ? t.startsLate(fullDate(from)) : null;
}

type Policy = Pick<DocumentLike, 'isMine' | 'validFrom' | 'validUntil'> & {
  type: PrivateDocumentType | null;
  /** Left out for the viewer's own that is being typed. */
  owner?: { id: string | number };
};

/** One person's policies that together leave no day of the trip, or of what is left of it, uncovered. */
function coveredTogether(
  policy: Policy,
  documents: readonly Policy[],
  trip: TripDates,
  today: string,
) {
  const start = trip.startDate.slice(0, 10);
  const end = trip.endDate.slice(0, 10);
  const from = (d: Policy) => d.validFrom?.slice(0, 10) ?? '';
  // One without an end says nothing about how long it lasts, so it can't vouch for another.
  const until = (d: Policy) => d.validUntil?.slice(0, 10) ?? '';
  const during = (d: Policy) => from(d) <= end && until(d) >= start;
  if (policy.type !== 'INSURANCE' || !during(policy)) return false;
  /** The first day not covered yet. */
  let day = today > start && today <= end ? today : start;
  for (const d of documents
    .filter((d) => d.type === 'INSURANCE' && d.isMine === policy.isMine && during(d))
    .filter((d) => d.isMine || d.owner?.id === policy.owner?.id)
    .sort((a, b) => from(a).localeCompare(from(b)))) {
    if (from(d) > day) return false;
    if (until(d) >= end) return true;
    if (until(d) >= day) day = nextDay(until(d));
  }
  return false;
}

function nextDay(date: string) {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** `validityWarning`, but not for one of several policies in a row that cover the trip together. */
export const documentWarning = (
  d: Policy,
  documents: readonly Policy[],
  trip: TripDates,
  today: string,
): string | null => {
  const why = validityWarning(d, trip, today);
  return why && coveredTogether(d, documents, trip, today) ? null : why;
};

/** `documentWarning` for the viewer's own document as it is being typed, beside those already there. */
export function typedWarning(
  f: DocumentFormState,
  documents: readonly (Policy & { id: string | number })[],
  savedId: string | null,
  trip: TripDates,
  today: string,
): string | null {
  const typed = { ...f, isMine: true };
  return documentWarning(typed, [...documents.filter((d) => d.id !== savedId), typed], trip, today);
}

/** Some countries let nobody in whose passport ends within this long of the trip. */
const PASSPORT_MONTHS = 6;

/** A passport that lasts the trip but not long after it: worth checking, so said more quietly. */
export function endsSoonAfter(
  d: Pick<DocumentLike, 'validUntil'> & { type: PrivateDocumentType | null },
  trip: TripDates,
  today: string,
): boolean {
  const until = d.validUntil?.slice(0, 10);
  const tripEnd = trip.endDate.slice(0, 10);
  if (d.type !== 'PASSPORT' || !until || until < tripEnd || today > tripEnd) return false;
  const enough = new Date(tripEnd);
  const day = enough.getUTCDate();
  enough.setUTCMonth(enough.getUTCMonth() + PASSPORT_MONTHS);
  // From Aug 31 that is the end of February, not March.
  if (enough.getUTCDate() !== day) enough.setUTCDate(0);
  return until < enough.toISOString().slice(0, 10);
}

/** The folded list's warning, in parts: which document and why, or how many when there are more. */
export function foldedWarning(
  documents: readonly DocumentLike[],
  trip: TripDates,
  today: string,
): string[] | null {
  const short = documents.flatMap((d) => {
    const why = documentWarning(d, documents, trip, today);
    return why ? [[documentName(d), ...(d.isMine ? [] : [audienceText(d)]), why]] : [];
  });
  return short.length > 1 ? [messagesFor().documents.shortCount(short.length)] : (short[0] ?? null);
}

/** A long list on a wide screen starts with this many, so the bookings stay on the first screen. */
const FIRST_DOCUMENTS = 4;

/**
 * The ids to start a long list with: all with a warning or new, then passports to check, then the
 * first ones. Never hides just one.
 */
export function firstDocuments<
  D extends Policy & Pick<DocumentLike, 'type'> & { id: string; isNew?: boolean },
>(documents: readonly D[], trip: TripDates, today: string): Set<string> {
  const alwaysShown = documents.filter(
    (d) => d.isNew || documentWarning(d, documents, trip, today),
  );
  const toCheck = documents.filter((d) => endsSoonAfter(d, trip, today));
  const count = Math.max(FIRST_DOCUMENTS, alwaysShown.length);
  const ids = [...new Set([...alwaysShown, ...toCheck, ...documents].map((d) => d.id))];
  return new Set(documents.length <= count + 1 ? ids : ids.slice(0, count));
}

/** The insurance to offer during the trip: the viewer's own before a shared one, valid today. */
export function insuranceToday<
  D extends Pick<DocumentLike, 'type' | 'isMine' | 'phone' | 'validFrom' | 'validUntil'>,
>(documents: readonly D[], today: string): D | null {
  const rank = (d: D) => (d.isMine ? 0 : 2) + (phoneToCall(d.phone) ? 0 : 1);
  return (
    documents
      .filter(
        (d) =>
          d.type === 'INSURANCE' &&
          (!d.validFrom || d.validFrom.slice(0, 10) <= today) &&
          (!d.validUntil || d.validUntil.slice(0, 10) >= today),
      )
      .sort((a, b) => rank(a) - rank(b))[0] ?? null
  );
}

/**
 * The insurance the Overview shows until the trip is over, and what is wrong with it. During the trip
 * that is the one to call today, else the viewer's own that doesn't cover today: no row at all would
 * look like never having added one. Before it, only the viewer's own with a gap, unless another
 * of their own, or several in a row, cover the whole trip (someone else's may not cover them). `tel` is null when there is
 * nobody to call.
 */
export function insuranceForOverview<D extends Policy & Pick<DocumentLike, 'type' | 'phone'>>(
  documents: readonly D[],
  trip: TripDates,
  today: string,
): { document: D; warnings: string[]; tel: ReturnType<typeof phoneToCall> } | null {
  if (today > trip.endDate.slice(0, 10)) return null;
  const during = today >= trip.startDate.slice(0, 10);
  const valid = during ? insuranceToday(documents, today) : null;
  const why = (d: D) => documentWarning(d, documents, trip, today);
  const mine = documents.filter((d) => d.type === 'INSURANCE' && d.isMine);
  if (!valid && mine.some((d) => !why(d))) return null;
  const document =
    valid ??
    mine
      .filter(why)
      .sort((a, b) => (b.validUntil ?? '9999').localeCompare(a.validUntil ?? '9999'))[0];
  if (!document) return null;
  const tel = valid ? phoneToCall(valid.phone) : null;
  const warnings = [
    why(document),
    tel && lacksCountryCode(document.phone) ? messagesFor().documents.mayNotCall : null,
  ].filter((line) => line !== null);
  return { document, warnings, tel };
}

/**
 * The days of the trip still ahead that a document leaves out, as text, or null: "Jan 1, 2027",
 * "Dec 27, 2026 – Dec 29, 2026". Someone's policies in a row count together.
 */
function uncoveredDays(
  d: Policy,
  documents: readonly Policy[],
  trip: TripDates,
  today: string,
): { text: string; count: number } | null {
  const end = trip.endDate.slice(0, 10);
  const start = trip.startDate.slice(0, 10);
  const same = documents.filter(
    (x) =>
      x === d ||
      (x.type === 'INSURANCE' &&
        x.isMine === d.isMine &&
        (d.isMine || x.owner?.id === d.owner?.id)),
  );
  const covers = (x: Policy, day: string) =>
    (!x.validFrom || x.validFrom.slice(0, 10) <= day) &&
    // One without an end can't vouch for another.
    (x.validUntil ? x.validUntil.slice(0, 10) >= day : x === d);
  const spans: [string, string][] = [];
  let count = 0;
  for (let day = today > start ? today : start; day <= end; day = nextDay(day)) {
    if (same.some((x) => covers(x, day))) continue;
    count++;
    const last = spans.at(-1);
    if (last && nextDay(last[1]) === day) last[1] = day;
    else spans.push([day, day]);
  }
  if (!count) return null;
  const text = spans
    .map(([a, b]) => (a === b ? fullDate(a) : `${fullDate(a)} – ${fullDate(b)}`))
    .join(', ');
  return { text, count };
}

/** What to do about a document that doesn't cover the trip, for its owner; null when it does. */
export function nextStep(
  d: Policy,
  documents: readonly Policy[],
  trip: TripDates,
  today: string,
): string | null {
  if (!d.isMine || today > trip.endDate.slice(0, 10)) return null;
  if (!documentWarning(d, documents, trip, today)) return null;
  const t = messagesFor().documents.nextStep;
  if (d.type !== 'INSURANCE') return t.renew;
  const days = uncoveredDays(d, documents, trip, today);
  return days && t.insurance(days.text, days.count);
}

/** Who sees it, in a few words: "Only you", "You and 2 others", "Shared by Maya". */
export function audienceText(d: DocumentLike): string {
  const t = messagesFor().documents;
  if (!d.isMine) return t.sharedBy(d.owner.name);
  const audience = audienceOf(d);
  if (audience === 'ALL') return t.everyone;
  return audience === 'SOME' ? t.sharedCount(d.sharedWith.length) : t.onlyYou;
}

/** Who sees it on its details: by name, so the owner can check who it reached. */
export function audienceDetails(d: DocumentLike): { label: string; value: string } {
  const t = messagesFor().documents;
  if (!d.isMine) return { label: t.sharedByLabel, value: d.owner.name };
  const names = [t.you, ...d.sharedWith.map((u) => u.name)].join(', ');
  return { label: t.whoSees, value: audienceOf(d) === 'SOME' ? names : audienceText(d) };
}

const digitCount = (text: string) => text.replace(/\D/g, '').length;
/** A phone number has at least this many digits; fewer is a short one, like 112. */
const FULL_NUMBER = 7;

/**
 * The phone number in the text, as written and as a dialler takes it, or null when there is none.
 * With several it is the first with a country code, since people call from abroad, else the first: two numbers are never joined into one, nor opening hours to a number, and "+1 800 FLOWERS"
 * isn't cut to a number that calls someone else.
 */
export function phoneToCall(
  phone: string | null | undefined,
): { number: string; href: string } | null {
  const text = phone ?? '';
  let first: { number: string; href: string } | null = null;
  let fax: { number: string; href: string } | null = null;
  for (const { 0: run, index } of text.matchAll(
    /\(?[+*#]*\d(?:\)|[*#]|[\s.\u2010-\u2015-]*\(?\d)*/gu,
  )) {
    let number = run;
    const rest = text.slice(index + run.length);
    // "… 0143 (24h)", "… 0143 (2)": brackets after a whole number aren't part of it.
    const bracket = number.lastIndexOf('(');
    if (bracket > 0 && digitCount(number.slice(0, bracket)) >= FULL_NUMBER)
      number = number.slice(0, bracket).trimEnd();
    // "… 0143 24/7", "… 0143 24h": the hours.
    else if (/^(\p{L}|\/\d)/u.test(rest)) {
      const before = number.replace(/\s+\d{1,2}$/, '');
      if (digitCount(before) >= FULL_NUMBER) number = before;
    }
    // "112 911": two short ones.
    if (digitCount(number) < FULL_NUMBER)
      number = /^\S*\d{3,}\S*(?=\s)/.exec(number)?.[0] ?? number;
    if (!number.includes('(')) number = number.replace(/\)$/, '');
    const digits = digitCount(number);
    const beforeWord = /^[\s.(\u2010-\u2015-]*\p{L}/u.test(rest);
    if (digits < (beforeWord ? FULL_NUMBER : 3) || digits > 15) continue;
    // The (0) of "+44 (0)20 …" is only dialled inside the country.
    const abroad = /^\(?(\+|00)/.test(number);
    const dialled = abroad ? number.replace('(0)', '') : number;
    const found = {
      number,
      href: `tel:${dialled.replace(/[^\d+*#]/g, '').replace(/#/g, '%23')}`,
    };
    if (/(fax|פקס)[^\p{L}\d]*$/iu.test(text.slice(0, index))) fax ??= found;
    // Not "00-17" of the opening hours.
    else if (abroad && digits >= FULL_NUMBER) return found;
    else first ??= found;
  }
  return first ?? fax;
}

/** A number that may not work from abroad; a short one (112, *2407) never has a country code. */
export const lacksCountryCode = (phone: string | null | undefined): boolean =>
  /^tel:(?!00)\d{7,}$/.test(phoneToCall(phone)?.href ?? '');

export interface RefusedFile {
  name: string;
  why: string;
}

/** Splits files as they are picked: the ones to add, and why each of the others can't be stored. */
export function acceptFiles<F extends { name: string; size?: number | null }>(
  files: readonly F[],
  mimeOf: (file: F) => string,
  already: readonly { name: string; size?: number | null }[] = [],
): { accepted: F[]; refused: RefusedFile[] } {
  const accepted: F[] = [];
  const refused: RefusedFile[] = [];
  for (const file of files) {
    const twice = [...already, ...accepted].some(
      (x) => x.name === file.name && x.size === file.size,
    );
    const why = twice
      ? messagesFor().documents.alreadyAttached
      : fileProblem(file.name, mimeOf(file), file.size);
    if (why) refused.push({ name: file.name, why });
    else accepted.push(file);
  }
  return { accepted, refused };
}

/** What the start of a file of each kind looks like; an email can start in many ways. */
const FILE_STARTS: [ending: RegExp, starts: number[]][] = [
  [/\.pdf$/i, [0x25, 0x50, 0x44, 0x46, 0x2d]],
  [/\.png$/i, [0x89, 0x50, 0x4e, 0x47]],
  [/\.jpe?g$/i, [0xff, 0xd8, 0xff]],
];

/** A file whose contents aren't what its name says, which the server would refuse after the save. */
export async function looksDamaged(file: File): Promise<boolean> {
  if (!FILE_STARTS.some(([ending]) => ending.test(file.name))) return false;
  try {
    const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    // A photo renamed to another photo's ending still opens.
    return !FILE_STARTS.some(([, start]) => start.every((byte, i) => head[i] === byte));
  } catch {
    return false; // the server says it
  }
}

/** The document was deleted while its files were being added. */
export class DocumentGone extends Error {}

/** Its message is in words for the person. */
export class ToldError extends Error {}

/** The server won't store this file, however often it is sent: damaged, too large, one too many. */
export class FileRefused extends ToldError {}
/** Whether an answer to an upload means that. */
export const refusesFile = (status: number) => [400, 413, 415].includes(status);

/** Nothing came back in time, so nobody knows whether it was done. */
export class NoAnswer extends ToldError {
  constructor() {
    super(messagesFor().documents.noAnswer);
  }
}

/** Saving or deleting found the document already deleted, on another device or by an earlier try. */
export const isGone = (err: unknown) =>
  err instanceof DocumentGone || codeFromError(err) === 'NOT_FOUND';

/** How long a save or a delete waits for its answer. Trying again is safe: neither is done twice. */
const ANSWER_MS = 20_000;

/** After this long it says that the connection is slow. */
export const SLOW_MS = 6_000;
/** A file gets longer: at least this many bytes a second, on a poor connection. */
const UPLOAD_SPEED = 50_000;
/** Reading a long PDF, and the AI above all, takes a while. */
const READ_MS = 90_000;

/**
 * Gives up on an answer that doesn't come, so nobody is left waiting without a way out. `onLate`
 * hears when it was done after all.
 */
export function answered<T>(work: Promise<T>, onLate?: () => void, ms = ANSWER_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new NoAnswer());
      if (onLate) work.then(onLate, () => undefined);
    }, ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

/** One id per file, so sending it again after a lost answer can't store it twice. */
const uploadIds = new WeakMap<object, string>();
export function uploadId(file: object): string {
  const id = uploadIds.get(file) ?? newDocumentId();
  uploadIds.set(file, id);
  return id;
}
/** The id of a file that was sent, whether or not it was stored; none for one never sent. */
export const sentAs = (file: object): string | undefined => uploadIds.get(file);

/** One stopped, or without an answer, may be stored after all: removing it deletes it there too. */
export async function removeSent(
  file: object,
  deleteFile: (id: string) => Promise<unknown>,
): Promise<string | null> {
  const id = sentAs(file);
  if (!id) return null;
  try {
    await answered(deleteFile(id));
    return null;
  } catch (err) {
    return isGone(err) ? null : id;
  }
}

/** The numbers in a phone text, each left to right: Hebrew around them would turn them about. */
export const isolateNumbers = (text: string): string =>
  text.replace(/[+*#(]*\d[\d\s().*#/-]*\d/g, '\u2066$&\u2069');

/**
 * What another device changed since the form opened that this form is about to overwrite, in words.
 * Fields only one side changed are kept without asking.
 */
export function changedElsewhere(
  f: TypedForm,
  from: DocumentFormState,
  latest: DocumentLike,
): string[] {
  const t = messagesFor().documents;
  const words = t.types[f.type];
  const names: Record<string, string> = {
    type: t.whatIsIt,
    title: t.documentTitle,
    issuer: words.issuer,
    number: words.number,
    phone: words.phone,
    validFrom: t.validFrom,
    validUntil: t.validUntil,
    notes: t.notes,
    sharedWithAll: t.whoSees,
    sharedWithIds: t.whoSees,
  };
  const text = (v: unknown) => (Array.isArray(v) ? [...v].sort().join() : v);
  const was = toDocumentInput(from);
  const now = toDocumentInput(documentFormFrom(latest));
  const fields = Object.entries(changedInput(f, from)).filter(([k, mine]) => {
    const key = k as keyof PrivateDocumentInput;
    return text(now[key]) !== text(was[key]) && text(now[key]) !== text(mine);
  });
  return [...new Set(fields.map(([k]) => names[k]!))];
}

/** A look at what is stored before saving over it; without an answer it saves anyway. */
const CHECK_MS = 5_000;

/**
 * Before saving over a stored document: the form on top of what another device made of it meanwhile,
 * and the `fields` both changed, which are asked about once. Null when it couldn't be looked up.
 */
export async function checkElsewhere(q: {
  form: TypedForm;
  from: DocumentFormState;
  /** What a try without an answer sent: where it was stored, no other device changed it. */
  sent: DocumentFormState | null;
  fetchStored: () => Promise<DocumentLike | undefined>;
}): Promise<{ form: DocumentFormState; from: DocumentFormState; fields: string[] } | null> {
  const found = await answered(q.fetchStored(), undefined, CHECK_MS).catch(() => undefined);
  if (!found) return null;
  const stored = documentFormFrom(found);
  const { sent } = q;
  const from = sent ? takeFrom(q.from, stored, (same) => !same(stored, sent)) : q.from;
  const fields = changedElsewhere(q.form, from, found);
  const form = onTopOf(q.form, from, stored);
  const changed = Object.keys(changedInput({ ...form, type: q.form.type }, stored)).length > 0;
  // The same object while nothing in it differs, so it doesn't count as typed.
  return { form: changed ? form : stored, from: stored, fields };
}

export const documentFilesPath = (documentId: string) => `/api/documents/${documentId}/files`;

/** Adds a file to a saved document; returns the stored file's id. */
export async function uploadDocumentFile(
  documentId: string,
  file: File,
  signal?: AbortSignal,
): Promise<string> {
  const t = messagesFor().bookingText;
  if (file.size > MAX_UPLOAD_BYTES) throw new FileRefused(t.tooBig);
  const body = new FormData();
  body.append('id', uploadId(file));
  body.append('file', file);
  const res = await fetch(documentFilesPath(documentId), {
    method: 'POST',
    body,
    credentials: 'include',
    headers: { 'accept-language': getLocale() },
    signal,
  });
  const json = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
  if (res.status === 404) throw new DocumentGone();
  if (refusesFile(res.status)) throw new FileRefused(json.error ?? t.uploadFailed);
  if (!res.ok || !json.id) throw new Error(json.error ?? t.uploadFailed);
  return json.id;
}

/** What the server read in a file (POST …/documents/read). */
export interface DocumentReading extends Record<ReadField, string | null> {
  toCheck: ReadField[];
  canAskAi: boolean;
  tooLargeForAi: boolean;
}
const READ_FIELDS = ['issuer', 'number', 'phone', 'validFrom', 'validUntil'] as const;
export type ReadField = (typeof READ_FIELDS)[number];

/** Only insurance is read; the other types' files are stored and nothing else. */
export const canFillIn = (type: PrivateDocumentType | null) => type === 'INSURANCE';

/**
 * Fills the form's empty fields from a file; what the person typed always stays. `before` is what an
 * earlier reading put there: the AI may correct it while the person hasn't changed it.
 */
export function fillIn(
  form: DocumentFormState,
  read: DocumentReading,
  before: Partial<Record<ReadField, string>> = {},
) {
  const filled = READ_FIELDS.filter(
    (f) => read[f] && read[f] !== form[f] && (!form[f].trim() || form[f] === before[f]),
  );
  const next = { ...form };
  for (const f of filled) next[f] = read[f]!;
  return {
    form: next,
    filled,
    values: { ...before, ...Object.fromEntries(filled.map((f) => [f, next[f]])) } as typeof before,
    toCheck: filled.filter((f) => read.toCheck.includes(f)),
    missing: READ_FIELDS.filter((f) => !next[f].trim()),
  };
}

/** What reading a file did, a sentence to a line. */
export function fillSummary(
  r: Pick<ReturnType<typeof fillIn>, 'filled' | 'toCheck' | 'missing'>,
): string[] {
  const t = messagesFor().documents;
  const words = t.types.INSURANCE;
  const names: Record<ReadField, string> = {
    issuer: words.issuer,
    number: words.number,
    phone: words.phone,
    validFrom: t.validFrom,
    validUntil: t.validUntil,
  };
  const list = (fields: ReadField[]) => fields.map((f) => names[f]).join(', ');
  return [
    r.filled.length ? t.fill.filled(list(r.filled)) : !r.missing.length && t.fill.nothingNew,
    r.toCheck.length > 0 && t.fill.check(list(r.toCheck)),
    r.missing.length > 0 && t.fill.missing(list(r.missing)),
  ].filter((line) => line !== false);
}

/** A file whose details were asked for, and what came of it. */
export interface Fill<F> {
  /** The row it is shown under: a saved file's id or the file being added. */
  row: string | F;
  name: string;
  status: 'reading' | 'done' | 'failed';
  lines: string[];
  /** Some details are missing or in doubt, and the AI could look for them. */
  offerAi: boolean;
  /** What reading this file put in the form. */
  values: Partial<Record<ReadField, string>>;
  marks: FieldMarks;
}

/** What to say beside a field after a file was read, while it still holds what the reading left. */
type FieldMark = 'read' | 'check' | 'missing';
export type FieldMarks = Partial<Record<ReadField, { mark: FieldMark; value: string }>>;

export function fieldMark(
  marks: FieldMarks,
  form: DocumentFormState,
  field: ReadField,
): FieldMark | null {
  const left = marks[field];
  return left && left.value === form[field] ? left.mark : null;
}

/** The marks after a reading: what an earlier file filled in keeps its own. */
function marksAfter(
  before: FieldMarks,
  form: DocumentFormState,
  read: DocumentReading,
  r: Pick<ReturnType<typeof fillIn>, 'values' | 'missing'>,
): FieldMarks {
  const marks = { ...before };
  for (const f of READ_FIELDS)
    if (r.missing.includes(f)) marks[f] = { mark: 'missing', value: form[f] };
    else if (read[f] && read[f] === form[f] && r.values[f] === form[f])
      marks[f] = { mark: read.toCheck.includes(f) ? 'check' : 'read', value: form[f] };
  return marks;
}

interface FillRequest<F> extends Pick<Fill<F>, 'row' | 'name' | 'values' | 'marks'> {
  /** The person agreed to send this file to the AI. */
  ai: boolean;
  read: (source: F | { fileId: string }, ai: boolean) => Promise<DocumentReading>;
  /** The form as it is once the answer comes: what is typed meanwhile counts as typed. */
  current: () => DocumentFormState;
  /** Is this file still waited for? It can be removed meanwhile. */
  wanted: () => boolean;
  onForm: (form: DocumentFormState) => void;
  onFill: (fill: Fill<F>) => void;
  messageFrom: (err: unknown, fallback: string) => string;
}

/** Reads a file and fills the form in from it, telling the form each step. */
export async function fillFromFile<F>(q: FillRequest<F>): Promise<void> {
  const { row, name, ai } = q;
  const base = { row, name, values: q.values, marks: q.marks };
  q.onFill({ ...base, status: 'reading', lines: [], offerAi: false });
  try {
    const read = await answered(
      q.read(typeof row === 'string' ? { fileId: row } : row, ai),
      undefined,
      READ_MS,
    );
    if (!q.wanted()) return;
    const { form, values, ...result } = fillIn(q.current(), read, ai ? q.values : {});
    q.onForm(form);
    const marks = marksAfter(q.marks, form, read, { ...result, values });
    const wanting = !ai && result.missing.length + result.toCheck.length > 0;
    const lines = fillSummary(result);
    if (wanting && read.tooLargeForAi) lines.push(messagesFor().documents.fill.tooLargeForAi);
    q.onFill({ ...base, status: 'done', lines, offerAi: wanting && read.canAskAi, values, marks });
  } catch (err) {
    if (!q.wanted()) return;
    const why = q.messageFrom(err, messagesFor().documents.fill.failed);
    // The AI is asked again only after agreeing again.
    q.onFill({ ...base, status: 'failed', lines: [why], offerAi: ai });
  }
}

export const documentReadPath = (tripId: string) => `/api/trips/${tripId}/documents/read`;

/** What goes with the file: its type, and that the person agreed to the AI. */
export const documentReadFields = (ai: boolean): Record<string, string> => ({
  type: 'INSURANCE',
  ...(ai ? { ai: 'yes' } : {}),
});

/**
 * Reads the details in a file: one being added, or a saved one by its id. `ai` only after the
 * person agreed to send that file.
 */
export async function readDocumentFile(
  tripId: string,
  source: File | { fileId: string },
  ai: boolean,
): Promise<DocumentReading> {
  const t = messagesFor();
  const body = new FormData();
  for (const [name, value] of Object.entries(documentReadFields(ai))) body.append(name, value);
  if (source instanceof File) {
    if (source.size > MAX_UPLOAD_BYTES) throw new Error(t.bookingText.tooBig);
    body.append('file', source);
  } else body.append('fileId', source.fileId);
  const res = await fetch(documentReadPath(tripId), {
    method: 'POST',
    body,
    credentials: 'include',
    headers: { 'accept-language': getLocale() },
  });
  const json = (await res.json().catch(() => null)) as
    (DocumentReading & { error?: string }) | null;
  if (!res.ok || !json) throw new Error(json?.error ?? t.documents.fill.failed);
  return json;
}

type Stored = Pick<DocumentLike, 'sharedWithAll' | 'sharedWith'> & { id: string };

/** Saving the form: what to save, how each client sends it, and what the form hears about it. */
interface DocumentSave<F extends { name: string; size?: number | null }> {
  /** Null for a document that isn't saved yet. */
  id: string | null;
  form: TypedForm;
  /** The form as it was opened or last stored: only what differs is sent. */
  from: DocumentFormState;
  /** An earlier try stored the form as it is, so only files are left. */
  stored: boolean;
  /** Files to delete, by id, and files to upload. */
  removed: string[];
  added: F[];
  create: (input: PrivateDocumentInput) => Promise<Stored>;
  update: (id: string, input: PrivateDocumentInput) => Promise<Stored>;
  deleteFile: (id: string) => Promise<unknown>;
  upload: (id: string, file: F, signal: AbortSignal) => Promise<string>;
  /** Stops the file being sent; the details are stored by then. */
  stop: AbortSignal;
  /** A step that seemed to fail was done after all. */
  onLate: () => void;
  /** The server won't take this file, so trying again won't help. */
  onRefused: (file: F) => void;
  /** Called as each part is done, so trying again after a failure repeats none of them. */
  onRemoved: (fileId: string) => void;
  /** With who sees it now, which another device may have changed. */
  onSaved: (id: string, sharing: Sharing) => void;
  onUploaded: (file: F, fileId: string) => void;
  messageFrom: (err: unknown) => string;
}

/**
 * What the form's buttons mean once an earlier try stored its details (`stored`): with nothing typed
 * since, there is nothing to cancel, so it `closes`; `retry` when only a file that failed is left,
 * which closing needn't ask about. `dirty` when closing would lose something.
 */
export function formState(s: {
  stored: boolean;
  typed: boolean;
  removed: number;
  added: number;
  failed: boolean;
}): { closes: boolean; retry: boolean; dirty: boolean } {
  const closes = s.stored && !s.typed && s.removed === 0;
  const retry = closes && s.failed && s.added > 0;
  return { closes, retry, dirty: !retry && (s.typed || s.removed > 0 || s.added > 0) };
}

/**
 * Saves the form one step at a time. Removed files go first: a save that also shares the document
 * must never show them to anyone. Returns who sees it now.
 */
export async function saveDocument<F extends { name: string; size?: number | null }>(
  s: DocumentSave<F>,
): Promise<Sharing> {
  for (const fileId of s.removed) {
    try {
      await answered(s.deleteFile(fileId), s.onLate);
    } catch (err) {
      // Already gone: an earlier try deleted it and its answer was lost.
      if (!isGone(err)) throw err;
    }
    s.onRemoved(fileId);
  }
  let id = s.id;
  let sharing: Sharing = s.form;
  if (!id || !s.stored) {
    const stored = await answered(
      id ? s.update(id, changedInput(s.form, s.from)) : s.create(toDocumentInput(s.form)),
      s.onLate,
    );
    id = stored.id;
    sharing = sharingOf(stored);
    s.onSaved(id, sharing);
  }
  for (const file of s.added) {
    let fileId: string;
    const t = messagesFor().documents;
    // A connection that hangs is let go too: `answered` alone would leave it sending.
    const sending = new AbortController();
    const stopped = new Promise<never>((_resolve, reject) => {
      const stop = () => reject(new ToldError(t.stopped));
      if (s.stop.aborted) stop();
      else s.stop.addEventListener('abort', stop, { once: true });
    });
    try {
      fileId = await answered(
        Promise.race([s.upload(id, file, sending.signal), stopped]),
        undefined,
        ANSWER_MS + ((file.size ?? 0) / UPLOAD_SPEED) * 1000,
      );
    } catch (err) {
      sending.abort();
      if (isGone(err)) throw err;
      if (err instanceof FileRefused) s.onRefused(file);
      // The details are out already, to everyone they are shared with.
      const shared = sharing.audience !== 'ME' && t.alreadyShared[sharing.audience];
      throw new ToldError(
        [t.fileFailed(file.name, s.messageFrom(err)), shared].filter(Boolean).join(' '),
        { cause: err },
      );
    }
    s.onUploaded(file, fileId);
  }
  return sharing;
}
