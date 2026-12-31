import { useTranslation } from 'react-i18next';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';

import { noir, noirSurface } from '../../../ui/theme';
import type { SecondaryMetric } from '../screens/trainingDashboardViewModel';
import type { RideState } from './RideReadings.types';

interface RideReadingsProps {
  readonly elapsedLabel: string;
  readonly elapsed: string;
  /** `ending` covers finishing and every other non-riding state: no pause styling, nothing announced. */
  readonly rideState: RideState;
  /** Heart rate, or Power while heart rate is the featured metric. */
  readonly reading: SecondaryMetric;
}

export function RideReadings({ elapsedLabel, elapsed, rideState, reading }: RideReadingsProps) {
  const paused = rideState === 'paused';
  useAnnouncePauseChange(rideState);

  return (
    <View style={styles.card}>
      <View style={styles.cell}>
        {/* Android announces the label change itself; iOS gets an explicit announcement below. */}
        <Text accessibilityLiveRegion="polite" style={[styles.label, paused && styles.paused]}>
          {elapsedLabel}
        </Text>
        <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit>
          {elapsed}
        </Text>
      </View>
      <View style={[styles.cell, styles.divider]}>
        <Text style={styles.label}>{reading.label}</Text>
        <View style={styles.reading}>
          <Text style={styles.value}>{reading.value}</Text>
          <Text style={styles.unit}>{reading.unit}</Text>
        </View>
      </View>
    </View>
  );
}

/**
 * A ride can pause without the rider touching the phone (the bike stops, the
 * Watch pauses it), and the screen has no header label during a ride. iOS has
 * no live regions, so VoiceOver is told about the change itself; opening the
 * screen on an already paused ride is not a change, and neither is finishing
 * one (a paused ride that ends did not resume).
 */
function useAnnouncePauseChange(rideState: RideState) {
  const { t } = useTranslation();
  const previous = useRef(rideState);

  useEffect(() => {
    const from = previous.current;
    previous.current = rideState;
    if (from === rideState || from === 'ending' || rideState === 'ending') {
      return;
    }
    if (Platform.OS === 'ios') {
      const announcement = rideState === 'paused' ? t('training.pauseAnnouncement') : t('training.resumeAnnouncement');
      AccessibilityInfo.announceForAccessibility(announcement);
    }
  }, [rideState, t]);
}

const styles = StyleSheet.create({
  card: {
    ...noirSurface.panel,
    flexDirection: 'row',
  },
  cell: { flex: 1, gap: 2, paddingHorizontal: 13, paddingVertical: 9 },
  divider: { borderStartWidth: 1, borderColor: noir.hairline },
  label: { color: noir.ink2, fontSize: 12, fontWeight: '600' },
  paused: { color: noir.amberSoft },
  reading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    gap: 4,
  },
  value: {
    color: noir.ink,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.75,
    fontVariant: ['tabular-nums'],
  },
  unit: { color: noir.ink2, fontSize: 12, fontWeight: '600' },
});
