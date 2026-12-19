import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';

import { ActionButton } from '../../../ui/components/ActionButton';
import { formatDistanceKm, formatDuration } from '../../../ui/formatters';
import { noir, noirSurface } from '../../../ui/theme';
import type { PersistedTrainingSession } from '../../../types/sessionPersistence';

export interface LatestRideCardProps {
  readonly workout: PersistedTrainingSession | null;
  readonly timestampMs: number | null;
  readonly onViewSummary: () => void;
}

function formatRideDate(timestampMs: number): string {
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).format(
    new Date(timestampMs),
  );
}

export function LatestRideCard({ workout, timestampMs, onViewSummary }: LatestRideCardProps) {
  if (!workout || timestampMs === null) {
    return (
      <View style={styles.card}>
        <Text style={styles.emptyTitle}>No rides yet</Text>
        <Text style={styles.emptyBody}>Complete a ride and your recap will show up here.</Text>
      </View>
    );
  }

  const distanceKm = formatDistanceKm(workout.totalDistanceMeters).replace(' km', '');

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View>
          <Text style={styles.tag}>LATEST RIDE</Text>
          <Text style={styles.date}>{formatRideDate(timestampMs)}</Text>
        </View>
        <View style={styles.pin}>
          <Ionicons name="time-outline" size={18} color={noir.indigoSoft} />
        </View>
      </View>

      <View style={styles.grid}>
        <View style={styles.cell}>
          <Text style={styles.value}>{formatDuration(workout.elapsedSeconds)}</Text>
          <Text style={styles.key}>DURATION</Text>
        </View>
        <View style={styles.cell}>
          <Text style={styles.value}>
            {distanceKm}
            <Text style={styles.unit}> km</Text>
          </Text>
          <Text style={styles.key}>DISTANCE</Text>
        </View>
        <View style={styles.cell}>
          <Text style={styles.value}>
            {Math.round(workout.totalCaloriesKcal)}
            <Text style={styles.unit}> kcal</Text>
          </Text>
          <Text style={styles.key}>ENERGY</Text>
        </View>
      </View>

      <View style={styles.cta}>
        <ActionButton
          scheme="noir"
          variant="secondary"
          fullWidth
          label="View summary"
          icon="time-outline"
          onPress={onViewSummary}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...noirSurface.panel,
    padding: 18,
  },
  head: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 },
  tag: { color: noir.indigoText, fontSize: 11.5, fontWeight: '600', letterSpacing: 0.4 },
  date: { color: noir.ink, fontSize: 17, fontWeight: '800', letterSpacing: -0.3, marginTop: 4 },
  pin: {
    ...noirSurface.icon,
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: { flexDirection: 'row', justifyContent: 'space-between' },
  cell: { flex: 1 },
  value: { color: noir.ink, fontSize: 19, fontWeight: '800', letterSpacing: -0.6 },
  unit: { color: noir.ink3, fontSize: 11.5, fontWeight: '600' },
  key: { color: noir.ink3, fontSize: 10.5, fontWeight: '500', letterSpacing: 0.3, marginTop: 5 },
  cta: { marginTop: 16 },
  emptyTitle: { color: noir.ink, fontSize: 15, fontWeight: '700' },
  emptyBody: { color: noir.ink2, fontSize: 13.5, lineHeight: 19, marginTop: 6 },
});
