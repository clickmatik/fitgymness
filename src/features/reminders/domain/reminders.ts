/**
 * Local reminders for water, planned workouts and habits (FITGYMNESS_MASTER §5.11). Pure planning: which repeating
 * notifications should exist for the current settings. Scheduling happens in `data/`.
 *
 * Reminders are gentle nudges, never alarms about something "missed": they fire at the times
 * the user chose and say nothing about what was or was not done.
 */
import type { Habit } from '@/features/habits/domain/habits';
import { ALL_WEEKDAYS, hasWeekday } from '@/features/routines/domain/weekdays';

export const MINUTES_PER_DAY = 1440;
export const WATER_EVERY_OPTIONS = [60, 90, 120, 180, 240] as const;
export type WaterEvery = (typeof WATER_EVERY_OPTIONS)[number];
/** At most this many water reminders a day (60 min from 06:00 to 22:00 would be 17). */
export const WATER_TIMES_MAX = 16;
/**
 * Upper bound of repeating reminders we schedule. iOS keeps at most 64 pending local
 * notifications per app; this leaves room for the rest-timer alert.
 */
export const REMINDER_BUDGET = 60;

export interface WaterReminder {
  enabled: boolean;
  /** Minutes after midnight of the first and last reminder of the day. */
  startMinutes: number;
  endMinutes: number;
  everyMinutes: WaterEvery;
}

export const DEFAULT_WATER_REMINDER: WaterReminder = { enabled: false, startMinutes: 10 * 60, endMinutes: 20 * 60, everyMinutes: 120 };

/** One time of day for planned workouts; it fires only on weekdays some routine is planned for. */
export interface WorkoutReminder {
  enabled: boolean;
  /** Minutes after midnight. */
  minutes: number;
}

export const DEFAULT_WORKOUT_REMINDER: WorkoutReminder = { enabled: false, minutes: 18 * 60 };

/** One time of day for "use soon" pantry reminders (the day before an item's date). */
export interface PantryReminder {
  enabled: boolean;
  /** Minutes after midnight. */
  minutes: number;
}

export const DEFAULT_PANTRY_REMINDER: PantryReminder = { enabled: false, minutes: 10 * 60 };
/** Pantry reminders are one-off and cover the next days only (rescheduled at every app start / change). */
export const PANTRY_REMINDER_DAYS = 7;

/** Weekly summary reminder: one day of the week at one time (session 83). */
export interface WeeklyReminder {
  enabled: boolean;
  /** 0 = Monday … 6 = Sunday. */
  weekday: number;
  /** Minutes after midnight. */
  minutes: number;
}

export const DEFAULT_WEEKLY_REMINDER: WeeklyReminder = { enabled: false, weekday: 0, minutes: 9 * 60 };

/** What the pantry reminder needs from an item. */
export interface PantryDue {
  name: string;
  /** YYYY-MM-DD typed by the user, or null. */
  expiresOn: string | null;
}

/** What the workout reminder needs from a routine. */
export interface PlannedRoutine {
  name: string;
  /** Weekday mask (bit 0 = Monday … bit 6 = Sunday). */
  weekdays: number;
}

/** Habit id → minutes after midnight. Habits without an entry have no reminder. */
export type HabitReminderTimes = Readonly<Record<string, number>>;

const isMinute = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < MINUTES_PER_DAY;

/** Repairs a stored water reminder (bad or missing values fall back to the defaults). */
export function normalizeWaterReminder(v: unknown): WaterReminder {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<Record<keyof WaterReminder, unknown>>;
  const start = isMinute(o.startMinutes) ? o.startMinutes : DEFAULT_WATER_REMINDER.startMinutes;
  const end = isMinute(o.endMinutes) && o.endMinutes > start ? o.endMinutes : Math.max(start, DEFAULT_WATER_REMINDER.endMinutes);
  const every = (WATER_EVERY_OPTIONS as readonly unknown[]).includes(o.everyMinutes) ? (o.everyMinutes as WaterEvery) : DEFAULT_WATER_REMINDER.everyMinutes;
  return { enabled: o.enabled === true, startMinutes: start, endMinutes: end, everyMinutes: every };
}

/** Repairs a stored workout reminder. */
export function normalizeWorkoutReminder(v: unknown): WorkoutReminder {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<Record<keyof WorkoutReminder, unknown>>;
  return { enabled: o.enabled === true, minutes: isMinute(o.minutes) ? o.minutes : DEFAULT_WORKOUT_REMINDER.minutes };
}

/** Repairs a stored pantry reminder. */
export function normalizePantryReminder(v: unknown): PantryReminder {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<Record<keyof PantryReminder, unknown>>;
  return { enabled: o.enabled === true, minutes: isMinute(o.minutes) ? o.minutes : DEFAULT_PANTRY_REMINDER.minutes };
}

