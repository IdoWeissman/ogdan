import { useMutation } from '@apollo/client/react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import { CancelButton, Dialog } from '../../components/Dialog';
import { SelectField, TextAreaField, TextField, TimeInputField } from '../../components/Fields';
import { PlusIcon } from '../../components/Icons';
import { PlaceSearchField, type PlaceMatch } from '../../components/PlaceSearchField';
import {
  activityInput,
  checkActivity,
  durationsWith,
  type Fitting,
  type ActivityValues,
} from '../../lib/activityForm';
import { hourOf, MAX_BACKUPS, slotOf, type NewPlanTime } from '../../lib/backups';
import { messageFromError } from '../../lib/errors';
import { currencySymbol } from '../../lib/format';
import { useMessages } from '../../lib/language';
import { useMaps } from '../../lib/maps';
import { PART_OF_DAY, whenText, type PlanTime } from '../../lib/partOfDay';
import { useTrip } from '../../lib/trip';
import type { Column } from './Board';
import { dayOptions, dayTitle } from './days';
import { durationText } from './planText';
import {
  AddActivityDocument,
  UNPLANNED,
  UpdateActivityDocument,
  type ItineraryActivity,
} from './queries';

interface Props {
  columns: Column[];
  /** The day it starts on: where Add was pressed, or where the plan is. */
  dayId: string;
  /** Edit this one; without it the form adds a new one. */
  activity?: ItineraryActivity;
  /** It's a backup of this plan, whose day and time it has. */
  backupOf?: ItineraryActivity;
  /** Adding: the plan already on at that time, whose backup this could be. */
  planAt?: (columnId: string, time: NewPlanTime) => ItineraryActivity | undefined;
  /** Where each day's time list opens. */
  nearFor: (columnId: string, fitting?: Fitting) => string;
  /** Its part of the day has a problem: starts on Time, whose list opens where it would fit. */
  noRoom?: boolean;
  /** Adding on a phone: several at once instead, starting with what was typed. */
  onImport?: (title: string, dayId: string) => void;
  onClose: () => void;
  onSaved: (
    saved: {
      id: string;
      title: string;
      dayId: string;
      durationMinutes: number | null;
      asBackup: boolean;
    } & PlanTime,
  ) => Promise<unknown>;
}

const NOT_SET = 'none';

