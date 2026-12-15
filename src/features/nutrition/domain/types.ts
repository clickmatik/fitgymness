export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export const MEAL_TYPES: readonly MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

/** Where the values came from. AI sources come later. */
export type EntrySource = 'manual' | 'open_food_facts';

/**
 * Origin of an entry's numbers. 'open_food_facts' only while the values are the
 * ones published for that product (scaled to the grams eaten); editing them makes it manual.
 */
export type EntryOrigin = { source: 'manual' } | { source: 'open_food_facts'; externalId: string };

export const MANUAL_ORIGIN: EntryOrigin = { source: 'manual' };

/** Energy and macros. Null = not entered (never assumed to be 0). */
export interface Nutrients {
  kcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
}

export interface DiaryEntry extends Nutrients {
  id: string;
  /** Local calendar day, YYYY-MM-DD. */
  date: string;
  meal: MealType;
  name: string;
  /** Grams eaten, when the user logged per-100 g values. */
  amountG: number | null;
  source: EntrySource;
  /** Product barcode when source is 'open_food_facts'. */
  externalId: string | null;
  createdAt: string;
}
