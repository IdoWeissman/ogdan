import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { useBlocker } from 'react-router';
import { FileChip } from '../../components/Bits';
import { Button } from '../../components/Button';
import { chipCls } from '../../components/chip';
import { CancelButton, Dialog } from '../../components/Dialog';
import { DateInputField, TextAreaField, TextField } from '../../components/Fields';
import { AlertIcon, CopyIcon, PlusIcon, SparkleIcon, TrashIcon } from '../../components/Icons';
import { Segmented } from '../../components/Segmented';
import { useToast } from '../../components/Toast';
import { ACCEPT, fileSize } from '../../lib/bookings';
import { isDemoAccount } from '../../lib/demo';
import {
  acceptFiles,
  answered,
  isGone,
  showsExtras,
  checkElsewhere,
  looksDamaged,
  removeSent,
  somethingTyped,
  canFillIn,
  changeType,
  copyOf,
  documentName,
  fromOtherTrips,
  documentFormFrom,
  documentProblem,
  endsSoonAfter,
  DOCUMENT_TYPE_ORDER,
  fieldMark,
  fillFromFile,
  lacksCountryCode,
  newDocument,
  readDocumentFile,
  formState,
  newDocumentId,
  saveDocument,
  savedText,
  setAsideLines,
  uploadDocumentFile,
  typedWarning,
  type Audience,
  type DocumentFormState,
  type FieldMarks,
  type Fill,
  type ReadField,
  type RefusedFile,
  type SetAside,
  type TypedForm,
} from '../../lib/documents';
import { messageFromError } from '../../lib/errors';
import { todayIn } from '../../lib/format';
import { useMessages } from '../../lib/language';
import { optionForKey } from '../../lib/rovingKeys';
import { useTrip } from '../../lib/trip';
import { useSlow } from '../../lib/slow';
import { DocumentChip } from './DocumentChip';
import { Parts } from './Parts';
import type { PrivateDocumentType } from '../../gql/graphql';
import {
  CreatePrivateDocumentDocument,
  MyPrivateDocumentsDocument,
  DeletePrivateDocumentFileDocument,
  PrivateDocumentDocument,
  PrivateDocumentsDocument,
  UpdatePrivateDocumentDocument,
  type PrivateDocumentFull,
} from './documentQueries';

type KeptFile = Pick<
  PrivateDocumentFull['files'][number],
  'id' | 'fileName' | 'mimeType' | 'sizeBytes'
>;

/** One function, so that it scrolls when the message appears and not each time the form changes. */
const showIt = (el: HTMLElement | null) => el?.scrollIntoView?.({ block: 'nearest' });

