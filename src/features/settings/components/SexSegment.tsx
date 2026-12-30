import { Pressable, StyleSheet, View } from 'react-native';

import type { BiologicalSex } from '../../../types/userProfile';
import { Text } from '../../../ui/components/Text';
import { noir, noirLayout, noirSurface } from '../../../ui/theme';
import { SEX_LABELS } from '../screens/userProfileViewModel';

interface SexSegmentProps {
  readonly value: BiologicalSex | null;
  readonly onChange: (value: BiologicalSex) => void;
}

const SEX_OPTIONS = ['male', 'female'] as const;

export function SexSegment({ value, onChange }: SexSegmentProps) {
  return (
    <View style={styles.segmentedControl} accessibilityRole="radiogroup">
      {SEX_OPTIONS.map((sex) => {
        const isSelected = value === sex;
        return (
          <Pressable
            key={sex}
            accessibilityRole="radio"
            accessibilityLabel={SEX_LABELS[sex]}
            accessibilityState={{ selected: isSelected }}
            onPress={() => onChange(sex)}
            style={({ pressed }) => [
              styles.segment,
              isSelected ? styles.segmentSelected : null,
              pressed && !isSelected ? styles.segmentPressed : null,
            ]}>
            <Text style={[styles.segmentLabel, isSelected ? styles.segmentLabelSelected : null]}>
              {SEX_LABELS[sex]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  segmentedControl: {
    flexDirection: 'row',
    ...noirSurface.outline,
    borderRadius: noirLayout.pillRadius,
    padding: 4,
    gap: 4,
  },
  segment: {
    flex: 1,
    minHeight: noirLayout.controlSize,
    paddingVertical: 10,
    borderRadius: noirLayout.pillRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentSelected: {
    ...noirSurface.selected,
    borderWidth: 1,
  },
  segmentPressed: {
    opacity: 0.7,
  },
  segmentLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: noir.ink2,
  },
  segmentLabelSelected: {
    color: noir.ink,
  },
});
