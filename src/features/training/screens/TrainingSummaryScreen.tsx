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
} from '../trainingSummaryRoute';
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
import { noir, noirLayout, noirSurface } from '../../../ui/theme';
import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import { deriveChartScale } from '../chartScale';
import { MetricHeadline } from '../../../ui/components/MetricHeadline';
import { MetricPlot } from '../components/MetricPlot';
import { SecondaryMetricsGrid } from '../components/SecondaryMetricsGrid';
import { ShareRows } from '../components/ShareRows';
import type { ShareRowItem } from '../components/ShareRows.types';
import { deriveShareRow, deriveSummaryView } from './trainingSummaryViewModel';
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

function uploadNotice(upload: PersistedProviderUpload | null, providerLabel: string): string | null {
  if (upload?.uploadState === 'interrupted') {
    // The interruption framing has to survive here even when a retry has failed and left its
    // reason on this same row: the remote outcome is still unknown, only the retry's own
    // failure is a known fact. Naming that reason still beats a caption that just repeats
    // "interrupted" with no clue why the retry did not get through.
    const retryFailure = upload.errorMessage ? ` The retry failed: ${upload.errorMessage}.` : '';
    return `${providerLabel} upload was interrupted.${retryFailure} Check ${providerLabel} before uploading this ride again.`;
  }
  if (upload?.uploadState !== 'failed') {
    return null;
  }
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
    } catch (error: unknown) {
      // Degrade to the not-found state rather than white-screening the summary.
      console.error('[TrainingSummaryScreen] Failed to load session summary:', error);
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
          } catch (error: unknown) {
            console.error('[TrainingSummaryScreen] Failed to delete session:', error);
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
          const acknowledgement = acknowledgeInterruptedUpload(sessionId, providerId);
          refresh();
          // The answer can arrive after the attempt moved on (a resend already in
          // flight, say). Saying so beats a button that silently does nothing.
          if (!acknowledgement.success) {
            Alert.alert('Upload Not Updated', acknowledgement.errorMessage ?? 'This answer could not be recorded.');
          }
        },
      },
      {
        text: 'Upload Again',
        onPress: () => {
          void (async () => {
            const upload = await resendInterruptedUpload(sessionId, providerId);
            refresh();

            if (!upload.success) {
              Alert.alert(
                'Upload Failed',
                upload.errorMessage ?? `This workout could not be uploaded to ${providerLabel}.`,
              );
              return;
            }

            // Settled while the prompt was open (stacked prompts), so nothing was sent.
            if (upload.alreadyUploaded) {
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
      const upload = await uploadSessionToProvider(sessionId, STRAVA_PROVIDER_ID);
      const refreshStravaUpload = () => setProviderUpload(getProviderUpload(sessionId, STRAVA_PROVIDER_ID));
      refreshStravaUpload();

      if (upload.needsInterruptionDecision) {
        promptInterruptionDecision(
          STRAVA_PROVIDER_ID,
          STRAVA_PROVIDER_LABEL,
          upload.errorMessage ?? `The last ${STRAVA_PROVIDER_LABEL} upload was interrupted.`,
          refreshStravaUpload,
        );
        return;
      }

      if (!upload.success) {
        Alert.alert(
          'Upload Failed',
          upload.errorMessage ?? `This workout could not be uploaded to ${STRAVA_PROVIDER_LABEL}.`,
        );
        return;
      }

      Alert.alert(
        'Upload Complete',
        upload.warningMessage
          ? `This workout was uploaded to ${STRAVA_PROVIDER_LABEL}. ${upload.warningMessage}`
          : `This workout was uploaded to ${STRAVA_PROVIDER_LABEL}.`,
      );
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : `This workout could not be uploaded to ${STRAVA_PROVIDER_LABEL}.`;
      console.error('[TrainingSummaryScreen] Failed to upload workout:', error);
      setProviderUpload(getProviderUpload(sessionId, STRAVA_PROVIDER_ID));
      Alert.alert('Upload Failed', message);
    } finally {
      setIsUploading(false);
    }
  };

  // `Check` on a row stored as `uploading`: read the row again first. If the attempt has since
  // settled (uploaded, failed, interrupted), only show that, so a failed attempt is never
  // resent without an explicit Retry; an attempt still marked `uploading` goes to the
  // orchestrator, which reports it in progress or turns an orphan into `interrupted`.
  const checkStoredUpload = (
    providerId: string,
    setUpload: (upload: PersistedProviderUpload | null) => void,
    upload: () => Promise<void>,
  ) => {
    const fresh = getProviderUpload(sessionId, providerId);
    setUpload(fresh);
    if (fresh?.uploadState === 'uploading') {
      void upload();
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
      const upload = await uploadSessionToProvider(sessionId, APPLE_HEALTH_PROVIDER_ID);
      const refreshAppleHealthUpload = () =>
        setAppleHealthUpload(getProviderUpload(sessionId, APPLE_HEALTH_PROVIDER_ID));
      refreshAppleHealthUpload();

      if (upload.needsInterruptionDecision) {
        promptInterruptionDecision(
          APPLE_HEALTH_PROVIDER_ID,
          APPLE_HEALTH_PROVIDER_LABEL,
          upload.errorMessage ?? `The last ${APPLE_HEALTH_PROVIDER_LABEL} upload was interrupted.`,
          refreshAppleHealthUpload,
        );
        return;
      }

      if (!upload.success) {
        Alert.alert(
          'Upload Failed',
          upload.errorMessage ?? `This workout could not be saved to ${APPLE_HEALTH_PROVIDER_LABEL}.`,
        );
        return;
      }

      Alert.alert(
        'Saved to Apple Health',
        upload.warningMessage
          ? `This workout was saved to ${APPLE_HEALTH_PROVIDER_LABEL}. ${upload.warningMessage}`
          : `This workout was saved to ${APPLE_HEALTH_PROVIDER_LABEL}.`,
      );
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : `This workout could not be saved to ${APPLE_HEALTH_PROVIDER_LABEL}.`;
      console.error('[TrainingSummaryScreen] Failed to save workout to Apple Health:', error);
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
            <ActionButton label="Back Home" fullWidth onPress={() => router.replace(HOME_ROUTE)} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const summaryView = deriveSummaryView({ session, samples });
  const powerAverageLabel = summaryView.effort.find((stat) => stat.key === 'power')?.value ?? '--';

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      {header}
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View
          accessible
          accessibilityLabel={`Ride complete, ${summaryView.hero.distance} kilometres, ${summaryView.hero.dateLabel}`}>
          <MetricHeadline
            icon="checkmark-circle-outline"
            label="Ride complete"
            caption={summaryView.hero.dateLabel}
            value={summaryView.hero.distance}
            unit={summaryView.hero.distanceUnit}
          />
        </View>
        <SecondaryMetricsGrid
          metrics={[
            { key: 'time', label: 'Time', value: summaryView.hero.elapsed, unit: '' },
            { key: 'energy', label: 'Energy', value: summaryView.hero.energy, unit: 'kcal' },
          ]}
        />

        {summaryView.powerTrend.length > 0 ? (
          <View style={styles.trend}>
            <MetricHeadline
              icon="flash-outline"
              label="Power through the ride"
              caption={`Avg ${powerAverageLabel} W`}
            />
            <MetricPlot
              samples={summaryView.powerTrend}
              scale={deriveChartScale(
                'power',
                summaryView.powerTrend.filter((watts) => watts !== null),
              )}
              timeLabels={['Start', summaryView.hero.movingLabel]}
              reference={summaryView.powerAverage}
            />
          </View>
        ) : null}

        <Text style={styles.sectionLabel}>Your effort</Text>
        <SecondaryMetricsGrid
          metrics={summaryView.effort.map((stat) => ({
            key: stat.key,
            label: stat.label,
            value: stat.value,
            unit: stat.unit,
            detail: stat.peakLabel ? `Max ${stat.peakLabel}` : undefined,
          }))}
        />

        <RideShareActions
          stravaUpload={providerUpload}
          isUploadingToStrava={isUploading}
          onUploadToStrava={
            providerUpload?.uploadState === 'uploading'
              ? () => checkStoredUpload(STRAVA_PROVIDER_ID, setProviderUpload, handleUploadToStrava)
              : handleUploadToStrava
          }
          appleHealthSupported={appleHealthSupported}
          appleHealthUpload={appleHealthUpload}
          isUploadingToAppleHealth={isUploadingAppleHealth}
          onUploadToAppleHealth={
            appleHealthUpload?.uploadState === 'uploading'
              ? () => checkStoredUpload(APPLE_HEALTH_PROVIDER_ID, setAppleHealthUpload, handleUploadToAppleHealth)
              : handleUploadToAppleHealth
          }
        />
        {summaryView.gearLabel ? <Text style={styles.gearCaption}>Recorded on {summaryView.gearLabel}</Text> : null}
      </ScrollView>

      <View style={[styles.actionBar, { paddingBottom: insets.bottom + 14 }]}>
        <View style={styles.actionRow}>
          <View style={styles.actionBtn}>
            <ActionButton variant="danger" fullWidth label="Discard" onPress={handleDiscard} />
          </View>
          <View style={styles.actionBtn}>
            <ActionButton variant="primary" fullWidth label={primaryActionLabel} onPress={handlePrimaryAction} />
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

interface RideShareActionsProps {
  readonly stravaUpload: PersistedProviderUpload | null;
  readonly isUploadingToStrava: boolean;
  readonly onUploadToStrava: () => void | Promise<void>;
  readonly appleHealthSupported: boolean;
  readonly appleHealthUpload: PersistedProviderUpload | null;
  readonly isUploadingToAppleHealth: boolean;
  readonly onUploadToAppleHealth: () => void | Promise<void>;
}

/** Synced rides lit in mint, the rest in chart ink (brand colours are never used). */
function providerIconColor(upload: PersistedProviderUpload | null): string {
  return upload?.uploadState === 'uploaded' ? noir.mintSoft : noir.chartInk;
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

  const rows: ShareRowItem[] = [
    {
      key: 'strava',
      name: STRAVA_PROVIDER_LABEL,
      icon: <FontAwesome5 name="strava" size={17} color={providerIconColor(stravaUpload)} />,
      view: deriveShareRow({
        providerLabel: STRAVA_PROVIDER_LABEL,
        upload: stravaUpload,
        isUploading: isUploadingToStrava,
        available: stravaEnabled,
      }),
      onPress: onUploadToStrava,
    },
  ];
  if (appleHealthSupported) {
    rows.push({
      key: 'apple-health',
      name: APPLE_HEALTH_PROVIDER_LABEL,
      icon: <Ionicons name="heart-outline" size={18} color={providerIconColor(appleHealthUpload)} />,
      view: deriveShareRow({
        providerLabel: APPLE_HEALTH_PROVIDER_LABEL,
        upload: appleHealthUpload,
        isUploading: isUploadingToAppleHealth,
        available: true,
      }),
      onPress: onUploadToAppleHealth,
    });
  }

  return (
    <>
      <Text style={styles.sectionLabel}>Share this ride</Text>
      <ShareRows rows={rows} />
      {stravaNotice ? <Text style={styles.failedCaption}>{stravaNotice}</Text> : null}
      {appleHealthSupported && appleNotice ? <Text style={styles.failedCaption}>{appleNotice}</Text> : null}
    </>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: noir.bg },
  content: { paddingHorizontal: noirLayout.screenGutter, paddingTop: 6, paddingBottom: 24, gap: 12 },
  sectionLabel: {
    color: noir.ink,
    fontSize: 15,
    fontWeight: '700',
    marginTop: 10,
    marginLeft: 4,
  },
  trend: { gap: 8, marginTop: 6 },
  failedCaption: { color: noir.dangerSoft, fontSize: 12.5, fontWeight: '600', marginLeft: 4 },
  gearCaption: { color: noir.ink3, fontSize: 12.5, fontWeight: '500', textAlign: 'center' },
  placeholderWrap: { flex: 1, paddingHorizontal: 22, paddingTop: 6 },
  placeholderCard: {
    ...noirSurface.panel,
    padding: 18,
    gap: 12,
  },
  notFoundTitle: { color: noir.ink, fontSize: 16, fontWeight: '800' },
  bodyText: { color: noir.ink2, fontSize: 14, lineHeight: 22 },
  actionBar: {
    paddingHorizontal: noirLayout.screenGutter,
    paddingTop: 8,
    backgroundColor: noir.bg,
  },
  actionRow: { flexDirection: 'row', gap: 10 },
  actionBtn: { flex: 1 },
});
