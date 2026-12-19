import type { Db } from '@/db/types';
import { newId as defaultNewId } from '@/lib/id';
import { nowIso as defaultNowIso } from '@/lib/time';

import { normalizeLevel, type JournalDraft, type JournalEntry } from '../domain/journal';

interface Row {
  id: string;
  entry_date: string;
  mood: number | null;
  energy: number | null;
  stress: number | null;
  note: string | null;
  created_at: string;
  updated_at: string;
}

const map = (r: Row): JournalEntry => ({
  id: r.id,
  date: r.entry_date,
  mood: normalizeLevel(r.mood),
  energy: normalizeLevel(r.energy),
  stress: normalizeLevel(r.stress),
  note: r.note,
  updatedAt: r.updated_at,
});

const SELECT = 'SELECT id, entry_date, mood, energy, stress, note, created_at, updated_at FROM journal_entries';

/** Local (SQLite) private journal: one entry per date, on this device only. Deleting removes the row for good. */
export class JournalRepository {
  private readonly newId: () => string;
  private readonly nowIso: () => string;

  constructor(
    private readonly db: Db,
    deps: { newId?: () => string; nowIso?: () => string } = {},
  ) {
    this.newId = deps.newId ?? defaultNewId;
    this.nowIso = deps.nowIso ?? defaultNowIso;
  }

  async get(date: string): Promise<JournalEntry | null> {
    const row = await this.db.getFirstAsync<Row>(`${SELECT} WHERE entry_date = ?`, [date]);
    return row ? map(row) : null;
  }

  /** Entries between two dates (inclusive), newest first. */
  async listBetween(from: string, to: string): Promise<JournalEntry[]> {
    const rows = await this.db.getAllAsync<Row>(`${SELECT} WHERE entry_date BETWEEN ? AND ? ORDER BY entry_date DESC`, [from, to]);
    return rows.map(map);
  }

  /** Creates or replaces the entry of `date`. Returns its id. */
  async save(date: string, draft: JournalDraft): Promise<string> {
    const now = this.nowIso();
    const existing = await this.get(date);
    if (existing) {
      await this.db.runAsync(`UPDATE journal_entries SET mood = ?, energy = ?, stress = ?, note = ?, updated_at = ? WHERE id = ?`, [
        draft.mood,
        draft.energy,
        draft.stress,
        draft.note,
        now,
        existing.id,
      ]);
      return existing.id;
    }
    const id = this.newId();
    await this.db.runAsync(`INSERT INTO journal_entries (id, entry_date, mood, energy, stress, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [
      id,
      date,
      draft.mood,
      draft.energy,
      draft.stress,
      draft.note,
      now,
      now,
    ]);
    return id;
  }

  /** Private notes are deleted for good (nothing to sync). */
  async remove(date: string): Promise<void> {
    await this.db.runAsync(`DELETE FROM journal_entries WHERE entry_date = ?`, [date]);
  }

  /** Every entry with timestamps, for the user's data export. */
  async exportAll(): Promise<Row[]> {
    return this.db.getAllAsync<Row>(`${SELECT} ORDER BY entry_date ASC`, []);
  }
}
