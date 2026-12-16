/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import { pullChanges, type RemoteSource } from '@/features/sync/data/pullEngine';
import { pushPending, type RemoteSink, type SyncTable } from '@/features/sync/data/syncEngine';
import { createTestDb } from '@/test/nodeSqlite';

import { SAVED_MEALS_MAX, type SavedMealItem } from '../../domain/savedMeals';
import { SavedMealLimitError, SavedMealRepository } from '../savedMealRepository';

function setup() {
  const db = createTestDb();
  let n = 0;
  let clock = Date.parse('2026-12-16T08:00:00.000Z');
  const repo = new SavedMealRepository(db, { newId: () => `s-${++n}`, nowIso: () => new Date((clock += 1000)).toISOString() });
  return { db, repo };
}
const oats: SavedMealItem = { name: 'Avena', amountG: 60, kcal: 233.4, proteinG: 8.1, carbsG: 35.8, fatG: 4.2, source: 'ciqual', externalId: '9310' };
const coffee: SavedMealItem = { name: 'Café', amountG: null, kcal: null, proteinG: null, carbsG: null, fatG: null, source: 'manual', externalId: null };

describe('SavedMealRepository', () => {
  it('creates, lists by name, renames and soft-deletes saved meals with their items', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const a = await repo.create('  Merienda ', [coffee]);
    const b = await repo.create('Desayuno habitual', [oats, coffee]);
    let list = await repo.list();
    expect(list.map((m) => [m.id, m.name, m.items.map((i) => i.name)])).toEqual([
      [b, 'Desayuno habitual', ['Avena', 'Café']],
      [a, 'Merienda', ['Café']],
    ]);
    expect(list[0]?.items[0]).toEqual(oats);
    await repo.rename(a, 'Café de la tarde');
    await repo.remove(b);
    list = await repo.list();
    expect(list.map((m) => m.name)).toEqual(['Café de la tarde']);
    const deletedItems = await db.getAllAsync<{ c: number }>(`SELECT COUNT(*) AS c FROM saved_meal_items WHERE deleted_at IS NOT NULL`, []);
    expect(deletedItems[0]?.c).toBe(2);
    await expect(repo.create(' ', [oats])).rejects.toThrow('invalid saved meal');
    await expect(repo.create('Vacía', [])).rejects.toThrow('invalid saved meal');
  });

  it('enforces the limit', async () => {
    const { db, repo } = setup();
    await migrate(db);
    for (let i = 0; i < SAVED_MEALS_MAX; i++) await repo.create(`Comida ${i}`, [coffee]);
    await expect(repo.create('Una más', [coffee])).rejects.toBeInstanceOf(SavedMealLimitError);
  });

  it('round-trips through sync (meal before items) and keeps sources', async () => {
    const a = setup();
    await migrate(a.db);
    const id = await a.repo.create('Desayuno', [oats, coffee]);
    const server: Record<SyncTable, Record<string, unknown>[]> = {} as never;
    const calls: string[] = [];
    const sink: RemoteSink = {
      upsert: async (table, rows) => {
        calls.push(table);
        server[table] = [...(server[table] ?? []), ...rows.map((r, i) => ({ ...r, user_id: 'u', server_updated_at: `2026-12-16T09:00:0${i}+00:00` }))];
      },
    };
    expect(await pushPending(a.db, sink)).toEqual({ pushed: 3, requeued: 0 });
    expect(calls).toEqual(['saved_meals', 'saved_meal_items']);
    // The server returns numerics as strings.
    server.saved_meal_items = (server.saved_meal_items ?? []).map((r) => ({ ...r, kcal: r.kcal == null ? null : String(r.kcal) }));

    const b = setup();
    await migrate(b.db);
    const source: RemoteSource = { fetchPage: async (table, after) => (server[table] ?? []).filter((r) => String(r.server_updated_at) > after.ts) };
    expect((await pullChanges(b.db, source)).applied).toBe(3);
    const list = await b.repo.list();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id, name: 'Desayuno', items: [oats, coffee] });
  });
});
