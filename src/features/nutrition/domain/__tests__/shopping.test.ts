import {
  additionsFromRecipe,
  displayQuantity,
  inputFromItem,
  parseServingsToBuy,
  planAdd,
  shoppingKey,
  shoppingSections,
  toStoredQuantity,
  validateShoppingInput,
  type ShoppingItem,
} from '../shopping';

const item = (p: Partial<ShoppingItem> & { id: string; name: string }): ShoppingItem => ({ amount: null, unit: null, category: 'other', checked: false, updatedAt: 'T', ...p });

describe('quantities', () => {
  it('stores kg as g and l as ml, shows large amounts back in kg / l', () => {
    expect(toStoredQuantity(1.25, 'kg')).toEqual({ amount: 1250, unit: 'g' });
    expect(toStoredQuantity(0.5, 'l')).toEqual({ amount: 500, unit: 'ml' });
    expect(toStoredQuantity(2, 'unit')).toEqual({ amount: 2, unit: 'unit' });
    expect(displayQuantity(1250, 'g')).toEqual({ amount: 1.25, unit: 'kg' });
    expect(displayQuantity(999, 'g')).toEqual({ amount: 999, unit: 'g' });
    expect(displayQuantity(1500, 'ml')).toEqual({ amount: 1.5, unit: 'l' });
    expect(displayQuantity(12, 'unit')).toEqual({ amount: 12, unit: 'unit' });
  });

  it('round-trips through the edit form', () => {
    const text = (n: number) => String(n).replace('.', ',');
    expect(inputFromItem({ name: 'Arroz', amount: 1500, unit: 'g', category: 'pantry' }, text)).toEqual({ name: 'Arroz', amount: '1,5', unit: 'kg', category: 'pantry' });
    expect(inputFromItem({ name: 'Sal', amount: null, unit: null, category: 'other' }, text)).toEqual({ name: 'Sal', amount: '', unit: 'unit', category: 'other' });
    expect(inputFromItem(null, text).name).toBe('');
  });
});

describe('validateShoppingInput', () => {
  const base = { name: ' Leche  entera ', amount: '', unit: 'l' as const, category: 'dairyEggs' as const };
  it('accepts a name alone (no quantity)', () => {
    expect(validateShoppingInput(base)).toEqual({ ok: true, value: { name: 'Leche entera', amount: null, unit: null, category: 'dairyEggs' } });
  });
  it('accepts a quantity with comma decimals', () => {
    expect(validateShoppingInput({ ...base, amount: '1,5' })).toEqual({ ok: true, value: { name: 'Leche entera', amount: 1500, unit: 'ml', category: 'dairyEggs' } });
  });
  it('rejects empty or long names and bad quantities', () => {
    expect(validateShoppingInput({ ...base, name: '  ' })).toEqual({ ok: false, errors: { name: 'required' } });
    expect(validateShoppingInput({ ...base, name: 'x'.repeat(81) })).toEqual({ ok: false, errors: { name: 'tooLong' } });
    expect(validateShoppingInput({ ...base, amount: 'abc' })).toEqual({ ok: false, errors: { amount: 'invalidNumber' } });
    expect(validateShoppingInput({ ...base, amount: '0' })).toEqual({ ok: false, errors: { amount: 'invalidNumber' } });
    expect(validateShoppingInput({ ...base, amount: '101' })).toEqual({ ok: false, errors: { amount: 'tooLarge' } });
    expect(validateShoppingInput({ ...base, unit: 'unit', amount: '1000' })).toEqual({ ok: false, errors: { amount: 'tooLarge' } });
  });
});

