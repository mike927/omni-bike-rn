import { TrainingPhase } from '../../../../types/training';
import { deriveStorageNotice, deriveTrainingView, type TrainingViewInput } from '../trainingDashboardViewModel';

const base: TrainingViewInput = {
  phase: TrainingPhase.Idle,
  bikeConnected: true,
  elapsedSeconds: 0,
  power: 0,
  heartRate: null,
  speed: 0,
  cadence: 0,
  totalDistanceMeters: 0,
  totalCalories: 0,
  featuredMetric: 'power',
  withoutHeartRate: false,
  hasHrSource: true,
};

describe('deriveTrainingView — phase labels & controls', () => {
  it('idle + bike connected → enabled Start, no callout', () => {
    const vm = deriveTrainingView({ ...base, phase: TrainingPhase.Idle, bikeConnected: true });
    expect(vm.controls).toEqual({ kind: 'idle', startDisabled: false });
    expect(vm.showCallout).toBe(false);
  });

  it('idle + bike disconnected → Start disabled, callout about starting', () => {
    const vm = deriveTrainingView({ ...base, phase: TrainingPhase.Idle, bikeConnected: false });
    expect(vm.controls).toEqual({ kind: 'idle', startDisabled: true });
    expect(vm.showCallout).toBe(true);
    expect(vm.calloutBody).toContain('start a workout');
  });

  it('active → pause/finish controls, never shows callout', () => {
    const vm = deriveTrainingView({ ...base, phase: TrainingPhase.Active, bikeConnected: false });
    expect(vm.controls).toEqual({ kind: 'active' });
    expect(vm.showCallout).toBe(false);
  });

  it('paused + bike connected → Resume enabled, no callout', () => {
    const vm = deriveTrainingView({ ...base, phase: TrainingPhase.Paused, bikeConnected: true });
    expect(vm.controls).toEqual({ kind: 'paused', resumeDisabled: false });
    expect(vm.showCallout).toBe(false);
  });

  it('paused + bike disconnected → Resume disabled, callout about resuming', () => {
    const vm = deriveTrainingView({ ...base, phase: TrainingPhase.Paused, bikeConnected: false });
    expect(vm.controls).toEqual({ kind: 'paused', resumeDisabled: true });
    expect(vm.showCallout).toBe(true);
    expect(vm.calloutBody).toContain('resume');
  });

  it('finished → finishing controls, never the idle/start fallthrough', () => {
    const vm = deriveTrainingView({ ...base, phase: TrainingPhase.Finished, bikeConnected: true });
    expect(vm.controls).toEqual({ kind: 'finishing' });
    expect(vm.showCallout).toBe(false);
  });
});

