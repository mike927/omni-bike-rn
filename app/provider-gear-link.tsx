import { Redirect, useLocalSearchParams } from 'expo-router';

import { featureFlags } from '../src/config/featureFlags';
import { ProviderGearLinkScreen } from '../src/features/integrations/screens/ProviderGearLinkScreen';

export default function ProviderGearLinkRoute() {
  const { provider = 'strava' } = useLocalSearchParams<{ provider?: string }>();

  if (provider === 'strava' && !featureFlags.stravaIntegration) {
    return <Redirect href="/(tabs)/settings" />;
  }
  return <ProviderGearLinkScreen providerId={provider} />;
}
