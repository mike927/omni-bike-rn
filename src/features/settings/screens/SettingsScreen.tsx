import { useRouter } from 'expo-router';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FontAwesome5, Ionicons } from '@expo/vector-icons';

import { useSavedGear } from '../../gear/hooks/useSavedGear';
import { useAutoReconnect } from '../../gear/hooks/useAutoReconnect';
import { bleDeviceStatus } from '../../../types/deviceStatus';
import { useProviderBikeLinking } from '../../integrations/hooks/useProviderBikeLinking';
import { useDeviceConnection } from '../../training/hooks/useDeviceConnection';
import { useAppleHealthConnection } from '../../integrations/hooks/useAppleHealthConnection';
import { useStravaConnection } from '../../integrations/hooks/useStravaConnection';
import { useWatchHrControls } from '../../gear/hooks/useWatchHrControls';
import { useUserProfileStore } from '../../../store/userProfileStore';
import { ActionButton } from '../../../ui/components/ActionButton';
import { AddGearTile } from '../../../ui/components/AddGearTile';
import { featureFlags } from '../../../config/featureFlags';
import { useMainTabBottomPadding } from '../../../ui/navigation/tabBarLayout';
import { noir, noirLayout } from '../../../ui/theme';
import type { SavedDevice } from '../../../types/gear';
import type { UserProfile } from '../../../types/userProfile';
import type { HrSource } from '../../../services/hr/hrSource';
import { hrSourceName, hrSourceIdleReadiness } from '../../../services/hr/hrStatus';
import { useWatchRideLink } from '../../../services/watch/watchRideStart';
import { SettingsHeader } from '../components/SettingsHeader';
import { SectionLabel, Eyebrow } from '../components/SectionLabel';
import { GearCard } from '../components/GearCard';
import { SwipeableGearRow } from '../components/SwipeableGearRow';
import { ProfileCard } from '../components/ProfileCard';
import { IntegrationRow } from '../components/IntegrationRow';
import { LinkedBikeBlock } from '../components/LinkedBikeBlock';
import { isAppleHealthSupported } from '../../../services/health/isAppleHealthSupported';
import type { AppleHealthIntegration } from '../../../services/health/appleHealthWriteAccess';
import { Text } from '../../../ui/components/Text';

const HR_ICON = { bluetooth: 'heart', watch: 'watch' } as const;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function summarizeProfile(profile: UserProfile): string {
  const parts: string[] = [];
  if (profile.sex !== null) {
    parts.push(profile.sex === 'male' ? 'Male' : 'Female');
  }
  if (profile.dateOfBirth !== null) {
    parts.push(`DOB ${profile.dateOfBirth}`);
  }
  if (profile.weightKg !== null) {
    parts.push(`${Math.round(profile.weightKg)} kg`);
  }
  if (profile.heightCm !== null) {
    parts.push(`${Math.round(profile.heightCm)} cm`);
  }
  if (parts.length === 0) {
    return 'Not set';
  }
  return parts.join(' · ');
}

// ---------------------------------------------------------------------------
// SettingsScreen
// ---------------------------------------------------------------------------

