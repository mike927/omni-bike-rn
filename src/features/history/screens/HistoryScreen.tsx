import { useRouter } from 'expo-router';
import { Alert, FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';

import { WorkoutHistoryListItem } from '../components/WorkoutHistoryListItem';
import { HistorySummaryStrip } from '../components/HistorySummaryStrip';
import { deriveHistorySummary } from '../historySummary';
import { useWorkoutHistory } from '../hooks/useWorkoutHistory';
import { buildTrainingSummaryRoute, SAVED_SESSION_TRAINING_SUMMARY_SOURCE } from '../../training/trainingSummaryRoute';
import { ActionButton } from '../../../ui/components/ActionButton';
import { useMainTabBottomPadding } from '../../../ui/hooks/useMainTabBottomPadding';
import { noir, noirLayout, noirTypography, noirSurface } from '../../../ui/theme';

const HISTORY_ROUTE = '/history';
const HOME_ROUTE = '/';

function ScreenHead() {
  return (
    <View style={styles.head}>
      <Text style={styles.title}>History</Text>
      <Text style={styles.subline}>Your completed rides.</Text>
    </View>
  );
}

export function HistoryScreen() {
  const paddingBottom = useMainTabBottomPadding();
  const router = useRouter();
  const { items, isLoading, hasLoadError, deleteWorkout, refresh } = useWorkoutHistory();

  const handlePressSession = (sessionId: string) => {
    router.push(buildTrainingSummaryRoute(sessionId, SAVED_SESSION_TRAINING_SUMMARY_SOURCE, HISTORY_ROUTE));
  };

  const handleDeleteSession = (sessionId: string) => {
    Alert.alert('Delete Workout?', 'Are you sure you want to delete this session? This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          const outcome = deleteWorkout(sessionId);
          if (outcome === 'uploading') {
            Alert.alert(
              'Upload In Progress',
              'This workout is still being uploaded. Delete it when the upload has finished.',
            );
          }
          if (outcome === 'failed') {
            Alert.alert('Couldn’t Delete Workout', 'Something went wrong deleting this session. Please try again.');
          }
        },
      },
    ]);
  };

  const summary = deriveHistorySummary(
    items.map((workout) => workout.session),
    new Date(),
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      {isLoading ? (
        <ScrollView
          contentContainerStyle={[styles.stateContent, { paddingBottom }]}
          showsVerticalScrollIndicator={false}>
          <ScreenHead />
          <View style={styles.stateCard}>
            <Text style={styles.stateBody}>Loading your saved sessions.</Text>
          </View>
        </ScrollView>
      ) : hasLoadError && items.length === 0 ? (
        <ScrollView
          contentContainerStyle={[styles.stateContent, { paddingBottom }]}
          showsVerticalScrollIndicator={false}>
          <ScreenHead />
          <View style={styles.stateCard}>
            <Text style={styles.stateTitle}>Could Not Load Workouts</Text>
            <Text style={styles.stateBody}>Something went wrong reading your saved sessions.</Text>
            <ActionButton variant="secondary" fullWidth label="Retry" icon="refresh-outline" onPress={refresh} />
          </View>
        </ScrollView>
      ) : items.length === 0 ? (
        <ScrollView
          contentContainerStyle={[styles.stateContent, { paddingBottom }]}
          showsVerticalScrollIndicator={false}>
          <ScreenHead />
          <View style={styles.stateCard}>
            <Text style={styles.stateTitle}>No Workouts Yet</Text>
            <Text style={styles.stateBody}>Your completed cycling sessions will appear here.</Text>
            <ActionButton
              variant="primary"
              fullWidth
              label="Start Training"
              icon="play-outline"
              onPress={() => router.replace(HOME_ROUTE)}
            />
          </View>
        </ScrollView>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(workout) => workout.session.id}
          ListHeaderComponent={
            <View>
              <ScreenHead />
              <HistorySummaryStrip summary={summary} />
              <View style={styles.sectionLabel}>
                <Text style={styles.sectionTitle}>Recent rides</Text>
              </View>
            </View>
          }
          renderItem={({ item: workout }) => (
            <WorkoutHistoryListItem
              session={workout.session}
              uploadedProviderIds={workout.uploadedProviderIds}
              onPress={() => handlePressSession(workout.session.id)}
              onDelete={() => handleDeleteSession(workout.session.id)}
            />
          )}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          contentContainerStyle={[styles.listContent, { paddingBottom }]}
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: noir.bg,
  },
  listContent: {
    paddingHorizontal: noirLayout.screenGutter,
    paddingTop: 8,
  },
  stateContent: {
    flexGrow: 1,
    paddingHorizontal: noirLayout.screenGutter,
    paddingTop: 8,
  },
  head: {
    paddingHorizontal: 4,
    paddingTop: 8,
    paddingBottom: 16,
  },
  title: noirTypography.title,
  subline: { ...noirTypography.subtitle, marginTop: 9, maxWidth: 320 },
  sectionLabel: {
    marginTop: 16,
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  sectionTitle: {
    color: noir.ink,
    fontSize: 14,
    fontWeight: '700',
  },
  separator: {
    height: 10,
  },
  stateCard: {
    ...noirSurface.panel,
    padding: 18,
    gap: 12,
  },
  stateTitle: {
    color: noir.ink,
    fontSize: 16,
    fontWeight: '800',
  },
  stateBody: {
    color: noir.ink2,
    fontSize: 14,
    lineHeight: 20,
  },
});
