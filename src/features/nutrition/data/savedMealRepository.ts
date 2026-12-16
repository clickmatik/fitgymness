import type { Db } from '@/db/types';
import { newId as defaultNewId } from '@/lib/id';
import { nowIso as defaultNowIso } from '@/lib/time';

import { SAVED_MEALS_MAX, validateSavedMeal, type SavedMeal, type SavedMealItem } from '../domain/savedMeals';
import type { EntrySource } from '../domain/types';

interface MealRow {
  id: string;
  name: string;
  updated_at: string;
}

interface ItemRow {
  saved_meal_id: string;
  name: string;
  amount_g: number | null;
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  source: EntrySource;
  external_id: string | null;
}

export class SavedMealLimitError extends Error {
  constructor() {
    super('saved meal limit reached');
  }
}

/** Local (SQLite) saved meals. Every write is marked pending for sync; deletes are soft. */
export class SavedMealRepository {
  private readonly newId: () => string;
  private readonly nowIso: () => string;

  constructor(
    private readonly db: Db,
    deps: { newId?: () => string; nowIso?: () => string } = {},
  ) {
    this.newId = deps.newId ?? defaultNewId;
    this.nowIso = deps.nowIso ?? defaultNowIso;
  }

  /** Every live saved meal with its live items, by name. */
  async list(): Promise<SavedMeal[]> {
    const meals = await this.db.getAllAsync<MealRow>(`SELECT id, name, updated_at FROM saved_meals WHERE deleted_at IS NULL ORDER BY name COLLATE NOCASE ASC, id ASC`, []);
    if (meals.length === 0) return [];
    const items = await this.db.getAllAsync<ItemRow>(
      `SELECT i.saved_meal_id, i.name, i.amount_g, i.kcal, i.protein_g, i.carbs_g, i.fat_g, i.source, i.external_id
         FROM saved_meal_items i JOIN saved_meals m ON m.id = i.saved_meal_id
        WHERE i.deleted_at IS NULL AND m.deleted_at IS NULL
        ORDER BY i.position ASC, i.created_at ASC, i.id ASC`,
      [],
    );
    const byMeal = new Map<string, SavedMealItem[]>();
    for (const r of items) {
      const list = byMeal.get(r.saved_meal_id) ?? [];
      list.push({ name: r.name, amountG: r.amount_g, kcal: r.kcal, proteinG: r.protein_g, carbsG: r.carbs_g, fatG: r.fat_g, source: r.source, externalId: r.external_id });
      byMeal.set(r.saved_meal_id, list);
    }
    // A meal whose items have not arrived yet (partial sync) is not offered.
    return meals.map((m) => ({ id: m.id, name: m.name, items: byMeal.get(m.id) ?? [], updatedAt: m.updated_at })).filter((m) => m.items.length > 0);
  }

  /** Creates a saved meal with copies of `items`. Returns its id. */
  async create(name: string, items: readonly SavedMealItem[]): Promise<string> {
    const v = validateSavedMeal(name, items.length);
    if (!v.ok) throw new Error(`invalid saved meal: ${v.error}`);
    const count = await this.db.getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM saved_meals WHERE deleted_at IS NULL', []);
    if ((count?.c ?? 0) >= SAVED_MEALS_MAX) throw new SavedMealLimitError();
    const id = this.newId();
    const now = this.nowIso();
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(`INSERT INTO saved_meals (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)`, [id, v.name, now, now]);
      for (let i = 0; i < items.length; i++) {
        const it = items[i] as SavedMealItem;
        await this.db.runAsync(
          `INSERT INTO saved_meal_items (id, saved_meal_id, position, name, amount_g, kcal, protein_g, carbs_g, fat_g, source, external_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [this.newId(), id, i, it.name, it.amountG, it.kcal, it.proteinG, it.carbsG, it.fatG, it.source, it.source === 'manual' ? null : it.externalId, now, now],
        );
      }
    });
    return id;
  }

  async rename(id: string, name: string): Promise<void> {
    const v = validateSavedMeal(name, 1);
    if (!v.ok) throw new Error(`invalid saved meal: ${v.error}`);
    await this.db.runAsync(`UPDATE saved_meals SET name = ?, updated_at = ?, sync_status = 'pending' WHERE id = ? AND deleted_at IS NULL`, [v.name, this.nowIso(), id]);
  }

  async remove(id: string): Promise<void> {
    const now = this.nowIso();
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `UPDATE saved_meal_items SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE saved_meal_id = ? AND deleted_at IS NULL`,
        [now, now, id],
      );
      await this.db.runAsync(`UPDATE saved_meals SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`, [now, now, id]);
    });
  }
}
