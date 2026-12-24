import { repeatPlan } from '../repeat';
import type { SetType, WorkoutExercise, WorkoutSet } from '../types';

const set = (id: string, position: number, completed: boolean, setType: SetType = 'working', weightKg = 50): WorkoutSet => ({
  id, workoutExerciseId: 'x', position, setType, weightKg, reps: 8, durationSeconds: null, distanceMeters: null, rir: 2, rpe: null, side: null, completed, completedAt: completed ? '2026-12-20T10:00:00Z' : null,
});
const wex = (id: string, position: number, sets: WorkoutSet[], supersetId: string | null = null): WorkoutExercise => ({ id, sessionId: 's', exerciseId: `ex-${id}`, position, notes: '', supersetId, sets });

describe('repeatPlan', () => {
  it('copies only completed sets, in order, without RIR or done marks', () => {
    const plan = repeatPlan({
      exercises: [
        wex('b', 1, [set('b2', 1, true, 'working', 60), set('b1', 0, true, 'warmup', 20), set('b3', 2, false)]),
        wex('a', 0, [set('a1', 0, true)]),
        wex('c', 2, [set('c1', 0, false)]),
      ],
    });
    expect(plan.map((e) => e.exerciseId)).toEqual(['ex-a', 'ex-b']);
    expect(plan[1]?.sets).toEqual([
      { setType: 'warmup', weightKg: 20, reps: 8, durationSeconds: null, distanceMeters: null, side: null },
      { setType: 'working', weightKg: 60, reps: 8, durationSeconds: null, distanceMeters: null, side: null },
    ]);
  });

  it('keeps supersets only when both exercises are repeated', () => {
    const plan = repeatPlan({
      exercises: [wex('a', 0, [set('a1', 0, true)], 'ss1'), wex('b', 1, [set('b1', 0, true)], 'ss1'), wex('c', 2, [set('c1', 0, true)], 'ss2'), wex('d', 3, [set('d1', 0, false)], 'ss2')],
    });
    expect(plan.map((e) => e.supersetId)).toEqual(['ss1', 'ss1', null]);
  });

  it('is empty when nothing was completed', () => {
    expect(repeatPlan({ exercises: [wex('a', 0, [set('a1', 0, false)])] })).toEqual([]);
  });
});
