import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';

import { StatusPill } from '../../../ui/components/StatusPill';
import { deviceStatusLabel, type DeviceStatus } from '../../../types/deviceStatus';
import { noir, noirSurface } from '../../../ui/theme';
import { gearSelectionLabel } from '../../../ui/gearSelectionLabel';

export interface DeviceCardProps {
  readonly icon: keyof typeof Ionicons.glyphMap;
  readonly name: string;
  readonly kind: string;
  readonly status: DeviceStatus;
  /** Dim the icon + name when the source is not set up / not selected. */
  readonly muted?: boolean;
  readonly selected?: boolean;
  readonly testID?: string;
}

export function DeviceCard({ icon, name, kind, status, muted = false, selected, testID }: DeviceCardProps) {
  return (
    <View style={[styles.card, selected && styles.cardSelected]} testID={testID}>
      <View style={[styles.iconBox, muted && styles.iconBoxMuted]}>
        <Ionicons name={icon} size={22} color={muted ? noir.ink3 : noir.indigoSoft} />
      </View>
      <View style={styles.meta}>
        <Text style={[styles.name, muted && styles.nameMuted, selected && styles.nameSelected]} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.kind}>{gearSelectionLabel(kind, selected)}</Text>
      </View>
      <StatusPill status={status} scheme="noir" accessibilityLabel={`${name}: ${deviceStatusLabel(status)}`} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...noirSurface.panel,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  iconBox: {
    ...noirSurface.icon,
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardSelected: noirSurface.selected,
  nameSelected: { color: noir.indigoText },
  iconBoxMuted: { backgroundColor: noir.iconBox },
  meta: { flex: 1, minWidth: 0 },
  name: {
    color: noir.ink,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  nameMuted: { color: noir.ink3 },
  kind: { color: noir.ink3, fontSize: 12.5, marginTop: 2 },
});
