/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import type { Db } from '@/db/types';
import { getRoutineRepository } from '@/features/routines/state/routineStore';
import { createTestDb } from '@/test/nodeSqlite';

import { useSessionEditStore } from '../sessionEditStore';
import { useWorkoutStore } from '../workoutStore';

const mockHolder: { db: Db | null } = { db: null };
jest.mock('@/db/client', () => ({ getDb: async () => mockHolder.db }));
jest.mock('@/lib/id', () => ({ newId: () => crypto.randomUUID() }));

const ex = (id: string, exerciseId: string, position: number, supersetId: string | null) => ({
  id, exerciseId, position, targetSets: 2, repMin: 8, repMax: 12, restSeconds: null, notes: '', supersetId,
});

describe('supersets and exercise notes in workouts', () => {
  beforeAll(async () => {
    mockHolder.db = createTestDb();
    await migrate(mockHolder.db);
  });

  it('carries a routine superset into the workout, links/unlinks, saves notes, and keeps it when edited later', async () => {
    const routines = await getRoutineRepository();
    const groupId = crypto.randomUUID();
    const routineId = await routines.save({
      id: null,
      name: 'Brazos',
      weekdays: 0,
      folder: '',
      notes: '',
      exercises: [
        ex(crypto.randomUUID(), 'barbell_curl', 0, groupId),
        ex(crypto.randomUUID(), 'triceps_pushdown', 1, groupId),
        ex(crypto.randomUUID(), 'plank', 2, null),
      ],
    });
    await useWorkoutStore.getState().init();
    expect(await useWorkoutStore.getState().startFromRoutine(routineId)).toBe(true);
    const exercises = () => useWorkoutStore.getState().active?.exercises ?? [];
    expect(exercises().map((e) => e.supersetId)).toEqual([groupId, groupId, null]);

    // Link the second with the third → tri-set in the same group.
    const [first, second, third] = exercises();
    if (!first || !second || !third) throw new Error('missing exercises');
    await useWorkoutStore.getState().linkWithNext(second.id);
    expect(exercises().map((e) => e.supersetId)).toEqual([groupId, groupId, groupId]);
    // The first leaves: the other two stay together.
    await useWorkoutStore.getState().unlinkSuperset(first.id);
    expect(exercises().map((e) => e.supersetId)).toEqual([null, groupId, groupId]);

    await useWorkoutStore.getState().setExerciseNotes(third.id, 'Codos pegados');
    expect(exercises()[2]?.notes).toBe('Codos pegados');

    for (const e of exercises()) {
      const set = e.sets[0];
      if (set) await useWorkoutStore.getState().updateSet(set.id, { weightKg: 10, reps: 10, durationSeconds: 30, completed: true });
    }
    const finished = await useWorkoutStore.getState().finish();
    if (!finished) throw new Error('not finished');

    // Editing the finished workout uses the same rules.
    const edit = useSessionEditStore.getState();
    await edit.load(finished.sessionId);
    await edit.unlinkSuperset(second.id);
    expect(useSessionEditStore.getState().session?.exercises.map((e) => e.supersetId)).toEqual([null, null, null]);
    await edit.linkWithNext(first.id);
    const groups = useSessionEditStore.getState().session?.exercises.map((e) => e.supersetId) ?? [];
    expect(groups[0]).toBeTruthy();
    expect(groups[1]).toBe(groups[0]);
    expect(groups[2]).toBeNull();
    await edit.setExerciseNotes(first.id, 'Más lento');
    expect(useSessionEditStore.getState().session?.exercises[0]?.notes).toBe('Más lento');
    expect(useSessionEditStore.getState().error).toBeNull();
    expect(useWorkoutStore.getState().error).toBeNull();
  });
});
