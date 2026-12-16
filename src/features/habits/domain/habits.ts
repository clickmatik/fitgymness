/**
 * Custom habits. Pure TS: validation, which days a habit is planned for, and what was done.
 * No streaks and no "missed" marks (FITGYMNESS_MASTER §1 "No guilt, no shame"): a week only
 * says how many planned days were done. A paused habit is never due.
 * Days are local calendar days (YYYY-MM-DD); weekdays use the routine mask (bit 0 = Monday).
 */
import { addDays, dateFromKey } from '@/features/nutrition/domain/dates';
import { ALL_WEEKDAYS, hasWeekday, normalizeWeekdays, weekdayIndex } from '@/features/routines/domain/weekdays';

export const HABIT_NAME_MAX = 60;
export const HABITS_MAX = 30;

/** Ionicons the user can pick from (outline style, like the rest of the app). */
export const HABIT_ICONS = [
  'checkmark-circle-outline',
  'walk-outline',
  'bicycle-outline',
  'body-outline',
  'bed-outline',
  'moon-outline',
  'sunny-outline',
  'leaf-outline',
  'nutrition-outline',
  'water-outline',
  'book-outline',
  'heart-outline',
  'phone-portrait-outline',
  'musical-notes-outline',
] as const;
export type HabitIcon = (typeof HABIT_ICONS)[number];
export const DEFAULT_HABIT_ICON: HabitIcon = 'checkmark-circle-outline';

export interface Habit {
  id: string;
  name: string;
  icon: HabitIcon;
  /** Planned weekdays (1–127); every day = 127. */
  weekdays: number;
  paused: boolean;
  position: number;
}

export interface HabitDraft {
  name: string;
  icon: HabitIcon;
  weekdays: number;
  paused: boolean;
}

export const normalizeHabitIcon = (v: unknown): HabitIcon =>
  typeof v === 'string' && (HABIT_ICONS as readonly string[]).includes(v) ? (v as HabitIcon) : DEFAULT_HABIT_ICON;

/** A habit must be planned at least one day; anything invalid falls back to every day. */
export function normalizeHabitWeekdays(v: unknown): number {
  const mask = normalizeWeekdays(v);
  return mask === 0 ? ALL_WEEKDAYS : mask;
}

export type HabitError = 'nameEmpty' | 'nameTooLong' | 'noDays';

/** Trims and checks a draft. Returns the cleaned draft or the first problem. */
export function validateHabit(draft: HabitDraft): { ok: true; habit: HabitDraft } | { ok: false; error: HabitError } {
  const name = draft.name.trim().replace(/\s+/g, ' ');
  if (name.length === 0) return { ok: false, error: 'nameEmpty' };
  if (name.length > HABIT_NAME_MAX) return { ok: false, error: 'nameTooLong' };
  const weekdays = normalizeWeekdays(draft.weekdays);
  if (weekdays === 0) return { ok: false, error: 'noDays' };
  return { ok: true, habit: { name, icon: normalizeHabitIcon(draft.icon), weekdays, paused: draft.paused } };
}

export function isDueOn(habit: Pick<Habit, 'weekdays' | 'paused'>, dateKey: string): boolean {
  return !habit.paused && hasWeekday(habit.weekdays, weekdayIndex(dateFromKey(dateKey)));
}

export interface HabitDayItem {
  habit: Habit;
  done: boolean;
  /** Done on a day it was not planned for (still counts as something you did). */
  extra: boolean;
}

/**
 * Habits to show on a day: the ones due that day, plus any done that day even if not
 * planned (so a check never disappears). Ordered by position.
 */
export function habitsForDay(habits: readonly Habit[], doneIds: ReadonlySet<string>, dateKey: string): HabitDayItem[] {
  return [...habits]
    .sort((a, b) => a.position - b.position)
    .filter((h) => isDueOn(h, dateKey) || doneIds.has(h.id))
    .map((h) => {
      const done = doneIds.has(h.id);
      return { habit: h, done, extra: done && !isDueOn(h, dateKey) };
    });
}

/** Monday of the week containing `dateKey`. */
export function weekStartKey(dateKey: string): string {
  return addDays(dateKey, -weekdayIndex(dateFromKey(dateKey)));
}

export interface HabitWeek {
  /** Planned days in the whole week (0 when paused). */
  planned: number;
  /** Days done this week (planned or not). */
  done: number;
}

/** What a habit got done in the Monday–Sunday week containing `dateKey`. */
export function habitWeek(habit: Pick<Habit, 'weekdays' | 'paused'>, doneDates: ReadonlySet<string>, dateKey: string): HabitWeek {
  const start = weekStartKey(dateKey);
  let planned = 0;
  let done = 0;
  for (let i = 0; i < 7; i++) {
    const day = addDays(start, i);
    if (!habit.paused && hasWeekday(habit.weekdays, i)) planned += 1;
    if (doneDates.has(day)) done += 1;
  }
  return { planned, done };
}

/** Counts for a day's list: how many are done out of those shown. */
export function dayProgress(items: readonly HabitDayItem[]): { done: number; total: number } {
  return { done: items.filter((i) => i.done).length, total: items.length };
}

/** Moves a habit one place up (-1) or down (+1); returns the new id order, or null at an edge. */
export function reorder(ids: readonly string[], id: string, direction: -1 | 1): string[] | null {
  const i = ids.indexOf(id);
  const j = i + direction;
  if (i < 0 || j < 0 || j >= ids.length) return null;
  const out = [...ids];
  [out[i], out[j]] = [out[j] as string, out[i] as string];
  return out;
}
