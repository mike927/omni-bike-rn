import { fireEvent, render } from '@testing-library/react-native';

import { useWatchStartStore } from '../../../../store/watchStartStore';
import { WatchStartControls } from '../WatchStartControls';

afterEach(() => {
  useWatchStartStore.setState({ start: { kind: 'idle' } });
});

it('offers a single Start with no heart-rate choice or notes', async () => {
  const onStart = jest.fn();

  const { getByText, queryByText } = await render(
    <WatchStartControls bikeConnected onStart={onStart} resuming={false} />,
  );

  await fireEvent.press(getByText('Start'));
  expect(onStart).toHaveBeenCalledTimes(1);
  expect(queryByText(/without heart rate/i)).toBeNull();
  expect(queryByText(/Apple Watch/i)).toBeNull();
});

it('shows the start in progress while the Watch is checked', async () => {
  useWatchStartStore.setState({ start: { kind: 'checking', origin: 'phone', status: 'waiting-for-watch' } });

  const { getByRole, getByTestId, queryByText } = await render(
    <WatchStartControls bikeConnected onStart={jest.fn()} resuming={false} />,
  );

  expect(getByRole('button', { name: 'Starting', busy: true })).toBeDisabled();
  expect(getByTestId('action-button-busy-dots', { includeHiddenElements: true })).toBeTruthy();
  expect(queryByText(/Cancel/i)).toBeNull();
});

it('reads Resuming while a restored ride waits for the Watch', async () => {
  useWatchStartStore.setState({ start: { kind: 'checking', origin: 'phone', status: 'waiting-for-watch' } });

  const { getByRole } = await render(<WatchStartControls bikeConnected onStart={jest.fn()} resuming />);

  expect(getByRole('button', { name: 'Resuming', busy: true })).toBeDisabled();
});
