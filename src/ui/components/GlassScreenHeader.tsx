import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';

import { noir, noirLayout, noirTypography } from '../theme';
import { GlassBackground } from './GlassBackground';

interface GlassScreenHeaderProps {
  readonly title: string;
  readonly onBack?: () => void;
  readonly trailing?: ReactNode;
}

export function GlassScreenHeader({ title, onBack, trailing }: GlassScreenHeaderProps) {
  return (
    <View style={styles.header}>
      <View style={styles.side}>
        {onBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={onBack}
            style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
            <GlassBackground />
            <Ionicons name="chevron-back" size={22} color={noir.ink} />
          </Pressable>
        ) : null}
      </View>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      <View style={[styles.side, styles.trailing]}>{trailing}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    // Same gutter as the screen content, so the back button lines up with the cards below.
    paddingHorizontal: noirLayout.screenGutter,
    paddingTop: 4,
    paddingBottom: 8,
    gap: 6,
  },
  side: { flex: 1, minWidth: noirLayout.controlSize },
  trailing: { alignItems: 'flex-end' },
  title: {
    ...noirTypography.navigationTitle,
    flexShrink: 1,
    textAlign: 'center',
  },
  back: {
    width: noirLayout.controlSize,
    height: noirLayout.controlSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.76 },
});
