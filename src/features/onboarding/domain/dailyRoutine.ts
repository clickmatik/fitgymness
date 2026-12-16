/**
 * "Your day" answers: kitchen (people, cooking time, budget, meals) and schedule (training
 * time, sleep). All optional; null = not said. Planned uses: meal plans and reminders.
 * Pure TS, mirrored by server checks on `training_preferences`.
 */
import { parseClock } from '@/features/workouts/domain/sessionTimes';

/** Qualitative on purpose: an amount would need a currency and goes stale with prices. */
export const FOOD_BUDGETS = ['tight', 'moderate', 'flexible'] as const;
export type FoodBudget = (typeof FOOD_BUDGETS)[number];

export const TRAINING_TIMES = ['morning', 'midday', 'afternoon', 'evening', 'varies'] as const;
export type TrainingTime = (typeof TRAINING_TIMES)[number];

/** Chip choices; stored as minutes so other values stay possible. */
export const COOKING_MINUTE_OPTIONS = [15, 30, 45, 60] as const;
export const COOKING_MINUTES_MIN = 5;
export const COOKING_MINUTES_MAX = 180;
export const HOUSEHOLD_OPTIONS = [1, 2, 3, 4, 5, 6] as const;
export const HOUSEHOLD_MAX = 10;
export const MEALS_PER_DAY_OPTIONS = [2, 3, 4, 5, 6] as const;
export const MEALS_PER_DAY_MIN = 1;
export const MEALS_PER_DAY_MAX = 8;
export const MINUTES_PER_DAY = 1440;

const pick = <T extends string>(allowed: readonly T[], v: unknown): T | null =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : null;

const intIn = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null;

export const normalizeFoodBudget = (v: unknown) => pick(FOOD_BUDGETS, v);
export const normalizeTrainingTime = (v: unknown) => pick(TRAINING_TIMES, v);
export const normalizeCookingMinutes = (v: unknown) => intIn(v, COOKING_MINUTES_MIN, COOKING_MINUTES_MAX);
export const normalizeHouseholdSize = (v: unknown) => intIn(v, 1, HOUSEHOLD_MAX);
export const normalizeMealsPerDay = (v: unknown) => intIn(v, MEALS_PER_DAY_MIN, MEALS_PER_DAY_MAX);
/** Minutes after midnight (0–1439). */
export const normalizeClockMinutes = (v: unknown) => intIn(v, 0, MINUTES_PER_DAY - 1);

/** "23:30" / "7.05" → minutes after midnight; '' → null (not said); invalid → 'invalid'. */
export function minutesFromClock(text: string): number | null | 'invalid' {
  if (text.trim() === '') return null;
  const c = parseClock(text);
  return c ? c.hours * 60 + c.minutes : 'invalid';
}

/** Minutes after midnight → "HH:MM"; null → ''. */
export function clockFromMinutes(minutes: number | null): string {
  if (minutes == null) return '';
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** Time asleep from bedtime to wake-up, crossing midnight when needed; null if unknown or equal. */
export function sleepDurationMinutes(bedtime: number | null, wake: number | null): number | null {
  if (bedtime == null || wake == null || bedtime === wake) return null;
  return (wake - bedtime + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}
