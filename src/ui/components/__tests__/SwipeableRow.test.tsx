import { fireEvent, render } from '@testing-library/react-native';
import { Text } from 'react-native';

import { SwipeableRow } from '../SwipeableRow';

const forget = (onPress: () => void) =>
  ({ key: 'forget', label: 'Forget', icon: 'trash-outline', tone: 'danger', onPress }) as const;

it('renders its children', async () => {
  const { getByText } = await render(
    <SwipeableRow actions={[forget(() => {})]}>
      <Text>Rave</Text>
    </SwipeableRow>,
  );
  expect(getByText('Rave')).toBeTruthy();
});

it('exposes each action as a reachable button that fires its handler', async () => {
  const onForget = jest.fn();
  const { getByLabelText } = await render(
    <SwipeableRow actions={[forget(onForget)]}>
      <Text>Rave</Text>
    </SwipeableRow>,
  );
  await fireEvent.press(getByLabelText('Forget'));
  expect(onForget).toHaveBeenCalledTimes(1);
});

it('renders each swipe action as a separate rounded button', async () => {
  const { getByLabelText } = await render(
    <SwipeableRow
      actions={[
        { key: 'replace', label: 'Replace', icon: 'swap-horizontal-outline', onPress: () => {} },
        forget(() => {}),
      ]}>
      <Text>Rave</Text>
    </SwipeableRow>,
  );
  expect(getByLabelText('Replace')).toHaveStyle({ marginHorizontal: 4, borderRadius: 10 });
  expect(getByLabelText('Forget')).toHaveStyle({ marginHorizontal: 4, borderRadius: 10 });
});

it('tracks a changing actions prop (geometry stays in sync while mounted)', async () => {
  const { getByLabelText, queryByLabelText, rerender } = await render(
    <SwipeableRow actions={[forget(() => {})]}>
      <Text>Rave</Text>
    </SwipeableRow>,
  );
  expect(queryByLabelText('Replace')).toBeNull();

  await rerender(
    <SwipeableRow
      actions={[
        { key: 'replace', label: 'Replace', icon: 'swap-horizontal-outline', onPress: () => {} },
        forget(() => {}),
      ]}>
      <Text>Rave</Text>
    </SwipeableRow>,
  );
  expect(getByLabelText('Replace')).toBeTruthy();
  expect(getByLabelText('Forget')).toBeTruthy();
});

describe('resting peek', () => {
  it('narrows the card to reveal the peek instead of sliding it under the clipped left edge', async () => {
    const { getByTestId } = await render(
      <SwipeableRow testID="row" actions={[forget(() => {})]}>
        <Text>Rave</Text>
      </SwipeableRow>,
    );
    // Default peek 8 + action inset 4: the card ends 12 short of the right edge
    // and keeps its whole left side, so the row's own left inset stays visible.
    expect(getByTestId('row-foreground')).toHaveStyle({ marginRight: 12, transform: [{ translateX: 0 }] });
  });

  it('keeps the card full width when the row has no peek', async () => {
    const { getByTestId } = await render(
      <SwipeableRow testID="row" peek={0} actions={[forget(() => {})]}>
        <Text>Rave</Text>
      </SwipeableRow>,
    );
    expect(getByTestId('row-foreground')).toHaveStyle({ marginRight: 0, transform: [{ translateX: 0 }] });
  });
});
