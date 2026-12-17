/**
 * Body log: optional bodyweight and circumference measurements, one entry per local date.
 * Pure TS. Weight is stored in kilograms (shown in the user's unit); measurements in centimetres.
 * No targets, no BMI, no "good" or "bad" values: changes are shown as plain numbers.
 */
import { parseDecimalInput, toCm, toKg, type LengthUnit, type WeightUnit } from '@/lib/units';

export const BODY_MEASUREMENTS = ['waist', 'hip', 'chest', 'arm', 'thigh'] as const;
export type BodyMeasurement = (typeof BODY_MEASUREMENTS)[number];
export type BodyField = 'weight' | BodyMeasurement;
export const BODY_FIELDS: readonly BodyField[] = ['weight', ...BODY_MEASUREMENTS];

/** Plausible adult ranges; they only catch typos (e.g. 8,25 instead of 82,5). */
export const WEIGHT_KG_RANGE = [20, 400] as const;
export const MEASUREMENT_CM_RANGE = [10, 300] as const;

export type BodyValues = Record<BodyField, number | null>;

export interface BodyLog extends BodyValues {
  id: string;
  /** Local date (YYYY-MM-DD). */
  date: string;
  updatedAt: string;
}

export type BodyFieldError = 'invalid' | 'range';
export type BodyErrors = Partial<Record<BodyField, BodyFieldError>> & { empty?: true };

export const EMPTY_BODY_VALUES: BodyValues = { weight: null, waist: null, hip: null, chest: null, arm: null, thigh: null };

const round = (v: number, decimals: number) => {
  const f = 10 ** decimals;
  return Math.round(v * f) / f;
};

/**
 * Validates the typed texts ("82,5", "" for not measured). Weight is typed in `unit` and returned
 * in kg (2 decimals, so a lb value survives the round trip); measurements are typed in `lengthUnit`
 * and returned in cm (1 decimal: an inch value typed with 1 decimal still reads back the same).
 * At least one value is required.
 */
export function validateBodyEntry(
  texts: Partial<Record<BodyField, string>>,
  unit: WeightUnit,
  lengthUnit: LengthUnit = 'cm',
): { ok: true; values: BodyValues } | { ok: false; errors: BodyErrors } {
  const errors: BodyErrors = {};
  const values: BodyValues = { ...EMPTY_BODY_VALUES };
  for (const field of BODY_FIELDS) {
    const text = (texts[field] ?? '').trim();
    if (text === '') continue;
    const n = parseDecimalInput(text);
    if (n == null) {
      errors[field] = 'invalid';
      continue;
    }
    if (field === 'weight') {
      const kg = round(toKg(n, unit), 2);
      if (kg < WEIGHT_KG_RANGE[0] || kg > WEIGHT_KG_RANGE[1]) errors.weight = 'range';
      else values.weight = kg;
    } else {
      const cm = round(toCm(n, lengthUnit), 1);
      if (cm < MEASUREMENT_CM_RANGE[0] || cm > MEASUREMENT_CM_RANGE[1]) errors[field] = 'range';
      else values[field] = cm;
    }
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  if (BODY_FIELDS.every((f) => values[f] == null)) return { ok: false, errors: { empty: true } };
  return { ok: true, values };
}

/**
 * Two devices may each log the same date offline. Keeps one entry per date: the most recently
 * updated (then the highest id, so the choice is stable everywhere). Newest date first.
 */
export function latestPerDate<T extends { id: string; date: string; updatedAt: string }>(logs: readonly T[]): T[] {
  const best = new Map<string, T>();
  for (const l of logs) {
    const cur = best.get(l.date);
    if (!cur || l.updatedAt > cur.updatedAt || (l.updatedAt === cur.updatedAt && l.id > cur.id)) best.set(l.date, l);
  }
  return [...best.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export interface FieldChange {
  field: BodyField;
  /** Oldest entry with this value in the period. */
  first: { date: string; value: number };
  /** Newest entry with this value in the period. */
  last: { date: string; value: number };
  /** last − first, rounded (kg: 2 decimals, cm: 1); 0 with a single entry. */
  change: number;
  /** Entries with this value in the period. */
  entries: number;
}

/**
 * For each field logged in `logs`, the first and the latest value and the change between them.
 * Fields never logged are left out (an unmeasured value is never shown as zero).
 */
export function bodyChanges(logs: readonly BodyLog[]): FieldChange[] {
  const ordered = [...latestPerDate(logs)].reverse();
  const out: FieldChange[] = [];
  for (const field of BODY_FIELDS) {
    const withValue = ordered.filter((l) => l[field] != null);
    if (withValue.length === 0) continue;
    const a = withValue[0] as BodyLog;
    const b = withValue[withValue.length - 1] as BodyLog;
    const first = { date: a.date, value: a[field] as number };
    const last = { date: b.date, value: b[field] as number };
    const change = round(last.value - first.value, field === 'weight' ? 2 : 1);
    out.push({ field, first, last, change: Object.is(change, -0) ? 0 : change, entries: withValue.length });
  }
  return out;
}

/** The values of an entry that were measured, in field order. */
export const loggedFields = (log: BodyValues): BodyField[] => BODY_FIELDS.filter((f) => log[f] != null);
