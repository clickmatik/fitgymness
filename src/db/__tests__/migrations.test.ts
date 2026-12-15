/**
 * @jest-environment node
 */
import { migrate, MIGRATIONS } from '@/db/migrations';
import { createTestDb } from '@/test/nodeSqlite';

const T = '2026-12-15T10:00:00.000Z';

async function migrateTo(db: ReturnType<typeof createTestDb>, target: number) {
  await db.execAsync('PRAGMA foreign_keys = ON;');
  for (let v = 0; v < target; v++) {
    await db.execAsync(MIGRATIONS[v] as string);
    await db.execAsync(`PRAGMA user_version = ${v + 1}`);
  }
}

describe('migration 5 (diary sources)', () => {
  it('keeps every existing diary row, including deleted and synced ones', async () => {
    const db = createTestDb();
    await migrateTo(db, 4);
    await db.runAsync(
      `INSERT INTO diary_entries (id, entry_date, meal, name, amount_g, kcal, protein_g, carbs_g, fat_g, created_at, updated_at, deleted_at, sync_status)
       VALUES ('a', '2026-12-14', 'lunch', 'Arroz', 150, 195, 4, 42, 0.4, ?, ?, NULL, 'synced'), ('b', '2026-12-14', 'snack', 'Pan', NULL, NULL, NULL, NULL, NULL, ?, ?, ?, 'pending')`,
      [T, T, T, T, T],
    );
    expect(await migrate(db)).toBe(MIGRATIONS.length);
    const rows = await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM diary_entries ORDER BY id`, []);
    expect(rows).toEqual([
      expect.objectContaining({ id: 'a', kcal: 195, fat_g: 0.4, source: 'manual', external_id: null, deleted_at: null, sync_status: 'synced' }),
      expect.objectContaining({ id: 'b', kcal: null, source: 'manual', external_id: null, deleted_at: T, sync_status: 'pending' }),
    ]);
    const idx = await db.getAllAsync<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'diary_entries' ORDER BY name`, []);
    expect(idx.map((i) => i.name)).toEqual(['idx_diary_date', 'idx_diary_sync', 'sqlite_autoindex_diary_entries_1']);
  });

  it('accepts Open Food Facts rows only with a numeric barcode, and manual rows only without one', async () => {
    const db = createTestDb();
    await migrate(db);
    const ins = (id: string, source: string, ext: string | null) =>
      db.runAsync(
        `INSERT INTO diary_entries (id, entry_date, meal, name, source, external_id, created_at, updated_at) VALUES (?, '2026-12-15', 'lunch', 'X', ?, ?, ?, ?)`,
        [id, source, ext, T, T],
      );
    await expect(ins('ok1', 'open_food_facts', '8480000057105')).resolves.toBeDefined();
    await expect(ins('ok2', 'manual', null)).resolves.toBeDefined();
    await expect(ins('bad1', 'open_food_facts', null)).rejects.toThrow(/CHECK/);
    await expect(ins('bad2', 'open_food_facts', '84800abc')).rejects.toThrow(/CHECK/);
    await expect(ins('bad3', 'open_food_facts', '123')).rejects.toThrow(/CHECK/);
    await expect(ins('bad4', 'manual', '8480000057105')).rejects.toThrow(/CHECK/);
    await expect(ins('bad5', 'ai', null)).rejects.toThrow(/CHECK/);
  });
});

describe('migration 6 (Ciqual source)', () => {
  it('keeps Open Food Facts rows with their barcode', async () => {
    const db = createTestDb();
    await migrateTo(db, 5);
    await db.runAsync(
      `INSERT INTO diary_entries (id, entry_date, meal, name, amount_g, kcal, source, external_id, created_at, updated_at, sync_status)
       VALUES ('o', '2026-12-14', 'lunch', 'Pavo', 100, 89, 'open_food_facts', '8480000057105', ?, ?, 'synced')`,
      [T, T],
    );
    expect(await migrate(db)).toBe(MIGRATIONS.length);
    const row = await db.getFirstAsync<Record<string, unknown>>(`SELECT * FROM diary_entries WHERE id = 'o'`, []);
    expect(row).toEqual(expect.objectContaining({ source: 'open_food_facts', external_id: '8480000057105', kcal: 89, sync_status: 'synced' }));
    const idx = await db.getAllAsync<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'diary_entries' ORDER BY name`, []);
    expect(idx.map((i) => i.name)).toEqual(['idx_diary_date', 'idx_diary_sync', 'sqlite_autoindex_diary_entries_1']);
  });

  it('accepts Ciqual rows only with a numeric food code', async () => {
    const db = createTestDb();
    await migrate(db);
    const ins = (id: string, ext: string | null) =>
      db.runAsync(
        `INSERT INTO diary_entries (id, entry_date, meal, name, source, external_id, created_at, updated_at) VALUES (?, '2026-12-15', 'lunch', 'X', 'ciqual', ?, ?, ?)`,
        [id, ext, T, T],
      );
    await expect(ins('ok', '36017')).resolves.toBeDefined();
    await expect(ins('bad1', null)).rejects.toThrow(/CHECK/);
    await expect(ins('bad2', '36a17')).rejects.toThrow(/CHECK/);
    await expect(ins('bad3', '1234567')).rejects.toThrow(/CHECK/);
  });
});
