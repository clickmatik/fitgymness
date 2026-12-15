import type { Db } from '@/db/types';
import { newId as defaultNewId } from '@/lib/id';
import { nowIso as defaultNowIso } from '@/lib/time';

import type { CustomExerciseRecord, ValidCustomExercise } from '../domain/customExercises';
import type { Equipment, MovementPattern, MuscleGroup, TrackingType } from '../domain/types';

interface Row {
  id: string;
  name: string;
  primary_muscle: MuscleGroup;
  equipment: Equipment;
  movement: MovementPattern;
  tracking: TrackingType;
  unilateral: number | null;
  deleted_at: string | null;
}

const map = (r: Row): CustomExerciseRecord => ({
  id: r.id,
  name: r.name,
  primaryMuscle: r.primary_muscle,
  equipment: r.equipment,
  movement: r.movement,
  tracking: r.tracking,
  unilateral: r.unilateral === 1,
  deletedAt: r.deleted_at,
});

/** Local (SQLite) user-created exercises. Writes are marked pending for sync; deletes are soft. */
export class CustomExercisesRepository {
  private readonly newId: () => string;
  private readonly nowIso: () => string;

  constructor(
    private readonly db: Db,
    deps: { newId?: () => string; nowIso?: () => string } = {},
  ) {
    this.newId = deps.newId ?? defaultNewId;
    this.nowIso = deps.nowIso ?? defaultNowIso;
  }

  /** Every row, deleted ones included: workout history still needs their names. */
  async listAll(): Promise<CustomExerciseRecord[]> {
    const rows = await this.db.getAllAsync<Row>(
      'SELECT id, name, primary_muscle, equipment, movement, tracking, unilateral, deleted_at FROM custom_exercises ORDER BY created_at ASC, id ASC',
      [],
    );
    return rows.map(map);
  }

  async add(value: ValidCustomExercise): Promise<string> {
    const id = this.newId();
    const now = this.nowIso();
    await this.db.runAsync(
      `INSERT INTO custom_exercises (id, name, primary_muscle, equipment, movement, tracking, unilateral, created_at, updated_at, deleted_at, sync_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'pending')`,
      [id, value.name, value.primaryMuscle, value.equipment, value.movement, value.tracking, value.unilateral ? 1 : 0, now, now],
    );
    return id;
  }

  /** The tracking type is fixed at creation: logged sets depend on it. */
  async update(id: string, value: Omit<ValidCustomExercise, 'tracking'>): Promise<void> {
    await this.db.runAsync(
      `UPDATE custom_exercises SET name = ?, primary_muscle = ?, equipment = ?, movement = ?, unilateral = ?, updated_at = ?, sync_status = 'pending'
       WHERE id = ? AND deleted_at IS NULL`,
      [value.name, value.primaryMuscle, value.equipment, value.movement, value.unilateral ? 1 : 0, this.nowIso(), id],
    );
  }

  async remove(id: string): Promise<void> {
    const now = this.nowIso();
    await this.db.runAsync(
      `UPDATE custom_exercises SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE id = ? AND deleted_at IS NULL`,
      [now, now, id],
    );
  }
}
