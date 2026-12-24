import type { Habit } from '@/features/habits/domain/habits';

import {
  DEFAULT_WATER_REMINDER,
  DEFAULT_WORKOUT_REMINDER,
  normalizeWorkoutReminder,
  plannedDays,
  shortNameList,
  habitReminderCost,
  normalizeHabitReminderTimes,
  normalizeWaterReminder,
  notificationWeekday,
  REMINDER_BUDGET,
  reminderPlan,
  validateWaterWindow,
  waterTimes,
  WATER_TIMES_MAX,
} from '../reminders';

const habit = (over: Partial<Habit>): Habit => ({ id: 'h', name: 'H', icon: 'walk-outline', weekdays: 127, paused: false, position: 0, ...over });

describe('water reminder', () => {
  it('lists the times from start to end every N minutes', () => {
    expect(waterTimes(DEFAULT_WATER_REMINDER)).toEqual([600, 720, 840, 960, 1080, 1200]);
    expect(waterTimes({ startMinutes: 540, endMinutes: 700, everyMinutes: 90 })).toEqual([540, 630]);
    expect(waterTimes({ startMinutes: 0, endMinutes: 1439, everyMinutes: 60 })).toHaveLength(WATER_TIMES_MAX);
  });

  it('validates the window', () => {
    expect(validateWaterWindow(600, 1200)).toEqual({ ok: true, startMinutes: 600, endMinutes: 1200 });
    expect(validateWaterWindow(null, 'invalid')).toEqual({ ok: false, errors: ['startEmpty', 'endInvalid'] });
    expect(validateWaterWindow(1200, 1200)).toEqual({ ok: false, errors: ['endNotAfterStart'] });
  });

  it('repairs stored values', () => {
    expect(normalizeWaterReminder(undefined)).toEqual(DEFAULT_WATER_REMINDER);
    expect(normalizeWaterReminder({ enabled: true, startMinutes: 480, endMinutes: 300, everyMinutes: 45 })).toEqual({
      enabled: true,
      startMinutes: 480,
      endMinutes: 1200,
      everyMinutes: 120,
    });
    expect(normalizeHabitReminderTimes({ a: 540, b: 2000, c: 'x', d: 1.5 })).toEqual({ a: 540 });
  });
});

describe('reminderPlan', () => {
  it('maps our weekdays to the notification API (1 = Sunday)', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(notificationWeekday)).toEqual([2, 3, 4, 5, 6, 7, 1]);
  });

  it('costs one daily notification for every-day habits, one per weekday otherwise, none when paused', () => {
    expect(habitReminderCost(habit({}))).toBe(1);
    expect(habitReminderCost(habit({ weekdays: 0b0010101 }))).toBe(3);
    expect(habitReminderCost(habit({ paused: true }))).toBe(0);
  });

  it('plans water times and habit reminders; skips paused and habits without a time', () => {
    const plan = reminderPlan(
      { ...DEFAULT_WATER_REMINDER, enabled: true, startMinutes: 600, endMinutes: 720 },
      [habit({ id: 'daily' }), habit({ id: 'mw', weekdays: 0b0000101 }), habit({ id: 'p', paused: true }), habit({ id: 'none' })],
      { daily: 1290, mw: 450, p: 600, gone: 600 },
    );
    expect(plan.skippedHabitIds).toEqual([]);
    expect(plan.specs).toEqual([
      { id: 'fitgymness.reminder.water.600', kind: 'water', hour: 10, minute: 0 },
      { id: 'fitgymness.reminder.water.720', kind: 'water', hour: 12, minute: 0 },
      { id: 'fitgymness.reminder.habit.daily.daily', kind: 'habit', habitId: 'daily', hour: 21, minute: 30 },
      { id: 'fitgymness.reminder.habit.mw.2', kind: 'habit', habitId: 'mw', hour: 7, minute: 30, weekday: 2 },
      { id: 'fitgymness.reminder.habit.mw.4', kind: 'habit', habitId: 'mw', hour: 7, minute: 30, weekday: 4 },
    ]);
  });

  it('schedules nothing when water is off and no habit has a time', () => {
    expect(reminderPlan(DEFAULT_WATER_REMINDER, [habit({})], {})).toEqual({ specs: [], skippedHabitIds: [] });
  });

  it('keeps within the budget and reports the habits that did not fit', () => {
    const habits = Array.from({ length: 10 }, (_, i) => habit({ id: `h${i}`, weekdays: 0b0111111 })); // 6 each
    const times = Object.fromEntries(habits.map((h) => [h.id, 480]));
    const plan = reminderPlan({ ...DEFAULT_WATER_REMINDER, enabled: true }, habits, times); // 6 water
    expect(plan.specs.length).toBeLessThanOrEqual(REMINDER_BUDGET);
    expect(plan.specs.length).toBe(6 + 9 * 6);
    expect(plan.skippedHabitIds).toEqual(['h9']);
  });
});

