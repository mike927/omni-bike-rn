import { render } from '@testing-library/react-native';
import { Text } from 'react-native';
import { IntegrationRow } from '../IntegrationRow';

it('renders all four texts: name, statusLabel, action, and children', async () => {
  const { getByText } = await render(
    <IntegrationRow
      icon={<Text>icon</Text>}
      name="Strava"
      statusLabel="Connected"
      connected
      action={<Text>Disconnect</Text>}>
      <Text>nested</Text>
    </IntegrationRow>,
  );
  expect(getByText('Strava')).toBeTruthy();
  expect(getByText('Connected')).toBeTruthy();
  expect(getByText('Disconnect')).toBeTruthy();
  expect(getByText('nested')).toBeTruthy();
});

it('colours the status in the action tone when the rider has a step to take', async () => {
  const { getByText } = await render(
    <IntegrationRow
      icon={<Text>icon</Text>}
      name="Apple Health"
      statusLabel="Access needed"
      connected={false}
      needsAction
      action={<Text>Fix</Text>}
    />,
  );
  expect(getByText('Access needed')).toHaveStyle({ color: '#f7c065' });
});
