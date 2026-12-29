import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { RidePreviewScreen } from '../RidePreviewScreen';

jest.mock('react-native-reanimated', () => ({ useReducedMotion: jest.fn(() => false) }));

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ canGoBack: () => true, back: mockBack }),
}));

describe('RidePreviewScreen', () => {
  beforeEach(() => {
    mockBack.mockClear();
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  test('freezes the sample clock and lets the visitor explore metrics when paused', async () => {
    await render(<RidePreviewScreen />);
    await act(() => jest.advanceTimersByTime(2000));
    await fireEvent.press(screen.getByText('Pause'));
    await act(() => jest.advanceTimersByTime(3000));
    expect(screen.getByText('00:01:32')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: 'Cadence' }));
    expect(screen.getByRole('tab', { name: 'Cadence', selected: true })).toBeTruthy();
    await fireEvent.press(screen.getByText('Resume'));
    await act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByText('00:01:33')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Go back'));
    expect(mockBack).toHaveBeenCalled();
  });

  test('shows a read-only summary and offers replay when the 30 seconds finish', async () => {
    await render(<RidePreviewScreen />);
    await act(() => jest.advanceTimersByTime(30000));
    expect(screen.getByText('Sample ride')).toBeTruthy();
    expect(screen.getByText('Avg power')).toBeTruthy();
    expect(screen.getByText('Max 272 W')).toBeTruthy();
    expect(screen.queryByText(/Save|Share this ride|Upload|Discard/)).toBeNull();
    await fireEvent.press(screen.getByText('Replay'));
    expect(screen.getByText('00:01:30')).toBeTruthy();
  });

  test('starts paused and can skip to the full ride when Reduce Motion is on', async () => {
    jest.mocked(useReducedMotion).mockReturnValueOnce(true);
    await render(<RidePreviewScreen />);
    await act(() => jest.advanceTimersByTime(31000));
    expect(screen.getByText('00:01:30')).toBeTruthy();
    expect(screen.getByText('Resume')).toBeTruthy();
    await fireEvent.press(screen.getByText('Summary'));
    expect(screen.getByText('00:02:00')).toBeTruthy();
    await fireEvent.press(screen.getByText('Done'));
    expect(mockBack).toHaveBeenCalled();
  });
});
