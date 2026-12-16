import { ALLERGENS, checkDietary, EMPTY_DIETARY_INFO, hasDietaryWarning, normalizeAllergens, normalizeDiet, parseDietaryInfo } from '../dietary';
import { parseOffProduct } from '../foodSearch';

describe('dietary preferences', () => {
  it('lists the 14 EU allergens', () => {
    expect(ALLERGENS).toHaveLength(14);
  });
  it('normalizes allergens and diets', () => {
    expect(normalizeAllergens(['milk', 'gluten', 'milk', 'kiwi', 3] as unknown[])).toEqual(['gluten', 'milk']);
    expect(normalizeAllergens(null)).toEqual([]);
    expect(normalizeDiet('vegan')).toBe('vegan');
    expect(normalizeDiet('keto')).toBeNull();
    expect(normalizeDiet(null)).toBeNull();
  });
});

describe('parseDietaryInfo (OFF tags)', () => {
  it('maps known allergen and trace tags, ignoring unknown ones and duplicates', () => {
    const info = parseDietaryInfo({
      allergens_tags: ['en:milk', 'en:gluten', 'en:kiwi', 'en:milk', 42],
      traces_tags: ['en:nuts', 'en:milk', 'en:sesame-seeds', 'en:sulphur-dioxide-and-sulphites'],
      ingredients_analysis_tags: ['en:palm-oil-free', 'en:non-vegan', 'en:vegetarian'],
    });
    expect(info).toEqual({ allergens: ['gluten', 'milk'], traces: ['nuts', 'sesame', 'sulphites'], vegan: 'no', vegetarian: 'yes' });
  });
  it('treats missing or malformed fields as nothing declared', () => {
    expect(parseDietaryInfo({})).toEqual(EMPTY_DIETARY_INFO);
    expect(parseDietaryInfo({ allergens_tags: 'en:milk', ingredients_analysis_tags: null })).toEqual(EMPTY_DIETARY_INFO);
  });
  it('reads maybe and unknown statuses', () => {
    expect(parseDietaryInfo({ ingredients_analysis_tags: ['en:maybe-vegan', 'en:vegetarian-status-unknown'] })).toMatchObject({ vegan: 'maybe', vegetarian: null });
  });
  it('is attached to parsed OFF products', () => {
    const p = parseOffProduct({ code: '12345678', product_name: 'Galletas', nutriments: { 'energy-kcal_100g': 450 }, allergens_tags: ['en:gluten'] }, 'es');
    expect(p?.dietary.allergens).toEqual(['gluten']);
  });
});

describe('checkDietary', () => {
  const info = { allergens: ['gluten', 'milk'] as const, traces: ['nuts'] as const, vegan: 'no' as const, vegetarian: 'maybe' as const };
  const product = { ...info, allergens: [...info.allergens], traces: [...info.traces] };

  it('reports only the user allergens, split into contains / may contain', () => {
    const c = checkDietary(product, { diet: null, allergens: ['milk', 'nuts', 'eggs'] });
    expect(c).toEqual({ contains: ['milk'], mayContain: ['nuts'], diet: null, relevant: true });
    expect(hasDietaryWarning(c)).toBe(true);
  });
  it('flags vegan / vegetarian conflicts as declared by OFF', () => {
    expect(checkDietary(product, { diet: 'vegan', allergens: [] }).diet).toBe('no');
    expect(checkDietary(product, { diet: 'vegetarian', allergens: [] }).diet).toBe('maybe');
    expect(checkDietary({ ...product, vegetarian: 'yes' }, { diet: 'vegetarian', allergens: [] }).diet).toBeNull();
  });
  it('never judges diets OFF cannot describe, and is irrelevant without preferences', () => {
    const pesc = checkDietary(product, { diet: 'pescatarian', allergens: [] });
    expect(pesc).toEqual({ contains: [], mayContain: [], diet: null, relevant: false });
    expect(hasDietaryWarning(pesc)).toBe(false);
    expect(checkDietary(product, { diet: null, allergens: [] }).relevant).toBe(false);
  });
  it('says nothing about a product without declared data beyond "relevant"', () => {
    const c = checkDietary(EMPTY_DIETARY_INFO, { diet: 'vegan', allergens: ['milk'] });
    expect(hasDietaryWarning(c)).toBe(false);
    expect(c.relevant).toBe(true);
  });
});
