import type { Db } from '@/db/types';
import { newId as defaultNewId } from '@/lib/id';
import { nowIso as defaultNowIso } from '@/lib/time';

import { folderKey, normalizeFolderName } from '../domain/folders';
import { normalizeWeekdays } from '../domain/weekdays';
import { normalizeRepRange, clampTargetSets, ROUTINE_NAME_MAX } from '../domain/routine';
import type { Routine, RoutineDraft, RoutineExercise, RoutineSummary } from '../domain/types';

interface RoutineExerciseRow {
  id: string;
  exercise_id: string;
  position: number;
  target_sets: number;
  rep_min: number | null;
  rep_max: number | null;
  rest_seconds: number | null;
  notes: string;
  superset_id: string | null;
}

export interface RoutineRepositoryDeps {
  newId?: () => string;
  nowIso?: () => string;
}

/** Local (SQLite) routines. Soft deletes + sync_status keep the sync outbox consistent. */
export class RoutineRepository {
  private readonly newId: () => string;
  private readonly nowIso: () => string;

  constructor(
    private readonly db: Db,
    deps: RoutineRepositoryDeps = {},
  ) {
    this.newId = deps.newId ?? defaultNewId;
    this.nowIso = deps.nowIso ?? defaultNowIso;
  }

  async list(): Promise<RoutineSummary[]> {
    const rows = await this.db.getAllAsync<{ id: string; name: string; weekdays: number; folder: string; updated_at: string; exercise_count: number; set_count: number | null }>(
      `SELECT r.id, r.name, r.weekdays, r.folder, r.updated_at,
         (SELECT COUNT(*) FROM routine_exercises e WHERE e.routine_id = r.id AND e.deleted_at IS NULL) AS exercise_count,
         (SELECT SUM(e.target_sets) FROM routine_exercises e WHERE e.routine_id = r.id AND e.deleted_at IS NULL) AS set_count
       FROM routines r WHERE r.deleted_at IS NULL
       ORDER BY r.updated_at DESC`,
      [],
    );
    return rows.map((r) => ({ id: r.id, name: r.name, updatedAt: r.updated_at, exerciseCount: r.exercise_count, setCount: r.set_count ?? 0, weekdays: normalizeWeekdays(r.weekdays), folder: normalizeFolderName(r.folder) }));
  }

  async get(id: string): Promise<Routine | null> {
    const r = await this.db.getFirstAsync<{ id: string; name: string; notes: string; weekdays: number; folder: string; updated_at: string }>(
      'SELECT id, name, notes, weekdays, folder, updated_at FROM routines WHERE id = ? AND deleted_at IS NULL',
      [id],
    );
    if (!r) return null;
    const rows = await this.db.getAllAsync<RoutineExerciseRow>(
      `SELECT id, exercise_id, position, target_sets, rep_min, rep_max, rest_seconds, notes, superset_id
       FROM routine_exercises WHERE routine_id = ? AND deleted_at IS NULL ORDER BY position ASC`,
      [id],
    );
    return {
      id: r.id,
      name: r.name,
      notes: r.notes,
      weekdays: normalizeWeekdays(r.weekdays),
      folder: normalizeFolderName(r.folder),
      updatedAt: r.updated_at,
      exercises: rows.map((e) => ({
        id: e.id,
        exerciseId: e.exercise_id,
        position: e.position,
        targetSets: e.target_sets,
        repMin: e.rep_min,
        repMax: e.rep_max,
        restSeconds: e.rest_seconds,
        notes: e.notes,
        supersetId: e.superset_id ?? null,
      })),
    };
  }

