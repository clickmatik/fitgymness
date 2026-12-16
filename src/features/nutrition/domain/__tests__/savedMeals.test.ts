import { entriesFromSavedMeal, itemsFromEntries, SAVED_MEAL_ITEMS_MAX, suggestedName, validateSavedMeal } from '../savedMeals';
import type { DiaryEntry } from '../types';

const entry = (over: Partial<DiaryEntry>): DiaryEntry => ({
  id: 'e',
  date: '2026-12-16',
  meal: 'breakfast',
  name: 'Avena',
  amountG: 60,
  kcal: 233,
  proteinG: 8,
  carbsG: 36,
  fatG: 4,
  source: 'ciqual',
  externalId: '9310',
  createdAt: 'x',
  ...over,
});

describe('saved meals', () => {
  it('validates the name and the number of items', () => {
    expect(validateSavedMeal('  Desayuno   habitual ', 2)).toEqual({ ok: true, name: 'Desayuno habitual' });
    expect(validateSavedMeal(' ', 2)).toEqual({ ok: false, error: 'nameEmpty' });
    expect(validateSavedMeal('x'.repeat(61), 2)).toEqual({ ok: false, error: 'nameTooLong' });
    expect(validateSavedMeal('A', 0)).toEqual({ ok: false, error: 'noItems' });
    expect(validateSavedMeal('A', SAVED_MEAL_ITEMS_MAX + 1)).toEqual({ ok: false, error: 'tooManyItems' });
  });

  it('copies entries with their source and logs them back into any meal', () => {
    const items = itemsFromEntries([entry({}), entry({ name: 'Café', amountG: null, kcal: null, proteinG: null, carbsG: null, fatG: null, source: 'manual', externalId: null })]);
    expect(items).toEqual([
      { name: 'Avena', amountG: 60, kcal: 233, proteinG: 8, carbsG: 36, fatG: 4, source: 'ciqual', externalId: '9310' },
      { name: 'Café', amountG: null, kcal: null, proteinG: null, carbsG: null, fatG: null, source: 'manual', externalId: null },
    ]);
    const logged = entriesFromSavedMeal({ items }, 'snack');
    expect(logged[0]).toEqual({
      entry: { name: 'Avena', meal: 'snack', amountG: 60, kcal: 233, proteinG: 8, carbsG: 36, fatG: 4 },
      origin: { source: 'ciqual', externalId: '9310' },
    });
    expect(logged[1]?.origin).toEqual({ source: 'manual' });
    expect(logged[1]?.entry.kcal).toBeNull(); // unknown stays unknown
  });

  it('suggests a unique name', () => {
    expect(suggestedName('Desayuno', [])).toBe('Desayuno');
    expect(suggestedName('Desayuno', ['desayuno', 'Desayuno 2'])).toBe('Desayuno 3');
  });
});
