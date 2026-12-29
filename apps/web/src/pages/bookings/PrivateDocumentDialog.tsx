import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useBlocker } from 'react-router';
import { FileChip } from '../../components/Bits';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Dialog } from '../../components/Dialog';
import { AlertIcon, CopyIcon, PhoneIcon } from '../../components/Icons';
import { ErrorState, Skeleton } from '../../components/States';
import { useToast } from '../../components/Toast';
import { fileSize } from '../../lib/bookings';
import {
  audienceDetails,
  deleteQuestion,
  documentName,
  endsSoonAfter,
  lacksCountryCode,
  phoneToCall,
  validityText,
  documentWarning,
} from '../../lib/documents';
import { codeFromError, messageFromError } from '../../lib/errors';
import { todayIn } from '../../lib/format';
import { useMessages } from '../../lib/language';
import { useTrip } from '../../lib/trip';
import { PrivateDocumentForm } from './PrivateDocumentForm';
import {
  DeletePrivateDocumentDocument,
  PrivateDocumentDocument,
  type PrivateDocumentFull,
} from './documentQueries';

/** Where editing starts: the whole form, or at who can see it. */
export type EditStart = 'details' | 'sharing';

interface Props {
  /** Null adds a new one. */
  id: string | null;
  editing: EditStart | null;
  onEdit: (start: EditStart) => void;
  onView: () => void;
  onClose: () => void;
  onAdded: () => void;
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
  onAdded,
  returnFocus,
}: Props) {
  const { trip } = useTrip();
  const t = useMessages().documents;
  /** The button that opened the form, to go back to. */
  const [editedFrom, setEditedFrom] = useState(editing);
  if (editing && editing !== editedFrom) setEditedFrom(editing);
  const { data, loading, error, refetch } = useQuery(PrivateDocumentDocument, {
    variables: { id: trip.id },
    skip: !id,
    fetchPolicy: 'cache-and-network',
    pollInterval: id ? RENEW_LINKS_MS : 0,
  });
  const documents = data?.trip?.privateDocuments ?? [];
  const found = documents.find((d) => d.id === id);
  // Deleted on another device while it is edited: the form keeps what was typed.
  const [last, setLast] = useState(found);
  if (found && found !== last) setLast(found);
  const document = found ?? (editing ? last : undefined);
  if (!id) return <PrivateDocumentForm onClose={onClose} onSaved={onAdded} />;
  if (document && editing && document.isMine)
    return (
      <PrivateDocumentForm
        document={document}
        atSharing={editing === 'sharing'}
        onClose={onView}
        onSaved={(savedId) => (savedId === id ? onView() : onAdded())}
      />
    );
  if (document)
    return (
      <Details
        document={document}
        documents={documents}
        editedFrom={editedFrom}
        onEdit={onEdit}
        onClose={onClose}
        returnFocus={returnFocus}
      />
    );
  return (
    <Dialog open onClose={onClose} title={t.title} returnFocus={returnFocus}>
      {loading ? (
        <div className="flex flex-col gap-4" aria-busy="true">
          <Skeleton className="h-16" />
          <Skeleton className="h-32" />
        </div>
      ) : error ? (
        <ErrorState message={t.loadFailed} onRetry={() => refetch()} />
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
      <dd className="text-[0.9375rem] font-semibold wrap-anywhere">{children}</dd>
    </div>
  );
}

function Details({
  document: d,
  documents,
  editedFrom,
  onEdit,
  onClose,
  returnFocus,
}: {
  document: PrivateDocumentFull;
  /** All the viewer sees: policies in a row count together. */
  documents: PrivateDocumentFull[];
  editedFrom: EditStart | null;
  onEdit: (start: EditStart) => void;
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
  const [remove, { loading: deleting, error: deleteError, reset }] = useMutation(
    DeletePrivateDocumentDocument,
  );
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // The browser's Back waits for the answer, like Cancel does.
  const back = useBlocker(({ historyAction }) => deleting && historyAction === 'POP');
  useEffect(() => {
    if (back.state === 'blocked') back.reset();
  }, [back]);
  const tel = phoneToCall(d.phone);
  const who = audienceDetails(d);
  const validity = validityText(d);
  const today = todayIn(trip.timeZone);
  const warning = documentWarning(d, documents, trip, today);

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
    } catch (err) {
      // Already deleted, on another device or by a try whose answer was lost: it is done.
      if (codeFromError(err) !== 'NOT_FOUND') {
        // Said in the confirmation, or where they are now.
        if (!mounted.current) toast(messageFromError(err), 'error');
        return;
      }
    }
    // Another document may be open by now; this one may already show as gone.
    if (new URLSearchParams(window.location.search).get('document') === d.id) onClose();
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
            <Button
              variant="secondary"
              autoFocus={editedFrom === 'details'}
              onClick={() => onEdit('details')}
            >
              {t.edit}
            </Button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-5">
        {d.number && (
          <div className="flex flex-wrap items-center gap-3">
            {/* Copy goes under it rather than break it over more lines. */}
            <span className="flex min-w-0 flex-[1_1_11rem] flex-col">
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
                href={tel.href}
                className="flex min-h-12 items-center justify-center gap-2 rounded-control bg-sign px-4 py-2 text-[0.9375rem] font-bold text-white no-underline hover:bg-sign-raised hover:text-white"
              >
                <PhoneIcon size={18} className="shrink-0" />
                {t.call(tel.number)}
              </a>
              {/* A second number or a note beside it, which Call leaves out. */}
              {tel.number !== d.phone.trim() && (
                <p className="text-sm text-ink-secondary wrap-anywhere">
                  <bdi>{d.phone}</bdi>
                </p>
              )}
              {lacksCountryCode(d.phone) && (
                <p className="flex items-center gap-1.5 text-[0.8125rem] font-semibold text-attention-ink">
                  <AlertIcon size={14} className="shrink-0" />
                  {t.mayNotCall}
                </p>
              )}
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
              {endsSoonAfter(d, trip, today) && (
                <span className="block text-sm font-normal text-ink-secondary">
                  {t.soonAfterNote}
                </span>
              )}
            </Row>
          )}
          {d.notes && (
            <Row label={t.notes}>
              {/* Each paragraph runs its own way but stays under the label: `text-start` would follow the paragraph. */}
              <span className="text-left font-normal whitespace-pre-line text-ink-secondary [unicode-bidi:plaintext] rtl:text-right">
                {d.notes}
              </span>
            </Row>
          )}
          <Row label={who.label}>
            <span className="flex items-center justify-between gap-3">
              <span>{who.value}</span>
              {d.isMine && (
                <Button
                  variant="secondary"
                  className="shrink-0"
                  aria-label={t.changeWhoSees}
                  autoFocus={editedFrom === 'sharing'}
                  onClick={() => onEdit('sharing')}
                >
                  {t.change}
                </Button>
              )}
            </span>
          </Row>
        </dl>
        {(d.files.length > 0 || d.isMine) && (
          <section aria-labelledby="doc-files" className="flex flex-col gap-1">
            <h3 id="doc-files" className="text-[0.9375rem] font-bold">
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
          {...deleteQuestion(d)}
          confirmLabel={t.delete}
          busy={deleting}
          error={deleteError ? messageFromError(deleteError) : null}
          onClose={() => {
            setConfirming(false);
            reset();
          }}
          onConfirm={() => confirmDelete()}
        />
      )}
    </Dialog>
  );
}
