import { GlassScreenHeader } from '../../../ui/components/GlassScreenHeader';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useProviderBikeLinking } from '../hooks/useProviderBikeLinking';
import { PROVIDER_NAMES } from '../../../services/export/providerIds';
import { useSavedGear } from '../../gear/hooks/useSavedGear';
import { ActionButton } from '../../../ui/components/ActionButton';
import { noir, noirLayout, noirSurface, noirTint } from '../../../ui/theme';
import { AvailableProviderBikeList } from '../components/AvailableProviderBikeList';

const SETTINGS_ROUTE = '/(tabs)/settings';

/** Human provider name for the garage chip — identity only, no connection claim. */
function providerDisplayName(providerId: string): string {
  const knownNames: Readonly<Record<string, string>> = PROVIDER_NAMES;
  return knownNames[providerId] ?? providerId.charAt(0).toUpperCase() + providerId.slice(1);
}

function NoticeCard({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      {children}
    </View>
  );
}

interface ProviderGearLinkScreenProps {
  providerId: string;
}

export function ProviderGearLinkScreen({ providerId }: Readonly<ProviderGearLinkScreenProps>) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { savedBike } = useSavedGear();
  const {
    currentLink,
    availableGear,
    selectedGearId,
    potentialMatches,
    status,
    isLoading,
    isSaving,
    needsReconnect,
    errorMessage,
    selectGear,
    confirmSelection,
    clearLink,
    openProviderGearManagement,
  } = useProviderBikeLinking(providerId, savedBike);

  const potentialMatchIds = new Set(potentialMatches.map((gear) => gear.id));

  const openSettings = () => router.replace(SETTINGS_ROUTE);

  const handleConfirm = async () => {
    if (!selectedGearId) {
      Alert.alert('Link Failed', 'Choose a provider bike to link before continuing.');
      return;
    }

    const success = await confirmSelection();

    if (!success) {
      Alert.alert('Link Failed', 'Could not save the provider bike link. Please try again.');
      return;
    }

    openSettings();
  };

  const handleClear = async () => {
    const success = await clearLink();

    if (!success) {
      Alert.alert('Unlink Failed', 'Could not remove the provider bike link. Please try again.');
      return;
    }

    openSettings();
  };

  const handleOpenProviderGear = async () => {
    const isOpened = await openProviderGearManagement();

    if (!isOpened) {
      Alert.alert('Open Failed', 'Could not open Strava Gear. Please try again.');
    }
  };

  const header = <GlassScreenHeader title="Link Provider Bike" onBack={() => router.back()} />;

  if (!savedBike) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
        {header}
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={styles.intro}>Save a bike in Omni Bike before linking provider gear.</Text>
          <NoticeCard title="Bike Required">
            <Text style={styles.bodyText}>
              Set up your bike in My Gear first, then come back here to link it to the provider bike used for uploads.
            </Text>
            <ActionButton variant="secondary" fullWidth label="Back to Settings" onPress={openSettings} />
          </NoticeCard>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const showList = !needsReconnect && availableGear.length > 0;
  const showLoading = isLoading && !needsReconnect && availableGear.length === 0;
  const showNoGear = !needsReconnect && status === 'no_provider_gear' && !isLoading;
  const showError = Boolean(errorMessage) && !needsReconnect;
  const unlinkAction = currentLink ? (
    <View style={styles.actionBtn}>
      <ActionButton
        variant="danger"
        fullWidth
        label="Unlink"
        onPress={() => {
          void handleClear();
        }}
      />
    </View>
  ) : null;

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      {header}
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.intro}>Attach a provider bike to &quot;{savedBike.name}&quot; for future uploads.</Text>

        <View style={styles.garageHeader}>
          <View style={styles.providerChip}>
            <Ionicons name="link" size={13} color={noir.mintSoft} />
            <Text style={styles.providerChipLabel}>{providerDisplayName(providerId)}</Text>
          </View>
          <Text style={styles.contextLine}>
            Linking to · <Text style={styles.contextLineEmphasis}>{savedBike.name}</Text>
          </Text>
        </View>

        <NoticeCard title="Your Omni Bike">
          <Text style={styles.localBikeName}>{savedBike.name}</Text>
          {currentLink ? (
            <Text style={styles.bodyText}>
              {currentLink.stale
                ? `Previously linked to ${currentLink.providerGearName}, but that bike is no longer available.`
                : `Currently linked to ${currentLink.providerGearName}.`}
            </Text>
          ) : (
            <Text style={styles.bodyText}>No provider bike linked yet.</Text>
          )}
        </NoticeCard>

        {needsReconnect ? (
          <NoticeCard title="Reconnect Required">
            <Text style={styles.bodyText}>
              Reconnect Strava once to grant bike-list access, then return here to finish linking.
            </Text>
            <View style={styles.cardActionRow}>
              {unlinkAction}
              <View style={styles.cardActionBtn}>
                <ActionButton variant="secondary" fullWidth label="Back to Settings" onPress={openSettings} />
              </View>
            </View>
          </NoticeCard>
        ) : null}

        {showLoading ? (
          <NoticeCard title="Loading Provider Bikes">
            <ActivityIndicator color={noir.indigoSoft} />
          </NoticeCard>
        ) : null}

        {showNoGear ? (
          <NoticeCard title="No Provider Bikes Found">
            <Text style={styles.bodyText}>
              No bikes are defined in your provider account yet. Uploads can continue without gear, and you can create a
              bike in Strava anytime.
            </Text>
            <View style={styles.cardActionRow}>
              <View style={styles.cardActionBtn}>
                <ActionButton
                  variant="secondary"
                  fullWidth
                  label="Open Strava Gear"
                  onPress={() => void handleOpenProviderGear()}
                />
              </View>
              <View style={styles.cardActionBtn}>
                <ActionButton variant="ghost" fullWidth label="Skip for Now" onPress={openSettings} />
              </View>
            </View>
          </NoticeCard>
        ) : null}

        {showError ? (
          <NoticeCard title="Unable to Load Provider Bikes">
            <Text style={styles.bodyText}>{errorMessage}</Text>
            <ActionButton variant="secondary" fullWidth label="Back to Settings" onPress={openSettings} />
          </NoticeCard>
        ) : null}

        {showList ? (
          <AvailableProviderBikeList
            savedBikeName={savedBike.name}
            availableGear={availableGear}
            potentialMatchIds={potentialMatchIds}
            selectedGearId={selectedGearId}
            hasPotentialMatches={potentialMatches.length > 0}
            onSelect={selectGear}
          />
        ) : null}

        {needsReconnect ? null : (
          <ActionButton
            variant="ghost"
            icon="open-outline"
            fullWidth
            label="Don't see your bike? Open Strava Gear"
            onPress={() => void handleOpenProviderGear()}
          />
        )}
      </ScrollView>

      {needsReconnect ? null : (
        <View style={[styles.actionBar, { paddingBottom: insets.bottom + 14 }]}>
          <View style={styles.actionRow}>
            {unlinkAction}
            <View style={styles.actionBtn}>
              <ActionButton
                variant="primary"
                fullWidth
                label={isLoading || isSaving ? 'Working...' : 'Link Bike'}
                disabled={isLoading || isSaving || !selectedGearId}
                onPress={() => {
                  void handleConfirm();
                }}
              />
            </View>
          </View>
          <View style={styles.skip}>
            <ActionButton variant="ghost" size="sm" fullWidth label="Skip for Now" onPress={openSettings} />
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: noir.bg },
  content: { paddingHorizontal: noirLayout.screenGutter, paddingTop: 6, paddingBottom: 24 },
  intro: {
    color: noir.ink2,
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 16,
    marginLeft: 4,
  },
  garageHeader: { gap: 9, marginBottom: 16, marginLeft: 4 },
  providerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingVertical: 6,
    paddingLeft: 9,
    paddingRight: 12,
    borderRadius: noirLayout.pillRadius,
    backgroundColor: noirTint.mint,
  },
  providerChipLabel: { color: noir.mintSoft, fontSize: 12.5, fontWeight: '700' },
  contextLine: { color: noir.ink3, fontSize: 13, fontWeight: '500' },
  contextLineEmphasis: { color: noir.ink, fontWeight: '700' },
  card: {
    ...noirSurface.panel,
    padding: 18,
    gap: 12,
    marginBottom: 14,
  },
  cardTitle: { color: noir.ink, fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
  localBikeName: { color: noir.ink, fontSize: 18, fontWeight: '700' },
  bodyText: { color: noir.ink2, fontSize: 14, lineHeight: 22 },
  cardActionRow: { flexDirection: 'row', gap: 10 },
  cardActionBtn: { flex: 1 },
  actionBar: {
    paddingHorizontal: noirLayout.screenGutter,
    paddingTop: 12,
    backgroundColor: noir.bg,
    borderTopWidth: 1,
    borderTopColor: noir.hairline,
  },
  actionRow: { flexDirection: 'row', gap: 10 },
  actionBtn: { flex: 1 },
  skip: { marginTop: 8 },
});
