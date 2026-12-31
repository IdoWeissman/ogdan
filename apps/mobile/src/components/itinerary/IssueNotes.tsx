import { StyleSheet, View } from 'react-native';
import { colors, font, space } from '../../theme/tokens';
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

const styles = StyleSheet.create({
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.s },
});
