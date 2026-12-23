import { fireEvent, render } from '@testing-library/react-native';

import { GearCard } from '../GearCard';

it('selectable card calls onSelectPress and exposes selected a11y state', async () => {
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
  expect(body.props.accessibilityState).toMatchObject({ selected: true });
  await fireEvent.press(body);
  expect(onSelect).toHaveBeenCalled();
});

it.each([
  [true, 'Selected'],
  [false, 'Not selected'],
] as const)('shows selection %s separately from readiness', async (selected, label) => {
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
