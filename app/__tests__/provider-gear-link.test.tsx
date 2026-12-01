import { render } from '@testing-library/react-native';
import { Text as MockText } from 'react-native';

import ProviderGearLinkRoute from '../provider-gear-link';

jest.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => <MockText>{href}</MockText>,
  useLocalSearchParams: () => ({ provider: 'strava' }),
}));

jest.mock('../../src/features/integrations/screens/ProviderGearLinkScreen', () => ({
  ProviderGearLinkScreen: () => <MockText>Link Provider Bike</MockText>,
}));

it('returns a Strava gear-link deep link to Settings when the integration is disabled', async () => {
  const { getByText, queryByText } = await render(<ProviderGearLinkRoute />);

  expect(getByText('/(tabs)/settings')).toBeVisible();
  expect(queryByText('Link Provider Bike')).toBeNull();
});
