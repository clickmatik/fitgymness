import { parseDecimalInput } from '@/lib/units';

import { entryNameFor, type FoodProduct } from './foodSearch';
import { LIMITS, scalePer100g } from './nutrients';
import { MANUAL_ORIGIN, type EntryOrigin, type ExternalSource, type MealType, type Nutrients } from './types';

export type ValueBasis = 'serving' | 'per100g';

/** Raw text from the entry form. */
export interface EntryFormInput {
  name: string;
  meal: MealType;
  basis: ValueBasis;
  /** Grams eaten; required for per-100 g values. */
  grams: string;
  kcal: string;
  protein: string;
  carbs: string;
  fat: string;
}

export type EntryFormField = 'name' | 'grams' | 'kcal' | 'protein' | 'carbs' | 'fat';
export type EntryFormError = 'required' | 'tooLong' | 'invalidNumber' | 'tooLarge';

export interface ValidEntry extends Nutrients {
  name: string;
  meal: MealType;
  amountG: number | null;
}

export type EntryFormResult = { ok: true; value: ValidEntry } | { ok: false; errors: Partial<Record<EntryFormField, EntryFormError>> };

function parseOptional(raw: string, max: number): number | null | EntryFormError {
  if (raw.trim() === '') return null;
  const v = parseDecimalInput(raw);
  if (v == null) return 'invalidNumber';
  if (v > max) return 'tooLarge';
  return v;
}

/**
 * Validates the form. Nutrients are optional (a blank stays "unknown", never 0).
 * With per-100 g values, grams are required and the stored values are scaled.
 */
export function validateEntryForm(input: EntryFormInput): EntryFormResult {
  const errors: Partial<Record<EntryFormField, EntryFormError>> = {};
  const name = input.name.trim().replace(/\s+/g, ' ');
  if (name === '') errors.name = 'required';
  else if (name.length > LIMITS.nameMax) errors.name = 'tooLong';

  const isPer100 = input.basis === 'per100g';
  // Per 100 g a value can't exceed 100 g of macro nor ~900 kcal; per serving use the wide limits.
  const kcalMax = isPer100 ? 900 : LIMITS.kcalMax;
  const gMax = isPer100 ? 100 : LIMITS.gramsNutrientMax;
  const fields = { kcal: parseOptional(input.kcal, kcalMax), protein: parseOptional(input.protein, gMax), carbs: parseOptional(input.carbs, gMax), fat: parseOptional(input.fat, gMax) };
  for (const [k, v] of Object.entries(fields)) if (typeof v === 'string') errors[k as EntryFormField] = v;

  let grams: number | null = null;
  const g = parseOptional(input.grams, LIMITS.amountGMax);
  if (typeof g === 'string') errors.grams = g;
  else if (g === 0) errors.grams = 'invalidNumber';
  else grams = g;
  if (isPer100 && grams == null && !errors.grams) errors.grams = 'required';

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const raw: Nutrients = {
    kcal: fields.kcal as number | null,
    proteinG: fields.protein as number | null,
    carbsG: fields.carbs as number | null,
    fatG: fields.fat as number | null,
  };
  const nutrients = isPer100 ? scalePer100g(raw, grams as number) : raw;
  // Scaled totals must still fit the per-entry limits (e.g. 900 kcal/100 g × 5 kg).
  if ((nutrients.kcal ?? 0) > LIMITS.kcalMax || [nutrients.proteinG, nutrients.carbsG, nutrients.fatG].some((v) => (v ?? 0) > LIMITS.gramsNutrientMax)) {
    return { ok: false, errors: { grams: 'tooLarge' } };
  }
  return { ok: true, value: { name, meal: input.meal, amountG: grams, ...nutrients } };
}

/** Number → form text (decimal comma, as the user would type it). Null → blank. */
export function numberText(v: number | null): string {
  return v == null ? '' : String(v).replace('.', ',');
}

/** Form prefilled from an Open Food Facts product: per-100 g values, serving grams when known. */
export function formFromProduct(product: FoodProduct, meal: MealType): EntryFormInput {
  return {
    name: entryNameFor(product),
    meal,
    basis: 'per100g',
    grams: numberText(product.servingG),
    kcal: numberText(product.per100g.kcal),
    protein: numberText(product.per100g.proteinG),
    carbs: numberText(product.per100g.carbsG),
    fat: numberText(product.per100g.fatG),
  };
}

/** The numbers an entry had when it came from a published source (Open Food Facts or Ciqual). */
export interface SourceBaseline {
  source: ExternalSource;
  externalId: string;
  form: EntryFormInput;
}

/**
 * An entry stays linked to its source while its nutrient values are the
 * published ones. Name and meal are free; grams are free with per-100 g values
 * (they only scale), but with per-serving values changing grams breaks the link.
 */
export function originFor(baseline: SourceBaseline | null, current: EntryFormInput): EntryOrigin {
  if (!baseline) return MANUAL_ORIGIN;
  const b = baseline.form;
  const sameNumbers = current.basis === b.basis && (['kcal', 'protein', 'carbs', 'fat'] as const).every((k) => current[k].trim() === b[k].trim());
  const gramsOk = current.basis === 'per100g' || current.grams.trim() === b.grams.trim();
  return sameNumbers && gramsOk ? { source: baseline.source, externalId: baseline.externalId } : MANUAL_ORIGIN;
}
