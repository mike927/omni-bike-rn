import type {
  PersistedProviderUpload,
  PersistedTrainingSample,
  PersistedTrainingSession,
  SessionUploadState,
} from '../../../../types/sessionPersistence';
import {
  deriveShareRow,
  deriveSummaryView,
  deriveUploadNotice,
  downsamplePower,
  type EffortStat,
} from '../trainingSummaryViewModel';

const baseSession: PersistedTrainingSession = {
  id: 's1',
  status: 'finished',
  startedAtMs: Date.UTC(2026, 4, 30, 17, 42),
  endedAtMs: Date.UTC(2026, 4, 30, 18, 44),
  elapsedSeconds: 3738, // 1h 2m
  totalDistanceMeters: 28400,
  totalCaloriesKcal: 642.4,
  currentMetrics: { speed: 18.2, cadence: 81, power: 190, heartRate: 150, resistance: 6, distance: 28400 },
  savedBikeSnapshot: { id: 'b1', name: 'Wahoo KICKR Bike' },
  savedHrSnapshot: { id: 'h1', name: 'Polar H10' },
  uploadState: 'ready',
  createdAtMs: 0,
  updatedAtMs: 0,
};

function sample(
  power: number,
  heartRate: number | null,
  speed: number,
  cadence: number,
  seq: number,
  hasPower?: boolean,
): PersistedTrainingSample {
  return {
    id: `x${seq}`,
    sessionId: 's1',
    sequence: seq,
    recordedAtMs: seq * 1000,
    // The recorder stores a second once it has ended, so the first sample reads 1.
    elapsedSeconds: seq + 1,
    metrics: { speed, cadence, power, heartRate, resistance: null, distance: null },
    ...(hasPower === undefined ? {} : { hasPower }),
  };
}

function powerSecond(seq: number, power: number, hasPower?: boolean): PersistedTrainingSample {
  return sample(power, 150, 30, 90, seq, hasPower);
}

const powerStat = (vm: ReturnType<typeof deriveSummaryView>) => vm.effort.find((e) => e.key === 'power');

