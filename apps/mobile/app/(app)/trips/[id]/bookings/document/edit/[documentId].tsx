import { useQuery } from '@apollo/client/react';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { PrivateDocumentForm } from '../../../../../../../src/components/PrivateDocumentForm';
import { EmptyBlock, ErrorBlock, Skeleton } from '../../../../../../../src/components/States';
import { PrivateDocumentDocument } from '../../../../../../../src/lib/documentQueries';
import { useMessages } from '../../../../../../../src/lib/language';
import { useTrip } from '../../../../../../../src/lib/trip';
import { radius, space } from '../../../../../../../src/theme/tokens';

/** Edit a private document (rules §2 · 08): the add form, filled in. Its owner only. */
export default function EditPrivateDocumentScreen() {
  const { documentId, at, from } = useLocalSearchParams<{
    documentId: string;
    at?: string;
    from?: string;
  }>();
  const { trip } = useTrip();
  const t = useMessages().documents;
  const { data, loading, error, refetch } = useQuery(PrivateDocumentDocument, {
    variables: { id: trip.id },
  });
  const found = data?.trip?.privateDocuments.find((d) => d.id === documentId && d.isMine);
  // Deleted on another device while it is edited: the form keeps what was typed.
  const [document, setDocument] = useState(found);
  if (found && found !== document) setDocument(found);
  // Back to the document, also when this screen was opened straight from a link.
  const done = (savedId = documentId) =>
    router.dismissTo({
      pathname: '/trips/[id]/bookings/document/[documentId]',
      params: { id: trip.id, documentId: savedId, ...(from && { from }) },
    });
  if (document)
    return <PrivateDocumentForm document={document} atSharing={at === 'sharing'} onDone={done} />;
  return (
    <ScrollView contentContainerStyle={{ padding: space.m, gap: space.m }}>
      {loading ? (
        <>
          <Skeleton style={{ height: 72 }} />
          <Skeleton style={{ height: 72 }} />
          <Skeleton style={{ height: 160, borderRadius: radius.card }} />
        </>
      ) : error ? (
        <ErrorBlock message={t.loadFailed} onRetry={() => refetch()} />
      ) : (
        <EmptyBlock message={t.notFound} />
      )}
    </ScrollView>
  );
}
