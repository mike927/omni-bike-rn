import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';
import { ActionButton } from '../../../ui/components/ActionButton';
import { noir, noirSurface } from '../../../ui/theme';

export interface ProfileCardProps {
  readonly summary: string;
  readonly onEdit: () => void;
}

export function ProfileCard({ summary, onEdit }: ProfileCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={styles.iconBox}>
          <Ionicons name="person" size={22} color={noir.indigoSoft} />
        </View>
        <View style={styles.meta}>
          <Text style={styles.title}>User Profile</Text>
          <Text style={styles.summary}>{summary}</Text>
          <Text style={styles.hint}>Used for calorie accuracy</Text>
        </View>
        {/* Wrap so the row's center alignment applies — the sm ActionButton sets
            alignSelf:'flex-start', which would otherwise top-align it. */}
        <View>
          <ActionButton label="Edit" onPress={onEdit} variant="secondary" scheme="noir" size="sm" />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...noirSurface.panel,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  iconBox: {
    ...noirSurface.icon,
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: { flex: 1, minWidth: 0 },
  title: { color: noir.ink, fontSize: 15, fontWeight: '700' },
  summary: { color: noir.ink3, fontSize: 12.5, marginTop: 2 },
  hint: { color: noir.ink3, fontSize: 11.5, marginTop: 4 },
});
