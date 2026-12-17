/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import { pullChanges, type RemoteSource } from '@/features/sync/data/pullEngine';
import { pushPending, type RemoteSink, type SyncTable } from '@/features/sync/data/syncEngine';
import { createTestDb } from '@/test/nodeSqlite';

import { RECIPES_MAX, type RecipeIngredient } from '../../domain/recipes';
import { RecipeLimitError, RecipeRepository } from '../recipeRepository';

function setup() {
  const db = createTestDb();
  let n = 0;
  let clock = Date.parse('2026-12-17T08:00:00.000Z');
  const repo = new RecipeRepository(db, { newId: () => `r-${++n}`, nowIso: () => new Date((clock += 1000)).toISOString() });
  return { db, repo };
}
const lentils: RecipeIngredient = { id: 'i-lentils', name: 'Lentejas, secas', amountG: 300, per100g: { kcal: 315, proteinG: 24.6, carbsG: 46.3, fatG: 1.5 }, source: 'ciqual', externalId: '20504' };
const tomato: RecipeIngredient = { id: 'i-tomato', name: 'Tomate frito', amountG: 150, per100g: { kcal: 80, proteinG: 1.5, carbsG: 10, fatG: 3.5 }, source: 'open_food_facts', externalId: '8410000000001' };
const salt: RecipeIngredient = { id: 'i-salt', name: 'Sal', amountG: 5, per100g: { kcal: null, proteinG: null, carbsG: null, fatG: null }, source: 'manual', externalId: null };

const pending = async (db: ReturnType<typeof setup>['db'], table: string) =>
  (await db.getAllAsync<{ id: string }>(`SELECT id FROM ${table} WHERE sync_status = 'pending' ORDER BY id`, [])).map((r) => r.id);

describe('RecipeRepository', () => {
  it('creates, lists by name, reads and soft-deletes recipes with their ingredients', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const a = await repo.save({ id: null, name: ' Sopa  ', servings: 2, ingredients: [salt] });
    const b = await repo.save({ id: null, name: 'Lentejas', servings: 4, ingredients: [lentils, tomato, salt] });
    let list = await repo.list();
    expect(list.map((r) => [r.id, r.name, r.servings, r.ingredients.map((i) => i.name)])).toEqual([
      [b, 'Lentejas', 4, ['Lentejas, secas', 'Tomate frito', 'Sal']],
      [a, 'Sopa', 2, ['Sal']],
    ]);
    // Salt's draft id was already used by "Sopa", so this recipe's salt got a fresh id.
    expect((await repo.get(b))?.ingredients).toEqual([lentils, tomato, { ...salt, id: 'r-3' }]);
    await repo.remove(a);
    list = await repo.list();
    expect(list.map((r) => r.name)).toEqual(['Lentejas']);
    expect(await repo.get(a)).toBeNull();
    const deleted = await db.getFirstAsync<{ c: number }>(`SELECT COUNT(*) AS c FROM recipe_ingredients WHERE deleted_at IS NOT NULL`, []);
    expect(deleted?.c).toBe(1);
    await expect(repo.save({ id: null, name: ' ', servings: 2, ingredients: [salt] })).rejects.toThrow('invalid recipe');
    await expect(repo.save({ id: null, name: 'Vacía', servings: 2, ingredients: [] })).rejects.toThrow('invalid recipe');
  });

  it('edits in place: unchanged ingredients stay untouched, changed ones update, removed ones are soft-deleted', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const id = await repo.save({ id: null, name: 'Lentejas', servings: 4, ingredients: [lentils, tomato, salt] });
    await db.runAsync(`UPDATE recipes SET sync_status = 'synced'`, []);
    await db.runAsync(`UPDATE recipe_ingredients SET sync_status = 'synced'`, []);
    const water: RecipeIngredient = { ...salt, id: 'i-water', name: 'Agua', amountG: 1000, per100g: { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 } };
    await repo.save({ id, name: 'Lentejas guisadas', servings: 5, ingredients: [lentils, { ...tomato, amountG: 200 }, water] });
    expect(await pending(db, 'recipes')).toEqual([id]);
    // lentils unchanged; tomato changed; salt removed; water new.
    expect(await pending(db, 'recipe_ingredients')).toEqual(['i-salt', 'i-tomato', 'i-water']);
    const r = await repo.get(id);
    expect(r).toMatchObject({ name: 'Lentejas guisadas', servings: 5 });
    expect(r?.ingredients.map((i) => [i.name, i.amountG])).toEqual([
      ['Lentejas, secas', 300],
      ['Tomate frito', 200],
      ['Agua', 1000],
    ]);
  });

  it('never reuses an ingredient id from another recipe', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const a = await repo.save({ id: null, name: 'A', servings: 1, ingredients: [lentils] });
    const b = await repo.save({ id: null, name: 'B', servings: 1, ingredients: [lentils] });
    expect((await repo.get(a))?.ingredients[0]?.id).toBe('i-lentils');
    expect((await repo.get(b))?.ingredients[0]?.id).not.toBe('i-lentils');
  });

  it('enforces the limit', async () => {
    const { db, repo } = setup();
    await migrate(db);
    for (let i = 0; i < RECIPES_MAX; i++) await repo.save({ id: null, name: `Receta ${i}`, servings: 1, ingredients: [{ ...salt, id: `x-${i}` }] });
    await expect(repo.save({ id: null, name: 'Una más', servings: 1, ingredients: [{ ...salt, id: 'y' }] })).rejects.toBeInstanceOf(RecipeLimitError);
  });

  it('round-trips through sync (recipe before ingredients), keeps sources and unknown values', async () => {
    const a = setup();
    await migrate(a.db);
    const id = await a.repo.save({ id: null, name: 'Lentejas', servings: 4, ingredients: [lentils, tomato, salt] });
    const server: Record<SyncTable, Record<string, unknown>[]> = {} as never;
    const calls: string[] = [];
    const sink: RemoteSink = {
      upsert: async (table, rows) => {
        calls.push(table);
        server[table] = [...(server[table] ?? []), ...rows.map((r, i) => ({ ...r, user_id: 'u', server_updated_at: `2026-12-17T09:00:0${i}+00:00` }))];
      },
    };
    expect(await pushPending(a.db, sink)).toEqual({ pushed: 4, requeued: 0 });
    expect(calls).toEqual(['recipes', 'recipe_ingredients']);
    // The server returns numerics as strings.
    const str = (v: unknown) => (v == null ? null : String(v));
    server.recipe_ingredients = (server.recipe_ingredients ?? []).map((r) => ({ ...r, amount_g: str(r.amount_g), kcal_100g: str(r.kcal_100g), fat_100g: str(r.fat_100g) }));

    const b = setup();
    await migrate(b.db);
    const source: RemoteSource = { fetchPage: async (table, after) => (server[table] ?? []).filter((r) => String(r.server_updated_at) > after.ts) };
    expect((await pullChanges(b.db, source)).applied).toBe(4);
    expect(await b.repo.get(id)).toMatchObject({ id, name: 'Lentejas', servings: 4, ingredients: [lentils, tomato, salt] });
  });
});
