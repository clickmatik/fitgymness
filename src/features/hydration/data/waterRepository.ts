import type { Db } from '@/db/types';
import { newId as defaultNewId } from '@/lib/id';
import { nowIso as defaultNowIso } from '@/lib/time';

import { isValidLogAmount, type WaterLog } from '../domain/hydration';

interface Row {
  id: string;
  log_date: string;
  amount_ml: number;
  created_at: string;
}

const map = (r: Row): WaterLog => ({ id: r.id, date: r.log_date, amountMl: r.amount_ml, createdAt: r.created_at });

/** Local (SQLite) water log. Every write marks the row pending for sync; deletes are soft. */
export class WaterRepository {
  private readonly newId: () => string;
  private readonly nowIso: () => string;

  constructor(
    private readonly db: Db,
    deps: { newId?: () => string; nowIso?: () => string } = {},
  ) {
    this.newId = deps.newId ?? defaultNewId;
    this.nowIso = deps.nowIso ?? defaultNowIso;
  }

  async listDay(date: string): Promise<WaterLog[]> {
    const rows = await this.db.getAllAsync<Row>(
      `SELECT id, log_date, amount_ml, created_at FROM water_logs
        WHERE log_date = ? AND deleted_at IS NULL ORDER BY created_at ASC, id ASC`,
      [date],
    );
    return rows.map(map);
  }

  async add(date: string, amountMl: number): Promise<string> {
    if (!isValidLogAmount(amountMl)) throw new Error('invalid water amount');
    const id = this.newId();
    const now = this.nowIso();
    await this.db.runAsync(
      `INSERT INTO water_logs (id, log_date, amount_ml, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
      [id, date, amountMl, now, now],
    );
    return id;
  }

  async remove(id: string): Promise<void> {
    const now = this.nowIso();
    await this.db.runAsync(
      `UPDATE water_logs SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE id = ? AND deleted_at IS NULL`,
      [now, now, id],
    );
  }

  /** Total per day between two date keys (inclusive); days with nothing logged are absent. */
  async dailyTotals(from: string, to: string): Promise<Record<string, number>> {
    const rows = await this.db.getAllAsync<{ log_date: string; total: number }>(
      `SELECT log_date, SUM(amount_ml) AS total FROM water_logs
        WHERE log_date BETWEEN ? AND ? AND deleted_at IS NULL GROUP BY log_date`,
      [from, to],
    );
    const out: Record<string, number> = {};
    for (const r of rows) out[r.log_date] = Number(r.total);
    return out;
  }
}
