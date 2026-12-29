import { useQuery } from '@apollo/client/react';
import { Link } from 'react-router';
import { AlertIcon, PhoneIcon } from '../../components/Icons';
import { ErrorState } from '../../components/States';
import { CodePlate } from '../../components/CodePlate';
import { documentName, insuranceForOverview } from '../../lib/documents';
import { useToast } from '../../components/Toast';
import { useMessages } from '../../lib/language';
import { useTrip } from '../../lib/trip';
import { DocumentChip } from '../bookings/DocumentChip';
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
  const toast = useToast();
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
  const copy = async (number: string) => {
    try {
      await navigator.clipboard.writeText(number);
      toast(t.numberCopied(number));
    } catch {
      toast(t.copyFailed, 'error');
    }
  };
  return (
    <section
      aria-label={t.insuranceTitle}
      className="flex min-w-0 flex-wrap items-center rounded-card border border-border bg-surface"
    >
      <Link
        to={`../bookings?document=${d.id}`}
        relative="path"
        state={{ back: 1 } satisfies DialogStep}
        className="flex min-h-16 min-w-0 flex-[999_1_20rem] items-center gap-3 rounded-card py-3 ps-5 pe-3 text-ink no-underline hover:text-accent-strong focus-visible:-outline-offset-2"
      >
        <DocumentChip type="INSURANCE" />
        <span className="flex min-w-0 flex-col">
          <span className="text-body font-bold wrap-anywhere">
            <bdi>{documentName(d)}</bdi>
          </span>
          {details.map((line) => (
            <span key={String(line)} className="text-meta text-ink-muted wrap-anywhere">
              <bdi>{line}</bdi>
            </span>
          ))}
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
      {/* On a phone under the name, across the card: the number to read out, then who to call. */}
      {(d.number || tel) && (
        <div className="flex min-w-0 flex-[1_1_auto] flex-wrap items-center gap-2 px-5 pb-3 sm:justify-end sm:py-2.5 sm:ps-0 sm:pe-3">
          {d.number && (
            <CodePlate
              code={d.number}
              label={t.copyNumber(d.number)}
              onCopy={() => void copy(d.number!)}
            />
          )}
          {tel && (
            <a
              href={tel.href}
              aria-label={t.call(tel.number)}
              className="inline-flex min-h-11 flex-[1_0_auto] sm:flex-none items-center justify-center gap-2 rounded-control border-[1.5px] border-border bg-surface px-4 text-body font-bold text-ink no-underline hover:border-border-input hover:text-ink"
            >
              <PhoneIcon size={16} />
              {t.callShort}
            </a>
          )}
        </div>
      )}
    </section>
  );
}
