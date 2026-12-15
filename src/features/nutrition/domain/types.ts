export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export const MEAL_TYPES: readonly MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

/** Where the values came from. Only manual entry exists today; AI / database sources come later. */
export type EntrySource = 'manual';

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
  createdAt: string;
}
