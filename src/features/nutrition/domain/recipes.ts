/**
 * Recipes (FITGYMNESS_MASTER §5.4 "custom recipes"): a dish the user cooks, made of ingredients by
 * weight, split into servings. Each ingredient keeps a copy of its values per 100 g and its source
 * (Ciqual / Open Food Facts attribution), so later changes elsewhere never change a recipe.
 *
 * Honest maths: a recipe value is known only when every ingredient has it. One ingredient without
 * fat makes the recipe's fat unknown (never silently lower); the screen says which ingredient.
 * Logging a recipe creates a manual diary entry: the numbers are the user's own calculation.
 */
import { parseDecimalInput } from '@/lib/units';

import { foodName, per100gForDiary, type CiqualFood } from './basicFoods';
import type { CustomFood } from './customFoods';
import { numberText, type ValidEntry } from './entryForm';
import { entryNameFor, type FoodProduct } from './foodSearch';
import { LIMITS } from './nutrients';
import type { EntrySource, ExternalSource, MealType, Nutrients } from './types';

export const RECIPE_NAME_MAX = 80;
export const RECIPES_MAX = 200;
export const RECIPE_INGREDIENTS_MAX = 40;
export const SERVINGS_MAX = 50;
export const INGREDIENT_NAME_MAX = 120;
/** Portions of a recipe logged at once (e.g. 0,5 or 1,5 servings). */
export const LOG_SERVINGS_MIN = 0.1;
export const LOG_SERVINGS_MAX = 20;

export const NUTRIENT_KEYS = ['kcal', 'proteinG', 'carbsG', 'fatG'] as const;
export type NutrientKey = (typeof NUTRIENT_KEYS)[number];

export interface RecipeIngredient {
  /** Client UUID; kept across edits so a save updates rows in place. */
  id: string;
  name: string;
  amountG: number;
  /** Values per 100 g. Null = not known. */
  per100g: Nutrients;
  source: EntrySource;
  /** Barcode (Open Food Facts) or food code (Ciqual); null for manual values. */
  externalId: string | null;
}

export interface Recipe {
  id: string;
  name: string;
  servings: number;
  ingredients: RecipeIngredient[];
  updatedAt: string;
}

export interface RecipeDraft {
  id: string | null;
  name: string;
  servings: number;
  ingredients: RecipeIngredient[];
}

const clean = (s: string) => s.trim().replace(/\s+/g, ' ');

export type RecipeError = 'nameEmpty' | 'nameTooLong' | 'servingsInvalid' | 'noIngredients' | 'tooManyIngredients';

/** Name, servings (typed text, whole number 1–50) and ingredient count. */
export function validateRecipe(
  name: string,
  servingsText: string,
  ingredientCount: number,
): { ok: true; name: string; servings: number } | { ok: false; errors: RecipeError[] } {
  const errors: RecipeError[] = [];
  const n = clean(name);
  if (n === '') errors.push('nameEmpty');
  else if (n.length > RECIPE_NAME_MAX) errors.push('nameTooLong');
  const s = parseDecimalInput(servingsText);
  if (s == null || !Number.isInteger(s) || s < 1 || s > SERVINGS_MAX) errors.push('servingsInvalid');
  if (ingredientCount === 0) errors.push('noIngredients');
  else if (ingredientCount > RECIPE_INGREDIENTS_MAX) errors.push('tooManyIngredients');
  return errors.length ? { ok: false, errors } : { ok: true, name: n, servings: s as number };
}

/** Raw text of the ingredient form (values per 100 g). */
export interface IngredientInput {
  name: string;
  grams: string;
  kcal: string;
  protein: string;
  carbs: string;
  fat: string;
}

export type IngredientField = keyof IngredientInput;
export type IngredientError = 'required' | 'tooLong' | 'invalidNumber' | 'tooLarge';

function parseValue(raw: string, max: number): number | null | 'invalidNumber' | 'tooLarge' {
  if (raw.trim() === '') return null;
  const v = parseDecimalInput(raw);
  if (v == null) return 'invalidNumber';
  if (v > max) return 'tooLarge';
  return v;
}

