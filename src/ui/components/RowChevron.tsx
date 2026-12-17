import { Ionicons } from '@expo/vector-icons';
import { StyleSheet } from 'react-native';

import { noir } from '../theme';

// Ionicons draws `chevron-forward` in a 512-unit box with its stroke ending at
// x = 352, so 160 units (31.25 %) of the glyph's right side are empty.
const CHEVRON_RIGHT_BEARING = 160 / 512;

/** How far the chevron's visible stroke sits inside its own box, in points. */
export function rowChevronOpticalOffset(size: number): number {
  return size * CHEVRON_RIGHT_BEARING;
}

interface RowChevronProps {
  readonly size?: number;
  readonly color?: string;
  readonly testID?: string;
}

/**
 * The trailing "opens more" chevron of a tappable row. It is pulled right by
 * its empty side bearing, so with `noirLayout.rowInset` on both sides of the
 * row its visible stroke lines up with the leading text, and the row looks
 * equally inset left and right. Use it instead of a bare Ionicons chevron.
 */
export function RowChevron({ size = 18, color = noir.ink3, testID }: RowChevronProps) {
  return (
    <Ionicons
      name="chevron-forward"
      size={size}
      color={color}
      testID={testID}
      style={StyleSheet.flatten({ marginRight: -rowChevronOpticalOffset(size) })}
    />
  );
}
