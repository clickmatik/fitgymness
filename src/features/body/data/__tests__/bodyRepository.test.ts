/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import { pullChanges } from '@/features/sync/data/pullEngine';
import { CONSENT_GATED_TABLES, countPending, getMeta, pushPending, resetTableSync, setMeta, type RemoteSink } from '@/features/sync/data/syncEngine';
import { createTestDb } from '@/test/nodeSqlite';

import { EMPTY_BODY_VALUES } from '../../domain/body';
import { BodyRepository } from '../bodyRepository';

function setup() {
  const db = createTestDb();
  let n = 0;
  let clock = Date.parse('2026-12-17T08:00:00.000Z');
  const repo = new BodyRepository(db, { newId: () => `b-${++n}`, nowIso: () => new Date((clock += 1000)).toISOString() });
  return { db, repo };
}

describe('BodyRepository', () => {
  it('saves one entry per date, replaces every value, lists newest first and soft-deletes', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const a = await repo.save('2026-12-17', { ...EMPTY_BODY_VALUES, weight: 82.5, waist: 86 });
    await repo.save('2026-12-10', { ...EMPTY_BODY_VALUES, arm: 35 });
    expect(await repo.save('2026-12-17', { ...EMPTY_BODY_VALUES, weight: 82.1 })).toBe(a);
    expect((await repo.listBetween('2026-12-01', '2026-12-17')).map((l) => [l.date, l.weight, l.waist, l.arm])).toEqual([
      ['2026-12-17', 82.1, null, null],
      ['2026-12-10', null, null, 35],
    ]);
    await db.runAsync(`UPDATE body_logs SET sync_status = 'synced'`, []);
    await repo.remove('2026-12-10');
    expect(await repo.get('2026-12-10')).toBeNull();
    expect(await db.getAllAsync(`SELECT id FROM body_logs WHERE sync_status = 'pending'`, [])).toHaveLength(1);
  });

  it('keeps the latest of two entries for the same date and deletes both', async () => {
    const { db, repo } = setup();
    await migrate(db);
    await repo.save('2026-12-17', { ...EMPTY_BODY_VALUES, weight: 80 });
    await db.runAsync(
      `INSERT INTO body_logs (id, log_date, weight_kg, created_at, updated_at, sync_status) VALUES ('other', '2026-12-17', 81, 'x', '2026-12-17T09:00:00.000Z', 'synced')`,
      [],
    );
    expect(await repo.get('2026-12-17')).toMatchObject({ id: 'other', weight: 81 });
    await repo.remove('2026-12-17');
    expect(await repo.get('2026-12-17')).toBeNull();
  });

  it('rejects empty and impossible entries at the database', async () => {
    const { db, repo } = setup();
    await migrate(db);
    await expect(repo.save('2026-12-17', { ...EMPTY_BODY_VALUES })).rejects.toThrow();
    await expect(repo.save('2026-12-17', { ...EMPTY_BODY_VALUES, weight: 5 })).rejects.toThrow();
    await expect(repo.save('2026-12-17', { ...EMPTY_BODY_VALUES, thigh: 301 })).rejects.toThrow();
  });

  it('pushes the entry and pulls numeric strings back as numbers', async () => {
    const { db, repo } = setup();
    await migrate(db);
    await repo.save('2026-12-17', { ...EMPTY_BODY_VALUES, weight: 82.5, hip: 99.5 });
    const rows: Record<string, unknown>[] = [];
    const sink: RemoteSink = { upsert: async (table, r) => void (table === 'body_logs' && rows.push(...r)) };
    await pushPending(db, sink);
    expect(rows).toEqual([
      {
        id: 'b-1', log_date: '2026-12-17', weight_kg: 82.5, waist_cm: null, hip_cm: 99.5, chest_cm: null, arm_cm: null, thigh_cm: null,
        created_at: '2026-12-17T08:00:01.000Z', updated_at: '2026-12-17T08:00:01.000Z', deleted_at: null,
      },
    ]);

    const other = setup();
    await migrate(other.db);
    const served = [{ ...rows[0], weight_kg: '82.50', hip_cm: '99.5', user_id: 'u', server_updated_at: '2026-12-17T08:00:02.000Z' }];
    await pullChanges(other.db, { fetchPage: async (table, after) => (table === 'body_logs' && after.id !== 'b-1' ? served : []) });
    expect(await other.repo.get('2026-12-17')).toMatchObject({ weight: 82.5, hip: 99.5, waist: null });
  });

  it('never uploads or downloads the body log without its own consent, and resets after a withdrawal', async () => {
    const { db, repo } = setup();
    await migrate(db);
    await repo.save('2026-12-17', { ...EMPTY_BODY_VALUES, weight: 70 });
    expect(CONSENT_GATED_TABLES).toEqual(['body_logs']);
    expect(await countPending(db, CONSENT_GATED_TABLES)).toBe(0);
    expect(await countPending(db)).toBe(1);
    const tables: string[] = [];
    await pushPending(db, { upsert: async (table) => void tables.push(table) }, undefined, CONSENT_GATED_TABLES);
    const fetched: string[] = [];
    await pullChanges(db, { fetchPage: async (table) => (fetched.push(table), []) }, { skip: CONSENT_GATED_TABLES });
    expect(tables).toEqual([]);
    expect(fetched).not.toContain('body_logs');
    expect(await db.getAllAsync(`SELECT id FROM body_logs WHERE sync_status = 'pending'`, [])).toHaveLength(1);

    // With consent it uploads; a withdrawal makes every row pending again and forgets the cursor.
    await pushPending(db, { upsert: async () => undefined });
    await setMeta(db, 'pull_cursor:body_logs', '2026-12-17T08:00:00.000Z');
    expect(await countPending(db)).toBe(0);
    await resetTableSync(db, 'body_logs');
    expect(await countPending(db)).toBe(1);
    expect(await getMeta(db, 'pull_cursor:body_logs')).toBeNull();
  });
});
