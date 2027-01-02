import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button } from '../../../../../src/components/Button';
import { DiscardSheet } from '../../../../../src/components/DiscardSheet';
import {
  AlertIcon,
  CheckIcon,
  CloseIcon,
  ExternalIcon,
  ImageIcon,
} from '../../../../../src/components/Icons';
import { dayOptions, dayTitle, UNPLANNED } from '../../../../../src/components/itinerary/planDays';
import { useOpenMaps } from '../../../../../src/components/itinerary/useOpenMaps';
import { usePlanActions } from '../../../../../src/components/itinerary/usePlanActions';
import { KeyboardScreen } from '../../../../../src/components/KeyboardScreen';
import { MapCanvas } from '../../../../../src/components/MapCanvas';
import { MapMark } from '../../../../../src/components/MapMark';
import { PickerField } from '../../../../../src/components/PickerField';
import { Segmented } from '../../../../../src/components/Segmented';
import { Skeleton } from '../../../../../src/components/States';
import { Text } from '../../../../../src/components/Text';
import { TextField } from '../../../../../src/components/TextField';
import { useToast } from '../../../../../src/components/Toast';
import { graphql } from '../../../../../src/gql';
import { messageFromError } from '../../../../../src/lib/errors';
import { todayIn } from '../../../../../src/lib/format';
import { readPlacesIn, type PickedFile } from '../../../../../src/lib/importer';
import { useMessages } from '../../../../../src/lib/language';
import type { MapStop } from '../../../../../src/lib/mapStops';
import { pickPicture } from '../../../../../src/lib/pick';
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
  selectAll,
  toggled,
  toImported,
  type PlacesFound,
} from '../../../../../src/lib/shared';
import { takeSharedImport } from '../../../../../src/lib/sharedImport';
import { useTrip } from '../../../../../src/lib/trip';
import { colors, font, radius, space, TOUCH } from '../../../../../src/theme/tokens';

export const ImportDaysDocument = graphql(`
  query ImportDays($id: ID!) {
    maps {
      placesEnabled
      mapEnabled
    }
    trip(id: $id) {
      id
      days {
        id
        position
        date
      }
    }
  }
`);

export const ImportPlacesDocument = graphql(`
  mutation ImportPlaces(
    $tripId: ID!
    $places: [ImportedPlaceInput!]!
    $scheduleNow: Boolean
    $dayId: ID
  ) {
    importPlaces(tripId: $tripId, places: $places, scheduleNow: $scheduleNow, dayId: $dayId) {
      id
      place {
        id
      }
    }
  }
`);

type Params = { shared?: string; text?: string; as?: string; day?: string };

/**
 * Import places on the phone (rules §2 · 21, M1–M4 · App import places): paste a text or Google
 * Maps links, or add a screenshot; then choose which of the places found become ideas or plans.
 * `?shared=1` takes what another app shared, `?text=` starts with a text, `?as=ideas` comes from
 * Proposals and goes back there, `?day=` from that day, where plans go unless changed.
 */
export default function ImportPlacesRoute() {
  // Opened again for something else while it's still there, it starts over.
  const { shared, text, as, day } = useLocalSearchParams<Params>();
  return <ImportPlacesScreen key={[shared, text, as, day].join('|')} />;
}

