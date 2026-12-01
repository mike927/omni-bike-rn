import { TrainingPhase } from '../../../../types/training';
import { deriveStorageNotice, deriveTrainingView, type TrainingViewInput } from '../trainingViewModel';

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
};

describe('deriveTrainingView — phase labels & controls', () => {
  it('idle + bike connected → READY, enabled Start, no callout', () => {
    const vm = deriveTrainingView({ ...base, phase: TrainingPhase.Idle, bikeConnected: true });
    expect(vm.phaseLabel).toBe('READY');
    expect(vm.controls).toEqual({ kind: 'idle', startDisabled: false });
    expect(vm.showCallout).toBe(false);
  });

  it('idle + bike disconnected → Start disabled, callout about starting', () => {
    const vm = deriveTrainingView({ ...base, phase: TrainingPhase.Idle, bikeConnected: false });
    expect(vm.controls).toEqual({ kind: 'idle', startDisabled: true });
    expect(vm.showCallout).toBe(true);
    expect(vm.calloutBody).toContain('start a workout');
  });

  it('active → ACTIVE, pause/finish controls, never shows callout', () => {
    const vm = deriveTrainingView({ ...base, phase: TrainingPhase.Active, bikeConnected: false });
    expect(vm.phaseLabel).toBe('ACTIVE');
    expect(vm.controls).toEqual({ kind: 'active' });
    expect(vm.showCallout).toBe(false);
  });

  it('paused + bike connected → PAUSED, Resume enabled, no callout', () => {
    const vm = deriveTrainingView({ ...base, phase: TrainingPhase.Paused, bikeConnected: true });
    expect(vm.phaseLabel).toBe('PAUSED');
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
  };

  it('formats the timer as mm:ss within an hour', () => {
    expect(deriveTrainingView(live).timerText).toBe('00:24:18');
  });

  it('power hero card', () => {
    expect(deriveTrainingView(live).power).toEqual({ value: '248', unit: 'W' });
  });

  it('heart rate shows the number when present', () => {
    expect(deriveTrainingView(live).heart).toEqual({ value: '152', unit: 'bpm' });
  });

  it('heart rate shows -- when null', () => {
    expect(deriveTrainingView({ ...live, heartRate: null }).heart.value).toBe('--');
  });

  it('secondary metrics: speed, distance, cadence, calories', () => {
    const { secondary } = deriveTrainingView(live);
    expect(secondary.map((m) => [m.label, m.value, m.unit])).toEqual([
      ['Speed', '31.4', 'km/h'],
      ['Cadence', '92', 'rpm'],
      ['Distance', '12.6', 'km'],
      ['Energy', '318', 'kcal'],
    ]);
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
