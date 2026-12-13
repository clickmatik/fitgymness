import Storage from 'expo-sqlite/kv-store';
import type { StateStorage } from 'zustand/middleware';

/**
 * Key-value storage for persisted Zustand stores.
 *
 * Native: synchronous reads, so the first render already has saved
 * settings/profile (no theme flash, no wrong onboarding redirect).
 * Web: the SQLite worker loads asynchronously and sync calls throw until it
 * is ready, so we fall back to the async API; screens that depend on
 * persisted state wait for hydration (see useStoresHydrated).
 */
export const syncKvStorage: StateStorage = {
  getItem: (key) => {
    try {
      return Storage.getItemSync(key);
    } catch {
      return Storage.getItemAsync(key);
    }
  },
  setItem: (key, value) => {
    try {
      Storage.setItemSync(key, value);
    } catch {
      return Storage.setItemAsync(key, value);
    }
  },
  removeItem: (key) => {
    try {
      Storage.removeItemSync(key);
    } catch {
      return Storage.removeItemAsync(key).then(() => undefined);
    }
  },
};
