import type { PersistedTrainingSample } from '../../types/sessionPersistence';

/**
 * The stored seconds the bike actually sent power for, 0 W coasts included.
 *
 * A row says so itself through `hasPower`: `true` is a reading even at 0 W, `false` is a
 * dropout. A row written before that flag existed kept only the number, which falls back
 * to 0 without a reading, so such rows count only when one of them had power above 0. The
 * rule is per row, so a ride recorded across the upgrade reads each part right.
 *
 * The Summary and every export publish power through this one rule, so they agree on the
 * same ride.
 */
export function samplesWithMeasuredPower(samples: readonly PersistedTrainingSample[]): PersistedTrainingSample[] {
  const legacyMeasured = samples.some((sample) => sample.hasPower === undefined && sample.metrics.power > 0);
  return samples.filter((sample) => sample.hasPower ?? legacyMeasured);
}
