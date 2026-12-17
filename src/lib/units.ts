export type WeightUnit = 'kg' | 'lb';

/** Exact international avoirdupois pound. */
export const KG_PER_LB = 0.45359237;

export function lbToKg(lb: number): number {
  return lb * KG_PER_LB;
}

export function kgToLb(kg: number): number {
  return kg / KG_PER_LB;
}

/** Converts a stored kilogram value into the user's display unit. */
export function fromKg(kg: number, unit: WeightUnit): number {
  return unit === 'kg' ? kg : kgToLb(kg);
}

/** Converts a value typed in the user's unit into canonical kilograms. */
export function toKg(value: number, unit: WeightUnit): number {
  return unit === 'kg' ? value : lbToKg(value);
}

function roundForDisplay(kg: number, unit: WeightUnit): number {
  const rounded = Math.round(fromKg(kg, unit) * 10) / 10;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Weight for display in the user's unit and language: max 1 decimal, no trailing
 * zeros, locale decimal separator and grouping ("82,5" and "12.800" in Spanish).
 * Without a language: plain JS format ("82.5"), for logs and machine output.
 */
export function formatWeight(kg: number, unit: WeightUnit, language?: string): string {
  const value = roundForDisplay(kg, unit);
  if (!language) return Number.isInteger(value) ? String(value) : value.toFixed(1);
  return new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(value);
}

/** Weight for an editable field: locale decimal separator, never grouping ("1280,5"), so it parses back. */
export function formatWeightInput(kg: number, unit: WeightUnit, language: string): string {
  return new Intl.NumberFormat(language, { maximumFractionDigits: 1, useGrouping: false }).format(roundForDisplay(kg, unit));
}

/**
 * Parses user input like "82,5" or "82.5". Returns null when not a finite,
 * non-negative number. Spanish users type commas, so both separators are accepted.
 */
export function parseDecimalInput(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (normalized === '') return null;
  if (!/^\d*\.?\d*$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

export type LengthUnit = 'cm' | 'in';

/** Exact international inch. */
export const CM_PER_IN = 2.54;

/** Converts a stored centimetre value into the user's display unit. */
export function fromCm(cm: number, unit: LengthUnit): number {
  return unit === 'cm' ? cm : cm / CM_PER_IN;
}

/** Converts a value typed in the user's unit into canonical centimetres. */
export function toCm(value: number, unit: LengthUnit): number {
  return unit === 'cm' ? value : value * CM_PER_IN;
}

function roundLength(cm: number, unit: LengthUnit): number {
  const rounded = Math.round(fromCm(cm, unit) * 10) / 10;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** Length for display in the user's unit and language: max 1 decimal ("84,5"). */
export function formatLength(cm: number, unit: LengthUnit, language: string): string {
  return new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(roundLength(cm, unit));
}

/** Length for an editable field: never grouping, so it parses back. */
export function formatLengthInput(cm: number, unit: LengthUnit, language: string): string {
  return new Intl.NumberFormat(language, { maximumFractionDigits: 1, useGrouping: false }).format(roundLength(cm, unit));
}
