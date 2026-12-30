import { useMutation } from '@apollo/client/react';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';
import { graphql } from '../../gql';
import type { SuggestPlanBackupsMutation } from '../../gql/graphql';
import { messageFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import { fromSuggestion, MAX_BACKUPS } from '../../lib/shared';
import { colors, font, radius, space, TOUCH } from '../../theme/tokens';
import { Button } from '../Button';
import { CheckIcon, SparkleIcon } from '../Icons';
import { Sheet } from '../Sheet';
import { ErrorBlock, Skeleton } from '../States';
import { Text } from '../Text';

export const SuggestPlanBackupsDocument = graphql(`
  mutation SuggestPlanBackups($planId: ID!, $besides: [String!]) {
    suggestBackups(planId: $planId, besides: $besides) {
      title
      why
      location
      durationMinutes
    }
  }
`);

export const AddPlanBackupsDocument = graphql(`
  mutation AddPlanBackups($planId: ID!, $backups: [BackupInput!]!) {
    addBackups(planId: $planId, backups: $backups) {
      id
      title
    }
  }
`);

type Suggestion = SuggestPlanBackupsMutation['suggestBackups'][number];

/** What the AI would do instead of the plan; the ones ticked become its backups (rules §2 · 03 Backups). */
export function SuggestBackupsSheet({
  plan,
  onClose,
  onAdded,
}: {
  plan: { id: string; title: string; backups: unknown[] };
  onClose: () => void;
  onAdded: (backups: { id: string; title: string }[]) => void;
}) {
  const it = useMessages().itinerary;
  const t = it.backups;
  const [suggest] = useMutation(SuggestPlanBackupsDocument);
  const [addBackups, { loading: saving }] = useMutation(AddPlanBackupsDocument, {
    refetchQueries: 'active',
  });
  const [asking, setAsking] = useState(true);
  const [failed, setFailed] = useState<{ message: string; asking: boolean } | null>(null);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const full = chosen.size >= MAX_BACKUPS - plan.backups.length;

  const ask = async () => {
    setAsking(true);
    // a question that failed is still said while it's tried again
    setFailed((was) => (was?.asking ? was : null));
    try {
      const besides = suggestions.map((s) => s.title);
      const { data } = await suggest({ variables: { planId: plan.id, besides } });
      setSuggestions((shown) => [...shown, ...(data?.suggestBackups ?? [])]);
      setFailed(null);
      AccessibilityInfo.announceForAccessibility(t.suggestHint);
    } catch (err) {
      setFailed({ asking: true, message: messageFromError(err, t.suggestFailed) });
    } finally {
      setAsking(false);
    }
  };
  // each question costs money, so opening asks once, also when React mounts twice
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    void ask();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = (title: string) => {
    const next = new Set(chosen);
    if (!next.delete(title)) next.add(title);
    setChosen(next);
  };
  const add = async () => {
    setFailed(null);
    try {
      const backups = suggestions.filter((s) => chosen.has(s.title)).map(fromSuggestion);
      const { data } = await addBackups({ variables: { planId: plan.id, backups } });
      onAdded(data?.addBackups ?? []);
    } catch (err) {
      setFailed({ asking: false, message: messageFromError(err, t.addFailed) });
    }
  };

  return (
    <Sheet
      title={t.suggestTitle}
      // what's being added would be saved anyway, and come back to a closed sheet
      onClose={() => !saving && onClose()}
      footer={
        suggestions.length > 0 && (
          <View style={{ gap: space.s }}>
            {failed && !failed.asking ? (
              <Text variant="ui" color={colors.negativeInk} accessibilityRole="alert">
                {failed.message}
              </Text>
            ) : null}
            {full && !asking ? (
              <Text variant="meta" color={colors.inkSecondary} accessibilityLiveRegion="polite">
                {t.noMoreRoom(MAX_BACKUPS)}
              </Text>
            ) : null}
            <Button
              label={saving ? it.form.adding : t.addChosen(chosen.size)}
              busy={saving}
              disabled={chosen.size === 0}
              onPress={() => void add()}
            />
          </View>
        )
      }
    >
      {asking || suggestions.length > 0 ? (
        <Text variant="meta" color={colors.inkSecondary} accessibilityLiveRegion="polite">
          {asking ? t.suggesting(plan.title) : t.suggestHint}
        </Text>
      ) : null}
      {suggestions.map((s) => {
        const on = chosen.has(s.title);
        const off = saving || (full && !on);
        const length = it.plan.duration(
          Math.floor((s.durationMinutes ?? 0) / 60),
          (s.durationMinutes ?? 0) % 60,
        );
        const meta = [s.location, s.durationMinutes && t.about(length)].filter(Boolean).join(' · ');
        return (
          <Pressable
            key={s.title}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on, disabled: off }}
            disabled={off}
            onPress={() => toggle(s.title)}
            style={({ pressed }) => [styles.option, on && styles.on, pressed && { opacity: 0.7 }]}
          >
            <View style={[styles.box, on && styles.boxOn]}>
              {on && <CheckIcon size={14} color={colors.surface} strokeWidth={3} />}
            </View>
            <View style={styles.words}>
              <Text variant="strong">{s.title}</Text>
              {meta ? (
                <Text variant="meta" color={colors.inkSecondary}>
                  {meta}
                </Text>
              ) : null}
              <Text variant="meta" color={colors.inkSecondary}>
                {s.why}
              </Text>
            </View>
          </Pressable>
        );
      })}
      {asking && !failed ? (
        <>
          <Skeleton style={styles.skeleton} />
          <Skeleton style={styles.skeleton} />
          <Skeleton style={styles.skeleton} />
        </>
      ) : null}
      {failed?.asking ? <ErrorBlock message={failed.message} onRetry={ask} /> : null}
      {suggestions.length > 0 && !asking && !full && !failed && (
        <Pressable
          accessibilityRole="button"
          disabled={saving}
          onPress={() => void ask()}
          style={styles.more}
        >
          <SparkleIcon size={16} color={colors.accentStrong} />
          <Text variant="ui" color={colors.accentStrong} style={{ fontFamily: font.bold }}>
            {t.suggestMore}
          </Text>
        </Pressable>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  option: {
    minHeight: 56,
    flexDirection: 'row',
    gap: space.m - 4,
    padding: space.m - 4,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.control,
  },
  on: { borderColor: colors.accent, backgroundColor: colors.accentTint },
  words: { flex: 1, gap: 2 },
  box: {
    width: 22,
    height: 22,
    borderRadius: radius.chip,
    borderWidth: 1.5,
    borderColor: colors.borderInput,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  skeleton: { height: 84, borderRadius: radius.control },
  more: {
    minHeight: TOUCH,
    flexDirection: 'row',
    gap: space.s,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
