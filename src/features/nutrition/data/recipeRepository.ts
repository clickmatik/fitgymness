import type { Db } from '@/db/types';
import { newId as defaultNewId } from '@/lib/id';
import { nowIso as defaultNowIso } from '@/lib/time';

import { RECIPES_MAX, validateRecipe, type Recipe, type RecipeDraft, type RecipeIngredient } from '../domain/recipes';
import type { EntrySource } from '../domain/types';

interface RecipeRow {
  id: string;
  name: string;
  servings: number;
  updated_at: string;
}

interface IngredientRow {
  id: string;
  recipe_id: string;
  position: number;
  name: string;
  amount_g: number;
  kcal_100g: number | null;
  protein_100g: number | null;
  carbs_100g: number | null;
  fat_100g: number | null;
  source: EntrySource;
  external_id: string | null;
}

export class RecipeLimitError extends Error {
  constructor() {
    super('recipe limit reached');
  }
}

const toIngredient = (r: IngredientRow): RecipeIngredient => ({
  id: r.id,
  name: r.name,
  amountG: r.amount_g,
  per100g: { kcal: r.kcal_100g, proteinG: r.protein_100g, carbsG: r.carbs_100g, fatG: r.fat_100g },
  source: r.source,
  externalId: r.source === 'manual' ? null : r.external_id,
});

const COLS = 'id, recipe_id, position, name, amount_g, kcal_100g, protein_100g, carbs_100g, fat_100g, source, external_id';

/** Local (SQLite) recipes. Every write is marked pending for sync; deletes are soft. */
export class RecipeRepository {
  private readonly newId: () => string;
  private readonly nowIso: () => string;

  constructor(
    private readonly db: Db,
    deps: { newId?: () => string; nowIso?: () => string } = {},
  ) {
    this.newId = deps.newId ?? defaultNewId;
    this.nowIso = deps.nowIso ?? defaultNowIso;
  }

  /** Every live recipe with its live ingredients, by name. */
  async list(): Promise<Recipe[]> {
    const recipes = await this.db.getAllAsync<RecipeRow>(
      `SELECT id, name, servings, updated_at FROM recipes WHERE deleted_at IS NULL ORDER BY name COLLATE NOCASE ASC, id ASC`,
      [],
    );
    if (recipes.length === 0) return [];
    const rows = await this.db.getAllAsync<IngredientRow>(
      `SELECT ${COLS.split(', ').map((c) => `i.${c}`).join(', ')}
         FROM recipe_ingredients i JOIN recipes r ON r.id = i.recipe_id
        WHERE i.deleted_at IS NULL AND r.deleted_at IS NULL
        ORDER BY i.position ASC, i.created_at ASC, i.id ASC`,
      [],
    );
    const byRecipe = new Map<string, RecipeIngredient[]>();
    for (const r of rows) {
      const list = byRecipe.get(r.recipe_id) ?? [];
      list.push(toIngredient(r));
      byRecipe.set(r.recipe_id, list);
    }
    // A recipe whose ingredients have not arrived yet (partial sync) is not offered.
    return recipes
      .map((r) => ({ id: r.id, name: r.name, servings: r.servings, ingredients: byRecipe.get(r.id) ?? [], updatedAt: r.updated_at }))
      .filter((r) => r.ingredients.length > 0);
  }

  async get(id: string): Promise<Recipe | null> {
    const r = await this.db.getFirstAsync<RecipeRow>('SELECT id, name, servings, updated_at FROM recipes WHERE id = ? AND deleted_at IS NULL', [id]);
    if (!r) return null;
    const rows = await this.db.getAllAsync<IngredientRow>(
      `SELECT ${COLS} FROM recipe_ingredients WHERE recipe_id = ? AND deleted_at IS NULL ORDER BY position ASC, created_at ASC, id ASC`,
      [id],
    );
    return { id: r.id, name: r.name, servings: r.servings, ingredients: rows.map(toIngredient), updatedAt: r.updated_at };
  }

  /**
   * Creates or updates a recipe. Ingredients keep their ids: unchanged rows are left alone,
   * changed rows updated, missing rows soft-deleted, new rows inserted. Returns the recipe id.
   */
  async save(draft: RecipeDraft): Promise<string> {
    const v = validateRecipe(draft.name, String(draft.servings), draft.ingredients.length);
    if (!v.ok) throw new Error(`invalid recipe: ${v.errors.join(',')}`);
    if (!draft.id) {
      const count = await this.db.getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM recipes WHERE deleted_at IS NULL', []);
      if ((count?.c ?? 0) >= RECIPES_MAX) throw new RecipeLimitError();
    }
    const now = this.nowIso();
    const id = draft.id ?? this.newId();
    await this.db.withTransactionAsync(async () => {
      if (draft.id) {
        await this.db.runAsync(`UPDATE recipes SET name = ?, servings = ?, updated_at = ?, sync_status = 'pending' WHERE id = ? AND deleted_at IS NULL`, [v.name, v.servings, now, id]);
      } else {
        await this.db.runAsync(`INSERT INTO recipes (id, name, servings, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`, [id, v.name, v.servings, now, now]);
      }
      const existing = await this.db.getAllAsync<IngredientRow>(`SELECT ${COLS} FROM recipe_ingredients WHERE recipe_id = ? AND deleted_at IS NULL`, [id]);
      const byId = new Map(existing.map((e) => [e.id, e]));
      const keep = new Set<string>();
      for (const [position, ing] of draft.ingredients.entries()) {
        const externalId = ing.source === 'manual' ? null : ing.externalId;
        const values = [position, ing.name.trim(), ing.amountG, ing.per100g.kcal, ing.per100g.proteinG, ing.per100g.carbsG, ing.per100g.fatG, ing.source, externalId];
        const prev = byId.get(ing.id);
        if (prev) {
          keep.add(ing.id);
          const before = [prev.position, prev.name, prev.amount_g, prev.kcal_100g, prev.protein_100g, prev.carbs_100g, prev.fat_100g, prev.source, prev.external_id];
          if (before.every((x, i) => x === values[i])) continue;
          await this.db.runAsync(
            `UPDATE recipe_ingredients SET position = ?, name = ?, amount_g = ?, kcal_100g = ?, protein_100g = ?, carbs_100g = ?, fat_100g = ?,
               source = ?, external_id = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`,
            [...values, now, ing.id],
          );
        } else {
          // A draft id already used elsewhere (e.g. a copied recipe) gets a fresh one.
          const used = await this.db.getFirstAsync<{ id: string }>('SELECT id FROM recipe_ingredients WHERE id = ?', [ing.id]);
          await this.db.runAsync(
            `INSERT INTO recipe_ingredients (id, recipe_id, position, name, amount_g, kcal_100g, protein_100g, carbs_100g, fat_100g, source, external_id, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [used ? this.newId() : ing.id, id, ...values, now, now],
          );
        }
      }
      for (const e of existing) {
        if (keep.has(e.id)) continue;
        await this.db.runAsync(`UPDATE recipe_ingredients SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`, [now, now, e.id]);
      }
    });
    return id;
  }

  async remove(id: string): Promise<void> {
    const now = this.nowIso();
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `UPDATE recipe_ingredients SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE recipe_id = ? AND deleted_at IS NULL`,
        [now, now, id],
      );
      await this.db.runAsync(`UPDATE recipes SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`, [now, now, id]);
    });
  }
}
