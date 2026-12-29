import { act, renderHook } from '@testing-library/react-native';
import { useFocusEffect } from 'expo-router';
import { getFinishedSessionsStartedBetween } from '../../../../services/db/trainingSessionRepository';
import { useWeekSummary } from '../useWeekSummary';

jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));
jest.mock('../../../../services/db/trainingSessionRepository', () => ({
  getFinishedSessionsStartedBetween: jest.fn(),
}));

describe('useWeekSummary', () => {
  test('only confirms an empty week when the read succeeds', async () => {
    const read = jest.mocked(getFinishedSessionsStartedBetween);
    read.mockReturnValueOnce([]).mockImplementationOnce(() => {
      throw new Error('Read failed');
    });
    const { result } = await renderHook(() => useWeekSummary());
    const runFocus = () => {
      const focus = jest.mocked(useFocusEffect).mock.calls[0]?.[0];
      const cleanup = focus?.();
      cleanup?.();
    };
    expect(result.current.isLoaded).toBe(false);
    await act(runFocus);
    expect(result.current).toMatchObject({ isLoaded: true, rideCount: 0 });
    await act(runFocus);
    expect(result.current.isLoaded).toBe(false);
  });
});
