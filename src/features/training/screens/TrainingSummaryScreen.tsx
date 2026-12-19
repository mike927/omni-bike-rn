import { GlassScreenHeader } from '../../../ui/components/GlassScreenHeader';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  POST_FINISH_TRAINING_SUMMARY_SOURCE,
  shouldShowSummaryHeaderBack,
  type TrainingSummarySource,
} from '../navigation/trainingSummaryRoute';
import { deleteSession, getSamplesBySessionId, getSessionById } from '../../../services/db/trainingSessionRepository';
import { getProviderUpload } from '../../../services/db/providerUploadRepository';
import { APPLE_HEALTH_PROVIDER_ID, STRAVA_PROVIDER_ID } from '../../../services/export/providerIds';
import {
  acknowledgeInterruptedUpload,
  resendInterruptedUpload,
  uploadSessionToProvider,
} from '../../../services/export/uploadOrchestrator';
import { useAppleHealthConnectionStore } from '../../../store/appleHealthConnectionStore';
import { useStravaConnectionStore } from '../../../store/stravaConnectionStore';
import type {
  PersistedProviderUpload,
  PersistedTrainingSample,
  PersistedTrainingSession,
} from '../../../types/sessionPersistence';
import { featureFlags } from '../../../config/featureFlags';
import { ActionButton } from '../../../ui/components/ActionButton';
import { noir, noirSurface } from '../../../ui/theme';
import { EffortStatTile } from '../components/EffortStatTile';
import { PowerTrend } from '../components/PowerTrend';
import { RideCompleteHero } from '../components/RideCompleteHero';
import { deriveSummaryView } from './summaryViewModel';
import { isAppleHealthSupported } from '../../../services/health/isAppleHealthSupported';

const HOME_ROUTE = '/';
const SETTINGS_ROUTE = '/(tabs)/settings';
const STRAVA_PROVIDER_LABEL = 'Strava';
const APPLE_HEALTH_PROVIDER_LABEL = 'Apple Health';

interface TrainingSummaryScreenProps {
  sessionId: string;
  source: TrainingSummarySource;
  returnTo: string | null;
}

function uploadButtonLabel(providerName: string, upload: PersistedProviderUpload | null, isUploading: boolean): string {
  if (isUploading || upload?.uploadState === 'uploading') return 'Uploading…';
  // An interrupted attempt is not a failure: the ride may already be there, so the
  // button invites a check rather than promising another send.
  if (upload?.uploadState === 'interrupted') return `Check ${providerName}`;
  if (upload?.uploadState === 'failed') return `Retry ${providerName}`;
  if (upload?.uploadState === 'uploaded') return `${providerName} ✓`;
  return providerName;
}

function uploadNotice(upload: PersistedProviderUpload | null, providerLabel: string): string | null {
  if (upload?.uploadState === 'interrupted') {
    // The interruption framing has to survive here even when a retry has failed and left its
    // reason on this same row: the remote outcome is still unknown, only the retry's own
    // failure is a known fact. Naming that reason still beats a caption that just repeats
    // "interrupted" with no clue why the retry did not get through.
    const retryFailure = upload.errorMessage ? ` The retry failed: ${upload.errorMessage}.` : '';
    return `${providerLabel} upload was interrupted.${retryFailure} Check ${providerLabel} before uploading this ride again.`;
  }
  if (upload?.uploadState !== 'failed') return null;
  return upload.errorMessage
    ? `${providerLabel} upload failed: ${upload.errorMessage}`
    : `${providerLabel} upload failed.`;
}

