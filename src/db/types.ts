/**
 * Minimal database surface used by repositories. Matches the subset of
 * expo-sqlite's SQLiteDatabase we rely on, so repositories can be tested in
 * Node against a real SQLite engine (see src/test/nodeSqlite.ts).
 */
export type SqlValue = string | number | null;

export interface Db {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, params: SqlValue[]): Promise<{ changes: number; lastInsertRowId: number }>;
  getAllAsync<T>(source: string, params: SqlValue[]): Promise<T[]>;
  getFirstAsync<T>(source: string, params: SqlValue[]): Promise<T | null>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}
