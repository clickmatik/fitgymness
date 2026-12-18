import {
  canCompleteSet,
  completedSetCount,
  detectFirstMarks,
  detectPersonalRecords,
  estimateOneRepMax,
  sessionVolumeKg,
  setVolumeKg,
} from '../calculations';
import type { HistoricalSet, SetType, WorkoutSession, WorkoutSet } from '../types';

function set(partial: Partial<WorkoutSet> = {}): WorkoutSet {
  return {
    id: 's',
    workoutExerciseId: 'we',
    position: 0,
    setType: 'working',
    weightKg: 100,
    reps: 5,
    durationSeconds: null,
    distanceMeters: null,
    rir: null,
    rpe: null,
    side: null,
    completed: true,
    completedAt: null,
    ...partial,
  };
}

function hist(weightKg: number | null, reps: number | null, setType: SetType = 'working', durationSeconds: number | null = null): HistoricalSet {
  return { sessionId: 'old', exerciseId: 'bench', setType, weightKg, reps, durationSeconds, completedAt: null };
}

describe('volume', () => {
  it('counts completed working/drop/failure sets only', () => {
    expect(setVolumeKg(set())).toBe(500);
    expect(setVolumeKg(set({ setType: 'warmup' }))).toBe(0);
    expect(setVolumeKg(set({ completed: false }))).toBe(0);
    expect(setVolumeKg(set({ setType: 'drop', weightKg: 60, reps: 10 }))).toBe(600);
    expect(setVolumeKg(set({ weightKg: null }))).toBe(0);
  });

  it('sums a session', () => {
    const session: WorkoutSession = {
      id: 'x', name: 'W', status: 'active', startedAt: '', endedAt: null, notes: '', routineId: null,
      exercises: [
        { id: 'a', sessionId: 'x', exerciseId: 'bench', position: 0, notes: '', supersetId: null, sets: [set(), set({ setType: 'warmup', weightKg: 40, reps: 10 }), set({ reps: 3 })] },
        { id: 'b', sessionId: 'x', exerciseId: 'row', position: 1, notes: '', supersetId: null, sets: [set({ weightKg: 50, reps: 10, completed: false })] },
      ],
    };
    expect(sessionVolumeKg(session)).toBe(800);
    expect(completedSetCount(session)).toBe(2);
  });
});

describe('estimateOneRepMax (Epley)', () => {
  it('returns the weight for a single rep', () => {
    expect(estimateOneRepMax(140, 1)).toBe(140);
  });
  it('matches Epley for valid ranges', () => {
    expect(estimateOneRepMax(100, 5)).toBeCloseTo(116.667, 2);
    expect(estimateOneRepMax(100, 10)).toBeCloseTo(133.333, 2);
  });
  it('rejects unreliable or invalid inputs', () => {
    expect(estimateOneRepMax(100, 13)).toBeNull();
    expect(estimateOneRepMax(100, 0)).toBeNull();
    expect(estimateOneRepMax(0, 5)).toBeNull();
    expect(estimateOneRepMax(100, 2.5)).toBeNull();
  });
});

describe('detectPersonalRecords', () => {
  it('sets a baseline (no records) the first time an exercise is logged', () => {
    expect(detectPersonalRecords('bench', 'weight_reps', [set({ weightKg: 200, reps: 1 })], [])).toEqual([]);
  });

  it('detects a heavier weight with a positive delta', () => {
    const r = detectPersonalRecords('bench', 'weight_reps', [set({ weightKg: 105, reps: 3 })], [hist(100, 5)]);
    expect(r.find((x) => x.type === 'max_weight')).toMatchObject({ previousValue: 100, newValue: 105, delta: 5 });
  });

  it('detects more reps at the same weight', () => {
    const r = detectPersonalRecords('bench', 'weight_reps', [set({ weightKg: 100, reps: 7 })], [hist(100, 5), hist(90, 10)]);
    expect(r.find((x) => x.type === 'reps_at_weight')).toMatchObject({ weightKg: 100, previousValue: 5, newValue: 7, delta: 2 });
    expect(r.find((x) => x.type === 'max_weight')).toBeUndefined();
  });

  it('counts heavier past sets when judging reps at a weight', () => {
    // 8 reps at 90 does not beat 10 reps already done at 100.
    const r = detectPersonalRecords('bench', 'weight_reps', [set({ weightKg: 90, reps: 8 })], [hist(100, 10)]);
    expect(r.find((x) => x.type === 'reps_at_weight')).toBeUndefined();
  });

  it('ignores warm-ups and incomplete sets on both sides', () => {
    const current = [set({ weightKg: 150, reps: 5, setType: 'warmup' }), set({ weightKg: 150, reps: 5, completed: false })];
    expect(detectPersonalRecords('bench', 'weight_reps', current, [hist(100, 5)])).toEqual([]);
    // A heavy historical warm-up must not block a real record.
    const r = detectPersonalRecords('bench', 'weight_reps', [set({ weightKg: 105, reps: 5 })], [hist(100, 5), hist(200, 1, 'warmup')]);
    expect(r.some((x) => x.type === 'max_weight')).toBe(true);
  });

  it('does not create false records from lb rounding noise', () => {
    const r = detectPersonalRecords('bench', 'weight_reps', [set({ weightKg: 100.004, reps: 5 })], [hist(100, 5)]);
    expect(r).toEqual([]);
  });

  it('detects an estimated 1RM improvement without a heavier weight', () => {
    // 100x8 (e1RM 126.7) vs previous best 110x3 (e1RM 121)
    const r = detectPersonalRecords('bench', 'weight_reps', [set({ weightKg: 100, reps: 8 })], [hist(110, 3)]);
    expect(r.find((x) => x.type === 'estimated_1rm')?.delta).toBeGreaterThan(0);
  });

  it('returns at most one record of each type', () => {
    const current = [set({ weightKg: 105, reps: 5 }), set({ weightKg: 110, reps: 3 }), set({ weightKg: 100, reps: 9 })];
    const r = detectPersonalRecords('bench', 'weight_reps', current, [hist(100, 5)]);
    const types = r.map((x) => x.type);
    expect(new Set(types).size).toBe(types.length);
    expect(r.find((x) => x.type === 'max_weight')?.newValue).toBe(110);
  });

  it('handles bodyweight reps and duration exercises', () => {
    expect(detectPersonalRecords('bench', 'bodyweight_reps', [set({ weightKg: null, reps: 12 })], [hist(null, 10)])).toEqual([
      expect.objectContaining({ type: 'max_reps', delta: 2 }),
    ]);
    expect(
      detectPersonalRecords('bench', 'duration', [set({ weightKg: null, reps: null, durationSeconds: 90 })], [hist(null, null, 'working', 60)]),
    ).toEqual([expect.objectContaining({ type: 'max_duration', delta: 30 })]);
  });

  it('ignores history of other exercises', () => {
    const other: HistoricalSet = { ...hist(50, 5), exerciseId: 'row' };
    expect(detectPersonalRecords('bench', 'weight_reps', [set()], [other])).toEqual([]);
  });
});

