import { getSQLiteDatabase } from './database';
import type {
  AppendSampleInput,
  CreateDraftSessionInput,
  FinalizeSessionInput,
  PersistedDeviceSnapshot,
  PersistedTrainingSession,
  PersistedTrainingSample,
  SessionPauseEvent,
  SessionPauseEventKind,
  SessionUploadState,
  PersistedSessionStatus,
  UpdateSessionStatusInput,
} from '../../types/sessionPersistence';
import type { MetricSnapshot } from '../../types/training';

const COMPLETED_UPLOAD_STATE: SessionUploadState = 'ready';
const EMPTY_PAUSE_EVENTS = '[]';
export const STALE_SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000;

interface PersistedTrainingSessionRow {
  id: string;
  status: PersistedSessionStatus;
  startedAtMs: number;
  endedAtMs: number | null;
  elapsedSeconds: number;
  totalDistanceMeters: number;
  totalCaloriesKcal: number;
  currentSpeedKmh: number;
  currentCadenceRpm: number;
  currentPowerWatts: number;
  currentHeartRateBpm: number | null;
  currentResistanceLevel: number | null;
  currentDistanceMeters: number | null;
  savedBikeId: string | null;
  savedBikeName: string | null;
  savedHrId: string | null;
  savedHrName: string | null;
  uploadState: SessionUploadState | null;
  pauseEvents: string | null;
  withoutHeartRate: number | null;
  createdAtMs: number;
  updatedAtMs: number;
}

interface PersistedTrainingSampleRow {
  id: string;
  sessionId: string;
  sequence: number;
  recordedAtMs: number;
  elapsedSeconds: number;
  speedKmh: number;
  cadenceRpm: number;
  powerWatts: number;
  heartRateBpm: number | null;
  resistanceLevel: number | null;
  distanceMeters: number | null;
  sessionDistanceMeters: number | null;
  hasPower: number | null;
}

interface LastSampleSequenceRow {
  maxSequence: number | null;
}

function mapSampleRow(row: PersistedTrainingSampleRow): PersistedTrainingSample {
  return {
    id: row.id,
    sessionId: row.sessionId,
    sequence: row.sequence,
    recordedAtMs: row.recordedAtMs,
    elapsedSeconds: row.elapsedSeconds,
    metrics: {
      speed: row.speedKmh,
      cadence: row.cadenceRpm,
      power: row.powerWatts,
      heartRate: row.heartRateBpm,
      resistance: row.resistanceLevel,
      distance: row.distanceMeters,
    } satisfies MetricSnapshot,
    // NULL means the row predates the column, which is not the same as a ride
    // that had covered 0 m at this second. Keep the two apart.
    ...(typeof row.sessionDistanceMeters === 'number' ? { sessionDistanceMeters: row.sessionDistanceMeters } : {}),
    // NULL means the row predates the column and kept no presence at all, which
    // is not the same as a second the bike is known to have left unmeasured.
    ...(typeof row.hasPower === 'number' ? { hasPower: row.hasPower !== 0 } : {}),
  };
}

function isPauseEvent(entry: unknown): entry is SessionPauseEvent {
  if (typeof entry !== 'object' || entry === null) {
    return false;
  }
  const candidate = entry as { kind?: unknown; atMs?: unknown };
  return (
    (candidate.kind === 'pause' || candidate.kind === 'resume') &&
    typeof candidate.atMs === 'number' &&
    Number.isFinite(candidate.atMs)
  );
}

/**
 * Read a stored pause history back, or report it as unknown.
 *
 * Anything that is not a well-formed array of events reads as `null` rather
 * than throwing: a ride recorded before the column existed, and a row whose
 * JSON was corrupted, are both "cannot say how this ride was paused", and
 * neither is worth failing a history screen or a launch-time recovery over.
 *
 * One unreadable entry makes the whole array unknown, rather than narrowing it
 * to the entries that did parse. A history with an entry missing is not a
 * shorter history, it is a different ride: drop a `resume` and what is left
 * reads as "paused and never resumed", which exports real effort as a break,
 * so a partly readable row would claim more certainty than a totally unreadable
 * one. Rejecting it also keeps `appendPauseEvent` from serialising the narrowed
 * list back over the column and deleting the unreadable entries for good.
 */
