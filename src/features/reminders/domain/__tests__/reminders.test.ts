import type { Habit } from '@/features/habits/domain/habits';

import {
  DEFAULT_WATER_REMINDER,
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