function ImportPlacesScreen() {
  const { trip } = useTrip();
  const { importPlaces: t, common, itinerary } = useMessages();
  const params = useLocalSearchParams<Params>();
  const openMaps = useOpenMaps();
  const client = useApolloClient();
  const toast = useToast();
  const today = todayIn(trip.timeZone);
  const { data } = useQuery(ImportDaysDocument, { variables: { id: trip.id } });
  const days = data?.trip?.days ?? [];
  const { takeBack } = usePlanActions({ days: [], unplanned: [], today });
  const [start] = useState(() => {
    const shared = params.shared ? takeSharedImport() : null;
    return { text: shared?.text ?? params.text ?? '', picture: shared?.files[0] ?? null };
  });
  const [text, setText] = useState(start.text);
  const [picture, setPicture] = useState<PickedFile | null>(start.picture);
  const [reading, setReading] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [found, setFound] = useState<PlacesFound | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set());
  const [selected, setSelected] = useState<string | null>(null);
  const [as, setAs] = useState<'ideas' | 'plans'>(params.as === 'ideas' ? 'ideas' : 'plans');
  const [pickedDay, setPickedDay] = useState(params.day || UNPLANNED);
  const toDay = as === 'plans' ? days.find((d) => d.id === pickedDay) : undefined;
  /** "Not this place": added by name, without Google's pin. */
  const [unpinned, setUnpinned] = useState<ReadonlySet<number>>(new Set());
  const [pictureFailed, setPictureFailed] = useState<string | null>(null);
  const [importPlaces, { loading: saving }] = useMutation(ImportPlacesDocument);
  const [done, setDone] = useState(false);
  const [leave, setLeave] = useState<{ go: () => void } | null>(null);
  const dirty = !!text.trim() || !!picture;
  /** Counts the readings: one that was stopped is no longer listened to. */
  const reads = useRef(0);
  const stop = () => {
    reads.current++;
    setReading(false);
  };
  // The phone's Back goes one step back, like the one at the top.
  const letGo = usePreventRemove((dirty || reading) && !done, ({ repeat }) => {
    if (saving) return; // it goes on by itself once they're added
    if (reading) stop();
    else if (reviewing) setReviewing(false);
    else setLeave({ go: repeat });
  });

  const goTo = (screen: 'itinerary' | 'proposals', added?: string[]) => {
    router.dismissTo({ pathname: '/trips/[id]/itinerary', params: { id: trip.id } });
    if (screen === 'proposals')
      router.navigate({
        pathname: '/trips/[id]/proposals',
        params: { id: trip.id, ...(added && { added: added.join() }) },
      });
  };
  const close = () => {
    if (dirty) setLeave({ go: () => goTo(params.as === 'ideas' ? 'proposals' : 'itinerary') });
    else goTo(params.as === 'ideas' ? 'proposals' : 'itinerary');
  };

  // What was read, or is still being read, stays good until it's changed: asking again would cost
  // again.
  const asked = useRef<Promise<PlacesFound> | null>(null);
  const changed = () => {
    asked.current = null;
    setFound(null);
    setFailed(null);
    setPictureFailed(null);
  };
  const choosePicture = async () => {
    try {
      const file = await pickPicture();
      if (!file) return;
      changed();
      setPicture(file);
    } catch (err) {
      setPictureFailed(messageFromError(err, t.readFailed));
    }
  };

  const find = async (pressed = true) => {
    if (found && found.missed !== 'unanswered') return setReviewing(true);
    const problem = picture && pictureProblem({ type: picture.mimeType, size: picture.size });
    if (problem) return setPictureFailed(problem);
    const turn = ++reads.current;
    setPictureFailed(null);
    setReading(true);
    setFailed(null);
    const asking = (asked.current ??= readPlacesIn(trip.id, { text, picture, pressed }));
    try {
      const answer = await asking;
      if (turn !== reads.current) return;
      asked.current = null;
      if (!answer.places.length) return setFailed(t.none);
      setFound(answer);
      setChosen(fresh(answer.places));
      setUnpinned(new Set());
      setSelected(null);
      setReviewing(true);
      AccessibilityInfo.announceForAccessibility(
        [t.foundTitle(answer.places.length), missedLine(answer)].filter(Boolean).join('. '),
      );
    } catch (err) {
      if (asked.current === asking) asked.current = null;
      if (turn === reads.current) setFailed(err instanceof Error ? err.message : t.readFailed);
    } finally {
      if (turn === reads.current) setReading(false);
    }
  };
  // Links to places cost no AI question, so they're read at once; anything else waits for a press.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || start.picture || !onlyMapsLinks(start.text)) return;
    started.current = true;
    void find(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const places = useMemo(
    () => (found?.places ?? []).map((p, i) => (unpinned.has(i) ? { ...p, match: null } : p)),
    [found, unpinned],
  );
  const stops = useMemo(
    () =>
      places.flatMap((p, i): MapStop[] =>
        p.match
          ? [
              {
                key: String(i),
                kind: 'stop',
                title: p.name,
                mark: String(i + 1),
                time: null,
                place: {
                  id: p.match.googlePlaceId,
                  googlePlaceId: p.match.googlePlaceId,
                  lat: p.match.lat,
                  lng: p.match.lng,
                },
              },
            ]
          : [],
      ),
    [places],
  );
  // Google's map closes an Android build that has no Maps key, such as the tests' one, so it's
  // only opened where maps are set up.
  const showMap = !!data?.maps.mapEnabled && stops.length > 0;
  const toggle = (i: number) => {
    setChosen(toggled(chosen, i));
    setSelected(String(i));
  };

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
      const ids = added.map((a) => a.id);
      // they're added: a failed refresh mustn't offer to add them again
      await client.refetchQueries({ include: 'active' }).catch(() => undefined);
      const pins = sent.filter((p) => p.match).length;
      const where = day ? dayTitle(day, today) : itinerary.unplanned;
      toast(addedLine(added, pins, as, where), takeBack(...ids));
      letGo();
      setDone(true);
      goTo(as === 'ideas' ? 'proposals' : 'itinerary', ids);
    } catch (err) {
      setFailed(messageFromError(err, t.addFailed));
    }
  };

  const tooLong = text.trim().length > MAX_PLACES_TEXT;
  const notes = missedLine(found);

  return (
    <KeyboardScreen>
      <View style={styles.head}>
        <Pressable
          accessibilityRole="button"
          disabled={saving}
          onPress={() => {
            setFailed(null);
            if (reading) stop();
            else if (reviewing) setReviewing(false);
            else close();
          }}
          style={styles.headBtn}
        >
          <Text variant="ui" color={colors.accentStrong} style={styles.bold}>
            {reviewing ? common.back : common.cancel}
          </Text>
        </Pressable>
        <Text variant="title" accessibilityRole="header" style={styles.title}>
          {reviewing ? t.foundTitle(places.length) : t.title}
        </Text>
        <View style={styles.headBtn} />
      </View>

      {reviewing ? (
        <>
          <ScrollView contentContainerStyle={styles.content}>
            {showMap && (
              <MapCanvas stops={stops} selected={selected} onSelect={setSelected} height={200} />
            )}
            {!!notes && (
              <View style={styles.note}>
                <AlertIcon size={20} color={colors.ink} />
                <Text variant="ui" style={styles.fill}>
                  {notes}
                </Text>
              </View>
            )}
            <View style={{ gap: space.s }}>
              <Text variant="strong">{t.addAs}</Text>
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
            </View>
            {as === 'plans' && (
              <PickerField
                label={t.day}
                value={toDay?.id ?? UNPLANNED}
                onChange={setPickedDay}
                options={dayOptions(days, today)}
                openAt={days.find((d) => d.date.slice(0, 10) >= today)?.id}
              />
            )}
            <View style={styles.count}>
              <Text variant="ui" color={colors.inkSecondary} accessibilityLiveRegion="polite">
                {chosenLine(places, chosen.size)}
              </Text>
              {isMany(places) && (
                <TextButton
                  label={chosen.size ? t.clearAll : t.selectAll}
                  disabled={saving}
                  onPress={() => setChosen(chosen.size ? new Set() : selectAll(places))}
                />
              )}
            </View>
            <View accessibilityLabel={t.places} style={{ gap: space.s }}>
              {places.map((p, i) => {
                const on = chosen.has(i);
                const google = onGoogle(p);
                const called = google.called && t.onMapsAs(google.called);
                const off = unpinned.has(i);
                const stop = stops.find((s) => s.key === String(i));
                const about = [
                  placeArea(p),
                  p.note,
                  google.at && t.onMaps(google.at),
                  off ? t.noPin : data?.maps.placesEnabled && !p.match && t.notOnMaps,
                ].flatMap((line) => line || []);
                return (
                  <View key={i} style={[styles.option, on && styles.on]}>
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on, disabled: saving }}
                      accessibilityLabel={[p.name, called, ...about, p.onTrip && t.onTrip]
                        .filter(Boolean)
                        .join(', ')}
                      disabled={saving}
                      onPress={() => toggle(i)}
                      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
                    >
                      <View style={[styles.box, on && styles.boxOn]}>
                        {on && <CheckIcon size={14} color={colors.surface} strokeWidth={3} />}
                      </View>
                      <View style={styles.words}>
                        <Text variant="strong">{p.name}</Text>
                        {called && (
                          <Text variant="meta" style={{ fontFamily: font.semibold }}>
                            {called}
                          </Text>
                        )}
                        {about.map((line) => (
                          <Text key={line} variant="meta" color={colors.inkSecondary}>
                            {line}
                          </Text>
                        ))}
                        {p.onTrip && (
                          <Text variant="meta" style={{ fontFamily: font.semibold }}>
                            {t.onTrip}
                          </Text>
                        )}
                      </View>
                      {showMap && stop && <MapMark stop={stop} active={selected === stop.key} />}
                    </Pressable>
                    {/* its own row, so pressing these never ticks it */}
                    {(p.match || off) && (
                      <View style={styles.actions}>
                        {p.match && (
                          <TextButton
                            label={t.see}
                            about={t.forPlace(p.name)}
                            link
                            onPress={() => p.match && openMaps(googleUrl(p.match))}
                          />
                        )}
                        <TextButton
                          label={off ? t.putBack : t.notThis}
                          about={t.forPlace(p.name)}
                          disabled={saving}
                          onPress={() => setUnpinned(toggled(unpinned, i))}
                        />
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          </ScrollView>
          <View style={styles.footer}>
            {failed && (
              <Text variant="ui" color={colors.negativeInk} accessibilityRole="alert">
                {failed}
              </Text>
            )}
            <Button
              label={saving ? t.adding : addLabel(chosen.size, as, toDay, today)}
              busy={saving}
              disabled={chosen.size === 0}
              onPress={() => void add()}
            />
          </View>
        </>
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {reading ? (
              <>
                <Text variant="ui" color={colors.inkSecondary} accessibilityLiveRegion="polite">
                  {t.findingLong}
                </Text>
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} style={{ height: 88, borderRadius: radius.control }} />
                ))}
              </>
            ) : (
              <>
                {failed && (
                  <View style={[styles.note, styles.problem]}>
                    <AlertIcon size={20} color={colors.attentionInk} />
                    <Text
                      variant="ui"
                      color={colors.attentionInk}
                      accessibilityRole="alert"
                      accessibilityLiveRegion="assertive"
                      style={styles.fill}
                    >
                      {failed}
                    </Text>
                  </View>
                )}
                <Text variant="ui" color={colors.inkSecondary}>
                  {t.intro}
                </Text>
                <TextField
                  label={t.text}
                  value={text}
                  onChangeText={(value) => {
                    changed();
                    setText(value);
                  }}
                  placeholder={t.textPlaceholder}
                  multiline
                  style={styles.text}
                />
                {tooLong && (
                  <Text variant="meta" color={colors.negativeInk} accessibilityRole="alert">
                    {t.tooLong(MAX_PLACES_TEXT.toLocaleString())}
                  </Text>
                )}
                {picture ? (
                  <View style={styles.picture}>
                    <Image source={{ uri: picture.uri }} style={styles.thumb} />
                    <View style={styles.words}>
                      <Text variant="strong">{t.screenshot}</Text>
                      <Text variant="meta" color={colors.inkMuted} numberOfLines={1}>
                        {picture.name}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t.removeScreenshot}
                      onPress={() => {
                        changed();
                        setPicture(null);
                      }}
                      style={styles.iconBtn}
                    >
                      <CloseIcon size={16} color={colors.inkMuted} />
                    </Pressable>
                  </View>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void choosePicture()}
                    style={({ pressed }) => [
                      styles.pick,
                      pressed && { backgroundColor: colors.surfaceMuted },
                    ]}
                  >
                    <View style={styles.pickIcon}>
                      <ImageIcon size={20} color={colors.accent} />
                    </View>
                    <Text variant="strong" style={{ flex: 1 }}>
                      {t.app.choosePhoto}
                    </Text>
                  </Pressable>
                )}
                {pictureFailed && (
                  <Text variant="ui" color={colors.negativeInk} accessibilityRole="alert">
                    {pictureFailed}
                  </Text>
                )}
                <Text variant="meta" color={colors.inkMuted}>
                  {t.notYet}
                </Text>
                <Text variant="meta" color={colors.inkMuted}>
                  {t.privacy}
                </Text>
              </>
            )}
          </ScrollView>
          <View style={styles.footer}>
            <Button
              label={reading ? t.finding : t.find}
              busy={reading}
              disabled={!dirty || tooLong}
              onPress={() => void find()}
            />
          </View>
        </>
      )}
      {leave && !saving && (
        <DiscardSheet
          title={t.discardAsk}
          onKeep={() => setLeave(null)}
          onDiscard={() => {
            setLeave(null);
            letGo();
            setDone(true);
            leave.go();
          }}
        />
      )}
    </KeyboardScreen>
  );
}