describe('workout reminders', () => {
  const routines = [
    { name: 'Pierna', weekdays: 0b0001001 }, // Mon, Thu
    { name: 'brazos', weekdays: 0b0001000 }, // Thu
    { name: 'Ábside', weekdays: 0b0001000 }, // Thu (accents sort with A)
    { name: 'Sin días', weekdays: 0 },
    { name: 'Pierna', weekdays: 0b0000001 }, // duplicate name on Monday
  ];

  it('lists planned days, Monday first, with sorted unique names', () => {
    expect(plannedDays(routines)).toEqual([
      { index: 0, names: ['Pierna'] },
      { index: 3, names: ['Ábside', 'brazos', 'Pierna'] },
    ]);
    expect(plannedDays([])).toEqual([]);
  });

  it('schedules one weekly reminder per planned day at the chosen time, after water and before habits', () => {
    const plan = reminderPlan(
      { ...DEFAULT_WATER_REMINDER, enabled: true, startMinutes: 600, endMinutes: 600 },
      [habit({ id: 'daily' })],
      { daily: 1290 },
      { enabled: true, minutes: 18 * 60 + 15 },
      routines,
    );
    expect(plan.specs.map((s) => s.id)).toEqual([
      'fitgymness.reminder.water.600',
      'fitgymness.reminder.workout.2',
      'fitgymness.reminder.workout.5',
      'fitgymness.reminder.habit.daily.daily',
    ]);
    expect(plan.specs[2]).toEqual({ id: 'fitgymness.reminder.workout.5', kind: 'workout', routineNames: ['Ábside', 'brazos', 'Pierna'], hour: 18, minute: 15, weekday: 5 });
  });

  it('schedules nothing when off or when no routine has days', () => {
    expect(reminderPlan(DEFAULT_WATER_REMINDER, [], {}, DEFAULT_WORKOUT_REMINDER, routines).specs).toEqual([]);
    expect(reminderPlan(DEFAULT_WATER_REMINDER, [], {}, { enabled: true, minutes: 600 }, [{ name: 'X', weekdays: 0 }]).specs).toEqual([]);
  });

  it('leaves room in the budget: habits are skipped before workout reminders', () => {
    const habits = Array.from({ length: 10 }, (_, i) => habit({ id: `h${i}`, weekdays: 0b0111111 }));
    const times = Object.fromEntries(habits.map((h) => [h.id, 480]));
    const plan = reminderPlan({ ...DEFAULT_WATER_REMINDER, enabled: true }, habits, times, { enabled: true, minutes: 600 }, [{ name: 'Full', weekdays: 127 }]);
    expect(plan.specs.filter((s) => s.kind === 'workout')).toHaveLength(7);
    expect(plan.specs.length).toBeLessThanOrEqual(REMINDER_BUDGET);
    expect(plan.skippedHabitIds).toEqual(['h7', 'h8', 'h9']);
  });

  it('repairs stored values', () => {
    expect(normalizeWorkoutReminder(undefined)).toEqual(DEFAULT_WORKOUT_REMINDER);
    expect(normalizeWorkoutReminder({ enabled: true, minutes: 1440 })).toEqual({ enabled: true, minutes: 1080 });
    expect(normalizeWorkoutReminder({ enabled: true, minutes: 420 })).toEqual({ enabled: true, minutes: 420 });
  });

  it('shortens long name lists', () => {
    expect(shortNameList(['A'])).toEqual({ shown: ['A'], more: 0 });
    expect(shortNameList(['A', 'B', 'C', 'D'])).toEqual({ shown: ['A', 'B'], more: 2 });
  });
});

describe('pantrySpecs', () => {
  const { pantrySpecs, normalizePantryReminder } = jest.requireActual<typeof import('../reminders')>('../reminders');
  const on = { enabled: true, minutes: 9 * 60 };
  it('covers 7 days, skips past times today and merges names per day', () => {
    const items = [
      { name: 'b', expiresOn: '2027-01-01' },
      { name: 'A', expiresOn: '2027-01-01' },
      { name: 'A', expiresOn: '2027-01-01' },
      { name: 'far', expiresOn: '2027-01-30' },
      { name: 'today', expiresOn: '2026-12-31' },
    ];
    expect(pantrySpecs(items, on, '2026-12-31', 8 * 60)).toEqual([{ id: 'fitgymness.reminder.pantry.2026-12-31', kind: 'pantry', date: '2026-12-31', itemNames: ['A', 'b'], hour: 9, minute: 0 }]);
    expect(pantrySpecs(items, on, '2026-12-31', 9 * 60)).toEqual([]);
    expect(pantrySpecs(items, { ...on, enabled: false }, '2026-12-31', 0)).toEqual([]);
    expect(pantrySpecs([{ name: 'x', expiresOn: '2027-01-08' }], on, '2027-01-01', 0)).toHaveLength(1);
    expect(pantrySpecs([{ name: 'x', expiresOn: '2027-01-09' }], on, '2027-01-01', 0)).toHaveLength(0);
  });
  it('repairs stored values', () => {
    expect(normalizePantryReminder({ enabled: true, minutes: 5000 })).toEqual({ enabled: true, minutes: 600 });
    expect(normalizePantryReminder(null)).toEqual({ enabled: false, minutes: 600 });
  });
});

describe('weekly summary reminder', () => {
  const { reminderPlan, normalizeWeeklyReminder, DEFAULT_WATER_REMINDER } = jest.requireActual<typeof import('../reminders')>('../reminders');

  it('schedules one weekly notification on the chosen day and repairs bad values', () => {
    const plan = reminderPlan(DEFAULT_WATER_REMINDER, [], {}, undefined, [], null, { enabled: true, weekday: 0, minutes: 9 * 60 + 30 });
    // Monday (0) → notification weekday 2.
    expect(plan.specs).toEqual([{ id: 'fitgymness.reminder.weekly.2', kind: 'weekly', hour: 9, minute: 30, weekday: 2 }]);
    expect(reminderPlan(DEFAULT_WATER_REMINDER, [], {}).specs).toEqual([]);
    expect(normalizeWeeklyReminder({ enabled: true, weekday: 9, minutes: -1 })).toEqual({ enabled: true, weekday: 0, minutes: 540 });
    expect(normalizeWeeklyReminder({ enabled: true, weekday: 6, minutes: 1200 })).toEqual({ enabled: true, weekday: 6, minutes: 1200 });
  });
});
