import { computeMuscleMap, daysSince, heatLevel, type ExerciseMuscles } from '../muscleMap';
import type { StatsSession, StatsSet } from '../stats';

// Local times (no Z) so week boundaries are the device's, as in the app.
const NOW = new Date(2026, 11, 16, 18, 0); // Wednesday 16 Dec 2026
const at = (m: number, d: number, h = 10) => new Date(2026, m, d, h).toISOString();

const catalog: Record<string, ExerciseMuscles> = {
  bench: { primary: ['chest'], secondary: ['triceps', 'shoulders'] },
  dip: { primary: ['chest', 'triceps'], secondary: ['triceps', 'shoulders'] },
  row: { primary: ['back'], secondary: ['biceps'] },
  burpee: { primary: ['full_body'], secondary: [] },
};
const musclesOf = (id: string) => catalog[id] ?? null;
const session = (id: string, startedAt: string): StatsSession => ({ id, startedAt, endedAt: null });
const set = (sessionId: string, exerciseId: string, p: Partial<StatsSet> = {}): StatsSet => ({
  sessionId, exerciseId, setType: 'working', weightKg: 50, reps: 8, completed: true, ...p,
});

const sessions = [
  session('old', at(9, 1)), // 1 Oct: before the 4 weeks
  session('a', at(10, 24)), // Tue 24 Nov: week 1 (Mon 23 Nov)
  session('b', at(11, 14)), // Mon 14 Dec: week 4
  session('c', at(11, 16, 8)), // Wed 16 Dec morning: week 4
  session('future', at(11, 20)), // after now: ignored
];
const sets = [
  set('old', 'row'),
  set('a', 'bench'),
  set('a', 'bench'),
  set('a', 'bench', { setType: 'warmup' }), // warm-up: not counted
  set('a', 'bench', { completed: false }), // not done: not counted
  set('b', 'dip'),
  set('b', 'row', { setType: 'drop' }),
  set('c', 'bench', { setType: 'failure' }),
  set('c', 'mystery'), // unknown exercise
  set('future', 'bench'),
];

describe('computeMuscleMap', () => {
  const map = computeMuscleMap({ sessions, sets, musclesOf, weeks: 4, includeSecondary: false, now: NOW });

  it('has one Monday-based column per week, oldest first', () => {
    expect(map.weeks).toEqual(['2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14']);
  });

  it('counts primary sets per week; warm-ups, unfinished and future sets do not count', () => {
    const chest = map.rows.find((r) => r.muscle === 'chest');
    expect(chest?.cells.map((c) => c.value)).toEqual([2, 0, 0, 2]);
    expect(chest?.total).toBe(4);
    expect(chest?.lastDate).toBe('2026-12-16');
    const triceps = map.rows.find((r) => r.muscle === 'triceps');
    // dip lists triceps as primary and secondary: counted once, as primary.
    expect(triceps?.cells.map((c) => c.direct)).toEqual([0, 0, 0, 1]);
    expect(triceps?.cells[0]).toEqual({ direct: 0, secondary: 2, value: 0 });
  });

  it('keeps the last date from before the period', () => {
    const back = map.rows.find((r) => r.muscle === 'back');
    expect(back?.lastDate).toBe('2026-12-14');
    expect(map.rows.find((r) => r.muscle === 'calves')).toMatchObject({ total: 0, lastDate: null });
  });

  it('lists every muscle in a fixed order and hides full body / cardio when never trained', () => {
    expect(map.rows[0]?.muscle).toBe('chest');
    expect(map.rows.some((r) => r.muscle === 'full_body' || r.muscle === 'cardio')).toBe(false);
    const withBurpee = computeMuscleMap({ sessions, sets: [set('a', 'burpee')], musclesOf, weeks: 4, includeSecondary: false, now: NOW });
    expect(withBurpee.rows.some((r) => r.muscle === 'full_body')).toBe(true);
  });

  it('reports the maximum cell and unknown sets in the period', () => {
    expect(map.max).toBe(2);
    expect(map.unknownSets).toBe(1);
  });

  it('adds half a set for secondary muscles when asked', () => {
    const withSecondary = computeMuscleMap({ sessions, sets, musclesOf, weeks: 4, includeSecondary: true, now: NOW });
    const shoulders = withSecondary.rows.find((r) => r.muscle === 'shoulders');
    expect(shoulders?.cells.map((c) => c.value)).toEqual([1, 0, 0, 1]); // 2 bench ½ | dip ½ + bench ½
    expect(shoulders?.total).toBe(2);
    expect(shoulders?.lastDate).toBe('2026-12-16');
    const biceps = withSecondary.rows.find((r) => r.muscle === 'biceps');
    expect(biceps?.cells.map((c) => c.value)).toEqual([0, 0, 0, 0.5]);
    expect(biceps?.lastDate).toBe('2026-12-14');
    // Without secondaries a muscle trained only as secondary has no last date.
    expect(map.rows.find((r) => r.muscle === 'biceps')?.lastDate).toBeNull();
  });

  it('supports longer periods', () => {
    const twelve = computeMuscleMap({ sessions, sets, musclesOf, weeks: 12, includeSecondary: false, now: NOW });
    expect(twelve.weeks).toHaveLength(12);
    expect(twelve.weeks[0]).toBe('2026-09-28');
    expect(twelve.rows.find((r) => r.muscle === 'back')?.total).toBe(2);
  });
});

describe('heatLevel', () => {
  it('maps a value to a step relative to the maximum', () => {
    expect(heatLevel(0, 10)).toBe(0);
    expect(heatLevel(1, 0)).toBe(0);
    expect(heatLevel(2, 10)).toBe(1);
    expect(heatLevel(2.5, 10)).toBe(1);
    expect(heatLevel(5, 10)).toBe(2);
    expect(heatLevel(7, 10)).toBe(3);
    expect(heatLevel(10, 10)).toBe(4);
  });
});

describe('daysSince', () => {
  it('counts calendar days', () => {
    expect(daysSince('2026-12-16', '2026-12-16')).toBe(0);
    expect(daysSince('2026-10-24', '2026-10-26')).toBe(2);
    expect(daysSince('2026-11-30', '2026-12-16')).toBe(16);
  });
});
