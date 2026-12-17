import type { Db } from '@/db/types';
import { newId as defaultNewId } from '@/lib/id';
import { nowIso as defaultNowIso } from '@/lib/time';

import { isDateKey } from '../domain/dates';
import { isPantryLocation, PANTRY_ITEMS_MAX, planPantryAdd, type PantryItem, type PantryValue } from '../domain/pantry';
import { isShoppingUnit } from '../domain/shopping';

interface Row {
  id: string;
  name: string;
  amount: number | null;
  unit: string | null;
  location: string;
  expires_on: string | null;
  updated_at: string;
}

const map = (r: Row): PantryItem => {
  const unit = isShoppingUnit(r.unit) ? r.unit : null;
  return {
    id: r.id,
    name: r.name,
    amount: unit ? r.amount : null,
    unit,
    location: isPantryLocation(r.location) ? r.location : 'pantry',
    expiresOn: r.expires_on && isDateKey(r.expires_on) ? r.expires_on : null,
    updatedAt: r.updated_at,
  };
};

export class PantryLimitError extends Error {
  constructor() {
    super('pantry limit reached');
  }
}

/** Local (SQLite) pantry. Every write is marked pending for sync; deletes are soft. */
export class PantryRepository {
  private readonly newId: () => string;
  private readonly nowIso: () => string;

  constructor(
    private readonly db: Db,
    deps: { newId?: () => string; nowIso?: () => string } = {},
  ) {
    this.newId = deps.newId ?? defaultNewId;
    this.nowIso = deps.nowIso ?? defaultNowIso;
  }

  async list(): Promise<PantryItem[]> {
    const rows = await this.db.getAllAsync<Row>(
      `SELECT id, name, amount, unit, location, expires_on, updated_at FROM pantry_items WHERE deleted_at IS NULL ORDER BY name COLLATE NOCASE ASC, id ASC`,
      [],
    );
    return rows.map(map);
  }

  /** Merge plan + writes; must run inside a transaction. */
  private async addInTx(values: readonly PantryValue[], now: string): Promise<{ inserted: number; merged: number }> {
    const plan = planPantryAdd(await this.list(), values);
    const live = await this.db.getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM pantry_items WHERE deleted_at IS NULL', []);
    if ((live?.c ?? 0) + plan.inserts.length > PANTRY_ITEMS_MAX) throw new PantryLimitError();
    for (const u of plan.updates) {
      await this.db.runAsync(`UPDATE pantry_items SET amount = ?, updated_at = ?, sync_status = 'pending' WHERE id = ? AND deleted_at IS NULL`, [u.amount, now, u.id]);
    }
    for (const v of plan.inserts) {
      await this.db.runAsync(
        `INSERT INTO pantry_items (id, name, amount, unit, location, expires_on, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [this.newId(), v.name, v.amount, v.unit, v.location, v.expiresOn, now, now],
      );
    }
    return { inserted: plan.inserts.length, merged: plan.updates.length };
  }

  /** Adds items, merging undated ones into the same product and place (see `planPantryAdd`). */
  async add(values: readonly PantryValue[]): Promise<{ inserted: number; merged: number }> {
    const now = this.nowIso();
    let result = { inserted: 0, merged: 0 };
    await this.db.withTransactionAsync(async () => {
      result = await this.addInTx(values, now);
    });
    return result;
  }

  /**
   * Moves bought shopping items into the pantry: adds `values` and removes the shopping lines
   * `shoppingIds` from the list, all or nothing.
   */
  async moveFromShopping(shoppingIds: readonly string[], values: readonly PantryValue[]): Promise<{ inserted: number; merged: number }> {
    const now = this.nowIso();
    let result = { inserted: 0, merged: 0 };
    await this.db.withTransactionAsync(async () => {
      result = await this.addInTx(values, now);
      for (const id of shoppingIds) {
        await this.db.runAsync(`UPDATE shopping_items SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE id = ? AND deleted_at IS NULL`, [now, now, id]);
      }
    });
    return result;
  }

  /** Replaces an item's fields (no merging: the user edited this item). */
  async update(id: string, value: PantryValue): Promise<void> {
    await this.db.runAsync(
      `UPDATE pantry_items SET name = ?, amount = ?, unit = ?, location = ?, expires_on = ?, updated_at = ?, sync_status = 'pending' WHERE id = ? AND deleted_at IS NULL`,
      [value.name, value.amount, value.unit, value.location, value.expiresOn, this.nowIso(), id],
    );
  }

  async remove(id: string): Promise<void> {
    const now = this.nowIso();
    await this.db.runAsync(`UPDATE pantry_items SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE id = ? AND deleted_at IS NULL`, [now, now, id]);
  }
}
