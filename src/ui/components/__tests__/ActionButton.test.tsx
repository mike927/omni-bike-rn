import { render } from '@testing-library/react-native';

import { ActionButton } from '../ActionButton';
import { noir, noirGlass } from '../../theme';

const flatten = (s: unknown) => (Array.isArray(s) ? Object.assign({}, ...s.flat(Infinity).filter(Boolean)) : s);

it('uses the Start Ride pill for a main action on a Calm Noir screen', async () => {
  const { getByRole } = await render(<ActionButton label="Start Ride" onPress={() => {}} />);
  expect(getByRole('button', { name: 'Start Ride' })).toHaveStyle({
    borderRadius: 999,
    minHeight: 56,
    backgroundColor: noirGlass.primary.fallback,
  });
});

it('renders a noir secondary button with the AA-compliant indigoText label', async () => {
  const { getByText } = await render(<ActionButton label="Edit" onPress={() => {}} variant="secondary" />);
  expect(flatten(getByText('Edit').props.style)).toMatchObject({
    color: noir.indigoText,
  });
});

it('applies sm sizing to the label', async () => {
  const { getByText } = await render(<ActionButton label="Edit" onPress={() => {}} variant="secondary" size="sm" />);
  expect(flatten(getByText('Edit').props.style)).toMatchObject({
    fontSize: 13,
  });
});

it('exposes the disabled state and an explanatory hint to assistive tech', async () => {
  const { getByRole } = await render(
    <ActionButton
      label="Start Ride"
      onPress={() => {}}
      disabled
      accessibilityHint="Connect your smart bike to start a ride."
    />,
  );
  const button = getByRole('button');
  expect(button.props.accessibilityState).toMatchObject({ disabled: true });
  expect(button.props.accessibilityHint).toBe('Connect your smart bike to start a ride.');
});

it('shows animated dots after the label while busy, at full strength', async () => {
  const { getByRole, getByTestId, queryByTestId, rerender } = await render(
    <ActionButton label="Starting" onPress={() => {}} busy />,
  );
  expect(getByTestId('action-button-busy-dots', { includeHiddenElements: true })).toBeTruthy();
  const button = getByRole('button', { name: 'Starting', busy: true });
  expect(flatten(button.props.style).opacity).toBeUndefined();

  await rerender(<ActionButton label="Start" onPress={() => {}} />);
  expect(queryByTestId('action-button-busy-dots', { includeHiddenElements: true })).toBeNull();
});