describe('deriveSummaryView', () => {
  it('builds the hero from session totals', () => {
    const vm = deriveSummaryView({ session: baseSession, samples: [] });
    expect(vm.hero.distance).toBe('28.4');
    expect(vm.hero.distanceUnit).toBe('km');
    expect(vm.hero.elapsed).toBe('01:02:18');
    expect(vm.hero.movingLabel).toBe('1h 2m');
    expect(vm.hero.energy).toBe('642');
    expect(vm.hero.dateLabel).toMatch(/May 30/);
  });

  it('computes averages and peaks from samples', () => {
    const samples = [sample(200, 140, 30, 90, 0), sample(220, 160, 32, 94, 1)];
    const vm = deriveSummaryView({ session: baseSession, samples });
    const byKey = Object.fromEntries(vm.effort.map((e) => [e.key, e])) as Record<string, EffortStat>;
    expect(byKey['power']?.value).toBe('210');
    expect(byKey['power']?.label).toBe('Avg power');
    expect(byKey['power']?.peakLabel).toBe('220 W');
    expect(vm.powerAverage).toBe(210);
    expect(byKey['hr']?.value).toBe('150');
    expect(byKey['hr']?.label).toBe('Avg heart rate');
    expect(byKey['hr']?.peakLabel).toBe('160 bpm');
    expect(byKey['speed']?.value).toBe('31.0');
    expect(byKey['speed']?.peakLabel).toBe('32.0 km/h');
    expect(byKey['cadence']?.value).toBe('92');
  });

  it('falls back to final metrics with no peak when samples are empty', () => {
    const vm = deriveSummaryView({ session: baseSession, samples: [] });
    const power = vm.effort.find((e) => e.key === 'power');
    expect(power).toBeDefined();
    expect(power?.value).toBe('190');
    expect(power?.peakLabel).toBeNull();
  });

  it('shows -- for heart rate when no HR is available anywhere', () => {
    const noHrSession = { ...baseSession, currentMetrics: { ...baseSession.currentMetrics, heartRate: null } };
    const samples = [sample(200, null, 30, 90, 0)];
    const vm = deriveSummaryView({ session: noHrSession, samples });
    const hr = vm.effort.find((e) => e.key === 'hr');
    expect(hr).toBeDefined();
    expect(hr?.value).toBe('--');
    expect(hr?.peakLabel).toBeNull();
  });

  it('shows -- for HR when samples exist but never recorded HR, ignoring the final snapshot', () => {
    // The ride recorded data but had no HR source; the final snapshot still carries a
    // stale HR (145). With samples present we trust the samples, so HR reads "--".
    const samples = [sample(200, null, 30, 90, 0), sample(220, null, 32, 94, 1)];
    const vm = deriveSummaryView({ session: baseSession, samples });
    const hr = vm.effort.find((e) => e.key === 'hr');
    expect(hr?.value).toBe('--');
    expect(hr?.peakLabel).toBeNull();
    // Power still averages from the samples — the fallback is per-ride, not per-metric.
    expect(vm.effort.find((e) => e.key === 'power')?.value).toBe('210');
  });

  it('reads a ride the bike measured at a steady 0 W as 0 W, not as unmeasured', () => {
    const samples = [powerSecond(0, 0, true), powerSecond(1, 0, true), powerSecond(2, 0, true)];
    const vm = deriveSummaryView({ session: { ...baseSession, elapsedSeconds: 3 }, samples });
    expect(powerStat(vm)?.value).toBe('0');
    expect(powerStat(vm)?.peakLabel).toBe('0 W');
    expect(vm.powerAverage).toBe(0);
    expect(vm.powerTrend).toEqual([0, 0, 0]);
  });

  it('leaves seconds without a power reading out of Avg and Max and draws them as gaps', () => {
    const samples = [
      powerSecond(0, 200, true),
      powerSecond(1, 0, false),
      powerSecond(2, 0, false),
      powerSecond(3, 0, true), // a coast: a real reading
    ];
    const vm = deriveSummaryView({ session: { ...baseSession, elapsedSeconds: 4 }, samples });
    expect(powerStat(vm)?.value).toBe('100');
    expect(powerStat(vm)?.peakLabel).toBe('200 W');
    expect(vm.powerAverage).toBe(100);
    expect(vm.powerTrend).toEqual([200, null, null, 0]);
  });

  it('keeps a dropout at the very end of the ride as a gap in the last slice', () => {
    // 120 s ride, power through the 118th second, none in the last two.
    const samples = Array.from({ length: 120 }, (_, i) => powerSecond(i, 200, i < 118));
    const vm = deriveSummaryView({ session: { ...baseSession, elapsedSeconds: 120 }, samples });
    expect(vm.powerTrend).toHaveLength(60);
    expect(vm.powerTrend.at(-2)).toBe(200);
    expect(vm.powerTrend.at(-1)).toBeNull();
  });

  it('reads a ride the bike never sent power for as unmeasured, even with seconds stored', () => {
    const samples = [powerSecond(0, 0, false), powerSecond(1, 0, false)];
    const vm = deriveSummaryView({ session: baseSession, samples });
    expect(powerStat(vm)?.value).toBe('--');
    expect(powerStat(vm)?.peakLabel).toBeNull();
    expect(vm.powerTrend).toEqual([]);
    expect(vm.powerAverage).toBeNull();
  });

  it('reads legacy rows from before the presence flag by the old rule, row by row', () => {
    // Recorded before the upgrade with no second above 0 W: never measured, so left out.
    // Resumed after it: those seconds say themselves whether the bike sent power.
    const samples = [powerSecond(0, 0), powerSecond(1, 0), powerSecond(2, 0, true), powerSecond(3, 120, true)];
    const vm = deriveSummaryView({ session: { ...baseSession, elapsedSeconds: 4 }, samples });
    expect(powerStat(vm)?.value).toBe('60');
    expect(vm.powerTrend).toEqual([null, null, 0, 120]);
  });

  it('treats a legacy ride with no power in any second as unmeasured, not 0 W', () => {
    const samples = [sample(0, 140, 30, 90, 0), sample(0, 150, 31, 92, 1)];
    const vm = deriveSummaryView({ session: baseSession, samples });
    const power = vm.effort.find((e) => e.key === 'power');
    expect(power?.value).toBe('--');
    expect(power?.peakLabel).toBeNull();
    expect(vm.powerTrend).toEqual([]);
    expect(vm.powerAverage).toBeNull();
  });

  it('keeps zero-watt seconds of a legacy ride that did measure power', () => {
    const samples = [sample(0, 140, 30, 90, 0), sample(200, 150, 31, 92, 1)];
    const vm = deriveSummaryView({ session: baseSession, samples });
    expect(vm.effort.find((e) => e.key === 'power')?.value).toBe('100');
    expect(vm.powerAverage).toBe(100);
  });

  it('averages a long ride into 60 slices of ride time', () => {
    const readings = Array.from({ length: 600 }, (_, i) => ({ elapsedSeconds: i, power: i }));
    const trend = downsamplePower(readings, 600);
    expect(trend).toHaveLength(60);
    expect(trend[0]).toBe(5); // mean of the first ten seconds
    const vm = deriveSummaryView({
      session: { ...baseSession, elapsedSeconds: 600 },
      samples: readings.map((r, i) => sample(r.power, 150, 30, 90, i)),
    });
    expect(vm.powerTrend).toHaveLength(60);
  });

  it('keeps the final second when the ride does not split evenly', () => {
    const readings = Array.from({ length: 123 }, (_, i) => ({ elapsedSeconds: i, power: i === 122 ? 1000 : 0 }));
    const trend = downsamplePower(readings, 123);
    expect(trend).toHaveLength(60);
    expect(trend.at(-1)).toBeGreaterThan(0);
  });

  it('leaves a gap where samples were never stored instead of moving later effort earlier', () => {
    const readings = [
      ...Array.from({ length: 30 }, (_, i) => ({ elapsedSeconds: i, power: 100 })),
      ...Array.from({ length: 30 }, (_, i) => ({ elapsedSeconds: 90 + i, power: 300 })),
    ];
    const trend = downsamplePower(readings, 120, 4);
    expect(trend).toEqual([100, null, null, 300]);
  });

  it('gives a short ride one point per second and is empty with no samples', () => {
    const readings = [10, 20, 30].map((power, i) => ({ elapsedSeconds: i, power }));
    expect(downsamplePower(readings, 3)).toEqual([10, 20, 30]);
    const empty = deriveSummaryView({ session: baseSession, samples: [] });
    expect(empty.powerTrend).toEqual([]);
    expect(empty.powerAverage).toBeNull();
  });

  it('joins gear names and handles missing snapshots', () => {
    expect(deriveSummaryView({ session: baseSession, samples: [] }).gearLabel).toBe('Wahoo KICKR Bike · Polar H10');
    const noHr = { ...baseSession, savedHrSnapshot: null };
    expect(deriveSummaryView({ session: noHr, samples: [] }).gearLabel).toBe('Wahoo KICKR Bike');
    const none = { ...baseSession, savedBikeSnapshot: null, savedHrSnapshot: null };
    expect(deriveSummaryView({ session: none, samples: [] }).gearLabel).toBeNull();
  });
});

