import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { PickedFile } from '../lib/importer';
import { useMessages } from '../lib/language';
import { pickDocuments, pickPhotos, takePhoto } from '../lib/pick';
import { colors, radius, space, TOUCH } from '../theme/tokens';
import { CameraIcon, ImageIcon, UploadIcon } from './Icons';
import { Sheet } from './Sheet';
import { Text } from './Text';

/** Where a file comes from: the phone's files, the camera or the gallery. */
export function AttachSheet({
  title,
  onClose,
  onPick,
}: {
  title: string;
  onClose: () => void;
  /** Gets the picker to open; close the sheet before calling it. */
  onPick: (get: () => Promise<PickedFile[]>) => void;
}) {
  const t = useMessages().bookings.app;
  return (
    <Sheet title={title} onClose={onClose} flush>
      <Option
        icon={<UploadIcon size={20} color={colors.accent} />}
        label={t.chooseFile}
        onPress={() => onPick(pickDocuments)}
      />
      <Option
        icon={<CameraIcon size={20} color={colors.accent} />}
        label={t.takePhoto}
        onPress={() => onPick(takePhoto)}
      />
      <Option
        icon={<ImageIcon size={20} color={colors.accent} />}
        label={t.choosePhotos}
        onPress={() => onPick(pickPhotos)}
      />
    </Sheet>
  );
}

function Option({ icon, label, onPress }: { icon: ReactNode; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}
    >
      <View style={styles.icon}>{icon}</View>
      <Text variant="strong">{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m - 4,
    paddingHorizontal: space.m,
  },
  icon: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: radius.card,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentTint,
  },
});
