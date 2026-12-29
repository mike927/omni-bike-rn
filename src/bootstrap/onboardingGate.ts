const ONBOARDING_ROUTE_SEGMENTS: ReadonlySet<string> = new Set([
  'onboarding',
  'onboarding-gear-setup',
  'onboarding-hr',
  'onboarding-profile',
  'ride-preview',
]);

export function getOnboardingGateRedirect(segments: readonly string[], onboardingCompleted: boolean): string | null {
  const segment = segments[0] ?? '';
  const isOnboardingSegment = ONBOARDING_ROUTE_SEGMENTS.has(segment);

  if (!onboardingCompleted && !isOnboardingSegment) {
    return '/onboarding';
  }

  if (onboardingCompleted && segment === 'onboarding') {
    return '/';
  }

  return null;
}
