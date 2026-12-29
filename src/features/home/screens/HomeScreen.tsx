import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { hrSourceIdleReadiness } from '../../../services/hr/hrStatus';
import { useWatchRideLinkStore } from '../../../store/watchRideLinkStore';
import { bleDeviceStatus } from '../../../types/deviceStatus';
import { ActionButton } from '../../../ui/components/ActionButton';
import { Text } from '../../../ui/components/Text';
import { useMainTabBottomPadding } from '../../../ui/hooks/useMainTabBottomPadding';
import { noir, noirLayout } from '../../../ui/theme';
import { useAutoReconnect } from '../../gear/hooks/useAutoReconnect';
import { useSavedGear } from '../../gear/hooks/useSavedGear';
import { useWatchHrControls } from '../../gear/hooks/useWatchHrControls';
import { useDeviceConnection } from '../../training/hooks/useDeviceConnection';
import { useInterruptedSession } from '../../training/hooks/useInterruptedSession';
import { RidePreviewCard } from '../../training/components/RidePreviewCard';
import { useLatestWorkout } from '../hooks/useLatestWorkout';
import { useTrainingSession } from '../../training/hooks/useTrainingSession';
import { buildTrainingSummaryRoute, SAVED_SESSION_TRAINING_SUMMARY_SOURCE } from '../../training/trainingSummaryRoute';
import { useWatchStartStore } from '../../../store/watchStartStore';
import { GearChip } from '../components/GearChip';
import { HomeHeader } from '../components/HomeHeader';
import { InterruptedSessionCard } from '../components/InterruptedSessionCard';
import { LatestRideRow } from '../components/LatestRideRow';
import { WeekHero } from '../components/WeekHero';
import { useWeekSummary } from '../hooks/useWeekSummary';
import { deriveHeader, deriveHrChip, deriveRideHero, deriveHomePanels } from './homeViewModel';

const SETTINGS_ROUTE = '/(tabs)/settings';
const ACTION_GAP = 10;
const RESUME_ERROR_MESSAGES = {
  refused: 'Another ride is still open. Finish or discard it in Training first.',
  failed: 'Something went wrong loading this ride. Please try again.',
};

