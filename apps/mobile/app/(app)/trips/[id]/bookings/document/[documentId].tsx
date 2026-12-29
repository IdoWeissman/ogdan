import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import * as Linking from 'expo-linking';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Button } from '../../../../../../src/components/Button';
import { CodePlate } from '../../../../../../src/components/CodePlate';
import { FileChip } from '../../../../../../src/components/FileChip';
import {
  AlertIcon,
  ChevronLeftIcon,
  PhoneIcon,
  PlusIcon,
} from '../../../../../../src/components/Icons';
import { ConfirmSheet } from '../../../../../../src/components/Sheet';
import { EmptyBlock, ErrorBlock, Skeleton } from '../../../../../../src/components/States';
import { Text } from '../../../../../../src/components/Text';
import { useToast } from '../../../../../../src/components/Toast';
import type { PrivateDocumentListQuery } from '../../../../../../src/gql/graphql';
import {
  DeletePrivateDocumentDocument,
  PrivateDocumentDocument,
  PrivateDocumentListDocument,
  SeePrivateDocumentDocument,
  type PrivateDocumentFull,
} from '../../../../../../src/lib/documentQueries';
import { messageFromError } from '../../../../../../src/lib/errors';
import { todayIn } from '../../../../../../src/lib/format';
import { useMessages } from '../../../../../../src/lib/language';
import {
  audienceDetails,
  answered,
  deleteQuestion,
  isGone,
  documentName,
  fileSize,
  endsSoonAfter,
  lacksCountryCode,
  phoneToCall,
  validityText,
  documentWarning,
  isolateNumbers,
  nextStep,
} from '../../../../../../src/lib/shared';
import { useTrip } from '../../../../../../src/lib/trip';
import { colors, font, radius, space, TOUCH } from '../../../../../../src/theme/tokens';

/** A private document on the phone (rules §2 · 08): its number and who to call come first. */
export default function PrivateDocumentScreen() {
  const { documentId, from } = useLocalSearchParams<{ documentId: string; from?: string }>();
  const { trip } = useTrip();
  const msgs = useMessages();
  const t = msgs.documents;
  const { data, loading, error, refetch } = useQuery(PrivateDocumentDocument, {
    variables: { id: trip.id },
    fetchPolicy: 'cache-and-network',
  });
  const [refreshing, setRefreshing] = useState(false);
  const documents = data?.trip?.privateDocuments ?? [];
  const document = documents.find((d) => d.id === documentId);
  // The list has everything but the files' names, so a number to call never waits for those.
  const { data: listed } = useQuery(PrivateDocumentListDocument, {
    variables: { id: trip.id },
    fetchPolicy: 'cache-only',
  });
  const all = data ? documents : (listed?.trip?.privateDocuments ?? []);
  const shown = document ?? (data ? undefined : all.find((d) => d.id === documentId));
  const list = () =>
    router.dismissTo({ pathname: '/trips/[id]/bookings', params: { id: trip.id } });
  // Opened from the Overview, it goes back there, and leaves the list under it for Bookings.
  const back = () => {
    list();
    if (from === 'overview')
      router.navigate({ pathname: '/trips/[id]/overview', params: { id: trip.id } });
  };

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void refetch()
              .catch(() => undefined)
              .finally(() => setRefreshing(false));
          }}
        />
      }
    >
      <Pressable accessibilityRole="link" onPress={back} style={styles.back}>
        <ChevronLeftIcon size={16} color={colors.accentStrong} />
        <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
          {from === 'overview' ? msgs.shell.sections.overview : msgs.bookings.detail.allBookings}
        </Text>
      </Pressable>
      {shown ? (
        <Details
          document={shown}
          files={document?.files ?? null}
          filesFailed={!!error}
          onRetry={() => refetch()}
          documents={all}
          onGone={back}
          from={from}
        />
      ) : loading ? (
        <>
          <Skeleton style={{ height: 40, width: '70%' }} />
          <Skeleton style={{ height: 96, borderRadius: radius.card }} />
          <Skeleton style={{ height: 180, borderRadius: radius.card }} />
        </>
      ) : error ? (
        <ErrorBlock message={t.loadFailed} onRetry={() => refetch()} />
      ) : (
        <>
          <EmptyBlock message={t.notFound} />
          <Button variant="secondary" label={t.backToList} onPress={list} />
        </>
      )}
    </ScrollView>
  );
}

type Listed = NonNullable<PrivateDocumentListQuery['trip']>['privateDocuments'][number];

