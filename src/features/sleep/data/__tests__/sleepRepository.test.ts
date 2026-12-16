/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import { pushPending, type RemoteSink } from '@/features/sync/data/syncEngine';
import { createTestDb } from '@/test/nodeSqlite';

import { SleepRepository } from '../sleepRepository';

function setup() {
  const db = createTestDb();
  let n = 0;
  let clock = Date.parse('2026-12-16T08:00:00.000Z');
  const repo = new SleepRepository(db, { newId: () => `s-${++n}`, nowIso: () => new Date((clock += 1000)).toISOString() });
  return { db, repo };
}

describe('SleepRepository', () => {
  it('saves one night per date, replaces it, lists newest first and soft-deletes', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const a = await repo.save('2026-12-16', { bedMinutes: 1410, wakeMinutes: 420, quality: 4 });
    await repo.save('2026-12-15', { bedMinutes: 0, wakeMinutes: 360, quality: null });
    expect(await repo.save('2026-12-16', { bedMinutes: 1380, wakeMinutes: 420, quality: 5 })).toBe(a);
    expect((await repo.listBetween('2026-12-10', '2026-12-16')).map((l) => [l.date, l.bedMinutes, l.quality])).toEqual([
      ['2026-12-16', 1380, 5],
      ['2026-12-15', 0, null],
    ]);
    await db.runAsync(`UPDATE sleep_logs SET sync_status = 'synced'`, []);
    await repo.remove('2026-12-15');
    expect(await repo.get('2026-12-15')).toBeNull();
    expect(await db.getAllAsync(`SELECT id FROM sleep_logs WHERE sync_status = 'pending'`, [])).toHaveLength(1);
  });

  it('keeps the latest of two entries for the same night and deletes both', async () => {
    const { db, repo } = setup();
    await migrate(db);
    await repo.save('2026-12-16', { bedMinutes: 1410, wakeMinutes: 420, quality: 2 });
    await db.runAsync(
      `INSERT INTO sleep_logs (id, night_date, bed_minutes, wake_minutes, quality, created_at, updated_at, sync_status) VALUES ('other', '2026-12-16', 1320, 390, 4, 'x', '2026-12-16T09:00:00.000Z', 'synced')`,
      [],
    );
    expect(await repo.get('2026-12-16')).toMatchObject({ id: 'other', quality: 4 });
    await repo.remove('2026-12-16');
    expect(await repo.get('2026-12-16')).toBeNull();
  });

  it('rejects impossible values at the database', async () => {
    const { db, repo } = setup();
    await migrate(db);
    await expect(repo.save('2026-12-16', { bedMinutes: 1440, wakeMinutes: 420, quality: null })).rejects.toThrow();
    await expect(repo.save('2026-12-16', { bedMinutes: 10, wakeMinutes: 420, quality: 6 as never })).rejects.toThrow();
  });

  it('pushes the night to the server', async () => {
    const { db, repo } = setup();
    await migrate(db);
    await repo.save('2026-12-16', { bedMinutes: 1410, wakeMinutes: 420, quality: 3 });
    const rows: Record<string, unknown>[] = [];
    const sink: RemoteSink = { upsert: async (table, r) => void (table === 'sleep_logs' && rows.push(...r)) };
    await pushPending(db, sink);
    expect(rows).toEqual([
      { id: 's-1', night_date: '2026-12-16', bed_minutes: 1410, wake_minutes: 420, quality: 3, created_at: '2026-12-16T08:00:01.000Z', updated_at: '2026-12-16T08:00:01.000Z', deleted_at: null },
    ]);
  });
});
