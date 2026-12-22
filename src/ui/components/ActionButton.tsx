import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, type ViewStyle } from 'react-native';
import { Text } from './Text';

import { noir, noirGlass, noirLayout, palette } from '../theme';
import { BusyDots } from './BusyDots';
import { GlassBackground } from './GlassBackground';

type ActionButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
type ActionButtonScheme = 'light' | 'noir';
type ActionButtonSize = 'md' | 'sm';

interface ActionButtonProps {
  label: string;
  onPress: () => void | Promise<void>;
  variant?: ActionButtonVariant;
  disabled?: boolean;
  busy?: boolean;
  fullWidth?: boolean;
  scheme?: ActionButtonScheme;
  size?: ActionButtonSize;
  icon?: ComponentProps<typeof Ionicons>['name'];
  /** Spoken by screen readers — use to explain *why* a button is disabled (e.g. "Connect your smart bike to start"). */
  accessibilityHint?: string;
  accessibilityLabel?: string;
}

const NOIR_LABEL_COLORS: Record<ActionButtonVariant, string> = {
  primary: noir.ink,
  secondary: noir.indigoText,
  danger: '#ffc9cb',
  ghost: noir.ink2,
};

const variantStyles: Record<ActionButtonVariant, { container: ViewStyle; label: { color: string } }> = {
  primary: {
    container: {
      backgroundColor: palette.primary,
      borderColor: palette.primary,
    },
    label: {
      color: palette.surface,
    },
  },
  secondary: {
    container: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
    },
    label: {
      color: palette.text,
    },
  },
  danger: {
    container: {
      backgroundColor: palette.dangerBg,
      borderColor: palette.dangerBorder,
    },
    label: {
      color: palette.danger,
    },
  },
  ghost: {
    container: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
    },
    label: {
      color: palette.textMuted,
    },
  },
};

export function ActionButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  busy = false,
  fullWidth = false,
  scheme = 'light',
  size = 'md',
  icon,
  accessibilityHint,
  accessibilityLabel = label,
}: Readonly<ActionButtonProps>) {
  const isNoir = scheme === 'noir';
  const lightVariant = variantStyles[variant];
  const labelColor = isNoir ? NOIR_LABEL_COLORS[variant] : lightVariant.label.color;
  const glassTone = variant === 'secondary' ? 'neutral' : variant;
  const usesGlass = isNoir && glassTone !== 'ghost';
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
        isNoir ? styles.noirButton : lightVariant.container,
        isNoir && glassTone === 'ghost' && styles.noirOutline,
        // Tab transitions can flatten the native glass. Keep the action tone visible.
        usesGlass && { backgroundColor: noirGlass[glassTone].fallback },
        fullWidth ? styles.fullWidth : styles.autoWidth,
        size === 'sm' ? styles.buttonSm : null,
        disabled ? styles.disabled : null,
        pressed && !blocksPress ? styles.pressed : null,
      ]}>
      {usesGlass ? <GlassBackground tone={glassTone} /> : null}
      {icon !== undefined && <Ionicons name={icon} size={17} color={labelColor} accessible={false} />}
      <Text style={[styles.label, { color: labelColor }, size === 'sm' && styles.labelSm]}>{label}</Text>
      {busy ? <BusyDots color={labelColor} testID="action-button-busy-dots" /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: noirLayout.controlSize,
    borderWidth: 1,
    borderRadius: 14,
    flexDirection: 'row',
    gap: 7,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  noirButton: {
    minHeight: noirLayout.actionHeight,
    borderWidth: 0,
    borderRadius: noirLayout.pillRadius,
  },
  noirOutline: { borderWidth: 1, borderColor: noir.hairline },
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
