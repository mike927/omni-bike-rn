import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { isWatchConnectivityAvailable } from 'watch-connectivity';

import { useDeviceConnection } from '../hooks/useDeviceConnection';
import { useTrainingSession } from '../hooks/useTrainingSession';
import { useLatestReadings } from '../hooks/useLatestReadings';
import { useAutoReconnect } from '../../gear/hooks/useAutoReconnect';
import { bleDeviceStatus } from '../../../types/deviceStatus';
import { useSavedGear } from '../../gear/hooks/useSavedGear';
import { POST_FINISH_HOME_ROUTE, resolvePostFinishRoute } from '../trainingSummaryRoute';
import { resolveHrSourceSummary } from '../../../services/hr/hrStatus';
import { resolveHrReading } from '../../../services/hr/hrSource';
import { useEffectiveHrSource } from '../../../services/hr/useEffectiveHrSource';
import { useDeviceConnectionStore } from '../../../store/deviceConnectionStore';
import { useSessionPersistenceStore } from '../../../store/sessionPersistenceStore';
import { ConnectionFooter } from '../components/ConnectionFooter';
import { DisconnectedCallout } from '../components/DisconnectedCallout';
import { RideStorageNotice } from '../components/RideStorageNotice';
import { FeaturedMetricPicker } from '../components/FeaturedMetricPicker';
import { LiveMetricChart } from '../components/LiveMetricChart';
import { RideControls } from '../components/RideControls';
import { WatchReconnectNotice } from '../components/WatchReconnectNotice';
import { WatchStartControls } from '../components/WatchStartControls';
import { RideReadings } from '../components/RideReadings';
import type { RideState } from '../components/RideReadings.types';
import { SecondaryMetricsGrid } from '../components/SecondaryMetricsGrid';
import { deriveStorageNotice, deriveTrainingView } from './trainingDashboardViewModel';
import { GlassScreenHeader } from '../../../ui/components/GlassScreenHeader';
import { noir, noirLayout, noirSurface, noirTypography } from '../../../ui/theme';
import { logWc } from '../../../services/watch/wcLog';
import { useWatchStartStore } from '../../../store/watchStartStore';
import { TrainingPhase } from '../../../types/training';
import { useTrainingSessionStore } from '../../../store/trainingSessionStore';
import { useAppPreferencesStore } from '../../../store/appPreferencesStore';
import { useReduceMotion } from '../../../ui/hooks/useReduceMotion';
import { useWatchRideLinkStore } from '../../../store/watchRideLinkStore';

const HOME_ROUTE = POST_FINISH_HOME_ROUTE;
const BIKE_SETUP_ROUTE = '/gear-setup?target=bike';

