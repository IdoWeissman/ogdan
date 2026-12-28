import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { useState, type ReactNode } from 'react';
import { FileChip } from '../../components/Bits';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Dialog } from '../../components/Dialog';
import { AlertIcon, CopyIcon, PhoneIcon } from '../../components/Icons';
import { ErrorState, Skeleton } from '../../components/States';
import { useToast } from '../../components/Toast';
import { fileSize } from '../../lib/bookings';
import {
  audienceOf,
  audienceText,
  documentName,
  telHref,
  validityText,
  validityWarning,
} from '../../lib/documents';
import { messageFromError } from '../../lib/errors';
import { todayIn } from '../../lib/format';
import { useMessages } from '../../lib/language';
import { useTrip } from '../../lib/trip';
import { PrivateDocumentForm } from './PrivateDocumentForm';
import {
  DeletePrivateDocumentDocument,
  PrivateDocumentDocument,
  type PrivateDocumentFull,
} from './documentQueries';

interface Props {
  /** Null adds a new one. */
  id: string | null;
  editing: boolean;
  onEdit: () => void;
  onView: () => void;
  onClose: () => void;
  returnFocus: () => HTMLElement | null;
}

/** File links last 5 minutes: fetch new ones before that while the dialog is open. */
const RENEW_LINKS_MS = 4 * 60_000;

export function PrivateDocumentDialog({
  id,
  editing,
  onEdit,
  onView,
  onClose,
  returnFocus,
}: Props) {
  const { trip } = useTrip();
  const t = useMessages().documents;
  const { data, loading, error, refetch } = useQuery(PrivateDocumentDocument, {
    variables: { id: trip.id },
    skip: !id,
    fetchPolicy: 'cache-and-network',
    pollInterval: id ? RENEW_LINKS_MS : 0,
  });
  if (!id) return <PrivateDocumentForm onClose={onClose} onSaved={onClose} />;

  const document = data?.trip?.privateDocuments.find((d) => d.id === id);
  if (document && editing && document.isMine)
    return <PrivateDocumentForm document={document} onClose={onView} onSaved={onView} />;
  if (document)
    return (
      <Details document={document} onEdit={onEdit} onClose={onClose} returnFocus={returnFocus} />
    );
  return (
    <Dialog open onClose={onClose} title={t.title} returnFocus={returnFocus}>
      {loading ? (
        <div className="flex flex-col gap-4" aria-busy="true">
          <Skeleton className="h-16" />
          <Skeleton className="h-32" />
        </div>
      ) : error ? (
        <ErrorState message={t.loadFailed} onRetry={() => void refetch()} />
      ) : (
        <p className="text-sm text-ink-secondary">{t.notFound}</p>
      )}
    </Dialog>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="text-[15px] font-semibold wrap-anywhere">{children}</dd>
    </div>
  );
}

function Details({
  document: d,
  onEdit,
  onClose,
  returnFocus,
}: {
  document: PrivateDocumentFull;
  onEdit: () => void;
  onClose: () => void;
  returnFocus: () => HTMLElement | null;
}) {
  const { trip } = useTrip();
  const msgs = useMessages();
  const t = msgs.documents;
  const words = t.types[d.type];
  const client = useApolloClient();
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [remove, { loading: deleting, error: deleteError }] = useMutation(
    DeletePrivateDocumentDocument,
  );
  const tel = telHref(d.phone);
  const validity = validityText(d);
  const warning = validityWarning(d, trip, todayIn(trip.timeZone));

  async function copy(number: string) {
    try {
      await navigator.clipboard.writeText(number);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast(t.copyFailed, 'error');
    }
  }

  async function confirmDelete() {
    try {
      await remove({ variables: { id: d.id } });
    } catch {
      return; // said in the confirmation
    }
    onClose();
    toast(t.deleted);
    client.cache.evict({ id: client.cache.identify({ __typename: 'PrivateDocument', id: d.id }) });
    client.cache.gc();
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={documentName(d)}
      returnFocus={returnFocus}
      footer={
        d.isMine && (
          <>
            <Button variant="destructive" className="me-auto" onClick={() => setConfirming(true)}>
              {t.delete}
            </Button>
            <Button variant="secondary" onClick={onEdit}>
              {t.edit}
            </Button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-5">
        {d.number && (
          <div className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 flex-col">
              <span className="text-xs text-ink-muted">{words.number}</span>
              <span className="font-mono text-lg font-bold tracking-[0.04em] break-all">
                <bdi dir="ltr">{d.number}</bdi>
              </span>
            </span>
            <Button
              variant="secondary"
              aria-label={copied ? t.copied : t.copyNumber(d.number)}
              onClick={() => void copy(d.number!)}
            >
              <CopyIcon size={16} />
              <span aria-live="polite">{copied ? t.copied : msgs.bookings.detail.copy}</span>
            </Button>
          </div>
        )}
        {d.phone &&
          (tel ? (
            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-ink-muted">{words.phone}</span>
              <a
                href={tel}
                className="flex min-h-12 items-center justify-center gap-2 rounded-control bg-sign px-4 text-[15px] font-bold text-white no-underline hover:bg-sign-raised hover:text-white"
              >
                <PhoneIcon size={18} />
                {t.call(d.phone)}
              </a>
            </div>
          ) : (
            <dl>
              <Row label={words.phone}>{d.phone}</Row>
            </dl>
          ))}
        <dl className="flex flex-col gap-4">
          {d.issuer && (
            <Row label={words.issuer}>
              <bdi>{d.issuer}</bdi>
            </Row>
          )}
          {validity && (
            <Row label={t.valid}>
              {validity}
              {warning && (
                <span className="flex items-center gap-1.5 text-sm text-attention-ink">
                  <AlertIcon size={16} className="shrink-0" />
                  {warning}
                </span>
              )}
            </Row>
          )}
          {d.notes && (
            <Row label={t.notes}>
              <span className="font-normal whitespace-pre-line text-ink-secondary">{d.notes}</span>
            </Row>
          )}
          <Row label={d.isMine ? t.whoSees : t.sharedByLabel}>
            {/* By name, so the owner can check who it reached. */}
            {d.isMine && audienceOf(d) === 'SOME'
              ? [t.you, ...d.sharedWith.map((u) => u.name)].join(', ')
              : d.isMine
                ? audienceText(d)
                : d.owner.name}
          </Row>
        </dl>
        {(d.files.length > 0 || d.isMine) && (
          <section aria-labelledby="doc-files" className="flex flex-col gap-1">
            <h3 id="doc-files" className="text-[15px] font-bold">
              {t.files}
            </h3>
            {d.files.length === 0 && <p className="text-sm text-ink-muted">{t.noFiles}</p>}
            {d.files.map((f) => (
              <a
                key={f.id}
                href={f.url}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-14 items-center gap-3 text-ink no-underline"
              >
                <FileChip name={f.fileName} mimeType={f.mimeType} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold">
                    <bdi>{f.fileName}</bdi>
                  </span>
                  <span className="text-xs text-ink-muted">
                    {fileSize(f.sizeBytes)} · {msgs.bookings.app.open}
                  </span>
                </span>
              </a>
            ))}
          </section>
        )}
      </div>
      {confirming && (
        <ConfirmDialog
          title={t.deleteTitle}
          body={t.deleteBody}
          confirmLabel={t.delete}
          busy={deleting}
          error={deleteError ? messageFromError(deleteError) : null}
          onClose={() => setConfirming(false)}
          onConfirm={() => void confirmDelete()}
        />
      )}
    </Dialog>
  );
}
