import type { WorkoutSession, WorkoutSet } from '@/features/workouts/domain/types';

import { clampTargetSets, isValidRestSeconds, parseRestInput, moveItem, normalizeRepRange, planSets, reindex, routineExercisesFromSession, validateRoutineDraft } from '../routine';
import type { RoutineExercise } from '../types';

const set = (p: Partial<WorkoutSet> = {}): WorkoutSet => ({
  id: 's', workoutExerciseId: 'we', position: 0, setType: 'working', weightKg: 80, reps: 8,
  durationSeconds: null, distanceMeters: null, rir: null, rpe: null, side: null, completed: true, completedAt: null, ...p,
});
const target = (p: Partial<RoutineExercise> = {}): RoutineExercise => ({
  id: 'r', exerciseId: 'bench', position: 0, targetSets: 3, repMin: 6, repMax: 10, restSeconds: null, notes: '', supersetId: null, ...p,
});

describe('normalizeRepRange', () => {
  it('orders, clamps and fills bounds', () => {
    expect(normalizeRepRange(12, 8)).toEqual({ repMin: 8, repMax: 12 });
    expect(normalizeRepRange(0, 500)).toEqual({ repMin: 1, repMax: 100 });
    expect(normalizeRepRange(10, null)).toEqual({ repMin: 10, repMax: 10 });
    expect(normalizeRepRange(null, null)).toEqual({ repMin: null, repMax: null });
    expect(normalizeRepRange(Number.NaN, 5)).toEqual({ repMin: 5, repMax: 5 });
  });
  it('clamps target sets to 1–10', () => {
    expect(clampTargetSets(0)).toBe(1);
    expect(clampTargetSets(12)).toBe(10);
    expect(clampTargetSets(3.4)).toBe(3);
  });
});

describe('validateRoutineDraft', () => {
  it('requires a name and at least one exercise', () => {
    expect(validateRoutineDraft({ name: '  ', exercises: [target()] })).toBe('nameRequired');
    expect(validateRoutineDraft({ name: 'Push', exercises: [] })).toBe('noExercises');
    expect(validateRoutineDraft({ name: 'Push', exercises: [target()] })).toBeNull();
  });
});

describe('routineExercisesFromSession', () => {
  it('uses completed non-warm-up sets and their rep range; skips empty exercises', () => {
    let n = 0;
    const session: WorkoutSession = {
      id: 'x', name: 'W', status: 'completed', startedAt: '', endedAt: null, notes: '', routineId: null,
      exercises: [
        { id: 'a', sessionId: 'x', exerciseId: 'bench', position: 0, notes: '', supersetId: null, sets: [set({ setType: 'warmup', reps: 15 }), set({ reps: 10 }), set({ reps: 7 }), set({ completed: false, reps: 2 })] },
        { id: 'b', sessionId: 'x', exerciseId: 'row', position: 1, notes: '', supersetId: null, sets: [set({ completed: false })] },
        { id: 'c', sessionId: 'x', exerciseId: 'plank', position: 2, notes: '', supersetId: null, sets: [set({ weightKg: null, reps: null, durationSeconds: 60 })] },
      ],
    };
    const out = routineExercisesFromSession(session, () => `id${++n}`);
    expect(out).toEqual([
      { id: 'id1', exerciseId: 'bench', position: 0, targetSets: 2, repMin: 7, repMax: 10, restSeconds: null, notes: '', supersetId: null },
      { id: 'id2', exerciseId: 'plank', position: 1, targetSets: 1, repMin: null, repMax: null, restSeconds: null, notes: '', supersetId: null },
    ]);
  });
});