function providerUpload(uploadState: SessionUploadState): PersistedProviderUpload {
  return {
    id: 'u1',
    sessionId: 's1',
    providerId: 'strava',
    uploadState,
    externalId: null,
    errorMessage: null,
    createdAtMs: 0,
    updatedAtMs: 0,
  };
}

const shareRowInput = { providerLabel: 'Strava', upload: null, isUploading: false, available: true };

describe('deriveShareRow', () => {
  it('offers an upload for a ride that was never sent', () => {
    expect(deriveShareRow(shareRowInput)).toEqual({
      status: 'Not uploaded yet',
      tone: 'muted',
      action: { label: 'Upload', accessibilityLabel: 'Upload to Strava', disabled: false },
    });
  });

  it('keeps the action visible but disabled while the provider is switched off', () => {
    const row = deriveShareRow({ ...shareRowInput, available: false });
    expect(row.status).toBe('Not available right now');
    expect(row.action).toEqual({ label: 'Upload', accessibilityLabel: 'Upload to Strava', disabled: true });
  });

  it('disables the action while this screen runs an upload', () => {
    const row = deriveShareRow({ ...shareRowInput, isUploading: true });
    expect(row.status).toBe('Uploading…');
    expect(row.action?.disabled).toBe(true);
  });

  it('keeps a stored uploading row tappable so it can be refreshed or found interrupted', () => {
    const row = deriveShareRow({ ...shareRowInput, upload: providerUpload('uploading') });
    expect(row.status).toBe('Uploading…');
    expect(row.action).toEqual({ label: 'Check', accessibilityLabel: 'Check Strava', disabled: false });
  });

  it('has nothing left to do once the ride is uploaded', () => {
    expect(deriveShareRow({ ...shareRowInput, upload: providerUpload('uploaded') })).toEqual({
      status: 'Uploaded',
      tone: 'done',
      action: null,
    });
  });

  it('asks for a retry after a failure and for a check after an interruption', () => {
    const failed = deriveShareRow({ ...shareRowInput, upload: providerUpload('failed') });
    expect(failed.status).toBe('Upload failed');
    expect(failed.tone).toBe('attention');
    expect(failed.action).toEqual({ label: 'Retry', accessibilityLabel: 'Retry Strava', disabled: false });

    const interrupted = deriveShareRow({ ...shareRowInput, upload: providerUpload('interrupted') });
    expect(interrupted.status).toBe('Upload interrupted');
    expect(interrupted.tone).toBe('attention');
    expect(interrupted.action).toEqual({ label: 'Check', accessibilityLabel: 'Check Strava', disabled: false });
  });

  it('treats a stored ready state like a ride that was never sent', () => {
    expect(
      deriveShareRow({ ...shareRowInput, providerLabel: 'Apple Health', upload: providerUpload('ready') }).action,
    ).toEqual({
      label: 'Upload',
      accessibilityLabel: 'Upload to Apple Health',
      disabled: false,
    });
  });
});

