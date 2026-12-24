import { countByDay, monthBounds, monthGrid, monthSummary, sameMonth, shiftMonth } from '../calendar';

describe('workout calendar', () => {
  it('builds a Monday-first grid', () => {
    // December 2026 starts on a Tuesday and has 31 days.
    const rows = monthGrid({ year: 2026, month: 11 });
    expect(rows[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(rows).toHaveLength(5);
    expect(rows[4]).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null, null]);
    // February 2027 starts on a Monday: no leading padding.
    expect(monthGrid({ year: 2027, month: 1 })[0]?.[0]).toBe('2027-02-01');
  });

  it('moves between months across years', () => {
    expect(shiftMonth({ year: 2026, month: 11 }, 1)).toEqual({ year: 2027, month: 0 });
    expect(shiftMonth({ year: 2027, month: 0 }, -1)).toEqual({ year: 2026, month: 11 });
    expect(sameMonth({ year: 2026, month: 11 }, { year: 2026, month: 11 })).toBe(true);
  });

  it('gives local month bounds', () => {
    const { fromIso, toIso } = monthBounds({ year: 2026, month: 11 });
    expect(new Date(fromIso).getDate()).toBe(1);
    expect(new Date(toIso).getMonth()).toBe(0);
  });

  it('counts workouts per day and sums the month', () => {
    const at = (d: number, h: number) => new Date(2026, 11, d, h).toISOString();
    const sessions = [
      { startedAt: at(3, 9), endedAt: at(3, 10), setCount: 12 },
      { startedAt: at(3, 18), endedAt: null, setCount: 4 },
      { startedAt: at(5, 9), endedAt: new Date(2026, 11, 5, 9, 45).toISOString(), setCount: 10 },
    ];
    expect(countByDay(sessions).get('2026-12-03')).toBe(2);
    expect(monthSummary(sessions)).toEqual({ workouts: 3, activeDays: 2, sets: 26, totalSeconds: 3600 + 2700 });
  });
});
