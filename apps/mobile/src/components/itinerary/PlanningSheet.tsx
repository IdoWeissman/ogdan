import { useMutation } from '@apollo/client/react';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { GetAround, Pace } from '../../gql/graphql';
import { messageFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import { getAroundOptions, paces } from '../../lib/shared';
import { colors, space } from '../../theme/tokens';
import { Button } from '../Button';
import { Segmented } from '../Segmented';
import { Sheet } from '../Sheet';
import { Text } from '../Text';
import { UpdateMobilePlanningDocument } from './dayPlan';

/**
 * How the trip's days are planned (the web's Day planning, rules §2 · 03 Pace): the day checks and
 * Arrange this day follow it. Editors change it; everyone can see it.
 */
export function PlanningSheet({
  tripId,
  canEdit,
  onClose,
  ...initial
}: {
  tripId: string;
  pace: Pace;
  getAround: GetAround;
  canEdit: boolean;
  onClose: () => void;
}) {
  const msgs = useMessages();
  const t = msgs.itinerary.settings;
  // what it opened with: a change by somebody else meanwhile isn't something typed here
  const [was] = useState(initial);
  const [pace, setPace] = useState(was.pace);
  const [getAround, setGetAround] = useState(was.getAround);
  const [failed, setFailed] = useState<string | null>(null);
  const [save, { loading }] = useMutation(UpdateMobilePlanningDocument, {
    refetchQueries: 'active',
  });

  const submit = async () => {
    setFailed(null);
    try {
      await save({ variables: { tripId, pace, getAround } });
      onClose();
    } catch (err) {
      setFailed(messageFromError(err, t.saveFailed));
    }
  };

  return (
    <Sheet
      title={t.title}
      onClose={onClose}
      dirty={!loading && (pace !== was.pace || getAround !== was.getAround)}
      footer={
        canEdit && (
          <View style={{ gap: space.s }}>
            {failed && (
              <Text variant="ui" color={colors.negativeInk} accessibilityRole="alert">
                {failed}
              </Text>
            )}
            <Button
              label={loading ? msgs.common.saving : t.save}
              busy={loading}
              onPress={() => void submit()}
            />
          </View>
        )
      }
    >
      {/* why nothing here can be pressed comes before what can't */}
      {!canEdit && <Text variant="strong">{t.readOnly}</Text>}
      <Text variant="ui" color={colors.inkSecondary}>
        {t.intro}
      </Text>
      <View style={styles.field}>
        <Text variant="strong">{t.pace}</Text>
        <Segmented
          kind="radio"
          label={t.pace}
          value={pace}
          onChange={setPace}
          disabled={!canEdit}
          options={paces().map(({ value, label }) => ({ value, label }))}
        />
        <Text variant="meta" color={colors.inkMuted}>
          {paces().find((p) => p.value === pace)?.detail}
        </Text>
      </View>
      <View style={styles.field}>
        <Text variant="strong">{t.gettingAround}</Text>
        <Segmented
          kind="radio"
          label={t.gettingAround}
          value={getAround}
          onChange={setGetAround}
          disabled={!canEdit}
          options={getAroundOptions()}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ field: { gap: space.s } });
