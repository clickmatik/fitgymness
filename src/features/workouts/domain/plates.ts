/**
 * Plate calculator ("Calculadora de discos") — session 80. Pure.
 * Works in the unit the user trains in (kg or lb plates are different sets).
 * Greedy from the heaviest plate: exact for the standard plate sets used here.
 */
import type { WeightUnit } from '@/lib/units';

export const PLATES: Record<WeightUnit, readonly number[]> = {
  kg: [25, 20, 15, 10, 5, 2.5, 1.25],
  lb: [45, 35, 25, 10, 5, 2.5],
};
export const BARS: Record<WeightUnit, readonly number[]> = {
  kg: [20, 15, 10, 0],
  lb: [45, 35, 25, 0],
};
export const MAX_TARGET: Record<WeightUnit, number> = { kg: 500, lb: 1100 };

export interface PlateResult {
  /** Plates for ONE side, heaviest first. */
  perSide: number[];
  /** Weight actually loaded (bar + both sides). */
  loaded: number;
  /** Target minus loaded (> 0 when the exact weight cannot be made). */
  missing: number;
  /** Target lighter than the bar. */
  belowBar: boolean;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function platesFor(target: number, bar: number, available: readonly number[]): PlateResult {
  if (!(target > 0)) return { perSide: [], loaded: bar, missing: 0, belowBar: false };
  if (target < bar) return { perSide: [], loaded: bar, missing: round2(target - bar), belowBar: true };
  let side = round2((target - bar) / 2);
  const perSide: number[] = [];
  for (const p of [...available].sort((a, b) => b - a)) {
    while (side + 1e-9 >= p) {
      perSide.push(p);
      side = round2(side - p);
    }
  }
  const loaded = round2(bar + 2 * perSide.reduce((a, b) => a + b, 0));
  return { perSide, loaded, missing: round2(target - loaded), belowBar: false };
}

/** Groups plates for display: [{ plate: 20, count: 2 }, …]. */
export function groupPlates(perSide: readonly number[]): { plate: number; count: number }[] {
  const out: { plate: number; count: number }[] = [];
  for (const p of perSide) {
    const last = out[out.length - 1];
    if (last && last.plate === p) last.count += 1;
    else out.push({ plate: p, count: 1 });
  }
  return out;
}
