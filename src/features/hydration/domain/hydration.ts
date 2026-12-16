/**
 * Water intake (hydration). Pure maths and validation, no React/SQL.
 * Amounts are whole millilitres. A day is the user's local calendar day (YYYY-MM-DD).
 */

/** One drink logged on one day. */
export interface WaterLog {
  id: string;
  date: string;
  amountMl: number;
  createdAt: string;
}

/** Limits for one logged drink (the database allows 1–3000). */
export const WATER_LOG_MIN_ML = 10;
export const WATER_LOG_MAX_ML = 3000;

/** Limits for the optional daily goal the user sets (null = no goal). */
export const WATER_GOAL_MIN_ML = 500;
export const WATER_GOAL_MAX_ML = 6000;

/** Quick-add sizes: glass, can, bottle. */
export const QUICK_AMOUNTS_ML = [250, 330, 500] as const;

/** Goal shortcuts in the goal editor (the user can also type one). */
export const GOAL_PRESETS_ML = [1500, 2000, 2500, 3000] as const;

const isWholeIn = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

export const isValidLogAmount = (v: unknown): v is number => isWholeIn(v, WATER_LOG_MIN_ML, WATER_LOG_MAX_ML);

/** Stored/remote goal → a valid goal or null (accepts numeric strings from the server). */
export function normalizeWaterGoal(v: unknown): number | null {
  const n = typeof v === 'string' && /^\d+$/.test(v.trim()) ? Number(v) : v;
  return isWholeIn(n, WATER_GOAL_MIN_ML, WATER_GOAL_MAX_ML) ? n : null;
}

/** Parses typed millilitres ("250", " 330 "). Only whole numbers; null when empty or not a number. */
export function parseMl(text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,5}$/.test(t)) return null;
  return Number(t);
}

export type AmountError = 'empty' | 'invalid' | 'tooSmall' | 'tooLarge';

export function validateLogAmount(text: string): { ok: true; ml: number } | { ok: false; error: AmountError } {
  if (text.trim() === '') return { ok: false, error: 'empty' };
  const ml = parseMl(text);
  if (ml == null) return { ok: false, error: 'invalid' };
  if (ml < WATER_LOG_MIN_ML) return { ok: false, error: 'tooSmall' };
  if (ml > WATER_LOG_MAX_ML) return { ok: false, error: 'tooLarge' };
  return { ok: true, ml };
}

export function validateGoal(text: string): { ok: true; ml: number } | { ok: false; error: AmountError } {
  if (text.trim() === '') return { ok: false, error: 'empty' };
  const ml = parseMl(text);
  if (ml == null) return { ok: false, error: 'invalid' };
  if (ml < WATER_GOAL_MIN_ML) return { ok: false, error: 'tooSmall' };
  if (ml > WATER_GOAL_MAX_ML) return { ok: false, error: 'tooLarge' };
  return { ok: true, ml };
}

export function totalMl(logs: readonly Pick<WaterLog, 'amountMl'>[]): number {
  return logs.reduce((sum, l) => sum + l.amountMl, 0);
}

export interface WaterProgress {
  totalMl: number;
  goalMl: number | null;
  /** 0–1 for a progress bar; null without a goal. */
  fraction: number | null;
  /** Millilitres left to the goal (never negative); null without a goal. */
  remainingMl: number | null;
  reached: boolean;
}

export function waterProgress(total: number, goal: number | null): WaterProgress {
  const goalMl = normalizeWaterGoal(goal);
  if (goalMl == null) return { totalMl: total, goalMl: null, fraction: null, remainingMl: null, reached: false };
  return {
    totalMl: total,
    goalMl,
    fraction: Math.min(1, Math.max(0, total / goalMl)),
    remainingMl: Math.max(0, goalMl - total),
    reached: total >= goalMl,
  };
}

/** Millilitres → litres rounded to 2 decimals (1250 → 1.25), for display. */
export const litres = (ml: number): number => Math.round(ml / 10) / 100;

/**
 * One value per day for the `count` days ending on `endKey` (oldest first), 0 for days with
 * nothing logged. `addDays` is injected so this stays free of date-library choices.
 */
export function dailySeries(
  totals: Readonly<Record<string, number>>,
  endKey: string,
  count: number,
  addDays: (key: string, days: number) => string,
): { date: string; totalMl: number }[] {
  const out: { date: string; totalMl: number }[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const date = addDays(endKey, -i);
    out.push({ date, totalMl: totals[date] ?? 0 });
  }
  return out;
}
