import { ExternalIcon, MapIcon } from '../../components/Icons';
import type { DayRoute } from '../../lib/dayRoute';
import { dayRouteText } from '../../lib/dayRouteText';
import { useMessages } from '../../lib/language';

/**
 * The day's stops as a route in Google Maps (rules §2 · 03 Directions for the day): one 44px row.
 * A day that needs several links has a heading, then a row per part. On the `board`, in its narrow
 * columns, there is no heading: one link is a line, then how it goes and how many it leaves out;
 * the rest is for screen readers and in the day plan. In the day `plan` the icons line up with the
 * travel rows' under it.
 */
export function DayRouteLinks({
  route,
  out,
  today,
  on = 'day',
}: {
  route: DayRoute;
  /** Titles of the shown stops the viewer is out of: not on their route. */
  out: readonly string[];
  today: boolean;
  on?: 'day' | 'board' | 'plan';
}) {
  const t = useMessages().itinerary.route;
  const { title, about, short, shortWay, shortMissing, parts } = dayRouteText(route, out, today, t);
  const many = parts.length > 1;
  const board = on === 'board';
  const headed = many && !board;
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
        const part = board ? p.short : p;
        const name = many ? part.name : board ? short : title;
        const detail = many ? part.about : about;
        return (
          <a
            key={i}
            href={route.parts[i]!.url}
            target="_blank"
            rel="noreferrer"
            // on the board, a press here isn't the start of a drag
            onPointerDown={(e) => e.stopPropagation()}
            className={`flex min-h-11 items-center gap-2 py-1.5 text-meta text-ink-secondary no-underline hover:bg-surface-muted hover:text-ink-secondary ${
              // a part lines up with the heading's words
              headed ? 'ps-9' : 'ps-3'
            } ${
              // the travel rows' 28px, less this box's hairline
              on === 'plan' ? 'pe-6.75' : 'pe-3'
            } ${many ? 'last:rounded-b-control' : 'rounded-control'}`}
          >
            {!headed && <MapIcon size={16} className="shrink-0 text-accent-strong" />}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-bold wrap-anywhere text-accent-strong">{name}</span>{' '}
              {detail && (
                <span className={board && !many ? 'sr-only' : 'wrap-anywhere'}>{detail}</span>
              )}
              {board && many && i === 0 && <span className="sr-only"> {about}</span>}
              {/* the whole line is said above */}
              {board && !many && (shortWay || shortMissing) && (
                <span aria-hidden="true" className="wrap-anywhere">
                  {[shortWay, shortMissing].filter(Boolean).join('\u00a0· ')}
                </span>
              )}
            </span>
            <ExternalIcon size={14} className="shrink-0 text-accent-strong" />
            <span className="sr-only">{t.opensNewTab}</span>
          </a>
        );
      })}
      {/* the first part says it, by name */}
      {board && many && shortMissing && (
        <p aria-hidden="true" className="px-3 py-1.5 text-meta wrap-anywhere text-ink-secondary">
          {shortMissing}
        </p>
      )}
    </div>
  );
}
