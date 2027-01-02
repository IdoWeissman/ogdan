import { useMutation } from '@apollo/client/react';
import { useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
} from 'react-native';
import { graphql } from '../../gql';
import type { MobilePlanFieldsFragment } from '../../gql/graphql';
import { currencySymbol } from '../../lib/format';
import { messageFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import {
  activityInput,
  checkActivity,
  durationsWith,
  MAX_BACKUPS,
  PART_OF_DAY,
  partOptions,
  timeListOpensAt,
  type Fitting,
  type NewPlanTime,
  type PlanTime,
  type ActivityValues,
} from '../../lib/shared';
import { useTrip } from '../../lib/trip';
import { colors, font, space, TOUCH } from '../../theme/tokens';
import { Button } from '../Button';
import { PlusIcon } from '../Icons';
import { PickerField } from '../PickerField';
import { Sheet } from '../Sheet';
import { SwitchRow } from '../Switch';
import { Text } from '../Text';
import { TextField } from '../TextField';
import { dayOptions, UNPLANNED, type PlanDay } from './planDays';
import { TripPlaceField, type TripPlace } from './TripPlaceField';

export const AddPlanDocument = graphql(`
  mutation AddPlan($input: ProposeActivityInput!) {
    proposeActivity(input: $input) {
      id
    }
  }
`);

export const UpdatePlanDocument = graphql(`
  mutation UpdatePlan($input: UpdateActivityInput!) {
    updateActivity(input: $input) {
      id
    }
  }
`);

/** The day in 15-minute steps, under Any time and the parts of the day (the web's Time field). */
const STEPS = Array.from({ length: 96 }, (_, i) => {
  const v = `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`;
  return { value: v, label: v };
});

/** The plan a backup is for, and when it is. */
interface PlanOf {
  id: string;
  title: string;
  /** "Tomorrow · 14:00" */
  when: string;
}

/** Add or edit a plan (rules M1–M4 · App Itinerary), the same fields and checks as the web's form. */
export function PlanForm({
  days,
  today,
  dayId,
  plan,
  backupOf,
  planAt,
  nearFor,
  noRoom = false,
  changeTime = false,
  onImport,
  onClose,
  onSaved,
}: {
  days: PlanDay[];
  today: string;
  /** The day it starts on; UNPLANNED for a plan without one. */
  dayId: string;
  /** Edit this one; without it the form adds a new one. */
  plan?: MobilePlanFieldsFragment;
  /** It's a backup of this plan, whose day and time it has. */
  backupOf?: PlanOf;
  /** Adding: the plan already on at that time (`slot` as the time field has it), whose backup this could be. */
  planAt?: (
    dayId: string,
    time: NewPlanTime,
  ) => (PlanOf & { time: string; slot: string; full: boolean }) | undefined;
  /** Where a day's time list opens. */
  nearFor: (dayId: string, fitting?: Fitting) => string;
  /** Its part of the day has a problem: the time list opens where it would fit. */
  noRoom?: boolean;
  /** Opened to change the time: that list is open from the start. */
  changeTime?: boolean;
  /** Adding: several at once instead, starting with what was typed, on that day. */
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
  ) => void;
}) {
  const msgs = useMessages();
  const it = msgs.itinerary;
  const t = it.form;
  const { trip } = useTrip();
  const [initial] = useState<ActivityValues>({
    title: plan?.title ?? '',
    dayId: dayId === UNPLANNED ? null : dayId,
    when: plan?.startTime ?? plan?.partOfDay ?? '',
    durationMinutes: plan?.durationMinutes ?? null,
    cost: plan?.costPerPerson ?? '',
    location: plan?.location ?? '',
    notes: plan?.description ?? '',
    link: plan?.link ?? '',
  });
  const [values, setValues] = useState(initial);
  const set = <K extends keyof ActivityValues>(key: K, value: ActivityValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));
  /** Newly picked place; undefined = the one it had, null = taken off. */
  const [place, setPlace] = useState<TripPlace | null | undefined>(undefined);
  const shownPlace =
    place === undefined
      ? plan?.place
        ? { name: plan.location ?? plan.title, address: null }
        : null
      : place;
  const [more, setMore] = useState(Boolean(initial.notes || initial.link));
  /** The plan someone chose to add this as a backup of; `setTime` drops the choice. */
  const [backupId, setBackupId] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [add, adding] = useMutation(AddPlanDocument, { refetchQueries: 'active' });
  const [update, updating] = useMutation(UpdatePlanDocument, { refetchQueries: 'active' });
  const saving = adding.loading || updating.loading;

  const problems = checkActivity(values);
  const booked = Boolean(plan?.booking);
  /** The day and time come from elsewhere: its booking, or the plan it's a backup of. */
  const fixed = booked || !!backupOf;
  const offerFor = (v: ActivityValues) =>
    planAt?.(v.dayId ?? UNPLANNED, {
      when: v.when,
      minutes: v.durationMinutes,
      chosen: backupId,
    });
  const taken = fixed ? undefined : offerFor(values);
  const asBackup = !!taken && !taken.full && taken.id === backupId;
  /** A backup's time is its plan's; the one typed before comes back when it's no backup after all. */
  const when = asBackup ? taken.slot : values.when;
  /** The plan it will be a backup of. */
  const planOf = backupOf ?? (asBackup ? taken : undefined);
  const stuck = noRoom && values.when === initial.when && plan?.partOfDay;
  // Import places takes only the title and the day along; anything else typed is asked about first.
  const [toImport, setToImport] = useState(false);
  const goImport = () => onImport?.(values.title.trim(), values.dayId ?? UNPLANNED);
  const leavesMore =
    JSON.stringify({ ...values, title: '', dayId: null }) !==
    JSON.stringify({ ...initial, title: '', dayId: null });
  const dirty = place !== undefined || JSON.stringify(values) !== JSON.stringify(initial);

  /** The offer comes with a time, which on a small phone is at the bottom of what shows. */
  const scroll = useRef<ScrollViewInstance>(null);
  const offered = useRef(false);
  const showOffer = (e: LayoutChangeEvent) => {
    if (offered.current) return;
    offered.current = true;
    // the time stays in view above it
    scroll.current?.scrollTo({
      y: Math.max(0, e.nativeEvent.layout.y - 2 * TOUCH),
      animated: false,
    });
  };
  /** Another day or length keeps the choice only while it's about the same plan. */
  const setTime = (change: Partial<Pick<ActivityValues, 'dayId' | 'when' | 'durationMinutes'>>) => {
    const next = { ...values, ...change };
    setValues(next);
    const on = offerFor(next);
    if (on?.id !== backupId) setBackupId(null);
    if (!on) offered.current = false;
  };
  /** Another time than the plan's: no backup of it. */
  const setWhen = (v: string) => {
    if (v === when) return;
    setTime({ when: v });
    setBackupId(null);
  };

  const submit = async () => {
    setTried(true);
    setFailed(null);
    if (Object.keys(problems).length) {
      if (problems.link) setMore(true);
      return;
    }
    const { dayId: day, startTime, partOfDay, ...rest } = activityInput(values);
    const where = {
      // A picked place brings its own address; otherwise the typed location stands.
      location: place ? place.address || place.name : values.location.trim() || null,
      ...(place !== undefined && { googlePlaceId: place?.googlePlaceId ?? null }),
    };
    try {
      let id = plan?.id;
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
              tripId: trip.id,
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
      onSaved({
        id,
        title: rest.title,
        dayId: day ?? UNPLANNED,
        startTime,
        partOfDay,
        durationMinutes: values.durationMinutes,
        asBackup: !!planOf,
      });
    } catch (err) {
      setFailed(messageFromError(err, t.saveFailed));
    }
  };

  return (
    <Sheet
      title={
        backupOf
          ? plan
            ? it.backups.editTitle
            : it.backups.add
          : plan
            ? it.app.editPlan
            : it.app.addPlan
      }
      onClose={onClose}
      dirty={dirty && !saving}
      leaving={toImport ? { proceed: goImport, reset: () => setToImport(false) } : null}
      scrollRef={scroll}
      footer={
        <View style={{ gap: space.s }}>
          {failed && (
            <Text variant="ui" color={colors.negativeInk} accessibilityRole="alert">
              {failed}
            </Text>
          )}
          <Button
            label={
              plan
                ? saving
                  ? msgs.common.saving
                  : t.save
                : saving
                  ? t.adding
                  : planOf
                    ? it.backups.addSubmit
                    : t.add
            }
            busy={saving}
            onPress={() => void submit()}
          />
        </View>
      }
    >
      {onImport && (
        <Pressable
          accessibilityRole="button"
          disabled={saving}
          onPress={() => (leavesMore ? setToImport(true) : goImport())}
          style={({ pressed }) => [styles.import, pressed && { opacity: 0.7 }]}
        >
          <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
            {msgs.importPlaces.several}
          </Text>
        </Pressable>
      )}
      <TripPlaceField
        tripId={trip.id}
        label={t.what}
        value={values.title}
        onChange={(v) => set('title', v)}
        place={shownPlace}
        onPick={setPlace}
        placeholder={it.app.whatPlaceholder}
        error={tried && problems.title ? it.app.sayWhat : null}
      />
      {backupOf ? (
        <Text variant="meta" color={colors.inkMuted}>
          {it.backups.sameTime(backupOf.title, backupOf.when)}
        </Text>
      ) : booked ? (
        <Text variant="meta" color={colors.inkMuted}>
          {t.bookedFixed}
        </Text>
      ) : (
        <PickerField
          label={t.day}
          value={values.dayId ?? UNPLANNED}
          options={dayOptions(days, today)}
          onChange={(v) => setTime({ dayId: v === UNPLANNED ? null : v })}
        />
      )}
      <View style={styles.pair}>
        {!fixed && (
          <View style={styles.half}>
            <PickerField
              label={t.time}
              value={when}
              options={[
                ...[{ value: '', label: it.anyTime }, ...partOptions()].map((o) => ({
                  ...o,
                  pinned: true,
                })),
                ...STEPS,
              ]}
              openAt={
                stuck
                  ? nearFor(values.dayId ?? UNPLANNED, {
                      from: PART_OF_DAY[stuck].from,
                      minutes: values.durationMinutes,
                    })
                  : timeListOpensAt(when, nearFor(values.dayId ?? UNPLANNED))
              }
              startOpen={changeTime}
              onChange={setWhen}
            />
          </View>
        )}
        <View style={styles.half}>
          <PickerField
            label={t.takes}
            value={String(values.durationMinutes ?? '')}
            options={[
              { value: '', label: t.lengthNotSet },
              ...durationsWith(plan?.durationMinutes).map((m) => ({
                value: String(m),
                label: it.plan.duration(Math.floor(m / 60), m % 60),
              })),
            ]}
            onChange={(v) => setTime({ durationMinutes: v ? Number(v) : null })}
          />
        </View>
      </View>
      {taken && (
        <View onLayout={showOffer}>
          {taken.full ? (
            <Text variant="meta" color={colors.inkSecondary}>
              {it.backups.takenFull(taken.title, MAX_BACKUPS)}
            </Text>
          ) : (
            <SwitchRow
              first
              title={it.backups.asBackup}
              description={
                asBackup
                  ? it.backups.sameTime(taken.title, taken.time)
                  : it.backups.taken(taken.title, taken.time)
              }
              value={asBackup}
              onChange={(on) => setBackupId(on ? taken.id : null)}
            />
          )}
        </View>
      )}
      <TextField
        testID="plan-cost"
        label={t.costPp(currencySymbol(trip.currency))}
        value={values.cost}
        onChangeText={(v) => set('cost', v)}
        keyboardType="decimal-pad"
        placeholder="0.00"
        error={problems.cost ? t.badCost : null}
      />
      {!shownPlace && (
        <TextField
          label={t.location}
          value={values.location}
          onChangeText={(v) => set('location', v)}
          placeholder={t.locationPlaceholder}
        />
      )}
      {more ? (
        <>
          <TextField
            label={t.notes}
            value={values.notes}
            onChangeText={(v) => set('notes', v)}
            placeholder={t.notesPlaceholder}
            multiline
            style={styles.notes}
          />
          <TextField
            label={t.link}
            value={values.link}
            onChangeText={(v) => set('link', v)}
            placeholder={t.linkPlaceholder}
            keyboardType="url"
            autoCapitalize="none"
            autoCorrect={false}
            error={problems.link && (tried || values.link.length > 3) ? t.badLink : null}
          />
        </>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => setMore(true)}
          style={({ pressed }) => [styles.more, pressed && { opacity: 0.7 }]}
        >
          <PlusIcon size={16} color={colors.accentStrong} />
          <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
            {t.addDetails}
          </Text>
        </Pressable>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  // the sheet's own gaps are enough around it
  import: { minHeight: TOUCH, justifyContent: 'center', marginVertical: -space.s },
  // wraps to one column when large text needs the width
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: space.m - 4 },
  half: { flexGrow: 1, flexBasis: 140 },
  notes: { height: 96, paddingTop: space.s + 4, textAlignVertical: 'top' },
  more: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
  },
});
