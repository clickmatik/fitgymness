import type { Db } from '@/db/types';
import { newId as defaultNewId } from '@/lib/id';
import { nowIso as defaultNowIso } from '@/lib/time';

import { latestPerDate, type BodyLog, type BodyValues } from '../domain/body';

interface Row {
  id: string;
  log_date: string;
  weight_kg: number | null;
  waist_cm: number | null;
  hip_cm: number | null;
  chest_cm: number | null;
  arm_cm: number | null;
  thigh_cm: number | null;
  updated_at: string;
}

const map = (r: Row): BodyLog => ({
  id: r.id,
  date: r.log_date,
  weight: r.weight_kg,
  waist: r.waist_cm,
  hip: r.hip_cm,
  chest: r.chest_cm,
  arm: r.arm_cm,
  thigh: r.thigh_cm,
  updatedAt: r.updated_at,
});

const SELECT = 'SELECT id, log_date, weight_kg, waist_cm, hip_cm, chest_cm, arm_cm, thigh_cm, updated_at FROM body_logs';
const params = (v: BodyValues) => [v.weight, v.waist, v.hip, v.chest, v.arm, v.thigh];

/** Local (SQLite) body log: one entry per date. Writes are pending for sync; deletes are soft. */
export class BodyRepository {
  private readonly newId: () => string;
  private readonly nowIso: () => string;

  constructor(
    private readonly db: Db,
    deps: { newId?: () => string; nowIso?: () => string } = {},
  ) {
    this.newId = deps.newId ?? defaultNewId;
    this.nowIso = deps.nowIso ?? defaultNowIso;
  }

  async get(date: string): Promise<BodyLog | null> {
    const rows = await this.db.getAllAsync<Row>(`${SELECT} WHERE log_date = ? AND deleted_at IS NULL`, [date]);
    return latestPerDate(rows.map(map))[0] ?? null;
  }

  /** Entries between two dates (inclusive), newest first, one per date. */
  async listBetween(from: string, to: string): Promise<BodyLog[]> {
    const rows = await this.db.getAllAsync<Row>(`${SELECT} WHERE log_date BETWEEN ? AND ? AND deleted_at IS NULL`, [from, to]);
    return latestPerDate(rows.map(map));
  }

  /** Creates or replaces the entry of `date` (every value is replaced; null = not measured). */
  async save(date: string, values: BodyValues): Promise<string> {
    const now = this.nowIso();
    const existing = await this.get(date);
    if (existing) {
      await this.db.runAsync(
        `UPDATE body_logs SET weight_kg = ?, waist_cm = ?, hip_cm = ?, chest_cm = ?, arm_cm = ?, thigh_cm = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`,
        [...params(values), now, existing.id],
      );
      return existing.id;
    }
    const id = this.newId();
    await this.db.runAsync(
      `INSERT INTO body_logs (id, log_date, weight_kg, waist_cm, hip_cm, chest_cm, arm_cm, thigh_cm, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, date, ...params(values), now, now],
    );
    return id;
  }

  /** Removes the entry (every live row for that date, in case two devices logged it). */
  async remove(date: string): Promise<void> {
    const now = this.nowIso();
    await this.db.runAsync(
      `UPDATE body_logs SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE log_date = ? AND deleted_at IS NULL`,
      [now, now, date],
    );
  }
}
