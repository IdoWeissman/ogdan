import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  CreatePrivateDocumentDocument,
  MyPrivateDocumentsDocument,
  DeletePrivateDocumentFileDocument,
  PrivateDocumentDocument,
  PrivateDocumentListDocument,
  UpdatePrivateDocumentDocument,
  type PrivateDocumentFull,
} from '../lib/documentQueries';
import type { PrivateDocumentType } from '../gql/graphql';
import { messageFromError } from '../lib/errors';
import { readDocumentFile, uploadDocumentFile, type PickedFile } from '../lib/importer';
import { todayIn } from '../lib/format';
import { useMessages } from '../lib/language';
import {
  acceptFiles,
  answered,
  isGone,
  showsExtras,
  checkElsewhere,
  removeSent,
  somethingTyped,
  canFillIn,
  copyOf,
  documentName,
  fromOtherTrips,
  changeType,
  documentFormFrom,
  documentProblem,
  endsSoonAfter,
  DOCUMENT_TYPE_ORDER,
  fileSize,
  fieldMark,
  fillFromFile,
  lacksCountryCode,
  isDemoAccount,
  newDocument,
  formState,
  newDocumentId,
  saveDocument,
  savedText,
  setAsideLines,
  typedWarning,
  type Audience,
  type DocumentFormState,
  type FieldMarks,
  type Fill,
  type ReadField,
  type RefusedFile,
  type SetAside,
  type TypedForm,
} from '../lib/shared';
import { useSlow } from '../lib/slow';
import { useTrip } from '../lib/trip';
import { colors, font, radius, space, TOUCH } from '../theme/tokens';
import { AttachSheet } from './AttachSheet';
import { Button } from './Button';
import { DateField } from './DateField';
import { DiscardSheet } from './DiscardSheet';
import { DocumentChip, Parts } from './DocumentParts';
import { FileChip } from './FileChip';
import { AlertIcon, PlusIcon, SparkleIcon, TrashIcon } from './Icons';
import { KeyboardScreen } from './KeyboardScreen';
import { Segmented } from './Segmented';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { TextField } from './TextField';
import { useToast } from './Toast';

type KeptFile = Pick<
  PrivateDocumentFull['files'][number],
  'id' | 'fileName' | 'mimeType' | 'sizeBytes'
>;

