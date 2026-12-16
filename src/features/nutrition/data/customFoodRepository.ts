import type { Db } from '@/db/types';
import { newId as defaultNewId } from '@/lib/id';
import { nowIso as defaultNowIso } from '@/lib/time';

import { CUSTOM_FOODS_MAX, type CustomFood, type CustomFoodDraft } from '../domain/customFoods';

interface Row {
  id: string;
  name: string;
  brand: string | null;
  kcal_100g: number | null;
  protein_100g: number | null;
  carbs_100g: number | null;
  fat_100g: number | null;
  serving_g: number | null;
}

const map = (r: Row): CustomFood => ({
  id: r.id,
  name: r.name,
  brand: r.brand,
  per100g: { kcal: r.kcal_100g, proteinG: r.protein_100g, carbsG: r.carbs_100g, fatG: r.fat_100g },
  servingG: r.serving_g,
});

export class CustomFoodLimitError extends Error {
  constructor() {
    super('custom food limit reached');
  }
}

/** Local (SQLite) custom foods. Every write is marked pending for sync; deletes are soft. */
export class CustomFoodRepository {
  private readonly newId: () => string;
  private readonly nowIso: () => string;

  constructor(
    private readonly db: Db,
    deps: { newId?: () => string; nowIso?: () => string } = {},
  ) {
    this.newId = deps.newId ?? defaultNewId;
    this.nowIso = deps.nowIso ?? defaultNowIso;
  }

  async list(): Promise<CustomFood[]> {
    const rows = await this.db.getAllAsync<Row>(
      `SELECT id, name, brand, kcal_100g, protein_100g, carbs_100g, fat_100g, serving_g FROM custom_foods
        WHERE deleted_at IS NULL ORDER BY name COLLATE NOCASE ASC, id ASC`,
      [],
    );
    return rows.map(map);
  }

  /** Creates (id null) or updates a custom food. Returns its id. */
  async save(id: string | null, f: CustomFoodDraft): Promise<string> {
    const now = this.nowIso();
    const values = [f.name, f.brand, f.per100g.kcal, f.per100g.proteinG, f.per100g.carbsG, f.per100g.fatG, f.servingG];
    if (id) {
      await this.db.runAsync(
        `UPDATE custom_foods SET name = ?, brand = ?, kcal_100g = ?, protein_100g = ?, carbs_100g = ?, fat_100g = ?, serving_g = ?,
           updated_at = ?, sync_status = 'pending' WHERE id = ? AND deleted_at IS NULL`,
        [...values, now, id],
      );
      return id;
    }
    const count = await this.db.getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM custom_foods WHERE deleted_at IS NULL', []);
    if ((count?.c ?? 0) >= CUSTOM_FOODS_MAX) throw new CustomFoodLimitError();
    const newId = this.newId();
    await this.db.runAsync(
      `INSERT INTO custom_foods (id, name, brand, kcal_100g, protein_100g, carbs_100g, fat_100g, serving_g, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [newId, ...values, now, now],
    );
    return newId;
  }

  async remove(id: string): Promise<void> {
    const now = this.nowIso();
    await this.db.runAsync(`UPDATE custom_foods SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`, [now, now, id]);
  }
}
