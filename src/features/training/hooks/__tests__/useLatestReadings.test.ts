import { EMPTY_TRENDS, type MetricSnapshot } from '../../../../types/training';
import { deriveLatestReadings } from '../useLatestReadings';

const snapshot: MetricSnapshot = { speed: 0, cadence: 0, power: 0, heartRate: null, resistance: null, distance: null };

describe('deriveLatestReadings', () => {
  it('reads a missing second as missing, even though the snapshot holds 0 for it', () => {
    const trends = { power: [180, null], heartRate: [140], cadence: [0], speed: [null] };

    expect(deriveLatestReadings(trends, snapshot)).toEqual({ power: null, heartRate: 140, cadence: 0, speed: null });
  });

  it('falls back to the snapshot before the first tick of a ride', () => {
    expect(deriveLatestReadings(EMPTY_TRENDS, { ...snapshot, power: 210, heartRate: 150 })).toEqual({
      power: 210,
      heartRate: 150,
      cadence: 0,
      speed: 0,
    });
  });
});
