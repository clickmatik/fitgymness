import { filterCustomFoods, formFromCustomFood, inputFromCustomFood, validateCustomFood, type CustomFood, type CustomFoodInput } from '../customFoods';

const input = (over: Partial<CustomFoodInput> = {}): CustomFoodInput => ({ name: 'Granola casera', brand: '', kcal: '450', protein: '12,5', carbs: '60', fat: '18', servingG: '40', ...over });

describe('custom foods', () => {
  it('validates and parses the form (decimal comma, optional values)', () => {
    expect(validateCustomFood(input({ brand: '  Mía ' }))).toEqual({
      ok: true,
      value: { name: 'Granola casera', brand: 'Mía', per100g: { kcal: 450, proteinG: 12.5, carbsG: 60, fatG: 18 }, servingG: 40 },
    });
    expect(validateCustomFood(input({ protein: '', carbs: '', fat: '', servingG: '' }))).toMatchObject({ ok: true, value: { per100g: { kcal: 450, proteinG: null }, servingG: null } });
  });

  it('rejects bad input', () => {
    expect(validateCustomFood(input({ name: ' ' }))).toEqual({ ok: false, errors: { name: 'required' } });
    expect(validateCustomFood(input({ kcal: '950', fat: 'x', servingG: '0' }))).toEqual({ ok: false, errors: { kcal: 'tooLarge', fat: 'invalidNumber', servingG: 'invalidNumber' } });
    expect(validateCustomFood(input({ kcal: '', protein: '', carbs: '', fat: '' }))).toEqual({ ok: false, errors: { values: 'noValues' } });
    expect(validateCustomFood(input({ protein: '40', carbs: '50', fat: '20' }))).toEqual({ ok: false, errors: { values: 'macrosOver100' } });
  });

  const food: CustomFood = { id: 'c1', name: 'Granola casera', brand: 'Mía', per100g: { kcal: 450, proteinG: 12.5, carbsG: 60, fatG: null }, servingG: 40 };

  it('prefills the diary form per 100 g and round-trips the edit form', () => {
    expect(formFromCustomFood(food, 'snack')).toEqual({ name: 'Granola casera (Mía)', meal: 'snack', basis: 'per100g', grams: '40', kcal: '450', protein: '12,5', carbs: '60', fat: '' });
    const again = validateCustomFood(inputFromCustomFood(food));
    expect(again).toEqual({ ok: true, value: { name: food.name, brand: food.brand, per100g: food.per100g, servingG: food.servingG } });
  });

  it('filters by name and brand ignoring case and accents', () => {
    const list = [food, { ...food, id: 'c2', name: 'Pan de centeno', brand: null }];
    expect(filterCustomFoods(list, 'MIA').map((f) => f.id)).toEqual(['c1']);
    expect(filterCustomFoods(list, 'centeno pan').map((f) => f.id)).toEqual(['c2']);
    expect(filterCustomFoods(list, ' ')).toHaveLength(2);
  });
});
