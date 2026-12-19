import { addDays } from '@/features/nutrition/domain/dates';

import { streakGoal, weeklyStreak } from '../streak';

// 2026-01-05 is a Monday.
const MON = '2026-01-05';
/** Training days for `n` weeks from `start`, `perWeek` days each (Mon, Tue, Wed…). */
const weeks = (start: string, n: number, perWeek: number) =>
  Array.from({ length: n }, (_, w) => Array.from({ length: perWeek }, (_, d) => addDays(start, w * 7 + d))).flat();

describe('weeklyStreak', () => {
  it('uses the profile goal, clamped, or 2 by default', () => {
    expect([streakGoal(null), streakGoal(0), streakGoal(3), streakGoal(9)]).toEqual([2, 1, 3, 7]);
  });

  it('counts weeks that reach the goal, and days up to the goal only', () => {
    const s = weeklyStreak(weeks(MON, 3, 5), 3, addDays(MON, 21)); // today: Monday of week 4
    expect(s).toMatchObject({ weeks: 3, days: 9, thisWeekDays: 0, thisWeekMet: false });
  });

  it('the current week never breaks the streak, it only adds when reached', () => {
    const days = weeks(MON, 3, 3);
    expect(weeklyStreak(days, 3, addDays(MON, 20)).weeks).toBe(3); // Sunday of week 3: goal reached
    const running = weeklyStreak(days.slice(0, 7), 3, addDays(MON, 20)); // week 3 has 1 day so far
    expect(running).toMatchObject({ weeks: 2, thisWeekDays: 1, thisWeekMet: false, restWeeksUsed: 0 });
  });

  it('a week below the goal uses a saved rest week instead of breaking the streak', () => {
    const days = [...weeks(MON, 2, 3), addDays(MON, 14), ...weeks(addDays(MON, 21), 1, 3)]; // week 3: only 1 day
    const s = weeklyStreak(days, 3, addDays(MON, 28));
    expect(s).toMatchObject({ weeks: 3, restWeeksUsed: 1, restWeeks: 0, days: 10 });
  });

  it('without rest weeks left, a week below the goal starts a new streak', () => {
    const days = [...weeks(MON, 1, 3), ...weeks(addDays(MON, 21), 1, 3)]; // weeks 2 and 3 empty
    const s = weeklyStreak(days, 3, addDays(MON, 28));
    expect(s).toMatchObject({ weeks: 1, bestWeeks: 1, restWeeks: 1 });
  });

  it('earns a rest week every 4 counted weeks, up to 2', () => {
    expect(weeklyStreak(weeks(MON, 4, 2), 2, addDays(MON, 28)).restWeeks).toBe(2);
    expect(weeklyStreak(weeks(MON, 12, 2), 2, addDays(MON, 84)).restWeeks).toBe(2);
  });

  it('keeps the best run', () => {
    const days = [...weeks(MON, 5, 2), ...weeks(addDays(MON, 7 * 9), 1, 2)]; // 5 weeks, 3 empty, 1 week
    const s = weeklyStreak(days, 2, addDays(MON, 7 * 10));
    expect(s.bestWeeks).toBe(5);
    expect(s.weeks).toBe(1);
  });
});
