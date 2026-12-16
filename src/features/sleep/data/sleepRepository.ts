import type { Db } from '@/db/types';
import { newId as defaultNewId } from '@/lib/id';
import { nowIso as defaultNowIso } from '@/lib/time';

import { latestPerNight, normalizeSleepQuality, type SleepDraft, type SleepLog } from '../domain/sleep';

interface Row {
  id: string;
  night_date: string;
  bed_minutes: number;
  wake_minutes: number;
  quality: number | null;
  updated_at: string;
}

const map = (r: Row): SleepLog => ({
  id: r.id,
  date: r.night_date,
  bedMinutes: r.bed_minutes,
  wakeMinutes: r.wake_minutes,
  quality: normalizeSleepQuality(r.quality),
  updatedAt: r.updated_at,
});

const SELECT = 'SELECT id, night_date, bed_minutes, wake_minutes, quality, updated_at FROM sleep_logs';

/** Local (SQLite) sleep log: one night per wake-up date. Writes are pending for sync; deletes are soft. */
export class SleepRepository {
  private readonly newId: () => string;
  private readonly nowIso: () => string;

  constructor(
    private readonly db: Db,
    deps: { newId?: () => string; nowIso?: () => string } = {},
  ) {
    this.newId = deps.newId ?? defaultNewId;
    this.nowIso = deps.nowIso ?? defaultNowIso;
  }

  async get(date: string): Promise<SleepLog | null> {
    const rows = await this.db.getAllAsync<Row>(`${SELECT} WHERE night_date = ? AND deleted_at IS NULL`, [date]);
    return latestPerNight(rows.map(map))[0] ?? null;
  }

  /** Nights between two dates (inclusive), newest first, one per date. */
  async listBetween(from: string, to: string): Promise<SleepLog[]> {
    const rows = await this.db.getAllAsync<Row>(`${SELECT} WHERE night_date BETWEEN ? AND ? AND deleted_at IS NULL`, [from, to]);
    return latestPerNight(rows.map(map));
  }

  /** Creates or replaces the night of `date`. Returns the row id. */
  async save(date: string, draft: Pick<SleepDraft, 'bedMinutes' | 'wakeMinutes' | 'quality'>): Promise<string> {
    const now = this.nowIso();
    const existing = await this.get(date);
    if (existing) {
      await this.db.runAsync(
        `UPDATE sleep_logs SET bed_minutes = ?, wake_minutes = ?, quality = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`,
        [draft.bedMinutes, draft.wakeMinutes, draft.quality, now, existing.id],
      );
      return existing.id;
    }
    const id = this.newId();
    await this.db.runAsync(
      `INSERT INTO sleep_logs (id, night_date, bed_minutes, wake_minutes, quality, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, date, draft.bedMinutes, draft.wakeMinutes, draft.quality, now, now],
    );
    return id;
  }

  /** Removes the night (every live row for that date, in case two devices logged it). */
  async remove(date: string): Promise<void> {
    const now = this.nowIso();
    await this.db.runAsync(
      `UPDATE sleep_logs SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE night_date = ? AND deleted_at IS NULL`,
      [now, now, date],
    );
  }
}
