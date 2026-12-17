/**
 * @jest-environment node
 */
import { migrate } from '@/db/migrations';
import { FavoritesRepository } from '@/features/exercises/data/favoritesRepository';
import { RoutineRepository } from '@/features/routines/data/routineRepository';
import { WorkoutRepository } from '@/features/workouts/data/workoutRepository';
import { createTestDb } from '@/test/nodeSqlite';

import { countPending, getMeta, pushPending, setMeta, type RemoteSink, type SyncTable } from '../syncEngine';

/** Fake server: stores rows by id, applies last-writer-wins like the real trigger. */
function fakeServer() {
  const tables: Record<SyncTable, Map<string, Record<string, unknown>>> = {
    routines: new Map(),
    routine_exercises: new Map(),
    workout_sessions: new Map(),
    workout_exercises: new Map(),
    workout_sets: new Map(),
    diary_entries: new Map(),
    exercise_favorites: new Map(),
    custom_exercises: new Map(),
    water_logs: new Map(),
    habits: new Map(),
    habit_logs: new Map(),
    sleep_logs: new Map(),
    saved_meals: new Map(),
    saved_meal_items: new Map(),
    custom_foods: new Map(),
    body_logs: new Map(),
    recipes: new Map(),
    recipe_ingredients: new Map(),
    shopping_items: new Map(),
    meal_plan_items: new Map(),
    pantry_items: new Map(),
  };
  const calls: { table: SyncTable; ids: string[] }[] = [];
  let failNext = false;
  const sink: RemoteSink & { failNext: () => void } = {
    failNext: () => {
      failNext = true;
    },
    upsert: async (table, rows) => {
      if (failNext) {
        failNext = false;
        throw new Error('network down');
      }
      calls.push({ table, ids: rows.map((r) => String(r.id)) });
      for (const r of rows) {
        // Composite-FK emulation: parent must exist server-side.
        if (table === 'routine_exercises' && !tables.routines.has(String(r.routine_id))) throw new Error('fk routine');
        if (table === 'workout_sessions' && r.routine_id != null && !tables.routines.has(String(r.routine_id))) throw new Error('fk session routine');
        if (table === 'workout_exercises' && !tables.workout_sessions.has(String(r.session_id))) throw new Error('fk session');
        if (table === 'workout_sets' && !tables.workout_exercises.has(String(r.workout_exercise_id))) throw new Error('fk exercise');
        const existing = tables[table].get(String(r.id));
        if (existing && String(existing.updated_at) > String(r.updated_at)) continue;
        tables[table].set(String(r.id), r);
      }
    },
  };
  return { tables, calls, sink };
}

async function setup() {
  const db = createTestDb();
  await migrate(db);
  let n = 0;
  let clock = Date.parse('2026-12-01T10:00:00.000Z');
  const repo = new WorkoutRepository(db, {
    newId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    nowIso: () => new Date((clock += 1000)).toISOString(),
  });
  return { db, repo };
}

async function logWorkout(repo: WorkoutRepository) {
  const s = await repo.startSession('Push');
  const we = await repo.addExercise(s.id, 'barbell_bench_press');
  const set = await repo.addSet(we, { weightKg: 80, reps: 8 });
  await repo.updateSet(set, { completed: true });
  await repo.finishSession(s.id);
  return { sessionId: s.id, weId: we, setId: set };
}

