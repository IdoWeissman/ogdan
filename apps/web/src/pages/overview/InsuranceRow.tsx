import { useQuery } from '@apollo/client/react';
import { Link } from 'react-router';
import { AlertIcon, PhoneIcon } from '../../components/Icons';
import { ErrorState } from '../../components/States';
import { DOCUMENT_CODES, documentName, insuranceForOverview } from '../../lib/documents';
import { useMessages } from '../../lib/language';
import { useTrip } from '../../lib/trip';
import type { DialogStep } from '../bookings/PrivateDocuments';
import { PrivateDocumentsDocument } from '../bookings/documentQueries';

/**
 * During the trip: whose insurance to call, one tap from the Overview (rules §2 · 10), or that the
 * viewer's own doesn't cover it, which it says before the trip too. Asked for on
 * its own, so it is never part of the overview kept on this device; absent until it has loaded, and
 * it says so when it can't, or it would look like having no insurance.
 */
export function InsuranceRow({ today }: { today: string }) {
  const { trip } = useTrip();
  const t = useMessages().documents;
  const { data, error, refetch } = useQuery(PrivateDocumentsDocument, {
    variables: { id: trip.id },
    fetchPolicy: 'cache-and-network',
  });
  if (error && !data && today < trip.startDate.slice(0, 10)) return null;
  if (error && !data) return <ErrorState message={t.insuranceFailed} onRetry={() => refetch()} />;
  const shown = insuranceForOverview(data?.trip?.privateDocuments ?? [], trip, today);
  if (!shown) return null;
  const { document: d, warnings, tel } = shown;
  const details = [d.issuer, !d.isMine && t.sharedBy(d.owner.name)].filter(Boolean);
  return (
    <section
      aria-label={t.insuranceTitle}
      className="flex min-w-0 flex-wrap items-center rounded-card border border-border bg-surface pe-3"
    >
      {/* With large text there is no room beside the name: Call goes under it, full width. */}
      <Link
        to={`../bookings?document=${d.id}`}
        relative="path"
        state={{ back: 1 } satisfies DialogStep}
        className="flex min-h-16 min-w-0 flex-[999_1_13rem] items-center gap-3 rounded-card py-3 ps-5 text-ink no-underline hover:text-accent-strong focus-visible:-outline-offset-2"
      >
        <span
          aria-hidden="true"
          className="w-12 shrink-0 rounded-chip max-[15rem]:hidden bg-accent-tint py-0.5 text-center text-xs font-extrabold tracking-[0.04em] text-accent-strong"
        >
          {DOCUMENT_CODES.INSURANCE}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-body font-bold wrap-anywhere">
            <bdi>{documentName(d)}</bdi>
          </span>
          {details.map((line) => (
            <span key={String(line)} className="text-meta text-ink-muted wrap-anywhere">
              <bdi>{line}</bdi>
            </span>
          ))}
          {d.number && (
            <span className="text-meta text-ink-muted wrap-anywhere">
              {t.types.INSURANCE.number}{' '}
              <bdi dir="ltr" className="font-mono font-bold text-ink">
                {d.number}
              </bdi>
            </span>
          )}
          {warnings.map((line) => (
            <span
              key={line}
              className="flex items-center gap-1.5 text-meta font-semibold text-attention-ink"
            >
              <AlertIcon size={14} className="shrink-0" />
              {line}
            </span>
          ))}
        </span>
      </Link>
      {tel && (
        <a
          href={tel.href}
          aria-label={t.call(tel.number)}
          className="my-2.5 ms-3 inline-flex min-h-11 flex-[1_0_auto] items-center justify-center gap-2 rounded-control border-[1.5px] border-border bg-surface px-4 text-body font-bold text-ink no-underline hover:border-border-input hover:text-ink"
        >
          <PhoneIcon size={16} />
          {t.callShort}
        </a>
      )}
    </section>
  );
}