/** Repairs a stored weekly summary reminder. */
export function normalizeWeeklyReminder(v: unknown): WeeklyReminder {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<Record<keyof WeeklyReminder, unknown>>;
  const weekday = typeof o.weekday === 'number' && Number.isInteger(o.weekday) && o.weekday >= 0 && o.weekday <= 6 ? o.weekday : DEFAULT_WEEKLY_REMINDER.weekday;
  return { enabled: o.enabled === true, weekday, minutes: isMinute(o.minutes) ? o.minutes : DEFAULT_WEEKLY_REMINDER.minutes };
}

export function normalizeHabitReminderTimes(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== 'object') return out;
  for (const [id, m] of Object.entries(v)) if (id && isMinute(m)) out[id] = m;
  return out;
}

export type WaterWindowError = 'startEmpty' | 'startInvalid' | 'endEmpty' | 'endInvalid' | 'endNotAfterStart';

/** Validates the window typed by the user (already parsed to minutes, null = empty, 'invalid'). */
export function validateWaterWindow(
  start: number | null | 'invalid',
  end: number | null | 'invalid',
): { ok: true; startMinutes: number; endMinutes: number } | { ok: false; errors: WaterWindowError[] } {
  const errors: WaterWindowError[] = [];
  if (start == null) errors.push('startEmpty');
  else if (start === 'invalid') errors.push('startInvalid');
  if (end == null) errors.push('endEmpty');
  else if (end === 'invalid') errors.push('endInvalid');
  if (errors.length === 0 && (end as number) <= (start as number)) errors.push('endNotAfterStart');
  return errors.length ? { ok: false, errors } : { ok: true, startMinutes: start as number, endMinutes: end as number };
}

/** Times of the day (minutes) for the water reminder: from start, every N minutes, up to end. */
export function waterTimes(w: Pick<WaterReminder, 'startMinutes' | 'endMinutes' | 'everyMinutes'>): number[] {
  const out: number[] = [];
  for (let m = w.startMinutes; m <= w.endMinutes && m < MINUTES_PER_DAY && out.length < WATER_TIMES_MAX; m += w.everyMinutes) out.push(m);
  return out;
}

export type ReminderKind = 'water' | 'workout' | 'habit' | 'pantry' | 'weekly';

/** Screen a tapped reminder opens (fixed list, never a route taken from the notification). */
export const REMINDER_ROUTES: Record<ReminderKind, '/hydration' | '/gym' | '/habits' | '/pantry' | '/week-summary'> = {
  water: '/hydration',
  workout: '/gym',
  habit: '/habits',
  pantry: '/pantry',
  weekly: '/week-summary',
};

/** One repeating notification. `weekday` follows the notification API: 1 = Sunday … 7 = Saturday; absent = every day. */
export interface ReminderSpec {
  id: string;
  kind: ReminderKind;
  habitId?: string;
  /** Pantry reminders: one-off on this local date (YYYY-MM-DD) instead of repeating. */
  date?: string;
  /** Pantry reminders: names of the items whose date is the next day, sorted. */
  itemNames?: string[];
  /** Workout reminders: names of the routines planned that day, sorted. */
  routineNames?: string[];
  hour: number;
  minute: number;
  weekday?: number;
}

export const REMINDER_ID_PREFIX = 'fitgymness.reminder.';

/** Our weekday index (0 = Monday … 6 = Sunday) → notification weekday (1 = Sunday … 7 = Saturday). */
export const notificationWeekday = (index: number): number => ((index + 1) % 7) + 1;

/** Notifications a habit reminder needs: one daily when planned every day, otherwise one per planned weekday. */
export function habitReminderCost(habit: Pick<Habit, 'weekdays' | 'paused'>): number {
  if (habit.paused) return 0;
  if ((habit.weekdays & ALL_WEEKDAYS) === ALL_WEEKDAYS) return 1;
  let n = 0;
  for (let i = 0; i < 7; i++) if (hasWeekday(habit.weekdays, i)) n += 1;
  return n;
}

/**
 * Days with at least one planned routine, Monday first, with the names planned that day
 * (sorted, accent- and case-insensitive; repeated names once).
 */
export function plannedDays(routines: readonly PlannedRoutine[]): { index: number; names: string[] }[] {
  const out: { index: number; names: string[] }[] = [];
  for (let i = 0; i < 7; i++) {
    const names = [...new Set(routines.filter((r) => hasWeekday(r.weekdays, i)).map((r) => r.name.trim() || '—'))];
    names.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
    if (names.length > 0) out.push({ index: i, names });
  }
  return out;
}

