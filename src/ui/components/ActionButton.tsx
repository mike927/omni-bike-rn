import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Text } from './Text';

import { noir, noirGlass, noirLayout } from '../theme';
import { BusyDots } from './BusyDots';
import { GlassBackground } from './GlassBackground';

type ActionButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
type ActionButtonSize = 'md' | 'sm';

interface ActionButtonProps {
  label: string;
  onPress: () => void | Promise<void>;
  variant?: ActionButtonVariant;
  disabled?: boolean;
  busy?: boolean;
  fullWidth?: boolean;
  size?: ActionButtonSize;
  icon?: ComponentProps<typeof Ionicons>['name'];
  /** Spoken by screen readers — use to explain *why* a button is disabled (e.g. "Connect your smart bike to start"). */
  accessibilityHint?: string;
  accessibilityLabel?: string;
}

const LABEL_COLORS: Record<ActionButtonVariant, string> = {
  primary: noir.ink,
  secondary: noir.indigoText,
  danger: noirGlass.danger.ink,
  ghost: noir.ink2,
};

export function ActionButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  busy = false,
  fullWidth = false,
  size = 'md',
  icon,
  accessibilityHint,
  accessibilityLabel = label,
}: Readonly<ActionButtonProps>) {
  const labelColor = LABEL_COLORS[variant];
  const glassTone = variant === 'secondary' ? 'neutral' : variant;
  const blocksPress = disabled || busy;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: blocksPress, busy }}
      accessibilityHint={accessibilityHint}
      disabled={blocksPress}
      onPress={() => {
        void onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        // Tab transitions can flatten the native glass. Keep the action tone visible.
        glassTone === 'ghost' ? styles.outline : { backgroundColor: noirGlass[glassTone].fallback },
        fullWidth ? styles.fullWidth : styles.autoWidth,
        size === 'sm' ? styles.buttonSm : null,
        disabled ? styles.disabled : null,
        pressed && !blocksPress ? styles.pressed : null,
      ]}>
      {glassTone === 'ghost' ? null : <GlassBackground tone={glassTone} />}
      {icon !== undefined && <Ionicons name={icon} size={17} color={labelColor} accessible={false} />}
      <Text style={[styles.label, { color: labelColor }, size === 'sm' && styles.labelSm]}>{label}</Text>
      {busy ? <BusyDots color={labelColor} testID="action-button-busy-dots" /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: noirLayout.actionHeight,
    borderRadius: noirLayout.pillRadius,
    flexDirection: 'row',
    gap: 7,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  outline: { borderWidth: 1, borderColor: noir.hairline },
  label: {
    flexShrink: 1,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
  },
  autoWidth: {
    alignSelf: 'flex-start',
  },
  fullWidth: {
    alignSelf: 'stretch',
  },
  disabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.82,
  },
  buttonSm: {
    minHeight: noirLayout.controlSize,
    paddingVertical: 9,
    paddingHorizontal: 14,
  },
  labelSm: {
    fontSize: 13,
  },
});
