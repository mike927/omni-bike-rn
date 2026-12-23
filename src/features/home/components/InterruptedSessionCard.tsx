import type { PersistedTrainingSession } from '../../../types/sessionPersistence';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';

import { ActionButton } from '../../../ui/components/ActionButton';
import { formatDistanceKm, formatDuration, formatSessionDate } from '../../../ui/formatters';
import { noir, noirSurface } from '../../../ui/theme';

interface InterruptedSessionCardProps {
  session: PersistedTrainingSession;
  onResume: () => void;
  onDiscard: () => void;
}

export function InterruptedSessionCard({ session, onResume, onDiscard }: Readonly<InterruptedSessionCardProps>) {
  return (
    <View style={styles.card}>
      <View style={styles.headRow}>
        <View style={styles.iconTile}>
          <Ionicons name="time-outline" size={18} color={noir.amberSoft} />
        </View>
        <View style={styles.headText}>
          <Text style={styles.title}>Resume interrupted ride</Text>
          <Text style={styles.sub}>
            {formatDuration(session.elapsedSeconds)} · saved {formatSessionDate(session.startedAtMs)}
          </Text>
        </View>
      </View>
      <Text style={styles.detail}>
        {formatDistanceKm(session.totalDistanceMeters)} · {session.totalCaloriesKcal.toFixed(1)} kcal
      </Text>
      <View style={styles.actions}>
        <View style={styles.action}>
          <ActionButton size="sm" label="Resume" fullWidth onPress={onResume} />
        </View>
        <View style={styles.action}>
          <ActionButton size="sm" variant="danger" label="Discard" fullWidth onPress={onDiscard} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...noirSurface.warning,
    padding: 16,
    gap: 12,
  },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconTile: {
    width: 34,
    height: 34,
    ...noirSurface.icon,
    backgroundColor: 'rgba(245,165,36,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headText: { flex: 1, minWidth: 0 },
  title: { color: noir.ink, fontSize: 15, fontWeight: '700' },
  sub: { color: noir.ink2, fontSize: 12.5, marginTop: 1 },
  detail: { color: noir.ink2, fontSize: 13 },
  actions: { flexDirection: 'row', gap: 12 },
  action: { flex: 1 },
});
