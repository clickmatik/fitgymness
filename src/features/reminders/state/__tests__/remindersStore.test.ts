// jest.mock calls are hoisted above these imports by babel-jest.
import type { Habit } from '@/features/habits/domain/habits';
import type { AlertPermission } from '@/features/workouts/data/restNotifier';

import type { ReminderNotifier } from '../../data/reminderNotifier';
import { setReminderDeps, useRemindersStore } from '../remindersStore';

jest.mock('@/lib/kvStorage', () => {
  const mem = new Map<string, string>();
  return {
    syncKvStorage: {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    },
  };
});
jest.mock('expo-notifications', () => ({}));
jest.mock('@/db/client', () => ({ getDb: () => Promise.reject(new Error('no db in this test')) }));

const habit = (over: Partial<Habit>): Habit => ({ id: 'h', name: 'Leer', icon: 'book-outline', weekdays: 127, paused: false, position: 0, ...over });

function setup(initial: AlertPermission, onRequest: AlertPermission = 'granted', habits: Habit[] = [], routines: { name: string; weekdays: number }[] = []) {
  const log: string[] = [];
  let permission = initial;
  const n: ReminderNotifier = {
    getPermission: async () => permission,
    requestPermission: async () => {
      log.push('request');
      permission = onRequest;
      return permission;
    },
    replaceAll: async (specs, contentOf) => {
      log.push(`replace:${specs.map((s) => `${s.id}=${contentOf(s).title}`).join(',')}`);
    },
  };
  setReminderDeps({ notifier: n, loadHabits: async () => habits, loadRoutines: async () => routines });
  useRemindersStore.setState({ water: { enabled: false, startMinutes: 600, endMinutes: 720, everyMinutes: 120 }, workout: { enabled: false, minutes: 1080 }, pantry: { enabled: false, minutes: 600 }, habitTimes: {}, permission: null, skippedHabitIds: [], error: false });
  return log;
}

describe('remindersStore', () => {
  it('asks for permission when a reminder is turned on, then schedules', async () => {
    const log = setup('undetermined');
    await useRemindersStore.getState().setWater({ enabled: true });
    expect(log).toEqual(['request', 'replace:fitgymness.reminder.water.600=A little water?,fitgymness.reminder.water.720=A little water?']);
    expect(useRemindersStore.getState().permission).toBe('granted');
  });

  it('does not schedule without permission, and does not ask on a background re-apply', async () => {
    const log = setup('undetermined', 'denied');
    useRemindersStore.setState({ water: { enabled: true, startMinutes: 600, endMinutes: 720, everyMinutes: 120 } });
    await useRemindersStore.getState().apply(false);
    expect(log).toEqual([]);
    await useRemindersStore.getState().setWater({ enabled: true });
    expect(log).toEqual(['request']);
    expect(useRemindersStore.getState().permission).toBe('denied');
  });

  it('uses the habit name and forgets times of deleted habits', async () => {
    const log = setup('granted', 'granted', [habit({ id: 'a', name: 'Leer 15 minutos' })]);
    useRemindersStore.setState({ habitTimes: { gone: 600 } });
    await useRemindersStore.getState().setHabitTime('a', 1290);
    expect(log).toEqual(['replace:fitgymness.reminder.habit.a.daily=Leer 15 minutos']);
    expect(useRemindersStore.getState().habitTimes).toEqual({ a: 1290 });
    await useRemindersStore.getState().setHabitTime('a', null);
    expect(log[1]).toBe('replace:');
  });

  it('flags an error when the habits cannot be read', async () => {
    setup('granted');
    setReminderDeps({ loadHabits: () => Promise.reject(new Error('db')) });
    await useRemindersStore.getState().apply(false);
    expect(useRemindersStore.getState().error).toBe(true);
  });
});

describe('workout reminder', () => {
  it('asks for permission when turned on and titles each day with the routines planned', async () => {
    const log = setup('undetermined', 'granted', [], [
      { name: 'Legs', weekdays: 0b0000001 },
      { name: 'Arms', weekdays: 0b0000011 },
      { name: 'Back', weekdays: 0b0000010 },
      { name: 'Core', weekdays: 0b0000010 },
    ]);
    await useRemindersStore.getState().setWorkout({ enabled: true });
    expect(log).toEqual([
      'request',
      'replace:fitgymness.reminder.workout.2=Today: Arms and Legs,fitgymness.reminder.workout.3=Today: Arms, Back and 1 more',
    ]);
  });

  it('changing the time reschedules without asking again', async () => {
    const log = setup('granted', 'granted', [], [{ name: 'Legs', weekdays: 0b1000000 }]);
    await useRemindersStore.getState().setWorkout({ enabled: true });
    await useRemindersStore.getState().setWorkout({ minutes: 7 * 60 + 30 });
    expect(useRemindersStore.getState().workout).toEqual({ enabled: true, minutes: 450 });
    expect(log).toEqual(['replace:fitgymness.reminder.workout.1=Today: Legs', 'replace:fitgymness.reminder.workout.1=Today: Legs']);
  });

  it('cancels the reminders when turned off', async () => {
    const log = setup('granted', 'granted', [], [{ name: 'Legs', weekdays: 1 }]);
    await useRemindersStore.getState().setWorkout({ enabled: true });
    await useRemindersStore.getState().setWorkout({ enabled: false });
    expect(log[1]).toBe('replace:');
  });

  it('pantry: one reminder the day before each date, with the item names', async () => {
    const log = setup('granted');
    setReminderDeps({
      clock: () => new Date(2026, 11, 24, 12, 0),
      loadPantry: async () => [
        { name: 'Yogur', expiresOn: '2026-12-25' },
        { name: 'Pollo', expiresOn: '2026-12-27' },
        { name: 'Leche', expiresOn: '2026-12-27' },
        { name: 'Arroz', expiresOn: null },
      ],
    });
    await useRemindersStore.getState().setPantry({ enabled: true });
    // 10:00 today has passed, so the yogurt (date tomorrow) gets no reminder today.
    expect(log).toEqual(['replace:fitgymness.reminder.pantry.2026-12-26=Use soon: Leche and Pollo']);
    await useRemindersStore.getState().setPantry({ minutes: 20 * 60 });
    expect(log[1]).toBe('replace:fitgymness.reminder.pantry.2026-12-24=Use soon: Yogur,fitgymness.reminder.pantry.2026-12-26=Use soon: Leche and Pollo');
  });
});
