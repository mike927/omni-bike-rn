import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FontAwesome5, Ionicons } from '@expo/vector-icons';

import { useSavedGear } from '../../gear/hooks/useSavedGear';
import { useAutoReconnect } from '../../gear/hooks/useAutoReconnect';
import { bleDeviceStatus } from '../../../types/deviceStatus';
import { useProviderBikeLinking } from '../../integrations/hooks/useProviderBikeLinking';
import { useDeviceConnection } from '../../training/hooks/useDeviceConnection';
import { alertAppleHealthConnection } from '../../integrations/appleHealthAlerts';
import { useAppleHealthConnection } from '../../integrations/hooks/useAppleHealthConnection';
import { useStravaConnection } from '../../integrations/hooks/useStravaConnection';
import { useWatchHrControls } from '../../gear/hooks/useWatchHrControls';
import { useCanPreviewRide } from '../../training/hooks/useCanPreviewRide';
import { useUserProfileStore } from '../../../store/userProfileStore';
import { ActionButton } from '../../../ui/components/ActionButton';
import { AddGearTile } from '../components/AddGearTile';
import { featureFlags } from '../../../config/featureFlags';
import { useMainTabBottomPadding } from '../../../ui/hooks/useMainTabBottomPadding';
import { noir, noirLayout } from '../../../ui/theme';
import type { SavedDevice } from '../../../types/gear';
import type { HrSource } from '../../../services/hr/hrSource';
import { hrSourceName, watchIdleReadiness } from '../../../services/hr/hrStatus';
import { useWatchRideLinkStore } from '../../../store/watchRideLinkStore';
import { LanguageSelector } from '../components/LanguageSelector';
import { SettingsHeader } from '../components/SettingsHeader';
import { Eyebrow } from '../components/Eyebrow';
import { SectionLabel } from '../components/SectionLabel';
import { GearCard } from '../../../ui/components/GearCard';
import { SwipeableGearRow } from '../components/SwipeableGearRow';
import { ProfileCard } from '../components/ProfileCard';
import { IntegrationRow } from '../components/IntegrationRow';
import { LinkedBikeBlock } from '../components/LinkedBikeBlock';
import { isAppleHealthSupported } from '../../../services/health/isAppleHealthSupported';
import type { AppleHealthIntegration } from '../../../services/health/appleHealthWriteAccess';
import { Text } from '../../../ui/components/Text';
import { deriveProfileSummary } from './settingsViewModel';

const HR_ICON = { bluetooth: 'heart', watch: 'watch' } as const;

interface DisconnectPrompt {
  readonly title: string;
  readonly message: string;
  readonly failureMessage: string;
  readonly disconnect: () => Promise<{ success: boolean; errorMessage?: string }>;
}

function confirmDisconnect({ title, message, failureMessage, disconnect }: DisconnectPrompt): void {
  const runDisconnect = async () => {
    try {
      const disconnection = await disconnect();
      if (!disconnection.success) {
        Alert.alert('Disconnect Failed', disconnection.errorMessage ?? failureMessage);
      }
    } catch (error: unknown) {
      console.error(`[SettingsScreen] ${title} failed`, error);
      Alert.alert('Disconnect Failed', 'An unexpected error occurred.');
    }
  };

  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Disconnect', style: 'destructive', onPress: () => void runDisconnect() },
  ]);
}

async function forgetDevice(forget: () => Promise<void>): Promise<void> {
  try {
    await forget();
  } catch (error: unknown) {
    console.error('[SettingsScreen] Failed to forget the saved device:', error);
    Alert.alert('Couldn’t Forget Device', 'Forgetting this device failed. Please try again.');
  }
}

