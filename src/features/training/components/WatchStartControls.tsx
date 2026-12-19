import { StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';
import { ActionButton } from '../../../ui/components/ActionButton';
import { noirTypography } from '../../../ui/theme';
import { cancelWatchStart, reconnectWatchDuringRide, useWatchStartState } from '../sessionController';
import { useWatchRideLink, type WatchRideFailure } from '../../../services/watch/watchRideStart';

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

interface WatchStartControlsProps {
  readonly bikeConnected: boolean;
  readonly onStart: () => void;
  readonly resuming: boolean;
  readonly onFinish?: () => void | Promise<void>;
}

export function WatchReconnectNotice() {
  const start = useWatchStartState((state) => state.start);
  const linkStatus = useWatchRideLink((state) => state.link?.status);
  const reason = useWatchRideLink((state) => state.link?.reason);
  const checking = start.kind === 'checking';
  const fallback = reason
    ? (ACCESS_MESSAGES[reason] ?? 'Watch connection lost.')
    : linkStatus === 'unconfirmed'
      ? 'Watch connection unconfirmed.'
      : 'Watch connection lost.';
  const detail = start.kind === 'failed' ? (ACCESS_MESSAGES[start.status] ?? fallback) : fallback;
  return (
    <View style={styles.group}>
      <Text accessibilityLiveRegion="polite" style={styles.note}>
        {checking ? (start.status === 'waiting-for-watch' ? WAITING_FOR_WATCH : 'Checking heart rate…') : detail}
      </Text>
      <ActionButton
        label={checking ? 'Cancel check' : 'Reconnect Apple Watch'}
        onPress={checking ? cancelWatchStart : reconnectWatchDuringRide}
        variant="ghost"
        scheme="noir"
        fullWidth
      />
    </View>
  );
}

/**
 * The one Start for a Watch ride. The controller waits a bounded time for Watch
 * heart rate and starts the ride either way, so there is no source choice and no
 * pre-ride note: anything the rider must fix shows in the ride itself.
 */
export function WatchStartControls({ bikeConnected, onStart, resuming, onFinish }: WatchStartControlsProps) {
  const checking = useWatchStartState((state) => state.start.kind === 'checking');
  const verb = resuming ? 'Resum' : 'Start';
  // The busy button keeps full strength and animates its dots: the wait is progress, not a block.
  const title = checking ? `${verb}ing` : resuming ? 'Resume' : 'Start';

  return (
    <View style={styles.group}>
      <ActionButton
        label={title}
        onPress={onStart}
        icon="play-outline"
        variant="primary"
        scheme="noir"
        disabled={!bikeConnected}
        busy={checking}
        fullWidth
      />
      {onFinish ? <ActionButton label="Finish" onPress={onFinish} variant="danger" scheme="noir" fullWidth /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 7 },
  note: { ...noirTypography.subtitle, textAlign: 'center' },
});
