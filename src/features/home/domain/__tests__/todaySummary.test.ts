import { goalTile, todaySummary } from '../todaySummary';

describe('goalTile', () => {
  it('shows progress only against a real target', () => {
    expect(goalTile(500, 2000)).toEqual({ value: 500, target: 2000, fraction: 0.25, reached: false });
    expect(goalTile(500, null)).toEqual({ value: 500, target: null, fraction: null, reached: false });
    expect(goalTile(500, 0).fraction).toBeNull();
    expect(goalTile(500, Number.NaN).target).toBeNull();
  });

  it('caps the fraction at 1 and marks the goal reached', () => {
    expect(goalTile(2600, 2000)).toMatchObject({ fraction: 1, reached: true });
    expect(goalTile(2000, 2000).reached).toBe(true);
  });

  it('treats negative or invalid values as nothing logged', () => {
    expect(goalTile(-3, 10).value).toBe(0);
    expect(goalTile(Number.NaN, 10)).toMatchObject({ value: 0, fraction: 0 });
  });
});

describe('todaySummary', () => {
  const base = { kcal: 1200, kcalTarget: 2400, waterMl: 2000, waterGoalMl: 2000, sessionsThisWeek: 2, weeklyDays: 4, habitsDone: 1, habitsDue: 3 };

  it('builds one tile per goal and counts the goals reached', () => {
    const s = todaySummary(base);
    expect(s.energy?.fraction).toBe(0.5);
    expect(s.water.reached).toBe(true);
    expect(s.training.fraction).toBe(0.5);
    expect(s.habits?.fraction).toBeCloseTo(1 / 3);
    expect(s.goalsReached).toBe(1);
    expect(s.goalsWithTarget).toBe(4);
  });

  it('hides energy in wellbeing mode and habits when none are due', () => {
    const s = todaySummary({ ...base, kcal: null, habitsDue: 0 });
    expect(s.energy).toBeNull();
    expect(s.habits).toBeNull();
    expect(s.goalsWithTarget).toBe(2);
  });

  it('does not count tiles without a target as goals', () => {
    const s = todaySummary({ ...base, kcalTarget: null, waterGoalMl: null, weeklyDays: null });
    expect(s.goalsWithTarget).toBe(1);
    expect(s.energy).toMatchObject({ value: 1200, fraction: null });
  });
});
