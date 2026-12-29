import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppPreferencesStore } from '../../../store/appPreferencesStore';
import { useCanPreviewRide } from '../hooks/useCanPreviewRide';
import { DEFAULT_FEATURED_METRIC, type FeaturedMetric } from '../../../types/training';
import { ActionButton } from '../../../ui/components/ActionButton';
import { GlassScreenHeader } from '../../../ui/components/GlassScreenHeader';
import { Text } from '../../../ui/components/Text';
import { useReduceMotion } from '../../../ui/hooks/useReduceMotion';
import { noir, noirLayout } from '../../../ui/theme';
import { FeaturedMetricPicker } from '../components/FeaturedMetricPicker';
import { LiveMetricChart } from '../components/LiveMetricChart';
import { RideRecap } from '../components/RideRecap';
import { RideReadings } from '../components/RideReadings';
import { SecondaryMetricsGrid } from '../components/SecondaryMetricsGrid';
import { derivePreviewSummary, deriveRidePreview, PREVIEW_SECONDS } from './ridePreviewViewModel';

export function RidePreviewScreen() {
  const router = useRouter();
  const reduceMotion = useReduceMotion({ reduceOnError: true });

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
      {reduceMotion === null ? null : <SampleRide reduceMotion={reduceMotion} onExit={exitPreview} />}
    </SafeAreaView>
  );
}

function SampleRide({ reduceMotion, onExit }: { readonly reduceMotion: boolean; readonly onExit: () => void }) {
  const router = useRouter();
  const canPreview = useCanPreviewRide();
  const onboardingCompleted = useAppPreferencesStore((state) => state.onboardingCompleted);

  const [metric, setMetric] = useState<FeaturedMetric>(DEFAULT_FEATURED_METRIC);
  const [seconds, setSeconds] = useState(0);
  const [isPaused, setIsPaused] = useState(reduceMotion);
  const isFinished = seconds === PREVIEW_SECONDS;

  useEffect(() => {
    if (reduceMotion || !canPreview) {
      setIsPaused(true);
    }
  }, [reduceMotion, canPreview]);

  useEffect(() => {
    if (!canPreview || isPaused || isFinished) {
      return;
    }
    const timer = setInterval(() => setSeconds((value) => Math.min(value + 1, PREVIEW_SECONDS)), 1000);
    return () => clearInterval(timer);
  }, [canPreview, isPaused, isFinished]);

  function replay() {
    setSeconds(0);
    setIsPaused(false);
  }

  const isInterrupted = !canPreview;
  const notice = isInterrupted
    ? 'The demo is unavailable while a ride is open.'
    : isFinished
      ? 'Demo complete. Nothing saved or shared.'
      : null;

  useEffect(() => {
    if (notice && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(notice);
    }
  }, [notice]);

  return (
    <>
      {canPreview ? (
        isFinished ? (
          <PreviewRecap />
        ) : (
          <PreviewDashboard
            seconds={seconds}
            isPaused={isPaused}
            metric={metric}
            onSelect={setMetric}
            reduceMotion={reduceMotion}
          />
        )
      ) : null}
      <View style={styles.footer}>
        <Text accessibilityLiveRegion={notice ? 'polite' : 'none'} style={styles.note}>
          {notice ?? `Simulated ride · ${PREVIEW_SECONDS - seconds} s left`}
        </Text>
        {isInterrupted ? (
          onboardingCompleted ? (
            <ActionButton label="Open Training" fullWidth onPress={() => router.replace('/training')} />
          ) : (
            <ActionButton label="Return to setup" fullWidth onPress={onExit} />
          )
        ) : isFinished ? (
          <View style={styles.actions}>
            <View style={styles.button}>
              <ActionButton label="Replay" variant="secondary" icon="refresh-outline" fullWidth onPress={replay} />
            </View>
            <View style={styles.button}>
              <ActionButton label="Done" fullWidth onPress={onExit} />
            </View>
          </View>
        ) : (
          <View style={styles.actions}>
            <View style={styles.button}>
              <ActionButton
                label={isPaused ? 'Resume' : 'Pause'}
                icon={isPaused ? 'play-outline' : 'pause-outline'}
                onPress={() => setIsPaused(!isPaused)}
                fullWidth
              />
            </View>
            <View style={styles.button}>
              <ActionButton label="Summary" variant="secondary" onPress={() => setSeconds(PREVIEW_SECONDS)} fullWidth />
            </View>
          </View>
        )}
      </View>
    </>
  );
}

interface PreviewDashboardProps {
  readonly seconds: number;
  readonly isPaused: boolean;
  readonly metric: FeaturedMetric;
  readonly onSelect: (metric: FeaturedMetric) => void;
  readonly reduceMotion: boolean;
}

function PreviewDashboard({ seconds, isPaused, metric, onSelect, reduceMotion }: PreviewDashboardProps) {
  const { view, trend } = deriveRidePreview(seconds, metric, isPaused);
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <FeaturedMetricPicker value={metric} onSelect={onSelect} reduceMotion={reduceMotion} />
      <RideReadings
        elapsedLabel={view.timerLabel}
        elapsed={view.timerText}
        rideState={isPaused ? 'paused' : 'active'}
        reading={view.reading}
      />
      <LiveMetricChart metric={view.featured} samples={trend} />
      <SecondaryMetricsGrid metrics={view.secondary} />
    </ScrollView>
  );
}

function PreviewRecap() {
  const summary = derivePreviewSummary();
  return (
    <ScrollView contentContainerStyle={[styles.content, styles.recap]}>
      <RideRecap label="Sample ride" caption="Zipro Rave" hero={summary} analysis={summary.analysis} />
    </ScrollView>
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
