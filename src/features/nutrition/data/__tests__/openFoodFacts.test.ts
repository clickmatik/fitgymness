import { OFF_SEARCH_PAVO } from '@/test/fixtures/offSearchPavo';

import { OFF_PRODUCT_NOT_FOUND, OFF_PRODUCT_PAVO } from '@/test/fixtures/offProductPavo';

import { buildSearchUrl, lookupOpenFoodFacts, OFF_USER_AGENT, searchOpenFoodFacts } from '../openFoodFacts';

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.2.3' } } }));

function fakeFetch(status: number, body: string | object) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const impl = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const text = typeof body === 'string' ? body : JSON.stringify(body);
    return { ok: status >= 200 && status < 300, status, json: async () => JSON.parse(text) } as Response;
  }) as unknown as typeof fetch;
  return { impl, calls };
}

describe('Open Food Facts client', () => {
  it('builds a legacy full-text search URL limited to the needed fields', () => {
    const url = new URL(buildSearchUrl('pechuga pavo', { language: 'es-ES', country: 'ES' }));
    expect(url.origin + url.pathname).toBe('https://world.openfoodfacts.org/cgi/search.pl');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ search_terms: 'pechuga pavo', search_simple: '1', json: '1', page_size: '20', lc: 'es', cc: 'es' });
    expect(url.searchParams.get('fields')).toContain('nutriments');
  });

  it('identifies the app on native and parses products', async () => {
    const { impl, calls } = fakeFetch(200, OFF_SEARCH_PAVO);
    const res = await searchOpenFoodFacts('pechuga pavo', { language: 'es', country: 'es', fetchImpl: impl, platform: 'ios' });
    expect(res.ok && res.products.length).toBe(8);
    expect(res.ok && res.total).toBe(OFF_SEARCH_PAVO.count);
    expect((calls[0]?.init?.headers as Record<string, string>)['User-Agent']).toBe(OFF_USER_AGENT);
    expect(OFF_USER_AGENT).toBe('Fitgymness/1.2.3 (clickmatik@gmail.com)');
  });

  it('does not try to set User-Agent in browsers', async () => {
    const { impl, calls } = fakeFetch(200, { count: 0, products: [] });
    await searchOpenFoodFacts('x y', { language: 'es', country: 'es', fetchImpl: impl, platform: 'web' });
    expect((calls[0]?.init?.headers as Record<string, string>)['User-Agent']).toBeUndefined();
  });

  it('maps failures to user-facing error kinds', async () => {
    const opts = { language: 'es', country: 'es', platform: 'ios' };
    expect(await searchOpenFoodFacts('a b', { ...opts, fetchImpl: fakeFetch(429, {}).impl })).toEqual({ ok: false, error: 'rateLimited' });
    expect(await searchOpenFoodFacts('a b', { ...opts, fetchImpl: fakeFetch(503, '<html>account required</html>').impl })).toEqual({ ok: false, error: 'unavailable' });
    expect(await searchOpenFoodFacts('a b', { ...opts, fetchImpl: fakeFetch(200, '<!DOCTYPE html>').impl })).toEqual({ ok: false, error: 'unavailable' });
    const throwing = (async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    expect(await searchOpenFoodFacts('a b', { ...opts, fetchImpl: throwing })).toEqual({ ok: false, error: 'offline' });
  });
});

describe('lookupOpenFoodFacts', () => {
  const opts = { language: 'es', platform: 'android' };
  it('reads a product by barcode from API v3 with the app identity', async () => {
    const { impl, calls } = fakeFetch(200, OFF_PRODUCT_PAVO);
    const res = await lookupOpenFoodFacts('8480000057105', { ...opts, fetchImpl: impl });
    expect(res).toMatchObject({ ok: true, product: { code: '8480000057105', name: 'Pechuga de Pavo Cocida 92%', per100g: { kcal: 89 } } });
    expect(calls[0]?.url.startsWith('https://world.openfoodfacts.org/api/v3/product/8480000057105?fields=')).toBe(true);
    expect((calls[0]?.init?.headers as Record<string, string>)['User-Agent']).toBe(OFF_USER_AGENT);
  });

  it('tells "not in Open Food Facts" apart from outages and empty products', async () => {
    expect(await lookupOpenFoodFacts('8480000999992', { ...opts, fetchImpl: fakeFetch(404, OFF_PRODUCT_NOT_FOUND).impl })).toEqual({ ok: false, error: 'notFound' });
    expect(await lookupOpenFoodFacts('1', { ...opts, fetchImpl: fakeFetch(503, '<html>').impl })).toEqual({ ok: false, error: 'unavailable' });
    expect(await lookupOpenFoodFacts('1', { ...opts, fetchImpl: fakeFetch(429, {}).impl })).toEqual({ ok: false, error: 'rateLimited' });
    const empty = { status: 'success', result: { id: 'product_found' }, product: { code: '8480000057105', product_name: 'X', nutriments: {} } };
    expect(await lookupOpenFoodFacts('8480000057105', { ...opts, fetchImpl: fakeFetch(200, empty).impl })).toEqual({ ok: false, error: 'noData' });
  });
});
