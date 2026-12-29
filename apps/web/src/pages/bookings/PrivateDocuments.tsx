import { useQuery } from '@apollo/client/react';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { Button } from '../../components/Button';
import {
  AlertIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  LockIcon,
  PlusIcon,
  UsersIcon,
} from '../../components/Icons';
import { ErrorState, Skeleton } from '../../components/States';
import {
  audienceOf,
  audienceText,
  documentName,
  endsSoonAfter,
  firstDocuments,
  foldedWarning,
  listName,
  validityText,
  documentWarning,
} from '../../lib/documents';
import { todayIn } from '../../lib/format';
import { useMessages } from '../../lib/language';
import { useTrip } from '../../lib/trip';
import { DocumentChip } from './DocumentChip';
import { Parts } from './Parts';
import { PrivateDocumentDialog, type EditStart } from './PrivateDocumentDialog';
import type { PrivateDocumentType } from '../../gql/graphql';
import { PrivateDocumentsDocument } from './documentQueries';

const LIST_TITLE = 'private-documents';
/** Closing a document goes back in the browser's history, which takes a moment. */
const SETTLED_MS = 150;
const rowId = (documentId: string) => `private-document-${documentId}`;

/**
 * What a document's address remembers: how many steps back it was opened, from its details, and what
 * a new one is when that is known.
 */
export interface DialogStep {
  back?: number;
  overDetails?: boolean;
  type?: PrivateDocumentType;
}

const NewPill = ({ children }: { children: ReactNode }) => (
  <span className="rounded-chip bg-accent-tint px-1.5 py-0.5 text-xs font-extrabold text-accent-strong">
    {children}
  </span>
);

/**
 * Private documents on Bookings — rules §2 · 08: the viewer's own papers for the trip and the ones
 * shared with them. `?document=:id` opens one, `?document=new` adds one, `&edit` edits it,
 * `&edit=sharing` from who can see it.
 */
