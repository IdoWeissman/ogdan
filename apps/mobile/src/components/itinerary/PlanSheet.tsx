import { useQuery } from '@apollo/client/react';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import type { ScrollView } from 'react-native';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import type { MobilePlanFragment, MobilePlanFieldsFragment } from '../../gql/graphql';
import { useMessages } from '../../lib/language';
import {
  activityDirections,
  asksWho,
  costText,
  hourPassed,
  linkText,
  lookUpUrl,
  whenText,
  type TripForecast,
} from '../../lib/shared';
import { useTrip } from '../../lib/trip';
import { colors, font, space, TOUCH } from '../../theme/tokens';
import { Button } from '../Button';
import { ExternalIcon } from '../Icons';
import { PickerField } from '../PickerField';
import { Sheet } from '../Sheet';
import { Text } from '../Text';
import { withForecast } from './DayForecast';
import { IssueNotes, WaysOut, type PlanIssue, type WayOut } from './IssueNotes';
import { moveOptions, UNPLANNED, type PlanDay } from './planDays';
import { AppPlacesOnDocument } from './TripPlaceField';
import { AnswerButtons, useAnswer, WhosJoining } from './WhosJoining';

/** An opened plan (rules M1–M4 · App Itinerary): everything about it, Edit, Move and Remove. */
export function PlanSheet({
  plan: p,
  backupOf,
  onInstead,
  switching,
  children,
  startAtChildren = false,
  startAtMove = false,
  backupsWay,
  onSuggest,
  forecast,
  days,
  today,
  dayId,
  dayTitle,
  canEdit,
  movable,
  over,
  removing,
  failed,
  issues,
  onEdit,
  onChangeTime,
  onMove,
  onRemove,
  onOpenPlace,
  onOpenBooking,
  stillBooked,
  onClose,
}: {
  /** A plan, or a backup at its plan's time. */
  plan: MobilePlanFieldsFragment;
  /** This one is a backup of that plan. */
  backupOf?: MobilePlanFragment;
  /** Does it instead of its plan, for everyone. */
  onInstead?: () => void;
  switching?: boolean;
  /** The plan's own backups. */
  children?: ReactNode;
  /** Opens there: back from adding a backup. */
  startAtChildren?: boolean;
  /** Opens with the days to move to. */
  startAtMove?: boolean;
  /** Under the weather's note: to its backups, which are further down here without an `onPress`; `some`: it has one already. */
  backupsWay?: { label: string; onPress?: () => void; some?: boolean };
  /** There too, while there's room: the AI's ideas for one. */
  onSuggest?: () => void;
  /** What the days to move to say. */
  forecast: TripForecast;
  days: PlanDay[];
  today: string;
  dayId: string;
  dayTitle: string;
  canEdit: boolean;
  /** A booked plan moves with its booking, and a finished one stays where it happened. */
  movable: boolean;
  /** Its day is over: who joined is a record now. */
  over: boolean;
  removing: boolean;
  /** Why Remove didn't work. */
  failed?: string | null;
  /** What doesn't work about it, or could be better. */
  issues: readonly PlanIssue[];
  onEdit: () => void;
  /** When its part of the day has a problem: straight to another time. */
  onChangeTime?: () => void;
  onMove: (dayId: string) => void;
  onRemove: () => void;
  onOpenPlace?: () => void;
  onOpenBooking?: () => void;
  /** What was booked for the hour, when this is done instead. */
  stillBooked?: { label: string; onPress: () => void };
  onClose: () => void;
}) {
  const msgs = useMessages();
  const it = msgs.itinerary;
  const t = it.sheet;
  const { trip } = useTrip();
  const directions = activityDirections(
    p,
    trip.destination,
    days.find((d) => d.id === dayId)?.date.slice(0, 10),
  );
  const minutes = p.durationMinutes;
  /** An AI idea that is no one place. */
  const choosesPlace = canEdit && !!p.suggestedByAi && !p.place;
  const { data: places } = useQuery(AppPlacesOnDocument, { skip: !choosesPlace });
  /** Once: what loads later moves nobody who has scrolled on. */
  const arrived = useRef(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const childrenAt = useRef(0);
  /** Counts the times Move to another day was pressed under the weather's note. */
  const [moves, setMoves] = useState(0);
  const passed = hourPassed(p, forecast.now.time);
  const inWeather = !backupOf && issues.some((i) => i.weather);
  const toBackups = () => scroll.current?.scrollTo({ y: childrenAt.current, animated: false });
  const toThem = ({ label, onPress = toBackups }: NonNullable<typeof backupsWay>) => ({
    label,
    onPress,
  });
  const ways: WayOut[] = [
    ...(inWeather && backupsWay && backupsWay.some ? [toThem(backupsWay)] : []),
    ...(inWeather && backupsWay && onSuggest
      ? [{ label: it.backups.suggest, onPress: onSuggest }]
      : []),
    ...(inWeather && backupsWay && !backupsWay.some ? [toThem(backupsWay)] : []),
    ...(inWeather && movable
      ? [{ label: it.moveToAnother, onPress: () => setMoves((n) => n + 1) }]
      : []),
  ];
  const group = !backupOf && asksWho(p, trip.members.length);
  const asks = group && !over;
  const answer = useAnswer(p);
  /** Something else leads: managing it comes after the details. */
  const manageBelow = asks || !!onInstead;
  const manage = canEdit && (
    <View style={{ flexDirection: 'row', gap: space.s }}>
      <Button
        variant="destructive"
        label={t.remove}
        busy={removing}
        onPress={onRemove}
        style={{ flex: 1 }}
      />
      <Button
        variant={manageBelow ? 'secondary' : 'primary'}
        label={t.edit}
        onPress={onEdit}
        style={{ flex: 1 }}
      />
    </View>
  );
  return (
    <Sheet
      title={p.title}
      scrollRef={scroll}
      onClose={onClose}
      // the common answer sits within thumb's reach; managing the plan comes after it
      footer={
        asks ? (
          <AnswerButtons plan={p} answer={answer} />
        ) : onInstead ? (
          <Button
            label={switching ? it.backups.switching : it.backups.instead}
            busy={switching}
            onPress={onInstead}
          />
        ) : (
          manage
        )
      }
    >
      {issues.length > 0 && (
        <View>
          <IssueNotes issues={issues} />
          <WaysOut ways={ways} title={p.title} />
        </View>
      )}
      {backupOf && (
        <Text color={colors.inkSecondary}>
          {it.backups.inCaseOf(backupOf.title)}
          {onInstead && trip.members.length > 1 ? ` ${it.backups.forEveryone}` : ''}
          {onInstead && backupOf.booking ? ` ${it.backups.bookingStays(backupOf.title)}` : ''}
        </Text>
      )}
      {p.suggestedByAi && (
        <View>
          <Text color={colors.inkSecondary}>
            {p.openWhenAdded ? it.backups.aiCheckOpen : it.backups.aiCheck}
          </Text>
          <LinkText
            external
            label={it.backups.lookUp}
            a11y={`${it.backups.lookUp}${it.backups.forTitle(p.title)}`}
            onPress={() => void Linking.openURL(lookUpUrl(p, trip.destination))}
          />
          {/* the form starts with What, where places are searched */}
          {choosesPlace && !!places?.maps.placesEnabled && (
            <LinkText
              label={it.backups.choosePlace}
              a11y={`${it.backups.choosePlace}${it.backups.forTitle(p.title)}`}
              onPress={onEdit}
            />
          )}
        </View>
      )}
      {onChangeTime && (
        <Button variant="secondary" label={it.dayPlan.changeTime} onPress={onChangeTime} />
      )}
      {group && (
        <WhosJoining plan={p} over={over} onClear={asks ? () => answer.give(null) : undefined} />
      )}
      <Row label={t.when}>
        <Text variant="strong">
          {dayTitle} · {whenText(p) ?? it.anyTime}
        </Text>
      </Row>
      {minutes ? (
        <Row label={t.takes}>
          <Text variant="strong">{it.plan.duration(Math.floor(minutes / 60), minutes % 60)}</Text>
        </Row>
      ) : null}
      {(p.location || onOpenPlace) && (
        <Row label={t.where}>
          {p.location ? <Text variant="strong">{p.location}</Text> : null}
          <View style={styles.links}>
            {onOpenPlace && <LinkText label={it.placeDetails} onPress={onOpenPlace} />}
            {directions && (
              <LinkText
                external
                label={msgs.overview.directions}
                a11y={`${msgs.overview.directions}${t.directionsFor(p.title)}`}
                onPress={() => void Linking.openURL(directions)}
              />
            )}
          </View>
        </Row>
      )}
      {p.costPerPerson ? (
        <Row label={t.cost}>
          <Text variant="strong">{costText(p.costPerPerson, trip.currency, it)}</Text>
        </Row>
      ) : null}
      {p.description ? (
        <Row label={t.notes}>
          <Text>{p.description}</Text>
        </Row>
      ) : null}
      {p.link ? (
        <Row label={t.link}>
          <LinkText
            external
            label={linkText(p.link)}
            onPress={() => void Linking.openURL(p.link!)}
          />
        </Row>
      ) : null}
      {onOpenBooking && (
        <Row label={t.booking}>
          <LinkText
            label={
              backupOf
                ? [it.booked, p.booking?.confirmationCode].filter(Boolean).join(' · ')
                : t.openBooking
            }
            onPress={onOpenBooking}
          />
        </Row>
      )}
      {stillBooked && (
        <Row label={t.booking}>
          <LinkText lines={3} label={stillBooked.label} onPress={stillBooked.onPress} />
        </Row>
      )}
      <Row label={t.addedBy}>
        <Text variant="strong">{p.createdBy.name}</Text>
      </Row>
      {children ? (
        <View
          onLayout={(e) => {
            const { y } = e.nativeEvent.layout;
            childrenAt.current = y;
            if (!startAtChildren || arrived.current) return;
            arrived.current = true;
            scroll.current?.scrollTo({ y, animated: false });
          }}
        >
          {children}
        </View>
      ) : null}
      {movable && (
        <PickerField
          key={moves}
          label={it.moveToAnother}
          value=""
          placeholder={it.moveToPlaceholder}
          options={withForecast(
            moveOptions(days, today, dayId || UNPLANNED, passed),
            days,
            forecast,
          )}
          startOpen={startAtMove || moves > 0}
          onChange={onMove}
        />
      )}
      {manageBelow && manage}
      {failed ? (
        <Text variant="meta" color={colors.negativeInk} accessibilityRole="alert">
          {failed}
        </Text>
      ) : null}
    </Sheet>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ gap: 2 }}>
      <Text variant="meta" color={colors.inkMuted}>
        {label}
      </Text>
      {children}
    </View>
  );
}

function LinkText({
  label,
  a11y,
  external = false,
  lines = 1,
  onPress,
}: {
  label: string;
  a11y?: string;
  external?: boolean;
  /** Words wrap; an address is cut. */
  lines?: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={external ? 'link' : 'button'}
      accessibilityLabel={a11y ?? label}
      onPress={onPress}
      style={({ pressed }) => [styles.link, pressed && { opacity: 0.7 }]}
    >
      <Text
        variant="ui"
        color={colors.accentStrong}
        numberOfLines={lines}
        style={{ fontFamily: font.bold, flexShrink: 1 }}
      >
        {label}
      </Text>
      {external && <ExternalIcon size={14} color={colors.accentStrong} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.l },
  // the 44px target reaches into the gaps around it, so the rows stay evenly spaced
  link: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    marginVertical: -space.s,
  },
});
