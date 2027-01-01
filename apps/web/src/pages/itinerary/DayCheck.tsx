import { Fragment } from 'react';
import {
  AlertIcon,
  BulbIcon,
  CalendarIcon,
  CheckIcon,
  ChevronRightIcon,
} from '../../components/Icons';
import { Skeleton } from '../../components/States';
import { useMessages } from '../../lib/language';
import { planSummary, planSummaryParts } from './planText';
import { WeatherIcon } from '../overview/TripScene';
import { dayCheckNote } from './stopText';
import type { WeatherAdvice } from '../../lib/weather';
import type { DayPlan } from './queries';

/** "Day plan" over two lines, whatever they say: nothing below moves when the plans or the forecast come. */
const ROOM = 'min-h-[calc(3lh+var(--spacing)*3+2px)] text-meta';

/**
 * The day's plan under the day header (rules §2 · 03 Day check): its name, over the first thing that
 * doesn't work in its own words, else advice (the weather's first), else what the day holds. Opens
 * the day plan, which says all of it.
 */
export function DayCheck({
  plan,
  loading,
  advice,
  rain,
  unknown,
  dayName,
  onOpen,
}: {
  plan: DayPlan | undefined;
  loading: boolean;
  advice: WeatherAdvice | undefined;
  /** Rain that no plan of its own is told about (`rainyDay`). */
  rain: string | null;
  /** There is no forecast, or not yet: no check mark, which would say that all is fine. */
  unknown: boolean;
  dayName: string;
  onOpen: () => void;
}) {
  const it = useMessages().itinerary;
  if (!plan) return loading ? <Skeleton className={`${ROOM} rounded-control`} /> : null;
  if (plan.stops.length === 0) return null;
  const { bad, message, about, more, weather } = dayCheckNote(plan.stops, plan.issues, advice);
  return (
    <button
      type="button"
      onClick={onOpen}
      onPointerDown={(e) => e.stopPropagation()}
      aria-label={it.plan.dayCheck(
        dayName,
        [about && `${about}:`, message ?? rain, more].filter(Boolean).join(' '),
        planSummary(plan),
      )}
      className={`flex w-full items-center gap-2 rounded-control border px-3 py-1.5 text-start ${ROOM} ${
        bad
          ? 'border-attention bg-tint-orange text-attention-ink hover:bg-attention/60'
          : 'border-border bg-surface text-ink-secondary hover:border-border-input'
      }`}
    >
      {bad ? (
        <AlertIcon size={16} className="shrink-0" />
      ) : weather ? (
        <span className="flex text-accent-strong">
          <WeatherIcon condition={weather} night={false} size={16} />
        </span>
      ) : message ? (
        <BulbIcon size={16} className="shrink-0 text-ink-muted" />
      ) : rain ? (
        <span className="flex text-accent-strong">
          <WeatherIcon condition="RAIN" night={false} size={16} />
        </span>
      ) : unknown ? (
        <CalendarIcon size={16} className="shrink-0 text-accent-strong" />
      ) : (
        <CheckIcon size={16} className="shrink-0 text-accent-strong" />
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={bad ? '' : 'text-accent-strong'}>
          <span className="font-bold">{it.app.dayPlan}</span>
          {more && <span className="font-medium"> · {more}</span>}
        </span>
        {message ? (
          <span className={`line-clamp-2 ${bad ? 'font-bold' : 'font-medium'}`}>
            {about && (
              <>
                {/* one line at most, so a long name leaves room for what is wrong */}
                <span className="inline-block max-w-full truncate align-bottom">
                  <bdi>{about}</bdi>:
                </span>{' '}
              </>
            )}
            {message}
          </span>
        ) : (
          // Each part stays whole ("09:30–17:10" never breaks); parts wrap between.
          <span className="figures">
            {[...(rain ? [rain] : []), ...planSummaryParts(plan)].map((part, i) => (
              <Fragment key={i}>
                {i > 0 && ' · '}
                <span className="whitespace-nowrap">{part}</span>
              </Fragment>
            ))}
          </span>
        )}
      </span>
      <ChevronRightIcon size={16} className="shrink-0" />
    </button>
  );
}
