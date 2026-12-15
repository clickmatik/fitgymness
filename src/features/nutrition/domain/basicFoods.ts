/**
 * Verified basic foods from the Anses-Ciqual 2025 French food composition table
 * (Open Licence; source and version must be cited, values must not be altered).
 * Pure: the data lives in ciqualFoods.generated.ts (built by scripts/ciqual/build.py).
 *
 * Value conventions, from the Ciqual documentation:
 * - null      : not known. Never shown or counted as 0.
 * - 'traces'  : present but too little to quantify.
 * - '<0.5'    : below the quantification limit (0.5 g per 100 g).
 * In the diary, 'traces' and '<x' count as 0 (the app says so where the value is shown);
 * the published text is what the food list shows.
 */
import { numberText, type EntryFormInput } from './entryForm';
import type { MealType, Nutrients } from './types';

export type CiqualValue = number | null | 'traces' | `<${number}`;

export const CIQUAL_GROUPS = ['meat', 'fish', 'eggs', 'dairy', 'cereals', 'legumes', 'tubers', 'vegetables', 'fruit', 'nuts', 'fats', 'other'] as const;
export type CiqualGroup = (typeof CIQUAL_GROUPS)[number];
/** raw / cooked as described by Ciqual; 'ready' = eaten as sold (bread, yogurt, oil…). */
export type FoodState = 'raw' | 'cooked' | 'ready';

export interface CiqualFood {
  /** Ciqual food code (alim_code). */
  code: string;
  group: CiqualGroup;
  state: FoodState;
  /** Spanish name: Fitgymness translation of the official name. */
  es: string;
  /** Official English name from the Ciqual table. */
  en: string;
  /** Per 100 g of edible portion. Energy per EU Regulation 1169/2011; crude protein (N × 6.25). */
  kcal: CiqualValue;
  proteinG: CiqualValue;
  carbsG: CiqualValue;
  fatG: CiqualValue;
}

/** Citation required by Anses for any reuse. */
export const CIQUAL_CITATION = 'Anses. 2025. Ciqual French food composition table';
export const CIQUAL_VERSION_DATE = '2025-11-03';
export const CIQUAL_URL = 'https://ciqual.anses.fr/';
export const CIQUAL_SOURCE = 'ciqual' as const;

const MAX_RESULTS = 40;

/** Number used in the diary: below-limit and traces count as 0; unknown stays unknown. */
export function diaryValue(v: CiqualValue): number | null {
  if (v == null) return null;
  if (typeof v === 'number') return v;
  return 0;
}

export function per100gForDiary(food: CiqualFood): Nutrients {
  return { kcal: diaryValue(food.kcal), proteinG: diaryValue(food.proteinG), carbsG: diaryValue(food.carbsG), fatG: diaryValue(food.fatG) };
}

/** True when any value is shown as traces or below a limit (and so counted as 0). */
export function hasBelowLimitValues(food: CiqualFood): boolean {
  return [food.kcal, food.proteinG, food.carbsG, food.fatG].some((v) => typeof v === 'string');
}

export type DisplayValue = { kind: 'number'; value: number } | { kind: 'below'; limit: number } | { kind: 'traces' } | { kind: 'unknown' };

export function displayValue(v: CiqualValue): DisplayValue {
  if (v == null) return { kind: 'unknown' };
  if (typeof v === 'number') return { kind: 'number', value: v };
  if (v === 'traces') return { kind: 'traces' };
  return { kind: 'below', limit: Number(v.slice(1)) };
}

export function foodName(food: CiqualFood, language: string): string {
  return language.startsWith('es') ? food.es : food.en;
}

/** Lowercase, accents removed, punctuation as spaces. */
export function normalizeForSearch(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9%]+/g, ' ')
    .trim();
}

/**
 * Local search: every word typed must start a word of the name (Spanish or
 * English), so "poll pech" finds "Pechuga de pollo". Names in the user's
 * language that start with the query come first; otherwise the table order
 * (grouped, raw before cooked) is kept.
 */
export function searchBasicFoods(foods: readonly CiqualFood[], query: string, language: string, group: CiqualGroup | null = null): CiqualFood[] {
  const words = normalizeForSearch(query).split(' ').filter(Boolean);
  const inGroup = group ? foods.filter((f) => f.group === group) : foods;
  if (words.length === 0) return inGroup.slice(0, group ? inGroup.length : MAX_RESULTS);
  const spanish = language.startsWith('es');
  const scored: { food: CiqualFood; score: number; index: number }[] = [];
  inGroup.forEach((food, index) => {
    const own = normalizeForSearch(spanish ? food.es : food.en);
    const other = normalizeForSearch(spanish ? food.en : food.es);
    const matches = (name: string) => {
      const nameWords = name.split(' ');
      return words.every((w) => nameWords.some((nw) => nw.startsWith(w)));
    };
    if (matches(own)) scored.push({ food, score: own.startsWith(words[0] as string) ? 0 : 1, index });
    else if (matches(other)) scored.push({ food, score: 2, index });
  });
  scored.sort((a, b) => a.score - b.score || a.index - b.index);
  return scored.slice(0, MAX_RESULTS).map((s) => s.food);
}

/** Entry form prefilled with the per-100 g values; the user types the grams eaten. */
export function formFromBasicFood(food: CiqualFood, meal: MealType, language: string): EntryFormInput {
  const v = per100gForDiary(food);
  return {
    name: foodName(food, language),
    meal,
    basis: 'per100g',
    grams: '',
    kcal: numberText(v.kcal),
    protein: numberText(v.proteinG),
    carbs: numberText(v.carbsG),
    fat: numberText(v.fatG),
  };
}

export function findBasicFood(foods: readonly CiqualFood[], code: string): CiqualFood | null {
  return foods.find((f) => f.code === code) ?? null;
}
