/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import { createTestDb } from '@/test/nodeSqlite';

import { FavoritesRepository } from '../favoritesRepository';

function setup() {
  const db = createTestDb();
  let n = 0;
  let clock = Date.parse('2026-12-15T08:00:00.000Z');
  const repo = new FavoritesRepository(db, { newId: () => `f-${++n}`, nowIso: () => new Date((clock += 1000)).toISOString() });
  return { db, repo };
}

describe('FavoritesRepository', () => {
  it('adds idempotently, lists distinct ids and soft-deletes (pending for sync)', async () => {
    const { db, repo } = setup();
    await migrate(db);
    await repo.set('push_up', true);
    await repo.set('push_up', true);
    await repo.set('barbell_row', true);
    expect(await repo.listIds()).toEqual(['barbell_row', 'push_up']);
    const live = await db.getAllAsync<{ id: string; sync_status: string }>('SELECT id, sync_status FROM exercise_favorites', []);
    expect(live).toEqual([
      { id: 'f-1', sync_status: 'pending' },
      { id: 'f-2', sync_status: 'pending' },
    ]);

    await db.runAsync(`UPDATE exercise_favorites SET sync_status = 'synced'`, []);
    await repo.set('push_up', false);
    expect(await repo.listIds()).toEqual(['barbell_row']);
    const row = await db.getFirstAsync<{ deleted_at: string | null; sync_status: string }>(
      `SELECT deleted_at, sync_status FROM exercise_favorites WHERE id = 'f-1'`,
      [],
    );
    expect(row?.deleted_at).not.toBeNull();
    expect(row?.sync_status).toBe('pending');
    await repo.set('push_up', false); // no-op
    await repo.set('push_up', true); // a fresh row, the deleted one stays deleted
    expect(await repo.listIds()).toEqual(['barbell_row', 'push_up']);
  });

  it('dedupes rows created on two devices and removes them all when un-favorited', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const ts = '2026-12-15T07:00:00.000Z';
    for (const id of ['a1', 'a2']) {
      await db.runAsync(
        `INSERT INTO exercise_favorites (id, exercise_id, created_at, updated_at, sync_status) VALUES (?, 'plank', ?, ?, 'synced')`,
        [id, ts, ts],
      );
    }
    expect(await repo.listIds()).toEqual(['plank']);
    await repo.set('plank', false);
    expect(await repo.listIds()).toEqual([]);
    const pending = await db.getFirstAsync<{ c: number }>(`SELECT COUNT(*) AS c FROM exercise_favorites WHERE sync_status = 'pending' AND deleted_at IS NOT NULL`, []);
    expect(pending?.c).toBe(2);
  });

  it('rejects exercise ids the server would reject', async () => {
    const { db } = setup();
    await migrate(db);
    const ts = '2026-12-15T07:00:00.000Z';
    for (const bad of ['Bench', 'bench-press', '', 'a'.repeat(65)]) {
      await expect(
        db.runAsync(`INSERT INTO exercise_favorites (id, exercise_id, created_at, updated_at) VALUES ('x', ?, ?, ?)`, [bad, ts, ts]),
      ).rejects.toThrow();
    }
  });
});
