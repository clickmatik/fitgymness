/**
 * @jest-environment node
 */
import { migrate, MIGRATIONS } from '@/db/migrations';
import { createTestDb } from '@/test/nodeSqlite';

import { detectPersonalRecords } from '../../domain/calculations';
import { WorkoutRepository } from '../workoutRepository';

function setup() {
  const db = createTestDb();
  let n = 0;
  let clock = Date.parse('2026-12-01T10:00:00.000Z');
  const repo = new WorkoutRepository(db, {
    newId: () => `id-${++n}`,
    nowIso: () => new Date((clock += 1000)).toISOString(),
  });
  return { db, repo, advance: (ms: number) => (clock += ms) };
}

describe('migrations', () => {
  it('migrates to the latest version idempotently', async () => {
    const { db } = setup();
    expect(await migrate(db)).toBe(MIGRATIONS.length);
    expect(await migrate(db)).toBe(MIGRATIONS.length);
    db.close();
  });
});

describe('WorkoutRepository', () => {
  it('persists a full workout and recovers the active session (app-kill recovery)', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const s = await repo.startSession('Push');
    const we = await repo.addExercise(s.id, 'barbell_bench_press');
    const set1 = await repo.addSet(we, { weightKg: 80, reps: 8 });
    await repo.updateSet(set1, { completed: true });
    await repo.addSet(we); // prefilled from previous set

    // Simulate a fresh app start: a new repository instance over the same DB.
    const recovered = await new WorkoutRepository(db).getActiveSession();
    expect(recovered?.id).toBe(s.id);
    expect(recovered?.exercises).toHaveLength(1);
    const sets = recovered?.exercises[0]?.sets ?? [];
    expect(sets).toHaveLength(2);
    expect(sets[0]).toMatchObject({ weightKg: 80, reps: 8, completed: true });
    expect(sets[0]?.completedAt).not.toBeNull();
    expect(sets[1]).toMatchObject({ weightKg: 80, reps: 8, completed: false, setType: 'working' });
    db.close();
  });

  it('allows only one active session', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const a = await repo.startSession('A');
    const b = await repo.startSession('B');
    expect(b.id).toBe(a.id);
    db.close();
  });

  it('reorders exercises and soft-deletes sets/exercises', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const s = await repo.startSession('W');
    const a = await repo.addExercise(s.id, 'back_squat');
    const b = await repo.addExercise(s.id, 'leg_press');
    await repo.moveExercise(b, -1);
    let session = await repo.getSession(s.id);
    expect(session?.exercises.map((e) => e.id)).toEqual([b, a]);
    await repo.moveExercise(b, -1); // already first: no-op
    const setId = await repo.addSet(a, { weightKg: 100, reps: 5 });
    await repo.removeSet(setId);
    await repo.removeExercise(b);
    session = await repo.getSession(s.id);
    expect(session?.exercises.map((e) => e.id)).toEqual([a]);
    expect(session?.exercises[0]?.sets).toHaveLength(0);
    const raw = await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM workout_sets WHERE deleted_at IS NOT NULL', []);
    expect(raw?.c).toBe(1);
    db.close();
  });

  it('swaps an exercise only while no set is done, dropping its planned sets', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const s = await repo.startSession('W');
    const a = await repo.addExercise(s.id, 'leg_press');
    await repo.addSet(a, { weightKg: 100, reps: 10 });
    expect(await repo.replaceExercise(a, 'back_squat')).toBe(true);
    let session = await repo.getSession(s.id);
    expect(session?.exercises[0]).toMatchObject({ id: a, exerciseId: 'back_squat', sets: [] });
    const set = await repo.addSet(a, { weightKg: 60, reps: 5 });
    await repo.updateSet(set, { completed: true });
    expect(await repo.replaceExercise(a, 'leg_press')).toBe(false);
    session = await repo.getSession(s.id);
    expect(session?.exercises[0]?.exerciseId).toBe('back_squat');
    db.close();
  });

  it('finishes sessions, lists history with volume, and feeds PR detection', async () => {
    const { db, repo, advance } = setup();
    await migrate(db);

    // Session 1 — baseline
    const s1 = await repo.startSession('Day 1');
    const we1 = await repo.addExercise(s1.id, 'barbell_bench_press');
    const w = await repo.addSet(we1, { weightKg: 40, reps: 10, setType: 'warmup' });
    await repo.updateSet(w, { completed: true });
    const a = await repo.addSet(we1, { weightKg: 100, reps: 5, setType: 'working' });
    await repo.updateSet(a, { completed: true });
    const incomplete = await repo.addSet(we1, { weightKg: 120, reps: 5 });
    expect(incomplete).toBeTruthy();
    await repo.finishSession(s1.id);
    advance(86_400_000);

    // Session 2 — heavier
    const s2 = await repo.startSession('Day 2');
    const we2 = await repo.addExercise(s2.id, 'barbell_bench_press');
    const b = await repo.addSet(we2, { weightKg: 102.5, reps: 5 });
    await repo.updateSet(b, { completed: true });

    const prev = await repo.getPreviousSets('barbell_bench_press', s2.id);
    expect(prev.map((p) => p.weightKg)).toEqual([40, 100]); // completed only, in order

    const history = await repo.getExerciseHistory('barbell_bench_press', s2.id);
    expect(history).toHaveLength(2); // warm-up included in raw history; filtered by domain
    const current = (await repo.getSession(s2.id))?.exercises[0]?.sets ?? [];
    const records = detectPersonalRecords('barbell_bench_press', 'weight_reps', current, history);
    expect(records.find((r) => r.type === 'max_weight')).toMatchObject({ previousValue: 100, newValue: 102.5, delta: 2.5 });

    await repo.finishSession(s2.id);
    const list = await repo.listCompletedSessions();
    expect(list.map((x) => x.name)).toEqual(['Day 2', 'Day 1']);
    expect(list[1]).toMatchObject({ exerciseCount: 1, setCount: 1, volumeKg: 500 });
    const s2Start = (await repo.getSession(s2.id))?.startedAt as string;
    const between = await repo.listCompletedSessionsBetween(s2Start, new Date(Date.parse(s2Start) + 1).toISOString());
    expect(between.map((x) => x.name)).toEqual(['Day 2']);
    expect(await repo.getActiveSession()).toBeNull();
    db.close();
  });

  it('lists trained exercises and returns progress sets from completed sessions only', async () => {
    const { db, repo, advance } = setup();
    await migrate(db);

    const s1 = await repo.startSession('A');
    const bench1 = await repo.addExercise(s1.id, 'barbell_bench_press');
    const warm = await repo.addSet(bench1, { weightKg: 40, reps: 10, setType: 'warmup' });
    await repo.updateSet(warm, { completed: true });
    const top = await repo.addSet(bench1, { weightKg: 100, reps: 5, setType: 'working' });
    await repo.updateSet(top, { completed: true });
    await repo.addSet(bench1, { weightKg: 120, reps: 5 }); // never completed
    const squatOnlyWarmup = await repo.addExercise(s1.id, 'back_squat');
    const sw = await repo.addSet(squatOnlyWarmup, { weightKg: 60, reps: 5, setType: 'warmup' });
    await repo.updateSet(sw, { completed: true });
    await repo.finishSession(s1.id);
    advance(86_400_000);

    const s2 = await repo.startSession('B');
    const press = await repo.addExercise(s2.id, 'overhead_press');
    const p = await repo.addSet(press, { weightKg: 50, reps: 5 });
    await repo.updateSet(p, { completed: true });
    await repo.finishSession(s2.id);
    advance(86_400_000);

    // Active (unfinished) session must not leak into progress.
    const s3 = await repo.startSession('C');
    const bench3 = await repo.addExercise(s3.id, 'barbell_bench_press');
    const b3 = await repo.addSet(bench3, { weightKg: 140, reps: 1 });
    await repo.updateSet(b3, { completed: true });

    const trained = await repo.listTrainedExercises();
    expect(trained.map((t) => t.exerciseId)).toEqual(['overhead_press', 'barbell_bench_press']);
    expect(trained[1]).toMatchObject({ sessionCount: 1 });

    const sets = await repo.getExerciseProgressSets('barbell_bench_press');
    expect(sets.map((x) => [x.setType, x.weightKg])).toEqual([
      ['warmup', 40],
      ['working', 100],
    ]);
    expect(sets[0]?.sessionId).toBe(s1.id);
    expect(sets[0]?.sessionStartedAt).toBe(s1.startedAt);

    // All exercises at once (records): completed sessions only, never the active one, never incomplete sets.
    const all = await repo.getAllProgressSets();
    expect(all.map((x) => [x.exerciseId, x.setType, x.weightKg])).toEqual([
      ['barbell_bench_press', 'warmup', 40],
      ['barbell_bench_press', 'working', 100],
      ['back_squat', 'warmup', 60],
      ['overhead_press', 'working', 50],
    ]);
    db.close();
  });

  it('discarded sessions disappear from history and active state', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const s = await repo.startSession('Oops');
    await repo.discardSession(s.id);
    expect(await repo.getActiveSession()).toBeNull();
    expect(await repo.listCompletedSessions()).toEqual([]);
    db.close();
  });

  it('edits a completed session and deletes it with its exercises and sets', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const s = await repo.startSession('Legs');
    const we = await repo.addExercise(s.id, 'back_squat');
    const set1 = await repo.addSet(we, { weightKg: 100, reps: 5 });
    await repo.updateSet(set1, { completed: true });
    // Active sessions cannot be deleted this way.
    expect(await repo.deleteCompletedSession(s.id)).toBe(false);
    await repo.finishSession(s.id);

    // Editing after finishing is reflected in history and progress data.
    await repo.updateSet(set1, { weightKg: 110 });
    await repo.renameSession(s.id, 'Legs (fixed)');
    const [row] = await repo.listCompletedSessions();
    expect(row).toMatchObject({ name: 'Legs (fixed)', volumeKg: 550 });
    expect((await repo.getAllProgressSets())[0]).toMatchObject({ weightKg: 110 });

    expect(await repo.deleteCompletedSession(s.id)).toBe(true);
    expect(await repo.listCompletedSessions()).toEqual([]);
    expect(await repo.getAllProgressSets()).toEqual([]);
    expect(await repo.getSession(s.id)).toBeNull();
    const live = await db.getFirstAsync<{ ex: number; sets: number }>(
      `SELECT (SELECT COUNT(*) FROM workout_exercises WHERE deleted_at IS NULL) AS ex,
              (SELECT COUNT(*) FROM workout_sets WHERE deleted_at IS NULL) AS sets`,
      [],
    );
    expect(live).toEqual({ ex: 0, sets: 0 });
    const pending = await db.getFirstAsync<{ n: number }>(
      `SELECT COUNT(*) AS n FROM workout_sessions WHERE id = ? AND sync_status = 'pending'`,
      [s.id],
    );
    expect(pending?.n).toBe(1);
    expect(await repo.deleteCompletedSession(s.id)).toBe(false);
    db.close();
  });

  it('stores superset groups and exercise notes', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const s = await repo.startSession('Arms');
    const a = await repo.addExercise(s.id, 'barbell_curl', 'grp-r');
    const b = await repo.addExercise(s.id, 'triceps_pushdown');
    await repo.setSupersets([{ id: b, supersetId: 'grp-r' }]);
    await repo.setExerciseNotes(a, 'Agarre estrecho');
    const loaded = await repo.getSession(s.id);
    expect(loaded?.exercises.map((e) => [e.supersetId, e.notes])).toEqual([
      ['grp-r', 'Agarre estrecho'],
      ['grp-r', ''],
    ]);
    await repo.setSupersets([{ id: a, supersetId: null }, { id: b, supersetId: null }]);
    expect((await repo.getSession(s.id))?.exercises.map((e) => e.supersetId)).toEqual([null, null]);
    db.close();
  });

  it('alternates sides when adding sets after a left/right set, and stores no side otherwise', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const s = await repo.startSession('Uni');
    const we = await repo.addExercise(s.id, 'dumbbell_row');
    await repo.addSet(we, { weightKg: 30, reps: 10, side: 'left' });
    await repo.addSet(we);
    await repo.addSet(we);
    const other = await repo.addExercise(s.id, 'barbell_row');
    await repo.addSet(other, { weightKg: 60, reps: 8 });
    await repo.addSet(other);
    const loaded = await repo.getSession(s.id);
    expect(loaded?.exercises[0]?.sets.map((x) => [x.side, x.weightKg])).toEqual([
      ['left', 30],
      ['right', 30],
      ['left', 30],
    ]);
    expect(loaded?.exercises[1]?.sets.map((x) => x.side)).toEqual([null, null]);
    const first = loaded?.exercises[0]?.sets[0]?.id as string;
    await repo.updateSet(first, { side: null });
    expect((await repo.getSession(s.id))?.exercises[0]?.sets[0]?.side).toBeNull();
    await expect(repo.updateSet(first, { side: 'middle' as never })).rejects.toThrow();
    db.close();
  });

  it('returns completed sessions and done sets for statistics, optionally since a date', async () => {
    const { db, repo, advance } = setup();
    await migrate(db);
    const s1 = await repo.startSession('A');
    const we1 = await repo.addExercise(s1.id, 'barbell_bench_press');
    const done = await repo.addSet(we1, { weightKg: 80, reps: 5 });
    await repo.updateSet(done, { completed: true });
    await repo.addSet(we1); // not done
    await repo.finishSession(s1.id);
    advance(3 * 24 * 3600 * 1000);
    const cutoff = new Date(Date.parse('2026-12-01T10:00:00.000Z') + 2 * 24 * 3600 * 1000).toISOString();
    const s2 = await repo.startSession('B');
    const we2 = await repo.addExercise(s2.id, 'barbell_row');
    await repo.updateSet(await repo.addSet(we2, { weightKg: 60, reps: 8 }), { completed: true });
    await repo.finishSession(s2.id);
    const s3 = await repo.startSession('Discarded');
    await repo.discardSession(s3.id);

    const all = await repo.getStatsData(null);
    expect(all.sessions.map((s) => s.id)).toEqual([s1.id, s2.id]);
    expect(all.sets.map((s) => [s.exerciseId, s.weightKg, s.completed])).toEqual([
      ['barbell_bench_press', 80, true],
      ['barbell_row', 60, true],
    ]);
    const recent = await repo.getStatsData(cutoff);
    expect(recent.sessions.map((s) => s.id)).toEqual([s2.id]);
    expect(recent.sets).toHaveLength(1);
    db.close();
  });

  it('rejects invalid values at the database level', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const s = await repo.startSession('W');
    const we = await repo.addExercise(s.id, 'back_squat');
    const id = await repo.addSet(we);
    await expect(repo.updateSet(id, { reps: -1 })).rejects.toThrow();
    await expect(repo.updateSet(id, { rpe: 11 })).rejects.toThrow();
    db.close();
  });
});