export function SettingsScreen() {
  const paddingBottom = useMainTabBottomPadding();
  const router = useRouter();
  const userProfile = useUserProfileStore((s) => s.profile);
  const { bikeConnected, hrConnected, watchAvailability } = useDeviceConnection();
  const watchHealthAccess = useWatchRideLink((state) => state.access);
  const { bikeReconnectState, hrReconnectState, retryBike, retryHr } = useAutoReconnect();
  const { effectivePrimary, setPrimary, availableSources } = useWatchHrControls();
  const { savedBike, savedHrSource, forgetBike, forgetHr } = useSavedGear();
  const {
    integration: appleHealth,
    isLoading: appleHealthLoading,
    connect: connectAppleHealth,
    disconnect: disconnectAppleHealth,
  } = useAppleHealthConnection();
  const appleHealthSupported = isAppleHealthSupported();

  const handleAppleHealthConnect = async () => {
    const result = await connectAppleHealth();
    if (!result.success) {
      Alert.alert('Connection Failed', result.errorMessage ?? 'Could not connect to Apple Health.');
    } else if (result.recoveryMessage) {
      Alert.alert('Apple Health Access', result.recoveryMessage);
    }
  };

  const handleAppleHealthDisconnect = async () => {
    Alert.alert(
      'Disconnect Apple Health',
      'Remove the Apple Health connection? Your iPhone still controls write access in Settings → Privacy & Security → Health.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Disconnect',
          style: 'destructive',
          onPress: () => {
            void disconnectAppleHealth()
              .then((result) => {
                if (!result.success) {
                  Alert.alert('Disconnect Failed', result.errorMessage ?? 'Could not disconnect Apple Health.');
                }
              })
              .catch((error: unknown) => {
                console.error('[SettingsScreen] Apple Health disconnect failed', error);
                Alert.alert('Disconnect Failed', 'An unexpected error occurred.');
              });
          },
        },
      ],
    );
  };

  function renderHrSources() {
    return availableSources.map((source: HrSource) => {
      const isStrap = source === 'bluetooth';
      const name = hrSourceName(source, savedHrSource?.name ?? null);
      const status = hrSourceIdleReadiness({
        source,
        watchAvailability,
        watchHealthAccess,
        hrConnected,
      });
      const selected = effectivePrimary === source;

      // The saved Bluetooth strap is the only removable HR source — swipe it for
      // Replace/Forget, Connect inline. The Apple Watch source is a selection-only
      // plain card.
      if (isStrap) {
        return (
          <SwipeableGearRow
            key={source}
            icon={HR_ICON[source]}
            name={name}
            kind="Heart rate"
            status={status}
            selected={selected}
            onSelectPress={() => void setPrimary(source)}
            bodyTestId={`hr-tile-${source}`}
            connect={
              savedHrSource !== null && !hrConnected
                ? {
                    label: hrReconnectState === 'connecting' ? 'Connecting...' : 'Connect',
                    onPress: () => {
                      retryHr();
                    },
                    disabled: hrReconnectState === 'connecting',
                  }
                : null
            }
            onReplace={() => router.push('/gear-setup?target=hr')}
            onForget={() => void forgetHr()}
          />
        );
      }

      return (
        <GearCard
          key={source}
          icon={HR_ICON[source]}
          name={name}
          kind="Heart rate"
          status={status}
          selected={selected}
          onSelectPress={() => void setPrimary(source)}
          headerTestId={`hr-tile-${source}`}
        />
      );
    });
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom }]} showsVerticalScrollIndicator={false}>
        <SettingsHeader title="Settings" subtitle="Manage your saved gear and active connections." />

        <SectionLabel title="My Gear" />

        <Eyebrow>Smart Bike</Eyebrow>
        {savedBike ? (
          <SwipeableGearRow
            icon="bicycle"
            name={savedBike.name}
            kind="Smart trainer"
            status={bleDeviceStatus({
              hasSavedDevice: true,
              connected: bikeConnected,
              reconnect: bikeReconnectState,
            })}
            bodyTestId="bike-tile-header"
            connect={
              bikeConnected
                ? null
                : {
                    label: bikeReconnectState === 'connecting' ? 'Connecting...' : 'Connect',
                    onPress: () => {
                      retryBike();
                    },
                    disabled: bikeReconnectState === 'connecting',
                  }
            }
            onReplace={() => router.push('/gear-setup?target=bike')}
            onForget={() => void forgetBike()}
          />
        ) : (
          <AddGearTile
            scheme="noir"
            label="Set Up Smart Bike"
            onPress={() => router.push('/gear-setup?target=bike')}
            testID="bike-setup-cta"
          />
        )}

        <Eyebrow>Heart Rate Source</Eyebrow>
        <View style={styles.gearList}>{renderHrSources()}</View>
        {savedHrSource === null ? (
          <ActionButton
            label="Add Bluetooth HR"
            onPress={() => router.push('/gear-setup?target=hr')}
            variant="secondary"
            scheme="noir"
            fullWidth
          />
        ) : null}

        <View style={styles.divider} />

        <SectionLabel title="Personal" />
        <ProfileCard summary={summarizeProfile(userProfile)} onEdit={() => router.push('/user-profile')} />

        <SectionLabel title="Integrations" />
        <IntegrationsSection
          savedBike={savedBike}
          appleHealth={appleHealth}
          appleHealthLoading={appleHealthLoading}
          onAppleHealthConnect={() => void handleAppleHealthConnect()}
          onAppleHealthDisconnect={() => void handleAppleHealthDisconnect()}
          appleHealthSupported={appleHealthSupported}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------