function parsePauseEvents(raw: string | null | undefined): SessionPauseEvent[] | null {
  if (typeof raw !== 'string') {
    return null;
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!Array.isArray(decoded)) {
    return null;
  }

  const events: SessionPauseEvent[] = [];
  for (const entry of decoded) {
    if (!isPauseEvent(entry)) {
      return null;
    }
    events.push(entry);
  }

  return events;
}

function toDeviceSnapshot(id: string | null, name: string | null): PersistedDeviceSnapshot | null {
  if (!id || !name) {
    return null;
  }

  return { id, name };
}

function mapSessionRow(row: PersistedTrainingSessionRow): PersistedTrainingSession {
  return {
    id: row.id,
    status: row.status,
    startedAtMs: row.startedAtMs,
    endedAtMs: row.endedAtMs,
    elapsedSeconds: row.elapsedSeconds,
    totalDistanceMeters: row.totalDistanceMeters,
    totalCaloriesKcal: row.totalCaloriesKcal,
    currentMetrics: {
      speed: row.currentSpeedKmh,
      cadence: row.currentCadenceRpm,
      power: row.currentPowerWatts,
      heartRate: row.currentHeartRateBpm,
      resistance: row.currentResistanceLevel,
      distance: row.currentDistanceMeters,
    },
    savedBikeSnapshot: toDeviceSnapshot(row.savedBikeId, row.savedBikeName),
    savedHrSnapshot: toDeviceSnapshot(row.savedHrId, row.savedHrName),
    uploadState: row.uploadState,
    pauseEvents: parsePauseEvents(row.pauseEvents),
    ...(row.withoutHeartRate === 1 ? { withoutHeartRate: true } : {}),
    createdAtMs: row.createdAtMs,
    updatedAtMs: row.updatedAtMs,
  };
}

export function createDraftSession(input: CreateDraftSessionInput): void {
  const database = getSQLiteDatabase();
  database.runSync(
    `INSERT INTO training_sessions (
      id,
      status,
      started_at_ms,
      ended_at_ms,
      elapsed_seconds,
      total_distance_meters,
      total_calories_kcal,
      current_speed_kmh,
      current_cadence_rpm,
      current_power_watts,
      current_heart_rate_bpm,
      current_resistance_level,
      current_distance_meters,
      saved_bike_id,
      saved_bike_name,
      saved_hr_id,
      saved_hr_name,
      upload_state,
      pause_events,
      created_at_ms,
      updated_at_ms,
      without_heart_rate
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    input.sessionId,
    'active',
    input.startedAtMs,
    null,
    input.elapsedSeconds,
    input.totalDistanceMeters,
    input.totalCaloriesKcal,
    input.currentMetrics.speed,
    input.currentMetrics.cadence,
    input.currentMetrics.power,
    input.currentMetrics.heartRate,
    input.currentMetrics.resistance,
    input.currentMetrics.distance,
    input.savedBikeSnapshot?.id ?? null,
    input.savedBikeSnapshot?.name ?? null,
    input.savedHrSnapshot?.id ?? null,
    input.savedHrSnapshot?.name ?? null,
    null,
    // A ride starts with a known-empty pause history: every later pause and
    // resume is appended to it, so the export never has to guess.
    EMPTY_PAUSE_EVENTS,
    input.startedAtMs,
    input.startedAtMs,
    input.withoutHeartRate ? 1 : null,
  );
}

export function appendSample(input: AppendSampleInput): void {
  const database = getSQLiteDatabase();
  database.withTransactionSync(() => {
    database.runSync(
      `INSERT INTO training_session_samples (
        id,
        session_id,
        sequence,
        recorded_at_ms,
        elapsed_seconds,
        speed_kmh,
        cadence_rpm,
        power_watts,
        heart_rate_bpm,
        resistance_level,
        distance_meters,
        session_distance_meters,
        has_power
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      input.sampleId,
      input.sessionId,
      input.sequence,
      input.recordedAtMs,
      input.elapsedSeconds,
      input.currentMetrics.speed,
      input.currentMetrics.cadence,
      input.currentMetrics.power,
      input.currentMetrics.heartRate,
      input.currentMetrics.resistance,
      input.currentMetrics.distance,
      input.totalDistanceMeters,
      input.hasPower ? 1 : 0,
    );

    database.runSync(
      `UPDATE training_sessions
       SET elapsed_seconds = ?,
           total_distance_meters = ?,
           total_calories_kcal = ?,
           current_speed_kmh = ?,
           current_cadence_rpm = ?,
           current_power_watts = ?,
           current_heart_rate_bpm = ?,
           current_resistance_level = ?,
           current_distance_meters = ?,
           updated_at_ms = ?
       WHERE id = ?`,
      input.elapsedSeconds,
      input.totalDistanceMeters,
      input.totalCaloriesKcal,
      input.currentMetrics.speed,
      input.currentMetrics.cadence,
      input.currentMetrics.power,
      input.currentMetrics.heartRate,
      input.currentMetrics.resistance,
      input.currentMetrics.distance,
      input.recordedAtMs,
      input.sessionId,
    );
  });
}

