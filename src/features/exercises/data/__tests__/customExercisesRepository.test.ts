/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import { createTestDb } from '@/test/nodeSqlite';

import { CustomExercisesRepository } from '../customExercisesRepository';

function setup() {
  const db = createTestDb();
  let n = 0;
  let clock = Date.parse('2026-12-15T08:00:00.000Z');
  const repo = new CustomExercisesRepository(db, {
    newId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    nowIso: () => new Date((clock += 1000)).toISOString(),
  });
  return { db, repo };
}

const hammer = { name: 'Press Hammer', primaryMuscle: 'chest' as const, equipment: 'machine' as const, movement: 'horizontal_push' as const, tracking: 'weight_reps' as const, unilateral: false };

describe('CustomExercisesRepository', () => {
  it('adds, edits (tracking fixed) and soft-deletes, keeping deleted rows listed', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const id = await repo.add(hammer);
    expect(await repo.listAll()).toEqual([{ id, ...hammer, deletedAt: null }]);

    await db.runAsync(`UPDATE custom_exercises SET sync_status = 'synced'`, []);
    await repo.update(id, { name: 'Press Hammer inclinado', primaryMuscle: 'chest', equipment: 'machine', movement: 'horizontal_push', unilateral: true });
    const row = await db.getFirstAsync<{ name: string; tracking: string; unilateral: number; sync_status: string; updated_at: string }>(
      'SELECT name, tracking, unilateral, sync_status, updated_at FROM custom_exercises WHERE id = ?',
      [id],
    );
    expect(row).toEqual({ name: 'Press Hammer inclinado', tracking: 'weight_reps', unilateral: 1, sync_status: 'pending', updated_at: '2026-12-15T08:00:02.000Z' });
    expect((await repo.listAll())[0]?.unilateral).toBe(true);

    await repo.remove(id);
    const [deleted] = await repo.listAll();
    expect(deleted?.deletedAt).toBe('2026-12-15T08:00:03.000Z');
    // A deleted exercise cannot be edited or deleted again.
    await repo.update(id, { name: 'Other', primaryMuscle: 'back', equipment: 'cable', movement: 'horizontal_pull', unilateral: false });
    await repo.remove(id);
    expect((await repo.listAll())[0]).toMatchObject({ name: 'Press Hammer inclinado', deletedAt: '2026-12-15T08:00:03.000Z' });
  });

  it('enforces the same value rules as the server', async () => {
    const { db, repo } = setup();
    await migrate(db);
    await expect(repo.add({ ...hammer, name: '' })).rejects.toThrow();
    await expect(repo.add({ ...hammer, name: 'a'.repeat(81) })).rejects.toThrow();
    await expect(repo.add({ ...hammer, primaryMuscle: 'neck' as never })).rejects.toThrow();
    await expect(repo.add({ ...hammer, tracking: 'calories' as never })).rejects.toThrow();
    expect(await repo.listAll()).toEqual([]);
  });
});
