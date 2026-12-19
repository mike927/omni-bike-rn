import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';

import { deviceStatusLabel, type DeviceStatus } from '../../../types/deviceStatus';
import { StatusPill } from '../../../ui/components/StatusPill';
import { SwipeableRow } from '../../../ui/components/SwipeableRow';
import { ActionButton } from '../../../ui/components/ActionButton';
import { noir, noirSurface } from '../../../ui/theme';
import { gearSelectionLabel } from '../../../ui/gearSelectionLabel';

// ---------------------------------------------------------------------------
// SwipeableGearRow — a saved-gear tile whose management actions (Replace /
// Forget) live behind a left-swipe (Calm Noir "D4b"), with Connect inline.
// Used for the saved Smart Bike + saved Bluetooth strap. Non-removable sources
// (Apple Watch, bike pulse) keep the plain `GearCard`.
// ---------------------------------------------------------------------------

interface ConnectChip {
  readonly label: string;
  readonly onPress: () => void;
  readonly disabled?: boolean;
}

export interface SwipeableGearRowProps {
  readonly icon: keyof typeof Ionicons.glyphMap;
  readonly name: string;
  readonly kind: string;
  readonly status: DeviceStatus;
  /** Defined ⇒ row shows selection state (tap selects); `true` adds accent styling. */
  readonly selected?: boolean;
  readonly onSelectPress?: () => void;
  readonly bodyTestId?: string;
  /** Inline chip shown while the device is actionable (e.g. "Connect" when disconnected). */
  readonly connect?: ConnectChip | null;
  readonly onReplace: () => void;
  readonly onForget: () => void;
}

export function SwipeableGearRow({
  icon,
  name,
  kind,
  status,
  selected,
  onSelectPress,
  bodyTestId,
  connect,
  onReplace,
  onForget,
}: SwipeableGearRowProps) {
  const isSelectable = selected !== undefined;
  const isSelected = selected ?? false;
  const muted = selected === false;

  const body = (
    <>
      <View style={[styles.iconBox, muted && styles.iconBoxMuted]}>
        <Ionicons name={icon} size={22} color={muted ? noir.ink3 : noir.indigoSoft} />
      </View>
      <View style={styles.meta}>
        <Text style={[styles.name, muted && styles.nameMuted, isSelected && styles.nameSelected]} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.kind}>{gearSelectionLabel(kind, selected)}</Text>
      </View>
    </>
  );

  return (
    <SwipeableRow
      actions={[
        // Last entry sits at the swipe edge → indigo "Replace" peek (calm); the
        // destructive "Forget" is tucked deeper, requiring a fuller swipe.
        { key: 'forget', label: 'Forget', icon: 'trash-outline', tone: 'danger', onPress: onForget },
        { key: 'replace', label: 'Replace', icon: 'swap-horizontal-outline', onPress: onReplace },
      ]}>
      <View style={[styles.inner, isSelected && styles.innerSelected]}>
        {isSelectable ? (
          <Pressable
            style={styles.bodyPress}
            onPress={onSelectPress}
            testID={bodyTestId}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            accessibilityHint="Swipe left to replace or forget this device.">
            {body}
          </Pressable>
        ) : (
          <View style={styles.bodyPress} testID={bodyTestId}>
            {body}
          </View>
        )}
        <View style={styles.trailing}>
          {connect ? (
            <ActionButton
              scheme="noir"
              size="sm"
              label={connect.label}
              onPress={connect.onPress}
              disabled={connect.disabled}
            />
          ) : (
            <StatusPill status={status} scheme="noir" accessibilityLabel={`${name}: ${deviceStatusLabel(status)}`} />
          )}
        </View>
      </View>
    </SwipeableRow>
  );
}

const styles = StyleSheet.create({
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  innerSelected: {
    backgroundColor: noirSurface.selected.backgroundColor,
  },
  bodyPress: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    minWidth: 0,
  },
  iconBox: {
    ...noirSurface.icon,
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxMuted: { backgroundColor: noir.iconBox },
  meta: { flex: 1, minWidth: 0 },
  name: { color: noir.ink, fontSize: 15, fontWeight: '700', letterSpacing: -0.1 },
  nameMuted: { color: noir.ink3 },
  nameSelected: { color: noir.indigoText },
  kind: { color: noir.ink3, fontSize: 12.5, marginTop: 2 },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
