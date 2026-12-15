/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import type { Db } from '@/db/types';
import { createTestDb } from '@/test/nodeSqlite';

import { useSessionEditStore } from '../sessionEditStore';
import { useWorkoutStore } from '../workoutStore';

const mockHolder: { db: Db | null } = { db: null };
jest.mock('@/db/client', () => ({ getDb: async () => mockHolder.db }));
jest.mock('@/lib/id', () => ({ newId: () => crypto.randomUUID() }));

describe('sessionEditStore', () => {
  beforeAll(async () => {
    mockHolder.db = createTestDb();
    await migrate(mockHolder.db);
  });

  it('edits a finished workout, keeps history in step, then deletes it', async () => {
    const w = useWorkoutStore.getState();
    await w.init();
    await w.start('Push');
    const active = useWorkoutStore.getState().active;
    if (!active) throw new Error('no active workout');
    await useWorkoutStore.getState().addExercise('barbell_bench_press');
    const wex = useWorkoutStore.getState().active?.exercises[0];
    const firstSet = wex?.sets[0];
    if (!wex || !firstSet) throw new Error('no set');
    await useWorkoutStore.getState().updateSet(firstSet.id, { weightKg: 80, reps: 5, completed: true });

    // The active workout cannot be opened in the editor.
    const edit = useSessionEditStore.getState();
    await edit.load(active.id);
    expect(useSessionEditStore.getState().session).toBeNull();

    await useWorkoutStore.getState().finish();
    expect(useWorkoutStore.getState().history[0]?.volumeKg).toBe(400);

    await edit.load(active.id);
    expect(useSessionEditStore.getState().session?.id).toBe(active.id);

    await edit.updateSet(firstSet.id, { weightKg: 90 });
    await edit.rename('  Push fixed  ');
    await edit.rename('   '); // blank names are ignored
    await edit.addSet(wex.id);
    const sets = useSessionEditStore.getState().session?.exercises[0]?.sets ?? [];
    expect(sets).toHaveLength(2);
    expect(sets[1]).toMatchObject({ weightKg: 90, reps: 5, completed: false });
    expect(useWorkoutStore.getState().history[0]).toMatchObject({ name: 'Push fixed', volumeKg: 450, setCount: 1 });

    await edit.addExercise('barbell_back_squat');
    expect(useSessionEditStore.getState().session?.exercises.map((e) => e.exerciseId)).toEqual([
      'barbell_bench_press',
      'barbell_back_squat',
    ]);

    expect(await edit.remove()).toBe(true);
    expect(useSessionEditStore.getState().session).toBeNull();
    expect(useWorkoutStore.getState().history).toEqual([]);
    expect(useSessionEditStore.getState().error).toBeNull();
  });
});
