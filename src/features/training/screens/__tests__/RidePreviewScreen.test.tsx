import { LocaleProvider } from '../../../settings/components/LocaleProvider';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { useAppPreferencesStore } from '../../../../store/appPreferencesStore';
import { useTrainingSessionStore } from '../../../../store/trainingSessionStore';
import { useWatchStartStore } from '../../../../store/watchStartStore';
import { TrainingPhase } from '../../../../types/training';
import { RidePreviewScreen } from '../RidePreviewScreen';

const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockCanGoBack = jest.fn(() => true);
jest.mock('expo-router', () => ({
  useRouter: () => ({ canGoBack: mockCanGoBack, back: mockBack, replace: mockReplace }),
}));

describe('RidePreviewScreen', () => {
  beforeEach(() => {
    useAppPreferencesStore.setState({ onboardingCompleted: true });
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    mockBack.mockClear();
    jest.useFakeTimers();
  });
  afterEach(async () => {
    await cleanup();
    jest.restoreAllMocks();
    jest.useRealTimers();
    useAppPreferencesStore.setState({ onboardingCompleted: false });
    useTrainingSessionStore.getState().reset();
    useWatchStartStore.setState({ start: { kind: 'idle' } });
  });

  test('localizes metrics, announcements and replay when the rider prefers Polish', async () => {
    const announcePauseChange = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    const announceNotice = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
      .mockImplementation(() => {});
    await render(
      <LocaleProvider preferences={['pl-PL']}>
        <RidePreviewScreen />
      </LocaleProvider>,
    );
    expect(screen.getByLabelText('Wróć')).toBeTruthy();
    expect(screen.getByLabelText('Główny parametr')).toBeTruthy();
    expect(screen.getByText('00:01:30').props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true });
    expect(screen.getByText('Symulacja · Do końca 30 s')).toBeTruthy();
    expect(screen.getByText('Ostatnie 60 s')).toBeTruthy();
    await fireEvent.press(screen.getByText('Wstrzymaj'));
    expect(announcePauseChange).toHaveBeenCalledWith('Wstrzymano jazdę');
    for (const name of ['Tętno', 'Moc', 'Kadencja', 'Prędkość']) {
      await fireEvent.press(screen.getByRole('tab', { name }));
      expect(screen.getByRole('tab', { name, selected: true })).toBeTruthy();
    }
    expect(screen.getByText('29,7')).toBeTruthy();
    await fireEvent.press(screen.getByText('Wznów'));
    expect(announcePauseChange).toHaveBeenCalledWith('Wznowiono jazdę');
    await act(() => jest.advanceTimersByTime(30000));
    expect(screen.getByLabelText('Przykładowy przejazd, dystans 0,9 km, Zipro Rave')).toBeTruthy();
    expect(screen.getByText('Twój wysiłek')).toBeTruthy();
    expect(screen.getByText('Maks. 272 W')).toBeTruthy();
    expect(announceNotice).toHaveBeenCalledWith('Koniec demo. Niczego nie zapisano ani nie udostępniono.', {
      queue: true,
    });
    await fireEvent.press(screen.getByText('Powtórz'));
    await fireEvent.press(screen.getByText('Podsumowanie'));
    await fireEvent.press(screen.getByText('Gotowe'));
    expect(mockBack).toHaveBeenCalled();
  });

  test('keeps playback paused when an interruption ends and the language changes', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValueOnce(true);
    const view = await render(
      <LocaleProvider preferences={['pl']}>
        <RidePreviewScreen />
      </LocaleProvider>,
    );
    await act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByText('00:01:30')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: 'Prędkość' }));
    await fireEvent.press(screen.getByText('Wznów'));
    await act(() => jest.advanceTimersByTime(2000));
    await act(() => useWatchStartStore.setState({ start: { kind: 'trainer', origin: 'trainer' } }));
    expect(screen.getByText('Przejdź do treningu')).toBeTruthy();
    expect(screen.getByText('Demo jest niedostępne, gdy przejazd jest w toku.')).toBeTruthy();
    await act(() => useAppPreferencesStore.setState({ onboardingCompleted: false }));
    expect(screen.getByText('Wróć do konfiguracji')).toBeTruthy();
    await act(() => useWatchStartStore.setState({ start: { kind: 'idle' } }));
    expect(screen.getByText('Wznów')).toBeTruthy();
    await view.rerender(
      <LocaleProvider preferences={['en']}>
        <RidePreviewScreen />
      </LocaleProvider>,
    );
    expect(screen.getByRole('tab', { name: 'Speed', selected: true })).toBeTruthy();
    expect(screen.getByText('00:01:32')).toBeTruthy();
    expect(screen.getByText('Resume')).toBeTruthy();
    await fireEvent.press(screen.getByText('Summary'));
    expect(screen.getByText('0.9')).toBeTruthy();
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

  test('waits for the system setting before autoplay when the read is slow', async () => {
    const preference = Promise.withResolvers<boolean>();
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockReturnValueOnce(preference.promise);
    await render(<RidePreviewScreen />);
    await act(() => jest.advanceTimersByTime(5000));
    await act(() => preference.resolve(false));
    expect(screen.getByText('00:01:30')).toBeTruthy();
    await act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByText('00:01:31')).toBeTruthy();
  });

  test('pauses until the rider resumes when Reduce Motion turns on during playback', async () => {
    const subscribe = jest.spyOn(AccessibilityInfo, 'addEventListener');
    await render(<RidePreviewScreen />);
    const listener = subscribe.mock.calls.find(([event]) => event === 'reduceMotionChanged')?.[1];
    await act(() => listener?.(true));
    await act(() => jest.advanceTimersByTime(3000));
    expect(screen.getByText('00:01:30')).toBeTruthy();
    await fireEvent.press(screen.getByText('Resume'));
    await act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByText('00:01:31')).toBeTruthy();
  });

  test('offers manual playback when the system motion preference cannot be read', async () => {
    const error = new Error('Unavailable');
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockRejectedValueOnce(error);
    await render(<RidePreviewScreen />);
    await act(() => jest.advanceTimersByTime(3000));
    expect(screen.getByText('00:01:30')).toBeTruthy();
    await fireEvent.press(screen.getByText('Resume'));
    await act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByText('00:01:31')).toBeTruthy();
  });

  test('starts paused and can skip to the full ride when Reduce Motion is on', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValueOnce(true);
    await render(<RidePreviewScreen />);
    await act(() => jest.advanceTimersByTime(31000));
    expect(screen.getByText('00:01:30')).toBeTruthy();
    expect(screen.getByText('Resume')).toBeTruthy();
    await fireEvent.press(screen.getByText('Summary'));
    expect(screen.getByText('00:02:00')).toBeTruthy();
    await fireEvent.press(screen.getByText('Done'));
    expect(mockBack).toHaveBeenCalled();
  });

  test('announces the recap when playback finishes automatically', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => {});
    await render(<RidePreviewScreen />);
    const notice = screen.getByText('Simulated ride · 30 s left');
    await act(() => jest.advanceTimersByTime(30000));
    const message = 'Demo complete. Nothing saved or shared.';
    expect(screen.getByText(message)).toBe(notice);
    expect(announce).toHaveBeenCalledWith(message, { queue: true });
    expect(screen.getByText(message).props.accessibilityLiveRegion).toBe('polite');
  });

  test('announces the interruption once when a pending start becomes a ride', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => {});
    await render(<RidePreviewScreen />);
    await act(() => useWatchStartStore.setState({ start: { kind: 'trainer', origin: 'trainer' } }));
    await act(() => useTrainingSessionStore.getState().start());
    const message = 'The demo is unavailable while a ride is open.';
    expect(announce).toHaveBeenCalledWith(message, { queue: true });
    expect(announce).toHaveBeenCalledTimes(1);
    expect(screen.getByText(message).props.accessibilityLiveRegion).toBe('polite');
  });

  test('removes simulated controls when the connected bike starts a ride', async () => {
    await render(<RidePreviewScreen />);
    await act(() => useTrainingSessionStore.getState().start());
    expect(screen.queryByText('Pause')).toBeNull();
    await fireEvent.press(screen.getByText('Open Training'));
    expect(mockReplace).toHaveBeenCalledWith('/training');
    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Active);
  });

  test('keeps the selected metric and paused position after a trainer start is cancelled', async () => {
    await render(<RidePreviewScreen />);
    await act(() => jest.advanceTimersByTime(2000));
    await fireEvent.press(screen.getByText('Pause'));
    await fireEvent.press(screen.getByRole('tab', { name: 'Cadence' }));
    await act(() => useWatchStartStore.setState({ start: { kind: 'trainer', origin: 'trainer' } }));
    expect(screen.queryByText('Resume')).toBeNull();
    await act(() => jest.advanceTimersByTime(30000));
    await act(() => useWatchStartStore.setState({ start: { kind: 'idle' } }));
    expect(screen.getByText('00:01:32')).toBeTruthy();
    expect(screen.getByText('Resume')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Cadence', selected: true })).toBeTruthy();
  });

  test('withholds the demo when a trainer start needs attention', async () => {
    useWatchStartStore.setState({ start: { kind: 'trainer', origin: 'trainer' } });
    await render(<RidePreviewScreen />);
    expect(screen.getByText('Open Training')).toBeTruthy();
  });

  test('returns home when a direct preview link has no back stack', async () => {
    mockCanGoBack.mockReturnValueOnce(false);
    await render(<RidePreviewScreen />);
    await fireEvent.press(screen.getByLabelText('Go back'));
    expect(mockReplace).toHaveBeenCalledWith('/');
  });

  test('restores the recap when a trainer start is cancelled', async () => {
    await render(<RidePreviewScreen />);
    await fireEvent.press(screen.getByText('Summary'));
    await act(() => useWatchStartStore.setState({ start: { kind: 'trainer', origin: 'trainer' } }));
    expect(screen.queryByText('Sample ride')).toBeNull();
    await act(() => useWatchStartStore.setState({ start: { kind: 'idle' } }));
    expect(screen.getByText('Sample ride')).toBeTruthy();
  });

  test('returns to setup when a ride starts before onboarding finishes', async () => {
    useAppPreferencesStore.setState({ onboardingCompleted: false });
    useTrainingSessionStore.getState().start();
    await render(<RidePreviewScreen />);
    await fireEvent.press(screen.getByText('Return to setup'));
    expect(mockBack).toHaveBeenCalled();
  });
});