export function TrainingSummaryScreen({ sessionId, source, returnTo }: Readonly<TrainingSummaryScreenProps>) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [session, setSession] = useState<PersistedTrainingSession | null>(null);
  const [samples, setSamples] = useState<readonly PersistedTrainingSample[]>([]);
  const [providerUpload, setProviderUpload] = useState<PersistedProviderUpload | null>(null);
  const [appleHealthUpload, setAppleHealthUpload] = useState<PersistedProviderUpload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [isUploadingAppleHealth, setIsUploadingAppleHealth] = useState(false);
  const isPostFinishSource = source === POST_FINISH_TRAINING_SUMMARY_SOURCE;
  const appleHealthSupported = isAppleHealthSupported();
  const primaryActionLabel = isPostFinishSource ? 'Save' : 'Done';
  const exitRoute = returnTo ?? HOME_ROUTE;

  useEffect(() => {
    if (!sessionId) {
      setIsLoading(false);
      return;
    }

    try {
      const loaded = getSessionById(sessionId);
      setSession(loaded);
      setSamples(loaded ? getSamplesBySessionId(sessionId) : []);
      setProviderUpload(getProviderUpload(sessionId, STRAVA_PROVIDER_ID));
      setAppleHealthUpload(getProviderUpload(sessionId, APPLE_HEALTH_PROVIDER_ID));
    } catch (err: unknown) {
      // Degrade to the not-found state rather than white-screening the summary.
      console.error('[TrainingSummaryScreen] Failed to load session summary:', err);
      setSession(null);
      setSamples([]);
      setProviderUpload(null);
      setAppleHealthUpload(null);
    } finally {
      setIsLoading(false);
    }
  }, [sessionId]);

  const handleDiscard = () => {
    Alert.alert('Discard Workout', 'This workout will be permanently deleted. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          try {
            deleteSession(sessionId);
          } catch (err: unknown) {
            console.error('[TrainingSummaryScreen] Failed to delete session:', err);
          }
          router.replace(exitRoute);
        },
      },
    ]);
  };

  const handlePrimaryAction = () => {
    router.replace(exitRoute);
  };

  // The app cannot tell whether the provider already accepted a ride whose upload
  // was interrupted, and neither resending nor giving up is safe to decide on the
  // user's behalf. So the choice is theirs, with the provider named but never its
  // error text: the orchestrator hands over a provider-agnostic notice.
  const promptInterruptionDecision = (
    providerId: string,
    providerLabel: string,
    notice: string,
    refresh: () => void,
  ) => {
    Alert.alert('Upload Interrupted', `${notice} Open ${providerLabel} to check before uploading again.`, [
      { text: 'Not Now', style: 'cancel' },
      {
        text: 'Already There',
        onPress: () => {
          const result = acknowledgeInterruptedUpload(sessionId, providerId);
          refresh();
          // The answer can arrive after the attempt moved on (a resend already in
          // flight, say). Saying so beats a button that silently does nothing.
          if (!result.success) {
            Alert.alert('Upload Not Updated', result.errorMessage ?? 'This answer could not be recorded.');
          }
        },
      },
      {
        text: 'Upload Again',
        onPress: () => {
          void (async () => {
            const result = await resendInterruptedUpload(sessionId, providerId);
            refresh();

            if (!result.success) {
              Alert.alert(
                'Upload Failed',
                result.errorMessage ?? `This workout could not be uploaded to ${providerLabel}.`,
              );
              return;
            }

            // Settled while the prompt was open (stacked prompts), so nothing was sent.
            if (result.alreadyUploaded) {
              Alert.alert(
                'Already Uploaded',
                `This workout was already marked as uploaded to ${providerLabel}, so nothing was sent again.`,
              );
              return;
            }

            Alert.alert('Upload Complete', `This workout was uploaded to ${providerLabel}.`);
          })();
        },
      },
    ]);
  };

  const handleUploadToStrava = async () => {
    if (!useStravaConnectionStore.getState().connected) {
      Alert.alert('Strava Not Connected', 'Connect your Strava account in Settings to upload workouts.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Go to Settings', onPress: () => router.push(SETTINGS_ROUTE) },
      ]);
      return;
    }

    setIsUploading(true);

    try {
      const result = await uploadSessionToProvider(sessionId, STRAVA_PROVIDER_ID);
      const refreshStravaUpload = () => setProviderUpload(getProviderUpload(sessionId, STRAVA_PROVIDER_ID));
      refreshStravaUpload();

      if (result.needsInterruptionDecision) {
        promptInterruptionDecision(
          STRAVA_PROVIDER_ID,
          STRAVA_PROVIDER_LABEL,
          result.errorMessage ?? `The last ${STRAVA_PROVIDER_LABEL} upload was interrupted.`,
          refreshStravaUpload,
        );
        return;
      }

      if (!result.success) {
        Alert.alert(
          'Upload Failed',
          result.errorMessage ?? `This workout could not be uploaded to ${STRAVA_PROVIDER_LABEL}.`,
        );
        return;
      }

      Alert.alert(
        'Upload Complete',
        result.warningMessage
          ? `This workout was uploaded to ${STRAVA_PROVIDER_LABEL}. ${result.warningMessage}`
          : `This workout was uploaded to ${STRAVA_PROVIDER_LABEL}.`,
      );
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : `This workout could not be uploaded to ${STRAVA_PROVIDER_LABEL}.`;
      console.error('[TrainingSummaryScreen] Failed to upload workout:', err);
      setProviderUpload(getProviderUpload(sessionId, STRAVA_PROVIDER_ID));
      Alert.alert('Upload Failed', message);
    } finally {
      setIsUploading(false);
    }
  };

  const handleUploadToAppleHealth = async () => {
    if (!useAppleHealthConnectionStore.getState().connected) {
      Alert.alert('Apple Health Not Connected', 'Connect Apple Health in Settings to save workouts there.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Go to Settings', onPress: () => router.push(SETTINGS_ROUTE) },
      ]);
      return;
    }

    setIsUploadingAppleHealth(true);

    try {
      const result = await uploadSessionToProvider(sessionId, APPLE_HEALTH_PROVIDER_ID);
      const refreshAppleHealthUpload = () =>
        setAppleHealthUpload(getProviderUpload(sessionId, APPLE_HEALTH_PROVIDER_ID));
      refreshAppleHealthUpload();

      if (result.needsInterruptionDecision) {
        promptInterruptionDecision(
          APPLE_HEALTH_PROVIDER_ID,
          APPLE_HEALTH_PROVIDER_LABEL,
          result.errorMessage ?? `The last ${APPLE_HEALTH_PROVIDER_LABEL} upload was interrupted.`,
          refreshAppleHealthUpload,
        );
        return;
      }

      if (!result.success) {
        Alert.alert(
          'Upload Failed',
          result.errorMessage ?? `This workout could not be saved to ${APPLE_HEALTH_PROVIDER_LABEL}.`,
        );
        return;
      }

      Alert.alert(
        'Saved to Apple Health',
        result.warningMessage
          ? `This workout was saved to ${APPLE_HEALTH_PROVIDER_LABEL}. ${result.warningMessage}`
          : `This workout was saved to ${APPLE_HEALTH_PROVIDER_LABEL}.`,
      );
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : `This workout could not be saved to ${APPLE_HEALTH_PROVIDER_LABEL}.`;
      console.error('[TrainingSummaryScreen] Failed to save workout to Apple Health:', err);
      setAppleHealthUpload(getProviderUpload(sessionId, APPLE_HEALTH_PROVIDER_ID));
      Alert.alert('Upload Failed', message);
    } finally {
      setIsUploadingAppleHealth(false);
    }
  };

  // Hidden right after finishing a ride (force an explicit Save / Discard); shown when
  // viewing an already-saved workout so the chevron returns to where it was opened from.
  const showBack = shouldShowSummaryHeaderBack(source);
  const header = <GlassScreenHeader title="Summary" onBack={showBack ? () => router.replace(exitRoute) : undefined} />;

  if (isLoading) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
        {header}
        <View style={styles.placeholderWrap}>
          <View style={styles.placeholderCard}>
            <Text style={styles.bodyText}>Retrieving your workout…</Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (!session) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
        {header}
        <View style={styles.placeholderWrap}>
          <View style={styles.placeholderCard}>
            <Text style={styles.notFoundTitle}>Workout Not Found</Text>
            <Text style={styles.bodyText}>
              The requested workout could not be found. It may have been discarded or the session was not saved.
            </Text>
            <ActionButton label="Back Home" scheme="noir" fullWidth onPress={() => router.replace(HOME_ROUTE)} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const vm = deriveSummaryView({ session, samples });

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      {header}
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <RideCompleteHero hero={vm.hero} />

        <Text style={styles.sectionLabel}>Your Effort</Text>
        <View style={styles.statGrid}>
          {vm.effort.map((stat) => (
            <View key={stat.key} style={styles.statCell}>
              <EffortStatTile
                label={stat.label}
                value={stat.value}
                unit={stat.unit}
                peakLabel={stat.peakLabel}
                accent={stat.accent}
              />
            </View>
          ))}
        </View>

        {vm.powerTrend.length > 0 ? (
          <>
            <Text style={styles.sectionLabel}>Power Through The Ride</Text>
            <View style={styles.trendCard}>
              <Text style={styles.trendTitle}>Power</Text>
              <PowerTrend samples={vm.powerTrend} />
            </View>
          </>
        ) : null}

        <RideShareActions
          stravaUpload={providerUpload}
          isUploadingToStrava={isUploading}
          onUploadToStrava={handleUploadToStrava}
          appleHealthSupported={appleHealthSupported}
          appleHealthUpload={appleHealthUpload}
          isUploadingToAppleHealth={isUploadingAppleHealth}
          onUploadToAppleHealth={handleUploadToAppleHealth}
        />
        {vm.gearLabel ? <Text style={styles.gearCaption}>Recorded on {vm.gearLabel}</Text> : null}
      </ScrollView>

      <View style={[styles.actionBar, { paddingBottom: insets.bottom + 14 }]}>
        <View style={styles.actionRow}>
          <View style={styles.actionBtn}>
            <ActionButton scheme="noir" variant="danger" fullWidth label="Discard" onPress={handleDiscard} />
          </View>
          <View style={styles.actionBtn}>
            <ActionButton
              scheme="noir"
              variant="primary"
              fullWidth
              label={primaryActionLabel}
              onPress={handlePrimaryAction}
            />
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

