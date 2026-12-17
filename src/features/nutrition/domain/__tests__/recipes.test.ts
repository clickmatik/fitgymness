import type { CiqualFood } from '../basicFoods';
import type { FoodProduct } from '../foodSearch';
import {
  upsertIngredient,
  entryFromRecipe,
  filterRecipes,
  ingredientOrigin,
  inputFromIngredient,
  parseLogServings,
  prefillFromPick,
  recipeTotals,
  validateIngredient,
  validateRecipe,
  type RecipeIngredient,
} from '../recipes';

const ing = (name: string, amountG: number, kcal: number | null, proteinG: number | null, carbsG: number | null, fatG: number | null): RecipeIngredient => ({
  id: `id-${name}`,
  name,
  amountG,
  per100g: { kcal, proteinG, carbsG, fatG },
  source: 'manual',
  externalId: null,
});

const lentejas = [ing('Lentejas', 300, 340, 24, 50, 1.5), ing('Chorizo', 100, 450, 24, 2, 38), ing('Zanahoria', 150, 40, 1, 8, 0.2)];

describe('validateRecipe', () => {
  it('accepts a name, whole servings 1–50 and ingredients', () => {
    expect(validateRecipe('  Lentejas   de la abuela ', '4', 3)).toEqual({ ok: true, name: 'Lentejas de la abuela', servings: 4 });
  });

  it('reports every problem', () => {
    expect(validateRecipe(' ', '0', 0)).toEqual({ ok: false, errors: ['nameEmpty', 'servingsInvalid', 'noIngredients'] });
    expect(validateRecipe('x'.repeat(81), '2,5', 41)).toEqual({ ok: false, errors: ['nameTooLong', 'servingsInvalid', 'tooManyIngredients'] });
    expect(validateRecipe('Sopa', '51', 1)).toEqual({ ok: false, errors: ['servingsInvalid'] });
    expect(validateRecipe('Sopa', '', 1)).toEqual({ ok: false, errors: ['servingsInvalid'] });
  });
});

describe('validateIngredient', () => {
  const base = { name: 'Arroz', grams: '80', kcal: '350', protein: '7', carbs: '77', fat: '' };
  it('needs a name and grams; values per 100 g are optional and blank stays unknown', () => {
    expect(validateIngredient(base)).toEqual({ ok: true, value: { name: 'Arroz', amountG: 80, per100g: { kcal: 350, proteinG: 7, carbsG: 77, fatG: null } } });
  });

  it('rejects missing, zero or too many grams and impossible values per 100 g', () => {
    expect(validateIngredient({ ...base, name: '', grams: '' })).toEqual({ ok: false, errors: { name: 'required', grams: 'required' } });
    expect(validateIngredient({ ...base, grams: '0' })).toEqual({ ok: false, errors: { grams: 'invalidNumber' } });
    expect(validateIngredient({ ...base, grams: '5001', kcal: '901', fat: '101', carbs: 'x' })).toEqual({
      ok: false,
      errors: { grams: 'tooLarge', kcal: 'tooLarge', fat: 'tooLarge', carbs: 'invalidNumber' },
    });
  });

  it('round-trips through the form text', () => {
    const v = validateIngredient(inputFromIngredient({ name: 'Aceite', amountG: 12.5, per100g: { kcal: 900, proteinG: 0, carbsG: 0, fatG: 100 } }));
    expect(v).toEqual({ ok: true, value: { name: 'Aceite', amountG: 12.5, per100g: { kcal: 900, proteinG: 0, carbsG: 0, fatG: 100 } } });
    expect(inputFromIngredient(null, 100).grams).toBe('100');
  });
});

describe('recipeTotals', () => {
  it('adds every ingredient by weight and splits into servings', () => {
    const t = recipeTotals(lentejas, 4);
    // kcal 1020 + 450 + 60; protein 72 + 24 + 1,5; carbs 150 + 2 + 12; fat 4,5 + 38 + 0,3
    expect(t.total).toEqual({ kcal: 1530, proteinG: 97.5, carbsG: 164, fatG: 42.8 });
    expect(t.perServing).toEqual({ kcal: 383, proteinG: 24.4, carbsG: 41, fatG: 10.7 });
    expect(t.weightG).toBe(550);
    expect(t.missing).toEqual({ kcal: [], proteinG: [], carbsG: [], fatG: [] });
  });

  it('makes a value unknown when any ingredient lacks it, and says which', () => {
    const t = recipeTotals([...lentejas, ing('Sal', 5, null, null, null, null), ing('Laurel', 1, 3, null, 1, 0)], 4);
    expect(t.total).toEqual({ kcal: null, proteinG: null, carbsG: null, fatG: null });
    expect(t.missing.kcal).toEqual(['Sal']);
    expect(t.missing.proteinG).toEqual(['Sal', 'Laurel']);
  });

  it('knows nothing without ingredients', () => {
    expect(recipeTotals([], 2).total).toEqual({ kcal: null, proteinG: null, carbsG: null, fatG: null });
  });
});