/**
 * Validates an ingredient. Grams are required (> 0, ≤ 5 kg); values per 100 g are optional
 * (kcal ≤ 900, each macro ≤ 100 g). A blank value stays unknown, never 0.
 */
export function validateIngredient(
  input: IngredientInput,
): { ok: true; value: { name: string; amountG: number; per100g: Nutrients } } | { ok: false; errors: Partial<Record<IngredientField, IngredientError>> } {
  const errors: Partial<Record<IngredientField, IngredientError>> = {};
  const name = clean(input.name);
  if (name === '') errors.name = 'required';
  else if (name.length > INGREDIENT_NAME_MAX) errors.name = 'tooLong';
  const grams = parseValue(input.grams, LIMITS.amountGMax);
  if (grams == null) errors.grams = 'required';
  else if (grams === 0) errors.grams = 'invalidNumber';
  else if (typeof grams === 'string') errors.grams = grams;
  const values = { kcal: parseValue(input.kcal, 900), protein: parseValue(input.protein, 100), carbs: parseValue(input.carbs, 100), fat: parseValue(input.fat, 100) };
  for (const [k, v] of Object.entries(values)) if (typeof v === 'string') errors[k as IngredientField] = v;
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const n = (v: number | null | string) => (typeof v === 'number' ? v : null);
  return {
    ok: true,
    value: { name, amountG: grams as number, per100g: { kcal: n(values.kcal), proteinG: n(values.protein), carbsG: n(values.carbs), fatG: n(values.fat) } },
  };
}

const text = numberText;

export function inputFromIngredient(i: Pick<RecipeIngredient, 'name' | 'amountG' | 'per100g'> | null, defaultGrams: number | null = null): IngredientInput {
  return {
    name: i?.name ?? '',
    grams: text(i ? i.amountG : defaultGrams),
    kcal: text(i?.per100g.kcal ?? null),
    protein: text(i?.per100g.proteinG ?? null),
    carbs: text(i?.per100g.carbsG ?? null),
    fat: text(i?.per100g.fatG ?? null),
  };
}

const sameValues = (a: Nutrients, b: Nutrients) => NUTRIENT_KEYS.every((k) => a[k] === b[k]);

/**
 * Source of a saved ingredient: it keeps a published source only while its values per 100 g are
 * the published ones (grams and name are free). Edited values make it manual.
 */
export function ingredientOrigin(
  per100g: Nutrients,
  baseline: { source: ExternalSource; externalId: string; per100g: Nutrients } | null,
): { source: EntrySource; externalId: string | null } {
  if (baseline && sameValues(per100g, baseline.per100g)) return { source: baseline.source, externalId: baseline.externalId };
  return { source: 'manual', externalId: null };
}

export interface RecipeTotals {
  /** Whole recipe. A value is null when any ingredient lacks it. */
  total: Nutrients;
  /** One serving (total ÷ servings). */
  perServing: Nutrients;
  /** Total weight of the ingredients (raw, before cooking). */
  weightG: number;
  /** Names of the ingredients without each value, in recipe order. */
  missing: Record<NutrientKey, string[]>;
}

/** Rounds half up at `d` decimals; toPrecision first absorbs float noise (16,0499999… → 16,05 → 16,1). */
const round = (v: number, d: number) => Math.round(Number((v * 10 ** d).toPrecision(12))) / 10 ** d;
const decimalsOf = (k: NutrientKey) => (k === 'kcal' ? 0 : 1);

export function recipeTotals(ingredients: readonly Pick<RecipeIngredient, 'name' | 'amountG' | 'per100g'>[], servings: number): RecipeTotals {
  const missing: Record<NutrientKey, string[]> = { kcal: [], proteinG: [], carbsG: [], fatG: [] };
  const sums: Record<NutrientKey, number> = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };
  let weightG = 0;
  for (const i of ingredients) {
    weightG += i.amountG;
    for (const k of NUTRIENT_KEYS) {
      const v = i.per100g[k];
      if (v == null) missing[k].push(i.name);
      else sums[k] += (v * i.amountG) / 100;
    }
  }
  const empty = ingredients.length === 0;
  const total = {} as Nutrients;
  const perServing = {} as Nutrients;
  const parts = Math.max(1, servings);
  for (const k of NUTRIENT_KEYS) {
    const known = !empty && missing[k].length === 0;
    total[k] = known ? round(sums[k], decimalsOf(k)) : null;
    perServing[k] = known ? round(sums[k] / parts, decimalsOf(k)) : null;
  }
  return { total, perServing, weightG: round(weightG, 1), missing };
}

