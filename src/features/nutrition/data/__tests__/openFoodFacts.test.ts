import { OFF_SEARCH_PAVO } from '@/test/fixtures/offSearchPavo';

import { buildSearchUrl, OFF_USER_AGENT, searchOpenFoodFacts } from '../openFoodFacts';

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
    expect(OFF_USER_AGENT).toBe('Fitgymness/1.2.3 (https://github.com/clickmatik/fitgymness)');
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
