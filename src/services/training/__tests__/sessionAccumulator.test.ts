import { advanceSession, INITIAL_NORMALIZED_DISTANCE, normalizeDistanceStep } from '../sessionAccumulator';
import type { MetricSnapshot, SessionAccumulator, TrainingTickInput } from '../../../types/training';

const INITIAL_METRICS: MetricSnapshot = {
  speed: 0,
  cadence: 0,
  power: 0,
  heartRate: null,
  resistance: null,
  distance: null,
};

const makeState = (overrides: Partial<SessionAccumulator> = {}): SessionAccumulator => ({
  elapsedSeconds: 0,
  totalDistance: 0,
  totalCalories: 0,
  currentMetrics: INITIAL_METRICS,
  initialDistance: null,
  bikeCaloriesOffset: null,
  lastBikeTotalEnergyKcal: null,
  lastBikeDistance: null,
  watchCaloriesOffset: null,
  lastWatchActiveKcal: null,
  lastCalorieSourceMode: 'none',
  ...overrides,
});

const makeSample = (overrides: Partial<MetricSnapshot> = {}): MetricSnapshot => ({
  speed: 25,
  cadence: 80,
  power: 150,
  heartRate: 140,
  resistance: 8,
  distance: null,
  ...overrides,
});

const makeTickInput = (
  metricOverrides: Partial<MetricSnapshot> = {},
  overrides: Partial<TrainingTickInput> = {},
): TrainingTickInput => ({
  metrics: makeSample(metricOverrides),
  bikeTotalEnergyKcal: null,
  watchActiveKcal: null,
  hasLiveExternalHr: false,
  hasBikePower: false,
  hasBikeSpeed: false,
  hasBikeCadence: false,
  keytelInputs: null,
  ...overrides,
});

describe('INITIAL_NORMALIZED_DISTANCE', () => {
  it('cannot be mutated, because every replay seeds from this one object', () => {
    expect(() => {
      Object.assign(INITIAL_NORMALIZED_DISTANCE, { totalDistance: 999 });
    }).toThrow(TypeError);

    expect(INITIAL_NORMALIZED_DISTANCE).toEqual({ totalDistance: 0, initialDistance: null, lastBikeDistance: null });
    expect(normalizeDistanceStep(INITIAL_NORMALIZED_DISTANCE, { distance: 500, speed: 0 }, 1).totalDistance).toBe(0);
  });
});

