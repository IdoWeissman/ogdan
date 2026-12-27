import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useMessages } from '../../lib/language';
import { dayRouteText, type dayRoute } from '../../lib/shared';
import { colors, font, radius, space, TOUCH } from '../../theme/tokens';
import { ExternalIcon, MapIcon } from '../Icons';
import { Text } from '../Text';
import { useToast } from '../Toast';

/** The day check's, above it: their icons and words line up. */
const ICON = 16;
const EDGE = space.s - 1;

/**
 * The day's stops as a route in Google Maps (rules §2 · 03 Directions for the day): one row. A day
 * that needs several links has a heading, then a row per part. Under one that drives, the way to
 * go by bus or train.
 */
export function DayRouteLinks({
  route,
  out,
  today,
}: {
  route: NonNullable<ReturnType<typeof dayRoute>>;
  /** Titles of the shown stops the viewer is out of: not on their route. */
  out: readonly string[];
  today: boolean;
}) {
  const messages = useMessages();
  const t = messages.itinerary.route;
  const { tryAgain } = messages.common;
  const toast = useToast();
  const { title, about, parts } = dayRouteText(route, out, today, t);
  const many = parts.length > 1;
  const words = (name: string, detail: string, color: string) => (
    <View style={{ flex: 1 }}>
      <Text variant="ui" color={color} style={{ fontFamily: font.bold }}>
        {name}
      </Text>
      {!!detail && (
        <Text variant="meta" color={colors.inkSecondary}>
          {detail}
        </Text>
      )}
    </View>
  );
  const openMaps = (url: string) => {
    Linking.openURL(url).catch(() =>
      toast(t.openFailed, {
        kind: 'error',
        action: { label: tryAgain, onPress: () => openMaps(url) },
      }),
    );
  };
  const link = (i: number, name: string, detail: string) => (
    <Pressable
      key={i}
      accessibilityRole="link"
      accessibilityLabel={[name, detail, t.opens].filter(Boolean).join(', ')}
      onPress={() => openMaps(route.parts[i]!.url)}
      style={({ pressed }) => [styles.row, many && styles.part, pressed && { opacity: 0.7 }]}
    >
      {!many && <MapIcon size={ICON} color={colors.accentStrong} />}
      {words(name, detail, colors.accentStrong)}
      <ExternalIcon size={16} color={colors.accentStrong} />
    </Pressable>
  );
  return (
    <View style={styles.around}>
      <View style={styles.box}>
        {many ? (
          <>
            <View style={styles.row}>
              <MapIcon size={ICON} color={colors.accentStrong} />
              {words(title, about, colors.ink)}
            </View>
            {parts.map((p, i) => link(i, p.name, p.about))}
          </>
        ) : (
          link(0, title, about)
        )}
      </View>
      {route.noTransit && (
        <Text variant="meta" color={colors.inkMuted} style={styles.note}>
          {t.byTransitPlans}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  around: { marginHorizontal: space.m, marginBottom: space.s, gap: space.xs },
  note: { paddingHorizontal: space.s },
  box: {
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
  },
  row: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingHorizontal: EDGE,
    paddingVertical: space.s,
  },
  /** In line with the heading's words. */
  part: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingStart: EDGE + ICON + space.s,
  },
});
