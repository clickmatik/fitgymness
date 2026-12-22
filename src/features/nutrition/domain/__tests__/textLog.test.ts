import { CIQUAL_FOODS } from '../ciqualFoods.generated';
import type { CustomFood } from '../customFoods';
import { buildTextLogRows, entriesFromRows, findCandidates, gramsFor, parseFoodText, rowProblem, type TextLogRow } from '../textLog';

const MY_BAR: CustomFood = { id: 'c1', name: 'Barrita proteica', brand: 'Marca', per100g: { kcal: 380, proteinG: 30, carbsG: 35, fatG: 12 }, servingG: 45 };

describe('parseFoodText', () => {
  it('splits items and reads quantities and units', () => {
    expect(parseFoodText('150 g de arroz cocido, 2 huevos y un plátano')).toEqual([
      { text: '150 g de arroz cocido', quantity: 150, unit: 'g', query: 'arroz cocido' },
      { text: '2 huevos', quantity: 2, unit: 'piece', query: 'huevos' },
      { text: 'un plátano', quantity: 1, unit: 'piece', query: 'platano' },
    ]);
  });
  it('handles glued units, decimals, kg, ml, trailing amounts and English', () => {
    expect(parseFoodText('200gr pechuga de pollo').map((i) => [i.quantity, i.unit, i.query])).toEqual([[200, 'g', 'pechuga de pollo']]);
    expect(parseFoodText('1,5 kg de patatas')[0]).toMatchObject({ quantity: 1500, unit: 'g', query: 'patatas' });
    expect(parseFoodText('250 ml leche')[0]).toMatchObject({ quantity: 250, unit: 'ml', query: 'leche' });
    expect(parseFoodText('lentejas 300 g')[0]).toMatchObject({ quantity: 300, unit: 'g', query: 'lentejas' });
    expect(parseFoodText('half an apple\n100 g oats')).toEqual([
      { text: 'half an apple', quantity: 0.5, unit: 'piece', query: 'apple' },
      { text: '100 g oats', quantity: 100, unit: 'g', query: 'oats' },
    ]);
    expect(parseFoodText('café')[0]).toMatchObject({ quantity: null, unit: null, query: 'cafe' });
    expect(parseFoodText(' , y ;')).toEqual([]);
  });
});

describe('findCandidates', () => {
  it('finds Ciqual foods from plurals and puts own foods first', () => {
    const rice = findCandidates('arroz cocido', CIQUAL_FOODS, [], 'es');
    expect(rice[0]?.kind).toBe('ciqual');
    expect(rice.length).toBeGreaterThan(0);
    expect(findCandidates('huevos', CIQUAL_FOODS, [], 'es').length).toBeGreaterThan(0);
    expect(findCandidates('barrita', CIQUAL_FOODS, [MY_BAR], 'es')[0]).toEqual({ kind: 'custom', food: MY_BAR });
    expect(findCandidates('xyzzy', CIQUAL_FOODS, [], 'es')).toEqual([]);
  });
});

describe('grams and entries', () => {
  it('never guesses grams for pieces, except own foods with a usual serving', () => {
    const [piece] = parseFoodText('2 huevos');
    expect(gramsFor(piece!, findCandidates('huevo', CIQUAL_FOODS, [], 'es')[0] ?? null)).toBe('');
    expect(gramsFor(parseFoodText('2 barritas')[0]!, { kind: 'custom', food: MY_BAR })).toBe('90');
    expect(gramsFor(parseFoodText('150 g arroz')[0]!, null)).toBe('150');
  });

  it('builds diary entries with Ciqual attribution and blocks rows without grams', () => {
    const rows = buildTextLogRows('150 g de arroz cocido, 2 huevos, xyzzy', CIQUAL_FOODS, [], 'es');
    expect(rows.map((r) => [r.include, r.grams])).toEqual([[true, '150'], [true, ''], [false, '']]);
    expect(rowProblem(rows[1]!)).toBe('grams');
    expect(entriesFromRows(rows, 'lunch', 'es')).toBeNull();
    const fixed: TextLogRow[] = rows.map((r, i) => (i === 1 ? { ...r, grams: '120' } : r));
    const entries = entriesFromRows(fixed, 'lunch', 'es')!;
    expect(entries).toHaveLength(2);
    const rice = rows[0]!.candidates[0]!;
    expect(entries[0]).toMatchObject({ entry: { meal: 'lunch', amountG: 150 }, origin: { source: 'ciqual', externalId: rice.kind === 'ciqual' ? rice.food.code : '' } });
    expect(entries[1]?.entry.amountG).toBe(120);
  });

  it('own foods are logged as manual values', () => {
    const rows = buildTextLogRows('2 barritas', CIQUAL_FOODS, [MY_BAR], 'es');
    expect(entriesFromRows(rows, 'snack', 'es')).toEqual([
      { entry: { name: 'Barrita proteica (Marca)', meal: 'snack', amountG: 90, kcal: 342, proteinG: 27, carbsG: 31.5, fatG: 10.8 }, origin: { source: 'manual' } },
    ]);
  });
});
