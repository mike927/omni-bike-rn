import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';

import { noir, noirLayout, noirSurface } from '../../../ui/theme';
import type { SummaryHero } from '../screens/summaryViewModel';

export function RideCompleteHero({ hero }: { readonly hero: SummaryHero }) {
  return (
    <View style={styles.card}>
      <View style={styles.badge}>
        <Ionicons name="checkmark" size={26} color={noir.mintSoft} />
      </View>
      <Text style={styles.eyebrow}>RIDE COMPLETE</Text>
      <View style={styles.figureRow}>
        <Text style={styles.figure} numberOfLines={1} adjustsFontSizeToFit>
          {hero.distance}
        </Text>
        <Text style={styles.figureUnit}>{hero.distanceUnit}</Text>
      </View>
      <View style={styles.pill}>
        <Text style={styles.pillText}>{hero.dateLabel}</Text>
        <View style={styles.dot} />
        <Text style={styles.pillText}>{hero.movingLabel}</Text>
        <View style={styles.dot} />
        <Text style={styles.pillText}>{hero.caloriesLabel}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { ...noirSurface.hero, paddingVertical: 18, paddingHorizontal: 20, alignItems: 'center' },
  badge: {
    width: 46,
    height: 46,
    ...noirSurface.icon,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { marginTop: 10, color: noir.indigoText, fontSize: 12, fontWeight: '700', letterSpacing: 1.6 },
  figureRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 5, marginTop: 5 },
  figure: { color: noir.ink, fontSize: 50, fontWeight: '800', letterSpacing: -2.4, fontVariant: ['tabular-nums'] },
  figureUnit: { color: noir.ink2, fontSize: 21, fontWeight: '700', marginBottom: 6 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginTop: 10,
    paddingVertical: 6,
    paddingHorizontal: 13,
    ...noirSurface.outline,
    borderRadius: noirLayout.pillRadius,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  pillText: { color: noir.ink2, fontSize: 13, fontWeight: '600' },
  dot: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: noir.ink3 },
});
