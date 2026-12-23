import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';

import { BikeGlyph } from '../../gear/components/BikeGlyph';
import { deviceStatusLabel } from '../../../types/deviceStatus';
import { StatusPill } from '../../../ui/components/StatusPill';
import { TonePill } from '../../../ui/components/TonePill';
import { noir, noirSurface } from '../../../ui/theme';
import type { OnboardingRowView } from '../screens/onboardingViewModel';

interface OnboardingRowProps {
  readonly row: OnboardingRowView;
  readonly onPress: () => void;
  readonly disabled?: boolean;
}

function RowIcon({ icon }: { readonly icon: OnboardingRowView['icon'] }) {
  if (icon === 'bike') {
    return <BikeGlyph color={noir.indigoSoft} size={22} />;
  }
  return <Ionicons name={icon} size={22} color={noir.indigoSoft} />;
}

export function OnboardingRow({ row, onPress, disabled = false }: OnboardingRowProps) {
  const pillLabel = row.pill.kind === 'device' ? deviceStatusLabel(row.pill.status) : row.pill.label;
  const label = `${row.name}: ${pillLabel}`;
  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      onPress={onPress}
      disabled={disabled}
      testID={`onboarding-row-${row.id}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={row.kind}
      accessibilityState={{ disabled }}>
      <View style={styles.iconBox}>
        <RowIcon icon={row.icon} />
      </View>
      <View style={styles.meta}>
        <Text style={styles.name}>{row.name}</Text>
        <Text style={styles.kind}>{row.kind}</Text>
      </View>
      <View style={styles.pillSlot}>
        {row.pill.kind === 'device' ? (
          <StatusPill status={row.pill.status} scheme="noir" accessibilityLabel={label} />
        ) : (
          <TonePill tone={row.pill.tone} label={row.pill.label} accessibilityLabel={label} />
        )}
      </View>
    </Pressable>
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
  pressed: { opacity: 0.85 },
  iconBox: {
    ...noirSurface.icon,
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: { flex: 1, minWidth: 0 },
  name: { color: noir.ink, fontSize: 15, fontWeight: '700', letterSpacing: -0.1 },
  kind: { color: noir.ink3, fontSize: 12.5, marginTop: 2 },
  pillSlot: { justifyContent: 'center' },
});
