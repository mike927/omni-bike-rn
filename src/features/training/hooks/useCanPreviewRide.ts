import { useTrainingSessionStore } from '../../../store/trainingSessionStore';
import { useWatchStartStore } from '../../../store/watchStartStore';
import { TrainingPhase } from '../../../types/training';

export function useCanPreviewRide(): boolean {
  const phase = useTrainingSessionStore((state) => state.phase);
  const hasPendingStart = useWatchStartStore((state) => state.start.kind !== 'idle');
  return phase === TrainingPhase.Idle && !hasPendingStart;
}
