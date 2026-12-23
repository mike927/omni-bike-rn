import { StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';

import { noir, noirLayout, noirPillTones, noirSurface } from '../../../ui/theme';
import type { ProfileViewModel } from '../screens/userProfileViewModel';

export function AthleteHeroCard({ profileView }: Readonly<{ profileView: ProfileViewModel }>) {
  const { accuracy, stats } = profileView;
  const toneColors = noirPillTones[accuracy.tone];
  // The card's working ink is the app's amber, a shade warmer than the pill's.
  const labelColor = accuracy.tone === 'working' ? noir.amberSoft : toneColors.fg;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleBlock}>
          <Text style={styles.eyebrow}>ATHLETE · BODY PROFILE</Text>
          <Text style={styles.title}>Body Profile</Text>
        </View>
        <View
          style={[styles.pill, { backgroundColor: toneColors.bg }]}
          accessibilityRole="text"
          accessibilityLabel={`Calorie accuracy: ${accuracy.label}`}>
          <View style={[styles.pillDot, { backgroundColor: toneColors.dot }]} />
          <Text style={[styles.pillText, { color: labelColor }]}>{accuracy.label}</Text>
        </View>
      </View>

      <View style={styles.grid}>
        {stats.map((stat) => (
          <View key={stat.key} style={styles.statCell}>
            <Text style={styles.statLabel}>{stat.label}</Text>
            <View style={styles.statValueRow}>
              <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
                {stat.value}
              </Text>
              {stat.unit ? <Text style={styles.statUnit}>{stat.unit}</Text> : null}
            </View>
          </View>
        ))}
      </View>

      <Text style={styles.caption}>{accuracy.caption}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...noirSurface.panel,
    paddingHorizontal: 18,
    paddingVertical: 18,
    gap: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  titleBlock: { flexShrink: 1, gap: 4 },
  eyebrow: { color: noir.ink3, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: noir.ink, fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: noirLayout.pillRadius,
  },
  pillDot: { width: 7, height: 7, borderRadius: 3.5 },
  pillText: { fontSize: 12.5, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  statCell: { width: '47%', flexGrow: 1, gap: 6 },
  statLabel: { color: noir.ink3, fontSize: 11, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase' },
  statValueRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  statValue: { color: noir.ink, fontSize: 24, fontWeight: '800', letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
  statUnit: { color: noir.ink3, fontSize: 12, fontWeight: '700', marginBottom: 2 },
  caption: { color: noir.ink2, fontSize: 13, fontWeight: '500', lineHeight: 19 },
});