describe('planAdd', () => {
  it('ignores case, accents and spacing in names', () => {
    expect(shoppingKey('  Plátanos ')).toBe(shoppingKey('platanos'));
  });

  it('adds up the same product in the same unit, only into pending items', () => {
    const existing = [item({ id: 'a', name: 'Lentejas', amount: 300, unit: 'g', category: 'pantry' }), item({ id: 'b', name: 'Tomate', amount: 200, unit: 'g', checked: true })];
    const plan = planAdd(existing, [
      { name: 'lentejas', amount: 150, unit: 'g', category: 'other' },
      { name: 'Lentejas', amount: 50, unit: 'g', category: 'other' },
      { name: 'Tomate', amount: 100, unit: 'g', category: 'other' },
    ]);
    expect(plan.updates).toEqual([{ id: 'a', amount: 500 }]);
    // The bought tomato is not reused (that purchase is done).
    expect(plan.inserts).toEqual([{ name: 'Tomate', amount: 100, unit: 'g', category: 'other' }]);
  });

  it('never adds a quantity to a line without one (and vice versa)', () => {
    const existing = [item({ id: 'a', name: 'Huevos' })];
    const plan = planAdd(existing, [
      { name: 'Huevos', amount: 6, unit: 'unit', category: 'other' },
      { name: 'huevos', amount: null, unit: null, category: 'other' },
      { name: 'Leche', amount: 1000, unit: 'ml', category: 'other' },
      { name: 'Leche', amount: 500, unit: 'ml', category: 'other' },
    ]);
    expect(plan.updates).toEqual([]);
    expect(plan.inserts).toEqual([
      { name: 'Huevos', amount: 6, unit: 'unit', category: 'other' },
      { name: 'Leche', amount: 1500, unit: 'ml', category: 'other' },
    ]);
  });

  it('reuses the category the product had before; an explicit category wins', () => {
    const existing = [item({ id: 'a', name: 'Pan', category: 'bakery', checked: true })];
    expect(planAdd(existing, [{ name: 'pan', amount: 1, unit: 'unit', category: 'other' }]).inserts[0]?.category).toBe('bakery');
    expect(planAdd(existing, [{ name: 'pan', amount: 1, unit: 'unit', category: 'frozen' }]).inserts[0]?.category).toBe('frozen');
  });

  it('caps a sum at the largest quantity', () => {
    const plan = planAdd([item({ id: 'a', name: 'Agua', amount: 99_000, unit: 'ml' })], [{ name: 'Agua', amount: 5000, unit: 'ml', category: 'other' }]);
    expect(plan.updates).toEqual([{ id: 'a', amount: 100_000 }]);
  });
});

describe('additionsFromRecipe', () => {
  const ingredients = [
    { id: 'i1', name: 'Lentejas secas', amountG: 300 },
    { id: 'i2', name: 'Sal', amountG: 5 },
    { id: 'i3', name: 'Aceite', amountG: 12.5 },
  ];
  it('scales grams to the servings chosen, whole grams, at least 1 g', () => {
    expect(additionsFromRecipe(ingredients, 4, 2)).toEqual([
      { name: 'Lentejas secas', amount: 150, unit: 'g', category: 'other' },
      { name: 'Sal', amount: 3, unit: 'g', category: 'other' },
      { name: 'Aceite', amount: 6, unit: 'g', category: 'other' },
    ]);
    expect(additionsFromRecipe([{ id: 'x', name: 'Pimienta', amountG: 0.5 }], 4, 1)[0]?.amount).toBe(1);
  });
  it('skips excluded ingredients', () => {
    expect(additionsFromRecipe(ingredients, 4, 4, new Set(['i2'])).map((a) => a.name)).toEqual(['Lentejas secas', 'Aceite']);
  });
});

describe('shoppingSections', () => {
  it('groups pending items by category in fixed order, bought ones last', () => {
    const items = [
      item({ id: '1', name: 'Yogur', category: 'dairyEggs' }),
      item({ id: '2', name: 'manzanas', category: 'produce' }),
      item({ id: '3', name: 'Ajo', category: 'produce' }),
      item({ id: '4', name: 'Leche', category: 'dairyEggs', checked: true }),
      item({ id: '5', name: 'Bolsas', category: 'other' }),
    ];
    expect(shoppingSections(items, 'es').map((s) => [s.key, s.items.map((i) => i.name)])).toEqual([
      ['produce', ['Ajo', 'manzanas']],
      ['dairyEggs', ['Yogur']],
      ['other', ['Bolsas']],
      ['bought', ['Leche']],
    ]);
    expect(shoppingSections([], 'es')).toEqual([]);
  });
});

describe('parseServingsToBuy', () => {
  it('accepts 0,5 – 200 servings', () => {
    expect(parseServingsToBuy('8')).toBe(8);
    expect(parseServingsToBuy('2,5')).toBe(2.5);
    expect(parseServingsToBuy('0,4')).toBeNull();
    expect(parseServingsToBuy('201')).toBeNull();
    expect(parseServingsToBuy('x')).toBeNull();
  });
});
