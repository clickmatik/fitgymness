import { nutritionTrend, trendRange } from '../trend';

const e = (date: string, kcal: number | null, proteinG: number | null = 10, carbsG: number | null = 20, fatG: number | null = 5) => ({ date, kcal, proteinG, carbsG, fatG });

describe('nutritionTrend', () => {
  const today = '2026-12-24';

  it('covers the days up to yesterday', () => {
    expect(trendRange(today, 7)).toEqual({ from: '2026-12-17', to: '2026-12-23' });
    const t = nutritionTrend([], today, 7, null);
    expect(t.days).toHaveLength(7);
    expect(t.days[0]?.date).toBe('2026-12-17');
    expect(t.loggedDays).toBe(0);
    expect(t.averages).toBeNull();
    expect(t.split).toBeNull();
    expect(t.nearGoalDays).toBeNull();
  });

  it('averages logged days only and never counts empty days as 0', () => {
    const t = nutritionTrend([e('2026-12-20', 1000), e('2026-12-20', 1000), e('2026-12-22', 1800), e(today, 5000), e('2026-12-01', 9000)], today, 7, null);
    expect(t.loggedDays).toBe(2);
    expect(t.averages).toEqual({ kcal: 1900, proteinG: 15, carbsG: 30, fatG: 8 });
    expect(t.days.find((d) => d.date === '2026-12-21')).toEqual({ date: '2026-12-21', entries: 0, kcal: null, kcalComplete: true });
    expect(t.days.find((d) => d.date === '2026-12-20')?.kcal).toBe(2000);
  });

  it('flags missing values and counts days near the goal (±10 %) only when complete', () => {
    const t = nutritionTrend([e('2026-12-18', 2100), e('2026-12-19', 2300), e('2026-12-20', 1950, null), e('2026-12-21', 1500), e('2026-12-21', null)], today, 7, 2000);
    expect(t.incomplete.kcal).toBe(true);
    expect(t.incomplete.proteinG).toBe(true);
    expect(t.incomplete.fatG).toBe(false);
    // 2100 ✓, 2300 ✗, 1950 ✓ (protein missing does not matter), 1500 + missing kcal → not counted
    expect(t.nearGoalDays).toBe(2);
    expect(t.split).toBeNull();
    expect(t.days.find((d) => d.date === '2026-12-21')?.kcalComplete).toBe(false);
  });

  it('gives the energy split of the average macros', () => {
    const t = nutritionTrend([e('2026-12-23', 500, 25, 50, 20)], today, 7, null);
    // 100 + 200 + 180 = 480 kcal from macros
    expect(t.split).toEqual({ protein: 21, carbs: 42, fat: 38 });
  });
});
