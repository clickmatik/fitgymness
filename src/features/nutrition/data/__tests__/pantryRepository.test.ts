/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import { pullChanges, type RemoteSource } from '@/features/sync/data/pullEngine';
import { pushPending, type RemoteSink, type SyncTable } from '@/features/sync/data/syncEngine';
import { createTestDb } from '@/test/nodeSqlite';

import { PANTRY_ITEMS_MAX, pantryFromBought } from '../../domain/pantry';
import { PantryLimitError, PantryRepository } from '../pantryRepository';
import { ShoppingRepository } from '../shoppingRepository';

function setup() {
  const db = createTestDb();
  let n = 0;
  let clock = Date.parse('2026-12-17T08:00:00.000Z');
  const deps = { newId: () => `p-${++n}`, nowIso: () => new Date((clock += 1000)).toISOString() };
  return { db, repo: new PantryRepository(db, deps), shopping: new ShoppingRepository(db, deps) };
}

describe('PantryRepository', () => {
  it('adds with merging, edits and removes', async () => {
    const { db, repo } = setup();
    await migrate(db);
    expect(await repo.add([{ name: 'Arroz', amount: 500, unit: 'g', location: 'pantry', expiresOn: null }])).toEqual({ inserted: 1, merged: 0 });
    expect(await repo.add([{ name: 'arroz', amount: 1000, unit: 'g', location: 'pantry', expiresOn: null }])).toEqual({ inserted: 0, merged: 1 });
    const [rice] = await repo.list();
    expect(rice).toMatchObject({ name: 'Arroz', amount: 1500, unit: 'g', location: 'pantry', expiresOn: null });
    await repo.update(rice!.id, { name: 'Arroz', amount: 200, unit: 'g', location: 'pantry', expiresOn: '2027-03-01' });
    expect((await repo.list())[0]).toMatchObject({ amount: 200, expiresOn: '2027-03-01' });
    await repo.remove(rice!.id);
    expect(await repo.list()).toEqual([]);
  });

  it('moves bought shopping items in one go and enforces the limit', async () => {
    const { db, repo, shopping } = setup();
    await migrate(db);
    await shopping.add([
      { name: 'Leche', amount: 1000, unit: 'ml', category: 'dairyEggs' },
      { name: 'Lejía', amount: null, unit: null, category: 'household' },
      { name: 'Pan', amount: null, unit: null, category: 'bakery' },
    ]);
    for (const i of await shopping.list()) if (i.name !== 'Pan') await shopping.setChecked(i.id, true);
    const move = pantryFromBought(await shopping.list());
    expect(await repo.moveFromShopping(move.ids, move.values)).toEqual({ inserted: 1, merged: 0 });
    expect((await shopping.list()).map((i) => i.name)).toEqual(['Lejía', 'Pan']);
    expect(await repo.list()).toEqual([expect.objectContaining({ name: 'Leche', location: 'fridge', amount: 1000, unit: 'ml' })]);

    await repo.add(Array.from({ length: PANTRY_ITEMS_MAX - 1 }, (_, i) => ({ name: `x${i}`, amount: null, unit: null, location: 'pantry' as const, expiresOn: null })));
    const before = await shopping.list();
    await expect(repo.moveFromShopping([before[1]!.id], [{ name: 'Pan', amount: null, unit: null, location: 'pantry', expiresOn: null }])).rejects.toBeInstanceOf(PantryLimitError);
    // Nothing half-done: the shopping line is still there.
    expect(await shopping.list()).toHaveLength(2);
  });

  it('round-trips through sync (dates and numeric strings from the server)', async () => {
    const a = setup();
    await migrate(a.db);
    await a.repo.add([
      { name: 'Leche', amount: 1000, unit: 'ml', location: 'fridge', expiresOn: '2026-12-24' },
      { name: 'Sal', amount: null, unit: null, location: 'pantry', expiresOn: null },
    ]);
    const server: Record<SyncTable, Record<string, unknown>[]> = {} as never;
    const sink: RemoteSink = {
      upsert: async (table, rows) => {
        server[table] = [...(server[table] ?? []), ...rows.map((r) => ({ ...r, user_id: 'u', server_updated_at: '2026-12-17T09:00:00+00:00' }))];
      },
    };
    expect(await pushPending(a.db, sink)).toEqual({ pushed: 2, requeued: 0 });
    server.pantry_items = (server.pantry_items ?? []).map((r) => ({ ...r, amount: r.amount == null ? null : String(r.amount) }));
    const b = setup();
    await migrate(b.db);
    const source: RemoteSource = { fetchPage: async (table, after) => (server[table] ?? []).filter((r) => String(r.server_updated_at) > after.ts) };
    expect((await pullChanges(b.db, source)).applied).toBe(2);
    expect(await b.repo.list()).toEqual(await a.repo.list());
  });
});
