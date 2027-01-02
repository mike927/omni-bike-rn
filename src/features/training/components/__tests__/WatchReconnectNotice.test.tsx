import { act, render } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { useWatchRideLinkStore, type WatchRideLink } from '../../../../store/watchRideLinkStore';
import { useWatchStartStore } from '../../../../store/watchStartStore';
import { WatchReconnectNotice } from '../WatchReconnectNotice';

const ACTIVE_LINK: WatchRideLink = { attemptId: 'attempt-1', rideId: 'ride-1', status: 'active' };

afterEach(() => {
  useWatchStartStore.setState({ start: { kind: 'idle' } });
  useWatchRideLinkStore.setState({ link: null });
});

describe('WatchReconnectNotice', () => {
  test('says where to fix access when the Watch gives no heart rate during the ride', async () => {
    useWatchStartStore.setState({ start: { kind: 'failed', origin: 'phone', status: 'no-heart-rate' } });

    const { getByText } = await render(<WatchReconnectNotice />);

    expect(getByText(/No heart rate from Apple Watch/)).toBeVisible();
    expect(getByText(/Settings › Health › Apps › OmniBikeWatch/)).toBeVisible();
    expect(getByText('Reconnect Apple Watch')).toBeVisible();
  });

  test('tells VoiceOver each new state when the rider reconnects', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => {});

    useWatchRideLinkStore.setState({ link: { ...ACTIVE_LINK, status: 'lost' } });
    await render(<WatchReconnectNotice />);
    expect(announce).toHaveBeenLastCalledWith('Watch connection lost.', { queue: true });

    await act(() => useWatchStartStore.setState({ start: { kind: 'checking', origin: 'phone', status: 'checking' } }));
    expect(announce).toHaveBeenLastCalledWith('Checking heart rate…', { queue: true });
  });

  test('tells a silent Watch apart from a lost connection', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => {});
    useWatchRideLinkStore.setState({ link: ACTIVE_LINK });

    const { getByText } = await render(<WatchReconnectNotice />);
    expect(getByText('No heart rate signal from Apple Watch.')).toBeVisible();
    expect(announce).toHaveBeenLastCalledWith('No heart rate signal from Apple Watch.', { queue: true });

    await act(() => useWatchRideLinkStore.setState({ link: { ...ACTIVE_LINK, status: 'lost' } }));
    expect(getByText('Watch connection lost.')).toBeVisible();
    expect(announce).toHaveBeenLastCalledWith('Watch connection lost.', { queue: true });
  });
});
