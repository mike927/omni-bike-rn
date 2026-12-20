import {
  coreWriteTypes,
  deriveWriteAccess,
  writeAccessRecoveryMessage,
  type WriteStatuses,
} from '../appleHealthWriteAccess';

const ALL_GRANTED: WriteStatuses = {
  HKWorkoutTypeIdentifier: 2,
  HKQuantityTypeIdentifierActiveEnergyBurned: 2,
  HKQuantityTypeIdentifierBasalEnergyBurned: 2,
  HKQuantityTypeIdentifierDistanceCycling: 2,
  HKQuantityTypeIdentifierHeartRate: 2,
  HKQuantityTypeIdentifierCyclingPower: 2,
  HKQuantityTypeIdentifierCyclingCadence: 2,
  HKQuantityTypeIdentifierCyclingSpeed: 2,
};

describe('coreWriteTypes', () => {
  it('counts Heart Rate only when the rider has a heart-rate source', () => {
    expect(coreWriteTypes({ heartRate: false })).toEqual([
      'HKWorkoutTypeIdentifier',
      'HKQuantityTypeIdentifierActiveEnergyBurned',
    ]);
    expect(coreWriteTypes({ heartRate: true })).toContain('HKQuantityTypeIdentifierHeartRate');
  });
});

describe('deriveWriteAccess', () => {
  const core = coreWriteTypes({ heartRate: true });

  it('is granted when every core type is authorized', () => {
    expect(deriveWriteAccess(ALL_GRANTED, core)).toEqual({ kind: 'granted' });
  });

  it('names denied core types, ahead of undecided ones', () => {
    const statuses = {
      ...ALL_GRANTED,
      HKWorkoutTypeIdentifier: 0,
      HKQuantityTypeIdentifierActiveEnergyBurned: 1,
      HKQuantityTypeIdentifierHeartRate: 1,
    };
    expect(deriveWriteAccess(statuses, core)).toEqual({ kind: 'denied', labels: ['Active Energy', 'Heart Rate'] });
  });

  it('asks for undecided core types', () => {
    expect(deriveWriteAccess({ ...ALL_GRANTED, HKQuantityTypeIdentifierHeartRate: 0 }, core)).toEqual({
      kind: 'needsRequest',
      labels: ['Heart Rate'],
    });
  });

  it('ignores a denied optional type', () => {
    expect(deriveWriteAccess({ ...ALL_GRANTED, HKQuantityTypeIdentifierCyclingSpeed: 1 }, core)).toEqual({
      kind: 'granted',
    });
  });

  it('ignores a denied Heart Rate when the rider has no heart-rate source', () => {
    const statuses = { ...ALL_GRANTED, HKQuantityTypeIdentifierHeartRate: 1 };
    expect(deriveWriteAccess(statuses, coreWriteTypes({ heartRate: false }))).toEqual({ kind: 'granted' });
  });

  it('treats a failed read as unknown and a missing entry as not denied', () => {
    expect(deriveWriteAccess(null, core)).toEqual({ kind: 'unknown' });
    expect(deriveWriteAccess({ HKWorkoutTypeIdentifier: 2 }, core)).toEqual({ kind: 'granted' });
  });
});

describe('writeAccessRecoveryMessage', () => {
  it('points to the Health app and to Change Access for hidden types', () => {
    expect(writeAccessRecoveryMessage(['Active Energy', 'Heart Rate'])).toBe(
      "Omni Bike can't save Active Energy, Heart Rate to Apple Health. " +
        'In the Health app, tap your profile, then Apps → Omni Bike, and turn them on under write access. ' +
        "If they aren't listed, tap Change Access there, then reopen Omni Bike and allow them.",
    );
  });

  it('uses the singular for one type', () => {
    expect(writeAccessRecoveryMessage(['Heart Rate'])).toContain("turn it on under write access. If it isn't listed");
  });
});
