/**
 * Food trend over the last days ("Tendencia de comidas") — session 78. Pure.
 * Only what was logged: days without entries are shown as "no data", never as 0 kcal,
 * and averages use logged days only. Totals with foods missing a value are a minimum.
 */
import { addDays } from './dates';
import { macroEnergySplit, NUTRIENT_KEYS, sumNutrients, type NutrientKey } from './nutrients';
import type { DiaryEntry } from './types';

export const TREND_PERIODS = [7, 14, 30] as const;
export type TrendPeriod = (typeof TREND_PERIODS)[number];
/** A logged day counts as "near the goal" within ±10 % of the energy target. */
export const NEAR_GOAL_FRACTION = 0.1;

export interface TrendDay {
  date: string;
  /** Logged entries that day (0 = no data). */
  entries: number;
  /** Energy logged that day; null when nothing was logged. */
  kcal: number | null;
  /** False when some food that day has no energy value (kcal is then a minimum). */
  kcalComplete: boolean;
}

export interface NutritionTrend {
  /** Every day of the period, oldest first (ends yesterday: today is not over yet). */
  days: TrendDay[];
  loggedDays: number;
  /** Average per logged day; null when no day was logged. */
  averages: Record<NutrientKey, number> | null;
  /** True when some logged food lacks that value: the average is then a minimum. */
  incomplete: Record<NutrientKey, boolean>;
  /** Energy split of the average macros (0–100); null when some food lacks a macro (it would be skewed). */
  split: { protein: number; carbs: number; fat: number } | null;
  /** Logged days with complete energy within ±10 % of the goal; null without a goal. */
  nearGoalDays: number | null;
}

/** First and last day (inclusive) of a period that ends yesterday. */
export function trendRange(today: string, period: number): { from: string; to: string } {
  return { from: addDays(today, -period), to: addDays(today, -1) };
}

const round = (n: number) => Math.round(n);

export function nutritionTrend(entries: readonly Pick<DiaryEntry, 'date' | NutrientKey>[], today: string, period: number, goalKcal: number | null): NutritionTrend {
  const { from, to } = trendRange(today, period);
  const byDay = new Map<string, Pick<DiaryEntry, 'date' | NutrientKey>[]>();
  for (const e of entries) {
    if (e.date < from || e.date > to) continue;
    const list = byDay.get(e.date) ?? [];
    list.push(e);
    byDay.set(e.date, list);
  }

  const days: TrendDay[] = [];
  const sums: Record<NutrientKey, number> = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };
  const incomplete: Record<NutrientKey, boolean> = { kcal: false, proteinG: false, carbsG: false, fatG: false };
  let loggedDays = 0;
  let nearGoal = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const list = byDay.get(d) ?? [];
    if (list.length === 0) {
      days.push({ date: d, entries: 0, kcal: null, kcalComplete: true });
      continue;
    }
    loggedDays += 1;
    const t = sumNutrients(list);
    for (const k of NUTRIENT_KEYS) {
      sums[k] += t[k];
      if (t.missing[k] > 0) incomplete[k] = true;
    }
    const kcalComplete = t.missing.kcal === 0;
    days.push({ date: d, entries: list.length, kcal: t.kcal, kcalComplete });
    if (goalKcal != null && goalKcal > 0 && kcalComplete && Math.abs(t.kcal - goalKcal) <= goalKcal * NEAR_GOAL_FRACTION) nearGoal += 1;
  }

  const averages = loggedDays === 0 ? null : { kcal: round(sums.kcal / loggedDays), proteinG: round(sums.proteinG / loggedDays), carbsG: round(sums.carbsG / loggedDays), fatG: round(sums.fatG / loggedDays) };
  return {
    days,
    loggedDays,
    averages,
    incomplete,
    split: averages && !incomplete.proteinG && !incomplete.carbsG && !incomplete.fatG ? macroEnergySplit(averages) : null,
    nearGoalDays: goalKcal != null && goalKcal > 0 ? nearGoal : null,
  };
}
