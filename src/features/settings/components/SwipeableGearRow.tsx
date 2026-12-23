import type { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { deviceStatusLabel, type DeviceStatus } from '../../../types/deviceStatus';
import { GearIdentity } from '../../../ui/components/GearIdentity';
import { StatusPill } from '../../../ui/components/StatusPill';
import { SwipeableRow } from '../../../ui/components/SwipeableRow';
import { ActionButton } from '../../../ui/components/ActionButton';
import { noirSurface } from '../../../ui/theme';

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
  readonly testID?: string;
  /** Inline chip shown while the device is actionable (e.g. "Connect" when disconnected). */
  readonly connect?: ConnectChip | null;
  readonly onReplace: () => void;
  readonly onForget: () => void;
}

/** A saved device: Connect sits inline, Replace and Forget behind a left swipe. */
export function SwipeableGearRow({
  icon,
  name,
  kind,
  status,
  selected,
  onSelectPress,
  testID,
  connect,
  onReplace,
  onForget,
}: SwipeableGearRowProps) {
  const isSelectable = selected !== undefined;
  const body = <GearIdentity icon={icon} name={name} kind={kind} selected={selected} />;

  return (
    <SwipeableRow
      actions={[
        // Last entry sits at the swipe edge → indigo "Replace" peek (calm); the
        // destructive "Forget" is tucked deeper, requiring a fuller swipe.
        { key: 'forget', label: 'Forget', icon: 'trash-outline', tone: 'danger', onPress: onForget },
        { key: 'replace', label: 'Replace', icon: 'swap-horizontal-outline', onPress: onReplace },
      ]}>
      <View style={[styles.inner, selected && styles.innerSelected]}>
        {isSelectable ? (
          <Pressable
            style={styles.bodyPress}
            onPress={onSelectPress}
            testID={testID}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityHint="Swipe left to replace or forget this device.">
            {body}
          </Pressable>
        ) : (
          <View style={styles.bodyPress} testID={testID}>
            {body}
          </View>
        )}
        <View style={styles.trailing}>
          {connect ? (
            <ActionButton size="sm" label={connect.label} onPress={connect.onPress} disabled={connect.disabled} />
          ) : (
            <StatusPill status={status} accessibilityLabel={`${name}: ${deviceStatusLabel(status)}`} />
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
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
