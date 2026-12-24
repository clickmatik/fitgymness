import type { Db, SqlValue } from '@/db/types';
import { newId as defaultNewId } from '@/lib/id';
import { nowIso as defaultNowIso } from '@/lib/time';

import type { ProgressSetInput } from '../domain/progress';
import { nextSide } from '../domain/sides';
import type { StatsSession, StatsSet } from '../domain/stats';
import type {
  HistoricalSet,
  SetSide,
  SetType,
  WorkoutExercise,
  WorkoutSession,
  WorkoutSet,
} from '../domain/types';

interface SessionRow {
  id: string;
  name: string;
  status: WorkoutSession['status'];
  started_at: string;
  ended_at: string | null;
  notes: string;
  routine_id: string | null;
}
interface ExerciseRow {
  id: string;
  session_id: string;
  exercise_id: string;
  position: number;
  notes: string;
  superset_id: string | null;
}
interface SetRow {
  id: string;
  workout_exercise_id: string;
  position: number;
  set_type: SetType;
  weight_kg: number | null;
  reps: number | null;
  duration_seconds: number | null;
  distance_meters: number | null;
  rir: number | null;
  rpe: number | null;
  side: SetSide | null;
  completed: number;
  completed_at: string | null;
}

export type SetPatch = Partial<
  Pick<WorkoutSet, 'setType' | 'weightKg' | 'reps' | 'durationSeconds' | 'distanceMeters' | 'rir' | 'rpe' | 'side' | 'completed'>
>;

export interface SessionSummaryRow {
  id: string;
  name: string;
  startedAt: string;
  endedAt: string | null;
  exerciseCount: number;
  setCount: number;
  volumeKg: number;
}

export interface TrainedExerciseRow {
  exerciseId: string;
  sessionCount: number;
  lastStartedAt: string;
}

export interface RepositoryDeps {
  newId?: () => string;
  nowIso?: () => string;
}

const COUNTED = "('working','drop','failure')";

/**
 * Local (SQLite) persistence for workout logging. Every mutation is written
 * immediately, so an app kill never loses more than the keystroke in flight.
 * All rows are soft-deleted to keep the future sync outbox consistent.
 */
export class WorkoutRepository {
  private readonly newId: () => string;
  private readonly nowIso: () => string;

  constructor(
    private readonly db: Db,
    deps: RepositoryDeps = {},
  ) {
    this.newId = deps.newId ?? defaultNewId;
    this.nowIso = deps.nowIso ?? defaultNowIso;
  }

  // ---------- Sessions ----------

  async startSession(name: string, routineId: string | null = null): Promise<WorkoutSession> {
    const existing = await this.getActiveSession();
    if (existing) return existing; // only one active workout at a time
    const id = this.newId();
    const now = this.nowIso();
    await this.db.runAsync(
      `INSERT INTO workout_sessions (id, name, status, started_at, routine_id, created_at, updated_at)
       VALUES (?, ?, 'active', ?, ?, ?, ?)`,
      [id, name.trim().slice(0, 80) || name, now, routineId, now, now],
    );
    return (await this.getSession(id)) as WorkoutSession;
  }

  async getActiveSession(): Promise<WorkoutSession | null> {
    const row = await this.db.getFirstAsync<{ id: string }>(
      `SELECT id FROM workout_sessions WHERE status = 'active' AND deleted_at IS NULL
       ORDER BY started_at DESC LIMIT 1`,
      [],
    );
    return row ? this.getSession(row.id) : null;
  }