interface SessionPauseEventsRow {
  pauseEvents: string | null;
}

type SQLiteDatabase = ReturnType<typeof getSQLiteDatabase>;

function readPauseEvents(database: SQLiteDatabase, sessionId: string): SessionPauseEvent[] | null {
  const row = database.getFirstSync<SessionPauseEventsRow>(
    'SELECT pause_events AS pauseEvents FROM training_sessions WHERE id = ?',
    sessionId,
  );

  return row ? parsePauseEvents(row.pauseEvents) : null;
}

/**
 * Append one pause or resume to a ride's history.
 *
 * Refuses two things so the stored history is always readable as a list of
 * intervals: it never starts a history that is unknown (a ride recorded before
 * the app kept one, where a lone event would imply an active duration nothing
 * supports), and it never writes the same kind twice in a row, so the history
 * stays strictly alternating however many times a caller reports the same
 * transition.
 */
function appendPauseEvent(
  database: SQLiteDatabase,
  sessionId: string,
  current: readonly SessionPauseEvent[] | null,
  kind: SessionPauseEventKind,
  atMs: number,
): void {
  if (current === null) {
    return;
  }

  const last = current[current.length - 1];
  if (last === undefined ? kind !== 'pause' : last.kind === kind) {
    return;
  }

  database.runSync(
    'UPDATE training_sessions SET pause_events = ? WHERE id = ?',
    JSON.stringify([...current, { kind, atMs }]),
    sessionId,
  );
}

/**
 * Move a ride between recording and paused, and record the moment it happened.
 *
 * The two are one write: a status change to `paused` IS the start of a paused
 * interval and a change to `active` IS its end, so splitting them would let a
 * ride's status and its history disagree about the effort it contains.
 */
export function updateSessionStatus(input: UpdateSessionStatusInput): void {
  const database = getSQLiteDatabase();
  database.withTransactionSync(() => {
    const pauseEvents = readPauseEvents(database, input.sessionId);

    database.runSync(
      'UPDATE training_sessions SET status = ?, updated_at_ms = ? WHERE id = ?',
      input.status,
      input.updatedAtMs,
      input.sessionId,
    );

    if (input.withoutHeartRate) {
      database.runSync('UPDATE training_sessions SET without_heart_rate = 1 WHERE id = ?', input.sessionId);
    }

    appendPauseEvent(
      database,
      input.sessionId,
      pauseEvents,
      input.status === 'paused' ? 'pause' : 'resume',
      input.updatedAtMs,
    );
  });
}

export function markSessionWithoutHeartRate(sessionId: string, updatedAtMs: number): void {
  getSQLiteDatabase().runSync(
    'UPDATE training_sessions SET without_heart_rate = 1, updated_at_ms = ? WHERE id = ?',
    updatedAtMs,
    sessionId,
  );
}