describe('deriveTrainingView — metric formatting', () => {
  const live: TrainingViewInput = {
    phase: TrainingPhase.Active,
    bikeConnected: true,
    elapsedSeconds: 24 * 60 + 18,
    power: 248,
    heartRate: 152,
    speed: 31.4,
    cadence: 92,
    totalDistanceMeters: 12_600,
    totalCalories: 318,
    featuredMetric: 'power',
    withoutHeartRate: false,
    hasHrSource: true,
  };

  it('formats the timer as mm:ss within an hour', () => {
    expect(deriveTrainingView(live).timerText).toBe('00:24:18');
  });

  const slots = (input: TrainingViewInput) => {
    const vm = deriveTrainingView(input);
    return {
      featured: [vm.featured.label, vm.featured.value, vm.featured.unit],
      reading: [vm.reading.label, vm.reading.value, vm.reading.unit],
      grid: vm.secondary.map((m) => [m.label, m.value, m.unit]),
    };
  };

  it('features Power by default, with heart rate beside the timer', () => {
    expect(slots(live)).toEqual({
      featured: ['Power', '248', 'W'],
      reading: ['Heart rate', '152', 'bpm'],
      grid: [
        ['Speed', '31.4', 'km/h'],
        ['Cadence', '92', 'rpm'],
        ['Distance', '12.6', 'km'],
        ['Energy', '318', 'kcal'],
      ],
    });
  });

  it('moves Power into the heart-rate reading when heart rate is featured', () => {
    expect(slots({ ...live, featuredMetric: 'heartRate' })).toMatchObject({
      featured: ['Heart rate', '152', 'bpm'],
      reading: ['Power', '248', 'W'],
    });
  });

  it("moves Power into the grid tile of the featured bike metric, keeping the grid's order", () => {
    expect(slots({ ...live, featuredMetric: 'cadence' })).toEqual({
      featured: ['Cadence', '92', 'rpm'],
      reading: ['Heart rate', '152', 'bpm'],
      grid: [
        ['Speed', '31.4', 'km/h'],
        ['Power', '248', 'W'],
        ['Distance', '12.6', 'km'],
        ['Energy', '318', 'kcal'],
      ],
    });
    expect(slots({ ...live, featuredMetric: 'speed' }).grid[0]).toEqual(['Power', '248', 'W']);
  });

  it('shows -- for a missing bike reading in every slot, never a fabricated 0', () => {
    const noPower = { ...live, power: null };
    expect(deriveTrainingView(noPower).featured.value).toBe('--');
    expect(deriveTrainingView({ ...noPower, featuredMetric: 'heartRate' }).reading.value).toBe('--');
    expect(slots({ ...noPower, featuredMetric: 'cadence' }).grid[1]).toEqual(['Power', '--', 'W']);
    expect(slots({ ...live, cadence: null, speed: null }).grid.slice(0, 2)).toEqual([
      ['Speed', '--', 'km/h'],
      ['Cadence', '--', 'rpm'],
    ]);
  });

  it('shows -- for a missing heart rate wherever it sits', () => {
    expect(deriveTrainingView({ ...live, heartRate: null }).reading.value).toBe('--');
    expect(deriveTrainingView({ ...live, heartRate: null, featuredMetric: 'heartRate' }).featured.value).toBe('--');
  });

  it('says why a featured heart rate has no data', () => {
    const empty = (input: Partial<TrainingViewInput>) =>
      deriveTrainingView({ ...live, heartRate: null, featuredMetric: 'heartRate', ...input }).featured.emptyLabel;

    expect(empty({ withoutHeartRate: true })).toBe('Riding without heart rate');
    expect(empty({ hasHrSource: false })).toBe('Heart rate not set up');
    expect(empty({})).toBe('No heart rate signal');
  });

  it('labels the paused ride on the timer', () => {
    expect(deriveTrainingView({ ...live, phase: TrainingPhase.Paused }).timerLabel).toBe('Elapsed · Paused');
    expect(deriveTrainingView(live).timerLabel).toBe('Elapsed');
  });
});

/**
 * Audit A02: the screen has to say where the ride is stored, and the finished
 * unsaved case is the only one that offers the user a choice.
 */
describe('deriveStorageNotice', () => {
  it('says nothing while a ride is recording normally', () => {
    expect(deriveStorageNotice({ phase: TrainingPhase.Active, status: 'recording', droppedSampleCount: 0 }).kind).toBe(
      'none',
    );
  });

  it('warns while a running ride has nothing durable behind it', () => {
    const notice = deriveStorageNotice({ phase: TrainingPhase.Active, status: 'atRisk', droppedSampleCount: 0 });

    expect(notice.kind).toBe('atRisk');
    expect(notice.title).toBe('Not saving to this device');
    // The warning has to name the actual loss: nothing durable exists yet, so
    // closing the app before the finish write takes the ride with it.
    expect(notice.body).toContain('Closing the app before then loses it');
  });

  it('says nothing while a ride is starting and its draft write has not landed', () => {
    expect(deriveStorageNotice({ phase: TrainingPhase.Active, status: 'pending', droppedSampleCount: 0 }).kind).toBe(
      'none',
    );
  });

  it('reports dropped seconds without claiming the ride itself is lost', () => {
    const notice = deriveStorageNotice({ phase: TrainingPhase.Paused, status: 'recording', droppedSampleCount: 1 });

    expect(notice.kind).toBe('droppedSamples');
    expect(notice.body).toContain('1 second');
  });

  it('reports a finished ride that is not on disk, whatever the phase warnings say', () => {
    const notice = deriveStorageNotice({ phase: TrainingPhase.Finished, status: 'unsaved', droppedSampleCount: 3 });

    expect(notice.kind).toBe('unsaved');
    expect(notice.title).toBe('Ride not saved');
  });

  it('says nothing once a finished ride is saved', () => {
    expect(deriveStorageNotice({ phase: TrainingPhase.Finished, status: 'saved', droppedSampleCount: 2 }).kind).toBe(
      'none',
    );
  });
});
