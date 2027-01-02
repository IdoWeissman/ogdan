import { useMutation } from '@apollo/client/react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useBlocker } from 'react-router';
import { Button } from '../../components/Button';
import { CancelButton, Dialog } from '../../components/Dialog';
import { SelectField, TextAreaField } from '../../components/Fields';
import { AlertIcon, CloseIcon, ExternalIcon, UploadIcon } from '../../components/Icons';
import { Segmented } from '../../components/Segmented';
import { Skeleton } from '../../components/States';
import { messageFromError } from '../../lib/errors';
import { formatDay, todayIn } from '../../lib/format';
import {
  addedLine,
  addLabel,
  chosenLine,
  fresh,
  googleUrl,
  isMany,
  MAX_PLACES_TEXT,
  missedLine,
  onGoogle,
  onlyMapsLinks,
  pictureProblem,
  placeArea,
  readPlaces,
  selectAll,
  toggled,
  toImported,
  type PlacesFound,
} from '../../lib/importPlaces';
import { useMessages } from '../../lib/language';
import { useMaps } from '../../lib/maps';
import { useTrip } from '../../lib/trip';
import { ImportPlacesDocument } from './queries';
import { GoogleMap, type Stop } from './TripMap';

type As = 'ideas' | 'plans';
export interface Imported {
  ids: string[];
  /** "3 places added: Unplanned." */
  said: string;
  as: As;
  /** That day's date, to open it; null for plans without a day. */
  date: string | null;
}

const NO_DAY = 'none';