export function PrivateDocuments() {
  const { trip } = useTrip();
  const t = useMessages().documents;
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const step = useLocation().state as DialogStep | null;
  const { data, loading, refetch } = useQuery(PrivateDocumentsDocument, {
    variables: { id: trip.id },
    // Sharing sends no live update (it would say that a private document exists).
    fetchPolicy: 'cache-and-network',
  });
  const documents = data?.trip?.privateDocuments;
  const open = params.get('document');
  const today = todayIn(trip.timeZone);
  // On a phone the list is one row until asked for: it would push today's bookings off the screen.
  const [unfolded, setUnfolded] = useState(false);
  // Closing a document goes back to its row, so the row has to be there.
  if (open && !unfolded) setUnfolded(true);
  const folds = (documents?.length ?? 0) > 1;
  const fresh = documents?.filter((d) => d.isNew).length ?? 0;
  const short = foldedWarning(documents ?? [], trip, today);
  // On a wider screen a long list starts with a few of them, for the same reason.
  const [all, setAll] = useState(false);
  const first = firstDocuments(documents ?? [], trip, today);
  const long = first.size < (documents?.length ?? 0);

  /** The page's address with another document, or none, open; the bookings filter stays. */
  const search = (document: string | null, edit?: EditStart) => {
    const next = new URLSearchParams();
    const type = params.get('type');
    if (type) next.set('type', type);
    if (document) next.set('document', document);
    if (edit) next.set('edit', edit === 'sharing' ? edit : '');
    return next;
  };

  /** Back to where it was opened from, the Overview too; opened by its address, to the list. */
  const close = () =>
    step?.back ? void navigate(-step.back) : setParams(search(null), { replace: true });

  // The one just added may have landed far down the list: go to it, and tint it for a moment.
  const [added, setAdded] = useState<string | null>(null);
  useEffect(() => {
    if (!added || open) return;
    const row = document.getElementById(rowId(added));
    row?.focus({ preventScroll: true });
    // After the browser has put back where the page was scrolled to.
    const scroll = setTimeout(() => row?.scrollIntoView?.({ block: 'center' }), SETTLED_MS);
    const timer = setTimeout(() => setAdded(null), 3000);
    return () => {
      clearTimeout(scroll);
      clearTimeout(timer);
    };
  }, [added, open]);

  // The row of a deleted one goes, and the keyboard focus with it.
  const [deleted, setDeleted] = useState(false);
  useEffect(() => {
    if (!deleted || open) return;
    const timer = setTimeout(() => {
      if (document.activeElement === document.body) document.getElementById(LIST_TITLE)?.focus();
      setDeleted(false);
    }, SETTLED_MS);
    return () => clearTimeout(timer);
  }, [deleted, open]);

  const add = (
    <Button
      variant="secondary"
      className="max-w-full max-sm:px-3"
      onClick={() => setParams(search('new'), { state: { back: 1 } satisfies DialogStep })}
    >
      <PlusIcon size={16} />
      {t.add}
    </Button>
  );

  return (
    <section aria-labelledby={LIST_TITLE} className="flex flex-col gap-2">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2
          id={LIST_TITLE}
          tabIndex={-1}
          className="flex items-center gap-2 text-body font-extrabold text-ink-secondary"
        >
          <LockIcon size={16} className="shrink-0" />
          {t.title}
        </h2>
        {!!documents?.length && add}
      </div>
      {!documents && loading ? (
        <div role="status" aria-label={t.loading}>
          <Skeleton className="h-16" />
        </div>
      ) : !documents ? (
        <ErrorState message={t.loadFailed} onRetry={() => refetch()} />
      ) : documents.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-dashed border-border-input p-4">
          <p className="min-w-0 flex-[1_1_240px] text-sm text-ink-secondary">{t.empty}</p>
          {add}
        </div>
      ) : (
        <div className="overflow-hidden rounded-card border border-border bg-surface">
          {folds && (
            <button
              type="button"
              aria-expanded={unfolded}
              onClick={() => setUnfolded(!unfolded)}
              className="flex min-h-16 w-full items-center gap-4 px-4 py-3 text-start hover:bg-accent-tint/40 focus-visible:-outline-offset-2 sm:hidden"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex flex-wrap items-center gap-2 text-body font-bold">
                  {t.documentCount(documents.length)}
                  {!unfolded && fresh > 0 && <NewPill>{t.newCount(fresh)}</NewPill>}
                </span>
                {!unfolded && (
                  <span className="truncate text-meta text-ink-secondary">
                    {documents.map((d, i) => (
                      <Fragment key={d.id}>
                        {i > 0 && ', '}
                        <bdi>{documentName(d)}</bdi>
                      </Fragment>
                    ))}
                  </span>
                )}
                {!unfolded && short && (
                  <span className="flex items-center gap-1.5 text-meta font-semibold text-attention-ink">
                    <AlertIcon size={14} className="shrink-0" />
                    <span className="min-w-0 wrap-anywhere">
                      <Parts parts={short} />
                    </span>
                  </span>
                )}
              </span>
              <ChevronDownIcon
                size={18}
                className={`shrink-0 text-ink-muted motion-safe:transition-transform motion-safe:duration-200 ${unfolded ? 'rotate-180' : ''}`}
              />
            </button>
          )}
          <ul
            className={
              folds ? (unfolded ? 'max-sm:border-t max-sm:border-border' : 'max-sm:hidden') : ''
            }
          >
            {documents.map((d) => {
              const warning = documentWarning(d, documents, trip, today);
              const { name, hasIssuer } = listName(d, documents);
              const meta = [
                !hasIssuer && d.issuer,
                !warning && validityText(d),
                !warning && endsSoonAfter(d, trip, today) && t.soonAfter,
                d.files.length > 0 && t.fileCount(d.files.length),
              ].filter((part): part is string => !!part);
              const Who = d.isMine && audienceOf(d) === 'ME' ? LockIcon : UsersIcon;
              return (
                <li
                  key={d.id}
                  className={`border-t border-border motion-safe:transition-colors motion-safe:duration-(--duration-slide) first:border-t-0 ${d.id === added ? 'bg-accent-tint' : ''} ${all || first.has(d.id) ? '' : 'sm:hidden'}`}
                >
                  <Link
                    id={rowId(d.id)}
                    to={{ search: search(d.id).toString() }}
                    state={{ back: 1 } satisfies DialogStep}
                    className="flex min-h-16 items-center gap-4 px-4 py-3 text-ink no-underline max-[20rem]:gap-2 hover:bg-accent-tint/40 hover:text-ink focus-visible:-outline-offset-2 sm:px-5"
                  >
                    <DocumentChip type={d.type} />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                        <span className="line-clamp-4 text-body font-bold wrap-anywhere">
                          <bdi>{name}</bdi>
                        </span>
                        {d.isNew && <NewPill>{t.isNew}</NewPill>}
                        <span className="flex items-center gap-1.5 text-meta text-ink-muted">
                          <Who size={14} className="shrink-0" />
                          <bdi>{audienceText(d)}</bdi>
                        </span>
                      </span>
                      {meta.length > 0 && (
                        <span className="line-clamp-3 text-meta text-ink-secondary wrap-anywhere">
                          <Parts parts={meta} />
                        </span>
                      )}
                      {warning && (
                        <span className="flex items-center gap-1.5 text-meta font-semibold text-attention-ink">
                          <AlertIcon size={14} className="shrink-0" />
                          {warning}
                        </span>
                      )}
                    </span>
                    <ChevronRightIcon size={18} className="shrink-0 text-ink-muted" />
                  </Link>
                </li>
              );
            })}
          </ul>
          {long && (
            <button
              type="button"
              aria-expanded={all}
              onClick={() => setAll(!all)}
              className="flex min-h-12 w-full items-center justify-center border-t border-border px-4 text-sm font-bold text-accent-strong hover:bg-accent-tint/40 focus-visible:-outline-offset-2 max-sm:hidden"
            >
              {all ? t.showFewer : t.showAll(documents.length)}
            </button>
          )}
        </div>
      )}
      {open && (
        <PrivateDocumentDialog
          key={open}
          id={open === 'new' ? null : open}
          editing={
            !params.has('edit') ? null : params.get('edit') === 'sharing' ? 'sharing' : 'details'
          }
          onEdit={(start) =>
            setParams(search(open, start), {
              state: { overDetails: true, back: step?.back && step.back + 1 } satisfies DialogStep,
            })
          }
          onView={() =>
            step?.overDetails ? void navigate(-1) : setParams(search(open), { replace: true })
          }
          onClose={close}
          newType={step?.type ?? null}
          onAdded={(id) => {
            setAll(true); // so the new one shows
            setAdded(id);
            // One added again while it was edited is only in the list, wherever that was opened from.
            if (open === 'new') close();
            else setParams(search(null), { replace: true });
          }}
          onAddPolicy={() =>
            setParams(search('new'), {
              state: { back: (step?.back ?? 0) + 1, type: 'INSURANCE' } satisfies DialogStep,
            })
          }
          onDeleted={() => {
            setDeleted(true);
            close();
          }}
          returnFocus={() => {
            const row = document.getElementById(rowId(open));
            // One opened by its address may be among those not shown yet.
            return row?.getClientRects().length ? row : document.getElementById(LIST_TITLE);
          }}
        />
      )}
    </section>
  );
}
