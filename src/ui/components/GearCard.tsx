import type { Ionicons } from '@expo/vector-icons';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import { deviceStatusLabel, type DeviceStatus } from '../../types/deviceStatus';
import { noir, noirSurface } from '../theme';
import { GearIdentity } from './GearIdentity';
import { StatusPill } from './StatusPill';

interface GearCardProps {
  readonly icon: keyof typeof Ionicons.glyphMap;
  readonly name: string;
  readonly kind: string;
  readonly status: DeviceStatus;
  readonly selected: boolean;
  readonly onSelectPress: () => void;
  readonly testID?: string;
}

/** A heart-rate source the rider picks by tapping it; there is nothing to manage behind it. */
export function GearCard({ icon, name, kind, status, selected, onSelectPress, testID }: GearCardProps) {
  return (
    <View style={[styles.card, selected && styles.cardSelected]}>
      {selected ? <View style={styles.accentBar} /> : null}
      <View style={styles.row}>
        <TouchableOpacity style={styles.body} onPress={onSelectPress} testID={testID} accessibilityState={{ selected }}>
          <GearIdentity icon={icon} name={name} kind={kind} selected={selected} />
        </TouchableOpacity>
        {/* StatusPill aligns itself to the start, so the slot centers it in the row. */}
        <View style={styles.pillSlot}>
          <StatusPill status={status} accessibilityLabel={`${name}: ${deviceStatusLabel(status)}`} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...noirSurface.panel,
    overflow: 'hidden',
  },
  cardSelected: noirSurface.selected,
  accentBar: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 4,
    backgroundColor: noir.indigo,
    zIndex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  body: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    minWidth: 0,
  },
  pillSlot: { justifyContent: 'center' },
});
