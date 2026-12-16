/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import { pullChanges, type RemoteSource } from '@/features/sync/data/pullEngine';
import { pushPending, type RemoteSink, type SyncTable } from '@/features/sync/data/syncEngine';
import { createTestDb } from '@/test/nodeSqlite';

import { HABITS_MAX } from '../../domain/habits';
import { HabitLimitError, HabitRepository } from '../habitRepository';

function setup() {
  const db = createTestDb();
  let n = 0;
  let clock = Date.parse('2026-12-16T08:00:00.000Z');
  const repo = new HabitRepository(db, { newId: () => `h-${++n}`, nowIso: () => new Date((clock += 1000)).toISOString() });
  return { db, repo };
}
const draft = (name: string, over = {}) => ({ name, icon: 'walk-outline' as const, weekdays: 127, paused: false, ...over });

describe('HabitRepository', () => {
  it('creates, edits, orders and soft-deletes habits', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const a = await repo.save(null, draft('Caminar'));
    const b = await repo.save(null, draft('  Leer ', { icon: 'book-outline', weekdays: 0b0010101 }));
    expect(await repo.list()).toEqual([
      { id: a, name: 'Caminar', icon: 'walk-outline', weekdays: 127, paused: false, position: 0 },
      { id: b, name: 'Leer', icon: 'book-outline', weekdays: 0b0010101, paused: false, position: 1 },
    ]);
    await repo.save(a, draft('Caminar 30 min', { paused: true }));
    expect(await repo.get(a)).toMatchObject({ name: 'Caminar 30 min', paused: true });
    await expect(repo.save(null, draft('   '))).rejects.toThrow('invalid habit: nameEmpty');

    await db.runAsync(`UPDATE habits SET sync_status = 'synced'`, []);
    await repo.setOrder([b, a]);
    expect((await repo.list()).map((h) => h.id)).toEqual([b, a]);
    expect(await db.getAllAsync(`SELECT id FROM habits WHERE sync_status = 'pending' ORDER BY id`, [])).toHaveLength(2);

    await repo.setDone(a, '2026-12-16', true);
    await repo.remove(a);
    expect((await repo.list()).map((h) => h.id)).toEqual([b]);
    expect(await repo.get(a)).toBeNull();
    expect((await db.getFirstAsync<{ c: number }>(`SELECT COUNT(*) AS c FROM habit_logs WHERE deleted_at IS NULL`, []))?.c).toBe(0);
  });

  it('checks and unchecks a day idempotently, deduping rows from two devices', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const a = await repo.save(null, draft('Caminar'));
    await repo.setDone(a, '2026-12-16', true);
    await repo.setDone(a, '2026-12-16', true);
    await repo.setDone(a, '2026-12-14', true);
    // A second device's row for the same day arrives via sync.
    await db.runAsync(`INSERT INTO habit_logs (id, habit_id, log_date, created_at, updated_at, sync_status) VALUES ('other', ?, '2026-12-16', 'x', 'x', 'synced')`, [a]);
    expect(await repo.doneBetween('2026-12-14', '2026-12-20')).toEqual(new Map([[a, new Set(['2026-12-14', '2026-12-16'])]]));
    await repo.setDone(a, '2026-12-16', false);
    expect(await repo.doneBetween('2026-12-16', '2026-12-16')).toEqual(new Map());
    expect((await db.getFirstAsync<{ c: number }>(`SELECT COUNT(*) AS c FROM habit_logs WHERE log_date = '2026-12-16' AND deleted_at IS NOT NULL AND sync_status = 'pending'`, []))?.c).toBe(2);
  });

  it('refuses more than the habit limit', async () => {
    const { db, repo } = setup();
    await migrate(db);
    for (let i = 0; i < HABITS_MAX; i++) await repo.save(null, draft(`H${i}`));
    await expect(repo.save(null, draft('Una más'))).rejects.toBeInstanceOf(HabitLimitError);
  });

  it('pushes habits before their logs and pulls them on another device', async () => {
    const a = setup();
    await migrate(a.db);
    const id = await a.repo.save(null, draft('Estirar', { paused: true, weekdays: 3 }));
    await a.repo.setDone(id, '2026-12-16', true);
    const server: Record<SyncTable, Record<string, unknown>[]> = {} as never;
    const calls: string[] = [];
    const sink: RemoteSink = {
      upsert: async (table, rows) => {
        calls.push(table);
        server[table] = [...(server[table] ?? []), ...rows.map((r, i) => ({ ...r, user_id: 'u', server_updated_at: `2026-12-16T09:00:0${i}+00:00` }))];
      },
    };
    expect(await pushPending(a.db, sink)).toEqual({ pushed: 2, requeued: 0 });
    expect(calls).toEqual(['habits', 'habit_logs']);
    expect(server.habits?.[0]).toMatchObject({ paused: true, weekdays: 3, icon: 'walk-outline' });

    const b = setup();
    await migrate(b.db);
    const source: RemoteSource = { fetchPage: async (table, after) => (server[table] ?? []).filter((r) => String(r.server_updated_at) > after.ts) };
    expect((await pullChanges(b.db, source)).applied).toBe(2);
    expect(await b.repo.list()).toEqual([{ id, name: 'Estirar', icon: 'walk-outline', weekdays: 3, paused: true, position: 0 }]);
    expect(await b.repo.doneBetween('2026-12-16', '2026-12-16')).toEqual(new Map([[id, new Set(['2026-12-16'])]]));
  });
});
