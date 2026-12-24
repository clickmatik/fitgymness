import type { Db } from '@/db/types';
import { newId as defaultNewId } from '@/lib/id';
import { nowIso as defaultNowIso } from '@/lib/time';

import type { ValidEntry } from '../domain/entryForm';
import { MANUAL_ORIGIN, type DiaryEntry, type EntryOrigin, type EntrySource, type MealType } from '../domain/types';

interface Row {
  id: string;
  entry_date: string;
  meal: MealType;
  name: string;
  amount_g: number | null;
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  source: EntrySource;
  external_id: string | null;
  created_at: string;
}

function map(r: Row): DiaryEntry {
  return {
    id: r.id,
    date: r.entry_date,
    meal: r.meal,
    name: r.name,
    amountG: r.amount_g,
    kcal: r.kcal,
    proteinG: r.protein_g,
    carbsG: r.carbs_g,
    fatG: r.fat_g,
    source: r.source,
    externalId: r.external_id,
    createdAt: r.created_at,
  };
}

const externalIdOf = (o: EntryOrigin): string | null => (o.source === 'manual' ? null : o.externalId);

const SELECT = 'SELECT id, entry_date, meal, name, amount_g, kcal, protein_g, carbs_g, fat_g, source, external_id, created_at FROM diary_entries';

/** Local (SQLite) diary. Every write marks the row pending for sync; deletes are soft. */
export class DiaryRepository {
  private readonly newId: () => string;
  private readonly nowIso: () => string;

  constructor(
    private readonly db: Db,
    deps: { newId?: () => string; nowIso?: () => string } = {},
  ) {
    this.newId = deps.newId ?? defaultNewId;
    this.nowIso = deps.nowIso ?? defaultNowIso;
  }

  async listDay(date: string): Promise<DiaryEntry[]> {
    const rows = await this.db.getAllAsync<Row>(`${SELECT} WHERE entry_date = ? AND deleted_at IS NULL ORDER BY created_at ASC, id ASC`, [date]);
    return rows.map(map);
  }

  async get(id: string): Promise<DiaryEntry | null> {
    const row = await this.db.getFirstAsync<Row>(`${SELECT} WHERE id = ? AND deleted_at IS NULL`, [id]);
    return row ? map(row) : null;
  }

  async add(date: string, entry: ValidEntry, origin: EntryOrigin = MANUAL_ORIGIN): Promise<string> {
    const id = this.newId();
    const now = this.nowIso();
    await this.db.runAsync(
      `INSERT INTO diary_entries (id, entry_date, meal, name, amount_g, kcal, protein_g, carbs_g, fat_g, source, external_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, date, entry.meal, entry.name, entry.amountG, entry.kcal, entry.proteinG, entry.carbsG, entry.fatG, origin.source, externalIdOf(origin), now, now],
    );
    return id;
  }

  async update(id: string, entry: ValidEntry, origin: EntryOrigin = MANUAL_ORIGIN): Promise<void> {
    await this.db.runAsync(
      `UPDATE diary_entries SET meal = ?, name = ?, amount_g = ?, kcal = ?, protein_g = ?, carbs_g = ?, fat_g = ?,
         source = ?, external_id = ?, updated_at = ?, sync_status = 'pending'
       WHERE id = ? AND deleted_at IS NULL`,
      [entry.meal, entry.name, entry.amountG, entry.kcal, entry.proteinG, entry.carbsG, entry.fatG, origin.source, externalIdOf(origin), this.nowIso(), id],
    );
  }

  async remove(id: string): Promise<void> {
    const now = this.nowIso();
    await this.db.runAsync(`UPDATE diary_entries SET deleted_at = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`, [now, now, id]);
  }

  /** Live entries between `from` and `to` (inclusive local dates), oldest first. */
  async listRange(from: string, to: string): Promise<DiaryEntry[]> {
    const rows = await this.db.getAllAsync<Row>(`${SELECT} WHERE entry_date BETWEEN ? AND ? AND deleted_at IS NULL ORDER BY entry_date ASC, created_at ASC, id ASC`, [from, to]);
    return rows.map(map);
  }

  /** Local dates between `from` and `to` (inclusive) with at least one live entry, ascending. */
  async datesWithEntries(from: string, to: string): Promise<string[]> {
    const rows = await this.db.getAllAsync<{ entry_date: string }>(
      `SELECT DISTINCT entry_date FROM diary_entries WHERE entry_date BETWEEN ? AND ? AND deleted_at IS NULL ORDER BY entry_date ASC`,
      [from, to],
    );
    return rows.map((r) => r.entry_date);
  }

  /** Recently logged foods (latest version of each name), to log them again quickly. */
  async recent(limit = 8): Promise<DiaryEntry[]> {
    const rows = await this.db.getAllAsync<Row>(
      `${SELECT} WHERE id IN (
         SELECT id FROM (
           SELECT id, ROW_NUMBER() OVER (PARTITION BY lower(name) ORDER BY created_at DESC, id DESC) AS rn
           FROM diary_entries WHERE deleted_at IS NULL
         ) WHERE rn = 1
       ) ORDER BY created_at DESC LIMIT ?`,
      [limit],
    );
    return rows.map(map);
  }
}