export function TrainingDashboardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const session = useTrainingSession();
  const {
    bikeConnected,
    hrConnected,
    latestBluetoothHr,
    latestAppleWatchHr,
    lastAppleWatchSampleAtMs,
    watchAvailability,
  } = useDeviceConnection();
  const { savedBike, savedHrSource } = useSavedGear();
  const { bikeReconnectState } = useAutoReconnect();
  const [isFinishing, setIsFinishing] = useState(false);

  const activeHrSource = useDeviceConnectionStore((s) => s.activeHrSource);
  const lastBluetoothHrSampleAtMs = useDeviceConnectionStore((s) => s.lastBluetoothHrSampleAtMs);

  // Where this ride stands on disk. Read from the store rather than from the
  // Finish call, so a ride ended from the wrist shows the same recovery state.
  const persistenceStatus = useSessionPersistenceStore((s) => s.status);
  const droppedSampleCount = useSessionPersistenceStore((s) => s.droppedSampleCount);

  const savedHrName = savedHrSource?.name ?? null;

  // Single shared reactive hook: session-locked source → user-configured primary → hardware default.
  const effectiveHrSource = useEffectiveHrSource();
  const withoutHeartRate = useTrainingSessionStore((state) => state.withoutHeartRate);
  const watchHealthAccess = useWatchRideLinkStore((state) => state.access);
  const watchLinkStatus = useWatchRideLinkStore((state) => state.link?.status);
  const restoring = useWatchStartStore((state) => state.restoring);
  // A Start that could not get Watch heart rate still starts the ride; its reason is shown here.
  const watchStartFailed = useWatchStartStore((state) => state.start.kind === 'failed');
  const watchStart =
    isWatchConnectivityAvailable &&
    effectiveHrSource === 'watch' &&
    (session.phase === TrainingPhase.Idle || (session.phase === TrainingPhase.Paused && restoring));

  const reading = resolveHrReading({
    activeSource: effectiveHrSource,
    latestAppleWatchHr: latestAppleWatchHr ?? null,
    lastAppleWatchSampleAtMs: lastAppleWatchSampleAtMs ?? null,
    latestBluetoothHr: latestBluetoothHr ?? null,
    lastBluetoothHrSampleAtMs: lastBluetoothHrSampleAtMs ?? null,
    nowMs: Date.now(),
  });

  // effectiveHrSource may be null when no HR source is available; the summary
  // renders that as "Heart rate · Not set up".
  const hrSummary = resolveHrSourceSummary({
    activeHrSource,
    reading,
    primaryHrSource: effectiveHrSource,
    watchAvailability,
    watchHealthAccess,
    withoutHeartRate,
    savedHrName,
    hrConnected,
    phase: session.phase,
    elapsedSeconds: session.elapsedSeconds,
  });

  // Diagnostic: log every HR-tile status transition so the in-workout state machine
  // (connecting → ready → paused → noSignal) is verifiable from the [WC-JS] stream
  // on-device, not by eye. Fires only on a status/name change.
  const hrTileName = hrSummary.name;
  const hrTileStatus = hrSummary.status;
  useEffect(() => {
    logWc(`[hrTile] ${hrTileName} -> ${hrTileStatus}`);
  }, [hrTileName, hrTileStatus]);

  const bikeStatus = bleDeviceStatus({
    hasSavedDevice: savedBike !== null,
    connected: bikeConnected,
    reconnect: bikeReconnectState,
  });

  const featuredMetric = useAppPreferencesStore((state) => state.featuredMetric);
  const setFeaturedMetric = useAppPreferencesStore((state) => state.setFeaturedMetric);
  const { trends, latest } = useLatestReadings(session.currentMetrics);
  const reduceMotion = useReduceMotion();

  const vm = deriveTrainingView({
    phase: session.phase,
    bikeConnected,
    elapsedSeconds: session.elapsedSeconds,
    power: latest.power,
    heartRate: latest.heartRate,
    speed: latest.speed,
    cadence: latest.cadence,
    totalDistanceMeters: session.totalDistance,
    totalCalories: session.totalCalories,
    featuredMetric,
    withoutHeartRate,
    hasHrSource: effectiveHrSource !== null,
  });

  const storageNotice = deriveStorageNotice({
    phase: session.phase,
    status: persistenceStatus,
    droppedSampleCount,
  });

  const handleFinish = async () => {
    if (isFinishing) {
      return;
    }
    setIsFinishing(true);

    try {
      const outcome = await session.finishAndDisconnect();
      if (outcome.status === 'unsaved') {
        // The ride is over and is not on disk. Stay here with it: navigating to
        // a summary or Home would pretend the save worked and lose the ride.
        console.error('[TrainingDashboardScreen] Ride could not be saved:', outcome.message);
        setIsFinishing(false);
        return;
      }

      router.replace(resolvePostFinishRoute(outcome.sessionId));
    } catch (err: unknown) {
      console.error('[TrainingDashboardScreen] Finish failed:', err);
      setIsFinishing(false);
    }
  };

  const handleRetrySave = async () => {
    if (isFinishing) {
      return;
    }
    setIsFinishing(true);

    try {
      const outcome = await session.retrySave();
      if (outcome.status === 'unsaved') {
        console.error('[TrainingDashboardScreen] Retrying the ride save failed:', outcome.message);
        setIsFinishing(false);
        return;
      }

      router.replace(resolvePostFinishRoute(outcome.sessionId));
    } catch (err: unknown) {
      console.error('[TrainingDashboardScreen] Retrying the ride save failed:', err);
      setIsFinishing(false);
    }
  };

  const handleDiscardUnsaved = async () => {
    if (isFinishing) {
      return;
    }
    setIsFinishing(true);

    try {
      const outcome = await session.discardUnsaved();
      if (outcome.status === 'failed') {
        // The ride left memory, which is what was asked for, but its row is still
        // on the device. Say so now rather than let it come back at the next
        // start as an "interrupted ride" the user thought they had thrown away.
        console.error('[TrainingDashboardScreen] Discarding the ride from storage failed:', outcome.message);
        Alert.alert(
          'Ride not fully discarded',
          "The ride was dropped, but it could not be deleted from this device. You'll be asked about it again if you reopen the app within a day; after that, it will show up in your ride history instead.",
        );
      }

      router.replace(HOME_ROUTE);
    } catch (err: unknown) {
      console.error('[TrainingDashboardScreen] Discarding the unsaved ride failed:', err);
      setIsFinishing(false);
    }
  };

  const isPreRide = vm.controls.kind === 'idle';

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      {/* During a ride the metric picker takes the header's place: Back is the
          system gesture, and the ride carries on wherever the rider goes. */}
      {isPreRide ? (
        <GlassScreenHeader title="Training" onBack={() => router.back()} />
      ) : (
        <View style={styles.pickerBar}>
          <FeaturedMetricPicker
            value={featuredMetric}
            onSelect={(metric) => void setFeaturedMetric(metric)}
            reduceMotion={reduceMotion}
          />
        </View>
      )}

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {isPreRide && !vm.showCallout ? (
          <View style={styles.readyPanel}>
            <View style={styles.readyIcon}>
              <Ionicons name="bicycle-outline" size={35} color={noir.chartInk} />
            </View>
            <Text accessibilityRole="header" style={styles.readyTitle}>
              Ready to ride?
            </Text>
          </View>
        ) : null}
        {!isPreRide && (
          <RideReadings
            elapsedLabel={vm.timerLabel}
            elapsed={vm.timerText}
            rideState={rideStateOf(vm.controls.kind)}
            reading={vm.reading}
          />
        )}

        {/* Directly under the timer: a ride that is not being stored, or one that
            finished without being saved, is the first thing the user must see. */}
        <RideStorageNotice
          notice={storageNotice}
          busy={isFinishing}
          onRetrySave={handleRetrySave}
          onDiscard={handleDiscardUnsaved}
        />

        {vm.showCallout ? (
          <DisconnectedCallout
            body={vm.calloutBody}
            onSetup={() => router.push(BIKE_SETUP_ROUTE)}
            onHome={() => router.replace(HOME_ROUTE)}
          />
        ) : null}

        {!isPreRide && (
          <>
            <LiveMetricChart metric={vm.featured} samples={trends[featuredMetric]} />
            <SecondaryMetricsGrid metrics={vm.secondary} />
          </>
        )}

        {session.phase === TrainingPhase.Active &&
        effectiveHrSource === 'watch' &&
        (watchStartFailed ||
          watchLinkStatus === 'lost' ||
          watchLinkStatus === 'unconfirmed' ||
          hrSummary.status === 'noSignal') ? (
          <WatchReconnectNotice />
        ) : null}

        <ConnectionFooter
          expanded={isPreRide}
          bike={{ name: savedBike?.name ?? 'No bike yet', status: bikeStatus }}
          hr={{ name: hrSummary.name, status: hrSummary.status }}
        />
      </ScrollView>

      {/* An unsaved ride has exactly two next steps, and both live in the notice
          above; a "Finishing..." bar underneath them would be a lie. */}
      <View style={[styles.controlsBar, { paddingBottom: insets.bottom + 14 }]}>
        {storageNotice.kind === 'unsaved' ? null : watchStart ? (
          <WatchStartControls
            bikeConnected={bikeConnected}
            onStart={restoring ? session.resume : session.start}
            resuming={restoring}
            onFinish={restoring ? handleFinish : undefined}
          />
        ) : (
          <RideControls
            controls={vm.controls}
            isFinishing={isFinishing}
            onStart={session.start}
            onPause={session.pause}
            onResume={session.resume}
            onFinish={handleFinish}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

function rideStateOf(kind: string): RideState {
  if (kind === 'active' || kind === 'paused') {
    return kind;
  }
  return 'ending';
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: noir.bg },
  readyPanel: {
    ...noirSurface.hero,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    paddingHorizontal: 16,
    paddingVertical: 36,
  },
  readyTitle: { ...noirTypography.title, textAlign: 'center' },
  readyIcon: {
    ...noirSurface.icon,
    width: 76,
    height: 76,
    alignItems: 'center',
    justifyContent: 'center',
    borderColor: noir.chartBorder,
    borderWidth: 1,
    borderRadius: noirLayout.heroRadius,
  },
  pickerBar: {
    paddingHorizontal: noirLayout.screenGutter,
    paddingTop: 8,
    paddingBottom: 6,
  },
  content: {
    paddingHorizontal: noirLayout.screenGutter,
    paddingTop: 6,
    paddingBottom: 18,
    gap: 12,
  },
  controlsBar: {
    paddingHorizontal: noirLayout.screenGutter,
    paddingTop: 8,
    backgroundColor: noir.bg,
  },
});
