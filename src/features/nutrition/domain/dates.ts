import type { MealType } from './types';

const KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Local calendar day of `date` as YYYY-MM-DD (the user's day, not UTC). */
export function localDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isDateKey(key: string): boolean {
  const m = KEY_RE.exec(key);
  if (!m) return false;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return localDateKey(d) === key;
}

/** Local noon of the day (safe against DST edges when doing arithmetic). */
export function dateFromKey(key: string): Date {
  const m = KEY_RE.exec(key);
  if (!m) throw new Error('invalid date key');
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
}

export function addDays(key: string, days: number): string {
  const d = dateFromKey(key);
  d.setDate(d.getDate() + days);
  return localDateKey(d);
}

/**
 * Default meal for a new entry at this local time (Spanish meal times; the user can change it).
 * Before 11:00 breakfast, before 17:00 lunch, before 20:00 snack, then dinner.
 */
export function mealForTime(date: Date): MealType {
  const h = date.getHours();
  if (h < 11) return 'breakfast';
  if (h < 17) return 'lunch';
  if (h < 20) return 'snack';
  return 'dinner';
}
