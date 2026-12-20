import {
  appendSample,
  createDraftSession,
  deleteSession,
  discardDraftSession,
  finalizeStaleOpenSessions,
  finalizeSession,
  getFinishedSessions,
  getFinishedSessionsStartedBetween,
  getLastSampleSequence,
  getLatestFinishedSession,
  getLatestOpenSession,
  getSamplesBySessionId,
  getSessionById,
  normalizeRecoveredSessionToPaused,
  updateUploadState,
  updateSessionStatus,
} from '../trainingSessionRepository';
import { getSQLiteDatabase } from '../database';

jest.mock('../database', () => ({
  getSQLiteDatabase: jest.fn(),
}));

describe('trainingSessionRepository', () => {
  const mockGetSQLiteDatabase = getSQLiteDatabase as jest.MockedFunction<typeof getSQLiteDatabase>;

  const buildDatabase = () => {
    const database = {
      getAllSync: jest.fn(),
      getFirstSync: jest.fn(),
      runSync: jest.fn(),
      withTransactionSync: jest.fn((task: () => void) => {
        task();
      }),
    };

    mockGetSQLiteDatabase.mockReturnValue(database as never);
    return database;
  };

  /**
   * The values an INSERT bound, keyed by the column they were bound to, so an
   * assertion does not have to count positions that shift when a column is
   * appended.
   */
  const boundColumns = (call: unknown[] | undefined): Record<string, unknown> => {
    const [sql, ...values] = call ?? [];
    const statement = String(sql);
    const columns = statement
      .slice(statement.indexOf('(') + 1, statement.indexOf(')'))
      .split(',')
      .map((column) => column.trim())
      .filter(Boolean);

    return Object.fromEntries(columns.map((column, index) => [column, values[index]]));
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('creates a draft session row', () => {
    const database = buildDatabase();

    createDraftSession({
      sessionId: 'session-1',
      startedAtMs: 100,
      elapsedSeconds: 0,
      totalDistanceMeters: 0,
      totalCaloriesKcal: 0,
      currentMetrics: {
        speed: 0,
        cadence: 0,
        power: 0,
        heartRate: null,
        resistance: null,
        distance: null,
      },
      savedBikeSnapshot: { id: 'bike-1', name: 'Bike' },
      savedHrSnapshot: { id: 'hr-1', name: 'HR' },
    });

    expect(database.runSync.mock.calls[0]?.[0]).toContain('INSERT INTO training_sessions');
  });

  it('appends a sample and updates the session in one transaction', () => {
    const database = buildDatabase();

    appendSample({
      sessionId: 'session-1',
      sampleId: 'sample-1',
      sequence: 0,
      recordedAtMs: 200,
      elapsedSeconds: 1,
      totalDistanceMeters: 10,
      totalCaloriesKcal: 1.5,
      currentMetrics: {
        speed: 36,
        cadence: 90,
        power: 220,
        heartRate: 150,
        resistance: 8,
        distance: 510,
      },
      hasPower: true,
    });

    expect(database.withTransactionSync).toHaveBeenCalledTimes(1);
    expect(database.runSync.mock.calls[0]?.[0]).toContain('INSERT INTO training_session_samples');
    expect(database.runSync.mock.calls[1]?.[0]).toContain('UPDATE training_sessions');
    expect(database.runSync.mock.calls[1]?.[0]).not.toContain('status = ?');
  });

  it('stores the normalized session distance on the sample, alongside the raw counter', () => {
    const database = buildDatabase();

    appendSample({
      sessionId: 'session-1',
      sampleId: 'sample-1',
      sequence: 0,
      recordedAtMs: 200,
      elapsedSeconds: 1,
      totalDistanceMeters: 10,
      totalCaloriesKcal: 1.5,
      currentMetrics: {
        speed: 36,
        cadence: 90,
        power: 220,
        heartRate: 150,
        resistance: 8,
        distance: 510,
      },
      hasPower: true,
    });

    const inserted = boundColumns(database.runSync.mock.calls[0]);
    // The bike's own odometer read 510 m; the ride was 10 m long.
    expect(inserted.distance_meters).toBe(510);
    expect(inserted.session_distance_meters).toBe(10);
  });

  it('stores whether the bike sent power that second, so a coast is not a missing reading', () => {
    const database = buildDatabase();
    const sample = (sequence: number, hasPower: boolean) => ({
      sessionId: 'session-1',
      sampleId: `sample-${sequence}`,
      sequence,
      recordedAtMs: 200 + sequence,
      elapsedSeconds: sequence + 1,
      totalDistanceMeters: 10,
      totalCaloriesKcal: 1.5,
      currentMetrics: { speed: 20, cadence: 0, power: 0, heartRate: null, resistance: null, distance: null },
      hasPower,
    });

    appendSample(sample(0, true));
    appendSample(sample(1, false));

    const coasting = boundColumns(database.runSync.mock.calls[0]);
    const unmeasured = boundColumns(database.runSync.mock.calls[2]);
    expect(coasting.power_watts).toBe(0);
    expect(coasting.has_power).toBe(1);
    expect(unmeasured.power_watts).toBe(0);
    expect(unmeasured.has_power).toBe(0);
  });

  it('updates session status for pause and resume transitions', () => {
    const database = buildDatabase();

    updateSessionStatus({
      sessionId: 'session-1',
      status: 'paused',
      updatedAtMs: 300,
    });

    expect(database.runSync).toHaveBeenCalledWith(
      'UPDATE training_sessions SET status = ?, updated_at_ms = ? WHERE id = ?',
      'paused',
      300,
      'session-1',
    );
  });

  it('finalizes a finished session with upload state ready', () => {
    const database = buildDatabase();

    finalizeSession({
      sessionId: 'session-1',
      endedAtMs: 400,
      updatedAtMs: 400,
      elapsedSeconds: 12,
      totalDistanceMeters: 120,
      totalCaloriesKcal: 14.5,
      currentMetrics: {
        speed: 0,
        cadence: 0,
        power: 0,
        heartRate: 145,
        resistance: 6,
        distance: 620,
      },
    });

    expect(database.runSync.mock.calls[0]?.[0]).toContain('upload_state = ?');
    expect(database.runSync.mock.calls[0]).toContain('ready');
  });

  it('discards an unfinished draft and its samples and provider uploads', () => {
    const database = buildDatabase();

    discardDraftSession('session-1');

    expect(database.withTransactionSync).toHaveBeenCalledTimes(1);
    expect(database.runSync).toHaveBeenNthCalledWith(
      1,
      'DELETE FROM session_provider_uploads WHERE session_id = ?',
      'session-1',
    );
    expect(database.runSync).toHaveBeenNthCalledWith(
      2,
      'DELETE FROM training_session_samples WHERE session_id = ?',
      'session-1',
    );
    expect(database.runSync).toHaveBeenNthCalledWith(3, 'DELETE FROM training_sessions WHERE id = ?', 'session-1');
  });

  it('returns the latest open session when one exists', () => {
    const database = buildDatabase();
    database.getFirstSync.mockReturnValue({
      id: 'session-1',
      status: 'paused',
      startedAtMs: 100,
      endedAtMs: null,
      elapsedSeconds: 10,
      totalDistanceMeters: 75.5,
      totalCaloriesKcal: 11.25,
      currentSpeedKmh: 25,
      currentCadenceRpm: 80,
      currentPowerWatts: 180,
      currentHeartRateBpm: 140,
      currentResistanceLevel: 7,
      currentDistanceMeters: 575,
      savedBikeId: 'bike-1',
      savedBikeName: 'Bike',
      savedHrId: 'hr-1',
      savedHrName: 'HR',
      uploadState: null,
      createdAtMs: 100,
      updatedAtMs: 350,
    });

    const session = getLatestOpenSession();

    expect(session).toEqual({
      id: 'session-1',
      status: 'paused',
      startedAtMs: 100,
      endedAtMs: null,
      elapsedSeconds: 10,
      totalDistanceMeters: 75.5,
      totalCaloriesKcal: 11.25,
      currentMetrics: {
        speed: 25,
        cadence: 80,
        power: 180,
        heartRate: 140,
        resistance: 7,
        distance: 575,
      },
      savedBikeSnapshot: { id: 'bike-1', name: 'Bike' },
      savedHrSnapshot: { id: 'hr-1', name: 'HR' },
      uploadState: null,
      pauseEvents: null,
      createdAtMs: 100,
      updatedAtMs: 350,
    });
  });

  it('returns null when no open session exists', () => {
    const database = buildDatabase();
    database.getFirstSync.mockReturnValue(null);

    const session = getLatestOpenSession();

    expect(session).toBeNull();
  });

  it('returns a session by id when one exists', () => {
    const database = buildDatabase();
    database.getFirstSync.mockReturnValue({
      id: 'session-2',
      status: 'finished',
      startedAtMs: 100,
      endedAtMs: 500,
      elapsedSeconds: 50,
      totalDistanceMeters: 250,
      totalCaloriesKcal: 25,
      currentSpeedKmh: 10,
      currentCadenceRpm: 75,
      currentPowerWatts: 180,
      currentHeartRateBpm: 135,
      currentResistanceLevel: 4,
      currentDistanceMeters: 250,
      savedBikeId: null,
      savedBikeName: null,
      savedHrId: null,
      savedHrName: null,
      uploadState: 'ready',
      createdAtMs: 100,
      updatedAtMs: 500,
    });

    expect(getSessionById('session-2')?.id).toBe('session-2');
    expect(database.getFirstSync).toHaveBeenCalledWith(expect.stringContaining('WHERE id = ?'), 'session-2');
  });

  it('returns the latest finished session', () => {
    const database = buildDatabase();
    database.getFirstSync.mockReturnValue({
      id: 'session-3',
      status: 'finished',
      startedAtMs: 100,
      endedAtMs: 700,
      elapsedSeconds: 60,
      totalDistanceMeters: 400,
      totalCaloriesKcal: 40,
      currentSpeedKmh: 0,
      currentCadenceRpm: 0,
      currentPowerWatts: 0,
      currentHeartRateBpm: null,
      currentResistanceLevel: null,
      currentDistanceMeters: 400,
      savedBikeId: null,
      savedBikeName: null,
      savedHrId: null,
      savedHrName: null,
      uploadState: 'uploaded',
      createdAtMs: 100,
      updatedAtMs: 700,
    });

    expect(getLatestFinishedSession()?.id).toBe('session-3');
    expect(database.getFirstSync).toHaveBeenCalledWith(expect.stringContaining('WHERE status = ?'), 'finished');
  });

  it('returns finished sessions in descending end-date order', () => {
    const database = buildDatabase();
    database.getAllSync.mockReturnValue([
      {
        id: 'session-5',
        status: 'finished',
        startedAtMs: 200,
        endedAtMs: 900,
        elapsedSeconds: 180,
        totalDistanceMeters: 1500,
        totalCaloriesKcal: 45,
        currentSpeedKmh: 0,
        currentCadenceRpm: 0,
        currentPowerWatts: 0,
        currentHeartRateBpm: null,
        currentResistanceLevel: null,
        currentDistanceMeters: 1500,
        savedBikeId: null,
        savedBikeName: null,
        savedHrId: null,
        savedHrName: null,
        uploadState: 'uploaded',
        createdAtMs: 200,
        updatedAtMs: 900,
      },
      {
        id: 'session-4',
        status: 'finished',
        startedAtMs: 100,
        endedAtMs: 700,
        elapsedSeconds: 120,
        totalDistanceMeters: 1000,
        totalCaloriesKcal: 35,
        currentSpeedKmh: 0,
        currentCadenceRpm: 0,
        currentPowerWatts: 0,
        currentHeartRateBpm: null,
        currentResistanceLevel: null,
        currentDistanceMeters: 1000,
        savedBikeId: null,
        savedBikeName: null,
        savedHrId: null,
        savedHrName: null,
        uploadState: 'ready',
        createdAtMs: 100,
        updatedAtMs: 700,
      },
    ]);

    expect(getFinishedSessions().map((session) => session.id)).toEqual(['session-5', 'session-4']);
    expect(database.getAllSync).toHaveBeenCalledWith(expect.stringContaining('WHERE status = ?'), 'finished');
    expect(database.getAllSync.mock.calls[0]?.[0]).toContain('ORDER BY ended_at_ms DESC');
  });

  it('reads only the finished rides that started inside the given range', () => {
    const database = buildDatabase();
    database.getAllSync.mockReturnValue([]);

    expect(getFinishedSessionsStartedBetween(1000, 2000)).toEqual([]);
    expect(database.getAllSync).toHaveBeenCalledWith(
      expect.stringContaining('WHERE status = ? AND started_at_ms >= ? AND started_at_ms < ?'),
      'finished',
      1000,
      2000,
    );
  });

  it('returns all samples for a session in sequence order', () => {
    const database = buildDatabase();
    database.getAllSync.mockReturnValue([
      {
        id: 'sample-1',
        sessionId: 'session-1',
        sequence: 0,
        recordedAtMs: 100,
        elapsedSeconds: 1,
        speedKmh: 20,
        cadenceRpm: 80,
        powerWatts: 200,
        heartRateBpm: 140,
        resistanceLevel: 5,
        distanceMeters: 100,
        sessionDistanceMeters: 40,
        hasPower: 1,
      },
    ]);

    expect(getSamplesBySessionId('session-1')).toEqual([
      {
        id: 'sample-1',
        sessionId: 'session-1',
        sequence: 0,
        recordedAtMs: 100,
        elapsedSeconds: 1,
        metrics: {
          speed: 20,
          cadence: 80,
          power: 200,
          heartRate: 140,
          resistance: 5,
          distance: 100,
        },
        sessionDistanceMeters: 40,
        hasPower: true,
      },
    ]);
    expect(database.getAllSync.mock.calls[0]?.[0]).toContain('session_distance_meters AS sessionDistanceMeters');
    expect(database.getAllSync.mock.calls[0]?.[0]).toContain('has_power AS hasPower');
  });

  it('reads a second the bike left unmeasured as hasPower false', () => {
    const database = buildDatabase();
    database.getAllSync.mockReturnValue([
      {
        id: 'sample-1',
        sessionId: 'session-1',
        sequence: 0,
        recordedAtMs: 100,
        elapsedSeconds: 1,
        speedKmh: 20,
        cadenceRpm: 80,
        powerWatts: 0,
        heartRateBpm: null,
        resistanceLevel: null,
        distanceMeters: null,
        sessionDistanceMeters: 5,
        hasPower: 0,
      },
    ]);

    const [sample] = getSamplesBySessionId('session-1');

    expect(sample?.hasPower).toBe(false);
  });

  it('leaves the normalized distance absent on a legacy sample row rather than reading it as zero', () => {
    const database = buildDatabase();
    database.getAllSync.mockReturnValue([
      {
        id: 'sample-1',
        sessionId: 'session-1',
        sequence: 0,
        recordedAtMs: 100,
        elapsedSeconds: 1,
        speedKmh: 20,
        cadenceRpm: 80,
        powerWatts: 200,
        heartRateBpm: 140,
        resistanceLevel: 5,
        distanceMeters: 100,
        sessionDistanceMeters: null,
        hasPower: null,
      },
    ]);

    const [sample] = getSamplesBySessionId('session-1');

    expect(sample).toBeDefined();
    expect(sample?.sessionDistanceMeters).toBeUndefined();
    expect(Object.hasOwn(sample ?? {}, 'sessionDistanceMeters')).toBe(false);
    // A legacy row kept no power presence at all: absent, never a guessed false.
    expect(Object.hasOwn(sample ?? {}, 'hasPower')).toBe(false);
  });

  it('returns -1 when a session has no persisted samples yet', () => {
    const database = buildDatabase();
    database.getFirstSync.mockReturnValue({ maxSequence: null });

    expect(getLastSampleSequence('session-1')).toBe(-1);
  });

  it('returns the highest persisted sample sequence', () => {
    const database = buildDatabase();
    database.getFirstSync.mockReturnValue({ maxSequence: 7 });

    expect(getLastSampleSequence('session-1')).toBe(7);
  });

  it('finalizes stale open sessions using their last updated timestamp', () => {
    const database = buildDatabase();
    database.getAllSync.mockReturnValue([
      {
        id: 'session-stale',
        status: 'paused',
        startedAtMs: 100,
        endedAtMs: null,
        elapsedSeconds: 55,
        totalDistanceMeters: 1200,
        totalCaloriesKcal: 35,
        currentSpeedKmh: 0,
        currentCadenceRpm: 0,
        currentPowerWatts: 0,
        currentHeartRateBpm: 140,
        currentResistanceLevel: 6,
        currentDistanceMeters: 1200,
        savedBikeId: null,
        savedBikeName: null,
        savedHrId: null,
        savedHrName: null,
        uploadState: null,
        createdAtMs: 100,
        updatedAtMs: 500,
      },
    ]);
    database.getFirstSync.mockReturnValue({
      id: 'session-stale',
      status: 'finished',
      startedAtMs: 100,
      endedAtMs: 500,
      elapsedSeconds: 55,
      totalDistanceMeters: 1200,
      totalCaloriesKcal: 35,
      currentSpeedKmh: 0,
      currentCadenceRpm: 0,
      currentPowerWatts: 0,
      currentHeartRateBpm: 140,
      currentResistanceLevel: 6,
      currentDistanceMeters: 1200,
      savedBikeId: null,
      savedBikeName: null,
      savedHrId: null,
      savedHrName: null,
      uploadState: 'ready',
      createdAtMs: 100,
      updatedAtMs: 500,
    });

    const finalizedSessions = finalizeStaleOpenSessions(1000, 200);

    expect(database.runSync.mock.calls[0]).toContain('finished');
    expect(database.runSync.mock.calls[0]).toContain(500);
    expect(finalizedSessions).toHaveLength(1);
    expect(finalizedSessions[0]?.status).toBe('finished');
  });

  it('leaves fresh open sessions untouched during stale finalization', () => {
    const database = buildDatabase();
    database.getAllSync.mockReturnValue([]);

    expect(finalizeStaleOpenSessions(1000, 200)).toEqual([]);
    expect(database.runSync).not.toHaveBeenCalled();
  });

  it('normalizes recovered active sessions to paused without touching updated_at_ms', () => {
    const database = buildDatabase();
    database.getFirstSync
      .mockReturnValueOnce({
        id: 'session-active',
        status: 'active',
        startedAtMs: 100,
        endedAtMs: null,
        elapsedSeconds: 40,
        totalDistanceMeters: 800,
        totalCaloriesKcal: 22,
        currentSpeedKmh: 18,
        currentCadenceRpm: 82,
        currentPowerWatts: 180,
        currentHeartRateBpm: 141,
        currentResistanceLevel: 5,
        currentDistanceMeters: 800,
        savedBikeId: null,
        savedBikeName: null,
        savedHrId: null,
        savedHrName: null,
        uploadState: null,
        createdAtMs: 100,
        updatedAtMs: 400,
      })
      .mockReturnValueOnce({
        id: 'session-active',
        status: 'paused',
        startedAtMs: 100,
        endedAtMs: null,
        elapsedSeconds: 40,
        totalDistanceMeters: 800,
        totalCaloriesKcal: 22,
        currentSpeedKmh: 18,
        currentCadenceRpm: 82,
        currentPowerWatts: 180,
        currentHeartRateBpm: 141,
        currentResistanceLevel: 5,
        currentDistanceMeters: 800,
        savedBikeId: null,
        savedBikeName: null,
        savedHrId: null,
        savedHrName: null,
        uploadState: null,
        createdAtMs: 100,
        updatedAtMs: 400,
      });

    const normalizedSession = normalizeRecoveredSessionToPaused('session-active');

    expect(database.runSync).toHaveBeenCalledWith(
      'UPDATE training_sessions SET status = ? WHERE id = ? AND status = ?',
      'paused',
      'session-active',
      'active',
    );
    expect(normalizedSession?.status).toBe('paused');
  });

  it('deletes a persisted session with its samples and provider uploads in one transaction', () => {
    const database = buildDatabase();

    deleteSession('session-9');

    expect(database.withTransactionSync).toHaveBeenCalledTimes(1);
    expect(database.runSync).toHaveBeenNthCalledWith(
      1,
      'DELETE FROM session_provider_uploads WHERE session_id = ?',
      'session-9',
    );
    expect(database.runSync).toHaveBeenNthCalledWith(
      2,
      'DELETE FROM training_session_samples WHERE session_id = ?',
      'session-9',
    );
    expect(database.runSync).toHaveBeenNthCalledWith(3, 'DELETE FROM training_sessions WHERE id = ?', 'session-9');
  });

  it('updates upload state with a fresh timestamp', () => {
    const database = buildDatabase();
    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(1234);

    updateUploadState('session-4', 'uploaded');

    expect(database.runSync).toHaveBeenCalledWith(
      'UPDATE training_sessions SET upload_state = ?, updated_at_ms = ? WHERE id = ?',
      'uploaded',
      1234,
      'session-4',
    );

    nowSpy.mockRestore();
  });
  describe('pause history', () => {
    const openSessionRow = (overrides: Record<string, unknown> = {}) => ({
      id: 'session-1',
      status: 'active',
      startedAtMs: 100,
      endedAtMs: null,
      elapsedSeconds: 40,
      totalDistanceMeters: 800,
      totalCaloriesKcal: 22,
      currentSpeedKmh: 18,
      currentCadenceRpm: 82,
      currentPowerWatts: 180,
      currentHeartRateBpm: 141,
      currentResistanceLevel: 5,
      currentDistanceMeters: 800,
      savedBikeId: null,
      savedBikeName: null,
      savedHrId: null,
      savedHrName: null,
      uploadState: null,
      createdAtMs: 100,
      updatedAtMs: 400,
      ...overrides,
    });

    const draftInput = {
      sessionId: 'session-1',
      startedAtMs: 100,
      elapsedSeconds: 0,
      totalDistanceMeters: 0,
      totalCaloriesKcal: 0,
      currentMetrics: { speed: 0, cadence: 0, power: 0, heartRate: null, resistance: null, distance: null },
      savedBikeSnapshot: null,
      savedHrSnapshot: null,
    };

    /**
     * A stand-in for the one column the pause history lives in, so a test can
     * drive the real writer and the real reader against each other.
     *
     * Every other test here hands `getFirstSync` a canned string, which proves
     * what a statement says but never that what `appendPauseEvent` serialises is
     * what `parsePauseEvents` can read back. Statements are routed by the
     * columns they name rather than by their exact text, so a reformat of the
     * SQL does not break the fake.
     */
    const buildRoundTripDatabase = () => {
      let storedPauseEvents: string | null = null;

      const insertedPauseEvents = (sql: string, args: readonly unknown[]): string | null => {
        const columnList = sql.slice(sql.indexOf('(') + 1, sql.indexOf(')'));
        const columns = columnList.split(',').map((column) => column.trim());
        return (args[columns.indexOf('pause_events')] as string | null | undefined) ?? null;
      };

      const database = {
        getAllSync: jest.fn(),
        getFirstSync: jest.fn((sql: string) =>
          sql.includes('startedAtMs')
            ? openSessionRow({ pauseEvents: storedPauseEvents })
            : { pauseEvents: storedPauseEvents },
        ),
        runSync: jest.fn((sql: string, ...args: unknown[]) => {
          if (sql.includes('INSERT INTO training_sessions')) {
            storedPauseEvents = insertedPauseEvents(sql, args);
            return;
          }
          if (/SET\s+pause_events\s*=\s*\?/.test(sql)) {
            storedPauseEvents = (args[0] as string | null | undefined) ?? null;
          }
        }),
        withTransactionSync: jest.fn((task: () => void) => {
          task();
        }),
      };

      mockGetSQLiteDatabase.mockReturnValue(database as never);
      return database;
    };

    it('starts a new ride with an empty pause history', () => {
      const database = buildDatabase();

      createDraftSession({
        sessionId: 'session-1',
        startedAtMs: 100,
        elapsedSeconds: 0,
        totalDistanceMeters: 0,
        totalCaloriesKcal: 0,
        currentMetrics: { speed: 0, cadence: 0, power: 0, heartRate: null, resistance: null, distance: null },
        savedBikeSnapshot: null,
        savedHrSnapshot: null,
      });

      expect(database.runSync.mock.calls[0]?.[0]).toContain('pause_events');
      expect(database.runSync.mock.calls[0]).toContain('[]');
    });

    it('records a pause event with the status change', () => {
      const database = buildDatabase();
      database.getFirstSync.mockReturnValue({ pauseEvents: '[]' });

      updateSessionStatus({ sessionId: 'session-1', status: 'paused', updatedAtMs: 300 });

      expect(database.runSync).toHaveBeenCalledWith(
        'UPDATE training_sessions SET pause_events = ? WHERE id = ?',
        JSON.stringify([{ kind: 'pause', atMs: 300 }]),
        'session-1',
      );
    });

    it('records a resume event with the status change', () => {
      const database = buildDatabase();
      database.getFirstSync.mockReturnValue({ pauseEvents: JSON.stringify([{ kind: 'pause', atMs: 300 }]) });

      updateSessionStatus({ sessionId: 'session-1', status: 'active', updatedAtMs: 900 });

      expect(database.runSync).toHaveBeenCalledWith(
        'UPDATE training_sessions SET pause_events = ? WHERE id = ?',
        JSON.stringify([
          { kind: 'pause', atMs: 300 },
          { kind: 'resume', atMs: 900 },
        ]),
        'session-1',
      );
    });

    it('never writes a partial history onto a ride recorded before pause capture', () => {
      const database = buildDatabase();
      database.getFirstSync.mockReturnValue({ pauseEvents: null });

      updateSessionStatus({ sessionId: 'session-1', status: 'paused', updatedAtMs: 300 });

      expect(database.runSync).not.toHaveBeenCalledWith(
        expect.stringContaining('pause_events = ?'),
        expect.anything(),
        expect.anything(),
      );
    });

    it('keeps the history alternating when the same status is written twice', () => {
      const database = buildDatabase();
      database.getFirstSync.mockReturnValue({ pauseEvents: JSON.stringify([{ kind: 'pause', atMs: 300 }]) });

      updateSessionStatus({ sessionId: 'session-1', status: 'paused', updatedAtMs: 500 });

      expect(database.runSync).not.toHaveBeenCalledWith(
        expect.stringContaining('pause_events = ?'),
        expect.anything(),
        expect.anything(),
      );
    });

    it('closes the recording interval of a recovered ride at its last durable second', () => {
      const database = buildDatabase();
      database.getFirstSync
        .mockReturnValueOnce(openSessionRow({ pauseEvents: '[]' }))
        .mockReturnValueOnce(openSessionRow({ status: 'paused', pauseEvents: '[]' }));

      normalizeRecoveredSessionToPaused('session-1');

      expect(database.runSync).toHaveBeenCalledWith(
        'UPDATE training_sessions SET pause_events = ? WHERE id = ?',
        JSON.stringify([{ kind: 'pause', atMs: 400 }]),
        'session-1',
      );
    });

    it('maps a stored pause history onto the session', () => {
      const database = buildDatabase();
      database.getFirstSync.mockReturnValue(
        openSessionRow({
          pauseEvents: JSON.stringify([
            { kind: 'pause', atMs: 300 },
            { kind: 'resume', atMs: 900 },
          ]),
        }),
      );

      expect(getSessionById('session-1')?.pauseEvents).toEqual([
        { kind: 'pause', atMs: 300 },
        { kind: 'resume', atMs: 900 },
      ]);
    });

    it('reports an unreadable pause history as unknown instead of throwing', () => {
      const database = buildDatabase();
      database.getFirstSync.mockReturnValue(openSessionRow({ pauseEvents: 'not-json' }));

      expect(getSessionById('session-1')?.pauseEvents).toBeNull();
    });

    it('reports a partly unreadable pause history as unknown, not as the entries that survived', () => {
      const database = buildDatabase();
      database.getFirstSync.mockReturnValue(
        openSessionRow({
          pauseEvents: JSON.stringify([
            { kind: 'pause', atMs: 300 },
            { kind: 'resume' },
            { kind: 'pause', atMs: 1500 },
          ]),
        }),
      );

      // Keeping the readable entries would report a ride that paused at 300 and
      // again at 1500 without ever resuming, which exports twenty minutes of
      // real effort as a break. Partial corruption has to be as unknown as total
      // corruption is, or a half-readable row claims more than an empty one.
      expect(getSessionById('session-1')?.pauseEvents).toBeNull();
    });

    it('never rewrites a partly unreadable pause history over the row', () => {
      const database = buildDatabase();
      database.getFirstSync.mockReturnValue({
        pauseEvents: JSON.stringify([{ kind: 'pause', atMs: 300 }, { atMs: 600 }]),
      });

      updateSessionStatus({ sessionId: 'session-1', status: 'active', updatedAtMs: 900 });

      expect(database.runSync).not.toHaveBeenCalledWith(
        expect.stringContaining('pause_events = ?'),
        expect.anything(),
        expect.anything(),
      );
    });

    it('reads back the empty history a new ride starts with', () => {
      buildRoundTripDatabase();

      createDraftSession(draftInput);

      expect(getSessionById('session-1')?.pauseEvents).toEqual([]);
    });

    it('reads back the pause history it wrote across a ride', () => {
      buildRoundTripDatabase();

      createDraftSession(draftInput);
      updateSessionStatus({ sessionId: 'session-1', status: 'paused', updatedAtMs: 700 });
      updateSessionStatus({ sessionId: 'session-1', status: 'active', updatedAtMs: 1900 });
      updateSessionStatus({ sessionId: 'session-1', status: 'paused', updatedAtMs: 2500 });

      expect(getSessionById('session-1')?.pauseEvents).toEqual([
        { kind: 'pause', atMs: 700 },
        { kind: 'resume', atMs: 1900 },
        { kind: 'pause', atMs: 2500 },
      ]);
    });
  });
});
