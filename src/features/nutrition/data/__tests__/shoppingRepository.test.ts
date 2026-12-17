/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import { pullChanges, type RemoteSource } from '@/features/sync/data/pullEngine';
import { pushPending, type RemoteSink, type SyncTable } from '@/features/sync/data/syncEngine';
import { createTestDb } from '@/test/nodeSqlite';

import { SHOPPING_ITEMS_MAX } from '../../domain/shopping';
import { ShoppingLimitError, ShoppingRepository } from '../shoppingRepository';

function setup() {
  const db = createTestDb();
  let n = 0;
  let clock = Date.parse('2026-12-17T08:00:00.000Z');
  const repo = new ShoppingRepository(db, { newId: () => `s-${++n}`, nowIso: () => new Date((clock += 1000)).toISOString() });
  return { db, repo };
}
const names = async (repo: ShoppingRepository) => (await repo.list()).map((i) => [i.name, i.amount, i.unit, i.category, i.checked]);

describe('ShoppingRepository', () => {
  it('adds, merges the same product, ticks, edits and removes', async () => {
    const { db, repo } = setup();
    await migrate(db);
    expect(await repo.add([{ name: 'Lentejas', amount: 300, unit: 'g', category: 'pantry' }, { name: 'Pan', amount: null, unit: null, category: 'bakery' }])).toEqual({ inserted: 2, merged: 0 });
    expect(await repo.add([{ name: 'lentejas', amount: 150, unit: 'g', category: 'other' }])).toEqual({ inserted: 0, merged: 1 });
    expect(await names(repo)).toEqual([
      ['Lentejas', 450, 'g', 'pantry', false],
      ['Pan', null, null, 'bakery', false],
    ]);
    const [lentils, bread] = await repo.list();
    await repo.setChecked(bread!.id, true);
    // A bought item is not reused: a new line appears, with the category it had.
    expect(await repo.add([{ name: 'Pan', amount: null, unit: null, category: 'other' }])).toEqual({ inserted: 1, merged: 0 });
    await repo.update(lentils!.id, { name: 'Lentejas pardinas', amount: 1000, unit: 'g', category: 'pantry' });
    expect(await names(repo)).toEqual([
      ['Lentejas pardinas', 1000, 'g', 'pantry', false],
      ['Pan', null, null, 'bakery', true],
      ['Pan', null, null, 'bakery', false],
    ]);
    expect(await repo.removeChecked()).toBe(1);
    await repo.remove(lentils!.id);
    expect(await names(repo)).toEqual([['Pan', null, null, 'bakery', false]]);
  });

  it('refuses to go past the item limit, adding nothing', async () => {
    const { db, repo } = setup();
    await migrate(db);
    await repo.add(Array.from({ length: SHOPPING_ITEMS_MAX - 1 }, (_, i) => ({ name: `P${i}`, amount: null, unit: null, category: 'other' as const })));
    await expect(repo.add([{ name: 'X', amount: null, unit: null, category: 'other' }, { name: 'Y', amount: null, unit: null, category: 'other' }])).rejects.toBeInstanceOf(ShoppingLimitError);
    expect((await repo.list()).length).toBe(SHOPPING_ITEMS_MAX - 1);
    // Merging into an existing line still works at the limit.
    await repo.add([{ name: 'Z', amount: null, unit: null, category: 'other' }]);
    expect(await repo.add([{ name: 'z', amount: null, unit: null, category: 'other' }])).toEqual({ inserted: 0, merged: 0 });
  });

  it('round-trips through sync (booleans and numeric strings from the server)', async () => {
    const a = setup();
    await migrate(a.db);
    await a.repo.add([{ name: 'Leche', amount: 1500, unit: 'ml', category: 'dairyEggs' }, { name: 'Huevos', amount: 12, unit: 'unit', category: 'dairyEggs' }]);
    const eggs = (await a.repo.list()).find((i) => i.name === 'Huevos')!;
    await a.repo.setChecked(eggs.id, true);
    const server: Record<SyncTable, Record<string, unknown>[]> = {} as never;
    const sink: RemoteSink = {
      upsert: async (table, rows) => {
        server[table] = [...(server[table] ?? []), ...rows.map((r) => ({ ...r, user_id: 'u', server_updated_at: '2026-12-17T09:00:00+00:00' }))];
      },
    };
    expect(await pushPending(a.db, sink)).toEqual({ pushed: 2, requeued: 0 });
    expect(server.shopping_items?.map((r) => r.checked)).toEqual([false, true]);
    server.shopping_items = (server.shopping_items ?? []).map((r) => ({ ...r, amount: String(r.amount) }));
    const b = setup();
    await migrate(b.db);
    const source: RemoteSource = { fetchPage: async (table, after) => (server[table] ?? []).filter((r) => String(r.server_updated_at) > after.ts) };
    expect((await pullChanges(b.db, source)).applied).toBe(2);
    expect(await b.repo.list()).toEqual(await a.repo.list());
  });
});
