import { Link } from 'react-router';
import { Button } from '../components/Button';
import { useMessages } from '../lib/language';
import { refreshPage } from '../lib/newVersion';
import { useHoldNotice } from '../lib/noticeHold';

/**
 * In place of a screen that couldn't be shown: its files were replaced by a newer version, or it
 * broke (which an old tab talking to a newer server can cause). Both start with a refresh.
 */
export function PageErrorPage() {
  const t = useMessages();
  useHoldNotice(true); // one Refresh is enough
  return (
    <main className="mx-auto max-w-xl px-4 py-24">
      <div
        role="alert"
        className="flex flex-col items-center gap-3 rounded-card border border-border bg-surface px-6 py-10 text-center"
      >
        <h1 className="text-card-title font-bold">{t.update.pageFailed}</h1>
        <p className="text-sm text-ink-muted">{t.update.pageFailedBody}</p>
        <Button onClick={refreshPage}>{t.update.refresh}</Button>
        <Link to="/" className="inline-flex min-h-11 items-center font-semibold text-accent">
          {t.shell.backToTrips}
        </Link>
      </div>
    </main>
  );
}
