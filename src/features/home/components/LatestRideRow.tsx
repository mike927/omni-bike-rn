import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { RowChevron } from '../../../ui/components/RowChevron';
import { Text } from '../../../ui/components/Text';
import { formatCompactDuration, formatDistanceKmShort, formatHistoryDate } from '../../../ui/formatters';
import { noir, noirLayout, noirSurface } from '../../../ui/theme';
import type { PersistedTrainingSession } from '../../../types/sessionPersistence';

export interface LatestRideRowProps {
  readonly workout: PersistedTrainingSession | null;
  readonly timestampMs: number | null;
  readonly onViewSummary: () => void;
}

/** The last ride as one row that opens its summary, or a quiet note before the first ride. */
export function LatestRideRow({ workout, timestampMs, onViewSummary }: LatestRideRowProps) {
  if (!workout || timestampMs === null) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>No rides yet</Text>
        <Text style={styles.emptyBody}>Finish a ride and its recap shows up here.</Text>
      </View>
    );
  }

  const date = formatHistoryDate(timestampMs);
  const line = [
    formatDistanceKmShort(workout.totalDistanceMeters),
    formatCompactDuration(workout.elapsedSeconds),
    `${Math.round(workout.totalCaloriesKcal)} kcal`,
  ].join(' · ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`View summary, ${date}`}
      accessibilityHint={line}
      onPress={onViewSummary}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.iconBox}>
        <Ionicons name="flash-outline" size={17} color={noir.chartInk} />
      </View>
      <View style={styles.meta}>
        <Text style={styles.date}>{date}</Text>
        <Text style={styles.line} numberOfLines={1}>
          {line}
        </Text>
      </View>
      <RowChevron />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    ...noirSurface.panel,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingVertical: 12,
    paddingHorizontal: noirLayout.rowInset,
  },
  pressed: { backgroundColor: noir.cardPress },
  iconBox: {
    ...noirSurface.icon,
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: { flex: 1, minWidth: 0 },
  date: { color: noir.ink, fontSize: 15, fontWeight: '700' },
  line: { color: noir.ink3, fontSize: 12.5, marginTop: 2, fontVariant: ['tabular-nums'] },
  empty: { ...noirSurface.panel, paddingVertical: 16, paddingHorizontal: 16 },
  emptyTitle: { color: noir.ink, fontSize: 15, fontWeight: '700' },
  emptyBody: { color: noir.ink2, fontSize: 13.5, lineHeight: 19, marginTop: 4 },
});