describe('routineExercisesFromSession supersets', () => {
  it('keeps real supersets (even with a skipped member) and drops stale lone groups', () => {
    let n = 0;
    const we = (id: string, position: number, supersetId: string | null, done = true) => ({
      id, sessionId: 'x', exerciseId: id, position, notes: '', supersetId, sets: [set({ completed: done, reps: 8 })],
    });
    const session: WorkoutSession = {
      id: 'x', name: 'W', status: 'completed', startedAt: '', endedAt: null, notes: '', routineId: null,
      exercises: [
        we('a', 0, 'tri'), we('b', 1, 'tri', false), we('c', 2, 'tri'), // tri-set, middle skipped
        we('d', 3, 'stale'), we('e', 4, null), we('f', 5, 'stale'), // not a superset in the session
        we('g', 6, null, false),
      ],
    };
    const out = routineExercisesFromSession(session, () => `id${++n}`);
    expect(out.map((e) => [e.exerciseId, e.supersetId])).toEqual([
      ['a', 'tri'], ['c', 'tri'], ['d', null], ['e', null], ['f', null],
    ]);
  });
});

describe('planSets', () => {
  it('keeps last time\'s side by position and then keeps alternating', () => {
    const prev = [set({ side: 'left', reps: 10 }), set({ side: 'right', reps: 9 })];
    expect(planSets(target({ targetSets: 4 }), prev, 'weight_reps').map((p) => p.side)).toEqual(['left', 'right', 'left', 'right']);
    expect(planSets(target({ targetSets: 2 }), [set()], 'weight_reps').map((p) => p.side)).toEqual([null, null]);
  });

  it('pre-fills from last time by position, then last working set', () => {
    const prev = [set({ setType: 'warmup', weightKg: 40 }), set({ weightKg: 80, reps: 8 }), set({ weightKg: 85, reps: 6 })];
    expect(planSets(target(), prev, 'weight_reps')).toEqual([
      { weightKg: 80, reps: 8, durationSeconds: null, distanceMeters: null, side: null },
      { weightKg: 85, reps: 6, durationSeconds: null, distanceMeters: null, side: null },
      { weightKg: 85, reps: 6, durationSeconds: null, distanceMeters: null, side: null },
    ]);
  });
  it('falls back to the bottom of the rep range and never invents weight', () => {
    expect(planSets(target({ targetSets: 2 }), [], 'weight_reps')).toEqual([
      { weightKg: null, reps: 6, durationSeconds: null, distanceMeters: null, side: null },
      { weightKg: null, reps: 6, durationSeconds: null, distanceMeters: null, side: null },
    ]);
    expect(planSets(target({ targetSets: 1, repMin: null }), [], 'duration')).toEqual([
      { weightKg: null, reps: null, durationSeconds: null, distanceMeters: null, side: null },
    ]);
  });
});

describe('list helpers', () => {
  it('moves items within bounds and reindexes', () => {
    expect(moveItem([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(moveItem([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
    const moved = reindex(moveItem([target({ id: 'a' }), target({ id: 'b', position: 1 })], 1, -1));
    expect(moved.map((e) => [e.id, e.position])).toEqual([['b', 0], ['a', 1]]);
  });
});

describe('parseRestInput (custom rest)', () => {
  it('accepts seconds and minutes:seconds within 15 s – 10 min', () => {
    expect(parseRestInput('75')).toBe(75);
    expect(parseRestInput(' 1:30 ')).toBe(90);
    expect(parseRestInput('10:00')).toBe(600);
    expect(parseRestInput('15')).toBe(15);
  });

  it('rejects empty, malformed or out-of-range input', () => {
    for (const bad of ['', '10', '601', '10:01', '1:5', '1,5', 'abc', '-30', '1:60']) expect(parseRestInput(bad)).toBeNull();
  });

  it('isValidRestSeconds matches the database check', () => {
    expect(isValidRestSeconds(15)).toBe(true);
    expect(isValidRestSeconds(600)).toBe(true);
    expect(isValidRestSeconds(14)).toBe(false);
    expect(isValidRestSeconds(75.5)).toBe(false);
    expect(isValidRestSeconds('75')).toBe(false);
  });
});
