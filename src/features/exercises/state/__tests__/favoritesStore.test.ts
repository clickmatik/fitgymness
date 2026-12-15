/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import type { Db } from '@/db/types';
import { createTestDb } from '@/test/nodeSqlite';

import { useFavoritesStore } from '../favoritesStore';

const mockHolder: { db: Db | null } = { db: null };
jest.mock('@/db/client', () => ({ getDb: async () => mockHolder.db }));
jest.mock('@/lib/id', () => ({ newId: () => crypto.randomUUID() }));

describe('favoritesStore', () => {
  it('loads, toggles optimistically and persists', async () => {
    mockHolder.db = createTestDb();
    await migrate(mockHolder.db);
    await useFavoritesStore.getState().refresh();
    expect(useFavoritesStore.getState()).toMatchObject({ loaded: true, error: false });
    expect([...useFavoritesStore.getState().ids]).toEqual([]);

    const pending = useFavoritesStore.getState().toggle('plank');
    expect(useFavoritesStore.getState().ids.has('plank')).toBe(true); // before the write resolves
    await expect(pending).resolves.toBe(true);
    await useFavoritesStore.getState().refresh();
    expect([...useFavoritesStore.getState().ids]).toEqual(['plank']);

    await useFavoritesStore.getState().toggle('plank');
    await useFavoritesStore.getState().refresh();
    expect([...useFavoritesStore.getState().ids]).toEqual([]);
  });

  it('reverts the toggle when the write fails', async () => {
    // Same database the cached repository uses, with the table gone so the write fails.
    await (mockHolder.db as Db).execAsync('DROP TABLE exercise_favorites');
    const toggled = await useFavoritesStore.getState().toggle('push_up');
    expect(toggled).toBe(false);
    expect(useFavoritesStore.getState().ids.has('push_up')).toBe(false);
  });
});
