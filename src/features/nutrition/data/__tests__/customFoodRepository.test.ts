/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import { pullChanges, type RemoteSource } from '@/features/sync/data/pullEngine';
import { pushPending, type RemoteSink, type SyncTable } from '@/features/sync/data/syncEngine';
import { createTestDb } from '@/test/nodeSqlite';

import type { CustomFoodDraft } from '../../domain/customFoods';
import { CustomFoodRepository } from '../customFoodRepository';

function setup() {
  const db = createTestDb();
  let n = 0;
  let clock = Date.parse('2026-12-16T08:00:00.000Z');
  const repo = new CustomFoodRepository(db, { newId: () => `c-${++n}`, nowIso: () => new Date((clock += 1000)).toISOString() });
  return { db, repo };
}
const granola: CustomFoodDraft = { name: 'Granola casera', brand: 'Mía', per100g: { kcal: 450, proteinG: 12.5, carbsG: 60, fatG: null }, servingG: 40 };

describe('CustomFoodRepository', () => {
  it('creates, lists by name, updates and soft-deletes', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const a = await repo.save(null, granola);
    const b = await repo.save(null, { ...granola, name: 'Arroz con leche', brand: null, servingG: null });
    expect((await repo.list()).map((f) => f.name)).toEqual(['Arroz con leche', 'Granola casera']);
    expect((await repo.list())[1]).toEqual({ id: a, ...granola });
    await repo.save(a, { ...granola, per100g: { ...granola.per100g, fatG: 18 } });
    expect((await repo.list())[1]?.per100g.fatG).toBe(18);
    await repo.remove(b);
    expect((await repo.list()).map((f) => f.id)).toEqual([a]);
  });

  it('round-trips through sync (numeric strings from the server)', async () => {
    const a = setup();
    await migrate(a.db);
    const id = await a.repo.save(null, granola);
    const server: Record<SyncTable, Record<string, unknown>[]> = {} as never;
    const sink: RemoteSink = {
      upsert: async (table, rows) => {
        server[table] = [...(server[table] ?? []), ...rows.map((r) => ({ ...r, user_id: 'u', server_updated_at: '2026-12-16T09:00:00+00:00' }))];
      },
    };
    expect(await pushPending(a.db, sink)).toEqual({ pushed: 1, requeued: 0 });
    server.custom_foods = (server.custom_foods ?? []).map((r) => ({ ...r, kcal_100g: String(r.kcal_100g), protein_100g: String(r.protein_100g) }));
    const b = setup();
    await migrate(b.db);
    const source: RemoteSource = { fetchPage: async (table, after) => (server[table] ?? []).filter((r) => String(r.server_updated_at) > after.ts) };
    expect((await pullChanges(b.db, source)).applied).toBe(1);
    expect(await b.repo.list()).toEqual([{ id, ...granola }]);
  });
});
