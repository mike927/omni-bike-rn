import { getOnboardingGateRedirect } from '../onboardingGate';

describe('getOnboardingGateRedirect', () => {
  it('does not redirect first launch users who are already on onboarding', () => {
    expect(getOnboardingGateRedirect(['onboarding'], false)).toBeNull();
  });

  it('does not redirect completed users who are already inside tabs', () => {
    expect(getOnboardingGateRedirect(['(tabs)'], true)).toBeNull();
  });

  it('allows the onboarding-gear-setup modal route during onboarding', () => {
    expect(getOnboardingGateRedirect(['onboarding-gear-setup'], false)).toBeNull();
  });

  it('does not bounce completed users who hit the onboarding-gear-setup route', () => {
    expect(getOnboardingGateRedirect(['onboarding-gear-setup'], true)).toBeNull();
  });

  it.each(['onboarding-hr', 'onboarding-profile', 'ride-preview'])('allows %s during onboarding', (segment) => {
    expect(getOnboardingGateRedirect([segment], false)).toBeNull();
  });

  it.each(['onboarding-hr', 'onboarding-profile', 'ride-preview'])(
    'does not bounce completed users from %s',
    (segment) => {
      expect(getOnboardingGateRedirect([segment], true)).toBeNull();
    },
  );
});
