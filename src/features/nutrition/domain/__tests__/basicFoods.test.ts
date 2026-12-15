/**
 * @jest-environment node
 */
import {
  CIQUAL_GROUPS,
  diaryValue,
  displayValue,
  findBasicFood,
  formFromBasicFood,
  hasBelowLimitValues,
  normalizeForSearch,
  per100gForDiary,
  searchBasicFoods,
  type CiqualFood,
} from '../basicFoods';
import { CIQUAL_FOODS } from '../ciqualFoods.generated';
import { validateEntryForm } from '../entryForm';

const food = (code: string) => {
  const f = findBasicFood(CIQUAL_FOODS, code);
  if (!f) throw new Error(`missing ${code}`);
  return f;
};

describe('generated Ciqual dataset', () => {
  it('matches scripts/ciqual/selection.tsv (regenerate with build.py after editing it)', () => {
    // Loaded like src/test/nodeSqlite.ts: the app's TypeScript config has no Node types.
    const getBuiltin = (process as unknown as { getBuiltinModule: (id: string) => unknown }).getBuiltinModule;
    const fs = getBuiltin('node:fs') as { readFileSync: (path: string, encoding: 'utf8') => string };
    const tsv = fs.readFileSync(`${process.cwd()}/scripts/ciqual/selection.tsv`, 'utf8');
    const rows = tsv
      .split('\n')
      .filter((l: string) => l.trim() !== '' && !l.startsWith('#'))
      .map((l: string) => l.split('\t'));
    expect(CIQUAL_FOODS.map((f) => [f.code, f.group, f.state, f.es])).toEqual(rows.map((r: string[]) => [r[0], r[1], r[2], (r[3] ?? '').trim()]));
  });

  it('has unique codes, known groups, a published energy value and per-100 g values in range', () => {
    expect(new Set(CIQUAL_FOODS.map((f) => f.code)).size).toBe(CIQUAL_FOODS.length);
    for (const f of CIQUAL_FOODS) {
      expect(CIQUAL_GROUPS).toContain(f.group);
      expect(typeof f.kcal).toBe('number');
      expect(f.kcal as number).toBeGreaterThanOrEqual(0);
      expect(f.kcal as number).toBeLessThanOrEqual(900);
      for (const v of [f.proteinG, f.carbsG, f.fatG]) {
        if (typeof v === 'number') expect(v).toBeLessThanOrEqual(100);
        else if (typeof v === 'string') expect(v).toMatch(/^(traces|<\d+(\.\d+)?)$/);
      }
      expect(f.es.length).toBeGreaterThan(1);
      expect(f.en.length).toBeGreaterThan(1);
    }
  });

  it('copies the official values unchanged (spot checks against Table_Ciqual_2025_ENG_2025_11_03.xlsx)', () => {
    expect(food('36017')).toMatchObject({ en: 'Chicken, breast, without skin, raw', state: 'raw', kcal: 110, proteinG: 23.4, carbsG: 0, fatG: 1.5 });
    expect(food('36018')).toMatchObject({ state: 'cooked', kcal: 141, proteinG: 30.1, carbsG: 0, fatG: 2 });
    expect(food('9100')).toMatchObject({ en: 'Rice, white, raw', kcal: 350, proteinG: 7.38, carbsG: 77.5, fatG: 0.79 });
    expect(food('9104')).toMatchObject({ en: 'Rice, white, cooked, no added salt', kcal: 155, proteinG: 3.31, carbsG: 33.2, fatG: 0.7 });
    expect(food('20385')).toMatchObject({ kcal: 19.2, fatG: '<0.5' });
    expect(food('26043')).toMatchObject({ carbsG: 'traces', fatG: 0.57 });
  });
});

