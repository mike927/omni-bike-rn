import { fireEvent, render } from '@testing-library/react-native';

import { GearCard } from '../GearCard';

describe('GearCard', () => {
  test('calls onSelectPress when the card is tapped', async () => {
    const onSelect = jest.fn();
    const { getByTestId } = await render(
      <GearCard
        icon="heart"
        name="Polar H10"
        kind="Chest strap"
        status="ready"
        selected
        onSelectPress={onSelect}
        testID="hr-tile-bluetooth"
      />,
    );
    const body = getByTestId('hr-tile-bluetooth');
    expect(body.props.accessibilityRole).toBe('button');
    expect(body.props.accessibilityState).toMatchObject({ selected: true });
    await fireEvent.press(body);
    expect(onSelect).toHaveBeenCalled();
  });

  test.each([
    [true, 'Selected'],
    [false, 'Not selected'],
  ] as const)('names its selection next to the readiness when selected is %s', async (selected, label) => {
    const { getByText } = await render(
      <GearCard
        icon="heart"
        name="Polar H10"
        kind="Chest strap"
        status="ready"
        selected={selected}
        onSelectPress={() => {}}
      />,
    );
    expect(getByText(`Chest strap · ${label}`)).toBeTruthy();
    expect(getByText('Ready')).toBeTruthy();
  });
});
