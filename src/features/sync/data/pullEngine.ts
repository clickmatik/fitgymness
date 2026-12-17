import type { Db, SqlValue } from '@/db/types';

import { COLUMNS, getMeta, setMeta, SYNC_ORDER, type SyncTable } from './syncEngine';

/** Keyset position in a table's change feed, ordered by (server_updated_at, id). */
export interface PullCursor {
  ts: string;
  id: string;
}

/** Source of server changes (Supabase in the app, a fake in tests). Must throw on failure. */
export interface RemoteSource {
  /**
   * Rows of `table` strictly after `after` in (server_updated_at, id) order,
   * including soft-deleted rows, at most `limit`. Each row carries `server_updated_at`.
   */
  fetchPage(table: SyncTable, after: PullCursor, limit: number): Promise<Record<string, unknown>[]>;
}

export const MIN_UUID = '00000000-0000-0000-0000-000000000000';
export const pullCursorKey = (table: SyncTable) => `pull_cursor:${table}`;

const TIMESTAMP_COLUMNS = new Set(['created_at', 'updated_at', 'deleted_at', 'started_at', 'ended_at', 'completed_at']);
const BOOLEAN_COLUMNS = new Set(['completed', 'unilateral', 'paused', 'checked']);
const NUMERIC_COLUMNS = new Set(['weight_kg', 'distance_meters', 'rir', 'rpe', 'reps', 'duration_seconds', 'position', 'target_sets', 'rep_min', 'rep_max', 'rest_seconds', 'amount_g', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'weekdays', 'amount_ml', 'bed_minutes', 'wake_minutes', 'quality', 'kcal_100g', 'protein_100g', 'carbs_100g', 'fat_100g', 'serving_g', 'waist_cm', 'hip_cm', 'chest_cm', 'arm_cm', 'thigh_cm', 'servings', 'amount']);

/**
 * Local NOT NULL columns added after launch. A server that has not run the matching
 * migration yet returns rows without them; use the same default the column has locally.
 */
const MISSING_DEFAULTS: Record<string, SqlValue> = { unilateral: 0, weekdays: 0, folder: '' };

/** Server timestamps (e.g. "2026-12-01T10:00:00.123456+00:00") → the app's "2026-12-01T10:00:00.123Z". */
export function toIsoMs(value: unknown): string | null {
  if (value == null) return null;
  const ms = Date.parse(String(value));
  if (Number.isNaN(ms)) throw new Error('invalid timestamp from server');
  return new Date(ms).toISOString();
}

/** Server row → SQLite values in COLUMNS order. Unknown columns (user_id, server_updated_at) are dropped. */
export function toLocalRow(table: SyncTable, row: Record<string, unknown>): SqlValue[] {
  return COLUMNS[table].map((col) => {
    const v = row[col];
    if (v == null) return MISSING_DEFAULTS[col] ?? null;
    if (BOOLEAN_COLUMNS.has(col)) return v === true || v === 1 || v === 'true' ? 1 : 0;
    if (TIMESTAMP_COLUMNS.has(col)) return toIsoMs(v);
    if (NUMERIC_COLUMNS.has(col)) {
      const n = Number(v);
      if (!Number.isFinite(n)) throw new Error(`invalid number in ${table}.${col}`);
      return n;
    }
    return String(v);
  });
}

export interface PullResult {
  received: number;
  /** Rows inserted or overwritten locally (server copy was newer). */
  applied: number;
}

export interface PullOptions {
  pageSize?: number;
  /**
   * Each run re-reads this much before the stored cursor. A row's
   * server_updated_at is its transaction start, so a slow transaction can
   * commit "in the past"; re-reading a window catches it. Re-applying is a no-op.
   */
  overlapMs?: number;
  /** Tables not to download (separate consent not given). */
  skip?: readonly SyncTable[];
}

/**
 * Downloads server changes into SQLite, parents first. Last-writer-wins by
 * `updated_at`: a server row replaces the local one only when it is newer
 * (then it is marked synced, even if a stale local edit was pending — the
 * server would have rejected that edit anyway). Older or equal server rows
 * are ignored, so local pending edits still upload on the next push.
 */
export async function pullChanges(db: Db, source: RemoteSource, opts: PullOptions = {}): Promise<PullResult> {
  const pageSize = opts.pageSize ?? 500;
  const overlapMs = opts.overlapMs ?? 120_000;
  let received = 0;
  let applied = 0;

  for (const table of SYNC_ORDER) {
    if (opts.skip?.includes(table)) continue;
    const cols = COLUMNS[table];
    const updates = cols.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ');
    const sql =
      `INSERT INTO ${table} (${cols.join(', ')}, sync_status) VALUES (${cols.map(() => '?').join(', ')}, 'synced') ` +
      `ON CONFLICT(id) DO UPDATE SET ${updates}, sync_status = 'synced' WHERE excluded.updated_at > ${table}.updated_at`;

    const stored = await getMeta(db, pullCursorKey(table));
    const startMs = stored ? Date.parse(stored) - overlapMs : 0;
    let cursor: PullCursor = { ts: new Date(Math.max(0, startMs)).toISOString(), id: MIN_UUID };
    let maxTs: string | null = stored;

    for (;;) {
      const rows = await source.fetchPage(table, cursor, pageSize);
      if (rows.length === 0) break;
      await db.withTransactionAsync(async () => {
        for (const row of rows) {
          const res = await db.runAsync(sql, toLocalRow(table, row));
          if (res.changes > 0) applied += 1;
        }
      });
      received += rows.length;
      const last = rows[rows.length - 1] as Record<string, unknown>;
      const next = { ts: String(last.server_updated_at), id: String(last.id) };
      // A source that doesn't advance would loop forever; fail loudly instead.
      if (next.ts === cursor.ts && next.id === cursor.id) throw new Error(`${table}: pull cursor did not advance`);
      cursor = next;
      const lastIso = toIsoMs(last.server_updated_at);
      if (lastIso && (!maxTs || lastIso > maxTs)) maxTs = lastIso;
      if (rows.length < pageSize) break;
    }
    if (maxTs && maxTs !== stored) await setMeta(db, pullCursorKey(table), maxTs);
  }
  return { received, applied };
}

export const META_LAST_PULL = 'last_pull_at';
