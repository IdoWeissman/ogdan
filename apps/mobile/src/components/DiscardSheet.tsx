import { View } from 'react-native';
import { useMessages } from '../lib/language';
import { colors, space } from '../theme/tokens';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { Text } from './Text';

/** What a full-screen form asks before Cancel or the phone's Back throws away what was typed. */
export function DiscardSheet({
  title,
  body,
  onKeep,
  onDiscard,
}: {
  /** The question, when what's lost wasn't all typed. */
  title?: string;
  /** What would be lost, when the question alone doesn't say it. */
  body?: string;
  onKeep: () => void;
  onDiscard: () => void;
}) {
  const t = useMessages().common;
  return (
    <Sheet
      title={title ?? t.discardAsk}
      onClose={onKeep}
      footer={
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <Button variant="secondary" label={t.keepEditing} onPress={onKeep} style={{ flex: 1 }} />
          <Button
            variant="confirmDelete"
            label={t.discard}
            onPress={onDiscard}
            style={{ flex: 1 }}
          />
        </View>
      }
    >
      {body && <Text color={colors.inkSecondary}>{body}</Text>}
    </Sheet>
  );
}
