import { GlassScreenHeader } from '../../../ui/components/GlassScreenHeader';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';

import { featureFlags } from '../../../config/featureFlags';
import { ActionButton } from '../../../ui/components/ActionButton';
import { noir, noirLayout, noirSurface } from '../../../ui/theme';
import { loadProfileFromAppleHealth } from '../../../services/health/appleHealthAdapter';
import { loadProfileFromStrava } from '../../../services/strava/stravaProfileService';
import { useAppleHealthConnectionStore } from '../../../store/appleHealthConnectionStore';
import { useStravaConnectionStore } from '../../../store/stravaConnectionStore';
import { useUserProfileStore } from '../../../store/userProfileStore';
import { AthleteHeroCard } from '../components/AthleteHeroCard';
import { DraftField } from '../components/DraftField';
import { ProfileFieldRow } from '../components/ProfileFieldRow';
import { ProviderSyncFeedback } from '../components/ProviderSyncFeedback';
import { SegmentedChoice } from '../components/SegmentedChoice';
import {
  SEX_LABELS,
  deriveProfileView,
  deriveSyncSetupHelp,
  isProfileEmpty,
  parseIsoDate,
  parsePositiveNumber,
  PROFILE_SOURCE_LABELS,
  type ProfileSyncSource,
  type ProfileSyncStatus,
} from './userProfileViewModel';
import { isAppleHealthSupported } from '../../../services/health/isAppleHealthSupported';

const PROFILE_SYNC_LOADERS = {
  'apple-health': loadProfileFromAppleHealth,
  strava: loadProfileFromStrava,
};

const DATE_INPUT_PROPS = {
  keyboardType: 'numbers-and-punctuation',
  placeholder: 'yyyy-mm-dd',
  autoCapitalize: 'none',
  autoCorrect: false,
} as const;