export function finalizeSession(input: FinalizeSessionInput): void {
  const database = getSQLiteDatabase();
  database.runSync(
    `UPDATE training_sessions
     SET status = ?,
         ended_at_ms = ?,
         elapsed_seconds = ?,
         total_distance_meters = ?,
         total_calories_kcal = ?,
         current_speed_kmh = ?,
         current_cadence_rpm = ?,
         current_power_watts = ?,
         current_heart_rate_bpm = ?,
         current_resistance_level = ?,
         current_distance_meters = ?,
         upload_state = ?,
         updated_at_ms = ?
     WHERE id = ?`,
    'finished',
    input.endedAtMs,
    input.elapsedSeconds,
    input.totalDistanceMeters,
    input.totalCaloriesKcal,
    input.currentMetrics.speed,
    input.currentMetrics.cadence,
    input.currentMetrics.power,
    input.currentMetrics.heartRate,
    input.currentMetrics.resistance,
    input.currentMetrics.distance,
    COMPLETED_UPLOAD_STATE,
    input.updatedAtMs,
    input.sessionId,
  );
}

function deleteSessionById(sessionId: string): void {
  const database = getSQLiteDatabase();
  database.withTransactionSync(() => {
    database.runSync('DELETE FROM session_provider_uploads WHERE session_id = ?', sessionId);
    database.runSync('DELETE FROM training_session_samples WHERE session_id = ?', sessionId);
    database.runSync('DELETE FROM training_sessions WHERE id = ?', sessionId);
  });
}

export function discardDraftSession(sessionId: string): void {
  deleteSessionById(sessionId);
}

const SESSION_SELECT_COLUMNS = `
  id,
  status,
  started_at_ms AS startedAtMs,
  ended_at_ms AS endedAtMs,
  elapsed_seconds AS elapsedSeconds,
  total_distance_meters AS totalDistanceMeters,
  total_calories_kcal AS totalCaloriesKcal,
  current_speed_kmh AS currentSpeedKmh,
  current_cadence_rpm AS currentCadenceRpm,
  current_power_watts AS currentPowerWatts,
  current_heart_rate_bpm AS currentHeartRateBpm,
  current_resistance_level AS currentResistanceLevel,
  current_distance_meters AS currentDistanceMeters,
  saved_bike_id AS savedBikeId,
  saved_bike_name AS savedBikeName,
  saved_hr_id AS savedHrId,
  saved_hr_name AS savedHrName,
  upload_state AS uploadState,
  pause_events AS pauseEvents,
  without_heart_rate AS withoutHeartRate,
  created_at_ms AS createdAtMs,
  updated_at_ms AS updatedAtMs
`;

export function getLatestOpenSession(): PersistedTrainingSession | null {
  const database = getSQLiteDatabase();
  const row = database.getFirstSync<PersistedTrainingSessionRow>(
    `SELECT ${SESSION_SELECT_COLUMNS}
     FROM training_sessions
     WHERE status IN (?, ?)
     ORDER BY updated_at_ms DESC
     LIMIT 1`,
    'active',
    'paused',
  );

  return row ? mapSessionRow(row) : null;
}

export function finalizeStaleOpenSessions(nowMs: number, maxAgeMs: number): PersistedTrainingSession[] {
  const database = getSQLiteDatabase();
  const staleBeforeMs = nowMs - maxAgeMs;

  const rows = database.getAllSync<PersistedTrainingSessionRow>(
    `SELECT ${SESSION_SELECT_COLUMNS}
     FROM training_sessions
     WHERE status IN (?, ?)
       AND updated_at_ms < ?
     ORDER BY updated_at_ms ASC`,
    'active',
    'paused',
    staleBeforeMs,
  );

  database.withTransactionSync(() => {
    for (const row of rows) {
      finalizeSession({
        sessionId: row.id,
        endedAtMs: row.updatedAtMs,
        updatedAtMs: row.updatedAtMs,
        elapsedSeconds: row.elapsedSeconds,
        totalDistanceMeters: row.totalDistanceMeters,
        totalCaloriesKcal: row.totalCaloriesKcal,
        currentMetrics: {
          speed: row.currentSpeedKmh,
          cadence: row.currentCadenceRpm,
          power: row.currentPowerWatts,
          heartRate: row.currentHeartRateBpm,
          resistance: row.currentResistanceLevel,
          distance: row.currentDistanceMeters,
        },
      });
    }
  });

  return rows
    .map((row) => getSessionById(row.id))
    .filter((session): session is PersistedTrainingSession => session !== null);
}

