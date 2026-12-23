import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet } from 'react-native';
import { Text } from '../../../ui/components/Text';

import { noir, noirLayout, noirSurface } from '../../../ui/theme';

interface AddGearTileProps {
  /** CTA copy, e.g. "Set Up Smart Bike". */
  readonly label: string;
  readonly onPress: () => void;
  readonly testID?: string;
}

/** The tap-to-add tile of an empty gear slot. */
export function AddGearTile({ label, onPress, testID }: AddGearTileProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.tile, pressed ? styles.pressed : null]}>
      <Ionicons name="add" size={18} color={noir.indigoSoft} />
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...noirSurface.outline,
    minHeight: noirLayout.actionHeight,
    paddingHorizontal: 16,
  },
  label: { flexShrink: 1, textAlign: 'center', color: noir.indigoText, fontSize: 15, fontWeight: '700' },
  pressed: { opacity: 0.7 },
});
