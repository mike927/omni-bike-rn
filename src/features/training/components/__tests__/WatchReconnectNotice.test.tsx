import { act, render } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { useWatchStartStore } from '../../../../store/watchStartStore';
import { WatchReconnectNotice } from '../WatchReconnectNotice';

afterEach(() => {
  useWatchStartStore.setState({ start: { kind: 'idle' } });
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
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});

    await render(<WatchReconnectNotice />);
    expect(announce).toHaveBeenLastCalledWith('Watch connection lost.');

    await act(() => useWatchStartStore.setState({ start: { kind: 'checking', origin: 'phone', status: 'checking' } }));
    expect(announce).toHaveBeenLastCalledWith('Checking heart rate…');
  });
});
