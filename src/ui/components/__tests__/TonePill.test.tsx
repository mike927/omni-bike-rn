import { render, screen } from '@testing-library/react-native';

import { TonePill } from '../TonePill';
import { noirPillTones } from '../../theme';

describe('TonePill', () => {
  it('renders the label with the noir tone colours', async () => {
    await render(<TonePill tone="good" label="Connected" testID="pill" />);
    expect(screen.getByText('Connected')).toHaveStyle({ color: noirPillTones.good.fg });
    expect(screen.getByTestId('pill')).toHaveStyle({ backgroundColor: noirPillTones.good.bg });
  });

  it('uses the accessibility label when given', async () => {
    await render(<TonePill tone="inactive" label="Set up" accessibilityLabel="Body profile: Set up" />);
    expect(screen.getByLabelText('Body profile: Set up')).toBeOnTheScreen();
  });
});
