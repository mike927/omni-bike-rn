import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';

import { StatusPill } from '../../../ui/components/StatusPill';
import { deviceStatusLabel, type DeviceStatus } from '../../../types/deviceStatus';
import { noir, noirSurface } from '../../../ui/theme';

interface DeviceLine {
  readonly name: string;
  readonly status: DeviceStatus;
}

export interface ConnectionFooterProps {
  readonly bike: DeviceLine;
  readonly hr: DeviceLine;
  readonly expanded?: boolean;
}

function Row({
  eyebrow,
  device,
  icon,
}: {
  readonly eyebrow: string;
  readonly device: DeviceLine;
  readonly icon: 'bicycle-outline' | 'heart-outline';
}) {
  return (
    <View style={styles.row}>
      <View style={styles.iconBox}>
        <Ionicons name={icon} size={17} color={noir.chartInk} />
      </View>
      <View style={styles.meta}>
        <Text style={styles.eyebrow}>{eyebrow}</Text>
        <Text style={styles.name} numberOfLines={1}>
          {device.name}
        </Text>
      </View>
      <StatusPill
        status={device.status}
        scheme="noir"
        accessibilityLabel={`${device.name}: ${deviceStatusLabel(device.status)}`}
      />
    </View>
  );
}

export function ConnectionFooter({ bike, hr, expanded = false }: ConnectionFooterProps) {
  if (!expanded && bike.status === 'ready' && hr.status === 'ready') {
    return (
      <View style={styles.readyDevices}>
        <ReadyDevice label="Smart Bike" name={bike.name} icon="bicycle-outline" />
        <ReadyDevice label="Heart Rate" name={hr.name} icon="heart-outline" />
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Row eyebrow="Smart Bike" device={bike} icon="bicycle-outline" />
      <View style={styles.divider} />
      <Row eyebrow="Heart Rate" device={hr} icon="heart-outline" />
    </View>
  );
}

function ReadyDevice({
  label,
  name,
  icon,
}: {
  readonly label: string;
  readonly name: string;
  readonly icon: 'bicycle-outline' | 'heart-outline';
}) {
  return (
    <View accessible accessibilityLabel={`${label}, ${name}, ${deviceStatusLabel('ready')}`} style={styles.readyDevice}>
      <Ionicons name={icon} size={15} color={noir.mintSoft} />
      <Text style={styles.readyName} numberOfLines={1}>
        {name}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  readyDevices: { flexDirection: 'row', justifyContent: 'center', gap: 12, paddingVertical: 6 },
  readyDevice: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 0 },
  readyName: { flexShrink: 1, color: noir.mintSoft, fontSize: 12, fontWeight: '600' },
  card: {
    ...noirSurface.panel,
    paddingHorizontal: 16,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 },
  iconBox: { ...noirSurface.icon, width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  meta: { flex: 1, minWidth: 0 },
  eyebrow: {
    color: noir.ink3,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  name: { marginTop: 3, color: noir.ink, fontSize: 15, fontWeight: '700', letterSpacing: -0.1 },
  divider: { height: 1, backgroundColor: noir.hairline },
});
