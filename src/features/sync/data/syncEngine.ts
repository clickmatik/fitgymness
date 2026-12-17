import type { Db, SqlValue } from '@/db/types';

/** Destination for uploads (Supabase in the app, a fake in tests). Must throw on failure. */
export interface RemoteSink {
  upsert(table: SyncTable, rows: Record<string, unknown>[]): Promise<void>;
}

export type SyncTable = 'routines' | 'routine_exercises' | 'workout_sessions' | 'workout_exercises' | 'workout_sets' | 'diary_entries' | 'exercise_favorites' | 'custom_exercises' | 'water_logs' | 'habits' | 'habit_logs' | 'sleep_logs' | 'saved_meals' | 'saved_meal_items' | 'custom_foods' | 'body_logs' | 'recipes' | 'recipe_ingredients' | 'shopping_items' | 'meal_plan_items' | 'pantry_items';

/** Parents before children so composite foreign keys always resolve on the server. */
export const SYNC_ORDER: readonly SyncTable[] = [
  'custom_exercises',
  'routines', 'routine_exercises', 'workout_sessions', 'workout_exercises', 'workout_sets', 'diary_entries',
  'exercise_favorites', 'water_logs', 'habits', 'habit_logs', 'sleep_logs', 'saved_meals', 'saved_meal_items', 'custom_foods', 'body_logs',
  'recipes', 'recipe_ingredients', 'shopping_items', 'meal_plan_items', 'pantry_items',
];

export const COLUMNS: Record<SyncTable, readonly string[]> = {
  routines: ['id', 'name', 'notes', 'weekdays', 'folder', 'created_at', 'updated_at', 'deleted_at'],
  routine_exercises: [
    'id', 'routine_id', 'exercise_id', 'position', 'target_sets', 'rep_min', 'rep_max', 'rest_seconds', 'notes',
    'superset_id', 'created_at', 'updated_at', 'deleted_at',
  ],
  workout_sessions: ['id', 'name', 'status', 'started_at', 'ended_at', 'notes', 'routine_id', 'created_at', 'updated_at', 'deleted_at'],
  workout_exercises: ['id', 'session_id', 'exercise_id', 'position', 'notes', 'superset_id', 'created_at', 'updated_at', 'deleted_at'],
  workout_sets: [
    'id', 'workout_exercise_id', 'position', 'set_type', 'weight_kg', 'reps', 'duration_seconds', 'distance_meters',
    'rir', 'rpe', 'side', 'completed', 'completed_at', 'created_at', 'updated_at', 'deleted_at',
  ],
  diary_entries: [
    'id', 'entry_date', 'meal', 'name', 'amount_g', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'source', 'external_id',
    'created_at', 'updated_at', 'deleted_at',
  ],
  exercise_favorites: ['id', 'exercise_id', 'created_at', 'updated_at', 'deleted_at'],
  water_logs: ['id', 'log_date', 'amount_ml', 'created_at', 'updated_at', 'deleted_at'],
  habits: ['id', 'name', 'icon', 'weekdays', 'paused', 'position', 'created_at', 'updated_at', 'deleted_at'],
  habit_logs: ['id', 'habit_id', 'log_date', 'created_at', 'updated_at', 'deleted_at'],
  sleep_logs: ['id', 'night_date', 'bed_minutes', 'wake_minutes', 'quality', 'created_at', 'updated_at', 'deleted_at'],
  saved_meals: ['id', 'name', 'created_at', 'updated_at', 'deleted_at'],
  saved_meal_items: [
    'id', 'saved_meal_id', 'position', 'name', 'amount_g', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'source', 'external_id',
    'created_at', 'updated_at', 'deleted_at',
  ],
  custom_foods: ['id', 'name', 'brand', 'kcal_100g', 'protein_100g', 'carbs_100g', 'fat_100g', 'serving_g', 'created_at', 'updated_at', 'deleted_at'],
  recipes: ['id', 'name', 'servings', 'created_at', 'updated_at', 'deleted_at'],
  recipe_ingredients: [
    'id', 'recipe_id', 'position', 'name', 'amount_g', 'kcal_100g', 'protein_100g', 'carbs_100g', 'fat_100g', 'source', 'external_id',
    'created_at', 'updated_at', 'deleted_at',
  ],
  shopping_items: ['id', 'name', 'amount', 'unit', 'category', 'checked', 'created_at', 'updated_at', 'deleted_at'],
  meal_plan_items: ['id', 'plan_date', 'meal', 'recipe_id', 'title', 'servings', 'created_at', 'updated_at', 'deleted_at'],
  pantry_items: ['id', 'name', 'amount', 'unit', 'location', 'expires_on', 'created_at', 'updated_at', 'deleted_at'],
  body_logs: ['id', 'log_date', 'weight_kg', 'waist_cm', 'hip_cm', 'chest_cm', 'arm_cm', 'thigh_cm', 'created_at', 'updated_at', 'deleted_at'],
  custom_exercises: ['id', 'name', 'primary_muscle', 'equipment', 'movement', 'tracking', 'unilateral', 'created_at', 'updated_at', 'deleted_at'],
};

