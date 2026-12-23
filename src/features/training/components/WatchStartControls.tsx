import { StyleSheet, View } from 'react-native';
import { ActionButton } from '../../../ui/components/ActionButton';
import { useWatchStartStore } from '../../../store/watchStartStore';

interface WatchStartControlsProps {
  readonly bikeConnected: boolean;
  readonly onStart: () => void;
  readonly resuming: boolean;
  readonly onFinish?: () => void | Promise<void>;
}

/**
 * The one Start for a Watch ride. The controller waits a bounded time for Watch
 * heart rate and starts the ride either way, so there is no source choice and no
 * pre-ride note: anything the rider must fix shows in the ride itself.
 */
export function WatchStartControls({ bikeConnected, onStart, resuming, onFinish }: WatchStartControlsProps) {
  const checking = useWatchStartStore((state) => state.start.kind === 'checking');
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
        disabled={!bikeConnected}
        busy={checking}
        fullWidth
      />
      {onFinish ? <ActionButton label="Finish" onPress={onFinish} variant="danger" fullWidth /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 7 },
});