describe('logging a recipe', () => {
  it('parses servings between 0,1 and 20', () => {
    expect(parseLogServings('1,5')).toBe(1.5);
    expect(parseLogServings('0,05')).toBeNull();
    expect(parseLogServings('21')).toBeNull();
    expect(parseLogServings('')).toBeNull();
  });

  it('scales the whole recipe to the servings eaten, without rounding twice', () => {
    const recipe = { servings: 4, ingredients: lentejas };
    expect(entryFromRecipe(recipe, 1.5, 'lunch', 'Lentejas · 1,5 raciones')).toEqual({
      name: 'Lentejas · 1,5 raciones',
      meal: 'lunch',
      amountG: null,
      kcal: 574, // 1530 × 1,5 / 4 = 573,75
      proteinG: 36.6, // 97,5 × 0,375 = 36,5625
      carbsG: 61.5,
      fatG: 16.1, // 42,8 × 0,375 = 16,05 → 16,1
    });
  });

  it('keeps unknown values unknown', () => {
    const e = entryFromRecipe({ servings: 2, ingredients: [ing('Pan', 100, 250, null, 50, 1)] }, 1, 'dinner', 'Pan');
    expect(e).toMatchObject({ kcal: 125, proteinG: null, carbsG: 25, fatG: 0.5 });
  });
});

describe('ingredient sources', () => {
  const published = { source: 'ciqual' as const, externalId: '20047', per100g: { kcal: 40, proteinG: 1, carbsG: 8, fatG: 0.2 } };
  it('keeps the published source while its values are unchanged', () => {
    expect(ingredientOrigin({ kcal: 40, proteinG: 1, carbsG: 8, fatG: 0.2 }, published)).toEqual({ source: 'ciqual', externalId: '20047' });
    expect(ingredientOrigin({ kcal: 41, proteinG: 1, carbsG: 8, fatG: 0.2 }, published)).toEqual({ source: 'manual', externalId: null });
    expect(ingredientOrigin({ kcal: 41, proteinG: 1, carbsG: 8, fatG: 0.2 }, null)).toEqual({ source: 'manual', externalId: null });
  });

  it('prefills from Open Food Facts, Ciqual and My foods', () => {
    const product: FoodProduct = { code: '8410000000001', name: 'Tomate frito', brand: 'Marca', quantity: null, per100g: { kcal: 80, proteinG: 1.5, carbsG: 10, fatG: 3.5 }, servingG: null, needsCheck: true } as FoodProduct;
    const off = prefillFromPick({ kind: 'off', product }, 'es');
    expect(off.input).toEqual({ name: 'Tomate frito (Marca)', grams: '100', kcal: '80', protein: '1,5', carbs: '10', fat: '3,5' });
    expect(off.baseline).toEqual({ source: 'open_food_facts', externalId: '8410000000001', per100g: product.per100g });
    expect(off.needsCheck).toBe(true);

    const food = { code: '20047', es: 'Zanahoria, cruda', en: 'Carrot, raw', kcal: 40, proteinG: 1, carbsG: 8, fatG: 'traces' } as unknown as CiqualFood;
    const c = prefillFromPick({ kind: 'ciqual', food }, 'es');
    expect(c.input.name).toBe('Zanahoria, cruda');
    expect(c.baseline?.source).toBe('ciqual');
    expect(c.baseline?.per100g.fatG).toBe(0); // traces count as 0, as in the diary

    const mine = prefillFromPick({ kind: 'custom', food: { id: 'c', name: 'Caldo casero', brand: null, per100g: { kcal: 10, proteinG: 1, carbsG: null, fatG: 0.5 }, servingG: 250 } }, 'es');
    expect(mine.input).toEqual({ name: 'Caldo casero', grams: '250', kcal: '10', protein: '1', carbs: '', fat: '0,5' });
    expect(mine.baseline).toBeNull();
  });
});

describe('filterRecipes', () => {
  it('ignores case and accents', () => {
    const list = [{ name: 'Lentejas' }, { name: 'Crema de calabacín' }];
    expect(filterRecipes(list, 'CALABACIN')).toEqual([{ name: 'Crema de calabacín' }]);
    expect(filterRecipes(list, '  ')).toEqual(list);
  });
});

describe('upsertIngredient', () => {
  it('upserts by index and appends otherwise', () => {
    expect(upsertIngredient(['a', 'b'], 1, 'B')).toEqual(['a', 'B']);
    expect(upsertIngredient(['a', 'b'], null, 'c')).toEqual(['a', 'b', 'c']);
    expect(upsertIngredient(['a'], 5, 'c')).toEqual(['a', 'c']);
  });
});
