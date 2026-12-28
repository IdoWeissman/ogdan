import { useApolloClient, useMutation } from '@apollo/client/react';
import { useState } from 'react';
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
  fileSize,
  isDemoAccount,
  newDocument,
  toDocumentInput,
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
    existing ? documentFormFrom(existing) : newDocument('INSURANCE'),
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

  const words = t.types[f.type];
  const fields = DOCUMENT_TYPES[f.type].fields;
  const set = <K extends keyof DocumentFormState>(key: K, value: DocumentFormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));
  const others = trip.members.map((m) => m.user).filter((u) => u.id !== viewerId);
  const email = trip.members.find((m) => m.user.id === viewerId)?.user.email ?? '';
  const problem = documentProblem(f, kept.length + added.length);
  const audiences: Audience[] = others.length ? ['ME', 'SOME', 'ALL'] : ['ME', 'ALL'];
  const why =
    problem === 'empty' ? words.needsSomething : problem === 'people' ? t.choosePeople : null;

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
    setSaving(true);
    setError(null);
    try {
      const input = toDocumentInput(f);
      let id = savedId;
      if (id) await update({ variables: { id, input } });
      else {
        const { data } = await create({ variables: { tripId: trip.id, input } });
        id = data!.createPrivateDocument.id;
        setSavedId(id);
      }
      for (const fileId of removed) {
        await deleteFile({ variables: { id: fileId } });
        setRemoved((prev) => prev.filter((x) => x !== fileId));
      }
      for (const file of added) {
        let fileId: string;
        try {
          fileId = await uploadDocumentFile(id, file);
        } catch (err) {
          setError(t.fileFailed(file.name, messageFromError(err)));
          return;
        }
        setAdded((prev) => prev.filter((x) => x !== file));
        // Still listed (and removable) if a later file fails and the form stays open.
        setKept((prev) => [
          ...prev,
          { id: fileId, fileName: file.name, mimeType: file.mimeType, sizeBytes: file.size ?? 0 },
        ]);
      }
      onDone();
      toast(existing ? t.updated : f.audience === 'ME' ? t.added : t.addedShared);
    } catch (err) {
      setError(messageFromError(err, t.saveFailed));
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
        onPress={drop}
        style={styles.iconBtn}
      >
        <TrashIcon size={16} color={colors.inkMuted} />
      </Pressable>
    </View>
  );

  return (
    <KeyboardScreen>
      <View style={styles.head}>
        <Pressable accessibilityRole="button" onPress={onDone} style={styles.headBtn}>
          <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
            {msgs.common.cancel}
          </Text>
        </Pressable>
        <Text variant="title" accessibilityRole="header" style={{ flex: 1, textAlign: 'center' }}>
          {existing ? words.edit : words.add}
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
            hint={words.phoneHint}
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
            <Text variant="ui" color={colors.inkSecondary} style={{ fontFamily: font.semibold }}>
              {words.attach}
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
            <View accessibilityLabel={t.choosePeople} style={styles.people}>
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
                    style={[styles.person, on && styles.personOn]}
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
            {f.audience === 'SOME' ? words.peopleHint : t.audienceHint[f.audience]}
          </Text>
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
          title={words.attach}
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
  people: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  person: {
    minHeight: TOUCH,
    justifyContent: 'center',
    paddingHorizontal: space.m,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderInput,
    backgroundColor: colors.surface,
  },
  personOn: { backgroundColor: colors.sign, borderColor: colors.sign },
  footer: {
    gap: space.s,
    padding: space.m,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
});