export function HomeScreen() {
  const tabBarClearance = useMainTabBottomPadding();
  const router = useRouter();
  const session = useTrainingSession();
  const { interruptedSession, resumeInterruptedSession, discardInterruptedSession } = useInterruptedSession();
  const { bikeConnected, hrConnected, watchAvailability } = useDeviceConnection();
  const { effectivePrimary } = useWatchHrControls();
  const watchHealthAccess = useWatchRideLinkStore((state) => state.access);
  const watchStart = useWatchStartStore((state) => state.start);
  const { isGearLoaded, hasGearReadFailed, savedBike, savedHrSource } = useSavedGear();
  const { bikeReconnectState, hrReconnectState } = useAutoReconnect();
  const latestWorkout = useLatestWorkout();
  const week = useWeekSummary();
  // The floating action's own height, so the last row can scroll clear of it.
  const [actionHeight, setActionHeight] = useState<number>(noirLayout.actionHeight);

  const latestWorkoutTimestamp = latestWorkout?.endedAtMs ?? latestWorkout?.startedAtMs ?? null;

  const { showPreview, showWeek, showLatest } = deriveHomePanels({
    phase: session.phase,
    hasSavedBike: savedBike !== null,
    isGearLoaded,
    hasGearReadFailed,
    hasLatestRide: latestWorkout === undefined ? undefined : latestWorkout !== null,
    weekRideCount: week.isLoaded ? week.rideCount : undefined,
    hasInterruptedRide: interruptedSession !== null,
    hasPendingStart: watchStart.kind !== 'idle',
  });
  const hero = deriveRideHero({
    phase: session.phase,
    hasSavedBike: savedBike !== null,
    bikeConnected,
    reconnecting: bikeReconnectState === 'connecting',
    bikeName: savedBike?.name ?? null,
    startWaitsInTraining: watchStart.kind === 'trainer',
  });
  const header = deriveHeader({
    hasSavedBike: savedBike !== null,
    bikeConnected,
  });

  const bikeStatus = bleDeviceStatus({
    hasSavedDevice: savedBike !== null,
    connected: bikeConnected,
    reconnect: bikeReconnectState,
  });
  const hrChip = deriveHrChip({
    effectivePrimary,
    savedHrName: savedHrSource?.name ?? null,
    bluetoothStatus: savedHrSource
      ? bleDeviceStatus({ hasSavedDevice: true, connected: hrConnected, reconnect: hrReconnectState })
      : 'notSetUp',
    watchStatus: hrSourceIdleReadiness({
      source: 'watch',
      watchAvailability,
      watchHealthAccess,
      hrConnected,
    }),
  });

  const handleHeroPress = () => {
    if (hero.route) {
      router.push(hero.route);
    }
  };

  const viewLatestWorkoutSummary = () => {
    if (!latestWorkout) {
      return;
    }
    router.push(buildTrainingSummaryRoute(latestWorkout.id, SAVED_SESSION_TRAINING_SUMMARY_SOURCE, '/'));
  };

  const handleResumeInterruptedSession = () => {
    const outcome = resumeInterruptedSession();
    if (outcome === 'restored') {
      router.push('/training');
      return;
    }
    Alert.alert('Couldn’t Resume Ride', RESUME_ERROR_MESSAGES[outcome]);
  };

  const handleDiscardInterruptedSession = () => {
    if (!interruptedSession) {
      return;
    }
    Alert.alert(
      'Discard Interrupted Ride',
      'This interrupted ride and its saved samples will be permanently deleted.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => {
            if (!discardInterruptedSession()) {
              Alert.alert('Couldn’t Discard Ride', 'Something went wrong deleting this ride. Please try again.');
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: tabBarClearance + actionHeight + ACTION_GAP }]}
        showsVerticalScrollIndicator={false}>
        <HomeHeader greeting={header.greeting} subline={header.subline} />

        {interruptedSession ? (
          <InterruptedSessionCard
            session={interruptedSession}
            onResume={handleResumeInterruptedSession}
            onDiscard={handleDiscardInterruptedSession}
          />
        ) : null}

        {showPreview ? <RidePreviewCard compact /> : null}
        {showWeek ? <WeekHero week={week} /> : null}

        <View style={styles.sectionLabel}>
          <Text style={styles.sectionTitle}>Your gear</Text>
          <ActionButton
            variant="ghost"
            size="sm"
            label="Manage"
            accessibilityLabel="Manage connected gear"
            onPress={() => router.push(SETTINGS_ROUTE)}
          />
        </View>
        <View style={styles.chips}>
          <GearChip
            icon="bicycle-outline"
            kind="Smart Bike"
            name={savedBike?.name ?? 'No bike yet'}
            status={bikeStatus}
            muted={savedBike === null}
            testID="device-bike"
          />
          <GearChip
            icon={hrChip.icon}
            kind="Heart rate"
            name={hrChip.name}
            status={hrChip.status}
            muted={hrChip.muted}
            testID={`device-hr-${hrChip.source}`}
          />
        </View>

        {showLatest ? (
          <>
            <View style={styles.sectionLabel}>
              <Text style={styles.sectionTitle}>Latest ride</Text>
              {latestWorkout ? (
                <ActionButton
                  variant="ghost"
                  size="sm"
                  label="History"
                  accessibilityLabel="View ride history"
                  onPress={() => router.push('/(tabs)/history')}
                />
              ) : null}
            </View>
            <LatestRideRow
              workout={latestWorkout ?? null}
              timestampMs={latestWorkoutTimestamp}
              onViewSummary={viewLatestWorkoutSummary}
            />
          </>
        ) : null}
      </ScrollView>

      {/* Start floats in glass above the tab bar, as Pause and Finish sit under a ride. */}
      <View
        style={[styles.action, { bottom: tabBarClearance - 12 + ACTION_GAP }]}
        onLayout={(event) => setActionHeight(event.nativeEvent.layout.height)}
        testID="ride-hero">
        {hero.note ? (
          <View style={styles.notePill}>
            <Text style={styles.note} numberOfLines={1}>
              {hero.note}
            </Text>
          </View>
        ) : null}
        <ActionButton
          variant={hero.variant === 'setup' ? 'secondary' : 'primary'}
          label={hero.title}
          icon={hero.variant === 'setup' ? 'add' : 'play'}
          disabled={hero.disabled}
          accessibilityHint={hero.note ?? undefined}
          onPress={handleHeroPress}
          fullWidth
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: noir.bg },
  content: {
    paddingHorizontal: noirLayout.screenGutter,
    paddingTop: 4,
    gap: 14,
  },
  sectionLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingHorizontal: 4,
  },
  sectionTitle: { color: noir.ink, fontSize: 15, fontWeight: '700' },
  chips: { flexDirection: 'row', gap: 10 },
  action: {
    position: 'absolute',
    left: noirLayout.screenGutter,
    right: noirLayout.screenGutter,
    alignItems: 'center',
    gap: 8,
  },
  notePill: {
    maxWidth: '100%',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: noirLayout.pillRadius,
    backgroundColor: noir.bgVeil,
  },
  note: { color: noir.ink2, fontSize: 12.5, fontWeight: '600' },
});
