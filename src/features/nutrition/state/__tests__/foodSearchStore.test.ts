import { parseOffSearch } from '../../domain/foodSearch';
import { OFF_SEARCH_PAVO } from '@/test/fixtures/offSearchPavo';

import { setFoodSearchDeps, useFoodSearchStore } from '../foodSearchStore';

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.0.0' } } }));

const products = parseOffSearch(OFF_SEARCH_PAVO, 'es');

describe('foodSearchStore', () => {
  let clock = 0;
  let calls: string[] = [];
  let lookups: string[] = [];
  beforeEach(() => {
    clock = 1_000_000;
    calls = [];
    lookups = [];
    setFoodSearchDeps({
      now: () => clock,
      lookup: async (code) => {
        lookups.push(code);
        if (code === '8480000057105' && products[0]) return { ok: true, product: products[0] };
        return { ok: false, error: 'notFound' };
      },
      search: async (q) => {
        calls.push(q);
        return q.startsWith('fail') ? { ok: false, error: 'unavailable' } : { ok: true, products, total: 2628 };
      },
    });
    useFoodSearchStore.setState({ status: { kind: 'idle' }, lastQuery: null, pick: null, lookupStatus: { kind: 'idle' } });
  });

  it('ignores too-short queries and searches normalised text', async () => {
    await useFoodSearchStore.getState().search(' a ', 'es');
    expect(calls).toEqual([]);
    await useFoodSearchStore.getState().search('  pechuga   pavo ', 'es');
    expect(calls).toEqual(['pechuga pavo']);
    expect(useFoodSearchStore.getState().status).toMatchObject({ kind: 'results', total: 2628 });
  });

  it('serves repeated searches from the session cache without calling Open Food Facts', async () => {
    await useFoodSearchStore.getState().search('pavo', 'es');
    await useFoodSearchStore.getState().search('PAVO', 'es');
    expect(calls).toEqual(['pavo']);
  });

  it('stops before the Open Food Facts limit and allows searching again after the window', async () => {
    for (let i = 0; i < 8; i++) {
      clock += 1000;
      await useFoodSearchStore.getState().search(`query ${i}`, 'es');
    }
    clock += 1000;
    await useFoodSearchStore.getState().search('query 9', 'es');
    expect(calls).toHaveLength(8);
    expect(useFoodSearchStore.getState().status).toEqual({ kind: 'throttled', retryInSeconds: 52 });
    clock += 60_000;
    await useFoodSearchStore.getState().search('query 9', 'es');
    expect(calls).toHaveLength(9);
  });

  it('reports errors and does not cache them', async () => {
    await useFoodSearchStore.getState().search('fail now', 'es');
    expect(useFoodSearchStore.getState().status).toEqual({ kind: 'error', error: 'unavailable' });
    await useFoodSearchStore.getState().search('fail now', 'es');
    expect(calls).toHaveLength(2);
  });

  it('hands each pick to the form with a new nonce', () => {
    const [first] = products;
    if (!first) throw new Error('fixture');
    useFoodSearchStore.getState().choose(first);
    useFoodSearchStore.getState().choose(first);
    expect(useFoodSearchStore.getState().pick).toEqual({ item: { kind: 'off', product: first }, nonce: 2 });
  });

  it('rejects misread barcodes without calling Open Food Facts', async () => {
    expect(await useFoodSearchStore.getState().lookup('8480000057106', 'es')).toBeNull();
    expect(useFoodSearchStore.getState().lookupStatus).toEqual({ kind: 'invalid' });
    expect(lookups).toEqual([]);
  });

  it('looks up a valid code, makes it the pick, and serves repeats from cache', async () => {
    const p = await useFoodSearchStore.getState().lookup('8480000057105', 'es');
    expect(p?.code).toBe('8480000057105');
    expect(useFoodSearchStore.getState().pick?.item).toEqual(expect.objectContaining({ kind: 'off', product: expect.objectContaining({ code: '8480000057105' }) }));
    await useFoodSearchStore.getState().lookup(' 8480000057105 ', 'es');
    expect(lookups).toEqual(['8480000057105']);
    expect(useFoodSearchStore.getState().pick?.nonce).toBe(2);
  });

  it('reports products that are not in Open Food Facts', async () => {
    expect(await useFoodSearchStore.getState().lookup('96385074', 'es')).toBeNull();
    expect(useFoodSearchStore.getState().lookupStatus).toEqual({ kind: 'error', code: '96385074', error: 'notFound' });
  });

  it('throttles lookups below the Open Food Facts product limit', async () => {
    for (let i = 0; i < 12; i++) {
      clock += 100;
      await useFoodSearchStore.getState().lookup('96385074', 'es');
    }
    await useFoodSearchStore.getState().lookup('96385074', 'es');
    expect(lookups).toHaveLength(12);
    expect(useFoodSearchStore.getState().lookupStatus).toMatchObject({ kind: 'throttled' });
  });
});
