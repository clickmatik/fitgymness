/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import { createTestDb } from '@/test/nodeSqlite';

import type { RoutineDraft } from '../../domain/types';
import { RoutineRepository } from '../routineRepository';

async function setup() {
  const db = createTestDb();
  await migrate(db);
  let n = 0;
  let clock = Date.parse('2026-12-01T10:00:00.000Z');
  const repo = new RoutineRepository(db, {
    newId: () => `id-${++n}`,
    nowIso: () => new Date((clock += 1000)).toISOString(),
  });
  return { db, repo };
}

const draft = (p: Partial<RoutineDraft> = {}): RoutineDraft => ({
  id: null,
  name: '  Push A ',
  notes: '',
  exercises: [
    { id: 'e1', exerciseId: 'barbell_bench_press', position: 0, targetSets: 3, repMin: 10, repMax: 6, restSeconds: 120, notes: '', supersetId: null },
    { id: 'e2', exerciseId: 'overhead_press', position: 1, targetSets: 15, repMin: 8, repMax: 12, restSeconds: null, notes: '', supersetId: null },
  ],
  ...p,
});

describe('RoutineRepository', () => {
  it('creates a routine with sanitized exercises', async () => {
    const { db, repo } = await setup();
    const id = await repo.save(draft());
    const r = await repo.get(id);
    expect(r?.name).toBe('Push A');
    expect(r?.exercises.map((e) => [e.exerciseId, e.targetSets, e.repMin, e.repMax, e.restSeconds])).toEqual([
      ['barbell_bench_press', 3, 6, 10, 120],
      ['overhead_press', 10, 8, 12, null],
    ]);
    expect(await repo.list()).toEqual([expect.objectContaining({ id, exerciseCount: 2, setCount: 13 })]);
    db.close();
  });

  it('updates in place, soft-deletes removed exercises and only re-queues changed rows', async () => {
    const { db, repo } = await setup();
    const id = await repo.save(draft());
    await db.runAsync("UPDATE routines SET sync_status = 'synced'", []);
    await db.runAsync("UPDATE routine_exercises SET sync_status = 'synced'", []);

    const current = await repo.get(id);
    const [first] = current!.exercises;
    await repo.save({ id, name: 'Push A', notes: '', exercises: [{ ...first!, targetSets: 4 }] });

    const after = await repo.get(id);
    expect(after?.exercises).toHaveLength(1);
    expect(after?.exercises[0]).toMatchObject({ id: 'e1', targetSets: 4 });
    const rows = await db.getAllAsync<{ id: string; sync_status: string; deleted_at: string | null }>(
      'SELECT id, sync_status, deleted_at FROM routine_exercises ORDER BY id',
      [],
    );
    expect(rows.map((r) => [r.id, r.sync_status, r.deleted_at != null])).toEqual([
      ['e1', 'pending', false],
      ['e2', 'pending', true],
    ]);
    db.close();
  });

  it('stores superset groups and re-queues a row when only its group changes', async () => {
    const { db, repo } = await setup();
    const base = draft();
    const linked = base.exercises.map((e) => ({ ...e, supersetId: 'grp-1' }));
    const id = await repo.save({ ...base, exercises: linked });
    expect((await repo.get(id))?.exercises.map((e) => e.supersetId)).toEqual(['grp-1', 'grp-1']);
    await db.runAsync("UPDATE routine_exercises SET sync_status = 'synced'", []);
    await repo.save({ ...base, id, exercises: linked.map((e) => ({ ...e, supersetId: null })) });
    expect((await repo.get(id))?.exercises.map((e) => e.supersetId)).toEqual([null, null]);
    const pending = await db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM routine_exercises WHERE sync_status = 'pending'", []);
    expect(pending?.n).toBe(2);
    db.close();
  });

  it('soft-deletes a routine and its exercises', async () => {
    const { db, repo } = await setup();
    const id = await repo.save(draft());
    await repo.remove(id);
    expect(await repo.get(id)).toBeNull();
    expect(await repo.list()).toEqual([]);
    const live = await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM routine_exercises WHERE deleted_at IS NULL', []);
    expect(live?.c).toBe(0);
    db.close();
  });

  it('never reuses an id that already exists (e.g. a draft copied from another routine)', async () => {
    const { db, repo } = await setup();
    await repo.save(draft());
    const copyId = await repo.save(draft({ name: 'Copy' }));
    const copy = await repo.get(copyId);
    expect(copy?.exercises.map((e) => e.id).some((x) => x === 'e1' || x === 'e2')).toBe(false);
    db.close();
  });
});
