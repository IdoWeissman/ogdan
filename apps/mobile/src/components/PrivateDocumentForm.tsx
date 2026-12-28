import { useApolloClient, useMutation } from '@apollo/client/react';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  CreatePrivateDocumentDocument,
  DeletePrivateDocumentFileDocument,
  UpdatePrivateDocumentDocument,
  type PrivateDocumentFull,
} from '../lib/documentQueries';
import { messageFromError } from '../lib/errors';
import { uploadDocumentFile, type PickedFile } from '../lib/importer';
import { useMessages } from '../lib/language';
import {
  documentFormFrom,
  documentProblem,
  DOCUMENT_TYPES,
  DOCUMENT_TYPE_ORDER,
  fileSize,
  isDemoAccount,
  newDocument,
  saveDocument,
  type Audience,
  type DocumentFormState,
} from '../lib/shared';
import { useTrip } from '../lib/trip';
import { colors, font, radius, space, TOUCH } from '../theme/tokens';
import { AttachSheet } from './AttachSheet';
import { Button } from './Button';
import { DateField } from './DateField';
import { FileChip } from './FileChip';
import { AlertIcon, PlusIcon, TrashIcon } from './Icons';
import { KeyboardScreen } from './KeyboardScreen';
import { Segmented } from './Segmented';
import { Text } from './Text';
import { TextField } from './TextField';
import { useToast } from './Toast';

type KeptFile = Pick<
  PrivateDocumentFull['files'][number],
  'id' | 'fileName' | 'mimeType' | 'sizeBytes'
>;