/** Add or edit an activity — rules §2 · 03 Activity form. One form for both, day included. */
export function ActivityFormDialog({
  columns,
  dayId,
  activity: a,
  backupOf,
  planAt,
  nearFor,
  noRoom = false,
  onImport,
  onClose,
  onSaved,
}: Props) {
  const msgs = useMessages();
  const m = msgs.itinerary;
  const t = m.form;
  const { currency, id: tripId } = useTrip().trip;
  const { placesEnabled } = useMaps();
  const [initial] = useState<ActivityValues>({
    title: a?.title ?? '',
    dayId: dayId === UNPLANNED ? null : dayId,
    when: a?.startTime ?? a?.partOfDay ?? '',
    durationMinutes: a?.durationMinutes ?? null,
    cost: a?.costPerPerson ?? '',
    location: a?.location ?? '',
    notes: a?.description ?? '',
    link: a?.link ?? '',
  });
  const [values, setValues] = useState(initial);
  const set = <K extends keyof ActivityValues>(key: K, value: ActivityValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));
  /** Newly picked place; undefined = the one it had, null = taken off. */
  const [place, setPlace] = useState<PlaceMatch | null | undefined>(undefined);
  const hadPlace: PlaceMatch | null = a?.place
    ? {
        __typename: 'PlaceMatch',
        googlePlaceId: '',
        name: a.location ?? a.title,
        address: '',
        kind: null,
      }
    : null;
  const shownPlace = place === undefined ? hadPlace : place;
  const [more, setMore] = useState(Boolean(initial.notes || initial.link));
  /** The plan someone chose to add this as a backup of; `setTime` drops the choice. */
  const [backupId, setBackupId] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [add] = useMutation(AddActivityDocument);
  const [update] = useMutation(UpdateActivityDocument);
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);

  const problems = checkActivity(values);
  // Cost and link say so as soon as they can't be right; an empty title only once Add is pressed.
  const errors = {
    title: tried && problems.title ? t[problems.title] : null,
    cost: problems.cost ? t[problems.cost] : null,
    link: problems.link && (tried || values.link.length > 3) ? t[problems.link] : null,
  };
  const dirty = place !== undefined || JSON.stringify(values) !== JSON.stringify(initial);
  // Import places takes only the title and the day along; anything else typed is asked about first.
  const [toImport, setToImport] = useState(false);
  const goImport = () => onImport?.(values.title.trim(), values.dayId ?? UNPLANNED);
  const leavesMore =
    JSON.stringify({ ...values, title: '', dayId: null }) !==
    JSON.stringify({ ...initial, title: '', dayId: null });
  const booked = Boolean(a?.booking);
  /** The day and time come from elsewhere: its booking, or the plan it's a backup of. */
  const fixed = booked || !!backupOf;
  const column = values.dayId ?? UNPLANNED;
  const offerFor = (v: ActivityValues) =>
    planAt?.(v.dayId ?? UNPLANNED, {
      when: v.when,
      minutes: v.durationMinutes,
      chosen: backupId,
    });
  const taken = fixed ? undefined : offerFor(values);
  const full = !!taken && taken.backups.length >= MAX_BACKUPS;
  const takenText =
    taken &&
    (full
      ? m.backups.takenFull(taken.title, MAX_BACKUPS)
      : m.backups.taken(taken.title, whenText(taken) ?? hourOf(taken) ?? m.anyTime));
  const asBackup = !!taken && !full && taken.id === backupId;
  /** The plan it will be a backup of. */
  const planOf = backupOf ?? (asBackup ? taken : undefined);
  const stuck = noRoom && !fixed && values.when === initial.when && a?.partOfDay;

  const whenOf = (plan: ItineraryActivity) => {
    const day = columns.find((c) => c.id === column);
    return `${day ? dayTitle(day) : m.unplanned} · ${whenText(plan) ?? hourOf(plan) ?? m.anyTime}`;
  };

  /** A backup's time is its plan's; the one typed before comes back when it's no backup after all. */
  const when = asBackup ? slotOf(taken) : values.when;
  /** Another day or length keeps the choice only while it's about the same plan. */
  const setTime = (change: Partial<Pick<ActivityValues, 'dayId' | 'when' | 'durationMinutes'>>) => {
    const next = { ...values, ...change };
    setValues(next);
    if (offerFor(next)?.id !== backupId) setBackupId(null);
  };
  /** Another time than the plan's: no backup of it. */
  const setWhen = (v: string) => {
    if (v === when) return;
    setTime({ when: v });
    setBackupId(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setTried(true);
    setFailed(null);
    if (Object.keys(problems).length) {
      if (problems.link) setMore(true);
      requestAnimationFrame(() =>
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
    const { dayId: day, startTime, partOfDay, ...rest } = activityInput(values);
    const where = {
      // A picked place brings its own address; otherwise the typed location stands.
      location: place ? place.address || place.name : values.location.trim() || null,
      ...(place !== undefined && { googlePlaceId: place?.googlePlaceId ?? null }),
    };
    setSaving(true);
    try {
      let id = a?.id;
      if (id)
        await update({
          variables: {
            input: {
              activityId: id,
              ...rest,
              ...where,
              ...(!fixed && { dayId: day, startTime, partOfDay }),
            },
          },
        });
      else {
        const { data } = await add({
          variables: {
            input: {
              tripId,
              ...rest,
              ...where,
              ...(planOf
                ? { backupFor: planOf.id }
                : { dayId: day, startTime, partOfDay, scheduleNow: true }),
            },
          },
        });
        id = data!.proposeActivity.id;
      }
      await onSaved({
        id,
        title: rest.title,
        dayId: day ?? UNPLANNED,
        startTime,
        partOfDay,
        durationMinutes: values.durationMinutes,
        asBackup: !!planOf,
      });
    } catch (err) {
      setFailed(messageFromError(err, a ? t.saveFailed : undefined));
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      dirty={dirty}
      saving={saving}
      leaving={toImport ? { proceed: goImport, reset: () => setToImport(false) } : null}
      title={backupOf ? (a ? m.backups.editTitle : m.backups.add) : a ? t.editTitle : t.addTitle}
      footer={
        <>
          <CancelButton />
          <Button type="submit" form={formId} disabled={saving}>
            {a
              ? saving
                ? msgs.common.saving
                : t.save
              : saving
                ? t.adding
                : planOf
                  ? m.backups.addSubmit
                  : t.add}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        ref={formRef}
        noValidate
        onSubmit={(e) => void submit(e)}
        className="flex flex-col gap-4"
      >
        {onImport && (
          <button
            type="button"
            disabled={saving}
            onClick={() => (leavesMore ? setToImport(true) : goImport())}
            className="-my-2 min-h-11 self-start text-start text-sm font-bold text-accent-strong hover:text-accent-hover"
          >
            {msgs.importPlaces.several}
          </button>
        )}
        <PlaceSearchField
          tripId={tripId}
          label={t.what}
          value={values.title}
          onChange={(v) => set('title', v)}
          place={shownPlace}
          onPick={setPlace}
          enabled={placesEnabled}
          placeholder={t.whatPlaceholder}
          error={errors.title}
          autoFocus={!noRoom || fixed}
        />
        {backupOf ? (
          <p className="text-meta text-ink-muted">
            {m.backups.sameTime(backupOf.title, whenOf(backupOf))}
          </p>
        ) : booked ? (
          <p className="text-meta text-ink-muted">{t.bookedFixed}</p>
        ) : (
          <SelectField
            label={t.day}
            value={values.dayId ?? UNPLANNED}
            onValueChange={(v) => setTime({ dayId: v === UNPLANNED ? null : v })}
            options={dayOptions(columns)}
          />
        )}
        <div className="grid grid-cols-2 gap-3">
          {!fixed && (
            <TimeInputField
              label={t.time}
              value={when}
              onChange={setWhen}
              parts
              near={nearFor(column)}
              openAt={
                stuck
                  ? nearFor(column, {
                      from: PART_OF_DAY[stuck].from,
                      minutes: values.durationMinutes,
                    })
                  : undefined
              }
              autoFocus={noRoom}
            />
          )}
          <SelectField
            label={t.takes}
            value={String(values.durationMinutes ?? NOT_SET)}
            onValueChange={(v) => setTime({ durationMinutes: v === NOT_SET ? null : Number(v) })}
            options={[
              { value: NOT_SET, label: t.lengthNotSet },
              ...durationsWith(a?.durationMinutes).map((m) => ({
                value: String(m),
                label: durationText(m),
              })),
            ]}
          />
        </div>
        {/* the offer comes from a choice above it, so it's read out */}
        <p role="status" className="sr-only">
          {taken && !full && !asBackup && `${takenText} ${m.backups.asBackup}`}
          {full && takenText}
        </p>
        {taken && full && <p className="text-meta wrap-anywhere text-ink-secondary">{takenText}</p>}
        {taken && !full && (
          <label className="flex min-h-11 items-center gap-3 rounded-control border-[1.5px] border-dashed border-ink-muted px-3 py-2">
            <input
              type="checkbox"
              className="size-5 shrink-0 accent-accent"
              checked={asBackup}
              onChange={(e) => setBackupId(e.target.checked ? taken.id : null)}
            />
            <span className="flex min-w-0 flex-col">
              <span className="text-sm font-semibold">{m.backups.asBackup}</span>
              <span className="text-meta wrap-anywhere text-ink-secondary">
                {asBackup
                  ? m.backups.sameTime(taken.title, whenText(taken) ?? hourOf(taken) ?? m.anyTime)
                  : takenText}
              </span>
            </span>
          </label>
        )}
        <TextField
          label={t.costPp(currencySymbol(currency))}
          inputMode="decimal"
          placeholder="0.00"
          value={values.cost}
          onChange={(e) => set('cost', e.target.value)}
          error={errors.cost}
        />
        {!shownPlace && (
          <TextField
            label={t.location}
            value={values.location}
            onChange={(e) => set('location', e.target.value)}
            placeholder={t.locationPlaceholder}
          />
        )}
        {more ? (
          <>
            <TextAreaField
              label={t.notes}
              rows={3}
              dir="auto"
              value={values.notes}
              onChange={(e) => set('notes', e.target.value)}
              placeholder={t.notesPlaceholder}
            />
            <TextField
              label={t.link}
              type="url"
              dir={values.link ? 'ltr' : undefined}
              inputMode="url"
              value={values.link}
              onChange={(e) => set('link', e.target.value)}
              placeholder={t.linkPlaceholder}
              error={errors.link}
            />
          </>
        ) : (
          <Button
            variant="ghost"
            className="self-start px-2 text-sm text-accent-strong!"
            onClick={() => {
              setMore(true);
              requestAnimationFrame(() => formRef.current?.querySelector('textarea')?.focus());
            }}
          >
            <PlusIcon size={16} />
            {t.addDetails}
          </Button>
        )}
        {failed && (
          <p role="alert" className="text-sm text-negative-ink">
            {failed}
          </p>
        )}
      </form>
    </Dialog>
  );
}