/** A bold word to press: See on Google Maps, Clear all. `about` is only for screen readers. */
function TextButton({
  label,
  about = '',
  link = false,
  disabled = false,
  onPress,
}: {
  label: string;
  about?: string;
  /** It leaves the app. */
  link?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={link ? 'link' : 'button'}
      accessibilityLabel={label + about}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.textButton, pressed && { opacity: 0.7 }]}
    >
      <Text variant="ui" color={colors.accentStrong} style={styles.bold}>
        {label}
      </Text>
      {link && <ExternalIcon size={14} color={colors.accentStrong} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bold: { fontFamily: font.bold },
  fill: { flex: 1 },
  note: {
    flexDirection: 'row',
    gap: space.s,
    padding: space.m - 4,
    borderRadius: radius.control,
    backgroundColor: colors.surfaceMuted,
  },
  problem: { backgroundColor: colors.attention },
  count: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space.m,
  },
  textButton: { minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: space.xs },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.s,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  headBtn: { minWidth: 72, minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: space.s },
  title: { flex: 1, textAlign: 'center' },
  content: { padding: space.m, paddingBottom: space.xl, gap: space.m },
  text: { height: 160, paddingTop: 12, textAlignVertical: 'top' },
  words: { flex: 1, minWidth: 0, gap: 2 },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.m - 4,
    padding: space.m - 4,
  },
  // in line with the words
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: space.l,
    paddingStart: 22 + 2 * (space.m - 4),
    marginTop: -space.s,
  },
  option: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  on: { borderColor: colors.accent, backgroundColor: colors.accentTint },
  box: {
    width: 22,
    height: 22,
    borderRadius: radius.chip,
    borderWidth: 1.5,
    borderColor: colors.borderInput,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  boxOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  picture: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m - 4,
    padding: space.m - 4,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  thumb: { width: 48, height: 64, borderRadius: radius.chip },
  iconBtn: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  pick: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m - 4,
    padding: space.m - 4,
    borderRadius: radius.card,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderInput,
    backgroundColor: colors.surface,
  },
  pickIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.card,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentTint,
  },
  footer: {
    gap: space.s,
    padding: space.m,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
});