describe('pushPending', () => {
  it('uploads parents before children and maps rows for the server', async () => {
    const { db, repo } = await setup();
    const { setId } = await logWorkout(repo);
    const server = fakeServer();
    expect(await countPending(db)).toBe(3);

    const res = await pushPending(db, server.sink);
    expect(res).toEqual({ pushed: 3, requeued: 0 });
    expect(server.calls.map((c) => c.table)).toEqual(['workout_sessions', 'workout_exercises', 'workout_sets']);
    const setRow = server.tables.workout_sets.get(setId);
    expect(setRow).toMatchObject({ weight_kg: 80, reps: 8, completed: true, set_type: 'working' });
    expect(setRow).not.toHaveProperty('user_id');
    expect(setRow).not.toHaveProperty('sync_status');
    expect(await countPending(db)).toBe(0);
    db.close();
  });

  it('is idempotent: a second run uploads nothing', async () => {
    const { db, repo } = await setup();
    await logWorkout(repo);
    const server = fakeServer();
    await pushPending(db, server.sink);
    const again = await pushPending(db, server.sink);
    expect(again.pushed).toBe(0);
    expect(server.calls).toHaveLength(3);
    db.close();
  });

  it('re-uploads only rows edited after the last sync', async () => {
    const { db, repo } = await setup();
    const { setId } = await logWorkout(repo);
    const server = fakeServer();
    await pushPending(db, server.sink);
    await repo.updateSet(setId, { reps: 9 });
    const res = await pushPending(db, server.sink);
    expect(res.pushed).toBe(1);
    expect(server.tables.workout_sets.get(setId)).toMatchObject({ reps: 9 });
    db.close();
  });

  it('keeps everything pending when the upload fails (retry-safe)', async () => {
    const { db, repo } = await setup();
    await logWorkout(repo);
    const server = fakeServer();
    server.sink.failNext();
    await expect(pushPending(db, server.sink)).rejects.toThrow('network down');
    expect(await countPending(db)).toBe(3);
    const res = await pushPending(db, server.sink);
    expect(res.pushed).toBe(3);
    expect(server.tables.workout_sets.size).toBe(1);
    db.close();
  });

  it('does not mark a row synced if it was edited during the upload', async () => {
    const { db, repo } = await setup();
    const { setId } = await logWorkout(repo);
    const server = fakeServer();
    const racing: RemoteSink = {
      upsert: async (table, rows) => {
        await server.sink.upsert(table, rows);
        if (table === 'workout_sets') await repo.updateSet(setId, { reps: 10 }); // user edits mid-flight
      },
    };
    const res = await pushPending(db, racing);
    expect(res).toEqual({ pushed: 2, requeued: 1 });
    expect(await countPending(db)).toBe(1);
    await pushPending(db, server.sink);
    expect(server.tables.workout_sets.get(setId)).toMatchObject({ reps: 10 });
    db.close();
  });

  it('syncs soft deletes as updates', async () => {
    const { db, repo } = await setup();
    const { setId } = await logWorkout(repo);
    const server = fakeServer();
    await pushPending(db, server.sink);
    await repo.removeSet(setId);
    await pushPending(db, server.sink);
    expect(server.tables.workout_sets.get(setId)?.deleted_at).not.toBeNull();
    db.close();
  });

  it('pages through large backlogs', async () => {
    const { db, repo } = await setup();
    const s = await repo.startSession('Volume day');
    const we = await repo.addExercise(s.id, 'leg_press');
    for (let i = 0; i < 25; i += 1) await repo.addSet(we, { weightKg: 100, reps: 10 });
    const server = fakeServer();
    const res = await pushPending(db, server.sink, 10);
    expect(res.pushed).toBe(27);
    expect(server.calls.filter((c) => c.table === 'workout_sets').map((c) => c.ids.length)).toEqual([10, 10, 5]);
    db.close();
  });

  it('stores sync metadata', async () => {
    const { db } = await setup();
    expect(await getMeta(db, 'owner_user_id')).toBeNull();
    await setMeta(db, 'owner_user_id', 'u1');
    await setMeta(db, 'owner_user_id', 'u2');
    expect(await getMeta(db, 'owner_user_id')).toBe('u2');
    db.close();
  });
});

describe('pushPending with routines', () => {
  it('uploads routines before the sessions that reference them', async () => {
    const { db, repo } = await setup();
    let n = 100;
    const routines = new RoutineRepository(db, { newId: () => `00000000-0000-4000-9000-${String(++n).padStart(12, '0')}` });
    const routineId = await routines.save({
      id: null,
      name: 'Push A',
      weekdays: 0,
      folder: '',
      notes: '',
      exercises: [{ id: 'draft-1', exerciseId: 'barbell_bench_press', position: 0, targetSets: 3, repMin: 6, repMax: 10, restSeconds: 120, notes: '', supersetId: null }],
    });
    const s = await repo.startSession('Push A', routineId);
    await repo.finishSession(s.id);
    const server = fakeServer();
    const res = await pushPending(db, server.sink);
    expect(res.pushed).toBe(3);
    expect(server.calls.map((c) => c.table)).toEqual(['routines', 'routine_exercises', 'workout_sessions']);
    expect(server.tables.workout_sessions.get(s.id)).toMatchObject({ routine_id: routineId });
    expect(server.tables.routine_exercises.get('draft-1')).toMatchObject({ target_sets: 3, rep_min: 6, rep_max: 10, rest_seconds: 120 });
    db.close();
  });

  it('uploads favorite exercises and their removal', async () => {
    const { db } = await setup();
    const { tables, sink } = fakeServer();
    let clock = Date.parse('2026-12-02T10:00:00.000Z');
    const favs = new FavoritesRepository(db, {
      newId: () => '00000000-0000-4000-8000-0000000000f1',
      nowIso: () => new Date((clock += 1000)).toISOString(),
    });
    await favs.set('push_up', true);
    await pushPending(db, sink);
    expect(tables.exercise_favorites.get('00000000-0000-4000-8000-0000000000f1')).toEqual({
      id: '00000000-0000-4000-8000-0000000000f1',
      exercise_id: 'push_up',
      created_at: '2026-12-02T10:00:01.000Z',
      updated_at: '2026-12-02T10:00:01.000Z',
      deleted_at: null,
    });
    await favs.set('push_up', false);
    expect((await pushPending(db, sink)).pushed).toBe(1);
    expect(tables.exercise_favorites.get('00000000-0000-4000-8000-0000000000f1')?.deleted_at).toBe('2026-12-02T10:00:02.000Z');
  });
});