  async getSession(id: string): Promise<WorkoutSession | null> {
    const s = await this.db.getFirstAsync<SessionRow>(
      `SELECT id, name, status, started_at, ended_at, notes, routine_id FROM workout_sessions
       WHERE id = ? AND deleted_at IS NULL`,
      [id],
    );
    if (!s) return null;
    const exRows = await this.db.getAllAsync<ExerciseRow>(
      `SELECT id, session_id, exercise_id, position, notes, superset_id FROM workout_exercises
       WHERE session_id = ? AND deleted_at IS NULL ORDER BY position ASC`,
      [id],
    );
    const setRows = await this.db.getAllAsync<SetRow>(
      `SELECT ws.id, ws.workout_exercise_id, ws.position, ws.set_type, ws.weight_kg, ws.reps,
              ws.duration_seconds, ws.distance_meters, ws.rir, ws.rpe, ws.side, ws.completed, ws.completed_at
       FROM workout_sets ws
       JOIN workout_exercises we ON we.id = ws.workout_exercise_id
       WHERE we.session_id = ? AND ws.deleted_at IS NULL AND we.deleted_at IS NULL
       ORDER BY ws.position ASC`,
      [id],
    );
    const setsByExercise = new Map<string, WorkoutSet[]>();
    for (const r of setRows) {
      const list = setsByExercise.get(r.workout_exercise_id) ?? [];
      list.push(mapSet(r));
      setsByExercise.set(r.workout_exercise_id, list);
    }
    const exercises: WorkoutExercise[] = exRows.map((r) => ({
      id: r.id,
      sessionId: r.session_id,
      exerciseId: r.exercise_id,
      position: r.position,
      notes: r.notes,
      supersetId: r.superset_id ?? null,
      sets: setsByExercise.get(r.id) ?? [],
    }));
    return {
      id: s.id,
      name: s.name,
      status: s.status,
      startedAt: s.started_at,
      endedAt: s.ended_at,
      notes: s.notes,
      routineId: s.routine_id ?? null,
      exercises,
    };
  }

  async renameSession(id: string, name: string): Promise<void> {
    await this.touch('workout_sessions', id, 'name = ?', [name.trim().slice(0, 80)]);
  }

  async setSessionNotes(id: string, notes: string): Promise<void> {
    await this.touch('workout_sessions', id, 'notes = ?', [notes.slice(0, 2000)]);
  }