// IntegrationsSection — Strava + Apple Health rows
// ---------------------------------------------------------------------------

interface IntegrationsSectionProps {
  readonly savedBike: SavedDevice | null;
  readonly appleHealth: AppleHealthIntegration;
  readonly appleHealthLoading: boolean;
  readonly onAppleHealthConnect: () => void;
  readonly onAppleHealthDisconnect: () => void;
  readonly appleHealthSupported: boolean;
}

function IntegrationsSection({
  savedBike,
  appleHealth,
  appleHealthLoading,
  onAppleHealthConnect,
  onAppleHealthDisconnect,
  appleHealthSupported,
}: IntegrationsSectionProps) {
  const disconnectButton = (
    <ActionButton
      label="Disconnect"
      variant="danger"
      scheme="noir"
      size="sm"
      disabled={appleHealthLoading}
      onPress={onAppleHealthDisconnect}
    />
  );
  const connectButton = (
    <ActionButton
      label={appleHealthLoading ? 'Connecting...' : 'Connect'}
      accessibilityLabel={appleHealthLoading ? 'Connecting to Apple Health' : 'Connect Apple Health'}
      variant="secondary"
      scheme="noir"
      size="sm"
      disabled={appleHealthLoading}
      onPress={onAppleHealthConnect}
    />
  );
  // Missing write access moves Disconnect below the hint; the row's action becomes the
  // fix, which asks iOS again and explains the Health app step when that is not enough.
  const fixButton = (
    <ActionButton
      label="Fix"
      accessibilityLabel="Fix Apple Health access"
      variant="secondary"
      scheme="noir"
      size="sm"
      disabled={appleHealthLoading}
      onPress={onAppleHealthConnect}
    />
  );
  const appleHealthStatusLabel = {
    notConnected: 'Not connected',
    connected: 'Connected',
    accessNeeded: 'Access needed',
  }[appleHealth.status];
  const appleHealthAction = {
    notConnected: connectButton,
    connected: disconnectButton,
    accessNeeded: fixButton,
  }[appleHealth.status];

  return (
    <>
      <StravaIntegration savedBike={savedBike} />

      {appleHealthSupported ? (
        <IntegrationRow
          icon={<Ionicons name="heart" size={22} color={noir.ink3} />}
          name="Apple Health"
          connected={appleHealth.status === 'connected'}
          needsAction={appleHealth.status === 'accessNeeded'}
          statusLabel={appleHealthStatusLabel}
          action={appleHealthAction}>
          {appleHealth.status === 'accessNeeded' ? (
            <View style={styles.integrationHintRow}>
              <Text style={styles.integrationHint}>{appleHealth.hint}</Text>
              {disconnectButton}
            </View>
          ) : null}
        </IntegrationRow>
      ) : null}
    </>
  );
}