describe('advanceSession', () => {
  it('increments elapsedSeconds by one per call', () => {
    expect(advanceSession(makeState(), makeTickInput()).elapsedSeconds).toBe(1);
  });

  it('accumulates totalDistance from speed', () => {
    let s = makeState();
    // 36 km/h = 10 m/s → 10 m per tick
    s = advanceSession(s, makeTickInput({ speed: 36 }));
    s = advanceSession(s, makeTickInput({ speed: 36 }));
    expect(s.totalDistance).toBeCloseTo(20, 5);
  });

  it('accumulates power-based calories with no HR source and no bike-reported energy', () => {
    // 4186 W for 1 s = 4186 J mechanical = 1 kcal mechanical; divided by the
    // 0.25 gross efficiency = 4 kcal metabolic. Physically absurd as a wattage,
    // picked so the per-tick arithmetic lands on a whole number.
    // hasLiveExternalHr stays false (the default) to prove the power tier fires
    // on hasBikePower alone: HR is optional, a real power reading is not.
    const s = advanceSession(makeState(), makeTickInput({ power: 4186 }, { hasBikePower: true }));
    expect(s.lastCalorieSourceMode).toBe('app');
    expect(s.totalCalories).toBeCloseTo(4, 5);
  });

  it('reproduces the audited fallback: 60 ticks at 200 W with no HR and no bike energy accumulate power-based calories, not zero', () => {
    let s = makeState();
    for (let i = 0; i < 60; i += 1) {
      s = advanceSession(s, makeTickInput({ power: 200 }, { hasBikePower: true }));
    }
    // 200 W / 4186 J-per-kcal / 0.25 efficiency ≈ 0.19111 kcal/s * 60 s ≈ 11.4669 kcal
    expect(s.lastCalorieSourceMode).toBe('app');
    expect(s.totalCalories).toBeCloseTo(11.4669, 3);
  });

  it('holds totalCalories at none when neither power nor bike-reported energy is available', () => {
    const s = advanceSession(makeState(), makeTickInput({ power: 4186 }));
    expect(s.lastCalorieSourceMode).toBe('none');
    expect(s.totalCalories).toBe(0);
  });

  it('reads power presence from hasBikePower, never from the power value itself', () => {
    // The reducer half of the absent-versus-zero contract: identical metrics
    // (0 W both times), opposite outcomes, decided only by the flag. That a
    // real power-less bike actually arrives here with the flag false is proved
    // one layer up, in MetronomeEngine.test.ts and ZiproRaveAdapter.test.ts.
    const noReading = advanceSession(makeState(), makeTickInput({ power: 0 }, { bikeTotalEnergyKcal: 100 }));
    expect(noReading.lastCalorieSourceMode).toBe('bike');

    // Valid zero: a real reading of 0 W (coasting). The power tier is selected
    // and outranks the bike's own energy, even though the delta is 0.
    const validZero = advanceSession(
      makeState(),
      makeTickInput({ power: 0 }, { hasBikePower: true, bikeTotalEnergyKcal: 100 }),
    );
    expect(validZero.lastCalorieSourceMode).toBe('app');
    expect(validZero.totalCalories).toBe(0);
  });

  it('follows normalized bike calories when power is unavailable', () => {
    let s = makeState();
    s = advanceSession(s, makeTickInput({}, { bikeTotalEnergyKcal: 100 }));
    expect(s.totalCalories).toBe(0);

    s = advanceSession(s, makeTickInput({}, { bikeTotalEnergyKcal: 103 }));
    expect(s.totalCalories).toBe(3);
  });

  it('prefers power-based calories over bike-reported energy when both are present simultaneously', () => {
    let s = makeState();
    s = advanceSession(s, makeTickInput({ power: 4186 }, { hasBikePower: true, bikeTotalEnergyKcal: 100 }));
    expect(s.lastCalorieSourceMode).toBe('app');
    expect(s.totalCalories).toBeCloseTo(4, 5);

    s = advanceSession(s, makeTickInput({ power: 4186 }, { hasBikePower: true, bikeTotalEnergyKcal: 103 }));
    expect(s.lastCalorieSourceMode).toBe('app');
    expect(s.totalCalories).toBeCloseTo(8, 5);
  });

  it('switches from app-calculated calories to bike calories without a jump', () => {
    let s = makeState();
    s = advanceSession(s, makeTickInput({ power: 4186 }, { hasBikePower: true }));
    expect(s.totalCalories).toBeCloseTo(4, 5);

    s = advanceSession(s, makeTickInput({}, { bikeTotalEnergyKcal: 120 }));
    expect(s.totalCalories).toBeCloseTo(4, 5);

    s = advanceSession(s, makeTickInput({}, { bikeTotalEnergyKcal: 122 }));
    expect(s.totalCalories).toBeCloseTo(6, 5);
  });

  it('switches from bike calories back to app-calculated calories continuously', () => {
    let s = makeState();
    s = advanceSession(s, makeTickInput({}, { bikeTotalEnergyKcal: 80 }));
    s = advanceSession(s, makeTickInput({}, { bikeTotalEnergyKcal: 82 }));
    expect(s.totalCalories).toBeCloseTo(2, 5);

    s = advanceSession(s, makeTickInput({ power: 4186 }, { hasBikePower: true }));
    expect(s.totalCalories).toBeCloseTo(6, 5);
    expect(s.bikeCaloriesOffset).toBeNull();
  });

  it('rebases bike calories again after a no-data gap', () => {
    let s = makeState();
    s = advanceSession(s, makeTickInput({}, { bikeTotalEnergyKcal: 50 }));
    s = advanceSession(s, makeTickInput({}, { bikeTotalEnergyKcal: 52 }));
    expect(s.totalCalories).toBeCloseTo(2, 5);

    s = advanceSession(s, makeTickInput());
    expect(s.totalCalories).toBeCloseTo(2, 5);
    expect(s.bikeCaloriesOffset).toBeNull();

    s = advanceSession(s, makeTickInput({}, { bikeTotalEnergyKcal: 60 }));
    expect(s.totalCalories).toBeCloseTo(2, 5);
    expect(s.bikeCaloriesOffset).toBeCloseTo(-58, 5);
  });

  it('rebases bike calories if the bike counter resets mid-session', () => {
    let s = makeState();
    s = advanceSession(s, makeTickInput({}, { bikeTotalEnergyKcal: 80 }));
    s = advanceSession(s, makeTickInput({}, { bikeTotalEnergyKcal: 82 }));
    expect(s.totalCalories).toBeCloseTo(2, 5);

    s = advanceSession(s, makeTickInput({}, { bikeTotalEnergyKcal: 1 }));
    expect(s.totalCalories).toBeCloseTo(2, 5);

    s = advanceSession(s, makeTickInput({}, { bikeTotalEnergyKcal: 3 }));
    expect(s.totalCalories).toBeCloseTo(4, 5);
  });

  it('follows Watch cumulative active kcal via offset rebase', () => {
    let s = makeState();
    s = advanceSession(s, makeTickInput({}, { watchActiveKcal: 10 }));
    expect(s.lastCalorieSourceMode).toBe('watch');
    expect(s.totalCalories).toBeCloseTo(0, 5);

    s = advanceSession(s, makeTickInput({}, { watchActiveKcal: 11 }));
    expect(s.totalCalories).toBeCloseTo(1, 5);
  });

  it('switches from app-calculated calories to Watch calories without a jump', () => {
    let s = makeState();
    s = advanceSession(s, makeTickInput({ power: 4186 }, { hasBikePower: true }));
    s = advanceSession(s, makeTickInput({ power: 4186 }, { hasBikePower: true }));
    expect(s.totalCalories).toBeCloseTo(8, 5);

    s = advanceSession(s, makeTickInput({}, { watchActiveKcal: 100 }));
    expect(s.totalCalories).toBeCloseTo(8, 5);
    expect(s.lastCalorieSourceMode).toBe('watch');

    s = advanceSession(s, makeTickInput({}, { watchActiveKcal: 101 }));
    expect(s.totalCalories).toBeCloseTo(9, 5);
  });

  it('switches from bike calories to Watch calories without a jump', () => {
    let s = makeState();
    s = advanceSession(s, makeTickInput({}, { bikeTotalEnergyKcal: 50 }));
    s = advanceSession(s, makeTickInput({}, { bikeTotalEnergyKcal: 52 }));
    expect(s.totalCalories).toBeCloseTo(2, 5);

    s = advanceSession(s, makeTickInput({}, { watchActiveKcal: 200 }));
    expect(s.totalCalories).toBeCloseTo(2, 5);
    expect(s.bikeCaloriesOffset).toBeNull();

    s = advanceSession(s, makeTickInput({}, { watchActiveKcal: 202 }));
    expect(s.totalCalories).toBeCloseTo(4, 5);
  });

  it('continues seamlessly from Watch calories to app-calculated when the Watch drops', () => {
    let s = makeState();
    s = advanceSession(s, makeTickInput({}, { watchActiveKcal: 10 }));
    s = advanceSession(s, makeTickInput({}, { watchActiveKcal: 15 }));
    expect(s.totalCalories).toBeCloseTo(5, 5);

    s = advanceSession(s, makeTickInput({ power: 4186 }, { hasBikePower: true }));
    expect(s.totalCalories).toBeCloseTo(9, 5);
    expect(s.lastCalorieSourceMode).toBe('app');
    expect(s.watchCaloriesOffset).toBeNull();
  });

  it('rebases Watch calories if the Watch session counter resets mid-ride', () => {
    let s = makeState();
    s = advanceSession(s, makeTickInput({}, { watchActiveKcal: 30 }));
    s = advanceSession(s, makeTickInput({}, { watchActiveKcal: 32 }));
    expect(s.totalCalories).toBeCloseTo(2, 5);

    s = advanceSession(s, makeTickInput({}, { watchActiveKcal: 1 }));
    expect(s.totalCalories).toBeCloseTo(2, 5);

    s = advanceSession(s, makeTickInput({}, { watchActiveKcal: 3 }));
    expect(s.totalCalories).toBeCloseTo(4, 5);
  });

  it('prefers Watch calories over the app-power formula when both are present', () => {
    const s = advanceSession(makeState(), makeTickInput({ power: 4186 }, { hasBikePower: true, watchActiveKcal: 10 }));
    expect(s.lastCalorieSourceMode).toBe('watch');
  });

  it('uses the app-power formula while Watch active kcal has not yet arrived, then rebases seamlessly when it does', () => {
    let s = makeState();
    s = advanceSession(s, makeTickInput({ power: 4186 }, { hasBikePower: true, watchActiveKcal: null }));
    s = advanceSession(s, makeTickInput({ power: 4186 }, { hasBikePower: true, watchActiveKcal: null }));
    expect(s.totalCalories).toBeCloseTo(8, 5);
    expect(s.lastCalorieSourceMode).toBe('app');

    s = advanceSession(s, makeTickInput({ power: 4186 }, { hasBikePower: true, watchActiveKcal: 500 }));
    expect(s.totalCalories).toBeCloseTo(8, 5);
    expect(s.lastCalorieSourceMode).toBe('watch');

    s = advanceSession(s, makeTickInput({ power: 4186 }, { hasBikePower: true, watchActiveKcal: 501 }));
    expect(s.totalCalories).toBeCloseTo(9, 5);
  });

  it('rebases bike distance if the bike counter resets mid-session', () => {
    let s = makeState();
    s = advanceSession(s, makeTickInput({ distance: 500 }));
    s = advanceSession(s, makeTickInput({ distance: 520 }));
    expect(s.totalDistance).toBeCloseTo(20, 5);

    s = advanceSession(s, makeTickInput({ distance: 10 }));
    expect(s.totalDistance).toBeCloseTo(20, 5);

    s = advanceSession(s, makeTickInput({ distance: 25 }));
    expect(s.totalDistance).toBeCloseTo(35, 5);
  });

  it('keeps distance and bike calories monotonic when both counters reset together', () => {
    let s = makeState();
    s = advanceSession(s, makeTickInput({ distance: 500 }, { bikeTotalEnergyKcal: 100 }));
    s = advanceSession(s, makeTickInput({ distance: 520 }, { bikeTotalEnergyKcal: 102 }));
    expect(s.totalDistance).toBeCloseTo(20, 5);
    expect(s.totalCalories).toBeCloseTo(2, 5);

    s = advanceSession(s, makeTickInput({ distance: 10 }, { bikeTotalEnergyKcal: 1 }));
    expect(s.totalDistance).toBeCloseTo(20, 5);
    expect(s.totalCalories).toBeCloseTo(2, 5);
  });

  it('updates currentMetrics snapshot', () => {
    const sample = makeSample({ speed: 30, heartRate: 155 });
    const s = advanceSession(makeState(), makeTickInput({ speed: 30, heartRate: 155 }));
    expect(s.currentMetrics).toEqual(sample);
  });

  describe('Keytel HR-based personalized calories', () => {
    const KEYTEL = { sex: 'male' as const, ageYears: 35, weightKg: 80 };

    it('uses the Keytel formula when external HR + complete profile + heart rate are present', () => {
      const s = advanceSession(
        makeState(),
        makeTickInput({ heartRate: 150 }, { hasLiveExternalHr: true, keytelInputs: KEYTEL }),
      );
      expect(s.lastCalorieSourceMode).toBe('keytel');
      // Reference: ((-55.0969 + 0.6309*150 + 0.1988*80 + 0.2017*35) / 4.184) / 60 ≈ 0.249 kcal/s
      expect(s.totalCalories).toBeCloseTo(0.249, 2);
    });

    it('falls through to the power-based formula when keytelInputs is null', () => {
      const s = advanceSession(
        makeState(),
        makeTickInput(
          { power: 4186, heartRate: 150 },
          { hasLiveExternalHr: true, hasBikePower: true, keytelInputs: null },
        ),
      );
      expect(s.lastCalorieSourceMode).toBe('app');
      expect(s.totalCalories).toBeCloseTo(4, 5);
    });

    it('falls through to the power-based formula when heart rate is missing on this tick', () => {
      const s = advanceSession(
        makeState(),
        makeTickInput(
          { power: 4186, heartRate: null },
          { hasLiveExternalHr: true, hasBikePower: true, keytelInputs: KEYTEL },
        ),
      );
      expect(s.lastCalorieSourceMode).toBe('app');
      expect(s.totalCalories).toBeCloseTo(4, 5);
    });

    it('lets Watch active kcal beat Keytel when both are present', () => {
      const s = advanceSession(
        makeState(),
        makeTickInput({ heartRate: 150 }, { hasLiveExternalHr: true, keytelInputs: KEYTEL, watchActiveKcal: 10 }),
      );
      expect(s.lastCalorieSourceMode).toBe('watch');
    });

    it('switches from Keytel to Watch without a calorie jump', () => {
      let s = makeState();
      s = advanceSession(s, makeTickInput({ heartRate: 150 }, { hasLiveExternalHr: true, keytelInputs: KEYTEL }));
      s = advanceSession(s, makeTickInput({ heartRate: 150 }, { hasLiveExternalHr: true, keytelInputs: KEYTEL }));
      const before = s.totalCalories;

      s = advanceSession(
        s,
        makeTickInput({ heartRate: 150 }, { hasLiveExternalHr: true, keytelInputs: KEYTEL, watchActiveKcal: 200 }),
      );
      expect(s.totalCalories).toBeCloseTo(before, 5);
      expect(s.lastCalorieSourceMode).toBe('watch');
    });

    it('switches from Keytel to bike calories without a jump when HR drops away', () => {
      let s = makeState();
      s = advanceSession(s, makeTickInput({ heartRate: 150 }, { hasLiveExternalHr: true, keytelInputs: KEYTEL }));
      const after1 = s.totalCalories;

      s = advanceSession(s, makeTickInput({}, { bikeTotalEnergyKcal: 500 }));
      expect(s.totalCalories).toBeCloseTo(after1, 5);
      expect(s.lastCalorieSourceMode).toBe('bike');

      s = advanceSession(s, makeTickInput({}, { bikeTotalEnergyKcal: 502 }));
      expect(s.totalCalories).toBeCloseTo(after1 + 2, 5);
    });
  });
});
