/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import { createTestDb } from '@/test/nodeSqlite';

import { JournalRepository } from '../journalRepository';

describe('JournalRepository', () => {
  it('saves one entry per day, replaces it, lists newest first and deletes for good', async () => {
    const db = createTestDb();
    await migrate(db);
    let n = 0;
    const repo = new JournalRepository(db, { newId: () => `j-${++n}`, nowIso: () => '2026-12-19T10:00:00.000Z' });
    const a = await repo.save('2026-12-19', { mood: 4, energy: 3, stress: null, note: 'Buen día' });
    await repo.save('2026-12-18', { mood: null, energy: null, stress: 2, note: null });
    expect(await repo.save('2026-12-19', { mood: 5, energy: 3, stress: 1, note: null })).toBe(a);
    expect((await repo.listBetween('2026-12-01', '2026-12-31')).map((e) => [e.date, e.mood, e.stress, e.note])).toEqual([
      ['2026-12-19', 5, 1, null],
      ['2026-12-18', null, 2, null],
    ]);
    await repo.remove('2026-12-18');
    expect(await repo.get('2026-12-18')).toBeNull();
    expect((await repo.exportAll()).length).toBe(1);
  });

  it('rejects values outside 1–5 at the database level', async () => {
    const db = createTestDb();
    await migrate(db);
    const repo = new JournalRepository(db);
    await expect(repo.save('2026-12-19', { mood: 7 as never, energy: null, stress: null, note: null })).rejects.toThrow();
  });
});
