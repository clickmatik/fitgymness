/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import { createTestDb } from '@/test/nodeSqlite';

import { PhotoRepository } from '../photoRepository';

describe('PhotoRepository', () => {
  it('adds, lists newest first, and removes returning the file name', async () => {
    const db = createTestDb();
    await migrate(db);
    const repo = new PhotoRepository(db, { nowIso: () => '2026-12-19T10:00:00.000Z' });
    await repo.add({ id: 'a', takenOn: '2026-11-19', pose: 'front', fileName: 'a.jpg', note: null });
    await repo.add({ id: 'b', takenOn: '2026-12-19', pose: 'side', fileName: 'b.jpg', note: 'Semana 4' });
    expect((await repo.list()).map((p) => [p.id, p.pose, p.note])).toEqual([
      ['b', 'side', 'Semana 4'],
      ['a', 'front', null],
    ]);
    expect(await repo.remove('a')).toBe('a.jpg');
    expect(await repo.remove('zzz')).toBeNull();
    expect((await repo.list()).length).toBe(1);
  });

  it('rejects an unknown pose at the database level', async () => {
    const db = createTestDb();
    await migrate(db);
    const repo = new PhotoRepository(db);
    await expect(repo.add({ id: 'x', takenOn: '2026-12-19', pose: 'nude' as never, fileName: 'x.jpg', note: null })).rejects.toThrow();
  });
});
