/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import { createTestDb } from '@/test/nodeSqlite';

import { DiaryRepository } from '../diaryRepository';

function setup() {
  const db = createTestDb();
  let n = 0;
  let clock = Date.parse('2026-12-15T08:00:00.000Z');
  const repo = new DiaryRepository(db, { newId: () => `e-${++n}`, nowIso: () => new Date((clock += 1000)).toISOString() });
  return { db, repo };
}

const oats = { name: 'Avena', meal: 'breakfast' as const, amountG: 60, kcal: 233.4, proteinG: 8.1, carbsG: 35.8, fatG: 4.2 };

describe('DiaryRepository', () => {
  it('adds, lists by day, updates and soft-deletes entries (pending for sync)', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const a = await repo.add('2026-12-15', oats);
    const b = await repo.add('2026-12-15', { ...oats, name: 'Manzana', meal: 'snack', amountG: null, kcal: null, proteinG: null, carbsG: null, fatG: null });
    await repo.add('2026-12-16', oats);

    let day = await repo.listDay('2026-12-15');
    expect(day.map((e) => e.id)).toEqual([a, b]);
    expect(day[0]).toMatchObject({ date: '2026-12-15', meal: 'breakfast', kcal: 233.4, amountG: 60, source: 'manual' });
    expect(day[1]).toMatchObject({ kcal: null, proteinG: null }); // unknown stays unknown

    await db.runAsync(`UPDATE diary_entries SET sync_status = 'synced'`, []);
    await repo.update(a, { ...oats, kcal: 240 });
    expect((await repo.get(a))?.kcal).toBe(240);
    await repo.remove(b);
    day = await repo.listDay('2026-12-15');
    expect(day.map((e) => e.id)).toEqual([a]);
    expect(await repo.get(b)).toBeNull();
    const pending = await db.getAllAsync<{ id: string }>(`SELECT id FROM diary_entries WHERE sync_status = 'pending' ORDER BY id`, []);
    expect(pending.map((r) => r.id)).toEqual([a, b]);
    db.close();
  });

  it('lists recent foods once per name, newest first', async () => {
    const { db, repo } = setup();
    await migrate(db);
    await repo.add('2026-12-14', oats);
    await repo.add('2026-12-14', { ...oats, name: 'Plátano' });
    await repo.add('2026-12-15', { ...oats, name: 'avena', kcal: 250 });
    const recent = await repo.recent();
    expect(recent.map((r) => [r.name, r.kcal])).toEqual([
      ['avena', 250],
      ['Plátano', 233.4],
    ]);
    db.close();
  });

  it('rejects out-of-range values at the database level', async () => {
    const { db, repo } = setup();
    await migrate(db);
    await expect(repo.add('2026-12-15', { ...oats, kcal: -5 })).rejects.toThrow();
    await expect(repo.add('15-12-2026', oats)).rejects.toThrow();
    await expect(repo.add('2026-12-15', { ...oats, name: '' })).rejects.toThrow();
    db.close();
  });

  it('stores the Open Food Facts origin and drops it when saved as manual', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const id = await repo.add('2026-12-15', oats, { source: 'open_food_facts', externalId: '8480000057105' });
    expect(await repo.get(id)).toMatchObject({ source: 'open_food_facts', externalId: '8480000057105' });
    expect((await repo.recent())[0]).toMatchObject({ source: 'open_food_facts', externalId: '8480000057105' });
    await repo.update(id, { ...oats, kcal: 250 });
    expect(await repo.get(id)).toMatchObject({ source: 'manual', externalId: null, kcal: 250 });
    const plain = await repo.add('2026-12-15', oats);
    expect(await repo.get(plain)).toMatchObject({ source: 'manual', externalId: null });
  });

  it('stores the Ciqual origin with its food code', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const id = await repo.add('2026-12-15', oats, { source: 'ciqual', externalId: '32140' });
    expect(await repo.get(id)).toMatchObject({ source: 'ciqual', externalId: '32140' });
    await repo.update(id, oats, { source: 'manual' });
    expect(await repo.get(id)).toMatchObject({ source: 'manual', externalId: null });
  });

  it('lists the dates with live entries in a range', async () => {
    const { db, repo } = setup();
    await migrate(db);
    await repo.add('2026-12-13', oats);
    await repo.add('2026-12-15', oats);
    await repo.add('2026-12-15', oats);
    const gone = await repo.add('2026-12-16', oats);
    await repo.add('2026-12-21', oats);
    await repo.remove(gone);
    expect(await repo.datesWithEntries('2026-12-14', '2026-12-20')).toEqual(['2026-12-15']);
    const range = await repo.listRange('2026-12-14', '2026-12-21');
    expect(range.map((r) => r.date)).toEqual(['2026-12-15', '2026-12-15', '2026-12-21']);
  });
});
