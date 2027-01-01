import { Pressable, StyleSheet, View } from 'react-native';
import { useMessages } from '../../lib/language';
import { colors, font, space, TOUCH } from '../../theme/tokens';
import { AlertIcon, BulbIcon } from '../Icons';
import { Text } from '../Text';
import { WeatherIcon } from '../TripScene';
import type { WeatherAdvice } from '../../lib/shared';

export interface PlanIssue {
  message: string;
  activityId?: string | null;
  /** A problem (closed, no time to get there); otherwise advice. */
  blocking: boolean;
  /** What the forecast's advice is about. */
  weather?: WeatherAdvice['condition'];
}

/**
 * What the day plan noticed, problems first (the web's IssueNotes, rules §2 · 03): a problem wears
 * the attention colour, advice is quiet, so it never reads as an error. The forecast's has the
 * weather's own icon.
 */
export function IssueNotes({ issues }: { issues: readonly PlanIssue[] }) {
  if (!issues.length) return null;
  const sorted = [...issues].sort((a, b) => Number(b.blocking) - Number(a.blocking));
  return (
    <View style={{ gap: space.xs }}>
      {sorted.map((i, n) => (
        <View key={`${i.message}-${n}`} style={styles.note}>
          {i.blocking ? (
            <AlertIcon size={16} color={colors.attentionInk} />
          ) : i.weather ? (
            <WeatherIcon
              condition={i.weather}
              night={false}
              size={16}
              color={colors.accentStrong}
            />
          ) : (
            <BulbIcon size={16} color={colors.inkMuted} />
          )}
          <Text
            variant="meta"
            color={i.blocking ? colors.attentionInk : colors.inkSecondary}
            style={[{ flex: 1 }, i.blocking && { fontFamily: font.bold }]}
          >
            {i.message}
          </Text>
        </View>
      ))}
    </View>
  );
}

export interface WayOut {
  label: string;
  onPress: () => void;
}

/** What to do about what the notes over it say: another time, a backup, another day. */
export function WaysOut({ ways, title }: { ways: readonly WayOut[]; title: string }) {
  const t = useMessages().itinerary.backups;
  if (!ways.length) return null;
  return (
    <View style={styles.ways}>
      {ways.map(({ label, onPress }) => (
        <Pressable
          key={label}
          accessibilityRole="button"
          accessibilityLabel={`${label}${t.forTitle(title)}`}
          onPress={onPress}
          style={({ pressed }) => [styles.way, pressed && { opacity: 0.7 }]}
        >
          <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  ways: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.m },
  way: { minHeight: TOUCH, minWidth: TOUCH, justifyContent: 'center' },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.s },
});
