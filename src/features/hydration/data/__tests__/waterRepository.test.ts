/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import { pullChanges, type RemoteSource } from '@/features/sync/data/pullEngine';
import { pushPending, type RemoteSink } from '@/features/sync/data/syncEngine';
import { createTestDb } from '@/test/nodeSqlite';

import { WaterRepository } from '../waterRepository';

function setup() {
  const db = createTestDb();
  let n = 0;
  let clock = Date.parse('2026-12-16T08:00:00.000Z');
  const repo = new WaterRepository(db, { newId: () => `w-${++n}`, nowIso: () => new Date((clock += 1000)).toISOString() });
  return { db, repo };
}

describe('WaterRepository', () => {
  it('adds, lists by day, soft-deletes and totals per day', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const a = await repo.add('2026-12-16', 250);
    const b = await repo.add('2026-12-16', 500);
    await repo.add('2026-12-15', 330);

    expect((await repo.listDay('2026-12-16')).map((l) => [l.id, l.amountMl])).toEqual([[a, 250], [b, 500]]);
    expect(await repo.dailyTotals('2026-12-10', '2026-12-16')).toEqual({ '2026-12-15': 330, '2026-12-16': 750 });

    await db.runAsync(`UPDATE water_logs SET sync_status = 'synced'`, []);
    await repo.remove(a);
    expect((await repo.listDay('2026-12-16')).map((l) => l.id)).toEqual([b]);
    expect(await repo.dailyTotals('2026-12-16', '2026-12-16')).toEqual({ '2026-12-16': 500 });
    const pending = await db.getAllAsync<{ id: string; deleted_at: string | null }>(`SELECT id, deleted_at FROM water_logs WHERE sync_status = 'pending'`, []);
    expect(pending).toHaveLength(1);
    expect(pending[0]?.id).toBe(a);
    expect(pending[0]?.deleted_at).not.toBeNull();
  });

  it('refuses invalid amounts before touching the database', async () => {
    const { db, repo } = setup();
    await migrate(db);
    await expect(repo.add('2026-12-16', 0)).rejects.toThrow('invalid water amount');
    await expect(repo.add('2026-12-16', 250.5)).rejects.toThrow('invalid water amount');
    await expect(repo.add('2026-12-16', 5000)).rejects.toThrow('invalid water amount');
    await expect(db.runAsync(`INSERT INTO water_logs (id, log_date, amount_ml, created_at, updated_at) VALUES ('x', 'hoy', 250, 'a', 'a')`, [])).rejects.toThrow();
    expect(await repo.listDay('2026-12-16')).toEqual([]);
  });

  it('pushes water logs to the server without user_id', async () => {
    const { db, repo } = setup();
    await migrate(db);
    await repo.add('2026-12-16', 250);
    const calls: { table: string; rows: Record<string, unknown>[] }[] = [];
    const sink: RemoteSink = { upsert: async (table, rows) => void calls.push({ table, rows }) };
    expect(await pushPending(db, sink)).toEqual({ pushed: 1, requeued: 0 });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.table).toBe('water_logs');
    expect(calls[0]?.rows[0]).toEqual({
      id: 'w-1', log_date: '2026-12-16', amount_ml: 250,
      created_at: '2026-12-16T08:00:01.000Z', updated_at: '2026-12-16T08:00:01.000Z', deleted_at: null,
    });
  });

  it('pulls water logs from another device (numbers from strings, newer wins, deletes apply)', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const server: Record<string, unknown>[] = [
      { id: 'r-1', user_id: 'u', log_date: '2026-12-16', amount_ml: '500', created_at: '2026-12-16T09:00:00+00:00', updated_at: '2026-12-16T09:00:00+00:00', deleted_at: null, server_updated_at: '2026-12-16T09:00:01+00:00' },
      { id: 'r-2', user_id: 'u', log_date: '2026-12-16', amount_ml: 250, created_at: '2026-12-16T09:05:00+00:00', updated_at: '2026-12-16T09:06:00+00:00', deleted_at: '2026-12-16T09:06:00+00:00', server_updated_at: '2026-12-16T09:06:01+00:00' },
    ];
    const source: RemoteSource = {
      fetchPage: async (table, after) =>
        table === 'water_logs' ? server.filter((r) => String(r.server_updated_at) > after.ts || (String(r.server_updated_at) === after.ts && String(r.id) > after.id)) : [],
    };
    const res = await pullChanges(db, source);
    expect(res.applied).toBe(2);
    expect((await repo.listDay('2026-12-16')).map((l) => [l.id, l.amountMl])).toEqual([['r-1', 500]]);
  });
});