function addDaysKey(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * One-off pantry notifications for the next PANTRY_REMINDER_DAYS days: on each day D at the chosen
 * time, the items whose date is D + 1 ("use before tomorrow"). A time already past today is skipped.
 */
export function pantrySpecs(items: readonly PantryDue[], reminder: PantryReminder, today: string, nowMinutes: number): ReminderSpec[] {
  if (!reminder.enabled) return [];
  const specs: ReminderSpec[] = [];
  for (let i = 0; i < PANTRY_REMINDER_DAYS; i++) {
    if (i === 0 && nowMinutes >= reminder.minutes) continue;
    const day = addDaysKey(today, i);
    const due = addDaysKey(day, 1);
    const names = [...new Set(items.filter((it) => it.expiresOn === due).map((it) => it.name.trim() || '—'))];
    if (names.length === 0) continue;
    names.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
    specs.push({ id: `${REMINDER_ID_PREFIX}pantry.${day}`, kind: 'pantry', date: day, itemNames: names, hour: Math.floor(reminder.minutes / 60), minute: reminder.minutes % 60 });
  }
  return specs;
}

export interface ReminderPlan {
  specs: ReminderSpec[];
  /** Habits whose reminder did not fit in the budget (in list order, the later ones). */
  skippedHabitIds: string[];
}

/**
 * Every notification that should be scheduled. Paused or deleted habits get none. Habits are
 * taken in their list order; those that would exceed the budget are reported, not scheduled.
 */
export function reminderPlan(
  water: WaterReminder,
  habits: readonly Habit[],
  habitTimes: HabitReminderTimes,
  workout: WorkoutReminder = DEFAULT_WORKOUT_REMINDER,
  routines: readonly PlannedRoutine[] = [],
  pantry: { reminder: PantryReminder; items: readonly PantryDue[]; today: string; nowMinutes: number } | null = null,
  weekly: WeeklyReminder = DEFAULT_WEEKLY_REMINDER,
): ReminderPlan {
  const specs: ReminderSpec[] = [];
  if (weekly.enabled) {
    const weekday = notificationWeekday(weekly.weekday);
    specs.push({ id: `${REMINDER_ID_PREFIX}weekly.${weekday}`, kind: 'weekly', hour: Math.floor(weekly.minutes / 60), minute: weekly.minutes % 60, weekday });
  }
  if (water.enabled) {
    for (const m of waterTimes(water)) specs.push({ id: `${REMINDER_ID_PREFIX}water.${m}`, kind: 'water', hour: Math.floor(m / 60), minute: m % 60 });
  }
  // At most 7 (one per planned weekday): water uses at most 16, so these always fit.
  if (workout.enabled) {
    for (const day of plannedDays(routines)) {
      const weekday = notificationWeekday(day.index);
      specs.push({
        id: `${REMINDER_ID_PREFIX}workout.${weekday}`,
        kind: 'workout',
        routineNames: day.names,
        hour: Math.floor(workout.minutes / 60),
        minute: workout.minutes % 60,
        weekday,
      });
    }
  }
  // At most PANTRY_REMINDER_DAYS (7): weekly 1 + water 16 + workout 7 + pantry 7 always fit.
  if (pantry) specs.push(...pantrySpecs(pantry.items, pantry.reminder, pantry.today, pantry.nowMinutes));
  const skippedHabitIds: string[] = [];
  for (const h of habits) {
    const m = habitTimes[h.id];
    if (m == null || h.paused) continue;
    const cost = habitReminderCost(h);
    if (cost === 0) continue;
    if (specs.length + cost > REMINDER_BUDGET) {
      skippedHabitIds.push(h.id);
      continue;
    }
    const hour = Math.floor(m / 60);
    const minute = m % 60;
    if (cost === 1 && (h.weekdays & ALL_WEEKDAYS) === ALL_WEEKDAYS) {
      specs.push({ id: `${REMINDER_ID_PREFIX}habit.${h.id}.daily`, kind: 'habit', habitId: h.id, hour, minute });
    } else {
      for (let i = 0; i < 7; i++) {
        if (!hasWeekday(h.weekdays, i)) continue;
        const weekday = notificationWeekday(i);
        specs.push({ id: `${REMINDER_ID_PREFIX}habit.${h.id}.${weekday}`, kind: 'habit', habitId: h.id, hour, minute, weekday });
      }
    }
  }
  return { specs, skippedHabitIds };
}

/** The first `max` names and how many more there are, for a short notification title. */
export function shortNameList(names: readonly string[], max = 2): { shown: string[]; more: number } {
  return { shown: names.slice(0, max), more: Math.max(0, names.length - max) };
}
