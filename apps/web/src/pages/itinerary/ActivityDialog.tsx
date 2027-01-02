import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { SelectField } from '../../components/Fields';
import { CalendarIcon, ExternalIcon, PencilIcon, TrashIcon } from '../../components/Icons';
import { PlaceSheet } from '../../components/PlaceSheet';
import { asksWho } from '../../lib/joining';
import { activityDirections, linkText } from '../../lib/activityForm';
import { BOOKING_TYPES } from '../../lib/bookings';
import { lookUpUrl, MAX_BACKUPS, takesBackups } from '../../lib/backups';
import { useMessages } from '../../lib/language';
import { costText } from '../../lib/planCost';
import { hourPassed, whenText } from '../../lib/partOfDay';
import { useTrip } from '../../lib/trip';
import { useMaps } from '../../lib/maps';
import { backupNotes, dayOption, type TripForecast } from '../../lib/weather';
import type { SelectOption } from '../../components/Select';
import { WeatherIcon } from '../overview/TripScene';
import { BackupsSection, type BackupActions } from './Backups';
import type { Column } from './Board';
import { dayTitle, moveOptions } from './days';
import { IssueNotes, WaysOut, type WayOut } from './IssueNotes';
import { durationText } from './planText';
import type { ItineraryActivity, PlanNote } from './queries';
import { useAnswer } from './useAnswer';
import { AnswerButtons, WhosJoining } from './WhosJoining';

interface Props {
  activity: ItineraryActivity;
  column: Column;
  columns: Column[];
  /** What the days to move to say. */
  forecast: TripForecast;
  issues?: PlanNote[];
  canEdit: boolean;
  /** A booked plan moves with its booking, and a finished one stays where it happened. */
  movable: boolean;
  /** Opens there, instead of at the top. */
  startAt?: 'backups' | 'move';
  /** Its day is over: who joined is a record now. */
  over: boolean;
  onEdit: () => void;
  onMove: (columnId: string) => void;
  onRemove: () => void;
  removing: boolean;
  /** Why Remove didn't work. */
  failed?: string | null;
  /** This one is a backup of that plan: shown at its day and time, with the way to do it instead. */
  backupOf?: ItineraryActivity;
  backups: BackupActions;
  /** Does it instead of that plan. */
  onInstead?: () => void;
  /** Without it (viewers, a plan that's over) nothing can be added. */
  onAddBackup?: () => void;
  onPickBackup?: () => void;
  onSuggestBackups?: () => void;
  onClose: () => void;
  /** Where focus goes when the card it opened from is gone, or there was none (a link). */
  returnFocus: () => HTMLElement | null;
}

const LINK =
  // the 44px target reaches into the gaps around it, so the rows stay evenly spaced
  '-my-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-accent-strong underline-offset-2 hover:underline';

/** Opens the sheet at this part of it. As a ref: the dialog's content comes after its first render. */
const startHere = (part: HTMLDivElement | null) => {
  part?.scrollIntoView({ block: 'start' });
  part?.querySelector('button')?.focus({ preventScroll: true });
};

/** Days to move to, each with its forecast, so the dry ones can be told apart. */
const withForecast = (
  options: SelectOption[],
  columns: Column[],
  forecast: TripForecast,
): SelectOption[] =>
  options.map((o) => {
    const date = columns.find((c) => c.id === o.value)?.day?.date;
    const says = date && dayOption(date, forecast);
    if (!says) return o;
    return {
      ...o,
      detail: says.detail,
      detailIcon: says.icon ? (
        <WeatherIcon {...says.icon} size={16} />
      ) : (
        <CalendarIcon size={16} className="text-ink-muted" />
      ),
    };
  });

