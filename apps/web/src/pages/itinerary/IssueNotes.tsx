import { AlertIcon, BulbIcon } from '../../components/Icons';
import { useMessages } from '../../lib/language';
import { WeatherIcon } from '../overview/TripScene';
import type { PlanNote } from './queries';

/**
 * What the day plan noticed. A problem (closed, no time to get there) wears the attention colour;
 * advice (a full day, no lunch) is quiet, so it never reads as an error (rules §2 · 03). The
 * forecast's has the weather's own icon.
 */
export function IssueNotes({
  issues,
  size = 'md',
}: {
  issues?: Omit<PlanNote, 'activityId'>[];
  size?: 'sm' | 'md';
}) {
  if (!issues?.length) return null;
  return (
    <ul className="flex flex-col gap-1.5">
      {[...issues]
        .sort((x, y) => Number(y.blocking) - Number(x.blocking))
        .map((i, n) => (
          <li
            key={n}
            className={`flex items-start gap-1.5 ${size === 'sm' ? 'text-xs' : 'text-sm'} ${
              i.blocking ? 'font-semibold text-attention-ink' : 'text-ink-secondary'
            }`}
          >
            {i.blocking ? (
              <AlertIcon size={16} className="mt-px shrink-0" />
            ) : i.weather ? (
              <span className="mt-px flex text-accent-strong">
                <WeatherIcon condition={i.weather} night={false} size={16} />
              </span>
            ) : (
              <BulbIcon size={16} className="mt-px shrink-0 text-ink-muted" />
            )}
            {i.message}
          </li>
        ))}
    </ul>
  );
}

export interface WayOut {
  label: string;
  /** The plan whose backups it leads to (`backupsFocus`). */
  backupsOf?: string;
  onClick: () => void;
}

/** What to do about the weather that falls on a plan, under the note's words, past its icon. */
export function WaysOut({ ways, title }: { ways: readonly WayOut[]; title: string }) {
  const t = useMessages().itinerary.backups;
  if (!ways.length) return null;
  return (
    <div className="-mb-2 flex flex-wrap gap-x-5 ps-5.5">
      {ways.map(({ label, backupsOf, onClick }) => (
        <button
          key={label}
          data-backups-of={backupsOf}
          type="button"
          onClick={onClick}
          className="min-h-11 min-w-11 rounded-control text-start text-sm font-bold wrap-anywhere text-accent-strong hover:text-accent-hover"
        >
          {label}
          <span className="sr-only">{t.forTitle(title)}</span>
        </button>
      ))}
    </div>
  );
}
