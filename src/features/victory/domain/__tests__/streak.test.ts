import { addDays } from '@/features/nutrition/domain/dates';

import { allowedRest, dayStreak, endPause, pausedDays, startPause, streakGoal, streakRuns } from '../streak';

const D0 = '2026-01-05';
const day = (n: number) => addDays(D0, n);

describe('dayStreak', () => {
  it('goal from the profile (3 by default) and the rest it allows', () => {
    expect([streakGoal(null), streakGoal(0), streakGoal(9)]).toEqual([3, 1, 7]);
    expect([1, 2, 3, 4, 5, 6, 7].map(allowedRest)).toEqual([6, 3, 2, 1, 1, 1, 0]);
  });

  it('no workouts, no streak', () => {
    expect(dayStreak([], 3, D0)).toMatchObject({ days: 0, trainedDays: 0, restLeft: 0 });
  });

  it('rest days inside the allowance count as streak days', () => {
    // Goal 3: Mon, Thu, Sat (2 and 1 rest days between) → today Sat: 6 days, 3 trained.
    const s = dayStreak([day(0), day(3), day(5)], 3, day(5));
    expect(s).toMatchObject({ days: 6, trainedDays: 3, trainedToday: true, restLeft: 3 }); // 2 free + 1 saved
  });

  it('today never breaks it: the streak runs through yesterday while today is open', () => {
    const s = dayStreak([day(0), day(1)], 3, day(3)); // rested day 2, today day 3 not trained yet
    expect(s).toMatchObject({ days: 3, trainedToday: false, restLeft: 2 });
  });

  it('a longer break uses saved rest days, then a new streak starts', () => {
    // Gap of 3 rest days with goal 3 (2 free): uses the 1 saved day.
    expect(dayStreak([day(0), day(4)], 3, day(4))).toMatchObject({ days: 5, savedRest: 0 });
    // Gap of 4 rest days: not enough → new streak from day 5.
    expect(dayStreak([day(0), day(5)], 3, day(5))).toMatchObject({ days: 1, trainedDays: 1, bestDays: 1 });
  });

  it('ends when the rest so far goes beyond what is left, keeping the best', () => {
    const s = dayStreak([day(0), day(1), day(2)], 3, day(7)); // rested days 3–6 (4 days) > 2 + 1
    expect(s).toMatchObject({ days: 0, bestDays: 3 });
  });

  it('earns a saved rest day every 7 training days, up to 3', () => {
    const daily = Array.from({ length: 30 }, (_, i) => day(i));
    expect(dayStreak(daily.slice(0, 7), 3, day(6)).savedRest).toBe(2);
    expect(dayStreak(daily, 3, day(29))).toMatchObject({ savedRest: 3, days: 30 });
  });

  it('training twice a day counts once', () => {
    expect(dayStreak([day(0), day(0)], 3, day(0))).toMatchObject({ days: 1, trainedDays: 1 });
  });

  it('pause days neither count as rest nor add days', () => {
    // Goal 3 (2 free rest): trained day 0, paused days 1–10, trained day 12 → only 1 real rest day.
    const pauses = [{ start: day(1), end: day(10) }];
    const s = dayStreak([day(0), day(12)], 3, day(12), pauses);
    expect(s).toMatchObject({ days: 3, trainedDays: 2, paused: false });
    expect(dayStreak([day(0), day(12)], 3, day(12)).days).toBe(1); // without the pause it restarted
  });

  it('an open pause keeps the streak alive today', () => {
    const s = dayStreak([day(0), day(1)], 3, day(20), [{ start: day(2), end: null }]);
    expect(s).toMatchObject({ days: 2, paused: true });
  });

  it('pausedDays counts each day once, inclusive', () => {
    expect(pausedDays([{ start: day(2), end: day(4) }, { start: day(3), end: day(5) }], day(0), day(10), day(10))).toBe(4);
    expect(pausedDays([], day(0), day(10), day(10))).toBe(0);
  });

  it('streakRuns agrees with dayStreak on the current run', () => {
    const days = [day(0), day(3), day(5)];
    const runs = streakRuns(days, 3, day(6));
    expect(runs).toEqual([{ start: day(0), end: day(5) }]);
  });
});

describe('pauses', () => {
  it('start once, end yesterday, or vanish when started today', () => {
    const open = startPause([], day(3));
    expect(open).toEqual([{ start: day(3), end: null }]);
    expect(startPause(open, day(4))).toEqual(open);
    expect(endPause(open, day(6))).toEqual([{ start: day(3), end: day(5) }]);
    expect(endPause(open, day(3))).toEqual([]);
  });
});