describe('canCompleteSet', () => {
  it('requires the right fields per tracking type', () => {
    expect(canCompleteSet('weight_reps', { weightKg: 0, reps: 5, durationSeconds: null, distanceMeters: null })).toBe(true);
    expect(canCompleteSet('weight_reps', { weightKg: null, reps: 5, durationSeconds: null, distanceMeters: null })).toBe(false);
    expect(canCompleteSet('bodyweight_reps', { weightKg: null, reps: 0, durationSeconds: null, distanceMeters: null })).toBe(false);
    expect(canCompleteSet('duration', { weightKg: null, reps: null, durationSeconds: 30, distanceMeters: null })).toBe(true);
    expect(canCompleteSet('distance_duration', { weightKg: null, reps: null, durationSeconds: null, distanceMeters: 1000 })).toBe(true);
  });
});

describe('detectFirstMarks', () => {
  const s = (weightKg: number | null, reps: number | null, extra: Partial<{ setType: 'working' | 'warmup'; completed: boolean; durationSeconds: number | null }> = {}) => ({
    setType: 'working' as const,
    completed: true,
    weightKg,
    reps,
    durationSeconds: null,
    ...extra,
  });

  it('gives the heaviest counted set when the exercise has no history', () => {
    expect(detectFirstMarks('bench', 'weight_reps', [s(60, 8), s(70, 5), s(90, 1, { setType: 'warmup' }), s(80, 3, { completed: false })], [])).toEqual([
      { exerciseId: 'bench', type: 'max_weight', weightKg: null, previousValue: 0, newValue: 70, delta: 0, firstTime: true },
    ]);
  });

  it('gives nothing when there is counted history (records take over)', () => {
    const history = [{ sessionId: 'old', exerciseId: 'bench', setType: 'working' as const, weightKg: 50, reps: 5, durationSeconds: null, completedAt: null }];
    expect(detectFirstMarks('bench', 'weight_reps', [s(70, 5)], history)).toEqual([]);
  });

  it('a warm-up-only history still counts as first time', () => {
    const history = [{ sessionId: 'old', exerciseId: 'bench', setType: 'warmup' as const, weightKg: 40, reps: 10, durationSeconds: null, completedAt: null }];
    expect(detectFirstMarks('bench', 'weight_reps', [s(70, 5)], history)).toHaveLength(1);
  });

  it('covers bodyweight and duration; none for distance or empty sessions', () => {
    expect(detectFirstMarks('push', 'bodyweight_reps', [s(null, 12), s(null, 15)], []).map((r) => [r.type, r.newValue])).toEqual([['max_reps', 15]]);
    expect(detectFirstMarks('plank', 'duration', [s(null, null, { durationSeconds: 45 })], []).map((r) => [r.type, r.newValue])).toEqual([['max_duration', 45]]);
    expect(detectFirstMarks('run', 'distance_duration', [s(null, null, { durationSeconds: 900 })], [])).toEqual([]);
    expect(detectFirstMarks('bench', 'weight_reps', [s(70, 5, { completed: false })], [])).toEqual([]);
  });
});
