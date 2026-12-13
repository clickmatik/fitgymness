import type { Db, SqlValue } from '@/db/types';

interface StatementSync {
  run(...params: SqlValue[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  all(...params: SqlValue[]): unknown[];
  get(...params: SqlValue[]): unknown;
}
interface DatabaseSync {
  exec(sql: string): void;
  prepare(sql: string): StatementSync;
  close(): void;
}

/**
 * Test-only adapter: a real in-memory SQLite (Node's built-in `node:sqlite`)
 * exposed through the same `Db` interface as expo-sqlite. Loaded with
 * process.getBuiltinModule because Jest's resolver doesn't know `node:sqlite`.
 */
export function createTestDb(): Db & { close: () => void } {
  const getBuiltin = (process as unknown as { getBuiltinModule: (id: string) => unknown }).getBuiltinModule;
  const { DatabaseSync } = getBuiltin('node:sqlite') as { DatabaseSync: new (path: string) => DatabaseSync };
  const db = new DatabaseSync(':memory:');
  const plain = <T,>(row: unknown): T => ({ ...(row as object) }) as T;
  return {
    execAsync: async (source) => db.exec(source),
    runAsync: async (source, params) => {
      const r = db.prepare(source).run(...params);
      return { changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) };
    },
    getAllAsync: async <T,>(source: string, params: SqlValue[]) => db.prepare(source).all(...params).map((r) => plain<T>(r)),
    getFirstAsync: async <T,>(source: string, params: SqlValue[]) => {
      const row = db.prepare(source).get(...params);
      return row == null ? null : plain<T>(row);
    },
    withTransactionAsync: async (task) => {
      db.exec('BEGIN');
      try {
        await task();
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    close: () => db.close(),
  };
}
