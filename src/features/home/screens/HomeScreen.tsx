import { useRouter } from 'expo-router';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAutoReconnect } from '../../gear/hooks/useAutoReconnect';
import { bleDeviceStatus } from '../../../types/deviceStatus';
import { useSavedGear } from '../../gear/hooks/useSavedGear';
import { useWatchHrControls } from '../../gear/hooks/useWatchHrControls';
import { hrSourceIdleReadiness } from '../../../services/hr/hrStatus';
import { InterruptedSessionCard } from '../components/InterruptedSessionCard';
import { DeviceCard } from '../components/DeviceCard';
import { HomeHeader } from '../components/HomeHeader';
import { LatestRideCard } from '../components/LatestRideCard';
import { RideHero } from '../components/RideHero';
import { useLatestWorkout } from '../../training/hooks/useLatestWorkout';
import { useInterruptedSession } from '../../training/hooks/useInterruptedSession';
import {
  buildTrainingSummaryRoute,
  SAVED_SESSION_TRAINING_SUMMARY_SOURCE,
} from '../../training/navigation/trainingSummaryRoute';
import { useTrainingSession } from '../../training/hooks/useTrainingSession';
import { useDeviceConnection } from '../../training/hooks/useDeviceConnection';
import { ActionButton } from '../../../ui/components/ActionButton';
import { useMainTabBottomPadding } from '../../../ui/navigation/tabBarLayout';
import { noir, noirLayout } from '../../../ui/theme';
import { deriveHeader, deriveRideHero } from './homeViewModel';
import { useWatchRideLink } from '../../../services/watch/watchRideStart';
import { useWatchStartState } from '../../training/sessionController';

const SETTINGS_ROUTE = '/(tabs)/settings';

export function HomeScreen() {
  const paddingBottom = useMainTabBottomPadding();
  const router = useRouter();
  const session = useTrainingSession();
  const { interruptedSession, resumeInterruptedSession, discardInterruptedSession } = useInterruptedSession();
  const { bikeConnected, hrConnected, watchAvailability } = useDeviceConnection();
  const { watchAvailable, effectivePrimary } = useWatchHrControls();
  const watchHealthAccess = useWatchRideLink((state) => state.access);
  const watchStart = useWatchStartState((state) => state.start);
  const { savedBike, savedHrSource } = useSavedGear();
  const { bikeReconnectState, hrReconnectState } = useAutoReconnect();
  const latestWorkout = useLatestWorkout();

  const latestWorkoutTimestamp = latestWorkout?.endedAtMs ?? latestWorkout?.startedAtMs ?? null;

  const hero = deriveRideHero({
    phase: session.phase,
    hasSavedBike: savedBike !== null,
    bikeConnected,
    reconnecting: bikeReconnectState === 'connecting',
    bikeName: savedBike?.name ?? null,
    hrName: savedHrSource?.name ?? null,
  });
  const header = deriveHeader({
    hasSavedBike: savedBike !== null,
    bikeConnected,
  });

  const handleHeroPress = () => {
    if (hero.route) {
      router.push(hero.route);
    }
  };

  const viewLatestWorkoutSummary = () => {
    if (!latestWorkout) return;
    router.push(buildTrainingSummaryRoute(latestWorkout.id, SAVED_SESSION_TRAINING_SUMMARY_SOURCE, '/'));
  };

  const handleResumeInterruptedSession = () => {
    if (resumeInterruptedSession()) {
      router.push('/training');
    }
  };

  const handleDiscardInterruptedSession = () => {
    if (!interruptedSession) return;
    Alert.alert(
      'Discard Interrupted Session',
      'This interrupted workout and its saved samples will be permanently deleted.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => discardInterruptedSession(),
        },
      ],
    );
  };

  const bikeStatus = bleDeviceStatus({
    hasSavedDevice: savedBike !== null,
    connected: bikeConnected,
    reconnect: bikeReconnectState,
  });
  const hrStatus = savedHrSource
    ? bleDeviceStatus({
        hasSavedDevice: true,
        connected: hrConnected,
        reconnect: hrReconnectState,
      })
    : 'notSetUp';

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom }]} showsVerticalScrollIndicator={false}>
        <HomeHeader greeting={header.greeting} subline={header.subline} />

        {interruptedSession ? (
          <InterruptedSessionCard
            session={interruptedSession}
            onResume={handleResumeInterruptedSession}
            onDiscard={handleDiscardInterruptedSession}
          />
        ) : null}

        <RideHero
          kicker={hero.kicker}
          title={hero.title}
          subline={hero.subline}
          variant={hero.variant}
          disabled={hero.disabled}
          onPress={handleHeroPress}
          testID="ride-hero"
        />
        {watchStart.kind === 'trainer' ? (
          <Text style={styles.sectionTitle}>Open Training to start the ride.</Text>
        ) : null}

        <View style={styles.sectionLabel}>
          <Text style={styles.sectionTitle}>Your gear</Text>
          <ActionButton
            scheme="noir"
            variant="ghost"
            size="sm"
            label="Manage"
            accessibilityLabel="Manage connected gear"
            onPress={() => router.push(SETTINGS_ROUTE)}
          />
        </View>
        <View style={styles.devices}>
          <DeviceCard
            icon="bicycle"
            name={savedBike?.name ?? 'No bike yet'}
            kind="Smart Bike"
            status={bikeStatus}
            muted={savedBike === null}
            testID="device-bike"
          />
          <DeviceCard
            icon="heart"
            name={savedHrSource?.name ?? 'No sensor yet'}
            kind="Heart rate"
            status={hrStatus}
            selected={savedHrSource ? effectivePrimary === 'bluetooth' : undefined}
            muted={savedHrSource === null || effectivePrimary !== 'bluetooth'}
            testID="device-hr"
          />
          {watchAvailable ? (
            <DeviceCard
              icon="watch"
              name="Apple Watch"
              kind="Heart rate"
              status={hrSourceIdleReadiness({
                source: 'watch',
                watchAvailability: watchAvailability ?? 'unavailable',
                watchHealthAccess,
                hrConnected,
              })}
              selected={effectivePrimary === 'watch'}
              muted={effectivePrimary !== 'watch'}
              testID="device-watch"
            />
          ) : null}
        </View>

        <View style={styles.sectionLabel}>
          <Text style={styles.sectionTitle}>Latest ride</Text>
          {latestWorkout ? (
            <ActionButton
              scheme="noir"
              variant="ghost"
              size="sm"
              label="History"
              accessibilityLabel="View workout history"
              onPress={() => router.push('/(tabs)/history')}
            />
          ) : null}
        </View>
        <LatestRideCard
          workout={latestWorkout}
          timestampMs={latestWorkoutTimestamp}
          onViewSummary={viewLatestWorkoutSummary}
        />
      </ScrollView>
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
  sectionTitle: { color: noir.ink, fontSize: 14, fontWeight: '700' },
  devices: { gap: 10 },
});