/** Typed number of servings to log ("1,5"): 0,1 – 20. */
export function parseLogServings(raw: string): number | null {
  const v = parseDecimalInput(raw);
  if (v == null || v < LOG_SERVINGS_MIN || v > LOG_SERVINGS_MAX) return null;
  return round(v, 2);
}

/**
 * The diary entry for `servings` servings of the recipe, in `meal`. `name` is the entry name the
 * screen builds ("Lentejas · 1,5 raciones"). Values come from the unrounded totals, then rounded
 * (kcal whole, macros 1 decimal); unknown recipe values stay unknown.
 */
export function entryFromRecipe(
  recipe: Pick<Recipe, 'servings' | 'ingredients'>,
  servings: number,
  meal: MealType,
  name: string,
): ValidEntry {
  const totals = recipeTotals(recipe.ingredients, 1);
  const factor = servings / Math.max(1, recipe.servings);
  const scaled = {} as Nutrients;
  for (const k of NUTRIENT_KEYS) {
    if (totals.total[k] == null) {
      scaled[k] = null;
      continue;
    }
    let raw = 0;
    for (const i of recipe.ingredients) raw += ((i.per100g[k] as number) * i.amountG) / 100;
    const max = k === 'kcal' ? LIMITS.kcalMax : LIMITS.gramsNutrientMax;
    scaled[k] = Math.min(max, round(raw * factor, decimalsOf(k)));
  }
  return { name: name.slice(0, LIMITS.nameMax), meal, amountG: null, ...scaled };
}

/** Case- and accent-insensitive filter on recipe names, keeping order. */
export function filterRecipes<T extends { name: string }>(recipes: readonly T[], query: string): T[] {
  const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase();
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...recipes];
  return recipes.filter((r) => words.every((w) => norm(r.name).includes(w)));
}

/** An ingredient prefilled from a picked food, with the published values it starts from (if any). */
export interface IngredientPrefill {
  input: IngredientInput;
  baseline: { source: ExternalSource; externalId: string; per100g: Nutrients } | null;
  /** Open Food Facts values that disagree with each other: ask the user to check. */
  needsCheck: boolean;
}

export type IngredientPick = { kind: 'off'; product: FoodProduct } | { kind: 'ciqual'; food: CiqualFood } | { kind: 'custom'; food: CustomFood };

/** Grams prefilled: the product's or food's usual serving, else 100 g. */
export function prefillFromPick(pick: IngredientPick, language: string): IngredientPrefill {
  if (pick.kind === 'off') {
    const p = pick.product;
    return {
      input: inputFromIngredient({ name: entryNameFor(p), amountG: p.servingG ?? 100, per100g: p.per100g }),
      baseline: { source: 'open_food_facts', externalId: p.code, per100g: p.per100g },
      needsCheck: p.needsCheck,
    };
  }
  if (pick.kind === 'ciqual') {
    const per100g = per100gForDiary(pick.food);
    return {
      input: inputFromIngredient({ name: foodName(pick.food, language), amountG: 100, per100g }),
      baseline: { source: 'ciqual', externalId: pick.food.code, per100g },
      needsCheck: false,
    };
  }
  const f = pick.food;
  const name = f.brand ? `${f.name} (${f.brand})` : f.name;
  // "Mis alimentos" values are the user's own: the ingredient is manual.
  return { input: inputFromIngredient({ name: name.slice(0, INGREDIENT_NAME_MAX), amountG: f.servingG ?? 100, per100g: f.per100g }), baseline: null, needsCheck: false };
}

/** Replaces the ingredient at `index`, or appends it when `index` is null or out of range. */
export function upsertIngredient<T>(list: readonly T[], index: number | null, item: T): T[] {
  if (index == null || index < 0 || index >= list.length) return [...list, item];
  return list.map((x, i) => (i === index ? item : x));
}
