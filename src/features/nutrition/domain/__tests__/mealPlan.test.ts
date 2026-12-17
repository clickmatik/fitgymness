import { planWeek, repeatPreviousWeek, shoppingFromPlan, validatePlanInput, weekDates, weekFromParam, weekStartOf, type PlanItem } from '../mealPlan';

const item = (p: Partial<PlanItem> & { id: string; date: string }): PlanItem => ({ meal: 'lunch', recipeId: null, title: 'Algo', servings: 1, updatedAt: 'T', ...p });

describe('weeks', () => {
  it('finds the Monday of any day (Sunday belongs to the week before)', () => {
    expect(weekStartOf('2026-12-17')).toBe('2026-12-14'); // Thursday
    expect(weekStartOf('2026-12-14')).toBe('2026-12-14'); // Monday
    expect(weekStartOf('2026-12-20')).toBe('2026-12-14'); // Sunday
    expect(weekStartOf('2027-01-01')).toBe('2026-12-28'); // across the year
  });
  it('lists the seven days and reads a week param', () => {
    expect(weekDates('2026-12-28')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
    expect(weekFromParam('2026-12-24', '2026-12-17')).toBe('2026-12-21');
    expect(weekFromParam('nope', '2026-12-17')).toBe('2026-12-14');
    expect(weekFromParam(undefined, '2026-12-17')).toBe('2026-12-14');
  });
});

describe('validatePlanInput', () => {
  it('accepts a title and 0,5–20 servings', () => {
    expect(validatePlanInput({ title: '  Cena  fuera ', servings: '1,5', recipeId: null })).toEqual({ ok: true, value: { title: 'Cena fuera', servings: 1.5, recipeId: null } });
  });
  it('rejects empty/long titles and bad servings', () => {
    expect(validatePlanInput({ title: '', servings: '1', recipeId: null })).toEqual({ ok: false, errors: { title: 'required' } });
    expect(validatePlanInput({ title: 'x'.repeat(81), servings: '0,4', recipeId: null })).toEqual({ ok: false, errors: { title: 'tooLong', servings: 'servingsInvalid' } });
    expect(validatePlanInput({ title: 'A', servings: '21', recipeId: null }).ok).toBe(false);
  });
});

describe('planWeek', () => {
  it('lays out every day and meal, empty ones included', () => {
    const week = planWeek([item({ id: 'a', date: '2026-12-15', meal: 'dinner' }), item({ id: 'b', date: '2026-12-22' })], '2026-12-14');
    expect(week).toHaveLength(7);
    expect(week[1]?.meals.map((m) => [m.meal, m.items.map((i) => i.id)])).toEqual([
      ['breakfast', []],
      ['lunch', []],
      ['dinner', ['a']],
      ['snack', []],
    ]);
    expect(week.flatMap((d) => d.meals.flatMap((m) => m.items)).map((i) => i.id)).toEqual(['a']);
  });
});

describe('shoppingFromPlan', () => {
  const recipes = [{ id: 'r1', servings: 4, ingredients: [{ id: 'i1', name: 'Lentejas', amountG: 300, per100g: { kcal: null, proteinG: null, carbsG: null, fatG: null }, source: 'manual' as const, externalId: null }] }];
  it('scales each planned recipe to its servings; reports free text and missing recipes', () => {
    const items = [
      item({ id: 'a', date: '2026-12-14', recipeId: 'r1', title: 'Lentejas', servings: 2 }),
      item({ id: 'b', date: '2026-12-16', recipeId: 'r1', title: 'Lentejas', servings: 4 }),
      item({ id: 'c', date: '2026-12-17', title: 'Cena fuera' }),
      item({ id: 'd', date: '2026-12-18', recipeId: 'gone', title: 'Paella' }),
      item({ id: 'e', date: '2026-12-19', recipeId: 'gone', title: 'Paella' }),
    ];
    expect(shoppingFromPlan(items, recipes)).toEqual({
      additions: [
        { name: 'Lentejas', amount: 150, unit: 'g', category: 'other' },
        { name: 'Lentejas', amount: 300, unit: 'g', category: 'other' },
      ],
      missing: ['Paella'],
      freeText: 1,
    });
    expect(shoppingFromPlan(items, recipes, new Set(['a', 'c'])).additions.map((a) => a.amount)).toEqual([300]);
  });
});

describe('repeatPreviousWeek', () => {
  it('moves last week forward seven days, skipping what the slot already has', () => {
    const previous = [
      item({ id: 'p1', date: '2026-12-07', title: 'Lentejas', recipeId: 'r1', servings: 2 }),
      item({ id: 'p2', date: '2026-12-13', meal: 'dinner', title: 'Pizza' }),
      item({ id: 'p0', date: '2026-12-06', title: 'Too old' }),
    ];
    const current = [item({ id: 'c1', date: '2026-12-14', title: 'lentejas' })];
    expect(repeatPreviousWeek(previous, current, '2026-12-14')).toEqual([{ date: '2026-12-20', meal: 'dinner', recipeId: null, title: 'Pizza', servings: 1 }]);
  });
  it('fills a slot only up to its limit', () => {
    const previous = Array.from({ length: 8 }, (_, i) => item({ id: `p${i}`, date: '2026-12-07', title: `Plato ${i}` }));
    expect(repeatPreviousWeek(previous, [], '2026-12-14')).toHaveLength(6);
  });
});
