import type { DiaryEntry, MealType, Nutrients } from './types';
import { MEAL_TYPES } from './types';

export const NUTRIENT_KEYS = ['kcal', 'proteinG', 'carbsG', 'fatG'] as const;
export type NutrientKey = (typeof NUTRIENT_KEYS)[number];

export const LIMITS = {
  nameMax: 120,
  kcalMax: 10_000,
  gramsNutrientMax: 1_000,
  amountGMax: 5_000,
} as const;

/** Atwater general factors (kcal per gram). */
export const KCAL_PER_G = { protein: 4, carbs: 4, fat: 9 } as const;

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Values per 100 g (from a label) scaled to the grams eaten. Nulls stay null. */
export function scalePer100g(per100: Nutrients, grams: number): Nutrients {
  const f = grams / 100;
  const s = (v: number | null) => (v == null ? null : round1(v * f));
  return { kcal: s(per100.kcal), proteinG: s(per100.proteinG), carbsG: s(per100.carbsG), fatG: s(per100.fatG) };
}

export interface NutrientTotals {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  entries: number;
  /** How many entries have no value for each nutrient (totals are then a lower bound). */
  missing: Record<NutrientKey, number>;
}

export function sumNutrients(entries: readonly Nutrients[]): NutrientTotals {
  const t: NutrientTotals = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, entries: entries.length, missing: { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 } };
  for (const e of entries) {
    for (const k of NUTRIENT_KEYS) {
      const v = e[k];
      if (v == null) t.missing[k] += 1;
      else t[k] += v;
    }
  }
  for (const k of NUTRIENT_KEYS) t[k] = round1(t[k]);
  return t;
}

export function groupByMeal(entries: readonly DiaryEntry[]): Record<MealType, DiaryEntry[]> {
  const out = Object.fromEntries(MEAL_TYPES.map((m) => [m, [] as DiaryEntry[]])) as Record<MealType, DiaryEntry[]>;
  for (const e of entries) out[e.meal].push(e);
  return out;
}

/** Energy implied by the macros (Atwater). Null unless all three macros are known. */
export function kcalFromMacros(n: Nutrients): number | null {
  if (n.proteinG == null || n.carbsG == null || n.fatG == null) return null;
  return round1(n.proteinG * KCAL_PER_G.protein + n.carbsG * KCAL_PER_G.carbs + n.fatG * KCAL_PER_G.fat);
}

/**
 * Gentle typo check: entered kcal far from what the macros imply.
 * Tolerance is wide (fibre, alcohol, polyols and label rounding all cause gaps).
 */
export function kcalLooksInconsistent(n: Nutrients): boolean {
  const implied = kcalFromMacros(n);
  if (implied == null || n.kcal == null) return false;
  return Math.abs(n.kcal - implied) > Math.max(25, 0.25 * Math.max(n.kcal, implied));
}

/** Share of energy from each macro (0–100, rounded). Null when macros give no energy. */
export function macroEnergySplit(t: Pick<NutrientTotals, 'proteinG' | 'carbsG' | 'fatG'>): { protein: number; carbs: number; fat: number } | null {
  const p = t.proteinG * KCAL_PER_G.protein;
  const c = t.carbsG * KCAL_PER_G.carbs;
  const f = t.fatG * KCAL_PER_G.fat;
  const total = p + c + f;
  if (total <= 0) return null;
  return { protein: Math.round((p / total) * 100), carbs: Math.round((c / total) * 100), fat: Math.round((f / total) * 100) };
}

/** Whether a total is backed by every entry, some of them, or none (then it must not be shown as 0). */
export type Coverage = 'full' | 'partial' | 'none';

export function coverage(totals: NutrientTotals, key: NutrientKey): Coverage {
  const missing = totals.missing[key];
  if (missing === 0) return 'full';
  return missing >= totals.entries ? 'none' : 'partial';
}

/** True when some logged food lacks a protein, carb or fat value (macro totals are then a minimum). */
export function macrosIncomplete(totals: NutrientTotals): boolean {
  return totals.missing.proteinG > 0 || totals.missing.carbsG > 0 || totals.missing.fatG > 0;
}