export function normalizeRecoveredSessionToPaused(sessionId: string): PersistedTrainingSession | null {
  const session = getSessionById(sessionId);
  if (!session || session.status === 'finished') {
    return null;
  }

  if (session.status === 'paused') {
    return session;
  }

  const database = getSQLiteDatabase();
  database.withTransactionSync(() => {
    database.runSync(
      'UPDATE training_sessions SET status = ? WHERE id = ? AND status = ?',
      'paused',
      sessionId,
      'active',
    );

    // The app died while the ride was still recording, so no pause was ever
    // reported. The last durable second is when the effort actually stopped:
    // everything from there to the user's resume is time off the bike.
    appendPauseEvent(database, sessionId, session.pauseEvents ?? null, 'pause', session.updatedAtMs);
  });

  return getSessionById(sessionId);
}

export function getSessionById(sessionId: string): PersistedTrainingSession | null {
  const database = getSQLiteDatabase();
  const row = database.getFirstSync<PersistedTrainingSessionRow>(
    `SELECT ${SESSION_SELECT_COLUMNS}
     FROM training_sessions
     WHERE id = ?`,
    sessionId,
  );

  return row ? mapSessionRow(row) : null;
}

/** Finished rides that started in `[fromMs, toMs)`, newest first: a bounded read for Home's week. */
export function getFinishedSessionsStartedBetween(fromMs: number, toMs: number): PersistedTrainingSession[] {
  const database = getSQLiteDatabase();
  const rows = database.getAllSync<PersistedTrainingSessionRow>(
    `SELECT ${SESSION_SELECT_COLUMNS}
     FROM training_sessions
     WHERE status = ? AND started_at_ms >= ? AND started_at_ms < ?
     ORDER BY started_at_ms DESC`,
    'finished',
    fromMs,
    toMs,
  );

  return rows.map(mapSessionRow);
}

export function getLatestFinishedSession(): PersistedTrainingSession | null {
  const database = getSQLiteDatabase();
  const row = database.getFirstSync<PersistedTrainingSessionRow>(
    `SELECT ${SESSION_SELECT_COLUMNS}
     FROM training_sessions
     WHERE status = ?
     ORDER BY ended_at_ms DESC
     LIMIT 1`,
    'finished',
  );

  return row ? mapSessionRow(row) : null;
}

export function getFinishedSessions(): PersistedTrainingSession[] {
  const database = getSQLiteDatabase();
  const rows = database.getAllSync<PersistedTrainingSessionRow>(
    `SELECT ${SESSION_SELECT_COLUMNS}
     FROM training_sessions
     WHERE status = ?
     ORDER BY ended_at_ms DESC`,
    'finished',
  );

  return rows.map(mapSessionRow);
}

export function getSamplesBySessionId(sessionId: string): PersistedTrainingSample[] {
  const database = getSQLiteDatabase();
  const rows = database.getAllSync<PersistedTrainingSampleRow>(
    `SELECT
       id,
       session_id AS sessionId,
       sequence,
       recorded_at_ms AS recordedAtMs,
       elapsed_seconds AS elapsedSeconds,
       speed_kmh AS speedKmh,
       cadence_rpm AS cadenceRpm,
       power_watts AS powerWatts,
       heart_rate_bpm AS heartRateBpm,
       resistance_level AS resistanceLevel,
       distance_meters AS distanceMeters,
       session_distance_meters AS sessionDistanceMeters,
       has_power AS hasPower
     FROM training_session_samples
     WHERE session_id = ?
     ORDER BY sequence ASC`,
    sessionId,
  );

  return rows.map(mapSampleRow);
}

export function getLastSampleSequence(sessionId: string): number {
  const database = getSQLiteDatabase();
  const row = database.getFirstSync<LastSampleSequenceRow>(
    `SELECT MAX(sequence) AS maxSequence
     FROM training_session_samples
     WHERE session_id = ?`,
    sessionId,
  );

  return row?.maxSequence ?? -1;
}

export function deleteSession(sessionId: string): void {
  deleteSessionById(sessionId);
}

export function updateUploadState(sessionId: string, uploadState: SessionUploadState): void {
  const database = getSQLiteDatabase();
  database.runSync(
    'UPDATE training_sessions SET upload_state = ?, updated_at_ms = ? WHERE id = ?',
    uploadState,
    Date.now(),
    sessionId,
  );
}
