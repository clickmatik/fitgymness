/**
 * Saved meals (FITGYMNESS_MASTER §5.4 "saved meals"): a named group of foods, copied from diary
 * entries, to log again in one go. Items are copies with their source, so a food from Open Food
 * Facts or Ciqual keeps its attribution, and later diary edits never change a saved meal.
 */
import type { ValidEntry } from './entryForm';
import type { DiaryEntry, EntryOrigin, EntrySource, MealType, Nutrients } from './types';

export const SAVED_MEAL_NAME_MAX = 60;
export const SAVED_MEALS_MAX = 50;
export const SAVED_MEAL_ITEMS_MAX = 30;

export interface SavedMealItem extends Nutrients {
  name: string;
  amountG: number | null;
  source: EntrySource;
  externalId: string | null;
}

export interface SavedMeal {
  id: string;
  name: string;
  items: SavedMealItem[];
  updatedAt: string;
}

export type SavedMealError = 'nameEmpty' | 'nameTooLong' | 'noItems' | 'tooManyItems';

export function normalizeSavedMealName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export function validateSavedMeal(name: string, itemCount: number): { ok: true; name: string } | { ok: false; error: SavedMealError } {
  const n = normalizeSavedMealName(name);
  if (n === '') return { ok: false, error: 'nameEmpty' };
  if (n.length > SAVED_MEAL_NAME_MAX) return { ok: false, error: 'nameTooLong' };
  if (itemCount === 0) return { ok: false, error: 'noItems' };
  if (itemCount > SAVED_MEAL_ITEMS_MAX) return { ok: false, error: 'tooManyItems' };
  return { ok: true, name: n };
}

/** Copies diary entries (in their order) into saved-meal items. */
export function itemsFromEntries(entries: readonly DiaryEntry[]): SavedMealItem[] {
  return entries.map((e) => ({
    name: e.name,
    amountG: e.amountG,
    kcal: e.kcal,
    proteinG: e.proteinG,
    carbsG: e.carbsG,
    fatG: e.fatG,
    source: e.source,
    externalId: e.source === 'manual' ? null : e.externalId,
  }));
}

/** The diary entries (values and origin) that logging the saved meal into `meal` creates. */
export function entriesFromSavedMeal(saved: Pick<SavedMeal, 'items'>, meal: MealType): { entry: ValidEntry; origin: EntryOrigin }[] {
  return saved.items.map((i) => ({
    entry: { name: i.name, meal, amountG: i.amountG, kcal: i.kcal, proteinG: i.proteinG, carbsG: i.carbsG, fatG: i.fatG },
    origin: i.source !== 'manual' && i.externalId ? { source: i.source, externalId: i.externalId } : { source: 'manual' },
  }));
}

/** Suggested name for a meal saved from a diary section ("Desayuno", "Comida"…), made unique. */
export function suggestedName(base: string, existing: readonly string[]): string {
  const taken = new Set(existing.map((n) => n.toLocaleLowerCase()));
  if (!taken.has(base.toLocaleLowerCase())) return base;
  for (let i = 2; i < 100; i++) {
    const candidate = `${base} ${i}`;
    if (!taken.has(candidate.toLocaleLowerCase())) return candidate;
  }
  return base;
}