describe('values', () => {
  it('counts traces and below-limit values as 0 in the diary, keeps unknown as null', () => {
    expect(diaryValue(12.5)).toBe(12.5);
    expect(diaryValue('traces')).toBe(0);
    expect(diaryValue('<0.5')).toBe(0);
    expect(diaryValue(null)).toBeNull();
  });

  it('describes values for display', () => {
    expect(displayValue(3)).toEqual({ kind: 'number', value: 3 });
    expect(displayValue('<0.5')).toEqual({ kind: 'below', limit: 0.5 });
    expect(displayValue('traces')).toEqual({ kind: 'traces' });
    expect(displayValue(null)).toEqual({ kind: 'unknown' });
  });

  it('flags foods with traces or below-limit values', () => {
    expect(hasBelowLimitValues(food('20385'))).toBe(true);
    expect(hasBelowLimitValues(food('36017'))).toBe(false);
    expect(per100gForDiary(food('20385'))).toEqual({ kcal: 19.2, proteinG: 0.6, carbsG: 3.69, fatG: 0 });
  });
});

describe('searchBasicFoods', () => {
  it('ignores accents and case and matches word starts in any order', () => {
    expect(normalizeForSearch('Plátano, ÁRBOL')).toBe('platano arbol');
    const codes = searchBasicFoods(CIQUAL_FOODS, 'poll pech', 'es').map((f) => f.code);
    expect(codes).toEqual(['36017', '36018']);
    expect(searchBasicFoods(CIQUAL_FOODS, 'platano', 'es').map((f) => f.code)).toEqual(['13005']);
  });

  it('puts names starting with the query first and keeps raw before cooked', () => {
    const codes = searchBasicFoods(CIQUAL_FOODS, 'arroz', 'es').map((f) => f.code);
    expect(codes.slice(0, 2)).toEqual(['9100', '9104']);
    expect(codes).toEqual(['9100', '9104', '9102', '9103', '9119', '9125', '7352']);
  });

  it('searches the English name too, and English first in English', () => {
    expect(searchBasicFoods(CIQUAL_FOODS, 'chicken breast', 'es').map((f) => f.code)).toEqual(['36017', '36018']);
    expect(searchBasicFoods(CIQUAL_FOODS, 'pollo', 'en').map((f) => f.code)).toContain('36017');
  });

  it('filters by group and lists everything in a group when the query is empty', () => {
    const fish = searchBasicFoods(CIQUAL_FOODS, '', 'es', 'fish');
    expect(fish.length).toBe(CIQUAL_FOODS.filter((f) => f.group === 'fish').length);
    expect(fish.every((f) => f.group === 'fish')).toBe(true);
    expect(searchBasicFoods(CIQUAL_FOODS, 'pollo', 'es', 'fish')).toEqual([]);
    expect(searchBasicFoods(CIQUAL_FOODS, 'zzz', 'es')).toEqual([]);
  });
});

describe('formFromBasicFood', () => {
  it('prefills per-100 g values with a decimal comma and asks for the grams', () => {
    const form = formFromBasicFood(food('9104'), 'lunch', 'es');
    expect(form).toEqual({ name: 'Arroz blanco, cocido sin sal', meal: 'lunch', basis: 'per100g', grams: '', kcal: '155', protein: '3,31', carbs: '33,2', fat: '0,7' });
    expect(validateEntryForm(form)).toEqual({ ok: false, errors: { grams: 'required' } });
    const ok = validateEntryForm({ ...form, grams: '200' });
    expect(ok).toEqual({ ok: true, value: expect.objectContaining({ amountG: 200, kcal: 310, proteinG: 6.6, carbsG: 66.4, fatG: 1.4 }) });
  });

  it('uses the official English name in English and writes below-limit values as 0', () => {
    const form = formFromBasicFood(food('20385'), 'dinner', 'en');
    expect(form.name).toBe('Tomato, raw (average)');
    expect(form.fat).toBe('0');
  });

  it('never fills an unknown value', () => {
    const unknown: CiqualFood = { ...food('9104'), proteinG: null };
    expect(formFromBasicFood(unknown, 'lunch', 'es').protein).toBe('');
  });
});
