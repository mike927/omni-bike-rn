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
import { getSamplesBySessionId, getSessionById } from '../../../services/db/trainingSessionRepository';
import { deleteRide } from '../../../services/training/deleteRide';
import type {
  PersistedProviderUpload,
  PersistedTrainingSample,
  PersistedTrainingSession,
} from '../../../types/sessionPersistence';
import { featureFlags } from '../../../config/featureFlags';
import { ActionButton } from '../../../ui/components/ActionButton';
import { MISSING_READING } from '../../../ui/formatters';
import { noir, noirLayout, noirSurface } from '../../../ui/theme';
import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import { deriveChartScale } from '../chartScale';
import { MetricHeadline } from '../../../ui/components/MetricHeadline';
import { MetricPlot } from '../components/MetricPlot';
import { SecondaryMetricsGrid } from '../components/SecondaryMetricsGrid';
import { ShareRows } from '../components/ShareRows';
import type { ShareRowItem } from '../components/ShareRows.types';
import { deriveShareRow, deriveSummaryView, deriveUploadNotice } from './trainingSummaryViewModel';
import {
  APPLE_HEALTH_DESTINATION,
  STRAVA_DESTINATION,
  useProviderUpload,
  type ProviderUploadControls,
} from '../hooks/useProviderUpload';
import { APPLE_HEALTH_PROVIDER_ID, PROVIDER_NAMES, STRAVA_PROVIDER_ID } from '../../../services/export/providerIds';
import { isAppleHealthSupported } from '../../../services/health/isAppleHealthSupported';

const HOME_ROUTE = '/';

interface TrainingSummaryScreenProps {
  sessionId: string;
  source: TrainingSummarySource;
  returnTo: string | null;
}

export function TrainingSummaryScreen({ sessionId, source, returnTo }: Readonly<TrainingSummaryScreenProps>) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [session, setSession] = useState<PersistedTrainingSession | null>(null);
  const [samples, setSamples] = useState<readonly PersistedTrainingSample[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const strava = useProviderUpload(sessionId, STRAVA_DESTINATION);
  const appleHealth = useProviderUpload(sessionId, APPLE_HEALTH_DESTINATION);
  const { refresh: refreshStrava } = strava;
  const { refresh: refreshAppleHealth } = appleHealth;
  const isPostFinishSource = source === POST_FINISH_TRAINING_SUMMARY_SOURCE;
  const isSendingRide = strava.isUploading || appleHealth.isUploading;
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
      refreshStrava();
      refreshAppleHealth();
    } catch (error: unknown) {
      // Degrade to the not-found state rather than white-screening the summary.
      console.error('[TrainingSummaryScreen] Failed to load session summary:', error);
      setSession(null);
      setSamples([]);
    } finally {
      setIsLoading(false);
    }
  }, [sessionId, refreshStrava, refreshAppleHealth]);

  const handleDiscard = () => {
    Alert.alert('Discard Workout', 'This workout will be permanently deleted. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          try {
            // An upload started before this screen was reopened keeps running, and `isSendingRide` does not know it.
            if (deleteRide(sessionId) === 'uploading') {
              Alert.alert(
                'Upload In Progress',
                'This workout is still being uploaded. Discard it when the upload has finished.',
              );
              return;
            }
          } catch (error: unknown) {
            console.error('[TrainingSummaryScreen] Failed to delete session:', error);
            Alert.alert('Couldn’t Delete Workout', 'Something went wrong deleting this session. Please try again.');
            return;
          }
          router.replace(exitRoute);
        },
      },
    ]);
  };

  const handlePrimaryAction = () => {
    router.replace(exitRoute);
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
  const powerAverageLabel = summaryView.effort.find((stat) => stat.key === 'power')?.value ?? MISSING_READING;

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

        <RideShareActions strava={strava} appleHealth={isAppleHealthSupported() ? appleHealth : null} />
        {summaryView.gearLabel ? <Text style={styles.gearCaption}>Recorded on {summaryView.gearLabel}</Text> : null}
      </ScrollView>

      <View style={[styles.actionBar, { paddingBottom: insets.bottom + 14 }]}>
        <View style={styles.actionRow}>
          <View style={styles.actionBtn}>
            <ActionButton
              variant="danger"
              fullWidth
              label="Discard"
              disabled={isSendingRide}
              accessibilityHint={isSendingRide ? 'Available when the upload has finished' : undefined}
              onPress={handleDiscard}
            />
          </View>
          <View style={styles.actionBtn}>
            <ActionButton variant="primary" fullWidth label={primaryActionLabel} onPress={handlePrimaryAction} />
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

/** Synced rides lit in mint, the rest in chart ink (brand colours are never used). */
function providerIconColor(upload: PersistedProviderUpload | null): string {
  return upload?.uploadState === 'uploaded' ? noir.mintSoft : noir.chartInk;
}

interface RideShareActionsProps {
  readonly strava: ProviderUploadControls;
  readonly appleHealth: ProviderUploadControls | null;
}

function RideShareActions({ strava, appleHealth }: RideShareActionsProps) {
  const stravaEnabled = featureFlags.stravaIntegration;
  const stravaName = PROVIDER_NAMES[STRAVA_PROVIDER_ID];
  const appleHealthName = PROVIDER_NAMES[APPLE_HEALTH_PROVIDER_ID];
  const stravaNotice = stravaEnabled
    ? deriveUploadNotice({ providerLabel: stravaName, upload: strava.upload, isUploading: strava.isUploading })
    : null;
  const appleHealthNotice = appleHealth
    ? deriveUploadNotice({
        providerLabel: appleHealthName,
        upload: appleHealth.upload,
        isUploading: appleHealth.isUploading,
      })
    : null;

  const rows: ShareRowItem[] = [
    {
      key: 'strava',
      name: stravaName,
      icon: <FontAwesome5 name="strava" size={17} color={providerIconColor(strava.upload)} />,
      view: deriveShareRow({
        providerLabel: stravaName,
        upload: strava.upload,
        isUploading: strava.isUploading,
        available: stravaEnabled,
      }),
      onPress: strava.send,
    },
  ];
  if (appleHealth) {
    rows.push({
      key: 'apple-health',
      name: appleHealthName,
      icon: <Ionicons name="heart-outline" size={18} color={providerIconColor(appleHealth.upload)} />,
      view: deriveShareRow({
        providerLabel: appleHealthName,
        upload: appleHealth.upload,
        isUploading: appleHealth.isUploading,
        available: true,
      }),
      onPress: appleHealth.send,
    });
  }

  return (
    <>
      <Text style={styles.sectionLabel}>Share this ride</Text>
      <ShareRows rows={rows} />
      {stravaNotice ? <Text style={styles.failedCaption}>{stravaNotice}</Text> : null}
      {appleHealthNotice ? <Text style={styles.failedCaption}>{appleHealthNotice}</Text> : null}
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
  placeholderWrap: { flex: 1, paddingHorizontal: noirLayout.screenGutter, paddingTop: 6 },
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