describe('previous exercise note', () => {
  it('returns the latest non-empty note from a completed workout, never the current one', async () => {
    const { db, repo, advance } = setup();
    await migrate(db);
    expect(await repo.getPreviousNote('barbell_bench_press')).toBeNull();

    const s1 = await repo.startSession('Day 1');
    const we1 = await repo.addExercise(s1.id, 'barbell_bench_press');
    await repo.setExerciseNotes(we1, '  Agarre medio  ');
    await repo.finishSession(s1.id);
    advance(86_400_000);

    const s2 = await repo.startSession('Day 2');
    const we2 = await repo.addExercise(s2.id, 'barbell_bench_press');
    await repo.setExerciseNotes(we2, '   ');
    await repo.finishSession(s2.id);
    advance(86_400_000);

    const s3 = await repo.startSession('Day 3');
    const we3 = await repo.addExercise(s3.id, 'barbell_bench_press');
    await repo.setExerciseNotes(we3, 'Nota de hoy');

    const note = await repo.getPreviousNote('barbell_bench_press', s3.id);
    expect(note?.notes).toBe('Agarre medio'); // blank note on day 2 skipped, current workout excluded
    expect(note?.startedAt).toBe((await repo.getSession(s1.id))?.startedAt);
    expect(await repo.getPreviousNote('barbell_row', s3.id)).toBeNull();
    db.close();
  });
});

