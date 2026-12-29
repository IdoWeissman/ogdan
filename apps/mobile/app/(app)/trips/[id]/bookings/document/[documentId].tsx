import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Button } from '../../../../../../src/components/Button';
import { CodePlate } from '../../../../../../src/components/CodePlate';
import { FileChip } from '../../../../../../src/components/FileChip';
import { AlertIcon, ChevronLeftIcon, PhoneIcon } from '../../../../../../src/components/Icons';
import { ConfirmSheet } from '../../../../../../src/components/Sheet';
import { EmptyBlock, ErrorBlock, Skeleton } from '../../../../../../src/components/States';
import { Text } from '../../../../../../src/components/Text';
import { useToast } from '../../../../../../src/components/Toast';
import {
  DeletePrivateDocumentDocument,
  PrivateDocumentDocument,
  type PrivateDocumentFull,
} from '../../../../../../src/lib/documentQueries';
import { codeFromError, messageFromError } from '../../../../../../src/lib/errors';
import { todayIn } from '../../../../../../src/lib/format';
import { useMessages } from '../../../../../../src/lib/language';
import {
  audienceDetails,
  deleteQuestion,
  documentName,
  fileSize,
  endsSoonAfter,
  lacksCountryCode,
  phoneToCall,
  validityText,
  documentWarning,
} from '../../../../../../src/lib/shared';
import { useTrip } from '../../../../../../src/lib/trip';
import { colors, font, radius, space, TOUCH } from '../../../../../../src/theme/tokens';

/** A private document on the phone (rules §2 · 08): its number and who to call come first. */
export default function PrivateDocumentScreen() {
  const { documentId } = useLocalSearchParams<{ documentId: string }>();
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
  const back = () =>
    router.dismissTo({ pathname: '/trips/[id]/bookings', params: { id: trip.id } });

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
          {msgs.bookings.detail.allBookings}
        </Text>
      </Pressable>
      {document ? (
        <Details document={document} documents={documents} onGone={back} />
      ) : loading ? (
        <>
          <Skeleton style={{ height: 40, width: '70%' }} />
          <Skeleton style={{ height: 96, borderRadius: radius.card }} />
          <Skeleton style={{ height: 180, borderRadius: radius.card }} />
        </>
      ) : error ? (
        <ErrorBlock message={t.loadFailed} onRetry={() => refetch()} />
      ) : (
        <EmptyBlock message={t.notFound} />
      )}
    </ScrollView>
  );
}

function Details({
  document: d,
  documents,
  onGone,
}: {
  document: PrivateDocumentFull;
  /** All the viewer sees: policies in a row count together. */
  documents: PrivateDocumentFull[];
  onGone: () => void;
}) {
  const { trip } = useTrip();
  const msgs = useMessages();
  const t = msgs.documents;
  const words = t.types[d.type];
  const client = useApolloClient();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [remove, { loading: deleting }] = useMutation(DeletePrivateDocumentDocument);
  const tel = phoneToCall(d.phone);
  const who = audienceDetails(d);
  const validity = validityText(d);
  const today = todayIn(trip.timeZone);
  const warning = documentWarning(d, documents, trip, today);

  const edit = (at?: 'sharing') =>
    router.push({
      pathname: '/trips/[id]/bookings/document/edit/[documentId]',
      params: { id: trip.id, documentId: d.id, ...(at && { at }) },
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
      await remove({ variables: { id: d.id } });
    } catch (err) {
      // Already deleted, on another device or by a try whose answer was lost: it is done.
      if (codeFromError(err) !== 'NOT_FOUND') {
        setFailed(messageFromError(err, msgs.bookings.app.deleteFailed));
        return;
      }
    }
    setConfirming(false);
    onGone();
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
              {/* Left to right in Hebrew too, or the groups of a number swap places. */}
              {`\u2066${d.phone}\u2069`}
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
          {d.files.map((f) => (
            <Pressable
              key={f.id}
              accessibilityRole="link"
              accessibilityLabel={msgs.bookings.app.openFile(f.fileName, fileSize(f.sizeBytes))}
              onPress={() => void openFile(f.id)}
              style={styles.file}
            >
              <FileChip name={f.fileName} mimeType={f.mimeType} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text variant="ui" numberOfLines={1} style={{ fontFamily: font.semibold }}>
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
          busy={deleting}
          error={failed}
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