describe('deriveUploadNotice', () => {
  const failedUpload = { ...providerUpload('failed'), errorMessage: 'Rate limited' };

  it('explains a failed and an interrupted upload while nothing is running', () => {
    expect(deriveUploadNotice({ providerLabel: 'Strava', upload: failedUpload, isUploading: false })).toBe(
      'Strava upload failed: Rate limited.',
    );
    expect(
      deriveUploadNotice({ providerLabel: 'Strava', upload: providerUpload('interrupted'), isUploading: false }),
    ).toBe('Strava upload was interrupted. Check Strava before uploading this ride again.');
  });

  it.each([
    { reason: 'Rate limited', sentence: 'Rate limited.' },
    {
      reason: 'There was an error processing your activity.',
      sentence: 'There was an error processing your activity.',
    },
    {
      reason: 'There was an error processing your activity.\n',
      sentence: 'There was an error processing your activity.',
    },
  ])('ends the reason of a failure with one period: $reason', ({ reason, sentence }) => {
    const failed = { ...providerUpload('failed'), errorMessage: reason };
    const interrupted = { ...providerUpload('interrupted'), errorMessage: reason };

    expect(deriveUploadNotice({ providerLabel: 'Strava', upload: failed, isUploading: false })).toBe(
      `Strava upload failed: ${sentence}`,
    );
    expect(deriveUploadNotice({ providerLabel: 'Strava', upload: interrupted, isUploading: false })).toBe(
      `Strava upload was interrupted. The retry failed: ${sentence} Check Strava before uploading this ride again.`,
    );
  });

  it.each([failedUpload, providerUpload('interrupted')])(
    'drops the $uploadState notice of the last attempt while a new one runs',
    (upload) => {
      expect(deriveUploadNotice({ providerLabel: 'Strava', upload, isUploading: true })).toBeNull();
    },
  );
});