/** Add or edit a private document (rules §2 · 08). Nothing is uploaded or removed before Save. */
export function PrivateDocumentForm({
  document: existing,
  onDone,
}: {
  document?: PrivateDocumentFull;
  /** Saved or cancelled. */
  onDone: () => void;
}) {
  const { trip, viewerId } = useTrip();
  const msgs = useMessages();
  const t = msgs.documents;
  const client = useApolloClient();
  const toast = useToast();
  const [f, setForm] = useState<DocumentFormState>(() =>
    existing ? documentFormFrom(existing) : newDocument(),
  );
  const [kept, setKept] = useState<KeptFile[]>(existing?.files ?? []);
  const [removed, setRemoved] = useState<string[]>([]);
  const [added, setAdded] = useState<PickedFile[]>([]);
  /** Set once the details are saved, so trying a failed file again doesn't add a second document. */
  const [savedId, setSavedId] = useState(existing?.id ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attaching, setAttaching] = useState(false);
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

  const words = f.type && t.types[f.type];
  const fields = f.type ? DOCUMENT_TYPES[f.type].fields : [];
  const set = <K extends keyof DocumentFormState>(key: K, value: DocumentFormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));
  const others = trip.members.map((m) => m.user).filter((u) => u.id !== viewerId);
  const picked = f.sharedWithIds.filter((id) => others.some((u) => u.id === id));
  const email = trip.members.find((m) => m.user.id === viewerId)?.user.email ?? '';
  const problem = documentProblem({ ...f, sharedWithIds: picked }, kept.length + added.length);
  const audiences: Audience[] = others.length ? ['ME', 'SOME', 'ALL'] : ['ME', 'ALL'];
  // Backwards dates are said on the date itself.
  const why =
    problem &&
    problem !== 'dates' &&
    {
      type: t.chooseType,
      title: t.needsTitle,
      empty: words?.needsSomething,
      people: t.choosePeople,
    }[problem];

  async function pick(get: () => Promise<PickedFile[]>) {
    setAttaching(false);
    try {
      const picked = await get();
      setAdded((prev) => [...prev, ...picked]);
    } catch (err) {
      toast(messageFromError(err, msgs.bookings.app.openFailed), 'error');
    }
  }

  async function submit() {
    if (!f.type) return;
    setSaving(true);
    setError(null);
    try {
      await saveDocument({
        id: savedId,
        // Someone picked may have left the trip while the form was open.
        form: { ...f, type: f.type, sharedWithIds: picked },
        removed,
        added,
        create: async (input) =>
          (await create({ variables: { tripId: trip.id, input } })).data!.createPrivateDocument.id,
        update: (id, input) => update({ variables: { id, input } }),
        deleteFile: (id) => deleteFile({ variables: { id } }),
        upload: uploadDocumentFile,
        onRemoved: (id) => setRemoved((prev) => prev.filter((x) => x !== id)),
        onSaved: setSavedId,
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
      onDone();
      toast(existing ? t.updated : f.audience === 'ME' ? t.added : t.addedShared);
    } catch (err) {
      const message = messageFromError(err, t.saveFailed);
      setError(message);
      // Left with the phone's back button while saving: say it where they are now.
      if (!mounted.current) toast(message, 'error');
    } finally {
      setSaving(false);
      await client.refetchQueries({ include: 'active' }).catch(() => undefined);
    }
  }

  const fileRow = (
    key: string,
    name: string,
    mimeType: string,
    size: number | null | undefined,
    drop: () => void,
  ) => (
    <View key={key} style={styles.file}>
      <FileChip name={name} mimeType={mimeType} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="ui" numberOfLines={1} style={{ fontFamily: font.semibold }}>
          {name}
        </Text>
        {!!size && (
          <Text variant="meta" color={colors.inkMuted}>
            {fileSize(size)}
          </Text>
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.removeFile(name)}
        onPress={() => {
          drop();
          setError(null);
        }}
        style={styles.iconBtn}
      >
        <TrashIcon size={16} color={colors.inkMuted} />
      </Pressable>
    </View>
  );

  return (
    <KeyboardScreen>
      <View style={styles.head}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: saving }}
          disabled={saving}
          onPress={onDone}
          style={[styles.headBtn, saving && { opacity: 0.4 }]}
        >
          <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
            {msgs.common.cancel}
          </Text>
        </Pressable>
        <Text variant="title" accessibilityRole="header" style={{ flex: 1, textAlign: 'center' }}>
          {existing ? t.edit : t.add}
        </Text>
        <View style={styles.headBtn} />
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {isDemoAccount(email) && (
          <View style={styles.notice}>
            <AlertIcon size={20} color={colors.attentionInk} />
            <Text variant="ui" style={{ flex: 1 }}>
              {t.demo}
            </Text>
          </View>
        )}
        <View style={{ gap: space.s }}>
          <Text variant="strong" nativeID="document-type">
            {t.whatIsIt}
          </Text>
          <View accessibilityRole="radiogroup" aria-labelledby="document-type" style={styles.pills}>
            {DOCUMENT_TYPE_ORDER.map((type) => (
              <Pressable
                key={type}
                accessibilityRole="radio"
                accessibilityState={{ checked: type === f.type }}
                onPress={() => set('type', type)}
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
        </View>
        {words && (
          <>
            {fields.includes('title') && (
              <TextField
                label={t.documentTitle}
                placeholder={t.documentTitlePlaceholder}
                value={f.title}
                maxLength={200}
                onChangeText={(v) => set('title', v)}
              />
            )}
            {fields.includes('issuer') && (
              <TextField
                label={words.issuer}
                placeholder={words.issuerPlaceholder}
                value={f.issuer}
                maxLength={200}
                onChangeText={(v) => set('issuer', v)}
              />
            )}
            {fields.includes('number') && (
              <TextField
                label={words.number}
                value={f.number}
                maxLength={200}
                autoCapitalize="characters"
                autoCorrect={false}
                onChangeText={(v) => set('number', v)}
              />
            )}
            {fields.includes('phone') && (
              <TextField
                label={words.phone}
                hint={t.phoneHint}
                value={f.phone}
                maxLength={200}
                keyboardType="phone-pad"
                onChangeText={(v) => set('phone', v)}
              />
            )}
            {fields.includes('validity') && (
              <>
                <DateField
                  label={t.validFrom}
                  value={f.validFrom}
                  onChange={(v) => set('validFrom', v)}
                />
                <DateField
                  label={t.validUntil}
                  value={f.validUntil}
                  min={f.validFrom || undefined}
                  error={problem === 'dates' ? t.datesBackwards : null}
                  onChange={(v) => set('validUntil', v)}
                />
              </>
            )}
            {fields.includes('notes') && (
              <TextField
                label={t.notes}
                placeholder={words.notesPlaceholder}
                value={f.notes}
                maxLength={2000}
                multiline
                style={styles.notes}
                onChangeText={(v) => set('notes', v)}
              />
            )}

            <View style={{ gap: space.s }}>
              <Text variant="strong" accessibilityRole="header">
                {t.files}
              </Text>
              {kept.map((x) =>
                fileRow(x.id, x.fileName, x.mimeType, x.sizeBytes, () => {
                  setKept((prev) => prev.filter((y) => y.id !== x.id));
                  setRemoved((prev) => [...prev, x.id]);
                }),
              )}
              {added.map((x) =>
                fileRow(x.uri, x.name, x.mimeType, x.size, () =>
                  setAdded((prev) => prev.filter((y) => y !== x)),
                ),
              )}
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
              <Text variant="meta" color={colors.inkMuted}>
                {t.notRead}
              </Text>
            </View>

            <View style={{ gap: space.s }}>
              <Text variant="strong">{t.whoSees}</Text>
              <Segmented
                kind="radio"
                label={t.whoSees}
                value={f.audience}
                onChange={(v) => set('audience', v)}
                options={audiences.map((value) => ({ value, label: t.audience[value] }))}
              />
              {f.audience === 'SOME' && (
                <View accessibilityLabel={t.choosePeople} style={styles.pills}>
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
                            on
                              ? f.sharedWithIds.filter((id) => id !== u.id)
                              : [...f.sharedWithIds, u.id],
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
          </>
        )}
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
        ) : why ? (
          <Text variant="meta" color={colors.inkMuted}>
            {why}
          </Text>
        ) : null}
        <Button
          label={saving ? msgs.common.saving : t.save}
          busy={saving}
          disabled={!!problem}
          onPress={() => void submit()}
        />
      </View>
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
  content: { padding: space.m, paddingBottom: space.xl, gap: space.l - 4 },
  notice: {
    flexDirection: 'row',
    gap: space.m - 4,
    padding: space.m,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.attention,
    backgroundColor: colors.tintOrange,
  },
  notes: { minHeight: 96, textAlignVertical: 'top' },
  file: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space.m - 4 },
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
