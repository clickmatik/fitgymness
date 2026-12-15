/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import type { Db } from '@/db/types';
import { createTestDb } from '@/test/nodeSqlite';

import { getExercise, libraryExercises } from '../../domain/catalog';
import { customRowIdFor, useCustomExercisesStore } from '../customExercisesStore';

const mockHolder: { db: Db | null } = { db: null };
jest.mock('@/db/client', () => ({ getDb: async () => mockHolder.db }));
jest.mock('@/lib/id', () => ({ newId: () => crypto.randomUUID() }));

const form = { name: 'Remo Gironda', primaryMuscle: 'back' as const, equipment: 'cable' as const, movement: 'horizontal_pull' as const, tracking: 'weight_reps' as const, unilateral: false };

describe('customExercisesStore', () => {
  beforeAll(async () => {
    mockHolder.db = createTestDb();
    await migrate(mockHolder.db);
  });

  it('creates, registers in the catalog, edits (tracking kept) and archives', async () => {
    const s = useCustomExercisesStore.getState();
    await s.refresh();
    const before = libraryExercises().length;
    const v0 = useCustomExercisesStore.getState().version;

    const created = await s.save(null, form);
    if (!created.ok) throw new Error('save failed');
    expect(created.exerciseId).toMatch(/^custom_[0-9a-f]{32}$/);
    expect(getExercise(created.exerciseId)?.name.es).toBe('Remo Gironda');
    expect(libraryExercises().length).toBe(before + 1);
    expect(useCustomExercisesStore.getState().version).toBeGreaterThan(v0);

    expect(await s.save(null, { ...form, name: 'remo GIRONDA' })).toEqual({ ok: false, errors: { name: 'duplicate' } });

    const rowId = customRowIdFor(created.exerciseId) as string;
    expect(rowId).toBeTruthy();
    const edited = await s.save(rowId, { ...form, name: 'Remo Gironda estrecho', tracking: 'duration' });
    expect(edited).toEqual({ ok: true, exerciseId: created.exerciseId });
    expect(getExercise(created.exerciseId)).toMatchObject({ name: { es: 'Remo Gironda estrecho' }, tracking: 'weight_reps' });

    expect(await s.remove(rowId)).toBe(true);
    expect(getExercise(created.exerciseId)?.archived).toBe(true); // history keeps the name
    expect(libraryExercises().length).toBe(before);
    // Its name is free again.
    expect((await s.save(null, { ...form, name: 'Remo Gironda estrecho' })).ok).toBe(true);
  });

  it('reports a database error without throwing', async () => {
    await (mockHolder.db as Db).execAsync('DROP TABLE custom_exercises');
    expect(await useCustomExercisesStore.getState().save(null, { ...form, name: 'Nuevo' })).toEqual({ ok: false, dbError: true });
  });
});
