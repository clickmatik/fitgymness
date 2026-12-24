import { canShorten, SET_WORK_SECONDS, shortenPlan, WARMUP_SET_SECONDS } from '../shorten';
import type { SetType, WorkoutExercise, WorkoutSet } from '../types';

function set(id: string, completed = false, setType: SetType = 'working'): WorkoutSet {
  return { id, workoutExerciseId: 'x', position: 0, setType, weightKg: 50, reps: 8, durationSeconds: null, distanceMeters: null, rir: null, rpe: null, side: null, completed, completedAt: null };
}
function wex(id: string, sets: WorkoutSet[]): Pick<WorkoutExercise, 'id' | 'exerciseId' | 'sets'> {
  return { id, exerciseId: `ex-${id}`, sets };
}
const rest = () => 75; // 45 + 75 = 2 min per working set

describe('shortenPlan', () => {
  const a = wex('a', [set('a1'), set('a2'), set('a3')]);
  const b = wex('b', [set('b1'), set('b2'), set('b3')]);
  const c = wex('c', [set('c1'), set('c2')]);

  it('keeps everything when it already fits', () => {
    const p = shortenPlan([a, b, c], 30, rest);
    expect(p.minutesBefore).toBe(16);
    expect(p.minutesAfter).toBe(16);
    expect(p.removeSetIds).toEqual([]);
    expect(p.changes).toEqual([]);
  });

  it('keeps one set per exercise first, then adds sets back in order', () => {
    const p = shortenPlan([a, b, c], 10, rest);
    // 5 sets of 2 min: round 1 → a1 b1 c1, round 2 → a2 b2
    expect(p.removeSetIds.sort()).toEqual(['a3', 'b3', 'c2']);
    expect(p.minutesAfter).toBe(10);
    expect(p.changes).toEqual([
      { workoutExerciseId: 'a', exerciseId: 'ex-a', before: 3, after: 2 },
      { workoutExerciseId: 'b', exerciseId: 'ex-b', before: 3, after: 2 },
      { workoutExerciseId: 'c', exerciseId: 'ex-c', before: 2, after: 1 },
    ]);
    expect(p.removeExerciseIds).toEqual([]);
  });

  it('drops whole exercises at the end when there is no time even for one set each', () => {
    const p = shortenPlan([a, b, c], 4, rest);
    expect(p.removeSetIds.sort()).toEqual(['a2', 'a3', 'b2', 'b3', 'c1', 'c2']);
    expect(p.removeExerciseIds).toEqual(['c']);
  });

  it('never touches completed sets and keeps an exercise that has some', () => {
    const half = wex('h', [set('h1', true), set('h2'), set('h3')]);
    const p = shortenPlan([half, c], 2, rest);
    expect(p.removeSetIds.sort()).toEqual(['c1', 'c2', 'h3']);
    expect(p.removeExerciseIds).toEqual(['c']);
    expect(p.changes[0]).toEqual({ workoutExerciseId: 'h', exerciseId: 'ex-h', before: 2, after: 1 });
  });

  it('keeps warm-ups together with the first working set', () => {
    const w = wex('w', [set('w0', false, 'warmup'), set('w1'), set('w2')]);
    const fits = (SET_WORK_SECONDS + 75 + WARMUP_SET_SECONDS) / 60; // 3 min
    const p = shortenPlan([w], fits, rest);
    expect(p.removeSetIds).toEqual(['w2']);
    const none = shortenPlan([w], 2, rest);
    expect(none.removeSetIds.sort()).toEqual(['w0', 'w1', 'w2']);
  });

  it('uses each exercise rest', () => {
    const p = shortenPlan([a, b], 6, (id) => (id === 'ex-a' ? 15 : 255)); // a: 1 min/set, b: 5 min/set
    // round 1: a1 (1) + b1 (5) = 6; round 2: nothing fits
    expect(p.removeSetIds.sort()).toEqual(['a2', 'a3', 'b2', 'b3']);
  });

  it('canShorten needs a pending set', () => {
    expect(canShorten([wex('d', [set('d1', true)])])).toBe(false);
    expect(canShorten([a])).toBe(true);
  });
});
