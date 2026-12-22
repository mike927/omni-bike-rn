interface FeatureFlags {
  readonly stravaIntegration: boolean;
}

/** Build-time switches for app features. Flip a value to enable or disable that feature. */
export const featureFlags: FeatureFlags = Object.freeze({
  stravaIntegration: false,
});
