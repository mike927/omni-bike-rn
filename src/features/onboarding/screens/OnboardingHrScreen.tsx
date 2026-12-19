import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';

import { hrSourceIdleReadiness, WATCH_HR_UNAVAILABLE_HINT } from '../../../services/hr/hrStatus';
import { useWatchRideLink } from '../../../services/watch/watchRideStart';
import { bleDeviceStatus } from '../../../types/deviceStatus';
import { ActionButton } from '../../../ui/components/ActionButton';
import { GlassScreenHeader } from '../../../ui/components/GlassScreenHeader';
import { noir, noirLayout, noirTypography } from '../../../ui/theme';
import { useAutoReconnect } from '../../gear/hooks/useAutoReconnect';
import { useSavedGear } from '../../gear/hooks/useSavedGear';
import { useWatchHrControls } from '../../gear/hooks/useWatchHrControls';
import { GearCard } from '../../settings/components/GearCard';
import { useDeviceConnection } from '../../training/hooks/useDeviceConnection';

export function OnboardingHrScreen() {
  const router = useRouter();
  const { effectivePrimary, setPrimary } = useWatchHrControls();
  const { savedHrSource } = useSavedGear();
  const { hrConnected, watchAvailability } = useDeviceConnection();
  const { hrReconnectState } = useAutoReconnect();
  const watchHealthAccess = useWatchRideLink((state) => state.access);

  // A strap saved while this screen was away (pairing pushes over it) becomes the
  // primary source; one that was already saved at mount is left alone.
  const hadStrapRef = useRef(savedHrSource !== null);
  const hasStrap = savedHrSource !== null;
  useFocusEffect(
    useCallback(() => {
      if (!hadStrapRef.current && hasStrap) {
        void setPrimary('bluetooth');
      }
      hadStrapRef.current = hasStrap;
    }, [hasStrap, setPrimary]),
  );

  const watchStatus = hrSourceIdleReadiness({
    source: 'watch',
    watchAvailability,
    watchHealthAccess,
    hrConnected,
  });
  const strapStatus = bleDeviceStatus({
    hasSavedDevice: hasStrap,
    connected: hrConnected,
    reconnect: hrReconnectState,
  });

  return (
    <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={styles.safeArea}>
      <GlassScreenHeader title="Heart rate" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.subtitle}>Pick where heart rate comes from during a ride. Tap a source to select it.</Text>
        <View style={styles.list}>
          <GearCard
            icon="watch"
            name="Apple Watch"
            kind="Heart rate"
            status={watchStatus}
            selected={effectivePrimary === 'watch'}
            onSelectPress={() => void setPrimary('watch')}
            headerTestId="hr-tile-watch"
          />
          {watchStatus === 'unavailable' ? <Text style={styles.hint}>{WATCH_HR_UNAVAILABLE_HINT}</Text> : null}
          {savedHrSource ? (
            <GearCard
              icon="heart"
              name={savedHrSource.name}
              kind="Heart rate"
              status={strapStatus}
              selected={effectivePrimary === 'bluetooth'}
              onSelectPress={() => void setPrimary('bluetooth')}
              headerTestId="hr-tile-bluetooth"
            />
          ) : (
            <ActionButton
              scheme="noir"
              variant="secondary"
              label="Add Bluetooth HR"
              onPress={() => router.push('/onboarding-gear-setup?target=hr')}
            />
          )}
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <ActionButton scheme="noir" label="Done" fullWidth onPress={router.back} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: noir.bg },
  content: { paddingHorizontal: noirLayout.screenGutter, paddingTop: 6, paddingBottom: 16, gap: 16 },
  subtitle: { ...noirTypography.subtitle, marginHorizontal: 2 },
  list: { gap: 12 },
  hint: { color: noir.ink2, fontSize: 13.5, lineHeight: 20, marginHorizontal: 4 },
  footer: { paddingHorizontal: noirLayout.screenGutter, paddingBottom: 12 },
});