export function SettingsScreen() {
  const paddingBottom = useMainTabBottomPadding();
  const router = useRouter();
  const { t } = useTranslation();
  const canPreview = useCanPreviewRide();
  const userProfile = useUserProfileStore((state) => state.profile);
  const { bikeConnected, hrConnected, watchAvailability } = useDeviceConnection();
  const watchHealthAccess = useWatchRideLinkStore((state) => state.access);
  const { bikeReconnectState, hrReconnectState, retryBike, retryHr } = useAutoReconnect();
  const { effectivePrimary, persistPrimary, availableSources } = useWatchHrControls();
  const { savedBike, savedHrSource, forgetBike, forgetHr } = useSavedGear();
  const {
    integration: appleHealth,
    isLoading: appleHealthLoading,
    connect: connectAppleHealth,
    disconnect: disconnectAppleHealth,
  } = useAppleHealthConnection();
  const appleHealthSupported = isAppleHealthSupported();

  const handleAppleHealthConnect = async () => {
    alertAppleHealthConnection(await connectAppleHealth());
  };

  const handleAppleHealthDisconnect = () => {
    confirmDisconnect({
      title: 'Disconnect Apple Health',
      message:
        'Remove the Apple Health connection? Your iPhone still controls write access in Settings → Privacy & Security → Health.',
      failureMessage: 'Could not disconnect Apple Health.',
      disconnect: disconnectAppleHealth,
    });
  };

  function renderHrSources() {
    return availableSources.map((source: HrSource) => {
      const isStrap = source === 'bluetooth';
      const name = hrSourceName(source, savedHrSource?.name ?? null);
      const status = isStrap
        ? bleDeviceStatus({
            hasSavedDevice: savedHrSource !== null,
            connected: hrConnected,
            reconnect: hrReconnectState,
          })
        : watchIdleReadiness({ watchAvailability, watchHealthAccess });
      const tile = {
        icon: HR_ICON[source],
        name,
        kind: 'Heart rate',
        status,
        selected: effectivePrimary === source,
        onSelectPress: () => void persistPrimary(source),
        testID: `hr-tile-${source}`,
      };

      // The saved Bluetooth strap is the only removable HR source — swipe it for
      // Replace/Forget, Connect inline. The Apple Watch source is a selection-only
      // plain card.
      if (isStrap) {
        return (
          <SwipeableGearRow
            key={source}
            {...tile}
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
            onForget={() => void forgetDevice(forgetHr)}
          />
        );
      }

      return <GearCard key={source} {...tile} />;
    });
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom }]} showsVerticalScrollIndicator={false}>
        <SettingsHeader title={t('common.settings')} subtitle={t('settings.subtitle')} />

        <LanguageSelector />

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
            testID="bike-tile-header"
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
            onForget={() => void forgetDevice(forgetBike)}
          />
        ) : (
          <AddGearTile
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
            fullWidth
          />
        ) : null}

        <View style={styles.divider} />

        <SectionLabel title="Personal" />
        <ProfileCard summary={deriveProfileSummary(userProfile)} onEdit={() => router.push('/user-profile')} />

        <SectionLabel title="Integrations" />
        <IntegrationsSection
          savedBike={savedBike}
          appleHealth={appleHealth}
          appleHealthLoading={appleHealthLoading}
          onAppleHealthConnect={() => void handleAppleHealthConnect()}
          onAppleHealthDisconnect={handleAppleHealthDisconnect}
          appleHealthSupported={appleHealthSupported}
        />
        {canPreview ? (
          <ActionButton
            label={t('preview.settingsAction', { model: 'Zipro Rave' })}
            variant="ghost"
            icon="play-outline"
            fullWidth
            onPress={() => router.push('/ride-preview')}
          />
        ) : null}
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

    const connection = await connect();
    if (!connection.success) {
      Alert.alert('Connection Failed', connection.errorMessage ?? 'Could not connect to Strava.');
      return;
    }

    if (savedBike) {
      router.push('/provider-gear-link?provider=strava');
    }
  };

  const handleStravaDisconnect = () => {
    confirmDisconnect({
      title: 'Disconnect Strava',
      message: 'Remove your Strava connection? Existing uploads will not be affected.',
      failureMessage: 'Could not disconnect from Strava.',
      disconnect,
    });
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
      size="sm"
      disabled={stravaLoading}
      onPress={handleStravaDisconnect}
    />
  ) : (
    <ActionButton
      label={stravaLoading ? 'Connecting...' : 'Connect'}
      accessibilityLabel={stravaLoading ? 'Connecting to Strava' : 'Connect Strava'}
      variant={stravaEnabled ? 'secondary' : 'ghost'}
      size="sm"
      disabled={!stravaEnabled || stravaLoading}
      onPress={handleStravaConnect}
    />
  );

  return (
    <IntegrationRow
      icon={<FontAwesome5 name="strava" size={20} color={noir.ink3} />}
      name="Strava"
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

  const handleOpenProviderGear = async () => {
    const isOpened = await openProviderGearManagement();

    if (!isOpened) {
      Alert.alert('Open Failed', 'Could not open Strava Gear. Please try again.');
    }
  };

  return (
    <LinkedBikeBlock
      savedBikeName={savedBike?.name ?? null}
      currentLink={currentLink}
      status={providerBikeStatus}
      needsReconnect={providerBikeNeedsReconnect}
      errorMessage={providerBikeErrorMessage}
      onLink={() => router.push('/provider-gear-link?provider=strava')}
      onOpenProviderGear={() => void handleOpenProviderGear()}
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
