import { StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';

import { noir, noirTypography } from '../../../ui/theme';

export interface HomeHeaderProps {
  readonly greeting: string;
  readonly subline: string;
  /** Injectable for deterministic tests; defaults to now. */
  readonly now?: Date;
}

function formatKickerDate(date: Date): string {
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).format(date);
}

export function HomeHeader({ greeting, subline, now }: HomeHeaderProps) {
  return (
    <View style={styles.header}>
      <Text style={styles.kicker}>
        <Text style={styles.app}>Omni Bike</Text>
        {` · ${formatKickerDate(now ?? new Date())}`}
      </Text>
      <Text style={styles.greeting}>{greeting}</Text>
      <Text style={styles.subline}>{subline}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 4, paddingTop: 10, paddingBottom: 4 },
  kicker: { color: noir.ink3, fontSize: 13, fontWeight: '600', marginBottom: 7 },
  app: { color: noir.indigoText, fontWeight: '700' },
  greeting: {
    ...noirTypography.title,
    fontSize: 34,
    letterSpacing: -0.8,
    lineHeight: 37,
  },
  subline: { ...noirTypography.subtitle, marginTop: 9, maxWidth: 320 },
});