function Details({
  document: d,
  files,
  filesFailed,
  onRetry,
  documents,
  onGone,
  from,
}: {
  document: Listed;
  /** Null until they have loaded. */
  files: PrivateDocumentFull['files'] | null;
  filesFailed: boolean;
  onRetry: () => unknown;
  /** All the viewer sees: policies in a row count together. */
  documents: Listed[];
  onGone: () => void;
  /** Where it was opened from, kept while it is edited. */
  from?: string;
}) {
  const { trip } = useTrip();
  const msgs = useMessages();
  const t = msgs.documents;
  const words = t.types[d.type];
  const client = useApolloClient();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [remove] = useMutation(DeletePrivateDocumentDocument);
  // Opening one that was shared takes its "New" away; if that fails, next time does.
  const [see] = useMutation(SeePrivateDocumentDocument);
  useEffect(() => {
    if (d.isNew) see({ variables: { id: d.id } }).catch(() => undefined);
  }, [d.id, d.isNew, see]);
  const tel = phoneToCall(d.phone);
  const who = audienceDetails(d);
  const validity = validityText(d);
  const today = todayIn(trip.timeZone);
  const warning = documentWarning(d, documents, trip, today);
  const next = nextStep(d, documents, trip, today);

  const edit = (at?: 'sharing') =>
    router.push({
      pathname: '/trips/[id]/bookings/document/edit/[documentId]',
      params: { id: trip.id, documentId: d.id, ...(at && { at }), ...(from && { from }) },
    });

  /** A file's link lasts 5 minutes and this screen can stay open for longer: ask for a new one. */
  async function openFile(id: string) {
    try {
      const { data } = await client.query({
        query: PrivateDocumentDocument,
        variables: { id: trip.id },
        fetchPolicy: 'network-only',
      });
      const file = data?.trip?.privateDocuments
        .find((x) => x.id === d.id)
        ?.files.find((f) => f.id === id);
      if (!file) throw new Error(t.notFound);
      await Linking.openURL(file.url);
    } catch (err) {
      toast(messageFromError(err, msgs.bookings.app.openFailed), 'error');
    }
  }

  async function confirmDelete() {
    setFailed(null);
    try {
      await answered(remove({ variables: { id: d.id } }), deleted);
    } catch (err) {
      // Already deleted, on another device or by a try whose answer was lost: it is done.
      if (!isGone(err)) {
        setFailed(messageFromError(err, msgs.bookings.app.deleteFailed));
        return;
      }
    }
    deleted();
  }

  const navigation = useNavigation();
  const done = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  function deleted() {
    if (done.current) return;
    done.current = true;
    if (mounted.current) {
      setConfirming(false);
      // A late answer: they may have opened a form over it, or another tab.
      if (navigation.isFocused()) onGone();
    }
    toast(t.deleted);
    client.cache.evict({ id: client.cache.identify({ __typename: 'PrivateDocument', id: d.id }) });
    client.cache.gc();
  }

  return (
    <>
      <Text variant="headline" accessibilityRole="header">
        {documentName(d)}
      </Text>

      {d.number && (
        <View style={styles.card}>
          <Text variant="meta" color={colors.inkMuted}>
            {words.number}
          </Text>
          <CodePlate code={d.number} label={words.number} large />
          <Text variant="meta" color={colors.inkMuted}>
            {t.holdToCopy}
          </Text>
        </View>
      )}
      {tel && (
        <View style={{ gap: space.xs }}>
          <Text variant="meta" color={colors.inkMuted}>
            {words.phone}
          </Text>
          <Button
            label={t.call(tel.number)}
            icon={<PhoneIcon size={18} color={colors.surface} />}
            accessibilityRole="link"
            onPress={() =>
              void Linking.openURL(tel.href).catch(() => toast(t.callFailed(tel.number), 'error'))
            }
          />
          {/* A second number or a note beside it, which Call leaves out. */}
          {tel.number !== d.phone!.trim() && (
            <Text variant="ui" color={colors.inkSecondary} selectable>
              {isolateNumbers(d.phone!)}
            </Text>
          )}
          {d.type === 'INSURANCE' && (
            <Text variant="meta" color={colors.inkMuted}>
              {t.keepNumber}
            </Text>
          )}
          {lacksCountryCode(d.phone) && (
            <View style={styles.warning}>
              <AlertIcon size={14} color={colors.attentionInk} />
              <Text
                variant="meta"
                color={colors.attentionInk}
                style={{ flex: 1, fontFamily: font.semibold }}
              >
                {t.mayNotCall}
              </Text>
            </View>
          )}
        </View>
      )}

      <View style={[styles.card, { gap: space.m - 4 }]}>
        {d.phone && !tel && <Fact label={words.phone}>{d.phone}</Fact>}
        {d.issuer && <Fact label={words.issuer}>{d.issuer}</Fact>}
        {validity && (
          <View style={{ gap: space.xs }}>
            <Fact label={t.valid}>{validity}</Fact>
            {warning && (
              <View style={styles.warning}>
                <AlertIcon size={16} color={colors.attentionInk} />
                <Text
                  variant="ui"
                  color={colors.attentionInk}
                  style={{ flex: 1, fontFamily: font.semibold }}
                >
                  {warning}
                </Text>
              </View>
            )}
            {next && (
              <Text variant="ui" color={colors.inkSecondary}>
                {next}
              </Text>
            )}
            {next && d.type === 'INSURANCE' && (
              <Button
                variant="secondary"
                label={t.nextStep.addPolicy}
                icon={<PlusIcon size={16} color={colors.ink} />}
                onPress={() =>
                  router.push({
                    pathname: '/trips/[id]/bookings/document/add',
                    params: { id: trip.id, type: 'INSURANCE' },
                  })
                }
              />
            )}
            {endsSoonAfter(d, trip, today) && (
              <Text variant="ui" color={colors.inkSecondary}>
                {t.soonAfterNote}
              </Text>
            )}
          </View>
        )}
        {d.notes && <Fact label={t.notes}>{d.notes}</Fact>}
        <View style={styles.sharing}>
          <View style={{ flexShrink: 1 }}>
            <Fact label={who.label}>{who.value}</Fact>
          </View>
          {d.isMine && (
            <Button
              variant="secondary"
              label={t.change}
              accessibilityLabel={t.changeWhoSees}
              onPress={() => edit('sharing')}
            />
          )}
        </View>
      </View>

      {(d.files.length > 0 || d.isMine) && (
        <View style={styles.card}>
          <Text variant="title" accessibilityRole="header">
            {t.files}
          </Text>
          {d.files.length === 0 && (
            <Text variant="ui" color={colors.inkMuted}>
              {t.noFiles}
            </Text>
          )}
          {d.files.length === 0 && (
            <Button
              variant="secondary"
              label={t.attach}
              icon={<PlusIcon size={16} color={colors.ink} />}
              onPress={() => edit()}
            />
          )}
          {!files &&
            d.files.length > 0 &&
            (filesFailed ? (
              <ErrorBlock message={t.filesFailed} onRetry={onRetry} />
            ) : (
              <Skeleton style={{ height: 56 }} />
            ))}
          {files?.map((f) => (
            <Pressable
              key={f.id}
              accessibilityRole="link"
              accessibilityLabel={msgs.bookings.app.openFile(f.fileName, fileSize(f.sizeBytes))}
              onPress={() => void openFile(f.id)}
              style={styles.file}
            >
              <FileChip name={f.fileName} mimeType={f.mimeType} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text variant="ui" style={{ fontFamily: font.semibold }}>
                  {f.fileName}
                </Text>
                <Text variant="meta" color={colors.inkMuted}>
                  {fileSize(f.sizeBytes)} · {msgs.bookings.app.open}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      )}

      {d.isMine && (
        <>
          <Button variant="secondary" label={t.edit} onPress={() => edit()} />
          <Button
            variant="destructive"
            label={t.delete}
            onPress={() => setConfirming(true)}
            style={{ alignSelf: 'flex-start' }}
          />
        </>
      )}
      {confirming && (
        <ConfirmSheet
          {...deleteQuestion(d)}
          confirmLabel={t.delete}
          error={failed}
          slowNote={t.slow}
          onConfirm={() => confirmDelete()}
          onClose={() => {
            setConfirming(false);
            setFailed(null);
          }}
        />
      )}
    </>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ gap: 2 }}>
      <Text variant="meta" color={colors.inkMuted}>
        {label}
      </Text>
      <Text selectable>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.m, paddingTop: space.s, paddingBottom: space.xl, gap: space.m },
  back: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  card: {
    gap: space.xs,
    padding: space.m,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  warning: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  // Wraps when the phone's text size leaves no room for both.
  sharing: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.s,
  },
  file: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space.m - 4 },
});
