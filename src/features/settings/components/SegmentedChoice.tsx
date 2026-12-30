import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '../../../ui/components/Text';
import { noir, noirLayout, noirSurface } from '../../../ui/theme';

interface SegmentedChoiceProps<T extends string> {
  readonly label: string;
  readonly options: readonly T[];
  readonly value: string | null;
  readonly getLabel: (option: T) => string;
  readonly onChange: (option: T) => void;
}

export function SegmentedChoice<T extends string>({
  label,
  options,
  value,
  getLabel,
  onChange,
}: SegmentedChoiceProps<T>) {
  return (
    <View style={styles.segmentedControl} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((option) => {
        const isSelected = value === option;
        const name = getLabel(option);
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityLabel={name}
            accessibilityState={{ selected: isSelected, checked: isSelected }}
            onPress={() => onChange(option)}
            style={({ pressed }) => [
              styles.segment,
              isSelected ? styles.segmentSelected : null,
              pressed && !isSelected ? styles.segmentPressed : null,
            ]}>
            <Text style={[styles.segmentLabel, isSelected ? styles.segmentLabelSelected : null]}>{name}</Text>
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
