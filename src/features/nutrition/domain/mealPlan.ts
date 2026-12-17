/**
 * Weekly meal plan (FITGYMNESS_MASTER §5.6, manual first slice): the user places recipes, or a
 * short free text ("Cena fuera"), in the day × meal slots of a Monday–Sunday week, with servings.
 * The week can be repeated from the previous one and sent to the shopping list.
 * Automatic plan generation (preferences, budget, AI) is a later Pro feature: nothing here
 * generates or suggests meals.
 */
import { parseDecimalInput } from '@/lib/units';

import { addDays, dateFromKey, isDateKey } from './dates';
import type { Recipe } from './recipes';
import { additionsFromRecipe, shoppingKey, type ShoppingAddition } from './shopping';
import { MEAL_TYPES, type MealType } from './types';

export const PLAN_TITLE_MAX = 80;
export const PLAN_SERVINGS_MIN = 0.5;
export const PLAN_SERVINGS_MAX = 20;
/** Items in one day-and-meal slot. */
export const PLAN_SLOT_MAX = 6;

export interface PlanItem {
  id: string;
  /** Local date "YYYY-MM-DD". */
  date: string;
  meal: MealType;
  /** The planned recipe; null for free text. The recipe may have been deleted since. */
  recipeId: string | null;
  /** Recipe name when planned (kept if the recipe is deleted later), or the free text. */
  title: string;
  servings: number;
  updatedAt: string;
}

export type PlanDraft = Omit<PlanItem, 'id' | 'updatedAt'>;

const round = (v: number, d: number) => Math.round(Number((v * 10 ** d).toPrecision(12))) / 10 ** d;
const clean = (s: string) => s.trim().replace(/\s+/g, ' ');

/** Monday of the week that contains `key`. */
export function weekStartOf(key: string): string {
  const day = (dateFromKey(key).getDay() + 6) % 7; // Monday = 0
  return addDays(key, -day);
}

/** The seven dates of the week starting on Monday `start`. */
export function weekDates(start: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export interface PlanInput {
  title: string;
  servings: string;
  recipeId: string | null;
}
export type PlanField = 'title' | 'servings';
export type PlanError = 'required' | 'tooLong' | 'servingsInvalid';

/** Title 1–80 characters; servings 0,5–20 (two decimals at most). */
export function validatePlanInput(
  input: PlanInput,
): { ok: true; value: { title: string; servings: number; recipeId: string | null } } | { ok: false; errors: Partial<Record<PlanField, PlanError>> } {
  const errors: Partial<Record<PlanField, PlanError>> = {};
  const title = clean(input.title);
  if (title === '') errors.title = 'required';
  else if (title.length > PLAN_TITLE_MAX) errors.title = 'tooLong';
  const s = parseDecimalInput(input.servings);
  if (s == null || s < PLAN_SERVINGS_MIN || s > PLAN_SERVINGS_MAX) errors.servings = 'servingsInvalid';
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { title, servings: round(s as number, 2), recipeId: input.recipeId } };
}

export interface PlanDay {
  date: string;
  meals: { meal: MealType; items: PlanItem[] }[];
}

/** Every day of the week (empty ones too), each with its meals in fixed order (empty ones too). */
export function planWeek(items: readonly PlanItem[], start: string): PlanDay[] {
  return weekDates(start).map((date) => ({
    date,
    meals: MEAL_TYPES.map((meal) => ({ meal, items: items.filter((i) => i.date === date && i.meal === meal) })),
  }));
}

export interface PlanShopping {
  additions: ShoppingAddition[];
  /** Planned recipes that no longer exist (or have no ingredients): their titles, once each. */
  missing: string[];
  /** Free-text items, which have no ingredients. */
  freeText: number;
}

/** Ingredients of the chosen planned recipes, each scaled to its planned servings. */
export function shoppingFromPlan(items: readonly PlanItem[], recipes: readonly Pick<Recipe, 'id' | 'servings' | 'ingredients'>[], excluded: ReadonlySet<string> = new Set()): PlanShopping {
  const additions: ShoppingAddition[] = [];
  const missing: string[] = [];
  let freeText = 0;
  for (const item of items) {
    if (excluded.has(item.id)) continue;
    if (!item.recipeId) {
      freeText += 1;
      continue;
    }
    const recipe = recipes.find((r) => r.id === item.recipeId);
    if (!recipe || recipe.ingredients.length === 0) {
      if (!missing.includes(item.title)) missing.push(item.title);
      continue;
    }
    additions.push(...additionsFromRecipe(recipe.ingredients, recipe.servings, item.servings));
  }
  return { additions, missing, freeText };
}

/**
 * The previous week's items moved seven days forward, for the week starting `start`. An item the
 * target slot already has (same title) is not copied twice; a full slot takes no more.
 */
export function repeatPreviousWeek(previous: readonly PlanItem[], current: readonly PlanItem[], start: string): PlanDraft[] {
  const prevStart = addDays(start, -7);
  const prevEnd = addDays(start, -1);
  const out: PlanDraft[] = [];
  const inSlot = (date: string, meal: MealType) => [...current, ...out].filter((i) => i.date === date && i.meal === meal);
  for (const p of [...previous].sort((a, b) => a.date.localeCompare(b.date) || MEAL_TYPES.indexOf(a.meal) - MEAL_TYPES.indexOf(b.meal))) {
    if (p.date < prevStart || p.date > prevEnd) continue;
    const date = addDays(p.date, 7);
    const slot = inSlot(date, p.meal);
    if (slot.length >= PLAN_SLOT_MAX || slot.some((i) => shoppingKey(i.title) === shoppingKey(p.title))) continue;
    out.push({ date, meal: p.meal, recipeId: p.recipeId, title: p.title, servings: p.servings });
  }
  return out;
}

/** A week start from a route param, or this week. */
export function weekFromParam(param: string | undefined, today: string): string {
  return weekStartOf(param && isDateKey(param) ? param : today);
}
