import { render } from '@testing-library/react-native';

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
});
