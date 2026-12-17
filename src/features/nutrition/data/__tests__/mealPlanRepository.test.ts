/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import { pullChanges, type RemoteSource } from '@/features/sync/data/pullEngine';
import { pushPending, type RemoteSink, type SyncTable } from '@/features/sync/data/syncEngine';
import { createTestDb } from '@/test/nodeSqlite';

import { PLAN_SLOT_MAX, type PlanDraft } from '../../domain/mealPlan';
import { MealPlanRepository, PlanSlotFullError } from '../mealPlanRepository';

function setup() {
  const db = createTestDb();
  let n = 0;
  let clock = Date.parse('2026-12-17T08:00:00.000Z');
  const repo = new MealPlanRepository(db, { newId: () => `m-${++n}`, nowIso: () => new Date((clock += 1000)).toISOString() });
  return { db, repo };
}
const lentils: PlanDraft = { date: '2026-12-14', meal: 'lunch', recipeId: 'r-1', title: 'Lentejas', servings: 2 };

describe('MealPlanRepository', () => {
  it('adds, lists a date range, moves, edits and removes', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const [a, b] = await repo.add([lentils, { ...lentils, date: '2026-12-21', recipeId: null, title: 'Cena fuera', meal: 'dinner', servings: 1 }]);
    expect((await repo.list('2026-12-14', '2026-12-20')).map((i) => i.id)).toEqual([a]);
    await repo.update(a!, { ...lentils, date: '2026-12-16', servings: 1.5 });
    expect(await repo.get(a!)).toMatchObject({ date: '2026-12-16', meal: 'lunch', recipeId: 'r-1', title: 'Lentejas', servings: 1.5 });
    await repo.remove(b!);
    expect(await repo.list('2026-12-14', '2026-12-27')).toHaveLength(1);
    expect(await repo.get(b!)).toBeNull();
  });

  it('keeps a slot within its limit (adding or moving)', async () => {
    const { db, repo } = setup();
    await migrate(db);
    await repo.add(Array.from({ length: PLAN_SLOT_MAX }, () => lentils));
    await expect(repo.add([lentils])).rejects.toBeInstanceOf(PlanSlotFullError);
    const [other] = await repo.add([{ ...lentils, meal: 'dinner' }]);
    await expect(repo.update(other!, lentils)).rejects.toBeInstanceOf(PlanSlotFullError);
    // Editing an item inside a full slot is fine.
    const first = (await repo.list('2026-12-14', '2026-12-14'))[0]!;
    await repo.update(first.id, { ...lentils, servings: 3 });
    expect((await repo.get(first.id))?.servings).toBe(3);
  });

  it('round-trips through sync (numeric strings from the server)', async () => {
    const a = setup();
    await migrate(a.db);
    await a.repo.add([lentils, { ...lentils, recipeId: null, title: 'Cena fuera', meal: 'dinner', servings: 0.5 }]);
    const server: Record<SyncTable, Record<string, unknown>[]> = {} as never;
    const sink: RemoteSink = {
      upsert: async (table, rows) => {
        server[table] = [...(server[table] ?? []), ...rows.map((r) => ({ ...r, user_id: 'u', server_updated_at: '2026-12-17T09:00:00+00:00' }))];
      },
    };
    expect(await pushPending(a.db, sink)).toEqual({ pushed: 2, requeued: 0 });
    server.meal_plan_items = (server.meal_plan_items ?? []).map((r) => ({ ...r, servings: String(r.servings) }));
    const b = setup();
    await migrate(b.db);
    const source: RemoteSource = { fetchPage: async (table, after) => (server[table] ?? []).filter((r) => String(r.server_updated_at) > after.ts) };
    expect((await pullChanges(b.db, source)).applied).toBe(2);
    expect(await b.repo.list('2026-12-14', '2026-12-20')).toEqual(await a.repo.list('2026-12-14', '2026-12-20'));
  });
});
