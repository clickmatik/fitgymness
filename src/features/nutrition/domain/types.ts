export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export const MEAL_TYPES: readonly MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

/** Where the values came from. AI sources come later. */
export type EntrySource = 'manual' | ExternalSource;
/** Published sources: Open Food Facts products (barcode) and Anses-Ciqual basic foods (food code). */
export type ExternalSource = 'open_food_facts' | 'ciqual';

/**
 * Origin of an entry's numbers. An external source only while the values are the
 * ones published for that product/food (scaled to the grams eaten); editing them makes it manual.
 */
export type EntryOrigin = { source: 'manual' } | { source: ExternalSource; externalId: string };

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
  /** Product barcode (Open Food Facts) or food code (Ciqual); null for manual entries. */
  externalId: string | null;
  createdAt: string;
}
