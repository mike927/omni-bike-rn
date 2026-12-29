import { StyleSheet, View } from 'react-native';
import { noir } from '../../../ui/theme';
import type { RideAnalysis } from '../screens/trainingSummaryViewModel';
import { Text } from '../../../ui/components/Text';
import { MISSING_READING } from '../../../ui/formatters';
import { deriveChartScale } from '../chartScale';
import { MetricHeadline } from '../../../ui/components/MetricHeadline';
import { MetricPlot } from './MetricPlot';
import { SecondaryMetricsGrid } from './SecondaryMetricsGrid';

interface RideRecapProps {
  readonly label: string;
  readonly caption: string;
  readonly hero: {
    readonly distance: string;
    readonly distanceUnit: string;
    readonly elapsed: string;
    readonly energy: string;
    readonly movingLabel: string;
  };
  readonly analysis: RideAnalysis;
}

export function RideRecap({ label, caption, hero, analysis }: RideRecapProps) {
  const powerAverageLabel = analysis.effort.find((stat) => stat.key === 'power')?.value ?? MISSING_READING;
  return (
    <>
      <View accessible accessibilityLabel={`${label}, ${hero.distance} kilometres, ${caption}`}>
        <MetricHeadline
          icon="checkmark-circle-outline"
          label={label}
          caption={caption}
          value={hero.distance}
          unit={hero.distanceUnit}
        />
      </View>
      <SecondaryMetricsGrid
        metrics={[
          { key: 'time', label: 'Time', value: hero.elapsed, unit: '' },
          { key: 'energy', label: 'Energy', value: hero.energy, unit: 'kcal' },
        ]}
      />

      {analysis.powerTrend.length > 0 ? (
        <View style={styles.trend}>
          <MetricHeadline icon="flash-outline" label="Power through the ride" caption={`Avg ${powerAverageLabel} W`} />
          <MetricPlot
            samples={analysis.powerTrend}
            scale={deriveChartScale(
              'power',
              analysis.powerTrend.filter((watts) => watts !== null),
            )}
            timeLabels={['Start', hero.movingLabel]}
            reference={analysis.powerAverage}
          />
        </View>
      ) : null}

      <Text style={styles.sectionLabel}>Your effort</Text>
      <SecondaryMetricsGrid
        metrics={analysis.effort.map((stat) => ({
          key: stat.key,
          label: stat.label,
          value: stat.value,
          unit: stat.unit,
          detail: stat.peakLabel ? `Max ${stat.peakLabel}` : undefined,
        }))}
      />
    </>
  );
}

const styles = StyleSheet.create({
  sectionLabel: {
    color: noir.ink,
    fontSize: 15,
    fontWeight: '700',
    marginTop: 10,
    marginLeft: 4,
  },
  trend: { gap: 8, marginTop: 6 },
});
