import type { Habit } from '@/features/habits/domain/habits';
import type { SleepLog } from '@/features/sleep/domain/sleep';

import { weekSummary, type WeekSummaryInput } from '../weekSummary';

// Week of Monday 2026-12-14 … Sunday 2026-12-20.
const habit = (over: Partial<Habit>): Habit => ({ id: 'h', name: 'H', icon: 'walk-outline', weekdays: 127, paused: false, position: 0, ...over });
const night = (date: string, bed: number, wake: number, quality: SleepLog['quality'] = null): SleepLog => ({ id: date, date, bedMinutes: bed, wakeMinutes: wake, quality, updatedAt: 'x' });

const base: WeekSummaryInput = {
  weekStart: '2026-12-14',
  today: '2026-12-16',
  sessions: [],
  sets: [],
  diaryDays: [],
  water: {},
  waterGoalMl: null,
  habits: [],
  habitDone: new Map(),
  sleep: [],
};

describe('weekSummary', () => {
  it('reports an empty week without inventing anything', () => {
    expect(weekSummary(base)).toEqual({
      weekStart: '2026-12-14',
      weekEnd: '2026-12-20',
      daysSoFar: 3,
      workouts: { count: 0, sets: 0, minutes: 0 },
      nutrition: { daysLogged: 0 },
      water: { daysLogged: 0, averageMl: null, daysAtGoal: null },
      habits: { active: 0, done: 0, planned: 0, extra: 0 },
      sleep: { nights: 0, averageMinutes: null, averageQuality: null },
      empty: true,
    });
    expect(weekSummary({ ...base, today: '2026-12-25' }).daysSoFar).toBe(7);
    expect(weekSummary({ ...base, today: '2026-12-01' }).daysSoFar).toBe(0);
    // A past week counts every due day; a future one none.
    const daily = { ...base, habits: [habit({ id: 'd' })] };
    expect(weekSummary({ ...daily, today: '2026-12-25' }).habits.planned).toBe(7);
    expect(weekSummary({ ...daily, today: '2026-12-01' }).habits.planned).toBe(0);
  });

  it('adds up what was logged in the week only', () => {
    const s = weekSummary({
      ...base,
      sessions: [
        { id: 'a', startedAt: '2026-12-14T18:00:00.000Z', endedAt: '2026-12-14T19:00:00.000Z' },
        { id: 'b', startedAt: '2026-12-16T12:00:00.000Z', endedAt: null }, // no end time: not counted in minutes
        { id: 'old', startedAt: '2026-12-10T12:00:00.000Z', endedAt: '2026-12-10T13:00:00.000Z' }, // previous week
      ],
      sets: [
        { sessionId: 'a', exerciseId: 'x', setType: 'working', weightKg: 50, reps: 5, completed: true },
        { sessionId: 'a', exerciseId: 'x', setType: 'warmup', weightKg: 20, reps: 5, completed: true },
        { sessionId: 'b', exerciseId: 'x', setType: 'drop', weightKg: 30, reps: 8, completed: true },
        { sessionId: 'b', exerciseId: 'x', setType: 'working', weightKg: 30, reps: 8, completed: false },
        { sessionId: 'other', exerciseId: 'x', setType: 'working', weightKg: 30, reps: 8, completed: true },
      ],
      diaryDays: ['2026-12-14', '2026-12-15', '2026-12-13'],
      water: { '2026-12-14': 2000, '2026-12-15': 1000, '2026-12-21': 3000 },
      waterGoalMl: 1500,
      habits: [habit({ id: 'mwf', weekdays: 0b0010101 }), habit({ id: 'p', paused: true })],
      habitDone: new Map([
        ['mwf', new Set(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-13'])],
        ['p', new Set(['2026-12-15'])],
      ]),
      sleep: [night('2026-12-15', 1410, 420, 4), night('2026-12-16', 0, 360), night('2026-12-12', 0, 600, 1)],
    });
    expect(s.workouts).toEqual({ count: 2, sets: 2, minutes: 60 });
    expect(s.nutrition).toEqual({ daysLogged: 2 });
    expect(s.water).toEqual({ daysLogged: 2, averageMl: 1500, daysAtGoal: 1 });
    // mwf: due so far (today Wed) Mon + Wed = 2, both done; Tue 15 extra; Sun 13 is last week.
    // paused: nothing planned, its check counts as extra.
    expect(s.habits).toEqual({ active: 1, done: 2, planned: 2, extra: 2 });
    expect(s.sleep).toEqual({ nights: 2, averageMinutes: 405, averageQuality: 4 });
    expect(s.empty).toBe(false);
  });
});
