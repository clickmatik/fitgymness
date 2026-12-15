import { addDays, dateFromKey, isDateKey, localDateKey } from '../dates';
import { validateEntryForm, type EntryFormInput } from '../entryForm';
import { coverage, groupByMeal, kcalFromMacros, kcalLooksInconsistent, macroEnergySplit, macrosIncomplete, scalePer100g, sumNutrients } from '../nutrients';
import type { DiaryEntry } from '../types';

const n = (kcal: number | null, proteinG: number | null, carbsG: number | null, fatG: number | null) => ({ kcal, proteinG, carbsG, fatG });

describe('scalePer100g', () => {
  it('scales label values to grams eaten, keeping unknowns unknown', () => {
    // 150 g of a food with 120 kcal, 3.5 P, 25 C, 0.9 F per 100 g
    expect(scalePer100g(n(120, 3.5, 25, 0.9), 150)).toEqual(n(180, 5.3, 37.5, 1.4));
    expect(scalePer100g(n(100, null, 10, null), 50)).toEqual(n(50, null, 5, null));
  });
});

describe('sumNutrients', () => {
  it('adds known values and counts missing ones (never assumes 0)', () => {
    const t = sumNutrients([n(200.25, 10, 20, 5), n(null, 3, null, 1), n(100, 0, 25, 0)]);
    expect(t).toEqual({ kcal: 300.3, proteinG: 13, carbsG: 45, fatG: 6, entries: 3, missing: { kcal: 1, proteinG: 0, carbsG: 1, fatG: 0 } });
    expect(sumNutrients([])).toMatchObject({ kcal: 0, entries: 0 });
  });
});

describe('macros', () => {
  it('derives kcal with Atwater factors (4/4/9)', () => {
    expect(kcalFromMacros(n(null, 10, 20, 5))).toBe(165);
    expect(kcalFromMacros(n(null, 10, null, 5))).toBeNull();
  });

  it('flags only large kcal/macro mismatches', () => {
    expect(kcalLooksInconsistent(n(170, 10, 20, 5))).toBe(false); // 165 implied
    expect(kcalLooksInconsistent(n(1650, 10, 20, 5))).toBe(true); // extra zero typo
    expect(kcalLooksInconsistent(n(20, 0, 0, 0))).toBe(false); // within 25 kcal
    expect(kcalLooksInconsistent(n(null, 10, 20, 5))).toBe(false);
  });

  it('splits energy by macro', () => {
    expect(macroEnergySplit({ proteinG: 25, carbsG: 50, fatG: 0 })).toEqual({ protein: 33, carbs: 67, fat: 0 });
    expect(macroEnergySplit({ proteinG: 0, carbsG: 0, fatG: 0 })).toBeNull();
  });
});

describe('groupByMeal', () => {
  it('returns every meal, in insertion order', () => {
    const e = (id: string, meal: DiaryEntry['meal']): DiaryEntry => ({ id, meal, date: '2026-12-15', name: id, amountG: null, source: 'manual', externalId: null, createdAt: '', ...n(null, null, null, null) });
    const g = groupByMeal([e('a', 'dinner'), e('b', 'breakfast'), e('c', 'dinner')]);
    expect(g.dinner.map((x) => x.id)).toEqual(['a', 'c']);
    expect(g.breakfast).toHaveLength(1);
    expect(g.lunch).toEqual([]);
    expect(g.snack).toEqual([]);
  });
});

describe('dates', () => {
  it('uses the local calendar day and survives month/year edges', () => {
    expect(localDateKey(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
    expect(dateFromKey('2026-12-15').getHours()).toBe(12);
  });

  it('validates keys', () => {
    expect(isDateKey('2026-12-15')).toBe(true);
    expect(isDateKey('2026-02-30')).toBe(false);
    expect(isDateKey('15/12/2026')).toBe(false);
  });
});

describe('validateEntryForm', () => {
  const base: EntryFormInput = { name: '  Yogur   natural ', meal: 'breakfast', basis: 'serving', grams: '', kcal: '', protein: '', carbs: '', fat: '' };

  it('accepts a name only (values optional, blanks stay unknown)', () => {
    expect(validateEntryForm(base)).toEqual({ ok: true, value: { name: 'Yogur natural', meal: 'breakfast', amountG: null, ...n(null, null, null, null) } });
  });

  it('parses comma decimals per serving', () => {
    const r = validateEntryForm({ ...base, kcal: '95', protein: '4,5', carbs: '6', fat: '5,2', grams: '125' });
    expect(r).toEqual({ ok: true, value: { name: 'Yogur natural', meal: 'breakfast', amountG: 125, ...n(95, 4.5, 6, 5.2) } });
  });

  it('scales per-100 g values and requires grams', () => {
    expect(validateEntryForm({ ...base, basis: 'per100g', kcal: '120' })).toEqual({ ok: false, errors: { grams: 'required' } });
    const r = validateEntryForm({ ...base, basis: 'per100g', grams: '150', kcal: '120', protein: '3,5', carbs: '25', fat: '0,9' });
    expect(r).toEqual({ ok: true, value: { name: 'Yogur natural', meal: 'breakfast', amountG: 150, ...n(180, 5.3, 37.5, 1.4) } });
  });

  it('reports field errors', () => {
    const r = validateEntryForm({ ...base, name: ' ', kcal: 'abc', protein: '-1', fat: '2000', grams: '0' });
    expect(r).toEqual({ ok: false, errors: { name: 'required', kcal: 'invalidNumber', protein: 'invalidNumber', fat: 'tooLarge', grams: 'invalidNumber' } });
    expect(validateEntryForm({ ...base, name: 'x'.repeat(121) })).toEqual({ ok: false, errors: { name: 'tooLong' } });
  });

  it('rejects impossible per-100 g values and oversized scaled totals', () => {
    expect(validateEntryForm({ ...base, basis: 'per100g', grams: '100', protein: '120' })).toEqual({ ok: false, errors: { protein: 'tooLarge' } });
    expect(validateEntryForm({ ...base, basis: 'per100g', grams: '5000', kcal: '900' })).toEqual({ ok: false, errors: { grams: 'tooLarge' } });
  });
});

describe('coverage', () => {
  const e = (kcal: number | null, proteinG: number | null, carbsG: number | null = null, fatG: number | null = null) => ({ kcal, proteinG, carbsG, fatG });
  it('tells full, partial and missing totals apart so unknown is never shown as 0', () => {
    const t = sumNutrients([e(233, 8), e(100, null)]);
    expect(coverage(t, 'kcal')).toBe('full');
    expect(coverage(t, 'proteinG')).toBe('partial');
    expect(coverage(t, 'carbsG')).toBe('none');
    expect(macrosIncomplete(t)).toBe(true);
    expect(macrosIncomplete(sumNutrients([e(100, 1, 2, 3)]))).toBe(false);
    expect(coverage(sumNutrients([]), 'kcal')).toBe('full');
  });
});
