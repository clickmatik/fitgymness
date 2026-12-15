import { localDateKey } from '@/features/nutrition/domain/dates';
import { startOfWeek } from '@/lib/time';

import type { WeekdayMask } from './types';

/**
 * Weekly plan maths. A routine stores the weekdays it is planned for as a 7-bit mask
 * (bit 0 = Monday … bit 6 = Sunday). Days are always local calendar days.
 * Missed days are neutral: the plan only says what is planned and what was done,
 * never "failed" (FITGYMNESS_MASTER §5.10).
 */

export const WEEKDAY_COUNT = 7;
export const ALL_WEEKDAYS: WeekdayMask = 0b1111111;

/** Any stored value → a valid mask (0..127). Unknown/invalid values mean "not planned". */
export function normalizeWeekdays(value: unknown): WeekdayMask {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > ALL_WEEKDAYS) return 0;
  return n;
}

/** Monday = 0 … Sunday = 6, in local time. */
export function weekdayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

export function hasWeekday(mask: WeekdayMask, index: number): boolean {
  return index >= 0 && index < WEEKDAY_COUNT && (mask & (1 << index)) !== 0;
}

export function toggleWeekday(mask: WeekdayMask, index: number): WeekdayMask {
  if (index < 0 || index >= WEEKDAY_COUNT) return normalizeWeekdays(mask);
  return normalizeWeekdays(mask) ^ (1 << index);
}

/** Indexes (Monday = 0) of the planned days, in week order. */
export function weekdaysOf(mask: WeekdayMask): number[] {
  const out: number[] = [];
  for (let i = 0; i < WEEKDAY_COUNT; i++) if (hasWeekday(mask, i)) out.push(i);
  return out;
}

export interface PlannableRoutine {
  id: string;
  name: string;
  weekdays: WeekdayMask;
}

export interface PlanSession {
  startedAt: string;
  routineId: string | null;
}

export interface PlannedRoutine {
  id: string;
  name: string;
  /** A completed workout started from this routine on this day. */
  done: boolean;
}

export interface WeekPlanDay {
  /** Local date key (YYYY-MM-DD). */
  dateKey: string;
  /** Monday = 0 … Sunday = 6. */
  index: number;
  isToday: boolean;
  isPast: boolean;
  routines: PlannedRoutine[];
  /** Any completed workout (planned or not) on this day. */
  trained: boolean;
}

/**
 * The current week (Monday → Sunday) around `now`: for each day, the planned routines
 * (in the given order) and whether each was done that day. `sessions` are completed workouts.
 */
export function buildWeekPlan(routines: PlannableRoutine[], sessions: PlanSession[], now: Date): WeekPlanDay[] {
  const monday = startOfWeek(now);
  const todayKey = localDateKey(now);
  const doneByDay = new Map<string, Set<string | null>>();
  for (const s of sessions) {
    const started = new Date(s.startedAt);
    if (Number.isNaN(started.getTime())) continue;
    const key = localDateKey(started);
    const set = doneByDay.get(key) ?? new Set<string | null>();
    set.add(s.routineId);
    doneByDay.set(key, set);
  }
  const days: WeekPlanDay[] = [];
  for (let i = 0; i < WEEKDAY_COUNT; i++) {
    const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const dateKey = localDateKey(date);
    const done = doneByDay.get(dateKey);
    days.push({
      dateKey,
      index: i,
      isToday: dateKey === todayKey,
      isPast: dateKey < todayKey,
      routines: routines
        .filter((r) => hasWeekday(r.weekdays, i))
        .map((r) => ({ id: r.id, name: r.name, done: done?.has(r.id) ?? false })),
      trained: done != null,
    });
  }
  return days;
}

/** Local midnight of the Monday that starts the week around `now`, as ISO (query lower bound). */
export function weekStartIso(now: Date): string {
  return startOfWeek(now).toISOString();
}

/** Planned routines for today that are not done yet (what Home suggests). */
export function pendingToday(plan: WeekPlanDay[]): PlannedRoutine[] {
  const today = plan.find((d) => d.isToday);
  return today ? today.routines.filter((r) => !r.done) : [];
}