/** Add or edit a private document — rules §2 · 08. Nothing is uploaded before Save, nor a stored file removed, but for one an earlier try sent. */
export function PrivateDocumentForm({
  document: existing,
  type = null,
  atSharing = false,
  onClose,
  onSaved,
  returnFocus,
}: {
  document?: PrivateDocumentFull;
  /** What a new one is, when that is known. */
  type?: PrivateDocumentType | null;
  /** Only who can see it, without the rest of the form. */
  atSharing?: boolean;
  /** With the document's id once something was stored. */
  onClose: (id: string | null) => void;
  /** With its id: a new one when the document was deleted meanwhile. */
  onSaved: (id: string) => void;
  returnFocus: () => HTMLElement | null;
}) {
  const { trip, viewerId } = useTrip();
  const msgs = useMessages();
  const t = msgs.documents;
  const client = useApolloClient();
  const toast = useToast();
  const formId = useId();
  const saveRef = useRef<HTMLButtonElement>(null);
  const attachRef = useRef<HTMLButtonElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const whoSees = useRef<HTMLDivElement>(null);
  const [from, setFrom] = useState(() => (existing ? documentFormFrom(existing) : newDocument()));
  const [f, setForm] = useState<DocumentFormState>(() =>
    type && !from.type ? { ...from, type } : from,
  );
  const [kept, setKept] = useState<KeptFile[]>(existing?.files ?? []);
  const [removed, setRemoved] = useState<string[]>([]);
  const [added, setAdded] = useState<File[]>([]);
  /** Files just picked that can't be stored, and why. */
  const [refused, setRefused] = useState<RefusedFile[]>([]);
  /** The names of those that can, to say so, and how many times files were picked. */
  const [attached, setAttached] = useState<string[]>([]);
  const [picks, setPicks] = useState(0);
  /** Set once the details are saved, so trying a failed file again doesn't add a second document. */
  const [savedId, setSavedId] = useState(existing?.id ?? null);
  const [newId] = useState(newDocumentId);
  /** The details went out in this form, so closing it no longer cancels them. */
  const [detailsSaved, setDetailsSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The details are stored and a file is being sent, which can be stopped. */
  const [sending, setSending] = useState(false);
  const stop = useRef(new AbortController());
  /** What the last save sent, until its answer comes. */
  const sent = useRef<DocumentFormState | null>(null);
  const [fill, setFill] = useState<Fill<File> | null>(null);
  /** Kept when its file is removed: the fields still hold what it said. */
  const [marks, setMarks] = useState<FieldMarks>({});
  const [choosing, setChoosing] = useState(false);
  /** The other trip these details were copied from. */
  const [copiedFrom, setCopiedFrom] = useState<string | null>(null);
  const [askingAi, setAskingAi] = useState(false);
  /** A number half typed isn't a mistake yet. */
  const [typingPhone, setTypingPhone] = useState(false);
  /** Details typed under a type chosen before. */
  const [aside, setAside] = useState<SetAside>({});
  /** As it was when the form opened: a save that fails halfway already changes `existing`. */
  const [before, setBefore] = useState(existing);
  /** The name and notes few need stay out of the way until asked for. */
  const [extras, setExtras] = useState(() => showsExtras(from));
  const extrasRef = useRef<HTMLDivElement>(null);
  const [create] = useMutation(CreatePrivateDocumentDocument);
  const [update] = useMutation(UpdatePrivateDocumentDocument);
  const [deleteFile] = useMutation(DeletePrivateDocumentFileDocument);

  const { closes, retry, dirty } = formState({
    stored: detailsSaved,
    typed: somethingTyped(f, from, aside),
    removed: removed.length,
    added: added.length,
    failed: !!error,
  });
  const words = f.type && t.types[f.type];
  const set = <K extends keyof DocumentFormState>(key: K, value: DocumentFormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));
  const others = trip.members.map((m) => m.user).filter((u) => u.id !== viewerId);
  const stillHere = (ids: string[]) => ids.filter((id) => others.some((u) => u.id === id));
  const picked = stillHere(f.sharedWithIds);
  const email = trip.members.find((m) => m.user.id === viewerId)?.user.email ?? '';
  // Deleted meanwhile, it is added again, with everything in it.
  const sharingOnly = atSharing && !!savedId;
  const nobody = f.audience === 'SOME' && !picked.length;
  const problem = sharingOnly
    ? nobody
      ? 'people'
      : null
    : documentProblem({ ...f, sharedWithIds: picked }, kept.length + added.length);
  // The browser's Back asks like Esc does. While saving it waits: a save that works closes the form,
  // and one that fails then asks. `closing`: the form itself goes back.
  const closing = useRef(false);
  const back = useBlocker(
    ({ historyAction }) =>
      (dirty || saving || choosing || askingAi) && !closing.current && historyAction === 'POP',
  );
  const onTop = choosing || askingAi;
  /** Back was pressed over the dialog on top. */
  const [backOnTop, setBackOnTop] = useState(false);
  const leaving = back.state === 'blocked' && !saving && !onTop ? back : null;
  // Back closes the dialog over the form alone.
  useEffect(() => {
    if (!onTop) return;
    if (back.state === 'blocked')
      queueMicrotask(() => {
        setBackOnTop(true);
        back.reset();
      });
    else if (backOnTop)
      // Only once Back is let go: the form would ask about it for a moment, and take the focus.
      queueMicrotask(() => {
        setBackOnTop(false);
        setChoosing(false);
        setAskingAi(false);
      });
  }, [back, onTop, backOnTop]);
  const today = todayIn(trip.timeZone);
  // The other policies count too: two in a row can cover the trip together.
  const { data: listed } = useQuery(PrivateDocumentsDocument, {
    variables: { id: trip.id },
    fetchPolicy: 'cache-only',
  });
  const warning = typedWarning(f, listed?.trip?.privateDocuments ?? [], savedId, trip, today);
  const soonAfter = endsSoonAfter(f, trip, today);
  const audiences: Audience[] = others.length ? ['ME', 'SOME', 'ALL'] : ['ME', 'ALL'];

  function chooseType(type: PrivateDocumentType) {
    if (type === f.type) return;
    const next = changeType(f, type, aside);
    setForm(next.form);
    setAside(next.aside);
    setRefused([]);
    if (showsExtras(next.form)) setExtras(true);
    // Its answer would go into another type's fields.
    if (!canFillIn(type)) stopFill();
  }

  const reading = fill?.status === 'reading';
  const slow = useSlow(saving || reading);
  // What is typed while a file is read counts as typed.
  const latest = useRef(f);
  useEffect(() => {
    latest.current = f;
  }, [f]);
  /** The reading still waited for: its file may be removed meanwhile. */
  const readingRow = useRef<Fill<File>['row'] | null>(null);

  const result = useRef<HTMLDivElement>(null);
  // What was filled in may be out of sight, once the AI was asked from further down.
  useEffect(() => {
    if (fill && fill.status !== 'reading') result.current?.scrollIntoView?.({ block: 'nearest' });
  }, [fill]);

  /** Straight to who can see it, before the dialog would focus Close. */
  const openedAt = useRef(false);
  const openAtSharing = useCallback(
    (el: HTMLDivElement | null) => {
      whoSees.current = el;
      if (!el || !atSharing || openedAt.current) return;
      openedAt.current = true;
      el.querySelector<HTMLElement>('[role=radio][aria-checked=true]')?.focus();
    },
    [atSharing],
  );

  function stopFill() {
    readingRow.current = null;
    setFill(null);
  }

  function fillFrom(row: Fill<File>['row'], name: string, ai: boolean) {
    readingRow.current = row;
    void fillFromFile<File>({
      row,
      name,
      ai,
      values: fill?.row === row ? fill.values : {},
      marks,
      read: (source, withAi) => readDocumentFile(trip.id, source, withAi),
      current: () => latest.current,
      wanted: () => readingRow.current === row,
      onForm: setForm,
      onFill: (next) => {
        setFill(next);
        setMarks(next.marks);
      },
      messageFrom: messageFromError,
    });
  }

  /** Takes a file being added off the form, and out of the store when an earlier try got it there. */
  function removeAdded(file: File) {
    setAdded((prev) => prev.filter((x) => x !== file));
    void removeSent(file, {
      deleteFile: (id) => deleteFile({ variables: { id } }),
      hold: (id) => setRemoved((prev) => [...prev, id]),
      done: (id) => setRemoved((prev) => prev.filter((x) => x !== id)),
    });
  }

  const refresh = () =>
    client
      .refetchQueries({ include: [PrivateDocumentsDocument, PrivateDocumentDocument] })
      .catch(() => undefined);

  /** Files as they are picked: those that can't be stored are said at once, not after the save. */
  async function attach(files: File[]) {
    const damaged = await Promise.all(files.map(looksDamaged));
    const { accepted, refused: unaccepted } = acceptFiles(
      files.filter((_, i) => !damaged[i]),
      (file) => file.type,
      [...kept.map((x) => ({ name: x.fileName, size: x.sizeBytes })), ...added],
    );
    setAdded((prev) => [...prev, ...accepted]);
    setRefused([
      ...files.filter((_, i) => damaged[i]).map(({ name }) => ({ name, why: t.damaged })),
      ...unaccepted,
    ]);
    setPicks((n) => n + 1);
    setAttached(accepted.map((file) => file.name));
  }

  /**
   * What to save, on top of what another device changed meanwhile; null when that needs a look first:
   * both changed a field, or the two together don't add up.
   */
  async function overStored(form: TypedForm) {
    const mine = { form, from: { ...from, sharedWithIds: stillHere(from.sharedWithIds) } };
    // A new one may be stored already, by a try whose answer was lost.
    const id = savedId ?? (sent.current && newId);
    // Not saved yet, or only files are left.
    if (!id || (detailsSaved && f === from)) return mine;
    const now = await checkElsewhere({
      ...mine,
      sent: sent.current,
      fetchStored: async () => {
        const { data } = await client.query({
          query: PrivateDocumentsDocument,
          variables: { id: trip.id },
          fetchPolicy: 'network-only',
        });
        return data?.trip?.privateDocuments.find((d) => d.id === id);
      },
    });
    if (!now) return mine;
    setForm(now.form);
    setFrom(now.from);
    if (showsExtras(now.form)) setExtras(true);
    if (now.fields.length) setError(t.changedElsewhere(now.fields.join(', ')));
    const wrong = !sharingOnly && documentProblem(now.form, kept.length + added.length);
    if (now.fields.length || wrong) return null;
    return { form: { ...now.form, type: now.form.type ?? form.type }, from: now.from };
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (problem || saving || reading || !f.type) return;
    // Enter in a field: the fields are off while it saves, and would drop the keyboard focus.
    saveRef.current?.focus();
    setSaving(true);
    setError(null);
    setRefused([]);
    let storedId = savedId;
    stop.current = new AbortController();
    try {
      // Someone picked may have left the trip while the form was open.
      const now = await overStored({ ...f, type: f.type, sharedWithIds: picked });
      if (!now) return;
      const stored = detailsSaved && f === from;
      setSending(stored);
      if (!stored) sent.current = now.form;
      const sharing = await saveDocument({
        id: savedId,
        ...now,
        stored,
        removed,
        added,
        create: async (input) =>
          (await create({ variables: { tripId: trip.id, id: newId, input } })).data!
            .createPrivateDocument,
        update: async (id, input) =>
          (await update({ variables: { id, input } })).data!.updatePrivateDocument,
        deleteFile: (id) => deleteFile({ variables: { id } }),
        upload: uploadDocumentFile,
        stop: stop.current.signal,
        onLate: () => void refresh(),
        onRefused: (file) => setAdded((prev) => prev.filter((x) => x !== file)),
        onRemoved: (id) => setRemoved((prev) => prev.filter((x) => x !== id)),
        onSaved: (id, shared) => {
          storedId = id;
          setSavedId(id);
          setDetailsSaved(true);
          setSending(added.length > 0);
          sent.current = null;
          const saved = { ...now.form, ...shared };
          setForm(saved);
          setFrom(saved);
        },
        // Still listed (and removable) if a later file fails and the form stays open.
        onUploaded: (file, id) => {
          setAdded((prev) => prev.filter((x) => x !== file));
          setKept((prev) => [
            ...prev,
            { id, fileName: file.name, mimeType: file.type, sizeBytes: file.size },
          ]);
        },
        messageFrom: messageFromError,
      });
      setSending(false);
      // So a new one is there when the form closes.
      await answered(refresh()).catch(() => undefined);
      closing.current = true;
      onSaved(storedId!);
      toast(savedText(savedId ? before : undefined, sharing, others));
    } catch (err) {
      if (storedId && isGone(err)) {
        // Deleted meanwhile: what is typed stays, and saving again adds it as new.
        setSavedId(null);
        setBefore(undefined);
        setDetailsSaved(false);
        setFrom(newDocument());
        setKept([]);
        setRemoved([]);
        setError(t.deletedMeanwhile);
      } else setError(messageFromError(err, t.saveFailed));
      void refresh();
    } finally {
      setSaving(false);
      setSending(false);
    }
  }

  const mark = (field: ReadField) => {
    // Only a type whose files are read.
    const m = canFillIn(f.type) && fieldMark(marks, f, field);
    return (
      m && (
        <span
          className={`text-xs font-semibold ${{ read: 'text-accent-strong', check: 'text-attention-ink', missing: 'text-ink-muted' }[m]}`}
        >
          {
            {
              read: msgs.bookings.form.readFromFile,
              check: msgs.bookings.form.checkThis,
              missing: t.fill.notInFile,
            }[m]
          }
        </span>
      )
    );
  };

  const nameField = words && (
    <TextField
      label={f.type === 'OTHER' ? t.documentTitle : t.optionalTitle}
      placeholder={f.type === 'OTHER' ? t.documentTitlePlaceholder : t.optionalTitlePlaceholder}
      value={f.title}
      maxLength={200}
      autoComplete="off"
      onChange={(e) => set('title', e.target.value)}
    />
  );

  const { data: myDocuments } = useQuery(MyPrivateDocumentsDocument, {
    skip: !!existing,
    fetchPolicy: 'cache-and-network',
  });
  const reusable = fromOtherTrips(myDocuments?.myPrivateDocuments ?? [], trip);
  function reuse(d: (typeof reusable)[number]) {
    const copy = copyOf(d);
    setForm(copy);
    setExtras(showsExtras(copy));
    setCopiedFrom(d.trip.name);
    setChoosing(false);
  }
  // A field says what is wrong with itself; here, which one it is.
  const why = reading
    ? t.fill.wait
    : problem &&
      {
        type: t.chooseType,
        title: t.needsTitle,
        empty: words?.needsSomething,
        phone: typingPhone ? null : t.checkField(words?.phone ?? ''),
        people: t.choosePeople,
        dates: t.checkField(t.validUntil),
      }[problem];

  // A file that fails while saving must be seen, so the form stays until it is done.
  const close = () => {
    if (saving) return;
    closing.current = true;
    // A try that got no answer may have been stored.
    if (error) void refresh();
    onClose(savedId);
  };
  const dropped = () => {
    setError(null);
    setRefused([]);
    // The row and its button are gone.
    attachRef.current?.focus();
  };

  const fileRow = (
    key: string,
    row: Fill<File>['row'],
    file: { name: string; mimeType: string; size: number },
    drop: () => void,
  ) => {
    const mine = fill?.row === row ? fill : null;
    return (
      <li key={key} className="flex flex-col gap-2 pb-2">
        <div className="flex min-h-14 items-center gap-3">
          <FileChip name={file.name} mimeType={file.mimeType} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm font-semibold wrap-anywhere">
              <bdi>{file.name}</bdi>
            </span>
            <span className="text-xs text-ink-muted">{fileSize(file.size)}</span>
          </span>
          <button
            type="button"
            aria-label={t.removeFile(file.name)}
            onClick={() => {
              drop();
              if (mine) stopFill();
              dropped();
            }}
            className="flex size-11 shrink-0 items-center justify-center rounded-control text-ink-muted hover:bg-surface-muted hover:text-negative-ink"
          >
            <TrashIcon size={16} />
          </button>
        </div>
        {canFillIn(f.type) && (
          <>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                // The one that reads keeps the keyboard focus, so it isn't disabled.
                disabled={(reading && !mine) || saving}
                aria-busy={mine?.status === 'reading'}
                aria-label={mine?.status === 'reading' ? undefined : t.fill.buttonFor(file.name)}
                onClick={() => !reading && fillFrom(row, file.name, false)}
              >
                {mine?.status === 'reading' ? t.fill.reading : t.fill.button}
              </Button>
              {mine?.status === 'reading' && (
                <Button
                  variant="secondary"
                  onClick={(e) => {
                    (e.currentTarget.previousElementSibling as HTMLElement).focus();
                    stopFill();
                  }}
                >
                  {t.fill.stop}
                </Button>
              )}
            </div>
            <div role="status">
              {mine && mine.lines.length > 0 && (
                <div
                  ref={result}
                  className="flex flex-col items-start gap-2 rounded-card bg-surface-muted px-4 py-3 text-sm"
                >
                  {mine.lines.map((line) => (
                    <p
                      key={line}
                      className={mine.status === 'failed' ? 'text-negative-ink' : undefined}
                    >
                      {line}
                    </p>
                  ))}
                  {mine.offerAi && (
                    <Button variant="secondary" disabled={saving} onClick={() => setAskingAi(true)}>
                      <SparkleIcon size={16} />
                      {t.fill.askAi}
                    </Button>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </li>
    );
  };

  const sharing = (
    <div
      ref={openAtSharing}
      className={`flex flex-col gap-2 ${sharingOnly ? '' : 'border-t border-border pt-5'}`}
    >
      {sharingOnly && existing ? (
        <p className="text-body font-bold wrap-anywhere">
          <bdi>{documentName(existing)}</bdi>
        </p>
      ) : (
        <h3 className="text-sm font-semibold">{t.whoSees}</h3>
      )}
      <Segmented
        kind="radio"
        label={t.whoSees}
        value={f.audience}
        onChange={(v) => {
          // The people to choose from would open under the bottom edge.
          flushSync(() => set('audience', v));
          whoSees.current?.scrollIntoView?.({ block: 'nearest' });
        }}
        options={audiences.map((value) => ({ value, label: t.audience[value] }))}
      />
      {f.audience === 'SOME' && (
        <div role="group" aria-label={t.choosePeople} className="flex flex-wrap gap-1.5">
          {others.map((u) => {
            const on = f.sharedWithIds.includes(u.id);
            return (
              <button
                key={u.id}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  set(
                    'sharedWithIds',
                    on ? f.sharedWithIds.filter((id) => id !== u.id) : [...f.sharedWithIds, u.id],
                  )
                }
                className={chipCls(on)}
              >
                <bdi>{u.name}</bdi>
              </button>
            );
          })}
        </div>
      )}
      <p className="text-meta text-ink-muted">
        {f.audience === 'SOME' ? t.peopleHint : t.audienceHint[f.audience]}
      </p>
    </div>
  );

  return (
    <Dialog
      open
      onClose={close}
      title={sharingOnly ? t.whoSees : existing ? t.edit : t.add}
      wide={!sharingOnly}
      dirty={dirty}
      saving={saving}
      error={error}
      returnFocus={returnFocus}
      leaving={leaving}
      footer={
        <>
          {error && (
            <p role="alert" className="w-full text-sm text-negative-ink">
              {error}
            </p>
          )}
          <p
            id={`${formId}-why`}
            role="status"
            className="me-auto text-meta text-ink-muted max-sm:w-full"
          >
            {slow ? t.slow : why}
          </p>
          {sending ? (
            <Button
              variant="secondary"
              onClick={() => {
                // Stop goes away, and Try again takes its place.
                saveRef.current?.focus();
                stop.current.abort();
              }}
            >
              {t.stop}
            </Button>
          ) : (
            <CancelButton disabled={saving} label={closes ? msgs.common.close : undefined} />
          )}
          <Button
            ref={saveRef}
            type="submit"
            form={formId}
            disabled={!!problem || reading}
            aria-busy={saving}
            aria-describedby={`${formId}-why`}
          >
            {saving ? msgs.common.saving : retry ? msgs.common.tryAgain : t.save}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={(e) => void submit(e)}
        className={`transition-opacity duration-200 ${saving ? 'opacity-60' : ''}`}
      >
        {/* Off while it saves: what is typed then would be lost when the form closes. */}
        <fieldset disabled={saving} className="flex min-w-0 flex-col gap-5">
          {sharingOnly ? (
            sharing
          ) : (
            <>
              {isDemoAccount(email) && (
                <p className="flex gap-3 rounded-card border border-attention bg-tint-orange px-4 py-3 text-sm">
                  <AlertIcon size={20} className="shrink-0 text-attention-ink" />
                  {t.demo}
                </p>
              )}
              {reusable.length > 0 &&
                !savedId &&
                !added.length &&
                !somethingTyped(f, from, aside) && (
                  <Button
                    variant="secondary"
                    className="self-start"
                    onClick={() => setChoosing(true)}
                  >
                    <CopyIcon size={16} />
                    {t.reuse}
                  </Button>
                )}
              <p role="status" className="text-meta text-ink-secondary empty:-mb-5">
                {copiedFrom && t.reused(copiedFrom)}
              </p>
              <div className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold">{t.whatIsIt}</h3>
                <div role="radiogroup" aria-label={t.whatIsIt} className="flex flex-wrap gap-1.5">
                  {DOCUMENT_TYPE_ORDER.map((type, i) => (
                    <button
                      key={type}
                      type="button"
                      role="radio"
                      aria-checked={type === f.type}
                      // One tab stop: the chosen one, or the first while nothing is.
                      tabIndex={type === (f.type ?? DOCUMENT_TYPE_ORDER[0]) ? 0 : -1}
                      onKeyDown={(e) => {
                        const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
                        const next = optionForKey(e, i, DOCUMENT_TYPE_ORDER.length, rtl);
                        if (next === null) return;
                        e.preventDefault();
                        chooseType(DOCUMENT_TYPE_ORDER[next]!);
                        (e.currentTarget.parentElement?.children[next] as HTMLElement).focus();
                      }}
                      onClick={() => chooseType(type)}
                      className={chipCls(type === f.type)}
                    >
                      {t.types[type].name}
                    </button>
                  ))}
                </div>
                <p role="status" className="text-meta text-ink-muted empty:-mb-2">
                  {setAsideLines(f.type, aside).join(' ')}
                </p>
              </div>
              {words && (
                <>
                  {f.type === 'OTHER' && nameField}
                  <div className="flex flex-col gap-1.5">
                    <h3 className="text-sm font-semibold">{t.files}</h3>
                    {kept.length + added.length > 0 && (
                      <ul className="flex flex-col">
                        {kept.map((x) =>
                          fileRow(
                            x.id,
                            x.id,
                            { name: x.fileName, mimeType: x.mimeType, size: x.sizeBytes },
                            () => {
                              setKept((prev) => prev.filter((y) => y.id !== x.id));
                              setRemoved((prev) => [...prev, x.id]);
                            },
                          ),
                        )}
                        {added.map((x, i) =>
                          fileRow(
                            `new-${i}`,
                            x,
                            { name: x.name, mimeType: x.type, size: x.size },
                            () => {
                              removeAdded(x);
                              setAttached([]); // so attaching it again is said again
                            },
                          ),
                        )}
                      </ul>
                    )}
                    <button
                      ref={attachRef}
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="flex min-h-12 items-center justify-center gap-2 rounded-card border-[1.5px] border-dashed border-border-input text-sm font-semibold text-ink-secondary hover:bg-surface-muted"
                    >
                      <PlusIcon size={16} />
                      {t.attach}
                    </button>
                    <input
                      ref={fileRef}
                      type="file"
                      multiple
                      accept={ACCEPT}
                      className="hidden"
                      onChange={(e) => {
                        // Copy first: clearing the input below empties the live FileList.
                        void attach([...(e.target.files ?? [])]);
                        e.target.value = '';
                      }}
                    />
                    <p role="status" className="sr-only">
                      {attached.length > 0 && t.attached(attached.join(', '))}
                    </p>
                    {refused.length > 0 && (
                      // A new one per pick, so refusing the same file again is said again.
                      <div
                        key={picks}
                        // Under the footer otherwise, on a phone.
                        ref={showIt}
                        role="alert"
                        className="text-meta text-negative-ink wrap-anywhere"
                      >
                        {refused.map((file, i) => (
                          <p key={i}>
                            <bdi>{file.name}</bdi>: {file.why}
                          </p>
                        ))}
                      </div>
                    )}
                    <p className="text-meta text-ink-muted">
                      {canFillIn(f.type) ? t.fill.hint : t.notRead}
                    </p>
                  </div>
                  <TextField
                    label={words.issuer}
                    aside={mark('issuer')}
                    placeholder={words.issuerPlaceholder}
                    value={f.issuer}
                    maxLength={200}
                    autoComplete="off"
                    onChange={(e) => set('issuer', e.target.value)}
                  />
                  <TextField
                    label={words.number}
                    aside={mark('number')}
                    value={f.number}
                    maxLength={200}
                    autoComplete="off"
                    dir="ltr"
                    className="font-mono rtl:text-right"
                    onChange={(e) => set('number', e.target.value)}
                  />
                  <TextField
                    label={words.phone}
                    aside={mark('phone')}
                    hint={t.phoneHint}
                    warning={!typingPhone && lacksCountryCode(f.phone) ? t.noCountryCode : null}
                    error={problem === 'phone' && !typingPhone ? t.notAPhone : null}
                    onFocus={() => setTypingPhone(true)}
                    onBlur={() => setTypingPhone(false)}
                    type="tel"
                    value={f.phone}
                    maxLength={200}
                    autoComplete="off"
                    dir="ltr"
                    className="rtl:text-right"
                    onChange={(e) => set('phone', e.target.value)}
                  />
                  <div className="grid gap-5 sm:grid-cols-2">
                    <DateInputField
                      label={t.validFrom}
                      aside={mark('validFrom')}
                      value={f.validFrom}
                      onChange={(v) => set('validFrom', v)}
                    />
                    <DateInputField
                      label={t.validUntil}
                      aside={mark('validUntil')}
                      value={f.validUntil}
                      min={f.validFrom || undefined}
                      error={problem === 'dates' ? t.datesBackwards : null}
                      onChange={(v) => set('validUntil', v)}
                    />
                    <p
                      role="status"
                      className="-mt-3 flex items-center gap-1.5 text-meta font-semibold text-attention-ink empty:-mt-5 sm:col-span-2"
                    >
                      {warning && problem !== 'dates' && (
                        <>
                          <AlertIcon size={14} className="shrink-0" />
                          {warning}
                        </>
                      )}
                    </p>
                    {soonAfter && (
                      <p className="-mt-3 text-meta text-ink-secondary sm:col-span-2">
                        {t.soonAfterNote}
                      </p>
                    )}
                  </div>
                  {extras ? (
                    <div ref={extrasRef} className="flex flex-col gap-5">
                      {f.type !== 'OTHER' && nameField}
                      <TextAreaField
                        label={t.notes}
                        placeholder={words.notesPlaceholder}
                        rows={3}
                        maxLength={2000}
                        value={f.notes}
                        onChange={(e) => set('notes', e.target.value)}
                      />
                    </div>
                  ) : (
                    <Button
                      variant="secondary"
                      className="self-start"
                      onClick={() => {
                        flushSync(() => setExtras(true));
                        extrasRef.current?.querySelector<HTMLElement>('input, textarea')?.focus();
                      }}
                    >
                      <PlusIcon size={16} />
                      {f.type === 'OTHER' ? t.addNotes : t.addNameNotes}
                    </Button>
                  )}

                  {sharing}
                </>
              )}
            </>
          )}
        </fieldset>
      </form>
      {choosing && !leaving && (
        <Dialog
          open
          onClose={() => setChoosing(false)}
          title={t.reuse}
          // Choosing one takes away the button that opened it.
          returnFocus={() => attachRef.current}
          footer={<CancelButton />}
        >
          <div className="flex flex-col gap-4">
            <p className="text-sm text-ink-secondary">{t.reuseHint}</p>
            <ul className="overflow-hidden rounded-card border border-border">
              {reusable.map((d) => (
                <li key={d.id} className="border-t border-border first:border-t-0">
                  <button
                    type="button"
                    onClick={() => reuse(d)}
                    className="flex min-h-16 w-full items-center gap-4 px-4 py-3 text-start hover:bg-accent-tint/40 focus-visible:-outline-offset-2"
                  >
                    <DocumentChip type={d.type} />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-body font-bold wrap-anywhere">
                        <bdi>{documentName(d)}</bdi>
                      </span>
                      <span className="text-meta text-ink-secondary wrap-anywhere">
                        <Parts
                          parts={[d.issuer, d.number, d.trip.name].filter((x) => !!x) as string[]}
                        />
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </Dialog>
      )}
      {/* Out of the way of the question the form asks when Back is pressed over it. */}
      {askingAi && fill && !leaving && (
        <Dialog
          open
          onClose={() => setAskingAi(false)}
          title={t.fill.aiTitle}
          describedBy={`${formId}-ai`}
          // Agreeing takes away the button that opened it.
          returnFocus={() => attachRef.current}
          footer={
            <>
              <CancelButton />
              <Button
                onClick={() => {
                  setAskingAi(false);
                  fillFrom(fill.row, fill.name, true);
                }}
              >
                {t.fill.aiConfirm}
              </Button>
            </>
          }
        >
          <p id={`${formId}-ai`} className="text-sm text-ink-secondary">
            {t.fill.aiBody(fill.name)}
          </p>
        </Dialog>
      )}
    </Dialog>
  );
}