/** SQLite row → server row. `user_id` is never sent: the server sets it from the JWT. */
export function toRemoteRow(table: SyncTable, row: Record<string, SqlValue>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const col of COLUMNS[table]) out[col] = row[col] ?? null;
  if (table === 'workout_sets') out.completed = row.completed === 1;
  if (table === 'custom_exercises') out.unilateral = row.unilateral === 1;
  if (table === 'habits') out.paused = row.paused === 1;
  if (table === 'shopping_items') out.checked = row.checked === 1;
  return out;
}

export interface PushResult {
  pushed: number;
  /** Rows edited locally while their upload was in flight; they stay pending for the next run. */
  requeued: number;
}

/**
 * Uploads every locally pending row. Idempotent: rows are upserted by their
 * client UUID, and the server ignores updates older than what it stores.
 * A row is marked synced only if it was not edited during the upload.
 * On any error, nothing further is marked and the error propagates.
 */
export async function pushPending(db: Db, sink: RemoteSink, batchSize = 200, skip: readonly SyncTable[] = []): Promise<PushResult> {
  let pushed = 0;
  let requeued = 0;
  for (const table of SYNC_ORDER) {
    // Tables that need a separate consent the user has not given stay on the device.
    if (skip.includes(table)) continue;
    const seen = new Set<string>();
    for (;;) {
      const rows = await db.getAllAsync<Record<string, SqlValue>>(
        `SELECT * FROM ${table} WHERE sync_status = 'pending' ORDER BY updated_at ASC, id ASC LIMIT ?`,
        [batchSize],
      );
      const fresh = rows.filter((r) => !seen.has(String(r.id)));
      if (fresh.length === 0) break;
      await sink.upsert(table, fresh.map((r) => toRemoteRow(table, r)));
      for (const r of fresh) {
        seen.add(String(r.id));
        const res = await db.runAsync(
          `UPDATE ${table} SET sync_status = 'synced' WHERE id = ? AND updated_at = ? AND sync_status = 'pending'`,
          [r.id ?? null, r.updated_at ?? null],
        );
        if (res.changes === 1) pushed += 1;
        else requeued += 1;
      }
    }
  }
  return { pushed, requeued };
}

export async function countPending(db: Db, skip: readonly SyncTable[] = []): Promise<number> {
  let total = 0;
  for (const table of SYNC_ORDER) {
    if (skip.includes(table)) continue;
    const row = await db.getFirstAsync<{ c: number }>(`SELECT COUNT(*) AS c FROM ${table} WHERE sync_status = 'pending'`, []);
    total += row?.c ?? 0;
  }
  return total;
}

export async function getMeta(db: Db, key: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string | null }>('SELECT value FROM sync_meta WHERE key = ?', [key]);
  return row?.value ?? null;
}

export async function setMeta(db: Db, key: string, value: string | null): Promise<void> {
  await db.runAsync(
    'INSERT INTO sync_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, value],
  );
}

/**
 * Tables synced only with their own consent (on top of the cloud consent). Without it their rows
 * never leave the device. After a withdrawal the rows are pending again and the pull cursor is
 * cleared, so giving the consent again uploads and downloads everything.
 */
export const CONSENT_GATED_TABLES: readonly SyncTable[] = ['body_logs'];

export async function resetTableSync(db: Db, table: SyncTable): Promise<void> {
  await db.runAsync(`UPDATE ${table} SET sync_status = 'pending'`, []);
  await db.runAsync('DELETE FROM sync_meta WHERE key = ?', [`pull_cursor:${table}`]);
}

export const META_OWNER = 'owner_user_id';
export const META_LAST_PUSH = 'last_push_at';
