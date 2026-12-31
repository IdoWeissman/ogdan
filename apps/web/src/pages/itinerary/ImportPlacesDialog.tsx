import { useMutation } from '@apollo/client/react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useBlocker } from 'react-router';
import { Button } from '../../components/Button';
import { CancelButton, Dialog } from '../../components/Dialog';
import { SelectField, TextAreaField } from '../../components/Fields';
import { CloseIcon, UploadIcon } from '../../components/Icons';
import { Segmented } from '../../components/Segmented';
import { Skeleton } from '../../components/States';
import { graphql } from '../../gql';
import { messageFromError } from '../../lib/errors';
import { formatDay, todayIn } from '../../lib/format';
import {
  MAX_PLACES_TEXT,
  onlyMapsLinks,
  otherName,
  pictureProblem,
  placeArea,
  readPlaces,
  toImported,
  type PlacesFound,
} from '../../lib/importPlaces';
import { useMessages } from '../../lib/language';
import { useMaps } from '../../lib/maps';
import { useTrip } from '../../lib/trip';
import { GoogleMap, type Stop } from './TripMap';

export const ImportPlacesDocument = graphql(`
  mutation ImportPlaces(
    $tripId: ID!
    $places: [ImportedPlaceInput!]!
    $scheduleNow: Boolean
    $dayId: ID
  ) {
    importPlaces(tripId: $tripId, places: $places, scheduleNow: $scheduleNow, dayId: $dayId) {
      id
    }
  }
`);

type As = 'ideas' | 'plans';
export interface Imported {
  ids: string[];
  as: As;
  /** "Day 2 · Sun, Nov 15"; null for plans without a day. */
  day: string | null;
}

const NO_DAY = 'none';

