/**
 * Custom foods ("Mis alimentos", FITGYMNESS_MASTER §5.4): foods the user defines once, with values
 * per 100 g from their own label or recipe, to log again by grams. The values are the user's own:
 * entries logged from them are manual entries.
 */
import { parseDecimalInput } from '@/lib/units';

import { numberText, type EntryFormInput } from './entryForm';
import type { MealType, Nutrients } from './types';

export const CUSTOM_FOOD_NAME_MAX = 80;
export const CUSTOM_FOOD_BRAND_MAX = 60;
export const CUSTOM_FOODS_MAX = 300;
export const SERVING_G_MAX = 2000;

export interface CustomFood {
  id: string;
  name: string;
  brand: string | null;
  /** Values per 100 g. Null = not entered. */
  per100g: Nutrients;
  /** Usual amount in grams, prefilled when logging. */
  servingG: number | null;
}

export interface CustomFoodInput {
  name: string;
  brand: string;
  kcal: string;
  protein: string;
  carbs: string;
  fat: string;
  servingG: string;
}

export type CustomFoodField = keyof CustomFoodInput | 'values';
export type CustomFoodError = 'required' | 'tooLong' | 'invalidNumber' | 'tooLarge' | 'noValues' | 'macrosOver100';

export type CustomFoodDraft = Omit<CustomFood, 'id'>;

const clean = (s: string) => s.trim().replace(/\s+/g, ' ');

function parse(raw: string, max: number, allowZero = true): number | null | 'invalidNumber' | 'tooLarge' {
  if (raw.trim() === '') return null;
  const v = parseDecimalInput(raw);
  if (v == null || (!allowZero && v === 0)) return 'invalidNumber';
  if (v > max) return 'tooLarge';
  return v;
}

/**
 * Validates the form. Each value is optional, but at least one must be given (otherwise the food
 * logs nothing). Per 100 g: kcal ≤ 900, each macro ≤ 100 g and their sum ≤ 100 g.
 */
export function validateCustomFood(input: CustomFoodInput): { ok: true; value: CustomFoodDraft } | { ok: false; errors: Partial<Record<CustomFoodField, CustomFoodError>> } {
  const errors: Partial<Record<CustomFoodField, CustomFoodError>> = {};
  const name = clean(input.name);
  if (name === '') errors.name = 'required';
  else if (name.length > CUSTOM_FOOD_NAME_MAX) errors.name = 'tooLong';
  const brand = clean(input.brand);
  if (brand.length > CUSTOM_FOOD_BRAND_MAX) errors.brand = 'tooLong';

  const values = { kcal: parse(input.kcal, 900), protein: parse(input.protein, 100), carbs: parse(input.carbs, 100), fat: parse(input.fat, 100) };
  for (const [k, v] of Object.entries(values)) if (typeof v === 'string') errors[k as CustomFoodField] = v;
  const servingG = parse(input.servingG, SERVING_G_MAX, false);
  if (typeof servingG === 'string') errors.servingG = servingG;

  const nums = Object.values(values).filter((v): v is number => typeof v === 'number');
  if (Object.keys(errors).length === 0) {
    if (nums.length === 0) errors.values = 'noValues';
    else {
      const macros = [values.protein, values.carbs, values.fat].reduce<number>((s, v) => s + (typeof v === 'number' ? v : 0), 0);
      if (macros > 100) errors.values = 'macrosOver100';
    }
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const n = (v: number | null | string) => (typeof v === 'number' ? v : null);
  return {
    ok: true,
    value: {
      name,
      brand: brand === '' ? null : brand,
      per100g: { kcal: n(values.kcal), proteinG: n(values.protein), carbsG: n(values.carbs), fatG: n(values.fat) },
      servingG: n(servingG),
    },
  };
}

export function inputFromCustomFood(f: CustomFoodDraft | null): CustomFoodInput {
  return {
    name: f?.name ?? '',
    brand: f?.brand ?? '',
    kcal: numberText(f?.per100g.kcal ?? null),
    protein: numberText(f?.per100g.proteinG ?? null),
    carbs: numberText(f?.per100g.carbsG ?? null),
    fat: numberText(f?.per100g.fatG ?? null),
    servingG: numberText(f?.servingG ?? null),
  };
}

/** Diary entry form prefilled from a custom food: per-100 g values, usual grams when set. */
export function formFromCustomFood(f: CustomFood, meal: MealType): EntryFormInput {
  return {
    name: f.brand ? `${f.name} (${f.brand})`.slice(0, 120) : f.name,
    meal,
    basis: 'per100g',
    grams: numberText(f.servingG),
    kcal: numberText(f.per100g.kcal),
    protein: numberText(f.per100g.proteinG),
    carbs: numberText(f.per100g.carbsG),
    fat: numberText(f.per100g.fatG),
  };
}

/** Case- and accent-insensitive filter on name and brand, keeping the given order. */
export function filterCustomFoods(foods: readonly CustomFood[], query: string): CustomFood[] {
  const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase();
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...foods];
  return foods.filter((f) => {
    const hay = norm(`${f.name} ${f.brand ?? ''}`);
    return words.every((w) => hay.includes(w));
  });
}
