import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppPreferencesStore } from '../../../store/appPreferencesStore';
import { useCanPreviewRide } from '../hooks/useCanPreviewRide';
import { DEFAULT_FEATURED_METRIC, type FeaturedMetric } from '../../../types/training';
import { ActionButton } from '../../../ui/components/ActionButton';
import { GlassScreenHeader } from '../../../ui/components/GlassScreenHeader';
import { Text } from '../../../ui/components/Text';
import { noir, noirLayout } from '../../../ui/theme';
import { FeaturedMetricPicker } from '../components/FeaturedMetricPicker';
import { LiveMetricChart } from '../components/LiveMetricChart';
import { RideRecap } from '../components/RideRecap';
import { RideReadings } from '../components/RideReadings';
import { SecondaryMetricsGrid } from '../components/SecondaryMetricsGrid';
import { derivePreviewSummary, deriveRidePreview, PREVIEW_SECONDS } from './ridePreviewViewModel';

export function RidePreviewScreen() {
  const router = useRouter();
  const canPreview = useCanPreviewRide();
  const onboardingCompleted = useAppPreferencesStore((state) => state.onboardingCompleted);

  function exitPreview() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <GlassScreenHeader title="Zipro Rave · Demo" onBack={exitPreview} />
      {canPreview ? (
        <PreviewPlayback onExit={exitPreview} />
      ) : (
        <View style={styles.content}>
          <Text style={styles.note}>The demo is unavailable while a ride is open.</Text>
          {onboardingCompleted ? (
            <ActionButton label="Open Training" fullWidth onPress={() => router.replace('/training')} />
          ) : (
            <ActionButton label="Return to setup" fullWidth onPress={exitPreview} />
          )}
        </View>
      )}
    </SafeAreaView>
  );
}

function PreviewPlayback({ onExit }: { readonly onExit: () => void }) {
  const reduceMotion = useReducedMotion();
  const [metric, setMetric] = useState<FeaturedMetric>(DEFAULT_FEATURED_METRIC);
  const [seconds, setSeconds] = useState(0);
  const [paused, setPaused] = useState(reduceMotion);
  const finished = seconds === PREVIEW_SECONDS;

  useEffect(() => {
    if (paused || finished) {
      return;
    }
    const timer = setInterval(() => setSeconds((value) => Math.min(value + 1, PREVIEW_SECONDS)), 1000);
    return () => clearInterval(timer);
  }, [paused, finished]);

  if (finished) {
    return (
      <PreviewRecap
        onExit={onExit}
        onReplay={() => {
          setSeconds(0);
          setPaused(false);
        }}
      />
    );
  }

  const { view, trend } = deriveRidePreview(seconds, metric, paused);
  return (
    <>
      <ScrollView contentContainerStyle={styles.content}>
        <FeaturedMetricPicker value={metric} onSelect={setMetric} reduceMotion={reduceMotion} />
        <RideReadings
          elapsedLabel={view.timerLabel}
          elapsed={view.timerText}
          rideState={paused ? 'paused' : 'active'}
          reading={view.reading}
        />
        <LiveMetricChart metric={view.featured} samples={trend} />
        <SecondaryMetricsGrid metrics={view.secondary} />
      </ScrollView>
      <View style={styles.footer}>
        <Text style={styles.note}>Simulated ride · {PREVIEW_SECONDS - seconds} s left</Text>
        <View style={styles.actions}>
          <View style={styles.button}>
            <ActionButton
              label={paused ? 'Resume' : 'Pause'}
              icon={paused ? 'play-outline' : 'pause-outline'}
              onPress={() => setPaused(!paused)}
              fullWidth
            />
          </View>
          <View style={styles.button}>
            <ActionButton label="Summary" variant="secondary" onPress={() => setSeconds(PREVIEW_SECONDS)} fullWidth />
          </View>
        </View>
      </View>
    </>
  );
}

function PreviewRecap({ onExit, onReplay }: { readonly onExit: () => void; readonly onReplay: () => void }) {
  const summary = derivePreviewSummary();
  return (
    <>
      <ScrollView contentContainerStyle={[styles.content, styles.recap]}>
        <RideRecap label="Sample ride" caption="Zipro Rave" hero={summary} analysis={summary.analysis} />
      </ScrollView>
      <View style={styles.footer}>
        <Text style={styles.note}>Nothing was saved or shared.</Text>
        <View style={styles.actions}>
          <View style={styles.button}>
            <ActionButton label="Replay" variant="secondary" icon="refresh-outline" fullWidth onPress={onReplay} />
          </View>
          <View style={styles.button}>
            <ActionButton label="Done" fullWidth onPress={onExit} />
          </View>
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: noir.bg },
  content: { paddingHorizontal: noirLayout.screenGutter, paddingTop: 6, paddingBottom: 18, gap: 12 },
  recap: { gap: 8, paddingTop: 0 },
  footer: { paddingHorizontal: noirLayout.screenGutter, paddingVertical: 8, gap: 10 },
  actions: { flexDirection: 'row', gap: 10 },
  button: { flex: 1 },
  note: { color: noir.ink2, fontSize: 13, fontWeight: '600', textAlign: 'center', fontVariant: ['tabular-nums'] },
});
