import type { Db } from '@/db/types';
import { newId as defaultNewId } from '@/lib/id';
import { nowIso as defaultNowIso } from '@/lib/time';

import { HABITS_MAX, normalizeHabitIcon, normalizeHabitWeekdays, validateHabit, type Habit, type HabitDraft } from '../domain/habits';

interface HabitRow {
  id: string;
  name: string;
  icon: string;
  weekdays: number;
  paused: number;
  position: number;
}

const map = (r: HabitRow): Habit => ({
  id: r.id,
  name: r.name,
  icon: normalizeHabitIcon(r.icon),
  weekdays: normalizeHabitWeekdays(r.weekdays),
  paused: r.paused === 1,
  position: r.position,
});

export class HabitLimitError extends Error {
  constructor() {
    super('habit limit reached');
  }
}

/**
 * Local (SQLite) habits and their done days. Every write is marked pending for sync; deletes
 * are soft. Two devices may each check the same habit on the same day offline, so reads dedupe
 * by (habit, day) and un-checking soft-deletes every live row for it.
 */
export class HabitRepository {
  private readonly newId: () => string;
  private readonly nowIso: () => string;

  constructor(
    private readonly db: Db,
    deps: { newId?: () => string; nowIso?: () => string } = {},
  ) {
    this.newId = deps.newId ?? defaultNewId;
    this.nowIso = deps.nowIso ?? defaultNowIso;
  }

  async list(): Promise<Habit[]> {
    const rows = await this.db.getAllAsync<HabitRow>(
      `SELECT id, name, icon, weekdays, paused, position FROM habits
        WHERE deleted_at IS NULL ORDER BY position ASC, created_at ASC, id ASC`,
      [],
    );
    return rows.map(map);
  }

  async get(id: string): Promise<Habit | null> {
    const row = await this.db.getFirstAsync<HabitRow>(
      `SELECT id, name, icon, weekdays, paused, position FROM habits WHERE id = ? AND deleted_at IS NULL`,
      [id],
    );
    return row ? map(row) : null;
  }

  /** Creates (id null) or updates a habit. Throws on an invalid draft or past the habit limit. */
  async save(id: string | null, draft: HabitDraft): Promise<string> {
    const v = validateHabit(draft);
    if (!v.ok) throw new Error(`invalid habit: ${v.error}`);
    const h = v.habit;
    const now = this.nowIso();
    if (id) {
      await this.db.runAsync(
        `UPDATE habits SET name = ?, icon = ?, weekdays = ?, paused = ?, updated_at = ?, sync_status = 'pending'
          WHERE id = ? AND deleted_at IS NULL`,
        [h.name, h.icon, h.weekdays, h.paused ? 1 : 0, now, id],
      );
      return id;
    }
    const count = await this.db.getFirstAsync<{ c: number; p: number | null }>(
      'SELECT COUNT(*) AS c, MAX(position) AS p FROM habits WHERE deleted_at IS NULL',
      [],
    );
    if ((count?.c ?? 0) >= HABITS_MAX) throw new HabitLimitError();
    const newId = this.newId();
    await this.db.runAsync(
      `INSERT INTO habits (id, name, icon, weekdays, paused, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [newId, h.name, h.icon, h.weekdays, h.paused ? 1 : 0, (count?.p ?? -1) + 1, now, now],
    );
    return newId;
  }

  /** Soft-deletes a habit and its done days. */
  async remove(id: string): Promise<void> {
    const now = this.nowIso();
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `UPDATE habit_logs SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE habit_id = ? AND deleted_at IS NULL`,
        [now, now, id],
      );
      await this.db.runAsync(`UPDATE habits SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`, [now, now, id]);
    });
  }

  /** Stores a new order (ids first to last). Only rows whose position changes are written. */
  async setOrder(ids: readonly string[]): Promise<void> {
    const now = this.nowIso();
    await this.db.withTransactionAsync(async () => {
      for (let i = 0; i < ids.length; i++) {
        await this.db.runAsync(
          `UPDATE habits SET position = ?, updated_at = ?, sync_status = 'pending' WHERE id = ? AND position <> ? AND deleted_at IS NULL`,
          [i, now, ids[i] ?? null, i],
        );
      }
    });
  }

  /** Idempotent: checking twice keeps one live row; un-checking removes all live rows for that day. */
  async setDone(habitId: string, date: string, done: boolean): Promise<void> {
    const now = this.nowIso();
    if (done) {
      const existing = await this.db.getFirstAsync<{ id: string }>(
        'SELECT id FROM habit_logs WHERE habit_id = ? AND log_date = ? AND deleted_at IS NULL LIMIT 1',
        [habitId, date],
      );
      if (existing) return;
      await this.db.runAsync(
        `INSERT INTO habit_logs (id, habit_id, log_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
        [this.newId(), habitId, date, now, now],
      );
      return;
    }
    await this.db.runAsync(
      `UPDATE habit_logs SET deleted_at = ?, updated_at = ?, sync_status = 'pending'
        WHERE habit_id = ? AND log_date = ? AND deleted_at IS NULL`,
      [now, now, habitId, date],
    );
  }

  /** Done days per habit between two date keys (inclusive), deduplicated. */
  async doneBetween(from: string, to: string): Promise<Map<string, Set<string>>> {
    const rows = await this.db.getAllAsync<{ habit_id: string; log_date: string }>(
      `SELECT DISTINCT l.habit_id, l.log_date FROM habit_logs l JOIN habits h ON h.id = l.habit_id
        WHERE l.log_date BETWEEN ? AND ? AND l.deleted_at IS NULL AND h.deleted_at IS NULL`,
      [from, to],
    );
    const out = new Map<string, Set<string>>();
    for (const r of rows) {
      const set = out.get(r.habit_id) ?? new Set<string>();
      set.add(r.log_date);
      out.set(r.habit_id, set);
    }
    return out;
  }
}
