import type { Db } from '@/db/types';
import { newId as defaultNewId } from '@/lib/id';
import { nowIso as defaultNowIso } from '@/lib/time';

import { isShoppingCategory, isShoppingUnit, planAdd, SHOPPING_ITEMS_MAX, type ShoppingAddition, type ShoppingItem } from '../domain/shopping';

interface Row {
  id: string;
  name: string;
  amount: number | null;
  unit: string | null;
  category: string;
  checked: number;
  updated_at: string;
}

const map = (r: Row): ShoppingItem => {
  const unit = isShoppingUnit(r.unit) ? r.unit : null;
  return {
    id: r.id,
    name: r.name,
    amount: unit ? r.amount : null,
    unit,
    category: isShoppingCategory(r.category) ? r.category : 'other',
    checked: r.checked === 1,
    updatedAt: r.updated_at,
  };
};

export class ShoppingLimitError extends Error {
  constructor() {
    super('shopping list limit reached');
  }
}

/** Local (SQLite) shopping list. Every write is marked pending for sync; deletes are soft. */
export class ShoppingRepository {
  private readonly newId: () => string;
  private readonly nowIso: () => string;

  constructor(
    private readonly db: Db,
    deps: { newId?: () => string; nowIso?: () => string } = {},
  ) {
    this.newId = deps.newId ?? defaultNewId;
    this.nowIso = deps.nowIso ?? defaultNowIso;
  }

  async list(): Promise<ShoppingItem[]> {
    const rows = await this.db.getAllAsync<Row>(
      `SELECT id, name, amount, unit, category, checked, updated_at FROM shopping_items WHERE deleted_at IS NULL ORDER BY name COLLATE NOCASE ASC, id ASC`,
      [],
    );
    return rows.map(map);
  }

  /**
   * Adds lines, merging each into a pending item of the same product and unit (see `planAdd`).
   * Returns how many lines were new and how many grew. All or nothing.
   */
  async add(additions: readonly ShoppingAddition[]): Promise<{ inserted: number; merged: number }> {
    const now = this.nowIso();
    let result = { inserted: 0, merged: 0 };
    await this.db.withTransactionAsync(async () => {
      const plan = planAdd(await this.list(), additions);
      const live = await this.db.getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM shopping_items WHERE deleted_at IS NULL', []);
      if ((live?.c ?? 0) + plan.inserts.length > SHOPPING_ITEMS_MAX) throw new ShoppingLimitError();
      for (const u of plan.updates) {
        await this.db.runAsync(`UPDATE shopping_items SET amount = ?, updated_at = ?, sync_status = 'pending' WHERE id = ? AND deleted_at IS NULL`, [u.amount, now, u.id]);
      }
      for (const i of plan.inserts) {
        await this.db.runAsync(
          `INSERT INTO shopping_items (id, name, amount, unit, category, checked, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
          [this.newId(), i.name, i.amount, i.unit, i.category, now, now],
        );
      }
      result = { inserted: plan.inserts.length, merged: plan.updates.length };
    });
    return result;
  }

  /** Replaces an item's name, quantity and category (no merging: the user edited this line). */
  async update(id: string, value: ShoppingAddition): Promise<void> {
    await this.db.runAsync(
      `UPDATE shopping_items SET name = ?, amount = ?, unit = ?, category = ?, updated_at = ?, sync_status = 'pending' WHERE id = ? AND deleted_at IS NULL`,
      [value.name, value.amount, value.unit, value.category, this.nowIso(), id],
    );
  }

  async setChecked(id: string, checked: boolean): Promise<void> {
    await this.db.runAsync(`UPDATE shopping_items SET checked = ?, updated_at = ?, sync_status = 'pending' WHERE id = ? AND deleted_at IS NULL`, [checked ? 1 : 0, this.nowIso(), id]);
  }

  async remove(id: string): Promise<void> {
    const now = this.nowIso();
    await this.db.runAsync(`UPDATE shopping_items SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE id = ? AND deleted_at IS NULL`, [now, now, id]);
  }

  /** Removes every bought item. Returns how many. */
  async removeChecked(): Promise<number> {
    const now = this.nowIso();
    const res = await this.db.runAsync(`UPDATE shopping_items SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE checked = 1 AND deleted_at IS NULL`, [now, now]);
    return res.changes;
  }
}
