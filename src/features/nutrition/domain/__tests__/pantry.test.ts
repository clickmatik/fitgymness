import {
  cookWithPantry,
  daysUntil,
  expiryInputText,
  expiryStatus,
  pantryUsage,
  locationForCategory,
  pantryFromBought,
  pantryInputFromItem,
  pantrySections,
  parseExpiryInput,
  planPantryAdd,
  quickExpiryDates,
  shoppingFromPantry,
  subtractPantry,
  validatePantryInput,
  type PantryItem,
} from '../pantry';
import type { ShoppingAddition } from '../shopping';

const TODAY = '2026-12-17';
const item = (p: Partial<PantryItem> & { id: string; name: string }): PantryItem => ({ amount: null, unit: null, location: 'pantry', expiresOn: null, updatedAt: 'T', ...p });
const line = (name: string, amount: number | null, unit: ShoppingAddition['unit'] = amount == null ? null : 'g'): ShoppingAddition => ({ name, amount, unit, category: 'other' });

describe('dates', () => {
  it('counts calendar days', () => {
    expect(daysUntil('2026-12-17', '2026-12-20')).toBe(3);
    expect(daysUntil('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysUntil('2026-12-17', '2026-12-10')).toBe(-7);
    expect(daysUntil('2026-03-28', '2026-03-30')).toBe(2);
  });

  it('parses day-first dates with or without year', () => {
    expect(parseExpiryInput('', TODAY)).toEqual({ ok: true, value: null });
    expect(parseExpiryInput(' 20/12/2026 ', TODAY)).toEqual({ ok: true, value: '2026-12-20' });
    expect(parseExpiryInput('5-1-27', TODAY)).toEqual({ ok: true, value: '2027-01-05' });
    expect(parseExpiryInput('5.1', TODAY)).toEqual({ ok: true, value: '2027-01-05' }); // January already gone this year → next one
    expect(parseExpiryInput('1 12', TODAY)).toEqual({ ok: true, value: '2026-12-01' }); // 16 days ago: this year (expired)
    expect(parseExpiryInput('29/2', TODAY)).toEqual({ ok: true, value: '2028-02-29' });
  });

  it('rejects impossible or far dates', () => {
    expect(parseExpiryInput('31/2/2027', TODAY)).toEqual({ ok: false, error: 'invalidDate' });
    expect(parseExpiryInput('mañana', TODAY)).toEqual({ ok: false, error: 'invalidDate' });
    expect(parseExpiryInput('2026-12-20', TODAY)).toEqual({ ok: false, error: 'invalidDate' });
    expect(parseExpiryInput('1/1/2040', TODAY)).toEqual({ ok: false, error: 'outOfRange' });
    expect(parseExpiryInput('1/1/2025', TODAY)).toEqual({ ok: false, error: 'outOfRange' });
  });

  it('round-trips the edit text', () => {
    expect(expiryInputText('2027-01-05')).toBe('5/1/2027');
    expect(expiryInputText(null)).toBe('');
    expect(parseExpiryInput(expiryInputText('2027-01-05'), TODAY)).toEqual({ ok: true, value: '2027-01-05' });
  });

  it('describes where a date stands', () => {
    expect(expiryStatus(null, TODAY)).toEqual({ kind: 'none' });
    expect(expiryStatus('2026-12-15', TODAY)).toEqual({ kind: 'expired', days: 2 });
    expect(expiryStatus(TODAY, TODAY)).toEqual({ kind: 'today', days: 0 });
    expect(expiryStatus('2026-12-20', TODAY)).toEqual({ kind: 'soon', days: 3 });
    expect(expiryStatus('2026-12-21', TODAY)).toEqual({ kind: 'later', days: 4 });
  });

  it('offers quick dates, keeping month ends real', () => {
    expect(quickExpiryDates(TODAY).map((q) => q.date)).toEqual(['2026-12-20', '2026-12-24', '2027-01-17']);
    expect(quickExpiryDates('2027-01-31')[2]?.date).toBe('2027-02-28');
  });
});

describe('validatePantryInput', () => {
  const base = { name: ' Arroz  redondo ', amount: '1', unit: 'kg' as const, location: 'pantry' as const, expiry: '' };
  it('accepts a clean item', () => {
    expect(validatePantryInput(base, TODAY)).toEqual({ ok: true, value: { name: 'Arroz redondo', amount: 1000, unit: 'g', location: 'pantry', expiresOn: null } });
    expect(validatePantryInput({ ...base, amount: '', expiry: '24/12' }, TODAY)).toEqual({
      ok: true,
      value: { name: 'Arroz redondo', amount: null, unit: null, location: 'pantry', expiresOn: '2026-12-24' },
    });
  });
  it('reports every bad field', () => {
    expect(validatePantryInput({ ...base, name: ' ', amount: '0', expiry: '40/1' }, TODAY)).toEqual({ ok: false, errors: { name: 'required', amount: 'invalidNumber', expiry: 'invalidDate' } });
    expect(validatePantryInput({ ...base, name: 'x'.repeat(81), amount: '101' }, TODAY)).toEqual({ ok: false, errors: { name: 'tooLong', amount: 'tooLarge' } });
  });
  it('fills the edit form', () => {
    expect(pantryInputFromItem(item({ id: 'a', name: 'Leche', amount: 1500, unit: 'ml', location: 'fridge', expiresOn: '2026-12-24' }), String)).toEqual({
      name: 'Leche',
      amount: '1.5',
      unit: 'l',
      location: 'fridge',
      expiry: '24/12/2026',
    });
    expect(pantryInputFromItem(null, String)).toEqual({ name: '', amount: '', unit: 'unit', location: 'pantry', expiry: '' });
  });
});

describe('pantrySections', () => {
  it('puts dated-soon items first (oldest first), then each place by name', () => {
    const items = [
      item({ id: '1', name: 'Yogur', location: 'fridge', expiresOn: '2026-12-19' }),
      item({ id: '2', name: 'Arroz', location: 'pantry' }),
      item({ id: '3', name: 'Pollo', location: 'fridge', expiresOn: '2026-12-16' }),
      item({ id: '4', name: 'Guisantes', location: 'freezer', expiresOn: '2027-03-01' }),
      item({ id: '5', name: 'atún', location: 'pantry', expiresOn: '2027-06-01' }),
    ];
    expect(pantrySections(items, TODAY, 'es').map((s) => [s.key, s.items.map((i) => i.name)])).toEqual([
      ['soon', ['Pollo', 'Yogur']],
      ['pantry', ['Arroz', 'atún']],
      ['freezer', ['Guisantes']],
    ]);
  });
});

describe('planPantryAdd', () => {
  const existing = [
    item({ id: 'rice', name: 'Arroz', amount: 500, unit: 'g' }),
    item({ id: 'milk', name: 'Leche', amount: 1000, unit: 'ml', location: 'fridge', expiresOn: '2026-12-24' }),
    item({ id: 'salt', name: 'Sal' }),
  ];
  it('adds up undated same-place items and keeps dated packs apart', () => {
    const plan = planPantryAdd(existing, [
      { name: 'arroz', amount: 1000, unit: 'g', location: 'pantry', expiresOn: null },
      { name: 'Arroz', amount: 2, unit: 'unit', location: 'pantry', expiresOn: null },
      { name: 'Leche', amount: 1000, unit: 'ml', location: 'fridge', expiresOn: null },
      { name: 'Sal', amount: null, unit: null, location: 'pantry', expiresOn: null },
      { name: 'Huevos', amount: 6, unit: 'unit', location: 'fridge', expiresOn: null },
      { name: 'huevos', amount: 6, unit: 'unit', location: 'fridge', expiresOn: null },
    ]);
    expect(plan.updates).toEqual([{ id: 'rice', amount: 1500 }]);
    expect(plan.inserts).toEqual([
      { name: 'Arroz', amount: 2, unit: 'unit', location: 'pantry', expiresOn: null },
      { name: 'Leche', amount: 1000, unit: 'ml', location: 'fridge', expiresOn: null },
      { name: 'Huevos', amount: 12, unit: 'unit', location: 'fridge', expiresOn: null },
    ]);
  });
  it('never sums a dated item or past the cap', () => {
    expect(planPantryAdd([item({ id: 'r', name: 'Arroz', amount: 99_000, unit: 'g' })], [{ name: 'Arroz', amount: 5000, unit: 'g', location: 'pantry', expiresOn: null }]).updates).toEqual([
      { id: 'r', amount: 100_000 },
    ]);
    expect(planPantryAdd(existing, [{ name: 'Leche', amount: 1000, unit: 'ml', location: 'fridge', expiresOn: '2026-12-24' }]).inserts).toHaveLength(1);
  });
});

describe('shopping ↔ pantry', () => {
  it('moves bought food to a sensible place and skips household products', () => {
    const res = pantryFromBought([
      { id: 'a', name: 'Guisantes', amount: 400, unit: 'g', category: 'frozen', checked: true },
      { id: 'b', name: 'Leche', amount: 1000, unit: 'ml', category: 'dairyEggs', checked: true },
      { id: 'c', name: 'Lejía', amount: null, unit: null, category: 'household', checked: true },
      { id: 'd', name: 'Pan', amount: null, unit: null, category: 'bakery', checked: false },
      { id: 'e', name: 'Tomates', amount: 1000, unit: 'g', category: 'produce', checked: true },
    ]);
    expect(res.ids).toEqual(['a', 'b', 'e']);
    expect(res.values.map((v) => v.location)).toEqual(['freezer', 'fridge', 'pantry']);
    expect(res.skipped).toBe(1);
    expect(locationForCategory('meatFish')).toBe('fridge');
  });
  it('puts a finished item back on the list without a quantity', () => {
    expect(shoppingFromPantry({ name: 'Guisantes', location: 'freezer' })).toEqual({ name: 'Guisantes', amount: null, unit: null, category: 'frozen' });
    expect(shoppingFromPantry({ name: 'Arroz', location: 'pantry' })).toEqual({ name: 'Arroz', amount: null, unit: null, category: 'other' });
  });
});

describe('subtractPantry', () => {
  const pantry = [
    item({ id: '1', name: 'Lentejas', amount: 200, unit: 'g' }),
    item({ id: '2', name: 'lentejas', amount: 100, unit: 'g', expiresOn: '2027-02-01' }),
    item({ id: '3', name: 'Sal' }),
    item({ id: '4', name: 'Nata', amount: 200, unit: 'ml', location: 'fridge', expiresOn: '2026-12-16' }),
    item({ id: '5', name: 'Aceite', amount: 1000, unit: 'ml' }),
  ];
  it('subtracts once across lines, treats "some" as covered and ignores expired items', () => {
    const res = subtractPantry([line('Lentejas', 250), line('Lentejas', 100), line('Sal', 5), line('Nata', 200, 'ml'), line('Aceite', 30), line('Cebolla', 150)], pantry, TODAY);
    expect(res).toEqual([
      { addition: null, have: { amount: 250, unit: 'g' } },
      { addition: line('Lentejas', 50), have: { amount: 50, unit: 'g' } },
      { addition: null, have: { amount: null, unit: null } },
      { addition: line('Nata', 200, 'ml'), have: null },
      // Oil in ml never covers oil in g.
      { addition: line('Aceite', 30), have: null },
      { addition: line('Cebolla', 150), have: null },
    ]);
  });
  it('changes nothing with an empty pantry', () => {
    expect(subtractPantry([line('Arroz', 100)], [], TODAY)).toEqual([{ addition: line('Arroz', 100), have: null }]);
  });
});

describe('cookWithPantry', () => {
  const today = '2026-12-19';
  const recipes = [
    { id: 'r1', name: 'Lentejas', ingredients: [{ name: 'Lentejas' }, { name: 'Cebolla' }, { name: 'Zanahoria' }, { name: 'cebolla' }] },
    { id: 'r2', name: 'Tortilla', ingredients: [{ name: 'Huevos' }, { name: 'Patatas' }] },
    { id: 'r3', name: 'Ensalada', ingredients: [{ name: 'Lechuga' }] },
    { id: 'r4', name: 'Vacía', ingredients: [] },
  ];
  const pantry = [
    item({ id: 'p1', name: 'lentejas' }),
    item({ id: 'p2', name: 'Cebolla', expiresOn: '2026-12-20' }),
    item({ id: 'p3', name: 'Huevos' }),
    item({ id: 'p4', name: 'Patatas' }),
    item({ id: 'p5', name: 'Lechuga', expiresOn: '2026-12-10' }), // past its date: does not count
  ];

  it('ranks recipes by missing ingredients, flags what to use soon, skips those with nothing at home', () => {
    const out = cookWithPantry(recipes, pantry, today, 'es');
    expect(out.map((o) => [o.recipeId, o.have, o.total, o.missing, o.usesSoon])).toEqual([
      ['r2', 2, 2, [], false],
      ['r1', 2, 3, ['Zanahoria'], true],
    ]);
  });
});

describe('pantryUsage', () => {
  const item = (id: string, name: string, amount: number | null, unit: 'g' | 'unit' | null, expiresOn: string | null = null) =>
    ({ id, name, amount, unit, location: 'pantry' as const, expiresOn, updatedAt: '' });
  it('takes the scaled grams from matching items, earliest date first, never below zero', () => {
    const pantry = [item('a', 'Arroz', 300, 'g', '2027-03-01'), item('b', 'arroz ', 500, 'g', '2027-01-10'), item('c', 'Tomate', 2, 'unit'), item('d', 'Sal', null, null), item('e', 'Arroz', 900, 'g', '2026-12-01')];
    const uses = pantryUsage([{ name: 'Arroz', amountG: 400 }, { name: 'Tomate', amountG: 200 }, { name: 'Sal', amountG: 5 }], 4, 6, pantry, '2026-12-24');
    // 400 g for 4 servings → 600 g for 6: 500 from b (earlier date), 100 from a; e is past its date.
    expect(uses).toEqual([
      { itemId: 'b', name: 'arroz ', before: 500, after: 0, unit: 'g' },
      { itemId: 'a', name: 'Arroz', before: 300, after: 200, unit: 'g' },
    ]);
    expect(pantryUsage([{ name: 'Arroz', amountG: 100 }], 1, 1, [], '2026-12-24')).toEqual([]);
  });
});
