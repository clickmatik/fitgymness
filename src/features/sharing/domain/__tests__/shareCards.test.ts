import { shareFileName, weekShareStats, workoutShareStats } from '../shareCards';
import type { WeekSummary } from '@/features/wellbeing/domain/weekSummary';

const summary = (over: Partial<WeekSummary> = {}): WeekSummary =>
  ({
    weekStart: '2026-12-14',
    weekEnd: '2026-12-20',
    daysSoFar: 7,
    workouts: { count: 3, sets: 42, minutes: 150 },
    nutrition: { daysLogged: 5 },
    water: { daysLogged: 2, averageMl: 1500, daysAtGoal: null },
    habits: { active: 2, done: 6, planned: 8, extra: 1 },
    sleep: { nights: 0 },
    empty: false,
    ...over,
  }) as unknown as WeekSummary;

describe('share cards', () => {
  it('week card: training and consistency only, at most 4, zeros left out', () => {
    expect(weekShareStats(summary(), null)).toEqual([
      { key: 'workouts', value: 3 },
      { key: 'minutes', value: 150 },
      { key: 'sets', value: 42 },
      { key: 'habits', value: 7 },
    ]);
    const quiet = weekShareStats(summary({ workouts: { count: 0, sets: 0, minutes: 0 } }), { days: 5 } as never);
    expect(quiet).toEqual([
      { key: 'habits', value: 7 },
      { key: 'streakDays', value: 5 },
    ]);
  });

  it('workout card leaves out unknown values', () => {
    expect(workoutShareStats({ durationSeconds: null, sets: 5, volumeKg: 0, records: 2, xp: 35 }).map((s) => s.key)).toEqual(['sets', 'records', 'xp']);
  });

  it('file names never carry personal data', () => {
    expect(shareFileName('week', '2026-12-14')).toBe('fitgymness-week-2026-12-14.png');
    expect(shareFileName('workout', 'Borja')).toBe('fitgymness-workout-today.png');
  });
});
