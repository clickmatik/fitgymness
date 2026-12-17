import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Habit } from '@/features/habits/domain/habits';
import { getHabitRepository } from '@/features/habits/state/habitStore';
import { getRoutineRepository } from '@/features/routines/state/routineStore';
import type { AlertPermission } from '@/features/workouts/data/restNotifier';
import i18n from '@/i18n';
import { syncKvStorage } from '@/lib/kvStorage';

import { expoReminderNotifier, type ReminderNotifier } from '../data/reminderNotifier';
import {
  DEFAULT_WATER_REMINDER,
  DEFAULT_WORKOUT_REMINDER,
  normalizeHabitReminderTimes,
  normalizeWaterReminder,
  normalizeWorkoutReminder,
  reminderPlan,
  shortNameList,
  type PlannedRoutine,
  type ReminderSpec,
  type WaterReminder,
  type WorkoutReminder,
} from '../domain/reminders';

let notifier: ReminderNotifier = expoReminderNotifier;
let loadHabits: () => Promise<Habit[]> = async () => (await getHabitRepository()).list();
let loadRoutines: () => Promise<PlannedRoutine[]> = async () => (await getRoutineRepository()).list();

/** Test seam: swap the native notifier and the habit / routine sources. */
export function setReminderDeps(deps: { notifier?: ReminderNotifier; loadHabits?: () => Promise<Habit[]>; loadRoutines?: () => Promise<PlannedRoutine[]> }): void {
  if (deps.notifier) notifier = deps.notifier;
  if (deps.loadHabits) loadHabits = deps.loadHabits;
  if (deps.loadRoutines) loadRoutines = deps.loadRoutines;
}

/** "Pierna", "Pierna y Brazos", "Pierna, Brazos y 2 más" in the current language. */
function routineTitle(names: readonly string[]): string {
  const { shown, more } = shortNameList(names);
  const list = more > 0 ? i18n.t('reminders.notification.namesMore', { names: shown.join(', '), count: more }) : shown.length === 2 ? i18n.t('reminders.notification.namesTwo', { a: shown[0], b: shown[1] }) : (shown[0] ?? '');
  return i18n.t('reminders.notification.workoutTitle', { names: list });
}

/** Serialises scheduling so the last settings always win. */
let queue: Promise<unknown> = Promise.resolve();
function enqueue(task: () => Promise<void>): Promise<void> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run.catch(() => undefined);
}

interface RemindersState {
  water: WaterReminder;
  /** One time for planned workouts; fires only on weekdays some routine is planned for. */
  workout: WorkoutReminder;
  /** Habit id → minutes after midnight. Stored on this device only. */
  habitTimes: Record<string, number>;
  permission: AlertPermission | null;
  /** Habits whose reminder did not fit in the notification limit. */
  skippedHabitIds: string[];
  /** Last scheduling failed (database or notification error). */
  error: boolean;
  setWater: (patch: Partial<WaterReminder>) => Promise<void>;
  setWorkout: (patch: Partial<WorkoutReminder>) => Promise<void>;
  setHabitTime: (habitId: string, minutes: number | null) => Promise<void>;
  /** Recomputes and reschedules every reminder. `ask` requests permission if it was never asked. */
  apply: (ask: boolean) => Promise<void>;
  refreshPermission: () => Promise<AlertPermission>;
}

export const useRemindersStore = create<RemindersState>()(
  persist(
    (set, get) => ({
      water: DEFAULT_WATER_REMINDER,
      workout: DEFAULT_WORKOUT_REMINDER,
      habitTimes: {},
      permission: null,
      skippedHabitIds: [],
      error: false,
      setWater: (patch) => {
        set({ water: normalizeWaterReminder({ ...get().water, ...patch }) });
        return get().apply(patch.enabled === true);
      },
      setWorkout: (patch) => {
        set({ workout: normalizeWorkoutReminder({ ...get().workout, ...patch }) });
        return get().apply(patch.enabled === true);
      },
      setHabitTime: (habitId, minutes) => {
        const habitTimes = { ...get().habitTimes };
        if (minutes == null) delete habitTimes[habitId];
        else habitTimes[habitId] = minutes;
        set({ habitTimes: normalizeHabitReminderTimes(habitTimes) });
        return get().apply(minutes != null);
      },
      apply: (ask) =>
        enqueue(async () => {
          try {
            const [habits, routines] = await Promise.all([loadHabits(), loadRoutines()]);
            // Forget times of habits that no longer exist.
            const live = new Set(habits.map((h) => h.id));
            const habitTimes = Object.fromEntries(Object.entries(get().habitTimes).filter(([id]) => live.has(id)));
            const plan = reminderPlan(get().water, habits, habitTimes, get().workout, routines);
            let permission = await notifier.getPermission();
            if (permission === 'undetermined' && ask && plan.specs.length > 0) permission = await notifier.requestPermission();
            set({ habitTimes, permission, skippedHabitIds: plan.skippedHabitIds, error: false });
            if (permission !== 'granted') return;
            const names = new Map(habits.map((h) => [h.id, h.name]));
            const contentOf = (spec: ReminderSpec) =>
              spec.kind === 'water'
                ? { title: i18n.t('reminders.notification.waterTitle'), body: i18n.t('reminders.notification.waterBody') }
                : spec.kind === 'workout'
                  ? { title: routineTitle(spec.routineNames ?? []), body: i18n.t('reminders.notification.workoutBody') }
                  : { title: names.get(spec.habitId ?? '') ?? i18n.t('habits.title'), body: i18n.t('reminders.notification.habitBody') };
            await notifier.replaceAll(plan.specs, contentOf, i18n.t('reminders.channel'));
          } catch {
            set({ error: true });
          }
        }),
      refreshPermission: async () => {
        const permission = await notifier.getPermission().catch((): AlertPermission => 'unsupported');
        set({ permission });
        return permission;
      },
    }),
    {
      name: 'fitgymness.reminders',
      version: 1,
      storage: createJSONStorage(() => syncKvStorage),
      partialize: (s) => ({ water: s.water, workout: s.workout, habitTimes: s.habitTimes }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<Pick<RemindersState, 'water' | 'workout' | 'habitTimes'>>;
        return { ...current, water: normalizeWaterReminder(p.water), workout: normalizeWorkoutReminder(p.workout), habitTimes: normalizeHabitReminderTimes(p.habitTimes) };
      },
    },
  ),
);
