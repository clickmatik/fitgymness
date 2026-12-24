/**
 * 1RM calculator ("Calculadora de RM") — session 81. Pure.
 * Uses the same Epley estimate as progress and records, in the user's unit.
 */
import type { WeightUnit } from '@/lib/units';

import { estimateOneRepMax } from './calculations';

export const PERCENTS = [100, 95, 90, 85, 80, 75, 70, 65, 60, 55, 50] as const;
/** Smallest jump you can usually load (two of the smallest common plates). */
export const LOAD_STEP: Record<WeightUnit, number> = { kg: 2.5, lb: 5 };

export interface PercentRow {
  percent: number;
  /** Rounded to the nearest loadable step. */
  weight: number;
}

export function roundToStep(value: number, step: number): number {
  return Math.round(Math.round(value / step) * step * 100) / 100;
}

/** Estimated 1RM in the same unit as `weight`; null when the input is outside 1–12 reps. */
export function oneRepMaxFrom(weight: number, reps: number): number | null {
  const e = estimateOneRepMax(weight, reps);
  return e == null ? null : Math.round(e * 10) / 10;
}

export function percentTable(oneRm: number, step: number): PercentRow[] {
  return PERCENTS.map((percent) => ({ percent, weight: roundToStep((oneRm * percent) / 100, step) }));
}
