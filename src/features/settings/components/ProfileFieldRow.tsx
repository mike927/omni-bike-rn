import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ProfileFieldSource } from '../../../types/userProfile';
import { ActionButton } from '../../../ui/components/ActionButton';
import { Text } from '../../../ui/components/Text';
import { noir } from '../../../ui/theme';
import { PROFILE_SOURCE_LABELS } from '../screens/userProfileViewModel';

interface ProfileFieldRowProps {
  readonly label: string;
  readonly source: ProfileFieldSource | undefined;
  readonly children: ReactNode;
  readonly canClear: boolean;
  readonly onClear: () => void;
}

export function ProfileFieldRow({ label, source, children, canClear, onClear }: ProfileFieldRowProps) {
  return (
    <View style={styles.fieldRow}>
      <View style={styles.fieldHeader}>
        <Text style={styles.fieldLabel}>{label}</Text>
        {source ? (
          <View style={styles.sourceBadge}>
            <Text style={styles.sourceBadgeText}>{PROFILE_SOURCE_LABELS[source]}</Text>
          </View>
        ) : null}
      </View>
      {children}
      {canClear ? (
        <ActionButton
          scheme="noir"
          variant="danger"
          size="sm"
          label="Clear"
          accessibilityLabel={`Clear ${label}`}
          onPress={onClear}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fieldRow: {
    gap: 8,
  },
  fieldHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  fieldLabel: {
    color: noir.ink3,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  sourceBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: 'rgba(86,99,255,0.14)',
  },
  sourceBadgeText: {
    color: noir.indigoText,
    fontSize: 11,
    fontWeight: '700',
  },
});