/** Import places (rules §2 · 21): what someone copied → the places in it → ideas or plans. */
export function ImportPlacesDialog({
  days,
  as: startAs,
  startDay,
  startText = '',
  onClose,
  onAdded,
  returnFocus,
}: {
  days: { id: string; position: number; date: string }[];
  /** What they're added as unless changed. */
  as: As;
  /** The day it was opened from: plans go there unless changed. */
  startDay?: string;
  startText?: string;
  onClose: () => void;
  onAdded: (added: Imported) => void;
  /** Where focus goes on closing when it was opened from a form that's gone. */
  returnFocus?: () => HTMLElement | null | undefined;
}) {
  const { trip } = useTrip();
  const m = useMessages();
  const t = m.importPlaces;
  const id = useId();
  const maps = useMaps();
  const [text, setText] = useState(startText);
  const [picture, setPicture] = useState<File | null>(null);
  const [pictureFailed, setPictureFailed] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [reading, setReading] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [found, setFound] = useState<PlacesFound | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set());
  const [picked, setPicked] = useState<string | null>(null);
  const [as, setAs] = useState<As>(startAs);
  const [dayId, setDayId] = useState(() => days.find((d) => d.id === startDay)?.id ?? NO_DAY);
  /** "Not this place": added by name, without Google's pin. */
  const [unpinned, setUnpinned] = useState<ReadonlySet<number>>(new Set());
  const [importPlaces, { loading: saving }] = useMutation(ImportPlacesDocument);

  const preview = useMemo(() => picture && URL.createObjectURL(picture), [picture]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  // What was read, or is still being read, stays good until it's changed: asking again would cost
  // again.
  const asked = useRef<Promise<PlacesFound> | null>(null);
  const changed = () => {
    asked.current = null;
    setFound(null);
    setFailed(null);
    setPictureFailed(null);
  };
  /** The button that was pressed goes away with the picture row it was in. */
  const moveFocus = useRef(false);
  const removeButton = useRef<HTMLButtonElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    (removeButton.current ?? fileInput.current)?.focus();
  }, [picture]);
  const take = (files: Iterable<File> | null | undefined, pressed = false) => {
    const [file] = files ?? [];
    if (!file) return;
    const problem = pictureProblem(file);
    if (problem) return setPictureFailed(problem);
    moveFocus.current = pressed;
    changed();
    setPicture(file);
  };

  /** Counts the readings: one that was stopped is no longer listened to. */
  const reads = useRef(0);
  const stop = () => {
    reads.current++;
    setReading(false);
  };

  const toText = () => {
    setFailed(null);
    setReviewing(false);
  };

  const find = async (pressed = true) => {
    if (found && found.missed !== 'unanswered') return setReviewing(true);
    const turn = ++reads.current;
    setReading(true);
    setFailed(null);
    setPictureFailed(null);
    const asking = (asked.current ??= readPlaces(trip.id, { text, picture, pressed }));
    try {
      const answer = await asking;
      if (turn !== reads.current) return;
      asked.current = null;
      if (!answer.places.length) return setFailed(t.none);
      setFound(answer);
      setChosen(fresh(answer.places));
      setUnpinned(new Set());
      setPicked(null);
      setReviewing(true);
    } catch (err) {
      if (asked.current === asking) asked.current = null;
      if (turn === reads.current) setFailed(err instanceof Error ? err.message : t.readFailed);
    } finally {
      if (turn === reads.current) setReading(false);
    }
  };
  // Links to places cost no AI question, so a link to this dialog with them reads them at once.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !onlyMapsLinks(startText)) return;
    started.current = true;
    void find(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The browser's Back goes one step back: to the text, and from there out, asking like Esc does.
  // `closing`: the dialog itself goes back. While it saves, Back waits, and asks only if that fails.
  const closing = useRef(false);
  const dirty = !!picture || !!text.trim();
  const [asksToLeave, setAsksToLeave] = useState(false);
  const back = useBlocker(({ historyAction }) => {
    if (closing.current || historyAction !== 'POP' || !(dirty || reading)) return false;
    setAsksToLeave(saving || !(reading || reviewing));
    if (reading) stop();
    else if (reviewing && !saving) toText();
    return true;
  });
  useEffect(() => {
    if (back.state === 'blocked' && !asksToLeave) back.reset();
  }, [back, asksToLeave]);

  // Find places is gone once they're found: focus goes to them.
  const review = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (reviewing) review.current?.focus({ preventScroll: true });
  }, [reviewing]);
  // Each step starts at its top, where it says what went wrong.
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scroller = body.current?.parentElement;
    if (scroller) scroller.scrollTop = 0;
  }, [reviewing, reading]);

  const places = useMemo(
    () => (found?.places ?? []).map((p, i) => (unpinned.has(i) ? { ...p, match: null } : p)),
    [found, unpinned],
  );
  const stops = useMemo(
    () =>
      places.flatMap((p, i): Stop[] =>
        p.match
          ? [
              {
                key: String(i),
                kind: 'stop',
                title: p.name,
                mark: String(i + 1),
                dayId: null,
                placeId: p.match.googlePlaceId,
                lat: p.match.lat,
                lng: p.match.lng,
                time: null,
              },
            ]
          : [],
      ),
    [places],
  );
  const showMap = maps.mapEnabled && !!maps.browserKey && stops.length > 0;
  const toggle = (i: number) => {
    setChosen(toggled(chosen, i));
    setPicked(String(i));
  };
  const today = todayIn(trip.timeZone);
  const dayName = (d: (typeof days)[number]) =>
    d.date.slice(0, 10) === today
      ? m.itinerary.form.today(formatDay(d.date))
      : m.itinerary.app.dayLabel(d.position + 1, formatDay(d.date));

  const toDay = as === 'plans' ? days.find((d) => d.id === dayId) : undefined;
  const add = async () => {
    setFailed(null);
    const day = toDay;
    const sent = places.filter((_, i) => chosen.has(i));
    try {
      const { data } = await importPlaces({
        variables: {
          tripId: trip.id,
          places: sent.map(toImported),
          scheduleNow: as === 'plans',
          dayId: day?.id ?? null,
        },
      });
      const added = data?.importPlaces ?? [];
      const pins = sent.filter((p) => p.match).length;
      closing.current = true;
      onAdded({
        ids: added.map((a) => a.id),
        said: addedLine(added, pins, as, day ? dayName(day) : m.itinerary.unplanned),
        as,
        date: day?.date.slice(0, 10) ?? null,
      });
    } catch (err) {
      setFailed(messageFromError(err, t.addFailed));
    }
  };

  const tooLong = text.trim().length > MAX_PLACES_TEXT;
  const notes = missedLine(found);
  const footer = reviewing ? (
    <>
      {failed && (
        <p role="alert" className="w-full text-sm text-negative-ink">
          {failed}
        </p>
      )}
      <Button key="back" variant="secondary" disabled={saving} onClick={toText}>
        {m.common.back}
      </Button>
      <Button
        key="add"
        disabled={chosen.size === 0}
        aria-busy={saving}
        onClick={() => !saving && void add()}
      >
        {saving ? t.adding : addLabel(chosen.size, as, toDay, today)}
      </Button>
    </>
  ) : (
    <>
      <CancelButton />
      <Button
        key="find"
        disabled={(!text.trim() && !picture) || tooLong}
        aria-busy={reading}
        onClick={() => !reading && void find()}
      >
        {reading ? t.finding : t.find}
      </Button>
    </>
  );

  return (
    <Dialog
      open
      wide
      title={reviewing ? t.foundTitle(places.length) : t.title}
      onClose={() => {
        if (saving) return;
        if (reading) return stop();
        closing.current = true;
        onClose();
      }}
      dirty={dirty}
      discardAsk={t.discardAsk}
      leaving={back.state === 'blocked' && asksToLeave && !saving ? back : null}
      error={reviewing ? failed : null}
      // while it reads, closing only stops that: what was typed stays
      saving={saving || reading}
      returnFocus={returnFocus}
      footer={footer}
    >
      <div ref={body}>
        {/* there from the start, so that it's read out */}
        <p role="status" className="sr-only">
          {reading && t.findingLong}
        </p>
        {reading && (
          <div className="flex flex-col gap-3" aria-busy="true">
            <p aria-hidden="true" className="text-sm text-ink-secondary">
              {t.findingLong}
            </p>
            <Skeleton className="h-20 rounded-control" />
            <Skeleton className="h-20 rounded-control" />
            <Skeleton className="h-20 rounded-control" />
          </div>
        )}
        {reviewing ? (
          <div
            ref={review}
            tabIndex={-1}
            role="group"
            aria-label={t.foundTitle(places.length)}
            aria-describedby={notes ? `${id}notes` : undefined}
            className="flex flex-col gap-4 outline-none"
          >
            {notes && (
              <div
                id={`${id}notes`}
                className="flex items-start gap-2 rounded-control bg-surface-muted px-4 py-3 text-sm"
              >
                <AlertIcon size={20} className="shrink-0" />
                <p>{notes}</p>
              </div>
            )}
            <div className="flex flex-col gap-3 border-b border-border pb-4">
              <span className="text-sm font-semibold">{t.addAs}</span>
              <Segmented
                kind="radio"
                label={t.addAs}
                value={as}
                onChange={setAs}
                disabled={saving}
                options={[
                  { value: 'ideas', label: t.asIdeas },
                  { value: 'plans', label: t.asPlans },
                ]}
              />
              {as === 'plans' && (
                <SelectField
                  label={t.day}
                  value={dayId}
                  onValueChange={setDayId}
                  options={[
                    { value: NO_DAY, label: m.itinerary.form.noDay },
                    ...days.map((d) => ({ value: d.id, label: dayName(d) })),
                  ]}
                />
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <p aria-live="polite" className="text-sm text-ink-secondary">
                {chosenLine(places, chosen.size)}
              </p>
              {isMany(places) && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setChosen(chosen.size ? new Set() : selectAll(places))}
                  className="-my-2 min-h-11 rounded-control text-sm font-bold text-accent-strong hover:text-accent-hover"
                >
                  {chosen.size ? t.clearAll : t.selectAll}
                </button>
              )}
            </div>
            {showMap && maps.browserKey && (
              <GoogleMap
                stops={stops}
                selected={picked}
                onSelect={(key) => {
                  setPicked(key);
                  document.getElementById(`${id}row${key}`)?.scrollIntoView({ block: 'nearest' });
                }}
                browserKey={maps.browserKey}
                mapId={maps.mapId}
                showRoute={false}
                className="h-56"
              />
            )}
            <ul aria-label={t.places} className="flex flex-col gap-2">
              {places.map((p, i) => {
                const on = chosen.has(i);
                const key = `${id}row${i}`;
                const google = onGoogle(p);
                const off = unpinned.has(i);
                const area = placeArea(p);
                return (
                  <li
                    key={key}
                    id={key}
                    className={`rounded-control border-[1.5px] ${
                      on
                        ? 'border-accent bg-accent-tint'
                        : 'border-border bg-surface hover:border-border-input'
                    }`}
                  >
                    <label className="flex min-h-14 items-start gap-3 px-3 py-2.5">
                      <input
                        type="checkbox"
                        className="mt-0.5 size-5 shrink-0 accent-accent"
                        aria-labelledby={`${key}-name`}
                        aria-describedby={`${key}-about`}
                        checked={on}
                        disabled={saving}
                        onChange={() => toggle(i)}
                      />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5 wrap-anywhere">
                        <span id={`${key}-name`} className="text-sm font-semibold">
                          <bdi dir="auto">{p.name}</bdi>
                        </span>
                        <span
                          id={`${key}-about`}
                          className="flex flex-col gap-0.5 text-meta text-ink-secondary"
                        >
                          {google.called && (
                            <span className="font-semibold text-ink">
                              {t.onMapsAs(google.called)}
                            </span>
                          )}
                          {area && (
                            <span>
                              <bdi dir="auto">{area}</bdi>
                            </span>
                          )}
                          {p.note && (
                            <span>
                              <bdi dir="auto">{p.note}</bdi>
                            </span>
                          )}
                          {google.at && <span>{t.onMaps(google.at)}</span>}
                          {off ? (
                            <span>{t.noPin}</span>
                          ) : (
                            maps.placesEnabled && !p.match && <span>{t.notOnMaps}</span>
                          )}
                          {p.onTrip && <span className="font-semibold text-ink">{t.onTrip}</span>}
                        </span>
                      </span>
                      {showMap && p.match && (
                        <span
                          aria-hidden="true"
                          className={`flex h-7 min-w-7 shrink-0 items-center justify-center rounded-chip bg-sign px-1.5 text-meta font-extrabold text-white figures ${
                            picked === String(i) ? 'outline-2 outline-offset-2 outline-accent' : ''
                          }`}
                        >
                          {i + 1}
                        </span>
                      )}
                    </label>
                    {/* its own row, so pressing these never ticks it */}
                    {(p.match || off) && (
                      <span className="ms-11 flex flex-wrap items-center gap-x-5 pe-3 text-sm font-bold">
                        {p.match && (
                          <a
                            href={googleUrl(p.match)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-11 items-center gap-1.5 text-accent-strong underline-offset-2 hover:underline"
                          >
                            {t.see}
                            <ExternalIcon size={14} />
                            <span className="sr-only">
                              {t.forPlace(p.name)}
                              {m.itinerary.sheet.opensNewTab}
                            </span>
                          </a>
                        )}
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => setUnpinned(toggled(unpinned, i))}
                          className="min-h-11 text-accent-strong underline-offset-2 hover:underline"
                        >
                          {off ? t.putBack : t.notThis}
                          <span className="sr-only">{t.forPlace(p.name)}</span>
                        </button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          // only hidden while it reads, so focus stays on Find places when it fails
          <div
            className={reading ? 'hidden' : 'flex flex-col gap-4'}
            onPaste={(e) => {
              if (!e.clipboardData.files.length) return;
              e.preventDefault();
              take(e.clipboardData.files);
            }}
          >
            {failed && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-control border border-attention bg-attention/40 px-4 py-3 text-sm text-attention-ink"
              >
                <AlertIcon size={20} className="shrink-0" />
                <p>{failed}</p>
              </div>
            )}
            <p className="text-sm text-ink-secondary">{t.intro}</p>
            <TextAreaField
              label={t.text}
              rows={6}
              // empty, the example reads in the site's direction
              dir={text ? 'auto' : undefined}
              autoFocus
              value={text}
              error={tooLong ? t.tooLong(MAX_PLACES_TEXT.toLocaleString()) : null}
              onChange={(e) => {
                changed();
                setText(e.target.value);
              }}
              placeholder={t.textPlaceholder}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey)) return;
                if (!reading && text.trim() && !tooLong) void find();
              }}
            />
            {picture && preview ? (
              <div className="flex items-center gap-3 rounded-card border border-border p-3">
                <img src={preview} alt="" className="h-16 w-12 rounded-chip object-cover" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm font-semibold">{t.screenshot}</span>
                  <bdi className="truncate text-meta text-ink-muted">{picture.name}</bdi>
                </span>
                <button
                  ref={removeButton}
                  type="button"
                  aria-label={t.removeScreenshot}
                  onClick={() => {
                    moveFocus.current = true;
                    changed();
                    setPicture(null);
                  }}
                  className="flex size-11 shrink-0 items-center justify-center rounded-control text-ink-muted hover:bg-surface-muted"
                >
                  <CloseIcon size={16} />
                </button>
              </div>
            ) : (
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  take(e.dataTransfer.files);
                }}
                className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-card border-[1.5px] border-dashed p-3 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent ${
                  dragging
                    ? 'border-accent bg-accent-tint'
                    : 'border-border-input bg-bg hover:bg-surface-muted'
                }`}
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-card bg-accent-tint text-accent">
                  <UploadIcon size={20} />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-sm font-semibold">{t.addScreenshot}</span>
                  <span className="text-meta text-ink-muted pointer-coarse:hidden">
                    {t.screenshotHint}
                  </span>
                  <span className="text-meta text-ink-muted pointer-fine:hidden">
                    {t.screenshotHintTouch}
                  </span>
                </span>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/png,image/jpeg"
                  className="sr-only"
                  onChange={(e) => {
                    take(e.target.files, true);
                    e.target.value = '';
                  }}
                />
              </label>
            )}
            {pictureFailed && (
              <p role="alert" className="text-sm text-negative-ink">
                {pictureFailed}
              </p>
            )}
            <p className="text-meta text-ink-muted">{t.notYet}</p>
            <p className="text-meta text-ink-muted">{t.privacy}</p>
          </div>
        )}
      </div>
    </Dialog>
  );
}
