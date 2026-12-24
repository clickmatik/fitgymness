/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import type { Db } from '@/db/types';
import { createTestDb } from '@/test/nodeSqlite';

import { useWorkoutStore } from '../workoutStore';

const mockHolder: { db: Db | null } = { db: null };
jest.mock('@/db/client', () => ({ getDb: async () => mockHolder.db }));
jest.mock('@/lib/id', () => ({ newId: () => crypto.randomUUID() }));

describe('repeat a finished workout and shorten the active one', () => {
  beforeAll(async () => {
    mockHolder.db = createTestDb();
    await migrate(mockHolder.db);
  });

  it('repeats the completed sets unticked, refuses while a workout is active, and shortens it', async () => {
    const store = () => useWorkoutStore.getState();
    await store().init();
    await store().start('Pierna');
    await store().addExercise('barbell_back_squat');
    const wex = () => store().active?.exercises[0];
    await store().addSet(wex()?.id as string);
    const [a, b] = wex()?.sets ?? [];
    await store().updateSet(a?.id as string, { weightKg: 100, reps: 5, completed: true });
    await store().updateSet(b?.id as string, { weightKg: 105, reps: 3 }); // not done → not repeated
    const finished = await store().finish();
    expect(finished).not.toBeNull();
    const sessionId = store().history[0]?.id as string;

    expect(await store().startFromSession(sessionId)).toBe(true);
    const repeated = store().active;
    expect(repeated?.name).toBe('Pierna');
    expect(repeated?.id).not.toBe(sessionId);
    expect(repeated?.exercises.map((e) => e.exerciseId)).toEqual(['barbell_back_squat']);
    expect(repeated?.exercises[0]?.sets.map((s) => [s.weightKg, s.reps, s.completed])).toEqual([[100, 5, false]]);
    expect(await store().startFromSession(sessionId)).toBe(false);

    // Shorten: the only pending set goes, and with it the now empty exercise.
    const set = repeated?.exercises[0]?.sets[0];
    await store().shorten([set?.id as string], [repeated?.exercises[0]?.id as string]);
    expect(store().active?.exercises).toEqual([]);
  });
});
