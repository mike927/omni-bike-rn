// The one place allowed to use React Native's own text primitives; every other
// file imports `Text` / `TextInput` from here (enforced by `no-restricted-imports`).
// eslint-disable-next-line no-restricted-imports
import { Text as NativeText, TextInput as NativeTextInput, type TextInputProps, type TextProps } from 'react-native';

import { noirFont } from '../theme';

const BASE = { fontFamily: noirFont.family } as const;

/**
 * React Native `Text` in the app's typeface. Styles passed in layer on top, so
 * a screen sets size, weight and colour from its own tokens and never names a
 * font. React Native has no app-wide default font, which is why this wrapper
 * exists: a new screen gets Manrope by importing `Text` from here.
 */
export function Text({ style, ...props }: TextProps) {
  return <NativeText {...props} style={[BASE, style]} />;
}

/** React Native `TextInput` in the app's typeface; see {@link Text}. */
export function TextInput({ style, ...props }: TextInputProps) {
  return <NativeTextInput {...props} style={[BASE, style]} />;
}
