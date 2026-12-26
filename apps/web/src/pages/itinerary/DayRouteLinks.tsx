import { ExternalIcon, MapIcon } from '../../components/Icons';
import type { DayRoute } from '../../lib/dayRoute';
import { dayRouteText } from '../../lib/dayRouteText';
import { useMessages } from '../../lib/language';

/**
 * The day's stops as a route in Google Maps (rules §2 · 03 Directions for the day): one 44px row.
 * A day that needs several links has a heading, then a row per part. `compact` is for the board's
 * narrow columns: one line per link, the rest for screen readers and in the day plan.
 */
export function DayRouteLinks({
  route,
  out,
  today,
  compact = false,
}: {
  route: DayRoute;
  /** Titles of the shown stops the viewer is out of: not on their route. */
  out: readonly string[];
  today: boolean;
  compact?: boolean;
}) {
  const t = useMessages().itinerary.route;
  const { title, about, parts } = dayRouteText(route, out, today, t);
  const many = parts.length > 1;
  const headed = many && !compact;
  return (
    <div className="flex flex-col divide-y divide-border rounded-control border border-border bg-surface">
      {headed && (
        <p className="flex items-center gap-2 px-3 py-1.5 text-meta text-ink-secondary">
          <MapIcon size={16} className="shrink-0 text-accent-strong" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-bold text-ink">{title}</span>
            <span className="wrap-anywhere">{about}</span>
          </span>
        </p>
      )}
      {parts.map((p, i) => {
        const detail = headed ? p.about : about;
        return (
          <a
            key={i}
            href={route.parts[i]!.url}
            target="_blank"
            rel="noreferrer"
            // on the board, a press here isn't the start of a drag
            onPointerDown={(e) => e.stopPropagation()}
            className={`flex min-h-11 items-center gap-2 py-1.5 pe-3 text-meta text-ink-secondary no-underline hover:bg-surface-muted hover:text-ink-secondary ${
              // a part lines up with the heading's words
              headed ? 'ps-9' : 'ps-3'
            } ${many ? 'last:rounded-b-control' : 'rounded-control'}`}
          >
            {!headed && <MapIcon size={16} className="shrink-0 text-accent-strong" />}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-bold wrap-anywhere text-accent-strong">
                {compact ? p.short : headed ? p.name : title}
              </span>{' '}
              {detail && <span className={compact ? 'sr-only' : 'wrap-anywhere'}>{detail}</span>}
            </span>
            <ExternalIcon size={14} className="shrink-0 text-accent-strong" />
            <span className="sr-only">{t.opensNewTab}</span>
          </a>
        );
      })}
    </div>
  );
}