/** An opened activity — rules §2 · 03 Activity sheet: everything about it, and what to do with it. */
export function ActivityDialog({
  activity: a,
  column,
  columns,
  forecast,
  issues: told,
  canEdit,
  movable,
  startAt,
  over,
  onEdit,
  onMove,
  onRemove,
  removing,
  failed,
  backupOf,
  backups,
  onInstead,
  onAddBackup,
  onPickBackup,
  onSuggestBackups,
  onClose,
  returnFocus,
}: Props) {
  const msgs = useMessages();
  const m = msgs.itinerary;
  const t = m.sheet;
  const { trip } = useTrip();
  const { placesEnabled } = useMaps();
  const [placeOpen, setPlaceOpen] = useState(false);
  const directions = activityDirections(a, trip.destination, column.day?.date.slice(0, 10));
  /** Its own, or the one it's done instead of. */
  const booking = a.booking ?? a.replacedBooking;
  const group = !backupOf && asksWho(a, trip.members.length);
  const asks = group && !over;
  const answer = useAnswer(a);
  /** What was said when the days to move to opened: a late forecast must not move that list. */
  const [held, setHeld] = useState<{ issues: typeof told } | null>(null);
  const issues = held && movable ? held.issues : told;
  /** Where the links under the weather's note go; each press starts that part anew. */
  const [goTo, setGoTo] = useState({ at: startAt, press: 0 });
  const go = (at: typeof startAt) => setGoTo(({ press }) => ({ at, press: press + 1 }));
  const at = goTo.press ? goTo.at : startAt;
  // on to a backup and back: nothing opens by itself again
  const [shownId, setShownId] = useState(a.id);
  if (shownId !== a.id) {
    setShownId(a.id);
    setGoTo({ at: undefined, press: 0 });
    setHeld(null);
  }
  const passed = hourPassed(a, forecast.now.time);
  const inWeather = !backupOf && issues?.some((i) => i.weather);
  const waysOut: WayOut[] = [];
  if (inWeather && takesBackups(a)) {
    if (a.backups[0])
      waysOut.push({
        label: m.dayPlan.seeBackups(a.backups[0].title, a.backups.length),
        onClick: () => go('backups'),
      });
    if (onSuggestBackups && a.backups.length < MAX_BACKUPS)
      waysOut.push({ label: m.backups.suggest, onClick: onSuggestBackups });
    if (!a.backups[0] && onAddBackup) waysOut.push({ label: m.backups.add, onClick: onAddBackup });
  }
  if (inWeather && movable)
    waysOut.push({
      label: m.moveToAnother,
      onClick: () => go('move'),
    });
  /** Something else leads: managing it comes after the details. */
  const manageBelow = asks || !!onInstead;
  const manage = canEdit && (
    <>
      <Button
        variant="destructive"
        className="-ms-3 me-auto px-3"
        disabled={removing}
        onClick={onRemove}
      >
        <TrashIcon size={16} />
        {t.remove}
      </Button>
      <Button variant={manageBelow ? 'secondary' : 'primary'} onClick={onEdit}>
        <PencilIcon size={16} />
        {t.edit}
      </Button>
    </>
  );
  return (
    <Dialog
      open
      onClose={onClose}
      title={a.title}
      // the common answer sits within thumb's reach; managing the activity comes after it
      footer={
        asks ? (
          <AnswerButtons activity={a} answer={answer} />
        ) : onInstead ? (
          <Button
            className="w-full"
            aria-busy={!!backups.switching}
            onClick={() => !backups.switching && onInstead()}
          >
            {backups.switching === a.id ? m.backups.switching : m.backups.instead}
          </Button>
        ) : (
          manage
        )
      }
      returnFocus={returnFocus}
    >
      <div className="flex flex-col gap-4">
        {!!issues?.length && (
          <div className="flex flex-col gap-1">
            <IssueNotes issues={issues} />
            <WaysOut ways={waysOut} title={a.title} />
          </div>
        )}
        {backupOf && (
          <p className="text-sm text-ink-secondary">
            {m.backups.inCaseOf(backupOf.title)}
            {onInstead && trip.members.length > 1 && ` ${m.backups.forEveryone}`}
            {onInstead && backupOf.booking && ` ${m.backups.bookingStays(backupOf.title)}`}
          </p>
        )}
        {a.suggestedByAi && (
          <div>
            <p className="text-sm text-ink-secondary">
              {a.openWhenAdded ? m.backups.aiCheckOpen : m.backups.aiCheck}
            </p>
            <div className="flex flex-wrap gap-x-5">
              <a
                className={`${LINK} my-0!`}
                href={lookUpUrl(a, trip.destination)}
                target="_blank"
                rel="noreferrer"
              >
                {m.backups.lookUp}
                <ExternalIcon size={14} />
                <span className="sr-only">
                  {m.backups.forTitle(a.title)}
                  {t.opensNewTab}
                </span>
              </a>
              {/* the form starts on What, where places are searched */}
              {canEdit && !a.place && placesEnabled && (
                <button type="button" className={`${LINK} my-0!`} onClick={onEdit}>
                  {m.backups.choosePlace}
                  <span className="sr-only">{m.backups.forTitle(a.title)}</span>
                </button>
              )}
            </div>
          </div>
        )}
        {group && (
          <WhosJoining
            activity={a}
            over={over}
            onClear={asks ? () => answer.give(null) : undefined}
          />
        )}
        <dl className="flex flex-col gap-3">
          <Row label={t.when}>
            {dayTitle(column)}
            <span className="figures"> · {whenText(a) ?? m.anyTime}</span>
          </Row>
          {a.durationMinutes && <Row label={t.takes}>{durationText(a.durationMinutes)}</Row>}
          {(a.location || a.place) && (
            <Row label={t.where}>
              {a.location && (
                <bdi dir="auto" className="wrap-anywhere">
                  {a.location}
                </bdi>
              )}
              <span className="flex flex-wrap gap-x-5">
                {a.place && (
                  <button type="button" className={LINK} onClick={() => setPlaceOpen(true)}>
                    {m.placeDetails}
                  </button>
                )}
                {directions && (
                  <a className={LINK} href={directions} target="_blank" rel="noreferrer">
                    {msgs.overview.directions}
                    <ExternalIcon size={14} />
                    <span className="sr-only">
                      {t.directionsFor(a.title)}
                      {t.opensNewTab}
                    </span>
                  </a>
                )}
              </span>
            </Row>
          )}
          {a.costPerPerson && (
            <Row label={t.cost}>{costText(a.costPerPerson, trip.currency, m)}</Row>
          )}
          {a.description && (
            <Row label={t.notes}>
              <p dir="auto" className="font-normal wrap-anywhere whitespace-pre-wrap">
                {a.description}
              </p>
            </Row>
          )}
          {a.link && (
            <Row label={t.link}>
              <a className={`${LINK} max-w-full`} href={a.link} target="_blank" rel="noreferrer">
                <bdi dir="ltr" className="min-w-0 truncate">
                  {linkText(a.link)}
                </bdi>
                <ExternalIcon size={14} className="shrink-0" />
                <span className="sr-only">{t.opensNewTab}</span>
              </a>
            </Row>
          )}
          {booking && (
            <Row label={t.booking}>
              <Link to={`../bookings/${booking.id}`} relative="path" className={LINK}>
                <span
                  className={`rounded-chip px-1.5 py-0.5 text-xs tracking-[0.04em] ${BOOKING_TYPES[booking.type].chip}`}
                >
                  {BOOKING_TYPES[booking.type].code}
                </span>
                <span className="wrap-anywhere">
                  {backupOf
                    ? [m.booked, booking.confirmationCode].filter(Boolean).join(' · ')
                    : a.booking
                      ? t.openBooking
                      : [m.backups.stillBooked(a.replacedBooking!.title), booking.confirmationCode]
                          .filter(Boolean)
                          .join(' · ')}
                </span>
              </Link>
            </Row>
          )}
          <Row label={t.addedBy}>{a.createdBy.name}</Row>
        </dl>
        {!backupOf && takesBackups(a) && (
          <div
            key={at === 'backups' ? `backups-${goTo.press}` : 'backups'}
            ref={at === 'backups' ? startHere : undefined}
          >
            <BackupsSection
              plan={a}
              notes={backupNotes(issues, a.backups.length)}
              actions={backups}
              onAdd={onAddBackup}
              onPick={onPickBackup}
              onSuggest={onSuggestBackups}
            />
          </div>
        )}
        {movable && (
          <div
            key={at === 'move' ? `move-${goTo.press}` : 'move'}
            ref={at === 'move' ? startHere : undefined}
          >
            <SelectField
              label={m.moveToAnother}
              placeholder={m.moveToPlaceholder}
              value={undefined}
              acts
              onValueChange={onMove}
              options={withForecast(moveOptions(columns, column.id, passed), columns, forecast)}
              startOpen={at === 'move'}
              onOpenChange={(open) => setHeld(open ? { issues: told } : null)}
              heading={m.moveToAnother}
            />
          </div>
        )}
        {manageBelow && canEdit && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
            {manage}
          </div>
        )}
        {failed && (
          <p role="alert" className="text-sm text-negative-ink">
            {failed}
          </p>
        )}
      </div>
      {placeOpen && a.place && (
        <PlaceSheet
          tripId={trip.id}
          placeId={a.place.id}
          title={a.title}
          onClose={() => setPlaceOpen(false)}
        />
      )}
    </Dialog>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-meta text-ink-muted">{label}</dt>
      <dd className="flex flex-col text-sm font-semibold">
        <div>{children}</div>
      </dd>
    </div>
  );
}