export function UserProfileScreen() {
  const router = useRouter();
  const profile = useUserProfileStore((state) => state.profile);
  const persistManualValue = useUserProfileStore((state) => state.persistManualValue);
  const applyProviderSync = useUserProfileStore((state) => state.applyProviderSync);
  const appleHealthConnected = useAppleHealthConnectionStore((state) => state.connected);
  const stravaConnected = useStravaConnectionStore((state) => state.connected);

  const [syncStatus, setSyncStatus] = useState<ProfileSyncStatus>({ kind: 'idle' });
  const appleHealthSupported = isAppleHealthSupported();
  const stravaEnabled = featureFlags.stravaIntegration;
  const syncInFlight = useRef(false);
  const syncingSource = syncStatus.kind === 'syncing' ? syncStatus.source : null;
  const canSyncAppleHealth = appleHealthSupported && appleHealthConnected;
  const canSyncStrava = stravaEnabled && stravaConnected;
  const canSyncProfile = canSyncAppleHealth || canSyncStrava;
  const availableSources: ProfileSyncSource[] = [];
  if (appleHealthSupported) {
    availableSources.push('apple-health');
  }
  if (stravaEnabled) {
    availableSources.push('strava');
  }

  const handleSync = async (source: ProfileSyncSource) => {
    const canSync = source === 'apple-health' ? canSyncAppleHealth : canSyncStrava;
    if (!canSync || syncInFlight.current) {
      return;
    }

    syncInFlight.current = true;
    setSyncStatus({ kind: 'syncing', source });
    try {
      const partial = await PROFILE_SYNC_LOADERS[source]();
      await applyProviderSync(source, partial);
      setSyncStatus({
        kind: 'success',
        source,
        fieldCount: Object.keys(partial).length,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : `${PROFILE_SOURCE_LABELS[source]} sync failed.`;
      setSyncStatus({ kind: 'error', source, message });
    } finally {
      syncInFlight.current = false;
    }
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <GlassScreenHeader title="User Profile" onBack={() => router.back()} />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag">
          <Text style={styles.intro}>Used for accurate calorie estimation when training without an Apple Watch.</Text>

          <AthleteHeroCard profileView={deriveProfileView(profile, Date.now())} />

          <Text style={styles.sectionLabel}>Sync from a provider</Text>
          <View style={styles.card}>
            {canSyncProfile ? (
              <Text style={styles.helperText}>
                Tap a provider to overwrite your profile fields with the latest values. Fields the provider doesn&apos;t
                return are left untouched.
              </Text>
            ) : (
              <Text style={styles.helperText}>{deriveSyncSetupHelp(availableSources)}</Text>
            )}
            <View style={styles.syncButtonRow}>
              {appleHealthSupported ? (
                <ActionButton
                  label="Sync from Apple Health"
                  variant="secondary"
                  disabled={!canSyncAppleHealth || syncingSource === 'strava'}
                  busy={syncingSource === 'apple-health'}
                  onPress={() => handleSync('apple-health')}
                />
              ) : null}
              <ActionButton
                label="Sync from Strava"
                variant={stravaEnabled ? 'secondary' : 'ghost'}
                disabled={!canSyncStrava || syncingSource === 'apple-health'}
                busy={syncingSource === 'strava'}
                accessibilityHint={stravaEnabled ? undefined : 'Strava is currently unavailable.'}
                onPress={() => handleSync('strava')}
              />
            </View>
            <ProviderSyncFeedback status={syncStatus} reserveSpace={canSyncProfile} />
          </View>

          <Text style={styles.sectionLabel}>Personal</Text>
          <View style={styles.card}>
            <ProfileFieldRow
              label="Sex"
              source={profile.sources.sex}
              canClear={profile.sex !== null}
              onClear={() => void persistManualValue('sex', null)}>
              <SegmentedChoice
                label="Sex"
                options={['male', 'female'] as const}
                getLabel={(sex) => SEX_LABELS[sex]}
                value={profile.sex}
                onChange={(value) => void persistManualValue('sex', value)}
              />
            </ProfileFieldRow>

            <View style={styles.divider} />

            <ProfileFieldRow
              label="Date of Birth"
              source={profile.sources.dateOfBirth}
              canClear={profile.dateOfBirth !== null}
              onClear={() => void persistManualValue('dateOfBirth', null)}>
              <DraftField
                label="Date of Birth"
                value={profile.dateOfBirth}
                parse={parseIsoDate}
                invalidMessage="Use the date format yyyy-mm-dd."
                inputProps={DATE_INPUT_PROPS}
                onCommit={(value) => void persistManualValue('dateOfBirth', value)}
              />
            </ProfileFieldRow>

            <View style={styles.divider} />

            <ProfileFieldRow
              label="Weight"
              source={profile.sources.weightKg}
              canClear={profile.weightKg !== null}
              onClear={() => void persistManualValue('weightKg', null)}>
              <DraftField
                label="Weight"
                value={profile.weightKg}
                suffix="kg"
                parse={parsePositiveNumber}
                invalidMessage="Enter a valid weight in kg."
                inputProps={{ keyboardType: 'decimal-pad', placeholder: 'e.g. 75' }}
                onCommit={(value) => void persistManualValue('weightKg', value)}
              />
            </ProfileFieldRow>

            <View style={styles.divider} />

            <ProfileFieldRow
              label="Height"
              source={profile.sources.heightCm}
              canClear={profile.heightCm !== null}
              onClear={() => void persistManualValue('heightCm', null)}>
              <DraftField
                label="Height"
                value={profile.heightCm}
                suffix="cm"
                parse={parsePositiveNumber}
                invalidMessage="Enter a valid height in cm."
                inputProps={{ keyboardType: 'decimal-pad', placeholder: 'e.g. 178' }}
                onCommit={(value) => void persistManualValue('heightCm', value)}
              />
            </ProfileFieldRow>
          </View>

          <Text style={styles.sectionLabel}>How this is used</Text>
          <View style={styles.card}>
            <Text style={styles.helperText}>
              With a Bluetooth heart-rate strap and no Apple Watch, the app uses Sex, Date of Birth, and Weight to
              compute calories from your heart rate (the Keytel formula) — meaningfully more accurate than power-based
              estimation. Height enables the Mifflin–St Jeor basal fallback for the Apple Health Resting calorie figure.
            </Text>
            <Text style={styles.helperText}>
              Manual edits stay until you tap Clear or trigger a Sync from a provider — providers always win when you
              ask for them, but they only overwrite fields they actually return.
            </Text>
            {isProfileEmpty(profile) ? null : (
              <ActionButton
                label="Clear All Fields"
                variant="danger"
                onPress={async () => {
                  await persistManualValue('sex', null);
                  await persistManualValue('dateOfBirth', null);
                  await persistManualValue('weightKg', null);
                  await persistManualValue('heightCm', null);
                }}
              />
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: noir.bg },
  flex: { flex: 1 },
  content: { paddingHorizontal: noirLayout.screenGutter, paddingTop: 6, paddingBottom: 32 },
  intro: {
    color: noir.ink2,
    fontSize: 13.5,
    lineHeight: 20,
    marginBottom: 16,
    marginHorizontal: 4,
  },
  sectionLabel: {
    color: noir.ink,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 18,
    marginBottom: 10,
    marginLeft: 4,
  },
  card: {
    ...noirSurface.panel,
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 14,
  },
  divider: {
    height: 1,
    backgroundColor: noir.hairline,
  },
  helperText: {
    color: noir.ink2,
    fontSize: 13,
    lineHeight: 20,
  },
  syncButtonRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
});