/** Add or edit a private document (rules §2 · 08). Nothing is uploaded before Save, nor a stored file removed, but for one an earlier try sent. */
export function PrivateDocumentForm({
  document: existing,
  type = null,
  atSharing = false,
  onDone,
}: {
  document?: PrivateDocumentFull;
  /** What a new one is, when that is known. */
  type?: PrivateDocumentType | null;
  /** Only who can see it, without the rest of the form. */
  atSharing?: boolean;
  /** Saved, with its id (a new one when the document was deleted meanwhile), or cancelled. */
  onDone: (savedId?: string) => void;
}) {
  const { trip, viewerId } = useTrip();
  const msgs = useMessages();
  const t = msgs.documents;
  const client = useApolloClient();
  const toast = useToast();
  const [from, setFrom] = useState(() => (existing ? documentFormFrom(existing) : newDocument()));
  const [f, setForm] = useState<DocumentFormState>(() =>
    type && !from.type ? { ...from, type } : from,
  );
  const [kept, setKept] = useState<KeptFile[]>(existing?.files ?? []);
  const [removed, setRemoved] = useState<string[]>([]);
  const [added, setAdded] = useState<PickedFile[]>([]);
  /** Files just picked that can't be stored, and why. */
  const [refused, setRefused] = useState<RefusedFile[]>([]);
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
  const [attaching, setAttaching] = useState(false);
  const [fill, setFill] = useState<Fill<PickedFile> | null>(null);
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
  const [create] = useMutation(CreatePrivateDocumentDocument);
  const [update] = useMutation(UpdatePrivateDocumentDocument);
  const [deleteFile] = useMutation(DeletePrivateDocumentFileDocument);

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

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
  const today = todayIn(trip.timeZone);
  // The other policies count too: two in a row can cover the trip together.
  const { data: listed } = useQuery(PrivateDocumentListDocument, {
    variables: { id: trip.id },
    fetchPolicy: 'cache-only',
  });
  const warning = typedWarning(f, listed?.trip?.privateDocuments ?? [], savedId, trip, today);
  const soonAfter = endsSoonAfter(f, trip, today);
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
  const [discarded, setDiscarded] = useState(false);
  /** Cancel or the phone's Back, waiting for an answer: goes on with it. */
  const [leave, setLeave] = useState<{ go: () => void } | null>(null);
  // While saving it waits: a save that works closes the form, and one that fails then asks.
  const letGo = usePreventRemove(dirty && !discarded, ({ repeat }) => setLeave({ go: repeat }));
  const audiences: Audience[] = others.length ? ['ME', 'SOME', 'ALL'] : ['ME', 'ALL'];
  const reading = fill?.status === 'reading';
  const slow = useSlow(saving || reading);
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

  async function pick(get: () => Promise<PickedFile[]>) {
    setAttaching(false);
    try {
      const files = acceptFiles(await get(), (file) => file.mimeType, [
        ...kept.map((x) => ({ name: x.fileName, size: x.sizeBytes })),
        ...added,
      ]);
      setAdded((prev) => [...prev, ...files.accepted]);
      setRefused(files.refused);
    } catch (err) {
      toast(messageFromError(err, msgs.bookings.app.openFailed), 'error');
    }
  }

  // What is typed while a file is read counts as typed.
  const latest = useRef(f);
  useEffect(() => {
    latest.current = f;
  }, [f]);
  /** The reading still waited for: its file may be removed meanwhile. */
  const readingRow = useRef<Fill<PickedFile>['row'] | null>(null);

  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrolled = useRef(0);
  /** "Some people" was just chosen: bring them into view. */
  const showPeople = useRef(false);
  const result = useRef<ComponentRef<typeof View>>(null);
  /** What was filled in may land above the screen (the AI is asked from further down) or below it. */
  function showResult() {
    scroll.current?.getNativeScrollRef()?.measureInWindow((_x, top, _w, height) => {
      result.current?.measureInWindow((_left, y, _width, tall) => {
        const above = y - top - space.l;
        const below = y + tall + space.l - (top + height);
        const by = y < top ? above : y + tall > top + height ? Math.min(below, above) : 0;
        if (by)
          scroll.current?.scrollTo({ y: Math.max(0, scrolled.current + by), animated: false });
      });
    });
  }

  function stopFill() {
    readingRow.current = null;
    setFill(null);
  }

  function fillFrom(row: Fill<PickedFile>['row'], name: string, ai: boolean) {
    readingRow.current = row;
    void fillFromFile<PickedFile>({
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
  function removeAdded(file: PickedFile) {
    setAdded((prev) => prev.filter((x) => x !== file));
    void removeSent(file, {
      deleteFile: (id) => deleteFile({ variables: { id } }),
      hold: (id) => setRemoved((prev) => [...prev, id]),
      done: (id) => setRemoved((prev) => prev.filter((x) => x !== id)),
    });
  }

  const refresh = () =>
    client
      .refetchQueries({ include: [PrivateDocumentListDocument, PrivateDocumentDocument] })
      .catch(() => undefined);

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
          query: PrivateDocumentListDocument,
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

  async function submit() {
    if (!f.type) return;
    Keyboard.dismiss();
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
            { id, fileName: file.name, mimeType: file.mimeType, sizeBytes: file.size ?? 0 },
          ]);
        },
        messageFrom: messageFromError,
      });
      setSending(false);
      // So a new one is there when the form closes.
      await answered(refresh()).catch(() => undefined);
      if (mounted.current) {
        letGo();
        onDone(storedId!);
      }
      toast(savedText(savedId ? before : undefined, sharing, others));
    } catch (err) {
      const gone = storedId && isGone(err);
      if (gone) {
        // Deleted meanwhile: what is typed stays, and saving again adds it as new.
        setSavedId(null);
        setBefore(undefined);
        setDetailsSaved(false);
        setFrom(newDocument());
        setKept([]);
        setRemoved([]);
      }
      const message = gone ? t.deletedMeanwhile : messageFromError(err, t.saveFailed);
      setError(message);
      void refresh();
      // Left with the phone's back button while saving: say it where they are now.
      if (!mounted.current) toast(message, 'error');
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
        <Text
          variant="meta"
          color={
            { read: colors.accentStrong, check: colors.attentionInk, missing: colors.inkMuted }[m]
          }
          style={{ fontFamily: font.semibold }}
        >
          {
            {
              read: msgs.bookings.form.readFromFile,
              check: msgs.bookings.form.checkThis,
              missing: t.fill.notInFile,
            }[m]
          }
        </Text>
      )
    );
  };

  const nameField = words && (
    <TextField
      label={f.type === 'OTHER' ? t.documentTitle : t.optionalTitle}
      placeholder={f.type === 'OTHER' ? t.documentTitlePlaceholder : t.optionalTitlePlaceholder}
      value={f.title}
      maxLength={200}
      onChangeText={(v) => set('title', v)}
    />
  );

  const fileRow = (
    key: string,
    row: Fill<PickedFile>['row'],
    file: { name: string; mimeType: string; size?: number | null },
    drop: () => void,
  ) => {
    const mine = fill?.row === row ? fill : null;
    return (
      <View key={key} style={{ gap: space.s }}>
        <View style={styles.file}>
          <FileChip name={file.name} mimeType={file.mimeType} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text variant="ui" style={{ fontFamily: font.semibold }}>
              {file.name}
            </Text>
            {!!file.size && (
              <Text variant="meta" color={colors.inkMuted}>
                {fileSize(file.size)}
              </Text>
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.removeFile(file.name)}
            onPress={() => {
              drop();
              if (mine) stopFill();
              setError(null);
              setRefused([]);
            }}
            style={styles.iconBtn}
          >
            <TrashIcon size={16} color={colors.inkMuted} />
          </Pressable>
        </View>
        {canFillIn(f.type) && (
          <>
            <Button
              variant="secondary"
              label={mine?.status === 'reading' ? t.fill.reading : t.fill.button}
              busy={mine?.status === 'reading'}
              accessibilityLabel={
                mine?.status === 'reading' ? undefined : t.fill.buttonFor(file.name)
              }
              disabled={reading || saving}
              onPress={() => fillFrom(row, file.name, false)}
            />
            {mine?.status === 'reading' && (
              <Button variant="secondary" label={t.fill.stop} onPress={stopFill} />
            )}
            {mine && mine.lines.length > 0 && (
              <View
                ref={result}
                testID="document-fill"
                onLayout={showResult}
                accessibilityLiveRegion="polite"
                style={styles.filled}
              >
                {mine.lines.map((line) => (
                  <Text
                    key={line}
                    variant="ui"
                    color={mine.status === 'failed' ? colors.negativeInk : colors.ink}
                  >
                    {line}
                  </Text>
                ))}
                {mine.offerAi && (
                  <Button
                    variant="secondary"
                    label={t.fill.askAi}
                    icon={<SparkleIcon size={16} color={colors.ink} />}
                    disabled={saving}
                    onPress={() => setAskingAi(true)}
                  />
                )}
              </View>
            )}
          </>
        )}
      </View>
    );
  };

  const sharing = (
    <View style={sharingOnly ? { gap: space.s } : styles.sharing}>
      {sharingOnly && existing ? (
        <Text variant="strong">{documentName(existing)}</Text>
      ) : (
        <Text variant="strong" accessibilityRole="header">
          {t.whoSees}
        </Text>
      )}
      <Segmented
        kind="radio"
        label={t.whoSees}
        value={f.audience}
        onChange={(v) => {
          set('audience', v);
          showPeople.current = v === 'SOME' && f.audience !== 'SOME';
        }}
        options={audiences.map((value) => ({ value, label: t.audience[value] }))}
      />
      {f.audience === 'SOME' && (
        <View
          accessibilityLabel={t.choosePeople}
          // They end the form, and would open under the bottom edge.
          onLayout={() => {
            if (showPeople.current) scroll.current?.scrollToEnd({ animated: false });
            showPeople.current = false;
          }}
          style={styles.pills}
        >
          {others.map((u) => {
            const on = f.sharedWithIds.includes(u.id);
            return (
              <Pressable
                key={u.id}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() =>
                  set(
                    'sharedWithIds',
                    on ? f.sharedWithIds.filter((id) => id !== u.id) : [...f.sharedWithIds, u.id],
                  )
                }
                style={[styles.pill, on && styles.pillOn]}
              >
                <Text
                  variant="ui"
                  color={on ? colors.surface : colors.ink}
                  style={{ fontFamily: font.semibold }}
                >
                  {u.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
      <Text variant="meta" color={colors.inkMuted}>
        {f.audience === 'SOME' ? t.peopleHint : t.audienceHint[f.audience]}
      </Text>
    </View>
  );

  return (
    <KeyboardScreen>
      <View style={styles.head}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: saving }}
          disabled={saving}
          onPress={() => {
            // A try that got no answer may have been stored.
            if (error) void refresh();
            onDone(savedId ?? undefined);
          }}
          style={[styles.headBtn, saving && { opacity: 0.4 }]}
        >
          <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
            {closes ? msgs.common.close : msgs.common.cancel}
          </Text>
        </Pressable>
        <Text variant="title" accessibilityRole="header" style={{ flex: 1, textAlign: 'center' }}>
          {sharingOnly ? t.whoSees : existing ? t.edit : t.add}
        </Text>
        <View style={styles.headBtn} />
      </View>
      <ScrollView
        ref={scroll}
        testID="document-form"
        onScroll={(e) => (scrolled.current = e.nativeEvent.contentOffset.y)}
        scrollEventThrottle={16}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {/* Off while it saves: what is typed then would be lost when the form closes. */}
        <View
          testID="document-fields"
          pointerEvents={saving ? 'none' : 'auto'}
          importantForAccessibility={saving ? 'no-hide-descendants' : 'auto'}
          accessibilityElementsHidden={saving}
          style={[styles.fields, saving && { opacity: 0.6 }]}
        >
          {sharingOnly ? (
            sharing
          ) : (
            <>
              {isDemoAccount(email) && (
                <View style={styles.notice}>
                  <AlertIcon size={20} color={colors.attentionInk} />
                  <Text variant="ui" style={{ flex: 1 }}>
                    {t.demo}
                  </Text>
                </View>
              )}
              {reusable.length > 0 &&
                !savedId &&
                !added.length &&
                !somethingTyped(f, from, aside) && (
                  <Button variant="secondary" label={t.reuse} onPress={() => setChoosing(true)} />
                )}
              {!!copiedFrom && (
                <Text variant="meta" color={colors.inkSecondary} accessibilityLiveRegion="polite">
                  {t.reused(copiedFrom)}
                </Text>
              )}
              <View style={{ gap: space.s }}>
                <Text variant="strong" nativeID="document-type">
                  {t.whatIsIt}
                </Text>
                <View
                  accessibilityRole="radiogroup"
                  aria-labelledby="document-type"
                  style={styles.pills}
                >
                  {DOCUMENT_TYPE_ORDER.map((type) => (
                    <Pressable
                      key={type}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: type === f.type }}
                      onPress={() => {
                        if (type === f.type) return;
                        const next = changeType(f, type, aside);
                        setForm(next.form);
                        setAside(next.aside);
                        setRefused([]);
                        // Never hide something typed.
                        if (showsExtras(next.form)) setExtras(true);
                        // Its answer would go into another type's fields.
                        if (!canFillIn(type)) stopFill();
                      }}
                      style={[styles.pill, type === f.type && styles.pillOn]}
                    >
                      <Text
                        variant="ui"
                        color={type === f.type ? colors.surface : colors.ink}
                        style={{ fontFamily: font.semibold }}
                      >
                        {t.types[type].name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                {setAsideLines(f.type, aside).map((line) => (
                  <Text
                    key={line}
                    variant="meta"
                    color={colors.inkMuted}
                    accessibilityLiveRegion="polite"
                  >
                    {line}
                  </Text>
                ))}
              </View>
              {words && (
                <>
                  {f.type === 'OTHER' && nameField}
                  <View style={{ gap: space.s }}>
                    <Text variant="strong" accessibilityRole="header">
                      {t.files}
                    </Text>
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
                    {added.map((x) => fileRow(x.uri, x, x, () => removeAdded(x)))}
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setAttaching(true)}
                      style={styles.attach}
                    >
                      <PlusIcon size={16} color={colors.inkSecondary} />
                      <Text
                        variant="ui"
                        color={colors.inkSecondary}
                        style={{ fontFamily: font.semibold }}
                      >
                        {t.attach}
                      </Text>
                    </Pressable>
                    {refused.map((file, i) => (
                      // A text each: a Latin file name mustn't turn a Hebrew reason around.
                      <View
                        key={i}
                        accessible
                        accessibilityRole="alert"
                        accessibilityLiveRegion="polite"
                      >
                        <Text
                          variant="meta"
                          color={colors.negativeInk}
                          style={{ fontFamily: font.semibold }}
                        >
                          {file.name}
                        </Text>
                        <Text variant="meta" color={colors.negativeInk}>
                          {file.why}
                        </Text>
                      </View>
                    ))}
                    <Text variant="meta" color={colors.inkMuted}>
                      {canFillIn(f.type) ? t.fill.hint : t.notRead}
                    </Text>
                  </View>
                  <TextField
                    label={words.issuer}
                    aside={mark('issuer')}
                    placeholder={words.issuerPlaceholder}
                    value={f.issuer}
                    maxLength={200}
                    onChangeText={(v) => set('issuer', v)}
                  />
                  <TextField
                    label={words.number}
                    aside={mark('number')}
                    value={f.number}
                    maxLength={200}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    onChangeText={(v) => set('number', v)}
                  />
                  <TextField
                    label={words.phone}
                    aside={mark('phone')}
                    hint={t.phoneHint}
                    warning={!typingPhone && lacksCountryCode(f.phone) ? t.noCountryCode : null}
                    error={problem === 'phone' && !typingPhone ? t.notAPhone : null}
                    onFocus={() => setTypingPhone(true)}
                    onBlur={() => setTypingPhone(false)}
                    value={f.phone}
                    maxLength={200}
                    keyboardType="phone-pad"
                    onChangeText={(v) => set('phone', v)}
                  />
                  <View style={{ gap: space.l - 4 }}>
                    <DateField
                      label={t.validFrom}
                      aside={mark('validFrom')}
                      value={f.validFrom}
                      onChange={(v) => set('validFrom', v)}
                    />
                    <DateField
                      label={t.validUntil}
                      aside={mark('validUntil')}
                      value={f.validUntil}
                      min={f.validFrom || undefined}
                      error={problem === 'dates' ? t.datesBackwards : null}
                      onChange={(v) => set('validUntil', v)}
                    />
                    {warning && problem !== 'dates' && (
                      <View style={styles.warning} accessibilityLiveRegion="polite">
                        <AlertIcon size={14} color={colors.attentionInk} />
                        <Text
                          variant="meta"
                          color={colors.attentionInk}
                          style={{ flex: 1, fontFamily: font.semibold }}
                        >
                          {warning}
                        </Text>
                      </View>
                    )}
                    {soonAfter && (
                      <Text variant="meta" color={colors.inkSecondary}>
                        {t.soonAfterNote}
                      </Text>
                    )}
                  </View>
                  {extras ? (
                    <>
                      {f.type !== 'OTHER' && nameField}
                      <TextField
                        label={t.notes}
                        placeholder={words.notesPlaceholder}
                        value={f.notes}
                        maxLength={2000}
                        multiline
                        style={styles.notes}
                        onChangeText={(v) => set('notes', v)}
                      />
                    </>
                  ) : (
                    <Button
                      variant="secondary"
                      label={f.type === 'OTHER' ? t.addNotes : t.addNameNotes}
                      icon={<PlusIcon size={16} color={colors.ink} />}
                      onPress={() => setExtras(true)}
                    />
                  )}

                  {sharing}
                </>
              )}
            </>
          )}
        </View>
      </ScrollView>
      <View style={styles.footer}>
        {error ? (
          <Text
            variant="ui"
            accessibilityRole="alert"
            accessibilityLiveRegion="assertive"
            color={colors.negativeInk}
          >
            {error}
          </Text>
        ) : slow || why ? (
          <Text variant="meta" color={colors.inkMuted} accessibilityLiveRegion="polite">
            {slow ? t.slow : why}
          </Text>
        ) : null}
        <Button
          label={saving ? msgs.common.saving : retry ? msgs.common.tryAgain : t.save}
          busy={saving}
          disabled={!!problem || reading}
          onPress={() => void submit()}
        />
        {sending && (
          <Button variant="secondary" label={t.stop} onPress={() => stop.current.abort()} />
        )}
      </View>
      {askingAi && fill && (
        <Sheet
          title={t.fill.aiTitle}
          onClose={() => setAskingAi(false)}
          footer={
            <View style={{ flexDirection: 'row', gap: space.s }}>
              <Button
                variant="secondary"
                label={msgs.common.cancel}
                onPress={() => setAskingAi(false)}
                style={{ flex: 1 }}
              />
              <Button
                label={t.fill.aiConfirm}
                onPress={() => {
                  setAskingAi(false);
                  fillFrom(fill.row, fill.name, true);
                }}
                style={{ flex: 1 }}
              />
            </View>
          }
        >
          <Text color={colors.inkSecondary}>{t.fill.aiBody(fill.name)}</Text>
        </Sheet>
      )}
      {leave && !saving && (
        <DiscardSheet
          // The sheet covers why the last save failed.
          body={[error, t.discardBody].filter(Boolean).join('\n')}
          onKeep={() => setLeave(null)}
          onDiscard={() => {
            setLeave(null);
            setDiscarded(true);
            leave.go();
          }}
        />
      )}
      {choosing && (
        <Sheet title={t.reuse} onClose={() => setChoosing(false)}>
          <View style={{ gap: space.s }}>
            <Text color={colors.inkSecondary}>{t.reuseHint}</Text>
            {reusable.map((d) => (
              <Pressable
                key={d.id}
                accessibilityRole="button"
                onPress={() => reuse(d)}
                style={({ pressed }) => [
                  styles.reusable,
                  pressed && { backgroundColor: colors.surfaceMuted },
                ]}
              >
                <DocumentChip type={d.type} />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text variant="strong">{documentName(d)}</Text>
                  <Parts
                    parts={[d.issuer, d.number, d.trip.name].filter(
                      (part): part is string => !!part,
                    )}
                  />
                </View>
              </Pressable>
            ))}
          </View>
        </Sheet>
      )}
      {attaching && (
        <AttachSheet
          title={t.attach}
          onClose={() => setAttaching(false)}
          onPick={(get) => void pick(get)}
        />
      )}
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.s,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  headBtn: { minWidth: 72, minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: space.s },
  content: { padding: space.m, paddingBottom: space.xl },
  fields: { gap: space.l - 4 },
  notice: {
    flexDirection: 'row',
    gap: space.m - 4,
    padding: space.m,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.attention,
    backgroundColor: colors.tintOrange,
  },
  warning: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sharing: {
    gap: space.s,
    paddingTop: space.l - 4,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  reusable: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  notes: { minHeight: 96, textAlignVertical: 'top' },
  file: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space.m - 4 },
  filled: {
    gap: space.s,
    padding: space.m,
    borderRadius: radius.card,
    backgroundColor: colors.surfaceMuted,
  },
  iconBtn: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  attach: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s,
    borderRadius: radius.card,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderInput,
  },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  pill: {
    minHeight: TOUCH,
    justifyContent: 'center',
    paddingHorizontal: space.m,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderInput,
    backgroundColor: colors.surface,
  },
  pillOn: { backgroundColor: colors.sign, borderColor: colors.sign },
  footer: {
    gap: space.s,
    padding: space.m,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
});
