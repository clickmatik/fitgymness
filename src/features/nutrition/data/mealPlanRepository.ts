import type { Db } from '@/db/types';
import { newId as defaultNewId } from '@/lib/id';
import { nowIso as defaultNowIso } from '@/lib/time';

import { PLAN_SLOT_MAX, type PlanDraft, type PlanItem } from '../domain/mealPlan';
import { MEAL_TYPES, type MealType } from '../domain/types';

interface Row {
  id: string;
  plan_date: string;
  meal: string;
  recipe_id: string | null;
  title: string;
  servings: number;
  updated_at: string;
}

const map = (r: Row): PlanItem => ({
  id: r.id,
  date: r.plan_date,
  meal: MEAL_TYPES.includes(r.meal as MealType) ? (r.meal as MealType) : 'lunch',
  recipeId: r.recipe_id,
  title: r.title,
  servings: r.servings,
  updatedAt: r.updated_at,
});

/** A day-and-meal slot already holds the most items allowed. */
export class PlanSlotFullError extends Error {
  constructor() {
    super('meal plan slot full');
  }
}

/** Local (SQLite) meal plan. Every write is marked pending for sync; deletes are soft. */
export class MealPlanRepository {
  private readonly newId: () => string;
  private readonly nowIso: () => string;

  constructor(
    private readonly db: Db,
    deps: { newId?: () => string; nowIso?: () => string } = {},
  ) {
    this.newId = deps.newId ?? defaultNewId;
    this.nowIso = deps.nowIso ?? defaultNowIso;
  }

  /** Items from `from` to `to` (inclusive local dates), in creation order within each slot. */
  async list(from: string, to: string): Promise<PlanItem[]> {
    const rows = await this.db.getAllAsync<Row>(
      `SELECT id, plan_date, meal, recipe_id, title, servings, updated_at FROM meal_plan_items
        WHERE deleted_at IS NULL AND plan_date BETWEEN ? AND ? ORDER BY plan_date ASC, created_at ASC, id ASC`,
      [from, to],
    );
    return rows.map(map);
  }

  async get(id: string): Promise<PlanItem | null> {
    const r = await this.db.getFirstAsync<Row>('SELECT id, plan_date, meal, recipe_id, title, servings, updated_at FROM meal_plan_items WHERE id = ? AND deleted_at IS NULL', [id]);
    return r ? map(r) : null;
  }

  private async slotCount(date: string, meal: MealType, except: string | null): Promise<number> {
    const r = await this.db.getFirstAsync<{ c: number }>(
      'SELECT COUNT(*) AS c FROM meal_plan_items WHERE deleted_at IS NULL AND plan_date = ? AND meal = ? AND id IS NOT ?',
      [date, meal, except],
    );
    return r?.c ?? 0;
  }

  /** Adds items (all or nothing). A full slot throws PlanSlotFullError. Returns the new ids. */
  async add(drafts: readonly PlanDraft[]): Promise<string[]> {
    const now = this.nowIso();
    const ids: string[] = [];
    await this.db.withTransactionAsync(async () => {
      for (const d of drafts) {
        if ((await this.slotCount(d.date, d.meal, null)) >= PLAN_SLOT_MAX) throw new PlanSlotFullError();
        const id = this.newId();
        await this.db.runAsync(
          `INSERT INTO meal_plan_items (id, plan_date, meal, recipe_id, title, servings, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [id, d.date, d.meal, d.recipeId, d.title, d.servings, now, now],
        );
        ids.push(id);
      }
    });
    return ids;
  }

  /** Changes an item; moving it to a full slot throws PlanSlotFullError. */
  async update(id: string, d: PlanDraft): Promise<void> {
    if ((await this.slotCount(d.date, d.meal, id)) >= PLAN_SLOT_MAX) throw new PlanSlotFullError();
    await this.db.runAsync(
      `UPDATE meal_plan_items SET plan_date = ?, meal = ?, recipe_id = ?, title = ?, servings = ?, updated_at = ?, sync_status = 'pending' WHERE id = ? AND deleted_at IS NULL`,
      [d.date, d.meal, d.recipeId, d.title, d.servings, this.nowIso(), id],
    );
  }

  async remove(id: string): Promise<void> {
    const now = this.nowIso();
    await this.db.runAsync(`UPDATE meal_plan_items SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE id = ? AND deleted_at IS NULL`, [now, now, id]);
  }
}
