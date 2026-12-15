import { formFromProduct, numberText, originFor, validateEntryForm, type EntryFormInput } from '../entryForm';
import { parseOffSearch } from '../foodSearch';
import { OFF_SEARCH_PAVO } from '@/test/fixtures/offSearchPavo';

const products = parseOffSearch(OFF_SEARCH_PAVO, 'es');
const turkey = products[0];
const noServing = products.find((p) => p.code === '8480000867865');
if (!turkey || !noServing) throw new Error('fixture');

describe('formFromProduct', () => {
  it('prefills per-100 g values with the label serving and the brand in the name', () => {
    expect(formFromProduct(turkey, 'dinner')).toEqual({
      name: 'Pechuga de Pavo Cocida 92% (MERCADONA)',
      meal: 'dinner',
      basis: 'per100g',
      grams: '100',
      kcal: '89',
      protein: '19,5',
      carbs: '0,9',
      fat: '1,3',
    });
  });

  it('leaves grams blank without a serving so validation asks for them', () => {
    const form = formFromProduct(noServing, 'lunch');
    expect(form.grams).toBe('');
    expect(validateEntryForm(form)).toEqual({ ok: false, errors: { grams: 'required' } });
  });

  it('scales the published values to the grams eaten', () => {
    const res = validateEntryForm({ ...formFromProduct(turkey, 'dinner'), grams: '50' });
    expect(res.ok && res.value).toMatchObject({ amountG: 50, kcal: 44.5, proteinG: 9.8, fatG: 0.7 });
  });
});

describe('originFor', () => {
  const form = formFromProduct(turkey, 'dinner');
  const baseline = { source: 'open_food_facts' as const, externalId: turkey.code, form };
  const off = { source: 'open_food_facts', externalId: '8480000057105' };

  it('is manual without a product', () => {
    expect(originFor(null, form)).toEqual({ source: 'manual' });
  });

  it('keeps the product when only name, meal or grams (per 100 g) change', () => {
    expect(originFor(baseline, { ...form, name: 'Pavo cena', meal: 'lunch', grams: '150' })).toEqual(off);
    expect(originFor(baseline, { ...form, kcal: ' 89 ' })).toEqual(off);
  });

  it('becomes manual when a nutrient value or the basis changes', () => {
    const changes: Partial<EntryFormInput>[] = [{ kcal: '90' }, { protein: '' }, { carbs: '1' }, { fat: '2' }, { basis: 'serving' }];
    for (const c of changes) expect(originFor(baseline, { ...form, ...c })).toEqual({ source: 'manual' });
  });

  it('with per-serving values (editing a saved entry), changing grams breaks the link', () => {
    const saved: EntryFormInput = { ...form, basis: 'serving', grams: '100' };
    const b = { source: 'open_food_facts' as const, externalId: turkey.code, form: saved };
    expect(originFor(b, saved)).toEqual(off);
    expect(originFor(b, { ...saved, grams: '200' })).toEqual({ source: 'manual' });
  });

  it('keeps a Ciqual basic food linked the same way', () => {
    const ciqual = { source: 'ciqual' as const, externalId: '36017', form };
    expect(originFor(ciqual, { ...form, grams: '150' })).toEqual({ source: 'ciqual', externalId: '36017' });
    expect(originFor(ciqual, { ...form, fat: '3' })).toEqual({ source: 'manual' });
  });
});

describe('numberText', () => {
  it('uses a decimal comma and blanks for unknown', () => {
    expect(numberText(19.5)).toBe('19,5');
    expect(numberText(null)).toBe('');
    expect(numberText(0)).toBe('0');
  });
});
