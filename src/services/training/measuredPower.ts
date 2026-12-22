import type { PersistedTrainingSample } from '../../types/sessionPersistence';

function isLegacyRowWithPower(sample: PersistedTrainingSample): boolean {
  return sample.hasPower === undefined && sample.metrics.power > 0;
}

// A row from before `hasPower` stored an unsent power as 0, so its 0 W is a reading only when
// another such row proves the bike sent power. Rows with the flag never vouch for legacy ones.
export function samplesWithMeasuredPower(samples: readonly PersistedTrainingSample[]): PersistedTrainingSample[] {
  const areLegacyRowsMeasured = samples.some(isLegacyRowWithPower);
  const hasMeasuredPower = (sample: PersistedTrainingSample) => sample.hasPower ?? areLegacyRowsMeasured;

  return samples.filter(hasMeasuredPower);
}
