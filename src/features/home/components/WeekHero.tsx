import { english } from '../../../ui/localization';
import { StyleSheet, View } from 'react-native';

import { Text } from '../../../ui/components/Text';
import { formatCompactDuration, formatKilometers } from '../../../ui/formatters';
import { noir } from '../../../ui/theme';
import { MetricHeadline } from '../../../ui/components/MetricHeadline';
import type { WeekDay, WeekSummary } from '../weekSummary';

const BAR_AREA = 70;
const STUB = 4;

function ridesLine({ rideCount, totalDurationSeconds }: WeekSummary): string {
  if (rideCount === 0) {
    return 'Your rides add up here.';
  }
  const rides = english.t('home.rides', { count: rideCount });
  return `${rides} · ${formatCompactDuration(totalDurationSeconds)}`;
}

/** Home's headline: this week's distance at 64 pt, with one bar per day, on the background. */
export function WeekHero({ week }: { readonly week: WeekSummary }) {
  const distance = week.totalDistanceMeters === 0 ? '0' : formatKilometers(week.totalDistanceMeters);
  const line = ridesLine(week);

  return (
    <View accessible accessibilityLabel={`This week, ${distance} kilometres. ${line}`} testID="week-hero">
      <MetricHeadline icon="calendar-outline" label="This week" caption={week.rangeLabel} value={distance} unit="km" />
      <Text style={styles.line}>{line}</Text>
      <WeekBars days={week.days} />
    </View>
  );
}

function WeekBars({ days }: { readonly days: readonly WeekDay[] }) {
  const longest = Math.max(...days.map((day) => day.distanceMeters));

  return (
    <View style={styles.bars}>
      {days.map((day, index) => {
        const ridden = day.distanceMeters > 0;
        const height = ridden ? Math.max(STUB * 2, (day.distanceMeters / longest) * BAR_AREA) : STUB;
        return (
          // Weekday letters repeat (T, S), so the position keys the column.

          <View key={index} style={styles.day}>
            <View
              style={[
                styles.bar,
                { height },
                ridden ? styles.ridden : day.state === 'future' ? styles.future : styles.rest,
              ]}
            />
            <Text style={[styles.dayLabel, day.state === 'today' && styles.today]}>{day.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { color: noir.ink2, fontSize: 14, marginTop: -2, marginBottom: 14 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  day: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 6, height: BAR_AREA + 22 },
  bar: { width: '100%', maxWidth: 30, borderRadius: 8 },
  ridden: { backgroundColor: noir.chartInk, opacity: 0.45 },
  rest: { backgroundColor: noir.chartGrid },
  future: { backgroundColor: noir.hairline },
  dayLabel: { color: noir.ink3, fontSize: 11, fontWeight: '600' },
  today: { color: noir.chartInk, fontWeight: '800' },
});
