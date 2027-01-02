import { StyleSheet, View } from 'react-native';

import type { WatchRideFailure } from '../../../services/watch/watchRideStart';
import { useWatchRideLinkStore } from '../../../store/watchRideLinkStore';
import { useWatchStartStore } from '../../../store/watchStartStore';
import { ActionButton } from '../../../ui/components/ActionButton';
import { Text } from '../../../ui/components/Text';
import { useIosAnnouncement } from '../../../ui/hooks/useIosAnnouncement';
import { noirTypography } from '../../../ui/theme';
import { cancelWatchStart, reconnectWatchDuringRide } from '../sessionController';

const WAKE_WATCH = 'Open OmniBike on Apple Watch. If it’s already open, tap the screen or raise your wrist to wake it.';
const WATCH_HEALTH_SETTINGS = 'On Apple Watch, open Settings › Health › Apps › OmniBikeWatch';
const HEALTH_SETUP = 'Finish Health setup in OmniBike on Apple Watch and turn on Heart Rate under Read Access.';
const WAITING_FOR_WATCH = `${WAKE_WATCH} The check will continue automatically.`;

// Keyed by the shared status vocabulary; statuses with no rider-facing message are absent.
const ACCESS_MESSAGES: Readonly<Partial<Record<WatchRideFailure, string>>> = {
  unavailable: 'Apple Watch is unavailable.',
  unreachable: `${WAKE_WATCH} Then try again.`,
  permissions: HEALTH_SETUP,
  'setting-up': HEALTH_SETUP,
  'setup-pending': 'Return to the Health screen on Apple Watch, or reopen OmniBike.',
  'workout-denied': `${WATCH_HEALTH_SETTINGS} and allow Workouts.`,
  'health-unknown': 'Couldn’t check Health access. Reopen OmniBike on Apple Watch.',
  'no-heart-rate': `No heart rate from Apple Watch. Check the fit. ${WATCH_HEALTH_SETTINGS} and allow Heart Rate.`,
  unsupported: 'Update OmniBike on iPhone and Apple Watch.',
  expired: 'Open OmniBike on Apple Watch and try again.',
  busy: 'A Watch session is still open. Open OmniBike on Apple Watch and try again.',
  ending: 'The previous Watch session is ending. Try again shortly.',
  failed: 'Apple Watch couldn’t start measuring heart rate.',
  'workout-interrupted': 'Another workout stopped heart-rate measurement on Apple Watch.',
};

export function WatchReconnectNotice() {
  const start = useWatchStartStore((state) => state.start);
  const linkStatus = useWatchRideLinkStore((state) => state.link?.status);
  const reason = useWatchRideLinkStore((state) => state.link?.reason);
  const checking = start.kind === 'checking';
  const fallback = reason
    ? (ACCESS_MESSAGES[reason] ?? 'Watch connection lost.')
    : linkStatus === 'unconfirmed'
      ? 'Watch connection unconfirmed.'
      : 'Watch connection lost.';
  const detail = start.kind === 'failed' ? (ACCESS_MESSAGES[start.status] ?? fallback) : fallback;
  const checkingNote =
    start.kind === 'checking' && start.status === 'waiting-for-watch' ? WAITING_FOR_WATCH : 'Checking heart rate…';
  const note = checking ? checkingNote : detail;
  // Heart rate also takes a moment to return after a pause, so silence alone is not announced as a loss.
  const isLinkTrouble = linkStatus === 'lost' || linkStatus === 'unconfirmed';
  const isSilenceOnly = start.kind === 'idle' && !isLinkTrouble;
  const announcement = isSilenceOnly ? null : note;
  useIosAnnouncement(announcement);

  return (
    <View style={styles.group}>
      <Text accessibilityLiveRegion="polite" style={styles.note}>
        {note}
      </Text>
      <ActionButton
        label={checking ? 'Cancel check' : 'Reconnect Apple Watch'}
        onPress={checking ? cancelWatchStart : reconnectWatchDuringRide}
        variant="ghost"
        fullWidth
      />
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 7 },
  note: { ...noirTypography.subtitle, textAlign: 'center' },
});
