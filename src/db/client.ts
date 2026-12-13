import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import { migrate } from './migrations';
import type { Db, SqlValue } from './types';

const DB_NAME = 'fitgymness.db';

let dbPromise: Promise<Db> | null = null;

function adapt(db: SQLiteDatabase): Db {
  return {
    execAsync: (source) => db.execAsync(source),
    runAsync: (source, params: SqlValue[]) => db.runAsync(source, params),
    getAllAsync: <T,>(source: string, params: SqlValue[]) => db.getAllAsync<T>(source, params),
    getFirstAsync: <T,>(source: string, params: SqlValue[]) => db.getFirstAsync<T>(source, params),
    withTransactionAsync: (task) => db.withTransactionAsync(task),
  };
}

/** Lazily opens and migrates the on-device database (single shared connection). */
export function getDb(): Promise<Db> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const raw = await openDatabaseAsync(DB_NAME);
      // WAL improves write concurrency on native; not every web VFS supports it.
      await raw.execAsync('PRAGMA journal_mode = WAL;').catch(() => undefined);
      const db = adapt(raw);
      await migrate(db);
      return db;
    })().catch((error: unknown) => {
      dbPromise = null; // allow a retry after a failed open
      throw error;
    });
  }
  return dbPromise;
}