  /**
   * Creates or updates a routine from the editor draft in one transaction.
   * Exercises keep their ids (updated in place); removed ones are soft-deleted.
   * Returns the routine id.
   */
  async save(draft: RoutineDraft): Promise<string> {
    const now = this.nowIso();
    const name = draft.name.trim().slice(0, ROUTINE_NAME_MAX);
    const notes = draft.notes.slice(0, 2000);
    const weekdays = normalizeWeekdays(draft.weekdays);
    const folder = normalizeFolderName(draft.folder);
    const id = draft.id ?? this.newId();
    await this.db.withTransactionAsync(async () => {
      if (draft.id) {
        await this.db.runAsync(
          `UPDATE routines SET name = ?, notes = ?, weekdays = ?, folder = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`,
          [name, notes, weekdays, folder, now, id],
        );
      } else {
        await this.db.runAsync(
          `INSERT INTO routines (id, name, notes, weekdays, folder, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [id, name, notes, weekdays, folder, now, now],
        );
      }
      const existing = await this.db.getAllAsync<RoutineExerciseRow>(
        `SELECT id, exercise_id, position, target_sets, rep_min, rep_max, rest_seconds, notes, superset_id
         FROM routine_exercises WHERE routine_id = ? AND deleted_at IS NULL`,
        [id],
      );
      const byId = new Map(existing.map((e) => [e.id, e]));
      const keep = new Set<string>();
      for (const [position, ex] of draft.exercises.entries()) {
        const v = sanitize(ex);
        const prev = byId.get(ex.id);
        if (prev) {
          keep.add(ex.id);
          const unchanged =
            prev.exercise_id === ex.exerciseId && prev.position === position && prev.target_sets === v.targetSets &&
            prev.rep_min === v.repMin && prev.rep_max === v.repMax && prev.rest_seconds === v.restSeconds && prev.notes === v.notes &&
            (prev.superset_id ?? null) === v.supersetId;
          if (unchanged) continue;
          await this.db.runAsync(
            `UPDATE routine_exercises SET exercise_id = ?, position = ?, target_sets = ?, rep_min = ?, rep_max = ?,
               rest_seconds = ?, notes = ?, superset_id = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`,
            [ex.exerciseId, position, v.targetSets, v.repMin, v.repMax, v.restSeconds, v.notes, v.supersetId, now, ex.id],
          );
        } else {
          // New rows get a fresh id unless the draft id is unused (keeps ids client-generated and unique).
          const rowId = (await this.idInUse(ex.id)) ? this.newId() : ex.id;
          await this.db.runAsync(
            `INSERT INTO routine_exercises (id, routine_id, exercise_id, position, target_sets, rep_min, rep_max, rest_seconds, notes, superset_id, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [rowId, id, ex.exerciseId, position, v.targetSets, v.repMin, v.repMax, v.restSeconds, v.notes, v.supersetId, now, now],
          );
        }
      }
      for (const e of existing) {
        if (keep.has(e.id)) continue;
        await this.db.runAsync(
          `UPDATE routine_exercises SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`,
          [now, now, e.id],
        );
      }
    });
    return id;
  }

  /**
   * Renames a folder (case/accent-insensitive match) on all its routines; `to` = '' takes
   * them out of the folder. Returns how many routines changed.
   */
  async renameFolder(from: string, to: string): Promise<number> {
    const key = folderKey(from);
    if (!key) return 0;
    const target = normalizeFolderName(to);
    const now = this.nowIso();
    let changed = 0;
    await this.db.withTransactionAsync(async () => {
      const rows = await this.db.getAllAsync<{ id: string; folder: string }>(
        `SELECT id, folder FROM routines WHERE deleted_at IS NULL AND folder != ''`,
        [],
      );
      for (const r of rows) {
        if (folderKey(r.folder) !== key || r.folder === target) continue;
        await this.db.runAsync(`UPDATE routines SET folder = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`, [target, now, r.id]);
        changed += 1;
      }
    });
    return changed;
  }

  async remove(id: string): Promise<void> {
    const now = this.nowIso();
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `UPDATE routine_exercises SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE routine_id = ? AND deleted_at IS NULL`,
        [now, now, id],
      );
      await this.db.runAsync(`UPDATE routines SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`, [now, now, id]);
    });
  }

  private async idInUse(id: string): Promise<boolean> {
    const row = await this.db.getFirstAsync<{ id: string }>('SELECT id FROM routine_exercises WHERE id = ?', [id]);
    return row != null;
  }
}

function sanitize(ex: RoutineExercise) {
  const range = normalizeRepRange(ex.repMin, ex.repMax);
  const rest = ex.restSeconds == null ? null : Math.min(600, Math.max(15, Math.round(ex.restSeconds)));
  return { targetSets: clampTargetSets(ex.targetSets), ...range, restSeconds: rest, notes: ex.notes.slice(0, 1000), supersetId: ex.supersetId ?? null };
}
