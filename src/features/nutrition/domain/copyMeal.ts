/**
 * Copy foods from a meal of another day (FITGYMNESS_MASTER §5.4 "copy meal/day"). The copies keep
 * the values and source of each food; unknown values stay unknown.
 */
import type { ValidEntry } from './entryForm';
import { entriesFromSavedMeal, itemsFromEntries } from './savedMeals';
import type { DiaryEntry, EntryOrigin, MealType } from './types';

/** The entries to add to `meal`: the selected source entries, in their original order. */
export function entriesToCopy(source: readonly DiaryEntry[], selected: ReadonlySet<string>, meal: MealType): { entry: ValidEntry; origin: EntryOrigin }[] {
  return entriesFromSavedMeal({ items: itemsFromEntries(source.filter((e) => selected.has(e.id))) }, meal);
}
