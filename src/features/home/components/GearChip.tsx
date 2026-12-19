import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { StatusPill } from '../../../ui/components/StatusPill';
import { Text } from '../../../ui/components/Text';
import { noir, noirSurface } from '../../../ui/theme';
import { deviceStatusLabel, type DeviceStatus } from '../../../types/deviceStatus';

export interface GearChipProps {
  readonly icon: keyof typeof Ionicons.glyphMap;
  /** What the chip stands for, read before the name: `Smart Bike`, `Heart rate`. */
  readonly kind: string;
  readonly name: string;
  readonly status: DeviceStatus;
  /** Dim the icon and name when nothing is set up. */
  readonly muted?: boolean;
  readonly testID?: string;
}

/** A half-width gear tile: icon, name and status, as the Training screen lists gear before a ride. */
export function GearChip({ icon, kind, name, status, muted = false, testID }: GearChipProps) {
  return (
    <View
      style={styles.chip}
      testID={testID}
      accessible
      accessibilityLabel={`${kind}: ${name}, ${deviceStatusLabel(status)}`}>
      <View style={styles.head}>
        <View style={styles.iconBox}>
          <Ionicons name={icon} size={17} color={muted ? noir.ink3 : noir.chartInk} />
        </View>
        <Text style={[styles.name, muted && styles.nameMuted]} numberOfLines={1}>
          {name}
        </Text>
      </View>
      {/* Its own row: a half-width chip is too narrow for the longest status beside the name. */}
      <StatusPill status={status} scheme="noir" />
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    ...noirSurface.panel,
    flex: 1,
    gap: 10,
    alignItems: 'flex-start',
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 9, alignSelf: 'stretch' },
  iconBox: {
    ...noirSurface.icon,
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { flex: 1, color: noir.ink, fontSize: 14, fontWeight: '700' },
  nameMuted: { color: noir.ink3 },
});