  /**
   * Moves a finished workout in time (date, start, duration). Set completion times move
   * by the same offset so they stay inside the workout. Returns false if the session is
   * not a completed one or the times are inconsistent.
   */
  async setSessionTimes(id: string, startedAt: string, endedAt: string | null): Promise<boolean> {
    if (endedAt && endedAt < startedAt) return false;
    const current = await this.db.getFirstAsync<{ started_at: string }>(
      `SELECT started_at FROM workout_sessions WHERE id = ? AND status = 'completed' AND deleted_at IS NULL`,
      [id],
    );
    if (!current) return false;
    const offset = Date.parse(startedAt) - Date.parse(current.started_at);
    const now = this.nowIso();
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `UPDATE workout_sessions SET started_at = ?, ended_at = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`,
        [startedAt, endedAt, now, id],
      );
      if (offset === 0) return;
      const sets = await this.db.getAllAsync<{ id: string; completed_at: string }>(
        `SELECT ws.id, ws.completed_at FROM workout_sets ws
         JOIN workout_exercises we ON we.id = ws.workout_exercise_id
         WHERE we.session_id = ? AND ws.completed_at IS NOT NULL AND ws.deleted_at IS NULL`,
        [id],
      );
      for (const set of sets) {
        const moved = new Date(Date.parse(set.completed_at) + offset).toISOString();
        await this.db.runAsync(`UPDATE workout_sets SET completed_at = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`, [moved, now, set.id]);
      }
    });
    return true;
  }

  /** Completes the session. Incomplete sets are kept but never count toward volume or records. */
  async finishSession(id: string): Promise<void> {
    const now = this.nowIso();
    await this.db.runAsync(
      `UPDATE workout_sessions SET status = 'completed', ended_at = ?, updated_at = ?, sync_status = 'pending'
       WHERE id = ? AND status = 'active'`,
      [now, now, id],
    );
  }

  async discardSession(id: string): Promise<void> {
    const now = this.nowIso();
    await this.db.runAsync(
      `UPDATE workout_sessions SET status = 'discarded', deleted_at = ?, updated_at = ?, sync_status = 'pending'
       WHERE id = ?`,
      [now, now, id],
    );
  }

  /**
   * Soft-deletes a completed session with its exercises and sets (all synced
   * as tombstones). Records and stats are derived, so they follow automatically.
   */
  async deleteCompletedSession(id: string): Promise<boolean> {
    const s = await this.db.getFirstAsync<{ status: string }>(
      `SELECT status FROM workout_sessions WHERE id = ? AND deleted_at IS NULL`,
      [id],
    );
    if (!s || s.status !== 'completed') return false;
    const now = this.nowIso();
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `UPDATE workout_sets SET deleted_at = ?, updated_at = ?, sync_status = 'pending'
         WHERE deleted_at IS NULL AND workout_exercise_id IN (SELECT id FROM workout_exercises WHERE session_id = ?)`,
        [now, now, id],
      );
      await this.db.runAsync(
        `UPDATE workout_exercises SET deleted_at = ?, updated_at = ?, sync_status = 'pending'
         WHERE session_id = ? AND deleted_at IS NULL`,
        [now, now, id],
      );
      await this.db.runAsync(
        `UPDATE workout_sessions SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`,
        [now, now, id],
      );
    });
    return true;
  }

  async listCompletedSessions(limit = 20): Promise<SessionSummaryRow[]> {
    return this.summaryRows('', [], limit);
  }

  /** Completed workouts that started in [fromIso, toIso), newest first (history by month). */
  async listCompletedSessionsBetween(fromIso: string, toIso: string): Promise<SessionSummaryRow[]> {
    return this.summaryRows('AND s.started_at >= ? AND s.started_at < ?', [fromIso, toIso], 500);
  }

  private async summaryRows(extraWhere: string, params: string[], limit: number): Promise<SessionSummaryRow[]> {
    const rows = await this.db.getAllAsync<{
      id: string;
      name: string;
      started_at: string;
      ended_at: string | null;
      exercise_count: number;
      set_count: number | null;
      volume_kg: number | null;
    }>(
      `SELECT s.id, s.name, s.started_at, s.ended_at,
         (SELECT COUNT(*) FROM workout_exercises we WHERE we.session_id = s.id AND we.deleted_at IS NULL) AS exercise_count,
         (SELECT COUNT(*) FROM workout_sets ws JOIN workout_exercises we ON we.id = ws.workout_exercise_id
            WHERE we.session_id = s.id AND ws.deleted_at IS NULL AND we.deleted_at IS NULL
              AND ws.completed = 1 AND ws.set_type IN ${COUNTED}) AS set_count,
         (SELECT SUM(ws.weight_kg * ws.reps) FROM workout_sets ws JOIN workout_exercises we ON we.id = ws.workout_exercise_id
            WHERE we.session_id = s.id AND ws.deleted_at IS NULL AND we.deleted_at IS NULL
              AND ws.completed = 1 AND ws.set_type IN ${COUNTED}) AS volume_kg
       FROM workout_sessions s
       WHERE s.status = 'completed' AND s.deleted_at IS NULL ${extraWhere}
       ORDER BY s.started_at DESC LIMIT ?`,
      [...params, limit],
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      startedAt: r.started_at,
      endedAt: r.ended_at,
      exerciseCount: r.exercise_count,
      setCount: r.set_count ?? 0,
      volumeKg: r.volume_kg ?? 0,
    }));
  }

  /** ISO start timestamps of completed sessions since `sinceIso` (for consistency stats). */
  async completedSessionDatesSince(sinceIso: string): Promise<string[]> {
    return (await this.completedSessionsSince(sinceIso)).map((r) => r.startedAt);
  }

  /** Completed workouts since a timestamp: start time and the routine they came from (weekly plan). */
  async completedSessionsSince(sinceIso: string): Promise<{ startedAt: string; routineId: string | null }[]> {
    const rows = await this.db.getAllAsync<{ started_at: string; routine_id: string | null }>(
      `SELECT started_at, routine_id FROM workout_sessions
       WHERE status = 'completed' AND deleted_at IS NULL AND started_at >= ?
       ORDER BY started_at ASC`,
      [sinceIso],
    );
    return rows.map((r) => ({ startedAt: r.started_at, routineId: r.routine_id ?? null }));
  }

  // ---------- Exercises within a session ----------

  async addExercise(sessionId: string, exerciseId: string, supersetId: string | null = null): Promise<string> {
    const row = await this.db.getFirstAsync<{ maxPos: number | null }>(
      `SELECT MAX(position) AS maxPos FROM workout_exercises WHERE session_id = ? AND deleted_at IS NULL`,
      [sessionId],
    );
    const id = this.newId();
    const now = this.nowIso();
    await this.db.runAsync(
      `INSERT INTO workout_exercises (id, session_id, exercise_id, position, superset_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, sessionId, exerciseId, (row?.maxPos ?? -1) + 1, supersetId, now, now],
    );
    return id;
  }

  async removeExercise(workoutExerciseId: string): Promise<void> {
    const now = this.nowIso();
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `UPDATE workout_sets SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE workout_exercise_id = ?`,
        [now, now, workoutExerciseId],
      );
      await this.db.runAsync(
        `UPDATE workout_exercises SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`,
        [now, now, workoutExerciseId],
      );
    });
  }

  /**
   * Replaces the exercise of a workout row that has no completed set: its planned sets are
   * removed (the caller adds fresh ones for the new exercise). Returns false if a set is done.
   */
  async replaceExercise(workoutExerciseId: string, exerciseId: string): Promise<boolean> {
    const done = await this.db.getFirstAsync<{ n: number }>(
      `SELECT COUNT(*) AS n FROM workout_sets WHERE workout_exercise_id = ? AND deleted_at IS NULL AND completed = 1`,
      [workoutExerciseId],
    );
    if ((done?.n ?? 0) > 0) return false;
    const now = this.nowIso();
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `UPDATE workout_sets SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE workout_exercise_id = ? AND deleted_at IS NULL`,
        [now, now, workoutExerciseId],
      );
      await this.db.runAsync(
        `UPDATE workout_exercises SET exercise_id = ?, updated_at = ?, sync_status = 'pending' WHERE id = ? AND deleted_at IS NULL`,
        [exerciseId, now, workoutExerciseId],
      );
    });
    return true;
  }

  async setExerciseNotes(workoutExerciseId: string, notes: string): Promise<void> {
    await this.touch('workout_exercises', workoutExerciseId, 'notes = ?', [notes.slice(0, 1000)]);
  }

  /** Applies superset group changes (from the supersets domain) in one transaction. */
  async setSupersets(changes: readonly { id: string; supersetId: string | null }[]): Promise<void> {
    if (changes.length === 0) return;
    const now = this.nowIso();
    await this.db.withTransactionAsync(async () => {
      for (const c of changes) {
        await this.db.runAsync(
          `UPDATE workout_exercises SET superset_id = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`,
          [c.supersetId, now, c.id],
        );
      }
    });
  }

  /** Swaps the exercise with its neighbour. No-op at the edges. */
  async moveExercise(workoutExerciseId: string, direction: -1 | 1): Promise<void> {
    const current = await this.db.getFirstAsync<{ session_id: string; position: number }>(
      `SELECT session_id, position FROM workout_exercises WHERE id = ? AND deleted_at IS NULL`,
      [workoutExerciseId],
    );
    if (!current) return;
    const neighbour = await this.db.getFirstAsync<{ id: string; position: number }>(
      direction < 0
        ? `SELECT id, position FROM workout_exercises WHERE session_id = ? AND deleted_at IS NULL AND position < ? ORDER BY position DESC LIMIT 1`
        : `SELECT id, position FROM workout_exercises WHERE session_id = ? AND deleted_at IS NULL AND position > ? ORDER BY position ASC LIMIT 1`,
      [current.session_id, current.position],
    );
    if (!neighbour) return;
    const now = this.nowIso();
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `UPDATE workout_exercises SET position = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`,
        [neighbour.position, now, workoutExerciseId],
      );
      await this.db.runAsync(
        `UPDATE workout_exercises SET position = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`,
        [current.position, now, neighbour.id],
      );
    });
  }

  // ---------- Sets ----------

  /** Adds a set, pre-filled from the previous set of the same exercise for fast logging. */
  async addSet(workoutExerciseId: string, prefill: SetPatch = {}): Promise<string> {
    const last = await this.db.getFirstAsync<SetRow>(
      `SELECT * FROM workout_sets WHERE workout_exercise_id = ? AND deleted_at IS NULL
       ORDER BY position DESC LIMIT 1`,
      [workoutExerciseId],
    );
    const id = this.newId();
    const now = this.nowIso();
    const setType = prefill.setType ?? (last?.set_type === 'warmup' ? 'working' : (last?.set_type ?? 'working'));
    await this.db.runAsync(
      `INSERT INTO workout_sets (id, workout_exercise_id, position, set_type, weight_kg, reps,
         duration_seconds, distance_meters, rir, rpe, side, completed, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [
        id,
        workoutExerciseId,
        (last?.position ?? -1) + 1,
        setType,
        prefill.weightKg ?? last?.weight_kg ?? null,
        prefill.reps ?? last?.reps ?? null,
        prefill.durationSeconds ?? last?.duration_seconds ?? null,
        prefill.distanceMeters ?? last?.distance_meters ?? null,
        prefill.rir ?? null,
        prefill.rpe ?? null,
        // Unilateral logging alternates sides: after a left set comes a right one.
        prefill.side !== undefined ? prefill.side : nextSide(last?.side),
        now,
        now,
      ],
    );
    return id;
  }

  async updateSet(setId: string, patch: SetPatch): Promise<void> {
    const assignments: string[] = [];
    const params: SqlValue[] = [];
    const map: Record<keyof SetPatch, string> = {
      setType: 'set_type',
      weightKg: 'weight_kg',
      reps: 'reps',
      durationSeconds: 'duration_seconds',
      distanceMeters: 'distance_meters',
      rir: 'rir',
      rpe: 'rpe',
      side: 'side',
      completed: 'completed',
    };
    for (const key of Object.keys(patch) as (keyof SetPatch)[]) {
      const value = patch[key];
      if (value === undefined) continue;
      assignments.push(`${map[key]} = ?`);
      params.push(typeof value === 'boolean' ? (value ? 1 : 0) : value);
    }
    if (patch.completed !== undefined) {
      assignments.push('completed_at = ?');
      params.push(patch.completed ? this.nowIso() : null);
    }
    if (assignments.length === 0) return;
    await this.touch('workout_sets', setId, assignments.join(', '), params);
  }

  async removeSet(setId: string): Promise<void> {
    const now = this.nowIso();
    await this.db.runAsync(
      `UPDATE workout_sets SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`,
      [now, now, setId],
    );
  }

  // ---------- History ----------

  /** Completed, counted sets for an exercise from completed sessions (optionally excluding one). */
  async getExerciseHistory(exerciseId: string, excludeSessionId?: string): Promise<HistoricalSet[]> {
    const rows = await this.db.getAllAsync<{
      session_id: string;
      set_type: SetType;
      weight_kg: number | null;
      reps: number | null;
      duration_seconds: number | null;
      completed_at: string | null;
    }>(
      `SELECT we.session_id, ws.set_type, ws.weight_kg, ws.reps, ws.duration_seconds, ws.completed_at
       FROM workout_sets ws
       JOIN workout_exercises we ON we.id = ws.workout_exercise_id
       JOIN workout_sessions s ON s.id = we.session_id
       WHERE we.exercise_id = ? AND s.status = 'completed' AND s.id != ?
         AND s.deleted_at IS NULL AND we.deleted_at IS NULL AND ws.deleted_at IS NULL
         AND ws.completed = 1
       ORDER BY s.started_at ASC, ws.position ASC`,
      [exerciseId, excludeSessionId ?? ''],
    );
    return rows.map((r) => ({
      sessionId: r.session_id,
      exerciseId,
      setType: r.set_type,
      weightKg: r.weight_kg,
      reps: r.reps,
      durationSeconds: r.duration_seconds,
      completedAt: r.completed_at,
    }));
  }

  /** Exercises with at least one completed counted set, most recently trained first. */
  async listTrainedExercises(limit = 50): Promise<TrainedExerciseRow[]> {
    const rows = await this.db.getAllAsync<{ exercise_id: string; session_count: number; last_started_at: string }>(
      `SELECT we.exercise_id, COUNT(DISTINCT s.id) AS session_count, MAX(s.started_at) AS last_started_at
       FROM workout_sets ws
       JOIN workout_exercises we ON we.id = ws.workout_exercise_id
       JOIN workout_sessions s ON s.id = we.session_id
       WHERE s.status = 'completed' AND s.deleted_at IS NULL AND we.deleted_at IS NULL
         AND ws.deleted_at IS NULL AND ws.completed = 1 AND ws.set_type IN ${COUNTED}
       GROUP BY we.exercise_id
       ORDER BY last_started_at DESC, we.exercise_id ASC
       LIMIT ?`,
      [limit],
    );
    return rows.map((r) => ({ exerciseId: r.exercise_id, sessionCount: r.session_count, lastStartedAt: r.last_started_at }));
  }

  /** Completed sets of an exercise with their session's start time, for progress charts. */
  async getExerciseProgressSets(exerciseId: string): Promise<ProgressSetInput[]> {
    const rows = await this.db.getAllAsync<{
      session_id: string;
      started_at: string;
      set_type: SetType;
      weight_kg: number | null;
      reps: number | null;
      duration_seconds: number | null;
    }>(
      `SELECT s.id AS session_id, s.started_at, ws.set_type, ws.weight_kg, ws.reps, ws.duration_seconds
       FROM workout_sets ws
       JOIN workout_exercises we ON we.id = ws.workout_exercise_id
       JOIN workout_sessions s ON s.id = we.session_id
       WHERE we.exercise_id = ? AND s.status = 'completed'
         AND s.deleted_at IS NULL AND we.deleted_at IS NULL AND ws.deleted_at IS NULL
         AND ws.completed = 1
       ORDER BY s.started_at ASC, ws.position ASC`,
      [exerciseId],
    );
    return rows.map((r) => ({
      sessionId: r.session_id,
      sessionStartedAt: r.started_at,
      setType: r.set_type,
      weightKg: r.weight_kg,
      reps: r.reps,
      durationSeconds: r.duration_seconds,
    }));
  }

  /** Every completed set of completed sessions, with its exercise id (for records across exercises). */
  async getAllProgressSets(): Promise<(ProgressSetInput & { exerciseId: string })[]> {
    const rows = await this.db.getAllAsync<{
      exercise_id: string;
      session_id: string;
      started_at: string;
      set_type: SetType;
      weight_kg: number | null;
      reps: number | null;
      duration_seconds: number | null;
    }>(
      `SELECT we.exercise_id, s.id AS session_id, s.started_at, ws.set_type, ws.weight_kg, ws.reps, ws.duration_seconds
       FROM workout_sets ws
       JOIN workout_exercises we ON we.id = ws.workout_exercise_id
       JOIN workout_sessions s ON s.id = we.session_id
       WHERE s.status = 'completed'
         AND s.deleted_at IS NULL AND we.deleted_at IS NULL AND ws.deleted_at IS NULL
         AND ws.completed = 1
       ORDER BY s.started_at ASC, we.position ASC, ws.position ASC`,
      [],
    );
    return rows.map((r) => ({
      exerciseId: r.exercise_id,
      sessionId: r.session_id,
      sessionStartedAt: r.started_at,
      setType: r.set_type,
      weightKg: r.weight_kg,
      reps: r.reps,
      durationSeconds: r.duration_seconds,
    }));
  }

  /** Completed sessions and their sets since `sinceIso` (all time when null), for statistics. */
  async getStatsData(sinceIso: string | null): Promise<{ sessions: StatsSession[]; sets: StatsSet[] }> {
    const since = sinceIso ?? '';
    const sessions = await this.db.getAllAsync<{ id: string; started_at: string; ended_at: string | null }>(
      `SELECT id, started_at, ended_at FROM workout_sessions
       WHERE status = 'completed' AND deleted_at IS NULL AND started_at >= ?
       ORDER BY started_at ASC`,
      [since],
    );
    const sets = await this.db.getAllAsync<{
      session_id: string;
      exercise_id: string;
      set_type: SetType;
      weight_kg: number | null;
      reps: number | null;
      completed: number;
    }>(
      `SELECT we.session_id, we.exercise_id, ws.set_type, ws.weight_kg, ws.reps, ws.completed
       FROM workout_sets ws
       JOIN workout_exercises we ON we.id = ws.workout_exercise_id
       JOIN workout_sessions s ON s.id = we.session_id
       WHERE s.status = 'completed' AND s.deleted_at IS NULL AND we.deleted_at IS NULL AND ws.deleted_at IS NULL
         AND ws.completed = 1 AND s.started_at >= ?`,
      [since],
    );
    return {
      sessions: sessions.map((s) => ({ id: s.id, startedAt: s.started_at, endedAt: s.ended_at })),
      sets: sets.map((r) => ({
        sessionId: r.session_id,
        exerciseId: r.exercise_id,
        setType: r.set_type,
        weightKg: r.weight_kg,
        reps: r.reps,
        completed: r.completed === 1,
      })),
    };
  }

  /** Sets (by position) from the most recent completed session that included this exercise. */
  async getPreviousSets(exerciseId: string, excludeSessionId?: string): Promise<WorkoutSet[]> {
    const last = await this.db.getFirstAsync<{ id: string }>(
      `SELECT we.id FROM workout_exercises we
       JOIN workout_sessions s ON s.id = we.session_id
       WHERE we.exercise_id = ? AND s.status = 'completed' AND s.id != ?
         AND s.deleted_at IS NULL AND we.deleted_at IS NULL
       ORDER BY s.started_at DESC, we.position ASC LIMIT 1`,
      [exerciseId, excludeSessionId ?? ''],
    );
    if (!last) return [];
    const rows = await this.db.getAllAsync<SetRow>(
      `SELECT * FROM workout_sets WHERE workout_exercise_id = ? AND deleted_at IS NULL AND completed = 1
       ORDER BY position ASC`,
      [last.id],
    );
    return rows.map(mapSet);
  }

  /** Most recent non-empty note for an exercise in a completed workout (shown as a hint while logging). */
  async getPreviousNote(exerciseId: string, excludeSessionId?: string): Promise<{ notes: string; startedAt: string } | null> {
    const row = await this.db.getFirstAsync<{ notes: string; started_at: string }>(
      `SELECT we.notes, s.started_at FROM workout_exercises we
       JOIN workout_sessions s ON s.id = we.session_id
       WHERE we.exercise_id = ? AND s.status = 'completed' AND s.id != ?
         AND s.deleted_at IS NULL AND we.deleted_at IS NULL AND trim(we.notes) != ''
       ORDER BY s.started_at DESC, we.position ASC LIMIT 1`,
      [exerciseId, excludeSessionId ?? ''],
    );
    return row ? { notes: row.notes.trim(), startedAt: row.started_at } : null;
  }

  // ---------- helpers ----------

  private async touch(table: string, id: string, assignments: string, params: SqlValue[]): Promise<void> {
    await this.db.runAsync(
      `UPDATE ${table} SET ${assignments}, updated_at = ?, sync_status = 'pending' WHERE id = ?`,
      [...params, this.nowIso(), id],
    );
  }
}

function mapSet(r: SetRow): WorkoutSet {
  return {
    id: r.id,
    workoutExerciseId: r.workout_exercise_id,
    position: r.position,
    setType: r.set_type,
    weightKg: r.weight_kg,
    reps: r.reps,
    durationSeconds: r.duration_seconds,
    distanceMeters: r.distance_meters,
    rir: r.rir,
    rpe: r.rpe,
    side: r.side ?? null,
    completed: r.completed === 1,
    completedAt: r.completed_at,
  };
}
