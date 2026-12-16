import { checkThrottle, entryNameFor, normalizeQuery, offProductUrl, parseOffProduct, parseOffSearch, SEARCH_LIMIT } from '../foodSearch';
import { OFF_SEARCH_PAVO } from '@/test/fixtures/offSearchPavo';

describe('parseOffSearch (real Open Food Facts response)', () => {
  const products = parseOffSearch(OFF_SEARCH_PAVO, 'es');

  it('keeps every loggable product in relevance order', () => {
    expect(products).toHaveLength(8);
    expect(products[0]).toEqual({
      code: '8480000057105',
      name: 'Pechuga de Pavo Cocida 92%',
      brand: 'MERCADONA',
      quantity: '200g',
      per100g: { kcal: 89, proteinG: 19.5, carbsG: 0.9, fatG: 1.3 },
      servingG: 100,
      needsCheck: false,
      // This recorded response predates the allergen fields: nothing declared.
      dietary: { allergens: [], traces: [], vegan: null, vegetarian: null },
    });
  });

  it('takes the first brand, serving grams from the label text, and null when no serving is given', () => {
    const byCode = new Map(products.map((p) => [p.code, p]));
    expect(byCode.get('8480000602435')?.brand).toBe('Hacendado');
    expect(byCode.get('8480000679727')?.servingG).toBe(13);
    expect(byCode.get('8480000867865')?.servingG).toBeNull();
  });

  it('flags the product whose kcal disagrees with its own kJ and macros, rounding float noise', () => {
    const maxi = products.find((p) => p.code === '8480000224309');
    expect(maxi?.per100g.kcal).toBe(53.3);
    expect(maxi?.needsCheck).toBe(true);
    expect(products.filter((p) => p.needsCheck).map((p) => p.code)).toEqual(['8480000224309']);
  });

  it('returns [] for unexpected payloads', () => {
    expect(parseOffSearch(null, 'es')).toEqual([]);
    expect(parseOffSearch({ products: 'nope' }, 'es')).toEqual([]);
    expect(parseOffSearch('<html>', 'es')).toEqual([]);
  });

  it('drops duplicate barcodes', () => {
    const first = OFF_SEARCH_PAVO.products[0];
    expect(parseOffSearch({ products: [first, first] }, 'es')).toHaveLength(1);
  });
});

// Synthetic edge cases (not real products).
describe('parseOffProduct edge cases', () => {
  const base = { code: '12345678', product_name: 'Test food', nutriments: { 'energy-kcal_100g': 100, proteins_100g: 5, carbohydrates_100g: 15, fat_100g: 2 } };

  it('needs a numeric barcode, a name and at least one nutrient', () => {
    expect(parseOffProduct({ ...base, code: 'abc' }, 'es')).toBeNull();
    expect(parseOffProduct({ ...base, code: undefined }, 'es')).toBeNull();
    expect(parseOffProduct({ ...base, product_name: '  ' }, 'es')).toBeNull();
    expect(parseOffProduct({ ...base, nutriments: {} }, 'es')).toBeNull();
    expect(parseOffProduct({ ...base, nutriments: undefined }, 'es')).toBeNull();
  });

  it('prefers the name in the user language, then the generic and English names', () => {
    expect(parseOffProduct({ ...base, product_name_es: 'Comida', product_name_en: 'Food' }, 'es-ES')?.name).toBe('Comida');
    expect(parseOffProduct({ ...base, product_name_es: 'Comida' }, 'en')?.name).toBe('Test food');
    expect(parseOffProduct({ ...base, product_name: undefined, product_name_en: 'Food' }, 'es')?.name).toBe('Food');
  });

  it('converts kJ to kcal only when kcal is missing', () => {
    expect(parseOffProduct({ ...base, nutriments: { 'energy-kj_100g': 418.4 } }, 'es')?.per100g.kcal).toBe(100);
    expect(parseOffProduct({ ...base, nutriments: { 'energy-kj_100g': '1046' } }, 'es')?.per100g.kcal).toBe(250);
  });

  it('turns implausible or non-numeric values into null instead of guessing', () => {
    const p = parseOffProduct({ ...base, nutriments: { 'energy-kcal_100g': 9000, proteins_100g: -1, carbohydrates_100g: 'n/a', fat_100g: '3,5' } }, 'es');
    expect(p?.per100g).toEqual({ kcal: null, proteinG: null, carbsG: null, fatG: 3.5 });
  });

  it('flags macros above 100 g per 100 g and kcal/kJ mismatches', () => {
    expect(parseOffProduct({ ...base, nutriments: { proteins_100g: 60, carbohydrates_100g: 50 } }, 'es')?.needsCheck).toBe(true);
    expect(parseOffProduct({ ...base, nutriments: { 'energy-kcal_100g': 100, 'energy-kj_100g': 800 } }, 'es')?.needsCheck).toBe(true);
    expect(parseOffProduct(base, 'es')?.needsCheck).toBe(false);
  });

  it('reads serving grams only when they are grams', () => {
    expect(parseOffProduct({ ...base, serving_size: '250 ml', serving_quantity: 250 }, 'es')?.servingG).toBeNull();
    expect(parseOffProduct({ ...base, serving_size: '1 vaso', serving_quantity: 200, serving_quantity_unit: 'ml' }, 'es')?.servingG).toBeNull();
    expect(parseOffProduct({ ...base, serving_size: '2 galletas (25,5 g)' }, 'es')?.servingG).toBe(25.5);
    expect(parseOffProduct({ ...base, serving_quantity: '30', serving_quantity_unit: 'g' }, 'es')?.servingG).toBe(30);
  });
});

describe('normalizeQuery', () => {
  it('trims, collapses spaces, requires 2+ characters and caps the length', () => {
    expect(normalizeQuery('  yogur   natural ')).toBe('yogur natural');
    expect(normalizeQuery(' a ')).toBeNull();
    expect(normalizeQuery('x'.repeat(200))).toHaveLength(80);
  });
});

describe('checkThrottle', () => {
  const now = 1_000_000;
  it('allows up to the limit per rolling minute', () => {
    const seven = Array.from({ length: SEARCH_LIMIT - 1 }, (_, i) => now - 50_000 + i * 1000);
    expect(checkThrottle(seven, now).ok).toBe(true);
  });

  it('blocks the next search and says when to retry', () => {
    const full = Array.from({ length: SEARCH_LIMIT }, (_, i) => now - 50_000 + i * 1000);
    const d = checkThrottle(full, now);
    expect(d.ok).toBe(false);
    if (!d.ok) expect(d.retryInSeconds).toBe(10); // oldest at -50 s frees up in 10 s
  });

  it('forgets searches older than the window', () => {
    const old = Array.from({ length: 20 }, (_, i) => now - 61_000 - i);
    const d = checkThrottle(old, now);
    expect(d.ok).toBe(true);
    expect(d.recent).toEqual([]);
  });
});

describe('entryNameFor / offProductUrl', () => {
  const p = parseOffProduct({ code: '12345678', product_name: 'Yogur natural', brands: 'Marca X, Otra', nutriments: { 'energy-kcal_100g': 60 } }, 'es');
  it('adds the brand unless the name already contains it', () => {
    expect(p && entryNameFor(p)).toBe('Yogur natural (Marca X)');
    expect(p && entryNameFor({ ...p, name: 'Yogur Marca X' })).toBe('Yogur Marca X');
    expect(p && entryNameFor({ ...p, name: 'y'.repeat(115) })).toHaveLength(115);
  });
  it('links to the product page', () => {
    expect(offProductUrl('8480000057105')).toBe('https://world.openfoodfacts.org/product/8480000057105');
  });
});
