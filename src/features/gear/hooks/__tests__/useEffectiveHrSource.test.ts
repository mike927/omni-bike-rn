import { renderHook } from '@testing-library/react-native';

import { useDeviceConnectionStore } from '../../../../store/deviceConnectionStore';
import { useHrSourceStore } from '../../../../store/hrSourceStore';
import { useTrainingSessionStore } from '../../../../store/trainingSessionStore';
import { useEffectiveHrSource } from '../useEffectiveHrSource';

afterEach(() => {
  useDeviceConnectionStore.setState({ activeHrSource: null });
  useHrSourceStore.setState({ primary: null });
  useTrainingSessionStore.setState({ withoutHeartRate: false });
});

describe('useEffectiveHrSource', () => {
  test('returns the session source when the rider prefers another', async () => {
    useDeviceConnectionStore.setState({ activeHrSource: 'bluetooth' });
    useHrSourceStore.setState({ primary: 'watch' });

    const { result } = await renderHook(() => useEffectiveHrSource());

    expect(result.current).toBe('bluetooth');
  });

  test('returns null when the ride goes on without heart rate', async () => {
    useDeviceConnectionStore.setState({ activeHrSource: 'bluetooth' });
    useTrainingSessionStore.setState({ withoutHeartRate: true });

    const { result } = await renderHook(() => useEffectiveHrSource());

    expect(result.current).toBeNull();
  });
});
