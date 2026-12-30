import { useLocale } from '../../../ui/hooks/useLocale';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { TREND_SECONDS } from '../../../types/training';
import { ActionButton } from '../../../ui/components/ActionButton';
import { BikeGlyph } from '../../../ui/components/BikeGlyph';
import { Text } from '../../../ui/components/Text';
import { noir, noirSurface, noirTypography } from '../../../ui/theme';
import { deriveChartScale } from '../chartScale';
import { deriveRidePreview, PREVIEW_SECONDS } from '../screens/ridePreviewViewModel';
import { MetricPlot } from './MetricPlot';

export function RidePreviewCard({ compact = false }: { readonly compact?: boolean }) {
  const router = useRouter();
  const locale = useLocale();
  const { t } = locale;
  const { view, trend } = deriveRidePreview(locale, 0, 'power', false);
  const watts = trend.filter((value) => value !== null);
  const scale = deriveChartScale('power', watts);

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <BikeGlyph size={24} color={noir.chartInk} />
        <Text style={styles.model}>Zipro Rave</Text>
        <Text style={styles.sample}>{compact ? t('preview.samplePower') : t('preview.sampleRide')}</Text>
      </View>
      {compact ? null : (
        <View style={styles.reading}>
          <Text style={styles.value}>{view.featured.value}</Text>
          <Text style={styles.unit}>W</Text>
          <Text style={styles.label}>{t('training.power')}</Text>
        </View>
      )}
      <MetricPlot
        samples={trend}
        scale={scale}
        timeLabels={[`−${TREND_SECONDS} s`, t('training.chartNow')]}
        markLatest
      />
      <ActionButton
        size={compact ? 'sm' : 'md'}
        label={t('preview.open')}
        icon="play"
        variant="secondary"
        fullWidth
        accessibilityHint={t('preview.openHint')}
        onPress={() => router.push('/ride-preview')}
      />
      {compact ? null : <Text style={styles.note}>{t('preview.duration', { seconds: PREVIEW_SECONDS })}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { ...noirSurface.hero, padding: 18, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  model: { ...noirTypography.rowTitle, marginRight: 'auto' },
  sample: { color: noir.mintSoft, fontWeight: '700', fontSize: 13 },
  reading: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 6 },
  value: { color: noir.ink, fontWeight: '800', fontSize: 44, letterSpacing: -1 },
  unit: { color: noir.ink2, fontSize: 17, fontWeight: '600' },
  label: { color: noir.chartInk, fontSize: 14, fontWeight: '700', marginLeft: 'auto' },
  note: { color: noir.ink2, fontSize: 13, textAlign: 'center' },
});