/** Import places (rules §2 · 21): what someone copied → the places in it → ideas or plans. */
export function ImportPlacesDialog({
  days,
  as: startAs,
  startText = '',
  onClose,
  onAdded,
}: {
  days: { id: string; position: number; date: string }[];
  /** What they're added as unless changed. */
  as: As;
  startText?: string;
  onClose: () => void;
  onAdded: (added: Imported) => void;
}) {
  const { trip } = useTrip();
  const m = useMessages();
  const t = m.importPlaces;
  const id = useId();
  const maps = useMaps();
  const [text, setText] = useState(startText);
  const [picture, setPicture] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [reading, setReading] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [found, setFound] = useState<PlacesFound | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set());
  const [picked, setPicked] = useState<string | null>(null);
  const [as, setAs] = useState<As>(startAs);
  const [dayId, setDayId] = useState(NO_DAY);
  const [importPlaces, { loading: saving }] = useMutation(ImportPlacesDocument);

  const preview = useMemo(() => picture && URL.createObjectURL(picture), [picture]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  // What was read stays good until it's changed: asking again would cost again.
  const changed = () => {
    setFound(null);
    setFailed(null);
  };
  const take = (files: Iterable<File> | null | undefined) => {
    const [file] = files ?? [];
    if (!file) return;
    const problem = pictureProblem(file);
    if (problem) return setFailed(problem);
    changed();
    setPicture(file);
  };

  const find = async (pressed = true) => {
    if (found && found.missed !== 'unanswered') return setReviewing(true);
    setReading(true);
    setFailed(null);
    try {
      const answer = await readPlaces(trip.id, { text, picture, pressed });
      if (!answer.places.length) return setFailed(t.none);
      setFound(answer);
      setChosen(new Set(answer.places.flatMap((p, i) => (p.onTrip ? [] : i))));
      setPicked(null);
      setReviewing(true);
    } catch (err) {
      setFailed(err instanceof Error ? err.message : t.readFailed);
    } finally {
      setReading(false);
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

  // The browser's Back asks like Esc does. `closing`: the dialog itself goes back.
  const closing = useRef(false);
  const dirty = !!picture || reviewing || text.trim() !== startText.trim();
  const back = useBlocker(
    ({ historyAction }) => (dirty || saving) && !closing.current && historyAction === 'POP',
  );

  // Find places is gone once they're found: focus goes to them.
  const review = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (reviewing) review.current?.focus();
  }, [reviewing]);

  const places = useMemo(() => found?.places ?? [], [found]);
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
    const next = new Set(chosen);
    if (!next.delete(i)) next.add(i);
    setChosen(next);
    setPicked(String(i));
  };
  const today = todayIn(trip.timeZone);
  const dayName = (d: (typeof days)[number]) =>
    d.date.slice(0, 10) === today
      ? m.itinerary.form.today(formatDay(d.date))
      : m.itinerary.app.dayLabel(d.position + 1, formatDay(d.date));

  const add = async () => {
    setFailed(null);
    const day = as === 'plans' ? days.find((d) => d.id === dayId) : undefined;
    try {
      const { data } = await importPlaces({
        variables: {
          tripId: trip.id,
          places: places.filter((_, i) => chosen.has(i)).map(toImported),
          scheduleNow: as === 'plans',
          dayId: day?.id ?? null,
        },
      });
      closing.current = true;
      onAdded({
        ids: (data?.importPlaces ?? []).map((a) => a.id),
        as,
        day: day ? dayName(day) : null,
      });
    } catch (err) {
      setFailed(messageFromError(err, t.addFailed));
    }
  };

  const tooLong = text.trim().length > MAX_PLACES_TEXT;
  const footer = reviewing ? (
    <>
      {failed && (
        <p role="alert" className="w-full text-sm text-negative-ink">
          {failed}
        </p>
      )}
      <Button
        key="back"
        variant="secondary"
        disabled={saving}
        onClick={() => {
          setFailed(null);
          setReviewing(false);
        }}
      >
        {m.common.back}
      </Button>
      <Button
        key="add"
        disabled={chosen.size === 0}
        aria-busy={saving}
        onClick={() => !saving && void add()}
      >
        {saving ? t.adding : t.add(chosen.size)}
      </Button>
    </>
  ) : (
    <>
      {failed && (
        <p role="alert" className="w-full text-sm text-negative-ink">
          {failed}
        </p>
      )}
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
        closing.current = true;
        onClose();
      }}
      dirty={dirty}
      leaving={back.state === 'blocked' && !saving ? back : null}
      saving={saving}
      footer={footer}
    >
      {reviewing ? (
        <div
          ref={review}
          tabIndex={-1}
          role="group"
          aria-label={t.foundTitle(places.length)}
          className="flex flex-col gap-4 outline-none"
        >
          <p className="text-sm text-ink-secondary">{t.choose}</p>
          {found?.missed && (
            <p className="text-sm font-semibold text-attention-ink">{t.missed[found.missed]}</p>
          )}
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
              const google = otherName(p);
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
                        {area && <bdi dir="auto">{area}</bdi>}
                        {p.note && <bdi dir="auto">{p.note}</bdi>}
                        {google && <span>{t.onMaps(google)}</span>}
                        {maps.placesEnabled && !p.match && <span>{t.notOnMaps}</span>}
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
                </li>
              );
            })}
          </ul>
          {found?.more && <p className="text-meta text-ink-secondary">{t.more}</p>}
          <div className="flex flex-col gap-3 border-t border-border pt-4">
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
        </div>
      ) : reading ? (
        <div className="flex flex-col gap-3" aria-busy="true">
          <p role="status" className="text-sm text-ink-secondary">
            {t.findingLong}
          </p>
          <Skeleton className="h-20 rounded-control" />
          <Skeleton className="h-20 rounded-control" />
          <Skeleton className="h-20 rounded-control" />
        </div>
      ) : (
        <div
          className="flex flex-col gap-4"
          onPaste={(e) => {
            if (!e.clipboardData.files.length) return;
            e.preventDefault();
            take(e.clipboardData.files);
          }}
        >
          <p className="text-sm text-ink-secondary">{t.intro}</p>
          <TextAreaField
            label={t.text}
            rows={6}
            dir="auto"
            autoFocus
            value={text}
            error={tooLong ? t.tooLong(MAX_PLACES_TEXT.toLocaleString()) : null}
            onChange={(e) => {
              changed();
              setText(e.target.value);
            }}
            placeholder={t.textPlaceholder}
          />
          {picture && preview ? (
            <div className="flex items-center gap-3 rounded-card border border-border p-3">
              <img src={preview} alt="" className="h-16 w-12 rounded-chip object-cover" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-semibold">{t.screenshot}</span>
                <bdi className="truncate text-meta text-ink-muted">{picture.name}</bdi>
              </span>
              <button
                type="button"
                aria-label={t.removeScreenshot}
                onClick={() => {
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
                <span className="text-meta text-ink-muted">{t.screenshotHint}</span>
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg"
                className="sr-only"
                onChange={(e) => {
                  take(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>
          )}
          <p className="text-meta text-ink-muted">{t.notYet}</p>
          <p className="text-meta text-ink-muted">{t.privacy}</p>
        </div>
      )}
    </Dialog>
  );
}