function StravaIntegration({ savedBike }: { readonly savedBike: SavedDevice | null }) {
  const router = useRouter();
  const {
    isConnected: stravaConnected,
    athleteName,
    isLoading: stravaLoading,
    connect,
    disconnect,
  } = useStravaConnection();
  const stravaEnabled = featureFlags.stravaIntegration;

  const handleStravaConnect = async () => {
    if (!stravaEnabled) {
      return;
    }

    const result = await connect();
    if (!result.success) {
      Alert.alert('Connection Failed', result.errorMessage ?? 'Could not connect to Strava.');
      return;
    }

    if (savedBike) {
      router.push('/provider-gear-link?provider=strava');
    }
  };

  const handleStravaDisconnect = async () => {
    Alert.alert('Disconnect Strava', 'Remove your Strava connection? Existing uploads will not be affected.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Disconnect',
        style: 'destructive',
        onPress: () => {
          void disconnect()
            .then((result) => {
              if (!result.success) {
                Alert.alert('Disconnect Failed', result.errorMessage ?? 'Could not disconnect from Strava.');
              }
            })
            .catch((error: unknown) => {
              console.error('[SettingsScreen] Disconnect failed', error);
              Alert.alert('Disconnect Failed', 'An unexpected error occurred.');
            });
        },
      },
    ]);
  };

  const stravaStatusLabel = stravaConnected
    ? athleteName
      ? `Connected as ${athleteName}`
      : 'Connected'
    : 'Not connected';

  const stravaAction = stravaConnected ? (
    <ActionButton
      label="Disconnect"
      accessibilityLabel="Disconnect Strava"
      variant="danger"
      scheme="noir"
      size="sm"
      disabled={stravaLoading}
      onPress={handleStravaDisconnect}
    />
  ) : (
    <ActionButton
      label={stravaLoading ? 'Connecting...' : 'Connect'}
      accessibilityLabel={stravaLoading ? 'Connecting to Strava' : 'Connect Strava'}
      variant={stravaEnabled ? 'secondary' : 'ghost'}
      scheme="noir"
      size="sm"
      disabled={!stravaEnabled || stravaLoading}
      onPress={handleStravaConnect}
    />
  );

  return (
    <IntegrationRow
      icon={<FontAwesome5 name="strava" size={20} color={stravaEnabled ? '#FC4C02' : noir.ink3} />}
      name="Strava"
      brandDotColor={stravaEnabled ? '#fc4c02' : undefined}
      connected={stravaEnabled ? stravaConnected : false}
      statusLabel={stravaEnabled ? stravaStatusLabel : 'Unavailable'}
      unavailable={!stravaEnabled}
      action={stravaAction}>
      {stravaEnabled && stravaConnected ? <StravaLinkedBike savedBike={savedBike} /> : null}
    </IntegrationRow>
  );
}

function StravaLinkedBike({ savedBike }: { readonly savedBike: SavedDevice | null }) {
  const router = useRouter();
  const {
    currentLink,
    status: providerBikeStatus,
    needsReconnect: providerBikeNeedsReconnect,
    errorMessage: providerBikeErrorMessage,
    openProviderGearManagement,
  } = useProviderBikeLinking('strava', savedBike);

  return (
    <LinkedBikeBlock
      savedBikeName={savedBike?.name ?? null}
      currentLink={currentLink}
      status={providerBikeStatus}
      needsReconnect={providerBikeNeedsReconnect}
      errorMessage={providerBikeErrorMessage}
      onLink={() => router.push('/provider-gear-link?provider=strava')}
      onOpenProviderGear={() => void openProviderGearManagement()}
    />
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: noir.bg },
  content: {
    paddingHorizontal: noirLayout.screenGutter,
    paddingTop: 4,
    gap: 12,
  },
  divider: { height: 1, backgroundColor: noir.hairline, marginVertical: 4 },
  gearList: { gap: 10 },
  integrationHintRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  integrationHint: { flex: 1, color: noir.ink2, fontSize: 13, lineHeight: 18 },
});