describe('setSessionTimes', () => {
  it('moves a completed workout and its set times, and refuses active sessions', async () => {
    const { db, repo } = setup();
    await migrate(db);
    const s = await repo.startSession('Pierna');
    const we = await repo.addExercise(s.id, 'barbell_bench_press');
    const set = await repo.addSet(we, { weightKg: 60, reps: 8 });
    await repo.updateSet(set, { completed: true });
    expect(await repo.setSessionTimes(s.id, '2026-11-30T17:00:00.000Z', null)).toBe(false); // still active
    await repo.finishSession(s.id);
    const before = await repo.getSession(s.id);
    const completedBefore = before?.exercises[0]?.sets[0]?.completedAt as string;
    await db.runAsync("UPDATE workout_sets SET sync_status = 'synced'", []);

    expect(await repo.setSessionTimes(s.id, '2026-11-30T17:00:00.000Z', '2026-11-30T16:00:00.000Z')).toBe(false); // end before start
    expect(await repo.setSessionTimes(s.id, '2026-11-30T17:00:00.000Z', '2026-11-30T18:00:00.000Z')).toBe(true);
    const after = await repo.getSession(s.id);
    expect(after?.startedAt).toBe('2026-11-30T17:00:00.000Z');
    expect(after?.endedAt).toBe('2026-11-30T18:00:00.000Z');
    const offset = Date.parse('2026-11-30T17:00:00.000Z') - Date.parse(before?.startedAt as string);
    expect(after?.exercises[0]?.sets[0]?.completedAt).toBe(new Date(Date.parse(completedBefore) + offset).toISOString());
    const pending = await db.getAllAsync<{ sync_status: string }>("SELECT sync_status FROM workout_sets", []);
    expect(pending.every((r) => r.sync_status === 'pending')).toBe(true);
    db.close();
  });
});

