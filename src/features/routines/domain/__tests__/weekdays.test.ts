import {
  ALL_WEEKDAYS,
  buildWeekPlan,
  hasWeekday,
  normalizeWeekdays,
  pendingToday,
  toggleWeekday,
  weekdayIndex,
  weekdaysOf,
} from '../weekdays';

// Local times (no Z) so day boundaries are the device's, as in the app.
const NOW = new Date(2026, 11, 16, 18, 0); // Wednesday 16 Dec 2026
const at = (d: number, h = 10) => new Date(2026, 11, d, h).toISOString();

describe('weekday mask helpers', () => {
  it('normalizes invalid values to 0', () => {
    expect(normalizeWeekdays(21)).toBe(21);
    expect(normalizeWeekdays(ALL_WEEKDAYS)).toBe(127);
    expect(normalizeWeekdays(128)).toBe(0);
    expect(normalizeWeekdays(-1)).toBe(0);
    expect(normalizeWeekdays(1.5)).toBe(0);
    expect(normalizeWeekdays(null)).toBe(0);
    expect(normalizeWeekdays('5')).toBe(5);
  });

  it('maps Monday to 0 and Sunday to 6', () => {
    expect(weekdayIndex(new Date(2026, 11, 14))).toBe(0); // Monday
    expect(weekdayIndex(new Date(2026, 11, 20))).toBe(6); // Sunday
  });

  it('toggles and lists days', () => {
    let mask = 0;
    mask = toggleWeekday(mask, 0);
    mask = toggleWeekday(mask, 2);
    mask = toggleWeekday(mask, 4);
    expect(mask).toBe(0b0010101);
    expect(weekdaysOf(mask)).toEqual([0, 2, 4]);
    expect(hasWeekday(mask, 2)).toBe(true);
    expect(hasWeekday(mask, 3)).toBe(false);
    expect(weekdaysOf(toggleWeekday(mask, 2))).toEqual([0, 4]);
    expect(toggleWeekday(mask, 7)).toBe(mask);
    expect(hasWeekday(mask, -1)).toBe(false);
  });
});

describe('buildWeekPlan', () => {
  const routines = [
    { id: 'push', name: 'Push', weekdays: 0b0010001 }, // Mon, Fri
    { id: 'legs', name: 'Legs', weekdays: 0b0000100 }, // Wed
    { id: 'pull', name: 'Pull', weekdays: 0b0000100 }, // Wed
    { id: 'none', name: 'Unplanned', weekdays: 0 },
  ];

  it('lays out Monday → Sunday with today and past flags', () => {
    const plan = buildWeekPlan(routines, [], NOW);
    expect(plan.map((d) => d.dateKey)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
    expect(plan.map((d) => d.isToday)).toEqual([false, false, true, false, false, false, false]);
    expect(plan.map((d) => d.isPast)).toEqual([true, true, false, false, false, false, false]);
    expect(plan[0]?.routines.map((r) => r.id)).toEqual(['push']);
    expect(plan[2]?.routines.map((r) => r.id)).toEqual(['legs', 'pull']);
    expect(plan[1]?.routines).toEqual([]);
    expect(plan.flatMap((d) => d.routines).some((r) => r.id === 'none')).toBe(false);
  });

  it('marks a routine done only when started from it on that day', () => {
    const plan = buildWeekPlan(
      routines,
      [
        { startedAt: at(14), routineId: 'push' }, // Monday, planned → done
        { startedAt: at(15), routineId: null }, // Tuesday free workout → trained, nothing planned
        { startedAt: at(16, 8), routineId: 'legs' }, // Wednesday → legs done, pull still pending
        { startedAt: at(9), routineId: 'push' }, // last week: ignored
      ],
      NOW,
    );
    expect(plan[0]?.routines).toEqual([{ id: 'push', name: 'Push', done: true }]);
    expect(plan[0]?.trained).toBe(true);
    expect(plan[1]?.trained).toBe(true);
    expect(plan[2]?.routines.map((r) => r.done)).toEqual([true, false]);
    expect(plan[4]?.routines).toEqual([{ id: 'push', name: 'Push', done: false }]);
    expect(pendingToday(plan)).toEqual([{ id: 'pull', name: 'Pull', done: false }]);
  });

  it('does not mark planned days on a different day as done', () => {
    const plan = buildWeekPlan(routines, [{ startedAt: at(15), routineId: 'push' }], NOW);
    expect(plan[0]?.routines[0]?.done).toBe(false);
    expect(plan[4]?.routines[0]?.done).toBe(false);
  });

  it('starts the week on Monday when today is Sunday', () => {
    const sunday = new Date(2026, 11, 20, 23, 30);
    const plan = buildWeekPlan(routines, [], sunday);
    expect(plan[0]?.dateKey).toBe('2026-12-14');
    expect(plan[6]?.isToday).toBe(true);
  });

  it('ignores invalid timestamps and returns nothing pending when today has no plan', () => {
    const tuesday = new Date(2026, 11, 15, 9);
    const plan = buildWeekPlan(routines, [{ startedAt: 'garbage', routineId: 'push' }], tuesday);
    expect(plan.every((d) => !d.trained)).toBe(true);
    expect(pendingToday(plan)).toEqual([]);
  });
});