interface RideShareActionsProps {
  readonly stravaUpload: PersistedProviderUpload | null;
  readonly isUploadingToStrava: boolean;
  readonly onUploadToStrava: () => Promise<void>;
  readonly appleHealthSupported: boolean;
  readonly appleHealthUpload: PersistedProviderUpload | null;
  readonly isUploadingToAppleHealth: boolean;
  readonly onUploadToAppleHealth: () => Promise<void>;
}

function RideShareActions({
  stravaUpload,
  isUploadingToStrava,
  onUploadToStrava,
  appleHealthSupported,
  appleHealthUpload,
  isUploadingToAppleHealth,
  onUploadToAppleHealth,
}: RideShareActionsProps) {
  const stravaEnabled = featureFlags.stravaIntegration;
  const stravaNotice = stravaEnabled ? uploadNotice(stravaUpload, STRAVA_PROVIDER_LABEL) : null;
  const appleNotice = uploadNotice(appleHealthUpload, APPLE_HEALTH_PROVIDER_LABEL);

  return (
    <>
      <Text style={styles.sectionLabel}>Share This Ride</Text>
      <View style={styles.shareRow}>
        <View style={styles.shareBtn}>
          <ActionButton
            scheme="noir"
            variant={stravaEnabled ? 'secondary' : 'ghost'}
            fullWidth
            label={
              stravaEnabled
                ? uploadButtonLabel(STRAVA_PROVIDER_LABEL, stravaUpload, isUploadingToStrava)
                : STRAVA_PROVIDER_LABEL
            }
            disabled={!stravaEnabled || isUploadingToStrava || stravaUpload?.uploadState === 'uploaded'}
            accessibilityHint={stravaEnabled ? undefined : 'Strava is currently unavailable.'}
            onPress={onUploadToStrava}
          />
        </View>
        {appleHealthSupported ? (
          <View style={styles.shareBtn}>
            <ActionButton
              scheme="noir"
              variant="secondary"
              fullWidth
              label={uploadButtonLabel(APPLE_HEALTH_PROVIDER_LABEL, appleHealthUpload, isUploadingToAppleHealth)}
              disabled={isUploadingToAppleHealth || appleHealthUpload?.uploadState === 'uploaded'}
              onPress={onUploadToAppleHealth}
            />
          </View>
        ) : null}
      </View>
      {stravaNotice ? <Text style={styles.failedCaption}>{stravaNotice}</Text> : null}
      {appleHealthSupported && appleNotice ? <Text style={styles.failedCaption}>{appleNotice}</Text> : null}
    </>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: noir.bg },
  content: { paddingHorizontal: 22, paddingTop: 6, paddingBottom: 24 },
  sectionLabel: {
    color: noir.ink,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 18,
    marginBottom: 10,
    marginLeft: 4,
  },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  statCell: { width: '48%', flexGrow: 1 },
  trendCard: {
    ...noirSurface.panel,
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 10,
  },
  trendTitle: { color: noir.ink, fontSize: 13, fontWeight: '700' },
  shareRow: { flexDirection: 'row', gap: 10 },
  shareBtn: { flex: 1 },
  failedCaption: { color: noir.dangerSoft, fontSize: 12.5, fontWeight: '600', marginTop: 10, marginLeft: 4 },
  gearCaption: { color: noir.ink3, fontSize: 12.5, fontWeight: '500', marginTop: 10, marginLeft: 4 },
  placeholderWrap: { flex: 1, paddingHorizontal: 22, paddingTop: 6 },
  placeholderCard: {
    ...noirSurface.panel,
    padding: 18,
    gap: 12,
  },
  notFoundTitle: { color: noir.ink, fontSize: 16, fontWeight: '800' },
  bodyText: { color: noir.ink2, fontSize: 14, lineHeight: 22 },
  actionBar: {
    paddingHorizontal: 22,
    paddingTop: 12,
    backgroundColor: noir.bg,
    borderTopWidth: 1,
    borderTopColor: noir.hairline,
  },
  actionRow: { flexDirection: 'row', gap: 10 },
  actionBtn: { flex: 1 },
});
