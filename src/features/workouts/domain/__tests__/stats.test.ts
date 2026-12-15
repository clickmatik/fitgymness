import { computeStats, MAX_WEEKS, periodStart, type StatsSession, type StatsSet } from '../stats';
import type { MuscleGroup } from '@/features/exercises/domain/types';

// Local times (no Z) so week boundaries are the device's, as in the app.
const NOW = new Date(2026, 11, 16, 18, 0); // Wednesday 16 Dec 2026
const at = (y: number, m: number, d: number, h = 10) => new Date(y, m, d, h).toISOString();

const muscles: Record<string, MuscleGroup[]> = {
  bench: ['chest'],
  row: ['back'],
  lunge: ['quads', 'glutes'],
};
const primaryMusclesOf = (id: string) => muscles[id] ?? null;

const session = (id: string, startedAt: string, minutes: number | null = 60): StatsSession => ({
  id,
  startedAt,
  endedAt: minutes == null ? null : new Date(Date.parse(startedAt) + minutes * 60_000).toISOString(),
});
const set = (sessionId: string, exerciseId: string, p: Partial<StatsSet> = {}): StatsSet => ({
  sessionId, exerciseId, setType: 'working', weightKg: 100, reps: 5, completed: true, ...p,
});

describe('periodStart', () => {
  it('starts on the Monday of the first week of the period, local time', () => {
    expect(periodStart('4w', NOW)).toEqual(new Date(2026, 10, 23)); // Mon 23 Nov
    expect(periodStart('12w', NOW)).toEqual(new Date(2026, 8, 28)); // Mon 28 Sep
    expect(periodStart('all', NOW)).toBeNull();
  });
});

describe('computeStats', () => {
  const sessions = [
    session('old', at(2026, 9, 1)), // 1 Oct: outside 4 weeks, inside 12
    session('a', at(2026, 10, 24), 45), // Tue 24 Nov
    session('b', at(2026, 10, 26), null), // Thu 26 Nov, never ended
    session('c', at(2026, 11, 14), 75), // Mon 14 Dec
    session('future', at(2026, 11, 20)), // after now: ignored
  ];
  const sets = [
    set('old', 'bench'),
    set('a', 'bench', { weightKg: 80, reps: 10 }),
    set('a', 'bench', { setType: 'warmup', weightKg: 40, reps: 10 }), // warm-up: not counted
    set('a', 'row', { completed: false }), // not done: not counted
    set('b', 'lunge', { weightKg: 20, reps: 12 }),
    set('c', 'row', { setType: 'drop', weightKg: 50, reps: 8 }),
    set('c', 'mystery', { weightKg: null, reps: 30 }),
  ];

  it('totals, durations and weekly consistency over the last 4 weeks', () => {
    const s = computeStats({ sessions, sets, primaryMusclesOf, period: '4w', now: NOW });
    expect(s).toMatchObject({ workouts: 3, sets: 4, volumeKg: 800 + 240 + 400, totalSeconds: (45 + 75) * 60, averageSeconds: 60 * 60, activeWeeks: 2, totalWeeks: 4, unknownMuscleSets: 1 });
    expect(s.weeks.map((w) => [w.weekStart, w.workouts, w.sets, w.volumeKg])).toEqual([
      ['2026-11-23', 2, 2, 1040],
      ['2026-11-30', 0, 0, 0],
      ['2026-12-07', 0, 0, 0],
      ['2026-12-14', 1, 2, 400],
    ]);
    // A lunge set counts for both of its primary muscles.
    expect(s.muscles).toEqual([
      { muscle: 'back', sets: 1 },
      { muscle: 'chest', sets: 1 },
      { muscle: 'glutes', sets: 1 },
      { muscle: 'quads', sets: 1 },
    ]);
  });

  it('includes older workouts in longer periods and all time starts at the first workout', () => {
    expect(computeStats({ sessions, sets, primaryMusclesOf, period: '12w', now: NOW })).toMatchObject({ workouts: 4, totalWeeks: 12, activeWeeks: 3 });
    const all = computeStats({ sessions, sets, primaryMusclesOf, period: 'all', now: NOW });
    expect(all.workouts).toBe(4);
    expect(all.weeks[0]?.weekStart).toBe('2026-09-28');
    expect(all.muscles[0]).toEqual({ muscle: 'chest', sets: 2 });
  });

  it('is empty and honest with no data', () => {
    const s = computeStats({ sessions: [], sets: [], primaryMusclesOf, period: 'all', now: NOW });
    expect(s).toEqual({ workouts: 0, sets: 0, volumeKg: 0, totalSeconds: 0, averageSeconds: null, activeWeeks: 0, totalWeeks: 0, weeks: [], muscles: [], unknownMuscleSets: 0 });
    expect(computeStats({ sessions: [], sets: [], primaryMusclesOf, period: '4w', now: NOW }).weeks).toHaveLength(4);
  });

  it('caps the weekly chart but not the totals', () => {
    const many = Array.from({ length: 40 }, (_, i) => session(`s${i}`, new Date(2026, 11, 14 - 7 * i, 10).toISOString()));
    const s = computeStats({ sessions: many, sets: [], primaryMusclesOf, period: 'all', now: NOW });
    expect(s.workouts).toBe(40);
    expect(s.totalWeeks).toBe(40);
    expect(s.weeks).toHaveLength(MAX_WEEKS);
    expect(s.weeks[MAX_WEEKS - 1]?.weekStart).toBe('2026-12-14');
  });
});
