import type { Db } from '@/db/types';
import { newId as defaultNewId } from '@/lib/id';
import { nowIso as defaultNowIso } from '@/lib/time';

/**
 * Local (SQLite) favorite exercises. Writes are marked pending for sync; removal is a soft delete.
 * Two devices may each favorite the same exercise offline, so reads dedupe by exercise id and
 * un-favoriting removes every live row for it.
 */
export class FavoritesRepository {
  private readonly newId: () => string;
  private readonly nowIso: () => string;

  constructor(
    private readonly db: Db,
    deps: { newId?: () => string; nowIso?: () => string } = {},
  ) {
    this.newId = deps.newId ?? defaultNewId;
    this.nowIso = deps.nowIso ?? defaultNowIso;
  }

  async listIds(): Promise<string[]> {
    const rows = await this.db.getAllAsync<{ exercise_id: string }>(
      'SELECT DISTINCT exercise_id FROM exercise_favorites WHERE deleted_at IS NULL ORDER BY exercise_id ASC',
      [],
    );
    return rows.map((r) => r.exercise_id);
  }

  /** Idempotent: favoriting twice keeps one row; un-favoriting with no row is a no-op. */
  async set(exerciseId: string, favorite: boolean): Promise<void> {
    const now = this.nowIso();
    if (favorite) {
      const existing = await this.db.getFirstAsync<{ id: string }>(
        'SELECT id FROM exercise_favorites WHERE exercise_id = ? AND deleted_at IS NULL LIMIT 1',
        [exerciseId],
      );
      if (existing) return;
      await this.db.runAsync(
        `INSERT INTO exercise_favorites (id, exercise_id, created_at, updated_at, deleted_at, sync_status)
         VALUES (?, ?, ?, ?, NULL, 'pending')`,
        [this.newId(), exerciseId, now, now],
      );
      return;
    }
    await this.db.runAsync(
      `UPDATE exercise_favorites SET deleted_at = ?, updated_at = ?, sync_status = 'pending'
       WHERE exercise_id = ? AND deleted_at IS NULL`,
      [now, now, exerciseId],
    );
  }
}
